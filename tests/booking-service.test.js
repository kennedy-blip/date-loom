import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createBookingService} from '../src/lib/api/bookingService.js';
import {parityCases} from '../src/lib/engines/parityCases.js';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let db,service;
const page={...structuredClone(parityCases.find(v=>v.id==='booking-basic').input.page),dateStart:'2030-01-01',dateEnd:'2030-01-10',slug:'service-test'};
page.types.push({...structuredClone(page.types[0]),id:'detailed',questions:[{id:'topic',label:'Topic?',required:true}]});
const request={action:'reserve',slug:page.slug,typeId:'intro',requestId:'33333333-3333-4333-8333-333333333333',name:'Guest',email:'guest@example.com',answers:{},start:'2030-01-01T09:00:00Z'};
before(async()=>{
 db=new PGlite();await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);');
 await db.query('insert into auth.users values($1),($2)',[owner,other]);
 for(const name of ['202612100001_dateloom_private_foundation.sql','202612100002_dateloom_gateway.sql','202612100003_dateloom_admission.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
 service=createBookingService({now:()=>Date.parse('2029-12-31T00:00:00Z'),authenticate:async token=>token==='owner'?{id:owner}:token==='other'?{id:other}:null,rpc:async(action,actor,payload)=>(await db.query('select public.dateloom_gateway($1,$2::uuid,$3::jsonb) as result',[action,actor,JSON.stringify(payload)])).rows[0].result});
});
after(async()=>{await db?.close();});
test('service never accepts caller-supplied owner IDs and requires explicit publication',async()=>{
 assert.equal((await service.execute({action:'list',actor:owner})).status,401);
 assert.equal((await service.execute({action:'save',page,busy:[],revision:null},'owner')).status,400);
 const result=await service.execute({action:'save',page,busy:[],revision:null,published:true,actor:other},'owner');
 assert.equal(result.status,200);assert.equal(result.body.owner_id,owner);
 assert.equal((await service.execute({action:'list'},'other')).body.pages.length,0);
});
test('guest sees only safe page configuration and slots, never raw busy intervals',async()=>{
 const result=await service.execute({action:'availability',slug:page.slug,date:'2030-01-01'});
 assert.equal(result.status,200);assert.equal(result.body.slots.length,3);
 assert.equal('busy' in result.body,false);assert.equal('owner_id' in result.body,false);assert.equal('reserved' in result.body,false);
});
let bookingId;
test('service reserves, retries idempotently, and rejects races against an already-taken slot',async()=>{
 const first=await service.execute(request);assert.equal(first.status,200,JSON.stringify(first));bookingId=first.body.id;
 assert.equal(first.body.status,'pending');assert.equal(first.body.meetingUrl,'','Pending guests must not get an unconfirmed meeting link');
 assert.equal('guest_email' in first.body,false);
 const retry=await service.execute(request);assert.equal(retry.body.id,bookingId);
 assert.equal((await service.execute({...request,name:'Another guest'})).status,409);
 const competitors=await Promise.all([4,5].map(n=>service.execute({...request,requestId:`${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`})));
 assert.ok(competitors.every(result=>result.status===409));
});
test('two attempts for the same new slot produce one reservation',async()=>{
 const attempts=await Promise.all(['99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'].map(requestId=>service.execute({...request,requestId,start:'2030-01-02T09:00:00Z'})));
 assert.deepEqual(attempts.map(result=>result.status).sort(),[200,409]);
});
test('service rejects forged slots and missing custom guest answers',async()=>{
 assert.equal((await service.execute({...request,requestId:'66666666-6666-4666-8666-666666666666',start:'2030-01-01T03:00:00Z'})).status,409);
 assert.equal((await service.execute({...request,requestId:'short'})).status,400);
 assert.equal((await service.execute({...request,email:'bad'})).status,400);
 assert.equal((await service.execute({...request,typeId:'detailed',requestId:'88888888-8888-4888-8888-888888888888'})).status,400);
});
test('owner can confirm; receipt token retrieves status; other owner cannot update',async()=>{
 assert.equal((await service.execute({action:'status',id:bookingId,status:'confirmed'},'other')).status,404);
 assert.equal((await service.execute({action:'status',id:bookingId,status:'confirmed'},'owner')).body.status,'confirmed');
 const receipt=await service.execute({action:'receipt',slug:page.slug,requestId:request.requestId});assert.equal(receipt.body.status,'confirmed');assert.ok(receipt.body.meetingUrl.startsWith('https://meet.jit.si/dateloom-'));
 assert.equal((await service.execute({action:'receipt',slug:page.slug,requestId:'77777777-7777-4777-8777-777777777777'})).status,404);
});
test('unpublishing blocks new guests but keeps existing private receipts accessible',async()=>{
 assert.equal((await service.execute({action:'unpublish',slug:page.slug},'owner')).status,200);
 assert.equal((await service.execute({action:'availability',slug:page.slug})).status,404);
 assert.equal((await service.execute(request)).body.id,bookingId);
});

test('authentication outages and invalid sessions fail closed without storage access',async()=>{
 let accessed=false;
 for(const authenticate of [async()=>null,async()=>{throw new Error('private upstream details');}]){
  const isolated=createBookingService({authenticate,rpc:async()=>{accessed=true;}});
  const result=await isolated.execute({action:'list'},'invalid-token');
  assert.ok([401,503].includes(result.status));assert.equal(JSON.stringify(result.body).includes('private upstream'),false);
 }
 assert.equal(accessed,false);
});
