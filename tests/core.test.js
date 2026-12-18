import test from 'node:test';
import assert from 'node:assert/strict';
import {key,defaults,detect,render,overlay,apply,undo,stamp,parseResponse,addSpan,transcript,valid} from '../core.js';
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
