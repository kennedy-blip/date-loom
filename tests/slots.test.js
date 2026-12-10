import {test} from 'node:test';import assert from 'node:assert/strict';
import {findSlots,subtractIntervals,intersectIntervals,workingWindows} from '../src/lib/engines/slotFinder.js';
const hours={2:[['09:00','17:00']]};
export const goldenInput={attendees:[{id:'a',name:'A',timeZone:'America/New_York',workingHours:hours,busy:[['2025-01-07T13:00:00Z','2025-01-07T15:00:00Z']]},{id:'b',name:'B',timeZone:'Europe/Berlin',workingHours:hours,busy:[['2025-01-07T18:00:00Z','2025-01-07T19:00:00Z']]}],rangeStart:'2025-01-07T00:00:00Z',rangeEnd:'2025-01-08T00:00:00Z',duration:45};
test('sweep complement handles overlapping/nested/adjacent intervals',()=>assert.deepEqual(subtractIntervals([[0,100]],[[5,20],[10,15],[20,30],[70,200]]),[[0,5],[30,70]]));
test('intersection is half-open',()=>assert.deepEqual(intersectIntervals([[0,10],[20,30]],[[5,20],[25,40]]),[[5,10],[25,30]]));
test('original golden vector never offers its conflicting 14 UTC slot',()=>{const slots=findSlots(goldenInput);assert.ok(slots.length);for(const slot of slots){assert.ok(slot.start>='2025-01-07T15:00:00.000Z');assert.ok(slot.end<='2025-01-07T16:00:00.000Z');assert.match(slot.explanation,/working-hour fit/);assert.match(slot.explanation,/fair/);}assert.ok(!slots.some(s=>s.start==='2025-01-07T14:00:00.000Z'));});
test('NYC/Berlin clean availability begins 14 UTC in winter',()=>{const slots=findSlots({...goldenInput,attendees:goldenInput.attendees.map(a=>({...a,busy:[]}))});assert.equal(slots[0].start,'2025-01-07T14:00:00.000Z');});
test('no overlapping working hours returns no slots',()=>{const slots=findSlots({...goldenInput,attendees:[{name:'NY',timeZone:'America/New_York',workingHours:{2:[['16:00','17:00']]}},{name:'Berlin',timeZone:'Europe/Berlin',workingHours:hours}]});assert.deepEqual(slots,[]);});
test('working windows follow local time across DST',()=>{const a={timeZone:'America/New_York',workingHours:{0:[['09:00','17:00']]}};assert.equal(new Date(workingWindows(a,'2025-03-09T00:00:00Z','2025-03-10T00:00:00Z')[0][0]).toISOString(),'2025-03-09T13:00:00.000Z');});
test('focus and asymmetric buffers are hard constraints',()=>{const input={...goldenInput,bufferBefore:10,bufferAfter:20,attendees:[{name:'Me',timeZone:'UTC',workingHours:{2:[['09:00','13:00']]},busy:[['2025-01-07T10:00:00Z','2025-01-07T10:30:00Z']],focus:[['2025-01-07T12:00:00Z','2025-01-07T13:00:00Z']]}]};const slots=findSlots({...input,limit:100});assert.ok(slots.length);for(const s of slots){assert.ok(s.start>='2025-01-07T09:10:00.000Z');assert.ok(s.end<='2025-01-07T11:50:00.000Z');assert.ok(s.end<='2025-01-07T09:50:00.000Z'||s.start>='2025-01-07T10:40:00.000Z');}});
test('overnight availability spans civil date boundary',()=>{const windows=workingWindows({timeZone:'UTC',workingHours:{1:[['22:00','02:00']]}},'2025-01-07T00:00:00Z','2025-01-08T00:00:00Z');assert.deepEqual(windows,[[Date.parse('2025-01-07T00:00:00Z'),Date.parse('2025-01-07T02:00:00Z')]]);});
test('invalid duration, zone, hours and range rejected',()=>{assert.throws(()=>findSlots({...goldenInput,duration:0}));assert.throws(()=>findSlots({...goldenInput,rangeEnd:goldenInput.rangeStart}));assert.throws(()=>workingWindows({timeZone:'Imaginary/City'},goldenInput.rangeStart,goldenInput.rangeEnd));assert.throws(()=>workingWindows({timeZone:'UTC',workingHours:{2:[['25:00','30:00']]}},goldenInput.rangeStart,goldenInput.rangeEnd));});
test('randomized interval property: every candidate preserves all attendee exclusions',()=>{
 let seed=55;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const origin=Date.parse('2025-01-07T00:00:00Z'),minute=60000;
 for(let run=0;run<30;run++){
  const attendees=Array.from({length:3},(_,i)=>({name:`Person ${i}`,timeZone:'UTC',workingHours:{2:[['09:00','17:00']]},busy:Array.from({length:3},()=>{const from=origin+(9*60+Math.floor(random()*7*60))*minute;return [from,from+30*minute];}),focus:i===0?[[origin+12*60*minute,origin+13*60*minute]]:[]}));
  const slots=findSlots({...goldenInput,attendees,duration:30,bufferBefore:5,bufferAfter:10});
  for(const slot of slots){const start=Date.parse(slot.start),end=Date.parse(slot.end);assert.equal(start%(5*minute),0);assert.equal(end-start,30*minute);for(const attendee of attendees)for(const [a,b] of [...attendee.busy,...attendee.focus])assert.ok(end+10*minute<=a||start-5*minute>=b);}
 }
});
