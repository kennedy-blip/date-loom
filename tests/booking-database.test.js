import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
let db;
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const config={slug:'database-test',title:'Test',bufferBefore:15,bufferAfter:15,minNotice:0};
const rpc=async(action,actor,payload)=>(await db.query('select public.dateloom_gateway($1,$2::uuid,$3::jsonb) as result',[action,actor,JSON.stringify(payload)])).rows[0].result;
let page;
before(async()=>{
 db=new PGlite();await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);');
 await db.query('insert into auth.users values($1),($2)',[owner,other]);
 for(const name of ['202612100001_dateloom_private_foundation.sql','202612100002_dateloom_gateway.sql','202612100003_dateloom_admission.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
 page=await rpc('owner-save',owner,{config,busy:[],published:true,revision:null});
});
after(async()=>{await db?.close();});
test('database isolates owners, private schema and gateway roles',async()=>{
 assert.equal((await rpc('owner-list',other,{})).pages.length,0);
 await assert.rejects(()=>rpc('owner-save',other,{config,busy:[],published:true,revision:page.revision}),/SLUG_UNAVAILABLE/);
 const {rows}=await db.query("select has_schema_privilege('anon','dateloom','usage') as schema_access, has_function_privilege('authenticated','public.dateloom_gateway(text,uuid,jsonb)','execute') as rpc_access");
 assert.deepEqual(rows[0],{schema_access:false,rpc_access:false});
});
test('database enforces revision checks and rolls back invalid busy snapshots',async()=>{
 await assert.rejects(()=>rpc('owner-save',owner,{config,busy:[],published:true}),/REVISION_CONFLICT/);
 await assert.rejects(()=>rpc('owner-save',owner,{config,busy:[],published:true,revision:page.revision+1}),/REVISION_CONFLICT/);
 await assert.rejects(()=>rpc('owner-save',owner,{config,busy:[['2030-01-01T11:00Z','2030-01-01T10:00Z']],published:true,revision:page.revision}),/check constraint/);
 assert.equal((await rpc('owner-list',owner,{})).pages[0].revision,page.revision);
});
const request={slug:config.slug,requestId:'booking_database_request_1',typeId:'intro',name:'Guest',email:'guest@example.com',answers:{},start:'2030-01-01T10:00:00Z',end:'2030-01-01T10:30:00Z',revision:1,meetingUrl:'https://meet.jit.si/dateloom-test'};
let booking;
test('database reserves once, rejects overlaps, and enforces payload-bound idempotency',async()=>{
 booking=await rpc('reserve',null,request);assert.equal(booking.status,'pending');
 assert.equal((await rpc('reserve',null,request)).id,booking.id);
 await assert.rejects(()=>rpc('reserve',null,{...request,name:'Another person'}),/IDEMPOTENCY_CONFLICT/);
 await assert.rejects(()=>rpc('reserve',null,{...request,requestId:'booking_database_request_2'}),/SLOT_UNAVAILABLE/);
 await assert.rejects(()=>rpc('reserve',null,{...request,requestId:'booking_database_request_3',start:'2030-01-01T10:30:00Z',end:'2030-01-01T11:00:00Z'}),/SLOT_UNAVAILABLE/);
 const snapshot=await rpc('public-page',null,{slug:config.slug});assert.equal(snapshot.reserved.length,1);assert.equal(JSON.stringify(snapshot).includes('guest@example.com'),false);
});
test('database scopes status changes and prevents terminal reactivation',async()=>{
 await assert.rejects(()=>rpc('owner-status',other,{id:booking.id,status:'confirmed'}),/NOT_FOUND/);
 assert.equal((await rpc('owner-status',owner,{id:booking.id,status:'confirmed'})).status,'confirmed');
 assert.equal((await rpc('owner-status',owner,{id:booking.id,status:'cancelled'})).status,'cancelled');
 await assert.rejects(()=>rpc('owner-status',owner,{id:booking.id,status:'confirmed'}),/INVALID_TRANSITION/);
 assert.equal((await rpc('reserve',null,{...request,requestId:'booking_database_request_4'})).status,'pending');
});
test('database closes publication and stale-snapshot reservation paths',async()=>{
 await db.query("update dateloom.pages set busy_updated_at=now()-interval '11 minutes' where id=$1",[page.id]);
 await assert.rejects(()=>rpc('public-page',null,{slug:config.slug}),/AVAILABILITY_STALE/);
 await assert.rejects(()=>rpc('reserve',null,{...request,requestId:'booking_database_request_5'}),/AVAILABILITY_STALE/);
 await rpc('owner-unpublish',owner,{slug:config.slug});
 await assert.rejects(()=>rpc('public-page',null,{slug:config.slug}),/NOT_FOUND/);
 assert.equal((await rpc('receipt',null,{slug:config.slug,requestId:request.requestId})).id,booking.id);
});
test('durable admission caps public attempts without growing per-visitor records',async()=>{
 const admit=async slug=>(await db.query('select public.dateloom_admit($1) as allowed',[slug])).rows[0].allowed;
 assert.equal(await admit('no-such-page'),false);
 await db.exec('begin');
 for(let i=0;i<120;i++)assert.equal(await admit(config.slug),true);
 assert.equal(await admit(config.slug),false);assert.equal(await admit(config.slug),false);
 assert.equal((await db.query('select count(*)::int as n from dateloom.request_buckets')).rows[0].n,1);
 await db.exec("update dateloom.request_buckets set bucket=now()-interval '2 minutes'");
 assert.equal(await admit(config.slug),true);
 await db.exec('commit');
});

test('gateway works under service_role and is not callable under browser roles',async()=>{
 await db.exec('begin; set local role service_role');
 try{
  const created=await rpc('owner-save',other,{config:{...config,slug:'service-role-test'},busy:[],revision:null,published:false});
  assert.equal(created.owner_id,other);
 }finally{await db.exec('rollback');}
 for(const role of ['anon','authenticated']){
  await db.exec(`begin; set local role ${role}`);
  try{await assert.rejects(()=>rpc('owner-list',owner,{}),/permission denied/);}finally{await db.exec('rollback');}
 }
});
