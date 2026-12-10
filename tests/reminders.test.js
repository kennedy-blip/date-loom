import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reminderPlan,createReminderScheduler} from '../src/lib/platform/reminders.js';
const now=Date.parse('2026-12-10T08:00:00Z');
const event={id:'e',title:'Private event',start:'2026-12-10T09:00:00Z',end:'2026-12-10T10:00:00Z',reminders:[10,10,0,-1,NaN]};
test('reminder plan deduplicates, is stable, and omits samples, past, cancelled and invalid reminders',()=>{
 const plan=reminderPlan([event],now);assert.equal(plan.length,2);assert.equal(plan[0].schedule.at.toISOString(),'2026-12-10T08:50:00.000Z');assert.deepEqual(plan,reminderPlan([event],now));
 for(const patch of [{sample:true},{status:'cancelled'},{start:'bad'},{start:'2025-01-01'}])assert.equal(reminderPlan([{...event,...patch}],now).length,0);
});
test('recurring reminders respect exceptions, horizon and 64 notification cap',()=>{
 const daily={...event,rrule:'FREQ=DAILY',timeZone:'UTC',exdates:[event.start]};
 const plan=reminderPlan([daily],now);assert.ok(plan.length>20);assert.ok(plan.every(n=>+n.schedule.at>now&&+n.schedule.at<=now+30*86400000));assert.ok(plan.every(n=>n.schedule.at.toISOString().slice(0,10)!=='2026-12-10'));
 const many=Array.from({length:100},(_,i)=>({...event,id:String(i)}));assert.equal(reminderPlan(many,now).length,64);assert.equal(new Set(reminderPlan(many,now).map(n=>n.id)).size,64);
});
function mock(){const calls=[];return {calls,plugin:{getPending:async()=>({notifications:[{id:1,extra:{dateLoom:true}},{id:2,extra:{other:true}}]}),cancel:async x=>calls.push(['cancel',x]),checkPermissions:async()=>({display:'granted'}),createChannel:async()=>{},schedule:async x=>calls.push(['schedule',x])}};}
test('synchronization cancels only owned notifications and removes deleted/disabled reminders',async()=>{
 const {calls,plugin}=mock(),sync=createReminderScheduler(plugin);assert.equal((await sync([event],true,now)).count,2);assert.deepEqual(calls[0],['cancel',{notifications:[{id:1}]}]);
 await sync([],true,now);await sync([event],false,now);assert.equal(calls.filter(c=>c[0]==='schedule').length,1);
});
test('permission denial never schedules; errors recover and concurrent edits serialize',async()=>{
 const {calls,plugin}=mock();let denied=true;plugin.checkPermissions=async()=>({display:denied?'denied':'granted'});const sync=createReminderScheduler(plugin);
 assert.equal((await sync([event],true,now)).state,'permission denied');assert.equal(calls.filter(c=>c[0]==='schedule').length,0);denied=false;
 await Promise.all([sync([event],true,now),sync([],false,now)]);assert.equal(calls.at(-1)[0],'cancel');
 let fail=true;plugin.getPending=async()=>{if(fail)throw Error('native failure');return {notifications:[]};};await assert.rejects(()=>sync([event],true,now),/native failure/);fail=false;assert.equal((await sync([event],true,now)).count,2);
});
test('resume reconciliation preserves a pending delivery test; disable cancels it',async()=>{
 const {calls,plugin}=mock();plugin.getPending=async()=>({notifications:[{id:2147483647,extra:{dateLoomTest:true}}]});const sync=createReminderScheduler(plugin);
 await sync([],true,now);assert.equal(calls.length,0);
 await sync([],false,now);assert.deepEqual(calls,[['cancel',{notifications:[{id:2147483647}]}]]);
});
