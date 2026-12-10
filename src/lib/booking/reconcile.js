import {validateEvent} from '../engines/ics.js';
import {calendarOccurrences} from '../engines/occurrences.js';
import {validatePage,bookingEvent} from '../engines/bookingEngine.js';
import {wallToInstant} from '../engines/wallClock.js';
import {unionIntervals} from '../engines/slotFinder.js';
export function bookingBusySnapshot(events,input){
 const page=validatePage(input),lower=+wallToInstant(`${page.dateStart}T00:00:00`,page.timeZone);
 const endDate=new Date(Date.parse(page.dateEnd)+86400000).toISOString().slice(0,10),upper=+wallToInstant(`${endDate}T00:00:00`,page.timeZone);
 const expanded=calendarOccurrences(events,new Date(lower-86400000),new Date(upper+86400000));
 if(expanded.some(e=>e.recurrenceError)||expanded.length>=2000)throw new Error('Calendar expansion is unsafe or too large to publish. Shorten the booking range.');
 const intervals=expanded.filter(e=>e.availability!=='free'&&e.status!=='CANCELLED').map(e=>[Math.max(lower,Date.parse(e.start)),Math.min(upper,Date.parse(e.end))]).filter(([a,b])=>b>a);
 return unionIntervals(intervals).map(([a,b])=>[new Date(a).toISOString(),new Date(b).toISOString()]);
}
/** Explicit import only; do not overwrite locally edited booking events silently. */
export function reconcileBookings(events,{pages,bookings}){
 const updates=[];let skipped=0;
 for(const row of bookings){
  const page=pages.find(p=>p.id===row.page_id),type=page?.config.types.find(t=>t.id===row.type_id);
  if(!page||!['pending','confirmed','declined','cancelled'].includes(row.status))throw new Error('Invalid booking snapshot');
  const next=bookingEvent({id:row.id,typeName:type?.name||row.type_id,guestName:row.guest_name,start:row.starts_at,end:row.ends_at,timeZone:page.config.timeZone,status:row.status,meetingUrl:row.status==='confirmed'?row.meeting_url:'',locationText:type?.locationText||''});
  const previous=events.find(e=>e.bookingId===row.id);
  if(previous&&previous.bookingBaseline!==JSON.stringify(Object.fromEntries(Object.keys(previous).filter(k=>!['id','bookingBaseline'].includes(k)).sort().map(k=>[k,previous[k]])))){skipped++;continue;}
  if(!previous&&row.status!=='confirmed')continue;
  validateEvent(next);
  next.bookingBaseline=JSON.stringify(Object.fromEntries(Object.keys(next).filter(k=>k!=='id').sort().map(k=>[k,next[k]])));
  updates.push(next);
 }
 const ids=new Set(updates.map(e=>e.bookingId));return {events:[...events.filter(e=>!ids.has(e.bookingId)),...updates],imported:updates.length,skipped};
}
