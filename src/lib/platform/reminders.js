import {calendarOccurrences} from '../engines/occurrences.js';
export function reminderPlan(events,now=Date.now()){
 const end=now+30*86400000,used=new Set(),items=[];
 for(const event of calendarOccurrences(events.map(e=>({...e,exdates:(e.exdates||[]).map(d=>Number.isFinite(Date.parse(d))?new Date(d).toISOString():d)})),new Date(now),new Date(end+7*86400000))){
  if(event.sample||event.recurrenceError||event.status==='cancelled')continue;
  for(const minutes of new Set(event.reminders||[])){
   if(!Number.isInteger(minutes)||minutes<0||minutes>10080)continue;
   const at=Date.parse(event.start)-minutes*60000;if(!Number.isFinite(at)||at<=now||at>end)continue;
   const key=`${event.id}:${event.start}:${minutes}`;
   let id=2166136261;for(const c of key)id=Math.imul(id^c.charCodeAt(0),16777619);id=(id>>>0)%2147483646+1;
   while(used.has(id))id=id%2147483646+1;used.add(id);
   items.push({id,title:'Date Loom reminder',body:String(event.title||'Calendar event').slice(0,160),schedule:{at:new Date(at)},channelId:'calendar-reminders',extra:{dateLoom:true,eventId:event.seriesId||event.id}});
  }
 }
 return items.sort((a,b)=>a.schedule.at-b.schedule.at||a.id-b.id).slice(0,64);
}
// Serialize cancellation/scheduling: old edits can never finish after new ones.
export function createReminderScheduler(plugin){
 let chain=Promise.resolve();
 return (events,enabled,now=Date.now())=>{
  const snapshot=structuredClone(events);
  const work=async()=>{
   const pending=await plugin.getPending();
   const owned=pending.notifications.filter(n=>(n.extra?.dateLoom===true||(!enabled&&n.extra?.dateLoomTest===true))).map(({id})=>({id}));
   if(owned.length)await plugin.cancel({notifications:owned});
   if(!enabled)return {count:0,state:'disabled'};
   if((await plugin.checkPermissions()).display!=='granted')return {count:0,state:'permission denied'};
   await plugin.createChannel({id:'calendar-reminders',name:'Calendar reminders',importance:3,visibility:0});
   const notifications=reminderPlan(snapshot,now);
   if(notifications.length)await plugin.schedule({notifications});
   return {count:notifications.length,state:'scheduled'};
  };
  const result=chain.then(work,work);chain=result.catch(()=>{});return result;
 };
}
