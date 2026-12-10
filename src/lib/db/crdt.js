// HLC ordering: physical milliseconds, logical counter, then replica ID.
const forbidden=new Set(['__proto__','prototype','constructor','id','registers']);
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
export function validateStamp(stamp){
 if(!stamp||!Number.isSafeInteger(stamp.wall)||stamp.wall<0||!Number.isSafeInteger(stamp.counter)||stamp.counter<0||typeof stamp.node!=='string'||!stamp.node||stamp.node.length>128)throw new Error('Invalid hybrid logical clock stamp');
 return stamp;
}
export function compareStamps(a,b){validateStamp(a);validateStamp(b);return a.wall-b.wall||a.counter-b.counter||(a.node<b.node?-1:a.node>b.node?1:0);}
export function canonical(value){
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object'&&Object.getPrototypeOf(value)!==Date.prototype)return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
 throw new Error('CRDT values must be JSON-compatible');
}
export class HybridClock{
 constructor(node,state={wall:0,counter:0}){validateStamp({...state,node});this.node=node;this.wall=state.wall;this.counter=state.counter;}
 tick(now,remote=null){
  if(!Number.isSafeInteger(now)||now<0)throw new Error('Clock time must be non-negative milliseconds');
  if(remote)validateStamp(remote);
  const wall=Math.max(now,this.wall,remote?.wall||0);
  let counter=wall===this.wall?this.counter+1:0;
  if(remote&&wall===remote.wall)counter=Math.max(counter,remote.counter+1);
  if(!Number.isSafeInteger(counter))throw new Error('Hybrid clock counter overflow');
  this.wall=wall;this.counter=counter;return this.state();
 }
 state(){return {wall:this.wall,counter:this.counter,node:this.node};}
}
function validKey(key){return key==='$alive'||(!key.startsWith('$')&&!forbidden.has(key)&&/^[a-zA-Z][a-zA-Z0-9_]{0,127}$/.test(key));}
export function validateRecord(record){
 if(!record||typeof record.id!=='string'||!record.id||record.id.length>1024||/[\r\n]/.test(record.id)||!record.registers||typeof record.registers!=='object'||Array.isArray(record.registers))throw new Error('Invalid CRDT event record');
 if(Object.keys(record.registers).length>256)throw new Error('Too many event fields');
 for(const [key,register] of Object.entries(record.registers)){
  if(!validKey(key)||!register||typeof register!=='object')throw new Error('Invalid CRDT field');
  validateStamp(register.stamp);
  if(register.deleted!==true&&!own(register,'value'))throw new Error('Register needs a value or deletion marker');
  if(register.deleted===true&&own(register,'value'))throw new Error('Deleted register cannot contain a value');
  if(key==='$alive'&&(register.deleted||typeof register.value!=='boolean'))throw new Error('Invalid event lifecycle register');
  if(!register.deleted)canonical(register.value);
 }
 return record;
}
export function mergeRecords(left,right){
 if(!left)return structuredClone(validateRecord(right));if(!right)return structuredClone(validateRecord(left));
 validateRecord(left);validateRecord(right);if(left.id!==right.id)throw new Error('Cannot merge different events');
 const registers={};
 for(const key of new Set([...Object.keys(left.registers),...Object.keys(right.registers)])){
  const a=left.registers[key],b=right.registers[key];let winner=a||b;
  if(a&&b){const order=compareStamps(a.stamp,b.stamp);winner=order>0?a:order<0?b:canonical(a)>=canonical(b)?a:b;}
  Object.defineProperty(registers,key,{value:structuredClone(winner),enumerable:true,writable:true,configurable:true});
 }
 return {id:left.id,registers};
}
export function materialize(record){
 validateRecord(record);if(record.registers.$alive?.value!==true)return null;
 const event={id:record.id};
 for(const [key,register] of Object.entries(record.registers))if(key!=='$alive'&&!register.deleted)event[key]=structuredClone(register.value);
 return event;
}
export function latestStamp(record){validateRecord(record);return Object.values(record.registers).reduce((latest,r)=>!latest||compareStamps(r.stamp,latest)>0?r.stamp:latest,null);}
export function writeFields(record,patch,clock,now){
 const next=record?structuredClone(validateRecord(record)):{id:patch.id,registers:{}};
 for(const [key,value] of Object.entries(patch)){
  if(key==='id')continue;if(!validKey(key))throw new Error(`Invalid CRDT field: ${key}`);
  next.registers[key]=value===undefined?{deleted:true,stamp:clock.tick(now)}:{value:structuredClone(value),stamp:clock.tick(now)};
 }
 return validateRecord(next);
}
/** Diff against the editor's baseline, NOT the latest shared DB snapshot. */
export function diffEvents(before,after){
 const old=new Map(before.map(e=>[e.id,e])),next=new Map(after.map(e=>[e.id,e])),changes=[];
 if(next.size!==after.length)throw new Error('Duplicate event IDs');
 for(const [id,event] of next){const previous=old.get(id),patch={};
  for(const key of new Set([...Object.keys(previous||{}),...Object.keys(event)])){
   if(key==='id')continue;const a=previous?.[key],b=event[key];
   if(a===undefined&&b===undefined)continue;if(a===undefined||b===undefined||canonical(a)!==canonical(b))patch[key]=b;
  }
  if(!previous)patch.$alive=true;
  if(Object.keys(patch).length)changes.push({id,patch});
 }
 for(const id of old.keys())if(!next.has(id))changes.push({id,patch:{$alive:false}});
 return changes;
}
