import test from 'node:test';
import assert from 'node:assert/strict';
import {key,defaults,detect,render,overlay,apply,undo,stamp,parseResponse,addSpan,transcript,valid,scanWindow,formatConflict,trackingStatus} from '../core.js';
const base='<hana>\r\n## Identity\r\nName: Hana\r\nOccupation: Adventurer  \r\n\r\n## Relationships\r\nPaige: Friend.\r\n</hana>';
const k=key('NPC',12), ms=transcript([{mes:'Hana joined the guild.'}]);
const entry=()=>({base,values:{},track:true,fields:detect(base).map((x,i)=>({...x,allow:i!==0})),history:[]});
const patch={entry:0,field:1,before:'Adventurer',after:'Mercenary',evidence:[0]};
const parse=(e,...changes)=>parseResponse(JSON.stringify({changes}),[[k,e]],ms);
test('exact formatting, independent fields, rollback',()=>{
    const e=entry();assert.equal(e.fields.length,3);
    for(const p of parse(e,patch,{...patch,field:2,before:'Friend.',after:'Estranged.'}))apply(e,p,stamp(ms));
    assert.equal(render(e),base.replace('Adventurer','Mercenary').replace('Friend.','Estranged.'));
    undo(e);undo(e);assert.equal(render(e),base);
});
test('locked fields, stale values, markup, nonexistent evidence and duplicate patches rejected',()=>{
    const e=entry();
    for(const diff of [{entry:99},{field:0,before:'Hana'},{before:'Hero'},{after:'{{user}}'},{after:'bad\n# Heading'},{after:'</hana>'},{evidence:[9]},{after:'**bad**'}])
        assert.throws(()=>parse(e,{...patch,...diff}));
    assert.throws(()=>parse(e,patch,patch));
    e.track=false;assert.throws(()=>parse(e,patch));
});
test('chat isolation, source conflicts, message changes and native metadata',()=>{
    const a=defaults(), e=a.entries[k]=entry();a.enabled=true;apply(e,patch,stamp(ms));
    const src=Object.freeze({content:base,uid:12,world:'NPC',order:88,key:['Hana']});
    const data=()=>({characterLore:[src,{...src,world:'Other'}]});
    const first=data();assert.equal(overlay(first,a,ms),1);
    assert.deepEqual(first.characterLore[0],{...src,content:base.replace('Adventurer','Mercenary')});
    assert.equal(first.characterLore[1].content,base);
    assert.equal(overlay(data(),{...defaults(),enabled:true},ms),0);
    assert.equal(overlay(data(),a,[]),0);
    assert.equal(overlay(data(),a,[{...ms[0],text:'changed'}]),0);
    assert.equal(overlay({chatLore:[{...src,content:'new'}]},a,ms),0);
    e.track=false;assert.equal(overlay(data(),a,ms),1);
    e.suspended=true;assert.equal(overlay(data(),a,ms),0);
    assert.equal(src.content,base);
});
test('custom prose selection, unicode, overlapping region and code protection',()=>{
    const e=entry();e.base='🌙 Her home is Romia.\n~~~\nName: Locked\n~~~';e.fields=detect(e.base);
    assert.equal(e.fields.length,0);const n=e.base.indexOf('Romia');addSpan(e,n,n+5,'Home');
    assert.throws(()=>addSpan(e,n,n+2,'Other'));
    e.values[0]='Laria';assert.equal(render(e),e.base.replace('Romia','Laria'));
});
test('new messages preserve previous evidence',()=>{
    assert.ok(valid([...ms,...ms],stamp(ms)));
    assert.deepEqual(parse(entry()),[]);
});

test('custom regions cannot bypass protected markup or select partial Unicode characters',()=>{
    const text=[
        '<hana>','## Identity','Occupation: Adventurer','A **bold** word.',
        '~~~js','Code: Inside','~~~','    Indented: Example','Heading','===',
        'A [link](example)','@@activate','{{user}}','<!--','Hidden: Secret','-->',
        'https://example.com','🌙 Lives in Romia.',
    ].join('\r\n');
    const e={base:text,fields:detect(text),values:{}};
    assert.deepEqual(e.fields.map(f=>f.label),['Identity / Occupation']);
    for(const part of ['hana','Identity','Occupation','bold','Inside','Example','Heading',
        'link','activate','user','Secret','example.com','🌙'[0]]){
        const n=text.indexOf(part);
        assert.ok(n>=0);
        assert.throws(()=>addSpan(e,n,n+part.length,part));
    }
    const start=text.indexOf('Romia');
    addSpan(e,start,start+5,'Home');
    e.values[1]='京都';
    assert.equal(render(e),text.replace('Romia','京都'));
});

test('reparse the combined output before committing a change',()=>{
    const e={base:'A B live here.',fields:[],values:{},history:[]};
    addSpan(e,0,1,'Initial');
    for(const after of ['#','Label:','-','1.','@@activate','{{char}}']){
        assert.throws(()=>apply(e,{field:0,before:'A',after},stamp(ms)));
        assert.deepEqual(e.values,{});
        assert.deepEqual(e.history,[]);
    }
});

