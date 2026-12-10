import {HybridClock,diffEvents,writeFields,materialize,mergeRecords,validateRecord,latestStamp,canonical} from './crdt.js';
import {validateEvent} from '../engines/ics.js';
const clone=value=>structuredClone(value);
const request=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
export function createVault({name='date-loom',now=Date.now,makeId=()=>crypto.randomUUID(),broadcast=true}={}){
 let connection,baseline=[],writes=Promise.resolve(),channel;
 const listeners=new Set();
 function open(){return connection??=new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{for(const store of ['calendars','events','bookings','settings','syncQueue'])if(!req.result.objectStoreNames.contains(store))req.result.createObjectStore(store,{keyPath:store==='settings'?'key':store==='syncQueue'?'seq':'id'});};
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null;};resolve(req.result);};req.onerror=()=>{connection=null;reject(req.error);};
 });}
 async function transaction(names,mode,work){
  const db=await open(),tx=db.transaction(names,mode),stores=Object.fromEntries(names.map(n=>[n,tx.objectStore(n)]));
  const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('Vault transaction aborted'));tx.onerror=()=>reject(tx.error);});
  try{const result=await work(stores);await done;return result;}catch(error){try{tx.abort();}catch{}await done.catch(()=>{});throw error;}
 }
 function emit(source){for(const fn of listeners)fn({source});if(source==='local')channel?.postMessage({type:'vault-changed'});}
 function subscribe(fn){
  listeners.add(fn);
  if(broadcast&&!channel&&typeof window!=='undefined'&&typeof BroadcastChannel!=='undefined'){channel=new BroadcastChannel(`loom:${name}`);channel.onmessage=e=>{if(e.data?.type==='vault-changed')for(const listener of listeners)listener({source:'peer'});};}
  return()=>{listeners.delete(fn);if(!listeners.size){channel?.close();channel=null;}};
 }
 async function context(stores){
  const [rows,settings]=await Promise.all([request(stores.events.getAll()),request(stores.settings.getAll())]);
  const prefs=new Map(settings.map(s=>[s.key,s.value])),node=prefs.get('crdt-node')||makeId();
  const clock=new HybridClock(node,prefs.get('crdt-clock')||{wall:0,counter:0});
  let seq=prefs.get('crdt-sequence')||0;
  function enqueue(record){
   seq++;const stamp=now();stores.syncQueue.put({seq,opId:makeId(),entity:'events',id:record.id,record:clone(record),createdAt:stamp,retryCount:0,nextAttemptAt:stamp,lastError:null,leaseOwner:null,leaseUntil:0});
  }
  const records=new Map();let migrated=0;
  for(const row of rows){
   if(row.registers){validateRecord(row);records.set(row.id,row);}
   else{validateEvent(row);const record=writeFields(null,{...row,$alive:true},clock,now());records.set(row.id,record);stores.events.put(record);enqueue(record);migrated++;}
  }
  function finish(){stores.settings.put({key:'crdt-node',value:node});stores.settings.put({key:'crdt-clock',value:{wall:clock.wall,counter:clock.counter}});stores.settings.put({key:'crdt-sequence',value:seq});}
  return {records,clock,enqueue,finish,migrated};
 }
 const snapshot=records=>[...records.values()].map(materialize).filter(Boolean).map(validateEvent);
 const writeStores=['events','settings','syncQueue'];
 function serialize(work){const result=writes.catch(()=>{}).then(work);writes=result;return result;}
 async function loadEvents(){
  await writes.catch(()=>{});
  const result=await transaction(writeStores,'readwrite',async stores=>{const ctx=await context(stores);ctx.finish();return {events:snapshot(ctx.records),migrated:ctx.migrated};});
  baseline=clone(result.events);if(result.migrated)emit('local');return result.events;
 }
 function saveEvents(events){
  let desired;
  try{desired=JSON.parse(JSON.stringify(events));desired.forEach(validateEvent);}catch(error){return Promise.reject(error);}
  return serialize(async()=>{
   const changes=diffEvents(baseline,desired);if(!changes.length)return;
   await transaction(writeStores,'readwrite',async stores=>{
    const ctx=await context(stores);
    for(const {id,patch} of changes){
     const existing=ctx.records.get(id);if(existing){const latest=latestStamp(existing);if(latest)ctx.clock.tick(now(),latest);}
     const record=writeFields(existing||null,{id,...patch},ctx.clock,now());
     const value=materialize(record);if(value)validateEvent(value);
     ctx.records.set(id,record);stores.events.put(record);ctx.enqueue(record);
    }
    ctx.finish();
   });
   baseline=clone(desired);emit('local');
  });
 }
 async function loadSetting(key,fallback=null){return transaction(['settings'],'readonly',async s=>(await request(s.settings.get(key)))?.value??fallback);}
 async function saveSetting(key,value){if(key.startsWith('crdt-'))throw new Error('Reserved vault setting');await transaction(['settings'],'readwrite',s=>{s.settings.put({key,value});});}
 async function exportReplica(){
  await writes.catch(()=>{});
  return transaction(writeStores,'readwrite',async stores=>{const ctx=await context(stores);ctx.finish();return {format:'date-loom-crdt',version:1,events:snapshot(ctx.records),records:[...ctx.records.values()].sort((a,b)=>a.id<b.id?-1:1)};});
 }
 function mergeReplica(payload){
  let incoming;
  try{
   if(payload?.format!=='date-loom-crdt'||payload.version!==1||!Array.isArray(payload.records)||payload.records.length>10000)throw new Error('Unsupported replica snapshot');
   incoming=clone(payload.records);if(new Set(incoming.map(r=>r.id)).size!==incoming.length)throw new Error('Duplicate replica records');
   for(const record of incoming){validateRecord(record);if(!record.registers.$alive)throw new Error('Replica record is missing lifecycle state');}
  }catch(error){return Promise.reject(error);}
  return serialize(async()=>{
   const result=await transaction(writeStores,'readwrite',async stores=>{
    const ctx=await context(stores);let changed=0;
    for(const record of incoming){const old=ctx.records.get(record.id),merged=mergeRecords(old,record),latest=latestStamp(record);if(latest)ctx.clock.tick(now(),latest);
     if(!old||canonical(old)!==canonical(merged)){const event=materialize(merged);if(event)validateEvent(event);ctx.records.set(record.id,merged);stores.events.put(merged);ctx.enqueue(merged);changed++;}
    }
    const events=snapshot(ctx.records);ctx.finish();return {changed,events};
   });baseline=clone(result.events);emit('local');return result;
  });
 }
 async function listQueue(){return transaction(['syncQueue'],'readonly',s=>request(s.syncQueue.getAll()));}
 async function queueDepth(){return transaction(['syncQueue'],'readonly',s=>request(s.syncQueue.count()));}
 async function claimNext(time,owner,leaseMillis){return transaction(['syncQueue'],'readwrite',async s=>{
  const rows=await request(s.syncQueue.getAll()),op=rows.sort((a,b)=>a.seq-b.seq).find(row=>row.nextAttemptAt<=time&&(!row.leaseOwner||row.leaseUntil<=time));
  if(!op)return null;op.leaseOwner=owner;op.leaseUntil=time+leaseMillis;s.syncQueue.put(op);return op;
 });}
 async function acknowledge(seq,owner){const removed=await transaction(['syncQueue'],'readwrite',async s=>{const row=await request(s.syncQueue.get(seq));if(!row||row.leaseOwner!==owner)return false;s.syncQueue.delete(seq);return true;});if(removed)emit('local');return removed;}
 async function retry(seq,owner,{now:time,delay,error}){const changed=await transaction(['syncQueue'],'readwrite',async s=>{const row=await request(s.syncQueue.get(seq));if(!row||row.leaseOwner!==owner)return false;s.syncQueue.put({...row,retryCount:row.retryCount+1,nextAttemptAt:time+delay,lastError:error,leaseOwner:null,leaseUntil:0});return true;});if(changed)emit('local');return changed;}
 async function diagnostics(){
  await writes.catch(()=>{});
  const db=await open();const [replica,queue,node,clock]=await Promise.all([exportReplica(),listQueue(),loadSetting('crdt-node'),loadSetting('crdt-clock')]);
  return {stores:[...db.objectStoreNames],node,clock,recordCount:replica.records.length,tombstones:replica.records.filter(r=>r.registers.$alive.value===false).length,queue:queue.slice(0,100),queueDepth:queue.length,transport:'not-connected'};
 }
 async function close(){await writes.catch(()=>{});channel?.close();channel=null;listeners.clear();if(connection)(await connection).close();connection=null;}
 return {loadEvents,saveEvents,loadSetting,saveSetting,exportReplica,mergeReplica,listQueue,queueDepth,claimNext,acknowledge,retry,subscribe,diagnostics,close};
}
const vault=createVault();
export const loadEvents=(...args)=>vault.loadEvents(...args);
export const saveEvents=(...args)=>vault.saveEvents(...args);
export const loadSetting=(...args)=>vault.loadSetting(...args);
export const saveSetting=(...args)=>vault.saveSetting(...args);
export const exportReplica=(...args)=>vault.exportReplica(...args);
export const mergeReplica=(...args)=>vault.mergeReplica(...args);
export const subscribeVault=(...args)=>vault.subscribe(...args);
export const syncStore=vault;
