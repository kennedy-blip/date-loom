import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBookingHTTPHandler,createSupabaseBookingTransport} from '../src/lib/api/bookingHTTP.js';
const request=(body,headers={})=>new Request('https://example.test',{method:'POST',body:typeof body==='string'?body:JSON.stringify(body),headers:{'content-type':'application/json',...headers}});
test('HTTP adapter refuses to start without durable guest admission',()=>{assert.throws(()=>createBookingHTTPHandler({service:{}}),/admission/);});
test('HTTP adapter validates method, content type, JSON and size before service access',async()=>{
 let called=0;const handler=createBookingHTTPHandler({admit:async()=>true,service:{execute:async()=>{called++;return {status:200,body:{}};}}});
 assert.equal((await handler(new Request('https://example.test'))).status,405);
 assert.equal((await handler(request('{}',{'content-type':'text/plain'}))).status,415);
 assert.equal((await handler(request('not json'))).status,400);
 assert.equal((await handler(request('x'.repeat(192*1024+1)))).status,413);assert.equal(called,0);
 assert.equal((await handler(new Request('https://example.test',{method:'OPTIONS'}))).status,204);
});
test('HTTP adapter applies quota before public requests, ignores supplied actors and forwards only bearer token',async()=>{
 const calls=[];const handler=createBookingHTTPHandler({admit:async slug=>{calls.push(slug);return false;},service:{execute:async(input,token)=>{calls.push(token);return {status:200,body:{success:true}};}}});
 assert.equal((await handler(request({action:'availability',slug:'test-page'}))).status,429);
 assert.deepEqual(calls,['test-page']);
 const response=await handler(request({action:'list',actor:'forged'},{authorization:'Bearer verified.jwt.token'}));assert.equal(response.status,200);assert.equal(calls[1],'verified.jwt.token');assert.equal(response.headers.get('cache-control'),'no-store');
});
test('HTTP adapter hides transport errors and private keys',async()=>{
 const handler=createBookingHTTPHandler({admit:async()=>{throw new Error('private secret key here');},service:{}});
 const result=await handler(request({action:'availability',slug:'test-page'}));assert.equal(result.status,503);assert.equal((await result.text()).includes('private secret'),false);
});
test('Supabase adapter verifies caller identity separately from service-role SQL access',async()=>{
 const calls=[];const transport=createSupabaseBookingTransport({url:'https://project.supabase.co',serviceKey:'server-secret',publicKey:'public-key',fetchFn:async(url,options)=>{
  calls.push({url:String(url),...options});
  if(String(url).endsWith('/auth/v1/user'))return new Response(JSON.stringify({id:'verified-user'}));
  return new Response(JSON.stringify({pages:[],bookings:[]}));
 }});
 assert.equal((await transport.service.execute({action:'list',actor:'forged'},'user-token')).status,200);
 assert.equal(calls[0].headers.authorization,'Bearer user-token');assert.equal(calls[0].headers.apikey,'public-key');
 assert.equal(calls[1].headers.authorization,'Bearer server-secret');assert.equal(JSON.parse(calls[1].body).actor,'verified-user');
});
test('oversized input returns promptly even when stream cancellation never settles',async()=>{
 const handler=createBookingHTTPHandler({admit:async()=>true,service:{execute:async()=>{throw new Error('Must not execute');}}});
 for(const withLength of [true,false]){
  let cancelled=false;
  const body=new ReadableStream({start(controller){if(!withLength)controller.enqueue(new Uint8Array(192*1024+1));},cancel(){cancelled=true;return new Promise(()=>{});}});
  const req=new Request('https://example.test',{method:'POST',duplex:'half',headers:{'content-type':'application/json',...(withLength?{'content-length':String(192*1024+1)}:{})},body});
  let timer;
  try{const result=await Promise.race([handler(req),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Cancellation stalled response')),2000);})]);assert.equal(result.status,413);assert.equal(cancelled,true);}finally{clearTimeout(timer);}
 }
});
