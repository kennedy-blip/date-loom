import {compareText} from './deterministic.js';
import {wallFields,wallToInstant} from './wallClock.js';
const MINUTE=60000,DAY=86400000;
const stamp=value=>{const n=typeof value==='number'?value:Date.parse(value);if(!Number.isFinite(n))throw new Error('Invalid interval timestamp');return n;};
export function unionIntervals(intervals){
 const sorted=intervals.map(interval=>{const a=Array.isArray(interval)?interval:[interval.start,interval.end];const start=stamp(a[0]),end=stamp(a[1]);if(end<=start)throw new Error('Interval end must follow start');return [start,end];}).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const out=[];for(const [start,end] of sorted){const last=out.at(-1);if(last&&start<=last[1])last[1]=Math.max(end,last[1]);else out.push([start,end]);}return out;
}
export function subtractIntervals(windows,blocked){
 const busy=unionIntervals(blocked),free=[];let cursor=0;
 for(const [start,end] of unionIntervals(windows)){
  let from=start;while(cursor<busy.length&&busy[cursor][1]<=from)cursor++;
  for(let i=cursor;i<busy.length&&busy[i][0]<end;i++){if(busy[i][0]>from)free.push([from,Math.min(end,busy[i][0])]);from=Math.max(from,busy[i][1]);if(from>=end)break;}
  if(from<end)free.push([from,end]);
 }return free;
}
export function intersectIntervals(left,right){
 const a=unionIntervals(left),b=unionIntervals(right),out=[];let i=0,j=0;
 while(i<a.length&&j<b.length){const start=Math.max(a[i][0],b[j][0]),end=Math.min(a[i][1],b[j][1]);if(start<end)out.push([start,end]);if(a[i][1]<b[j][1])i++;else j++;}return out;
}
const timeMinutes=value=>{const m=String(value).match(/^(\d{2}):(\d{2})$/);if(!m||+m[1]>24||+m[2]>59||(+m[1]===24&&+m[2]!==0))throw new Error('Working hours must use HH:mm');return +m[1]*60+ +m[2];};
const fromMinute=(day,minutes,zone)=>{const d=new Date(+day+Math.floor(minutes/1440)*DAY);return +wallToInstant([d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),Math.floor(minutes%1440/60),minutes%60,0],zone);};
/** Hours are keyed by JS weekday (0=Sunday). Empty object means no availability. */
export function workingWindows(attendee,rangeStart,rangeEnd){
 const lower=stamp(rangeStart),upper=stamp(rangeEnd),zone=attendee.timeZone;
 if(!zone)throw new Error('Each attendee needs an IANA timezone');
 const start=wallFields(lower,zone),last=wallFields(upper,zone);
 const firstDay=Date.UTC(start[0],start[1]-1,start[2])-DAY,lastDay=Date.UTC(last[0],last[1]-1,last[2]);
 const hours=attendee.workingHours??Object.fromEntries([1,2,3,4,5].map(day=>[day,[['09:00','17:00']]]));
 const windows=[];
 for(let day=firstDay;day<=lastDay;day+=DAY){
  const d=new Date(day),rules=hours[d.getUTCDay()]||[];
  for(const rule of rules){if(!Array.isArray(rule)||rule.length!==2)throw new Error('Working windows need a start and end');const a=timeMinutes(rule[0]),b=timeMinutes(rule[1]);if(a===b)continue;const s=fromMinute(d,a,zone),e=fromMinute(d,b>a?b:b+1440,zone);if(e<=s)continue;const clipped=[Math.max(lower,s),Math.min(upper,e)];if(clipped[1]>clipped[0])windows.push(clipped);}
 }return unionIntervals(windows);
}
const clamp=x=>Math.max(0,Math.min(1,x));
// Broad comfort windows for meeting energy; the optimizer's cognitive-load model is separate.
function meetingEnergy(hour){return clamp(1-Math.max(0,Math.abs(hour-11)-2)/8);}
function scoreCandidate(start,end,attendees,prepared){
 let energy=0,fairness=0,backToBack=0,focusAdjacency=0;
 const local=attendees.map((attendee,i)=>{
  const fields=wallFields(start,attendee.timeZone),endFields=wallFields(end,attendee.timeZone),hour=fields[3]+fields[4]/60;
  energy+=meetingEnergy(hour);fairness+=(hour>=8&&endFields[3]+endFields[4]/60<19)?1:0;
  const adjacent=intervals=>intervals.some(([a,b])=>(start>=b&&start-b<15*MINUTE)||(end<=a&&a-end<15*MINUTE));
  if(adjacent(prepared[i].busy))backToBack++;
  if(adjacent(prepared[i].focus))focusAdjacency++;
  return {id:attendee.id,name:attendee.name,timeZone:attendee.timeZone,start:`${String(fields[3]).padStart(2,'0')}:${String(fields[4]).padStart(2,'0')}`,end:`${String(endFields[3]).padStart(2,'0')}:${String(endFields[4]).padStart(2,'0')}`};
 });
 const n=attendees.length,terms={workingHourFit:3,energyFit:2*energy/n,fairness:1.5*fairness/n,backToBackPenalty:-2*backToBack/n,focusAdjacencyPenalty:-2.5*focusAdjacency/n};
 const reasons=[['working-hour fit',terms.workingHourFit],['energy fit',terms.energyFit],['fairness',terms.fairness]];
 // Fairness outranks energy in explanations on exact equality only; actual score is unchanged.
 reasons.sort((a,b)=>b[1]-a[1]||compareText(a[0],b[0]));
 const score=Object.values(terms).reduce((sum,x)=>sum+x,0);
 const explanation=`${reasons[0][0]} + ${reasons[1][0]}: inside ${attendees.map(a=>a.name).join(', ')}'s working hours; ${fairness===n?'fair local times (08:00–19:00)':'some local times outside 08:00–19:00'}. Focus blocks avoided.${backToBack?' Near an existing meeting.':' No back-to-back meetings.'}${focusAdjacency?' Near protected focus time.':''}`;
 return {score:Math.round(score*1e6)/1e6,terms,explanation,local};
}
/** Pure, offline-safe interval search. All intervals are half-open [start,end). */
export function findSlots({attendees,rangeStart,rangeEnd,duration=30,bufferBefore=0,bufferAfter=0,limit=8}){
 const lower=stamp(rangeStart),upper=stamp(rangeEnd);
 if(!Array.isArray(attendees)||!attendees.length||attendees.length>50)throw new Error('Choose between 1 and 50 attendees');
 if(upper<=lower||upper-lower>93*DAY)throw new Error('Choose a search range of at most 93 days');
 for(const [name,value,max] of [['duration',duration,1440],['buffer before',bufferBefore,720],['buffer after',bufferAfter,720],['limit',limit,100]])if(!Number.isInteger(value)||value<(name==='duration'||name==='limit'?1:0)||value>max)throw new Error(`Invalid ${name}`);
 const prepared=attendees.map(attendee=>{
  const busy=unionIntervals(attendee.busy||[]),focus=unionIntervals(attendee.focus||[]);
  const blocked=[...busy,...focus].map(([start,end])=>[start-bufferAfter*MINUTE,end+bufferBefore*MINUTE]);
  // Buffers must fit inside working windows, not only between meetings.
  const windows=workingWindows(attendee,lower,upper).map(([a,b])=>[a+bufferBefore*MINUTE,b-bufferAfter*MINUTE]).filter(([a,b])=>b>a);
  return {busy,focus,free:subtractIntervals(windows,blocked)};
 });
 let common=prepared[0].free;for(let i=1;i<prepared.length&&common.length;i++)common=intersectIntervals(common,prepared[i].free);
 const candidates=[];
 for(const [from,to] of common){for(let start=Math.ceil(from/(5*MINUTE))*5*MINUTE;start+duration*MINUTE<=to;start+=5*MINUTE){const end=start+duration*MINUTE;const scored=scoreCandidate(start,end,attendees,prepared);candidates.push({start:new Date(start).toISOString(),end:new Date(end).toISOString(),...scored});}}
 candidates.sort((a,b)=>b.score-a.score||compareText(a.start,b.start));return candidates.slice(0,limit);
}
