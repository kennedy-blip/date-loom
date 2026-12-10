import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFreeBusy} from '../src/lib/engines/freeBusy.js';
import {exportICS} from '../src/lib/engines/ics.js';
const event={id:'private',title:'Sensitive appointment 🌱',description:'Private details',start:'2025-01-06T10:00:00Z',end:'2025-01-06T11:00:00Z',rrule:'FREQ=WEEKLY',calendar:'focus',timeZone:'UTC'};
const code=value=>'LOOM-CAL://v1:'+Buffer.from(JSON.stringify(value)).toString('base64url');
test('free/busy accepts base64url arrays and metadata envelopes',()=>{for(const data of [[event],{calendar:{name:'Team'},events:[event]}]){const result=readFreeBusy(code(data));assert.equal(result.length,1);assert.equal(result[0].rrule,event.rrule);assert.equal(result[0].title,'Busy');assert.equal(result[0].description,undefined);}});
test('ICS freebusy strips private text but preserves recurrence and shield',()=>{const result=readFreeBusy(exportICS([event]));assert.equal(result[0].title,'Busy');assert.equal(result[0].calendar,'focus');assert.equal(result[0].timeZone,'UTC');});
test('bad share payloads rejected',()=>{assert.throws(()=>readFreeBusy('LOOM-CAL://v1:bad'));assert.throws(()=>readFreeBusy(code({events:[{id:'a'}]})));});
