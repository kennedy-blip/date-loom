import {parseRule} from './rruleEngine.js';
import {wallToInstant,instantToWall} from './wallClock.js';
const esc=s=>String(s).replace(/\r\n?/g,'\n').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
const unesc=s=>s.replace(/\\([nN,;\\])/g,(_,c)=>c.toLowerCase()==='n'?'\n':c);
const stamp=s=>new Date(s).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
function encodeData(e){const bytes=new TextEncoder().encode(JSON.stringify(e));let text='';for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text);}
function decodeData(s){return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))));}
/** RFC 5545 folding: limit content lines to 75 octets, never split a codepoint. */
function fold(line){let result='',length=0;for(const char of line){const bytes=new TextEncoder().encode(char).length;if(length+bytes>75){result+='\r\n ';length=1;}result+=char;length+=bytes;}return result;}
export function validateEvent(e){
 if(!e||typeof e!=='object'||Array.isArray(e)||typeof e.id!=='string'||!e.id||e.id.length>1024||/[\r\n]/.test(e.id)||typeof e.title!=='string'||e.title.length>10000)throw new Error('Invalid event identity or title');
 if(!Number.isFinite(Date.parse(e.start))||!Number.isFinite(Date.parse(e.end))||Date.parse(e.end)<=Date.parse(e.start))throw new Error('Event end must follow its start');
 if(e.calendar!==undefined&&typeof e.calendar!=='string')throw new Error('Invalid calendar');
 if(e.meetingUrl){const url=new URL(e.meetingUrl);if(url.protocol!=='https:'||/[\r\n]/.test(e.meetingUrl))throw new Error('Meeting links must use HTTPS');}
 if(e.timeZone)new Intl.DateTimeFormat('en',{timeZone:e.timeZone}).format();
 if(e.rrule)parseRule(e.rrule);
 if(e.exdates&&(!Array.isArray(e.exdates)||e.exdates.some(d=>!Number.isFinite(Date.parse(d)))))throw new Error('Invalid recurrence exceptions');
 return e;
}
export function exportICS(events){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Date Loom//Calendar 55//EN','CALSCALE:GREGORIAN'];
 for(const event of events){
  const e=validateEvent(event);
  lines.push('BEGIN:VEVENT',`UID:${e.id}`,`DTSTAMP:${stamp(e.updated||e.start)}`);
  // Zoned local DTSTART ensures external calendars also retain wall-clock recurrence.
  if(e.rrule&&e.timeZone){const local=instantToWall(e.start,e.timeZone).replace(/[-:]/g,'');lines.push(`DTSTART;TZID=${e.timeZone}:${local}`,`DTEND;TZID=${e.timeZone}:${instantToWall(e.end,e.timeZone).replace(/[-:]/g,'')}`);}
  else lines.push(`DTSTART:${stamp(e.start)}`,`DTEND:${stamp(e.end)}`);
  lines.push(`SUMMARY:${esc(e.title)}`);
  if(e.rrule)lines.push(`RRULE:${e.rrule.replace(/^RRULE:/,'')}`);
  if(e.exdates?.length)lines.push(`EXDATE:${e.exdates.map(stamp).join(',')}`);
  if(e.description)lines.push(`DESCRIPTION:${esc(e.description)}`);
  if(e.location)lines.push(`LOCATION:${esc(e.location)}`);
  if(e.meetingUrl)lines.push(`URL:${e.meetingUrl}`);
  for(const minutes of e.reminders||[]){if(Number.isFinite(minutes)&&minutes>=0)lines.push('BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${esc(e.title)}`,`TRIGGER:-PT${minutes}M`,'END:VALARM');}
  lines.push(`X-LOOM-DATA:${encodeData(e)}`,'END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
}
function parseDate(value,params={}){
 const m=value?.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
 if(!m)throw new Error('Unsupported ICS date');
 const local=`${m[1]}-${m[2]}-${m[3]}T${m[4]||'00'}:${m[5]||'00'}:${m[6]||'00'}`;
 return wallToInstant(local,m[7]?'UTC':params.TZID||Intl.DateTimeFormat().resolvedOptions().timeZone).toISOString();
}
export function importICS(text){
 if(typeof text!=='string'||text.length>10_000_000)throw new Error('Calendar is too large');
 const unfolded=text.replace(/\r?\n[ \t]/g,'');
 if(!/^BEGIN:VCALENDAR\s*$/m.test(unfolded))throw new Error('Expected a VCALENDAR file');
 const blocks=[...unfolded.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)];
 if(blocks.length>10000)throw new Error('Too many events');
 return blocks.map(match=>{
  const properties=[];const reminders=[];let alarm=false;
  for(const line of match[1].split(/\r?\n/)){
   if(line==='BEGIN:VALARM'){alarm=true;continue;}if(line==='END:VALARM'){alarm=false;continue;}
   const colon=line.indexOf(':');if(colon<0)continue;
   const [key,...parameters]=line.slice(0,colon).split(';'),value=line.slice(colon+1);
   if(alarm){if(key==='TRIGGER'){const m=value.match(/^-PT(?:(\d+)H)?(?:(\d+)M)?$/);if(m)reminders.push(+(m[1]||0)*60+ +(m[2]||0));}continue;}
   properties.push({key:key.toUpperCase(),value,params:Object.fromEntries(parameters.map(p=>p.split('=')))});
  }
  const field=name=>properties.find(p=>p.key===name);
  if(field('X-LOOM-DATA'))return validateEvent(decodeData(field('X-LOOM-DATA').value));
  const startField=field('DTSTART');if(!startField)throw new Error('Event is missing DTSTART');
  const start=parseDate(startField.value,startField.params),endField=field('DTEND');
  const e={id:field('UID')?.value||crypto.randomUUID(),title:unesc(field('SUMMARY')?.value||'Imported event'),start,end:endField?parseDate(endField.value,endField.params):new Date(+new Date(start)+(startField.params.VALUE==='DATE'?86400000:1800000)).toISOString(),calendar:'personal'};
  if(startField.params.TZID)e.timeZone=startField.params.TZID;else if(startField.value.endsWith('Z'))e.timeZone='UTC';
  if(field('RRULE'))e.rrule=field('RRULE').value;
  const exceptions=properties.filter(p=>p.key==='EXDATE').flatMap(p=>p.value.split(',').map(v=>parseDate(v,p.params)));
  if(exceptions.length)e.exdates=exceptions;
  if(reminders.length)e.reminders=reminders;
  if(field('URL'))e.meetingUrl=field('URL').value;
  for(const [key,name] of [['description','DESCRIPTION'],['location','LOCATION']])if(field(name))e[key]=unesc(field(name).value);
  return validateEvent(e);
 });
}