test('unsafe saved spans fall back to the master and never interrupt other entries',()=>{
    const invalid=entry();
    invalid.fields.push({start:1,end:5,allow:true,label:'Tag'});
    invalid.values[3]='changed';
    assert.ok(formatConflict(invalid));
    const good=entry();
    apply(good,patch,stamp(ms));
    const state={...defaults(),enabled:true,entries:{[k]:invalid,[key('Other',12)]:good}};
    const data={chatLore:['NPC','Other'].map(world=>({world,uid:12,content:base}))};
    assert.equal(overlay(data,state,ms),1);
    assert.equal(data.chatLore[0].content,base);
    assert.equal(data.chatLore[1].content,render(good));
});

test('restoring before an undo recovers the exact values and branch fingerprint after reload',()=>{
    const e=entry(), later=[...ms,{id:1,text:'The dispute remains unresolved.'}];
    apply(e,patch,stamp(ms));
    apply(e,{...patch,field:2,before:'Friend.',after:'Estranged.',evidence:[1]},stamp(later));
    const updated=render(e);
    undo(e);
    assert.ok(valid(ms,e.at));
    assert.equal(e.history.length,3);
    const copy=JSON.parse(JSON.stringify(e));
    undo(copy,0);
    assert.equal(render(copy),updated);
    assert.ok(!valid(ms,copy.at));
    assert.deepEqual(copy.history[2].evidence,[1]);
    assert.ok(valid(later,copy.at));
    assert.notEqual(render(e),updated);
});

test('returning to master removes the override and preserves bounded undo history',()=>{
    const e=entry();
    for(let i=0;i<15;i++){
        apply(e,patch,stamp(ms));
        apply(e,{...patch,before:patch.after,after:patch.before},stamp(ms));
    }
    assert.deepEqual(e.values,{});
    assert.equal(e.history.length,20);
    undo(e);
    assert.match(render(e),/Occupation: Mercenary/);
    assert.equal(e.history.length,20);
});

test('scan windows prioritize new messages and process a backlog without gaps',()=>{
    const list=Array.from({length:80},(_,i)=>({id:2*i,text:'x'}));
    const batch=scanWindow(list,3,2);
    assert.equal(batch.first,6);
    assert.equal(batch.window[0].id,2);
    assert.equal(batch.end,63);
    assert.deepEqual(scanWindow(list,batch.end,0).window,list.slice(63));
    list[2].text='x'.repeat(32000);
    assert.equal(scanWindow(list,3,2).window[0].id,6);
    assert.equal(scanWindow(list,2).end,3);
    list[2].text+='x';
    assert.throws(()=>scanWindow(list,2));
});

test('overlap alone cannot justify resubmitting an old change',()=>{
    const list=[...ms,{id:3,text:'Hana signed the contract.'}];
    const read=evidence=>parseResponse(JSON.stringify({changes:[{...patch,evidence}]}),[[k,entry()]],list,3);
    assert.throws(()=>read([0]),/new message/);
    assert.throws(()=>read([0,2]),/invalid evidence/);
    assert.deepEqual(read([0,3])[0].evidence,[0,3]);
});

test('disabled sources, disabled extension and unknown versions never overlay',()=>{
    const e=entry();
    apply(e,patch,stamp(ms));
    const s={...defaults(),entries:{[k]:e}};
    const data={personaLore:[{world:'NPC',uid:12,content:base}]};
    assert.equal(overlay(data,s,ms),0);
    assert.equal(overlay(data,{...s,enabled:true,version:2},ms),0);
    data.personaLore[0].disable=true;
    assert.equal(overlay(data,{...s,enabled:true},ms),0);
    assert.equal(data.personaLore[0].content,base);
});

test('tracking alone never unlocks a field and pausing preserves permissions',()=>{
    const e={track:false,fields:detect(base)};
    assert.equal(trackingStatus().label,'Not tracked');
    e.track=true;
    assert.deepEqual(trackingStatus(e),{tracked:true,unlocked:0,ready:false,label:'All fields locked'});
    e.fields[1].allow=true;
    assert.equal(trackingStatus(e).ready,true);
    assert.equal(trackingStatus(e).unlocked,1);
    assert.equal(e.fields[0].allow,false);
    e.track=false;
    assert.equal(trackingStatus(e).ready,false);
    assert.equal(trackingStatus(e).unlocked,1);
    e.track=true;
    assert.equal(trackingStatus(e).ready,true);
    e.fields[1].allow=false;
    assert.equal(trackingStatus(e).ready,false);
});

test('the scanner and entry list exclude suspended, conflicted and fieldless entries',()=>{
    const e=entry();
    assert.equal(trackingStatus(e,'Master changed').ready,false);
    e.suspended=true;
    assert.equal(trackingStatus(e).ready,false);
    assert.equal(trackingStatus(e).label,'Suspended');
    assert.equal(trackingStatus({track:true,fields:[]}).ready,false);
});
