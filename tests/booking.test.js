import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingSlots,validatePage,validateGuest,bookingEvent} from '../src/lib/engines/bookingEngine.js';
import {parityCases} from '../src/lib/engines/parityCases.js';
const fixture=parityCases.find(v=>v.id==='booking-basic').input;
const guest={name:' Guest ',email:'guest@example.com',requestId:'request_1234567890',start:'2026-12-10T09:00:00Z',answers:{topic:'Hello'}};
test('page validation is non-mutating and rejects invalid settings',()=>{
 const before=structuredClone(fixture.page);assert.deepEqual(validatePage(before),fixture.page);assert.deepEqual(before,fixture.page);
 for(const patch of [{slug:'../secret'},{timeZone:'Not/AZone'},{dateEnd:'2027-12-10'},{bufferBefore:-1},{minNotice:1.5},{types:[]},{weeklyHours:{4:[['24:15','25:00']]}}])assert.throws(()=>validatePage({...fixture.page,...patch}));
});
test('guest validation requires custom answers and explicit UTC, normalizes data',()=>{
 const type={...fixture.page.types[0],questions:[{id:'topic',label:'Topic?',required:true}]};
 assert.equal(validateGuest(guest,type).name,'Guest');assert.equal(validateGuest(guest,type).start,'2026-12-10T09:00:00.000Z');
 for(const patch of [{email:'invalid'},{requestId:'short'},{start:'2026-12-10T09:00:00'},{start:'2026-02-30T09:00:00Z'},{answers:{}},{answers:{topic:'x'.repeat(2001)}}])assert.throws(()=>validateGuest({...guest,...patch},type));
});
test('availability applies minimum notice and requires explicit reference',()=>{
 assert.equal(bookingSlots({...fixture,now:'2026-12-10T09:01:00Z',page:{...fixture.page,minNotice:15}})[0].start,'2026-12-10T09:30:00.000Z');
 assert.throws(()=>bookingSlots({...fixture,now:undefined}));assert.throws(()=>bookingSlots({...fixture,typeId:'missing'}));
});
test('asymmetric buffers exclude unsafe starts and accept exact boundaries',()=>{
 const result=bookingSlots({...fixture,page:{...fixture.page,weeklyHours:{4:[['08:00','12:00']]},bufferBefore:15,bufferAfter:30},busy:[['2026-12-10T09:00:00Z','2026-12-10T10:00:00Z']]});
 assert.ok(result.some(s=>s.start==='2026-12-10T10:15:00.000Z'));
 assert.ok(result.every(s=>Date.parse(s.end)+30*60000<=Date.parse('2026-12-10T09:00:00Z')||Date.parse(s.start)-15*60000>=Date.parse('2026-12-10T10:00:00Z')));
});
test('booking mapping is pinned and preserves confirmation state',()=>{
 const event=bookingEvent({id:'abc',typeName:'Intro',guestName:'Guest',status:'pending',start:guest.start,end:'2026-12-10T09:30:00Z',timeZone:'UTC'});
 assert.equal(event.status,'TENTATIVE');assert.equal(event.pinned,true);assert.equal(event.flexible,false);
});
