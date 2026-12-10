import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBookingClient,bookingEndpoint} from '../src/lib/booking/client.js';
import {bookingBusySnapshot,reconcileBookings} from '../src/lib/booking/reconcile.js';
import {parityCases} from '../src/lib/engines/parityCases.js';
const page=structuredClone(parityCases.find(v=>v.id==='booking-basic').input.page);
const ownerPage={id:'page-id',config:page};
const row={id:'row-id',page_id:ownerPage.id,type_id:'intro',guest_name:'Guest',starts_at:'2026-12-10T09:00:00Z',ends_at:'2026-12-10T09:30:00Z',status:'confirmed',meeting_url:'https://meet.jit.si/dateloom-test'};
test('booking session is memory-only, scoped to owner calls, expires and can be forgotten',async()=>{
 let now=0;const calls=[];const client=createBookingClient({now:()=>now,fetchFn:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(String(url).includes('/auth/')?{access_token:'user-token',expires_in:60,user:{id:'user-id',email:'owner@example.com'}}:{}));}});
 await assert.rejects(()=>client.call({action:'list'},{owner:true}),/Sign in/);
 await client.signIn('owner@example.com','not-persisted');await client.call({action:'list'},{owner:true});await client.call({action:'receipt',slug:page.slug,requestId:'id'});
 assert.equal(calls[1].url,bookingEndpoint);assert.equal(calls[1].options.headers.authorization,'Bearer user-token');assert.equal(calls[2].options.headers.authorization,undefined);
 assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.referrerPolicy,'no-referrer');
 now=60001;assert.equal(client.currentSession(),null);await client.signIn('owner@example.com','not-persisted');client.forgetSession();assert.equal(client.currentSession(),null);
});
test('offline calls never queue or send; ambiguous transport errors preserve uncertainty',async()=>{
 let calls=0;const offline=createBookingClient({online:()=>false,fetchFn:async()=>{calls++;}});await assert.rejects(()=>offline.call({action:'reserve'}),/Connectivity/);assert.equal(calls,0);
 const failing=createBookingClient({fetchFn:async()=>{throw new Error('network details');}});await assert.rejects(()=>failing.call({action:'reserve'}),error=>error.status===0&&/retry without changing/.test(error.message));
});
test('availability responses must include a valid page and valid slot endpoints',async()=>{
 for(const slots of [[{start:row.starts_at,end:'invalid'}],[{start:'invalid',end:row.ends_at}],[{start:row.ends_at,end:row.starts_at}]]){
  const client=createBookingClient({fetchFn:async()=>new Response(JSON.stringify({page,slots}))});await assert.rejects(()=>client.call({action:'availability'}),/Invalid availability/);
 }
});
test('busy snapshots clip to host range, include focus and exclude free/cancelled events',()=>{
 const events=[{id:'busy',start:'2026-12-09T23:00:00Z',end:'2026-12-10T09:30:00Z'},{id:'focus',calendar:'focus',start:'2026-12-10T10:00:00Z',end:'2026-12-10T11:00:00Z'},{id:'free',availability:'free',start:'2026-12-10T11:00:00Z',end:'2026-12-10T12:00:00Z'},{id:'cancelled',status:'CANCELLED',start:'2026-12-10T12:00:00Z',end:'2026-12-10T13:00:00Z'}];
 assert.deepEqual(bookingBusySnapshot(events,page),[['2026-12-10T00:00:00.000Z','2026-12-10T09:30:00.000Z'],['2026-12-10T10:00:00.000Z','2026-12-10T11:00:00.000Z']]);
 assert.throws(()=>bookingBusySnapshot([{...events[0],rrule:'FREQ=INVALID'}],page),/unsafe/);
});
test('explicit reconciliation is idempotent, maps cancellations and does not overwrite local edits',()=>{
 const source={pages:[ownerPage],bookings:[row]};const first=reconcileBookings([],source);assert.equal(first.imported,1);assert.equal(first.events[0].status,'CONFIRMED');assert.equal(first.events[0].video,true);
 const repeated=reconcileBookings(first.events,source);assert.equal(repeated.events.length,1);assert.deepEqual(repeated.events,first.events);
 const cancelled=reconcileBookings(first.events,{...source,bookings:[{...row,status:'cancelled'}]});assert.equal(cancelled.events[0].status,'CANCELLED');assert.equal(cancelled.events[0].meetingUrl,'');
 const local=first.events.map(e=>({...e,title:'Local edit'}));const result=reconcileBookings(local,source);assert.equal(result.skipped,1);assert.equal(result.events[0].title,'Local edit');
 assert.equal(reconcileBookings([],{...source,bookings:[{...row,status:'pending'}]}).events.length,0);
 assert.throws(()=>reconcileBookings([],{...source,bookings:[{...row,ends_at:'invalid'}]}),/Event end/);
});

test('shareable guest links always use the verified public host, never native localhost',async()=>{
 const {guestBookingLink}=await import('../src/lib/booking/links.js');
 assert.equal(guestBookingLink('intro'),'https://date-loom-kmokaya864-5310.vercel.app/?book=intro');
 const url=new URL(guestBookingLink('a&receipt=private#token'));
 assert.equal(url.searchParams.get('book'),'a&receipt=private#token');assert.equal(url.hash,'');assert.equal([...url.searchParams].length,1);
 assert.throws(()=>guestBookingLink(''),/slug/);
});
