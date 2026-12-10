import {expandRecurrence,parseRule} from './rruleEngine.js';
import {instantToWall,wallFields,wallStamp,wallToInstant} from './wallClock.js';
const untilStamp=instant=>new Date(instant).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
function truncate(rule,instant){const parts=rule.replace(/^RRULE:/,'').split(';').filter(p=>!p.startsWith('COUNT=')&&!p.startsWith('UNTIL='));return [...parts,`UNTIL=${untilStamp(+new Date(instant)-1000)}`].join(';');}
export function calendarOccurrences(events,rangeStart,rangeEnd){
 return events.flatMap(e=>{
  if(!e.rrule)return [e];
  const duration=+new Date(e.end)-new Date(e.start), tz=e.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
  try{return expandRecurrence({start:e.start,timeZone:tz,rrule:e.rrule,rangeStart:new Date(+new Date(rangeStart)-duration),rangeEnd,limit:2000}).filter(start=>!(e.exdates||[]).includes(start)).map(start=>({...e,id:`${e.id}::${start}`,seriesId:e.id,occurrenceStart:start,start,end:new Date(+new Date(start)+duration).toISOString()}));}
  catch{return [{...e,recurrenceError:true}];}
 });
}
/** Mutate only a chosen recurrence scope. All operations return new arrays. */
export function editOccurrence(events,occurrence,patch,scope='this',newId=()=>crypto.randomUUID()){
 if(!occurrence.seriesId){return events.map(e=>e.id===occurrence.id?{...e,...patch}:e);}
 const original=events.find(e=>e.id===occurrence.seriesId);
 if(!original)throw new Error('Recurring series was not found');
 const clean={...occurrence,...patch};delete clean.seriesId;delete clean.occurrenceStart;
 if(scope==='this'){
  const detached={...clean,id:newId(),rrule:'',exdates:[]};
  return [...events.map(e=>e.id===original.id?{...e,exdates:[...new Set([...(e.exdates||[]),occurrence.occurrenceStart])]}:e),detached];
 }
 if(scope==='following'){
  const rule=parseRule(original.rrule), tz=original.timeZone||'UTC';
  const before=expandRecurrence({start:original.start,timeZone:tz,rrule:original.rrule,rangeEnd:occurrence.occurrenceStart,limit:100000}).length;
  let nextRule=patch.rrule??original.rrule;
  if(rule.COUNT && nextRule===original.rrule)nextRule=nextRule.replace(/COUNT=\d+/,`COUNT=${+rule.COUNT-before}`);
  const next={...clean,id:newId(),rrule:nextRule,exdates:(original.exdates||[]).filter(d=>d>=occurrence.occurrenceStart)};
  return [...events.map(e=>e.id===original.id?{...e,rrule:truncate(e.rrule,occurrence.occurrenceStart),exdates:(e.exdates||[]).filter(d=>d<occurrence.occurrenceStart)}:e),next];
 }
 if(scope!=='all')throw new Error('Invalid recurrence edit scope');
 const tz=patch.timeZone||original.timeZone||'UTC';
 const delta=wallStamp(wallFields(patch.start||occurrence.start,tz))-wallStamp(wallFields(occurrence.start,tz));
 const base=new Date(wallStamp(wallFields(original.start,tz))+delta);
 const start=wallToInstant([base.getUTCFullYear(),base.getUTCMonth()+1,base.getUTCDate(),base.getUTCHours(),base.getUTCMinutes(),base.getUTCSeconds()],tz).toISOString();
 const duration=+new Date(clean.end)-new Date(clean.start);
 return events.map(e=>e.id===original.id?{...e,...patch,id:e.id,start,end:new Date(+new Date(start)+duration).toISOString()}:e);
}
export function deleteOccurrence(events,occurrence,scope='this'){
 if(!occurrence.seriesId)return events.filter(e=>e.id!==occurrence.id);
 if(scope==='all')return events.filter(e=>e.id!==occurrence.seriesId);
 return events.map(e=>e.id!==occurrence.seriesId?e:scope==='following'?{...e,rrule:truncate(e.rrule,occurrence.occurrenceStart)}:{...e,exdates:[...new Set([...(e.exdates||[]),occurrence.occurrenceStart])]});
}
