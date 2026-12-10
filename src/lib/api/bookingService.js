import {validatePage,validateGuest,bookingSlots} from '../engines/bookingEngine.js';
import {unionIntervals} from '../engines/slotFinder.js';
import {instantToWall} from '../engines/wallClock.js';
const canonicalOutput=value=>JSON.stringify(value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
class ServiceError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const slug=value=>{if(typeof value!=='string'||!/^[a-z0-9][a-z0-9-]{2,47}$/.test(value))throw new ServiceError('Invalid page slug');return value;};
const errors={NOT_FOUND:404,AUTH_REQUIRED:401,SLUG_UNAVAILABLE:409,REVISION_CONFLICT:409,IDEMPOTENCY_CONFLICT:409,SLOT_UNAVAILABLE:409,AVAILABILITY_STALE:409,INVALID_TRANSITION:409,PAGE_LIMIT:409};
export function publicReceipt(record){return {id:record.id,typeId:record.type_id,start:new Date(record.starts_at).toISOString(),end:new Date(record.ends_at).toISOString(),status:record.status,meetingUrl:record.status==='confirmed'?(record.meeting_url||''):''};}
/** Inject verified identity + private RPC transport. Never accept an actor from input. */
export function createBookingService({rpc,authenticate,now=Date.now,makeId=()=>crypto.randomUUID()}){
 const call=async(action,actor,payload)=>{try{return await rpc(action,actor,payload);}catch(error){const code=Object.keys(errors).find(code=>error.message?.includes(code));if(code)throw new ServiceError(code,errors[code]);throw new ServiceError('Booking storage is unavailable',503);}};
 async function owner(token){if(!token)throw new ServiceError('Sign in to manage booking pages',401);let user;try{user=await authenticate(token);}catch{throw new ServiceError('Authentication service is unavailable',503);}if(!user?.id)throw new ServiceError('Your session has expired. Sign in again.',401);return user.id;}
 async function run(input,token){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new ServiceError('Invalid request');
  if(input.action==='list')return call('owner-list',await owner(token),{});
  if(input.action==='save'){
   const actor=await owner(token),config=validatePage(input.page);
   if(typeof input.published!=='boolean')throw new ServiceError('Choose whether to publish');
   if(input.revision!==null&&(!Number.isSafeInteger(input.revision)||input.revision<1))throw new ServiceError('A page revision is required');
   if(!Array.isArray(input.busy)||input.busy.length>2000)throw new ServiceError('Use at most 2,000 busy intervals');
   const busy=unionIntervals(input.busy).map(([a,b])=>[new Date(a).toISOString(),new Date(b).toISOString()]);
   const lower=Date.parse(config.dateStart)-2*86400000,upper=Date.parse(config.dateEnd)+3*86400000;
   if(busy.some(([a,b])=>Date.parse(a)<lower||Date.parse(b)>upper))throw new ServiceError('Busy snapshot must be clipped to the booking date range');
   return call('owner-save',actor,{config,busy,published:input.published,revision:input.revision});
  }
  if(input.action==='unpublish')return call('owner-unpublish',await owner(token),{slug:slug(input.slug)});
  if(input.action==='status'){
   const actor=await owner(token);if(!uuid(input.id)||!['confirmed','declined','cancelled'].includes(input.status))throw new ServiceError('Invalid booking status change');
   return call('owner-status',actor,{id:input.id,status:input.status});
  }
  if(!['availability','reserve','receipt'].includes(input.action))throw new ServiceError('Unknown action');
  const pageSlug=slug(input.slug);
  if(input.action==='receipt'||input.action==='reserve'){
   if(!uuid(input.requestId))throw new ServiceError('Use a UUID v4 request token');
   let previous;
   try{previous=await call('receipt',null,{slug:pageSlug,requestId:input.requestId});}catch(error){if(error.status!==404)throw error;}
   if(input.action==='receipt'){if(!previous)throw new ServiceError('NOT_FOUND',404);return publicReceipt(previous);}
   if(previous){
    const guest=validateGuest(input,{questions:Object.keys(previous.answers).map(id=>({id,required:false}))});
    if(previous.type_id!==input.typeId||new Date(previous.starts_at).toISOString()!==guest.start||previous.guest_name!==guest.name||previous.guest_email!==guest.email||canonicalOutput(previous.answers)!==canonicalOutput(guest.answers))throw new ServiceError('IDEMPOTENCY_CONFLICT',409);
    return publicReceipt(previous);
   }
  }
  const snapshot=await call('public-page',null,{slug:pageSlug}),page=validatePage(snapshot.page.config),typeId=input.typeId||page.types[0].id;
  const type=page.types.find(t=>t.id===typeId);if(!type)throw new ServiceError('Unknown meeting type');
  const guest=input.action==='reserve'?validateGuest(input,type):null;
  const date=guest?instantToWall(guest.start,page.timeZone).slice(0,10):input.date||page.dateStart;
  const reference=now();
  const slots=bookingSlots({page,typeId,date,now:reference,busy:snapshot.busy,reserved:snapshot.reserved});
  if(!guest)return {page,typeId,date,slots,revision:snapshot.page.revision,serverTime:new Date(reference).toISOString(),availabilityExpiresAt:new Date(Date.parse(snapshot.page.busy_updated_at)+600000).toISOString()};
  const chosen=slots.find(slot=>slot.start===guest.start);if(!chosen)throw new ServiceError('SLOT_UNAVAILABLE',409);
  const record=await call('reserve',null,{slug:pageSlug,typeId,...guest,end:chosen.end,revision:snapshot.page.revision,meetingUrl:type.location==='jitsi'?`https://meet.jit.si/dateloom-${makeId()}`:null});
  return publicReceipt(record);
 }
 return {async execute(input,token){try{return {status:200,body:await run(input,token)};}catch(error){if(error instanceof ServiceError)return {status:error.status,body:{error:error.message}};return {status:400,body:{error:error.message||'Invalid request'}};}}};
}
