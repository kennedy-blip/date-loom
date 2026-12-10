import {test} from 'node:test';import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';import {existsSync} from 'node:fs';
import {verifyPython} from '../src/lib/engines/pythonParity.js';
const executable=process.env.PYTHON||(existsSync('.venv/bin/python')?'.venv/bin/python':'python3');
const python=spawnSync(executable,['-c','import json; from api.dateloom import parity_payload; print(json.dumps(parity_payload(), ensure_ascii=False))'],{encoding:'utf8',timeout:30000});
assert.equal(python.status,0,python.stderr);const payload=JSON.parse(python.stdout);
const json=value=>new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json'}});
test('client independently checks full actual Python output and sends no calendar data',async()=>{
 const report=await verifyPython({online:true,fetcher:async(url,options)=>{assert.equal(url,'/api/dateloom?action=parity');assert.equal(options.body,undefined);assert.equal(options.cache,'no-store');return json(payload);}});
 assert.equal(report.passed,true);assert.equal(report.results.length,12);assert.equal(report.runtime.version,payload.runtime.version);
});
test('server passing flags cannot conceal wrong actual outputs',async()=>{const changed=structuredClone(payload);changed.vectors.find(v=>v.engine==='parser').actual.title='Incorrect';changed.vectors.forEach(v=>v.goldenPassed=true);const report=await verifyPython({online:true,fetcher:async()=>json(changed)});assert.equal(report.passed,false);assert.ok(report.results.some(v=>!v.passed));});
test('stale and duplicate fixtures fail closed',async()=>{const stale=structuredClone(payload);stale.vectors[0].input.rrule='FREQ=DAILY;COUNT=1';await assert.rejects(verifyPython({online:true,fetcher:async()=>json(stale)}),/stale/);const duplicate=structuredClone(payload);duplicate.vectors[1]=duplicate.vectors[0];await assert.rejects(verifyPython({online:true,fetcher:async()=>json(duplicate)}),/duplicate/);});
test('offline verification never sends a request',async()=>{let called=false;await assert.rejects(verifyPython({online:false,fetcher:async()=>{called=true;return json(payload);}}),/Offline/);assert.equal(called,false);});
test('missing API and SPA fallback HTML are not reported as parity success',async()=>{await assert.rejects(verifyPython({online:true,fetcher:async()=>new Response('missing',{status:404})}),/404/);await assert.rejects(verifyPython({online:true,fetcher:async()=>new Response('<html>app</html>',{status:200,headers:{'content-type':'text/html'}})}),/did not return JSON/);});
test('timeout is explicit and cancellable',async()=>{await assert.rejects(verifyPython({online:true,timeout:5,fetcher:async(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))))}),/timed out/);});
