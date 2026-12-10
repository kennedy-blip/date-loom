import {importICS,validateEvent} from './ics.js';
/** Import only user-provided data, never silently assume external calendar access. */
export function readFreeBusy(text){
 let events;
 if(text.trim().startsWith('BEGIN:VCALENDAR'))events=importICS(text);
 else{
  const encoded=text.trim().replace(/^LOOM-CAL:\/\/v1:/,'').replace(/-/g,'+').replace(/_/g,'/');
  if(encoded.length>10_000_000)throw new Error('Calendar is too large');
  let decoded;try{decoded=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))));}catch{throw new Error('Paste a valid LOOM-CAL share code or ICS calendar');}
  events=Array.isArray(decoded)?decoded:decoded.events;
 }
 if(!Array.isArray(events)||events.length>10000)throw new Error('Invalid calendar events');
 return events.map(event=>{validateEvent(event);return {id:event.id,title:'Busy',start:event.start,end:event.end,calendar:event.calendar==='focus'?'focus':'busy',...(event.rrule?{rrule:event.rrule}:{}),...(event.timeZone?{timeZone:event.timeZone}:{}),...(event.exdates?{exdates:event.exdates}:{})};});
}
