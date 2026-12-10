// Anonymous deployed HTTP checks; not a substitute for browser/account acceptance.
import assert from 'node:assert/strict';
import {parityCases,evaluateCase,canonicalOutput,fixtureVersion} from '../src/lib/engines/parityCases.js';
const base='https://date-loom-kmokaya864-5310.vercel.app';
async function get(path){const response=await fetch(new URL(path,base),{redirect:'follow',signal:AbortSignal.timeout(45000)});assert.equal(response.status,200,`${path}: expected HTTP 200, got ${response.status}`);assert.equal(new URL(response.url).hostname,new URL(base).hostname,`${path}: redirected outside app (possibly deployment protection)`);return response;}
try{
 const html=await (await get('/')).text();assert.match(html,/id="app"/);assert.match(html,/name="referrer" content="no-referrer"/);console.log('PASS · public app shell without sign-in redirect');
 const guest=await (await get('/?book=smoke-unknown')).text();assert.match(guest,/id="app"/);console.log('PASS · query-based guest route serves app shell');
 const script=html.match(/src="([^"]+\.js)"/);assert.ok(script,'Missing bundled JS');const js=await get(script[1]);assert.match(js.headers.get('content-type'),/javascript/);assert.ok((await js.text()).length>100000);console.log('PASS · production JavaScript asset');
 const sw=await (await get('/sw.js')).text();assert.match(sw,/date-loom-build55-/);assert.ok(!sw.includes('__CACHE_VERSION__'));console.log('PASS · generated offline service worker');
 const response=await get('/api/dateloom?action=parity');assert.equal(response.headers.get('cache-control'),'no-store');const parity=await response.json();assert.equal(parity.service,'date-loom-python-parity');assert.equal(parity.fixtureVersion,fixtureVersion);assert.match(parity.runtime.version,/^3\.12\./);
 for(const vector of parityCases.filter(v=>v.golden)){const row=parity.vectors.find(r=>r.id===vector.id);assert.ok(row,vector.id);assert.equal(row.error,undefined,vector.id);assert.equal(canonicalOutput(row.input),canonicalOutput(vector.input));assert.equal(canonicalOutput(row.actual),canonicalOutput(evaluateCase(vector)),vector.id);}
 console.log('PASS · deployed Python 3.12 golden outputs independently match JavaScript');
}catch(error){console.error(`::error::${String(error.message).replaceAll('\n',' ')}`);process.exitCode=1;}
