// Pure functions shared by the extension and its tests.
export const key = (world, uid) => JSON.stringify([world, String(uid)]);
export const defaults = () => ({version:1, enabled:false, mode:'review', interval:20, profile:'', entries:{}, pending:[], cursor:null, runs:0});
export function transcript(chat) {
    return chat.flatMap((m,i) => m.is_system || !m.mes ? [] :
        [{id:i, role:m.is_user?'user':'assistant', name:m.name, text:String(m.mes)}]);
}
// Two independent rolling checksums detect accidental history divergence.
export function stamp(messages,n=messages.length) {
    let a=2166136261,b=5381;
    for(let i=0;i<n;i++) {
        const str=JSON.stringify(messages[i]);
        for(let j=0;j<str.length;j++){
            const c=str.charCodeAt(j);
            a=Math.imul(a^c,16777619); b=Math.imul(b,33)^c;
        }
    }
    return {n, hash:[a,b].join('/')};
}
export const valid=(messages,s)=> !s || (s.n<=messages.length && stamp(messages,s.n).hash===s.hash);
export function detect(base) {
    const regions=[];
    let section='', fence=false;
    for(const m of base.matchAll(/[^\r\n]+/g)) {
        const line=m[0], trim=line.trim();
        if(/^(?:\x60{3}|~~~)/.test(trim)){fence=!fence; continue;}
        if(fence || /^(?:@@|<|---|\|)/.test(trim))continue;
        if(/^#+\s/.test(trim)){section=trim.replace(/^#+\s*/,'');continue;}
        const match=/^(\s*(?:[-*+]\s+)?(?:\*\*)?([^:<>#{}|\r\n]{1,80}?)(?:\*\*)?:(?:\*\*)?[ \t]*)(\S.*?)[ \t]*$/.exec(line);
        if(!match)continue;
        const start=m.index+match[1].length, end=start+match[3].length;
        if(safe(match[3]))regions.push({start,end,label:[section,match[2]].filter(Boolean).join(' / '),allow:false});
    }
    return regions;
}
export function safe(s){
    return typeof s==='string' && s.trim()===s && s.length>0 && s.length<=1500 &&
        !/[<>{}\x00-\x1f\x60*|[\]\\\u2028\u2029]|@@|__|~~|^#{1,6}\s/.test(s);
}
export function addSpan(e,start,end,label){
    const value=e.base.slice(start,end);
    if(!safe(value)||/^\s*(?:#+\s|@@|[-+]\s)/.test(value)||value.includes(':'))
        throw Error('Select plain text only, within one line and without a label.');
    if(e.fields.some(f=>start<f.end && end>f.start))throw Error('This overlaps an existing field.');
    e.fields.push({start,end,label:label||value.slice(0,45),allow:true});
}
export const value=(e,i)=>e.values[i]??e.base.slice(e.fields[i].start,e.fields[i].end);
export function render(e){
    let text=e.base;
    for(const [i,f] of Array.from(e.fields.entries()).sort((a,b)=>b[1].start-a[1].start)){
        if(e.values[i]!==undefined && safe(e.values[i]))
            text=text.slice(0,f.start)+e.values[i]+text.slice(f.end);
    }
    return text;
}
export function overlay(payload,state,messages){
    if(!state?.enabled || state.version!==1)return 0;
    let count=0;
    for(const group of ['globalLore','characterLore','chatLore','personaLore']){
        const list=payload[group];
        if(!Array.isArray(list))continue;
        list.forEach((entry,i)=>{
            const e=state.entries[key(entry.world,entry.uid)];
            if(!e||e.suspended||entry.disable||entry.content!==e.base||!valid(messages,e.at))return;
            if(!Object.keys(e.values).length)return;
            list[i]={...entry,content:render(e)};
            count++;
        });
    }
    return count;
}
export function validate(p,e,ids){
    if(!e?.track||e.suspended||!Number.isInteger(p.field)||!e.fields[p.field]?.allow)
        throw Error('An entry or field is locked.');
    if(!safe(p.after)||value(e,p.field)!==p.before||p.after===p.before)
        throw Error('Unsafe, unchanged or outdated value.');
    if(!Array.isArray(p.evidence)||!p.evidence.length||!p.evidence.every(x=>ids.has(x)))
        throw Error('Missing or invalid evidence.');
}
export function parseResponse(raw,targets,messages){
    const obj=JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));
    if(!Array.isArray(obj?.changes)||obj.changes.length>100)throw Error('Expected a JSON changes array.');
    const seen=new Set(),ids=new Set(messages.map(m=>m.id));
    return obj.changes.map(p=>{
        if(!Number.isInteger(p.entry)||!targets[p.entry])throw Error('Unknown entry.');
        const [k,e]=targets[p.entry];
        validate(p,e,ids);
        const pair=JSON.stringify([k,p.field]);
        if(seen.has(pair))throw Error('Duplicate changes to one field.');
        seen.add(pair);
        return {k,field:p.field,before:p.before,after:p.after,evidence:p.evidence,reason:String(p.reason||'').slice(0,300)};
    });
}
export function apply(e,p,at){
    e.history.unshift({values:{...e.values},at:e.at,when:new Date().toISOString(),field:p.field,
        before:p.before,after:p.after,evidence:p.evidence,reason:p.reason});
    e.history.length=Math.min(20,e.history.length);
    e.values[p.field]=p.after;
    e.at=at;
}
export function undo(e){
    const last=e.history.shift();
    if(last){e.values=last.values;e.at=last.at;}
}
