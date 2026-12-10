import {createBookingService} from './bookingService.js';
const MAX_BODY=192*1024;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type, apikey'};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,...(status===429?{'retry-after':'60'}:{}),...(status===405?{allow:'POST, OPTIONS'}:{})}});
async function readJSON(request){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw {status:415,message:'Send application/json'};
 const size=Number(request.headers.get('content-length'));if(Number.isFinite(size)&&size>MAX_BODY){request.body?.cancel().catch(()=>{});throw {status:413,message:'Request too large'};}
 const reader=request.body?.getReader();if(!reader)throw {status:400,message:'A request body is required'};
 const chunks=[];let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_BODY){reader.cancel().catch(()=>{});throw {status:413,message:'Request too large'};}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw {status:400,message:'Invalid JSON body'};}
}
/** A durable admission callback is mandatory before public HTTP can be enabled. */
export function createBookingHTTPHandler({service,admit}){
 if(typeof admit!=='function')throw new Error('Durable guest admission/rate limiter is required');
 return async request=>{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return response({error:'Use POST'},405);
  try{
   const input=await readJSON(request);
   if(['availability','reserve','receipt'].includes(input?.action)){
    if(typeof input.slug!=='string'||!/^[a-z0-9][a-z0-9-]{2,47}$/.test(input.slug))return response({error:'Invalid page slug'},400);
    if(!await admit(input.slug))return response({error:'Too many requests or page unavailable. Try later.'},429);
   }
   const authorization=request.headers.get('authorization')||'';
   const token=/^Bearer ([A-Za-z0-9._-]+)$/i.exec(authorization)?.[1];
   const result=await service.execute(input,token);return response(result.body,result.status);
  }catch(error){return response({error:error.status?error.message:'Booking service is temporarily unavailable'},error.status||503);}
 };
}
/** Server-only transport: never include a service key in browser code/config. */
export function createSupabaseBookingTransport({url,serviceKey,publicKey,fetchFn=globalThis.fetch}){
 const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/')throw new Error('Use a secure Supabase project URL');
 async function post(name,params){
  const result=await fetchFn(new URL(`/rest/v1/rpc/${name}`,base),{method:'POST',headers:{apikey:serviceKey,authorization:`Bearer ${serviceKey}`,'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(10000)});
  if(!result.ok){let detail;try{detail=await result.json();}catch{}throw new Error(detail?.message||'Database request failed');}
  return result.json();
 }
 const rpc=(action,actor,payload)=>post('dateloom_gateway',{action,actor,payload});
 const authenticate=async token=>{
  const result=await fetchFn(new URL('/auth/v1/user',base),{headers:{apikey:publicKey,authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
  if(result.status===401||result.status===403)return null;if(!result.ok)throw new Error('Auth request failed');return result.json();
 };
 return {service:createBookingService({rpc,authenticate}),admit:slug=>post('dateloom_admit',{page_slug:slug})};
}
