// Pure functions shared by the extension and its tests.
export const key = (world, uid) => JSON.stringify([world, String(uid)]);
export const defaults = () => ({version:1, enabled:false, mode:'review', interval:20, overlap:2, profile:'', entries:{}, pending:[], cursor:null, runs:0});
// A tracked entry only participates in scans once it has an unlocked field.
// Keep the list, editor and scanner in sync even when permissions are retained.
export function trackingStatus(entry,problem=''){
    const unlocked=entry?.fields.filter(f=>f.allow).length??0;
    const tracked=!!entry?.track;
    const ready=tracked&&!problem&&!entry.suspended&&unlocked>0;
    const label=!tracked?'Not tracked':problem?'Blocked':entry.suspended?'Suspended':
        !entry.fields.length?'No fields':!unlocked?'All fields locked':unlocked+' unlocked';
    return {tracked,unlocked,ready,label};
}
export function transcript(chat) {
    return chat.flatMap((m,i) => m.is_system || !m.mes ? [] :
        [{id:i, role:m.is_user?'user':'assistant', name:m.name, text:String(m.mes)}]);
}
// Context is expendable. Never skip a new message to make room for older ones.
export function scanWindow(messages,start,overlap=2){
    let end=start,chars=0;
    while(end<messages.length&&end-start<60&&chars+messages[end].text.length<=32000)
        chars+=messages[end++].text.length;
    if(end===start)throw Error('A single message exceeds 32,000 characters. Scan paused.');
    let from=start;
    while(from>0&&start-from<Math.min(10,overlap)&&chars+messages[from-1].text.length<=32000)
        chars+=messages[--from].text.length;
    return {window:messages.slice(from,end),first:messages[start].id,end};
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
// Use the same line classification for automatic detection and manual selection.
// Offsets always address the original string, including CRLF and UTF-16 pairs.
function* lines(base) {
    let section='', fence='', comment=false;
    for(const m of base.matchAll(/[^\r\n]+/g)) {
        const line=m[0], trim=line.trim();
        if(fence){
            if(trim.startsWith(fence)&&[...trim].every(c=>c===fence[0]))fence='';
            continue;
        }
        if(comment||trim.includes('<!--')){
            comment=!trim.includes('-->');
            continue;
        }
        const marker=/^(`{3,}|~{3,})/.exec(trim);
        if(marker){fence=marker[1];continue;}
        if(/^#+\s/.test(trim)){section=trim.replace(/^#+\s*/,'');continue;}
        if(/^(?:@@|<|>|#|---|\||\[)/.test(trim)||/^(?: {4}|\t)/.test(line))continue;
        if(/^(?:\r\n?|\n)[ \t]*(?:=+|-+)[ \t]*(?:\r?\n|$)/.test(base.slice(m.index+line.length)))continue;
        const match=/^(\s*(?:[-*+]\s+)?(?:\*\*)?([^:<>#{}`|\[\]\\\r\n]{1,80}?)(?:\*\*)?:(?:\*\*)?[ \t]*)(\S.*?)[ \t]*$/.exec(line);
        if(match&&!match[3].startsWith('//')){
            const start=m.index+match[1].length, end=start+match[3].length;
            if(safe(match[3]))yield {start,end,label:[section,match[2]].filter(Boolean).join(' / '),allow:false};
        }else if(!line.includes(':')&&safe(trim)){
            const start=m.index+line.indexOf(trim);
            yield {start,end:start+trim.length,prose:true};
        }
    }
}
export function detect(base) {
    return [...lines(base)].filter(f=>!f.prose);
}
export function safe(s){
    return typeof s==='string' && s.trim()===s && s.length>0 && s.length<=1500 &&
        !/[<>{}\x00-\x1f\x60*|[\]\\\u2028\u2029]|@@|_|~~|^#{1,6}\s|^(?:[-+]|\d+[.)])\s|^[-=]{3,}$|[\uD800-\uDFFF]/u.test(s);
}
function permitted(base,field,regions) {
    const {start,end}=field;
    if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start||!safe(base.slice(start,end)))return false;
    return regions.some(r=>r.prose ? start>=r.start&&end<=r.end : start===r.start&&end===r.end);
}
export function addSpan(e,start,end,label){
    if(e.fields.some(f=>start<f.end && end>f.start))throw Error('This overlaps an existing field.');
    if(!permitted(e.base,{start,end},[...lines(e.base)]))
        throw Error('Select plain prose within one line. Labels, headings, code and formatted lines are protected.');
    e.fields.push({start,end,label:label||e.base.slice(start,end).slice(0,45),allow:true});
}
export const value=(e,i)=>e.values[i]??e.base.slice(e.fields[i].start,e.fields[i].end);
export function render(e){
    const changes=Object.entries(e.values);
    if(!changes.length)return e.base;
    const original=[...lines(e.base)];
    const patches=changes.map(([i,text])=>{
        const f=e.fields[i];
        if(!f||!permitted(e.base,f,original)||!safe(text))throw Error('Protected or invalid field.');
        return {...f,text};
    }).sort((a,b)=>a.start-b.start);
    let out='', cursor=0;
    for(const p of patches){
        if(p.start<cursor)throw Error('Overlapping changes.');
        out+=e.base.slice(cursor,p.start);
        p.outputStart=out.length;
        out+=p.text;
        cursor=p.end;
    }
    out+=e.base.slice(cursor);
    // Recheck the whole line. Even a plain replacement can form markup at a boundary.
    const updated=[...lines(out)];
    if(original.length!==updated.length||original.some((r,i)=>r.label!==updated[i].label)||
        patches.some(p=>!permitted(out,{start:p.outputStart,end:p.outputStart+p.text.length},updated)))
        throw Error('The replacement changes protected formatting.');
    return out;
}
export function formatConflict(e){
    try{render(e);return false;}catch{return true;}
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
            try{list[i]={...entry,content:render(e)};}
            catch{return;} // Invalid legacy selections must never interrupt generation.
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
    render({...e,values:{...e.values,[p.field]:p.after}});
    if(!Array.isArray(p.evidence)||!p.evidence.length||!p.evidence.every(x=>ids.has(x)))
        throw Error('Missing or invalid evidence.');
}
export function parseResponse(raw,targets,messages,first=messages[0]?.id){
    const obj=JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));
    if(!Array.isArray(obj?.changes)||obj.changes.length>100)throw Error('Expected a JSON changes array.');
    const seen=new Set(),ids=new Set(messages.map(m=>m.id));
    return obj.changes.map(p=>{
        if(!Number.isInteger(p?.entry)||!targets[p.entry])throw Error('Unknown entry.');
        const [k,e]=targets[p.entry];
        validate(p,e,ids);
        if(!p.evidence.some(id=>id>=first))throw Error('Cite at least one new message per change.');
        const pair=JSON.stringify([k,p.field]);
        if(seen.has(pair))throw Error('Duplicate changes to one field.');
        seen.add(pair);
        return {k,field:p.field,before:p.before,after:p.after,evidence:p.evidence,reason:String(p.reason||'').slice(0,300)};
    });
}
export function apply(e,p,at){
    const values={...e.values,[p.field]:p.after};
    render({...e,values});
    const field=e.fields[p.field];
    if(p.after===e.base.slice(field.start,field.end))delete values[p.field];
    e.history.unshift({values:{...e.values},at:e.at,when:new Date().toISOString(),field:p.field,
        before:p.before,after:p.after,evidence:p.evidence,reason:p.reason});
    e.history.length=Math.min(20,e.history.length);
    e.values=values;
    e.at=at;
}
// Restore a complete snapshot, including its original branch fingerprint.
// A restore is itself reversible. Consecutive Undo actions step back past restorations.
export function undo(e,index=e.history[0]?.nextUndo??0){
    const h=e.history[index];
    if(!h)return;
    const values={...h.values};
    render({...e,values});
    const previous=e.history[index+1];
    e.history.unshift({values:e.values,at:e.at,when:new Date().toISOString(),
        reason:'Restored the profile from before '+h.when, nextUndo:index+2+(previous?.nextUndo??0),
        evidence:[],restored:true});
    e.history.length=Math.min(20,e.history.length);
    e.values=values;
    e.at=h.at;
}
