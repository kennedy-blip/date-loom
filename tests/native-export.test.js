import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportFile} from '../src/lib/platform/exportFile.js';
test('native export delegates to bridge and only claims chooser opened',async()=>{
 let called;const result=await exportFile('calendar','events.ics','text/calendar',{native:true,share:async options=>{called=options;}});
 assert.deepEqual(called,{content:'calendar',name:'events.ics'});assert.deepEqual(result,{chooserOpened:true});
});
test('native export propagates permission/chooser errors',async()=>{
 await assert.rejects(()=>exportFile('calendar','events.ics','text/calendar',{native:true,share:async()=>{throw new Error('No handler');}}),/No handler/);
});
test('web export requests download and removes temporary anchor',async()=>{
 const steps=[];const a={click(){steps.push('click');},remove(){steps.push('remove');}};
 const result=await exportFile('calendar','events.ics','text/calendar',{native:false,documentRef:{createElement:()=>a,body:{appendChild:()=>steps.push('append')}},urlAPI:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}}});
 assert.deepEqual(steps,['append','click','remove']);assert.equal(a.download,'events.ics');assert.equal(a.href,'blob:test');assert.deepEqual(result,{downloadRequested:true});
});
