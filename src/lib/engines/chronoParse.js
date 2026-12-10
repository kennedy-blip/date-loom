import {parseWall, wallStamp, wallToInstant, wallFields} from './wallClock.js';
const DAY=86400000;
const WEEKDAYS=['sun','mon','tue','wed','thu','fri','sat'];
const CODES=['SU','MO','TU','WE','TH','FR','SA'];
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const durationMinutes = match => Number(match[1]||0)*60+Number(match[2]||0);
/** Deterministic: callers MUST inject the reference instant. No internal clock reads. */
export function parseEvent(text, now, timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if(now===undefined||now===null||Number.isNaN(+new Date(now)))throw new Error('A valid reference time is required');
  const reference=+new Date(now), current=wallFields(reference,timeZone);
  let work=String(text).trim(), fields=[...current], reminders=[],rrule='',minutes=30,hasDay=false;
  const attendee=work.match(/\bwith\s+([\p{L}][\p{L}'-]*(?:\s+[\p{Lu}][\p{L}'-]*)?)/u)?.[1];
  const video=/\/video\b|\bcall\b/i.test(work);work=work.replace(/\/video\b/gi,'');
  const reminder=work.match(/\bremind\s+me\s+(\d+)\s*(hours?|h|minutes?|min|m)\s+before\b/i);
  if(reminder){reminders=[+reminder[1]*(/^h/i.test(reminder[2])?60:1)];work=work.replace(reminder[0],'');}
  const recurrence=work.match(/\bevery\s+(?:(\d+)\s+)?(days?|weeks?|months?|years?)\b|\b(daily|weekly|monthly|yearly)\b|\bevery\s+((?:sun|mon|tue|wed|thu|fri|sat)\w*(?:\s*(?:,|and)\s*(?:sun|mon|tue|wed|thu|fri|sat)\w*)*)/i);
  let recurrenceDays=[];
  if(recurrence){
    if(recurrence[4]){recurrenceDays=[...recurrence[4].matchAll(/sun|mon|tue|wed|thu|fri|sat/gi)].map(m=>WEEKDAYS.indexOf(m[0].toLowerCase()));rrule=`FREQ=WEEKLY;BYDAY=${recurrenceDays.map(n=>CODES[n]).join(',')}`;}
    else {const name=(recurrence[2]||recurrence[3]).toLowerCase();const freq=name.startsWith('da')?'DAILY':name.startsWith('week')?'WEEKLY':name.startsWith('month')?'MONTHLY':'YEARLY';rrule=`FREQ=${freq}`+(recurrence[1]&&+recurrence[1]>1?`;INTERVAL=${+recurrence[1]}`:'');}
    work=work.replace(recurrence[0],'');
  }
  const duration=work.match(/\b(?:for\s+)?(\d+)\s*h(?:ours?)?\s*(\d{1,2})\s*m?\b/i);
  const simpleDuration=work.match(/\b(?:for\s+)?(\d+)\s*(hours?|h|minutes?|mins?|m)\b/i);
  if(duration){minutes=durationMinutes(duration);work=work.replace(duration[0],'');}
  else if(simpleDuration){minutes=+simpleDuration[1]*(/^h/i.test(simpleDuration[2])?60:1);work=work.replace(simpleDuration[0],'');}
  if(minutes<1||minutes>10080)throw new Error('Duration must be between 1 minute and 7 days');
  const iso=work.match(/\b(\d{4})-(\d{2})-(\d{2})\b/), slash=work.match(/\b(\d{1,2})\/(\d{1,2})\b/), named=work.match(/\b(Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/i);
  let inferredYear=false;
  if(iso){fields.splice(0,3,+iso[1],+iso[2],+iso[3]);work=work.replace(iso[0],'');hasDay=true;}
  else if(slash||named){fields[1]=slash?+slash[1]:MONTHS.indexOf(named[1].slice(0,3).toLowerCase())+1;fields[2]=+(slash?slash[2]:named[2]);if(named?.[3])fields[0]=+named[3];else inferredYear=true;work=work.replace((slash||named)[0],'');hasDay=true;}
  else {
    const relative=work.match(/\b(today|tomorrow|in\s+(\d+)\s+days?)\b/i);
    const weekday=work.match(/\b(next\s+|this\s+)?(sun|mon|tue|wed|thu|fri|sat)\w*\b/i);
    let delta=0;
    if(relative){delta=relative[2]?+relative[2]:relative[1].toLowerCase()==='tomorrow'?1:0;hasDay=true;work=work.replace(relative[0],'');}
    else if(weekday){delta=(WEEKDAYS.indexOf(weekday[2].toLowerCase())-new Date(wallStamp(current)).getUTCDay()+7)%7;if(weekday[1]?.trim().toLowerCase()==='next')delta+=7;hasDay=true;work=work.replace(weekday[0],'');}
    const shifted=new Date(Date.UTC(fields[0],fields[1]-1,fields[2]+delta));fields.splice(0,3,shifted.getUTCFullYear(),shifted.getUTCMonth()+1,shifted.getUTCDate());
  }
  const time=work.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b|\b(noon|midnight)\b/i);
  let hour=10,minute=0;
  if(time){if(time[6])hour=time[6].toLowerCase()==='noon'?12:0;else {hour=+(time[1]||time[4]);minute=+(time[2]||time[5]||0);if(time[3]){if(hour<1||hour>12)throw new Error('Invalid 12-hour time');hour=hour%12+(time[3].toLowerCase()==='pm'?12:0);}}work=work.replace(time[0],'');}
  fields.splice(3,3,hour,minute,0);
  // Reject impossible dates before timezone resolution can normalize them.
  const local=()=>`${fields[0]}-${String(fields[1]).padStart(2,'0')}-${String(fields[2]).padStart(2,'0')}T${String(fields[3]).padStart(2,'0')}:${String(fields[4]).padStart(2,'0')}:00`;
  parseWall(local());
  let start=wallToInstant(fields,timeZone);
  function shiftDays(n){const d=new Date(wallStamp(fields)+n*DAY);fields=[d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),hour,minute,0];start=wallToInstant(fields,timeZone);}
  if(recurrenceDays.length){for(let n=0;n<8;n++){if(recurrenceDays.includes(new Date(wallStamp(fields)).getUTCDay())&&+start>reference)break;shiftDays(1);}}
  else if(inferredYear&&+start<=reference){fields[0]++;parseWall(local());start=wallToInstant(fields,timeZone);}
  else if(!hasDay&&+start<=reference)shiftDays(1);
  let title=work.replace(/\bwith\s+[\p{L}][\p{L}'-]*(?:\s+[\p{Lu}][\p{L}'-]*)?/u,'').replace(/\b(at|on)\b/gi,'').replace(/^[\s,]+|[\s,]+$/g,'').replace(/\s+/g,' ').trim();
  return {title:title||'Untitled event',start:start.toISOString(),end:new Date(+start+minutes*60000).toISOString(),...(attendee?{attendee}:{}),timeZone,rrule,reminders,video,calendar:'personal',load:'medium',flexible:false};
}
