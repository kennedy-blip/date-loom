import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {evaluateCase,canonicalOutput} from '../src/lib/engines/parityCases.js';
let state=55;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
const vectors=[];
for(let scenario=0;scenario<24;scenario++){
 const events=Array.from({length:8},(_,i)=>{const start=new Date(Date.UTC(2025,2,10+Math.floor(i/4),9+(i%4)*2));return {id:['A','b','Z','é','🐦','🌱','07','08'][i],title:'Work '+i,start:start.toISOString(),end:new Date(+start+(30+Math.floor(random()*3)*30)*60000).toISOString(),flexible:random()>.2,pinned:random()<.1,load:['low','medium','high'][Math.floor(random()*3)]};});
 vectors.push({id:'random-energy-'+scenario,engine:'optimizer',input:{events,timeZone:['UTC','America/New_York','Europe/Berlin'][scenario%3],rangeStart:'2025-03-10T00:00:00Z',rangeEnd:'2025-03-17T00:00:00Z',chronotype:(scenario%9-4)/2,seed:scenario+1,iterations:500}});
}
for(let scenario=0;scenario<8;scenario++){
 const attendees=['UTC','Europe/Berlin','America/New_York'].map((timeZone,i)=>({id:String(i),name:['Alex','Bea','Chen'][i],timeZone,busy:Array.from({length:3},()=>{const start=Date.UTC(2025,0,7,9+Math.floor(random()*8));return [start,start+30*60000];}),focus:[]}));
 vectors.push({id:'random-slots-'+scenario,engine:'slots',input:{attendees,rangeStart:'2025-01-07T00:00:00Z',rangeEnd:'2025-01-08T00:00:00Z',duration:[15,30,45,60][scenario%4],bufferBefore:scenario%3*5,bufferAfter:scenario%4*5}});
}
const executable=process.env.PYTHON||(existsSync('.venv/bin/python')?'.venv/bin/python':'python3');
const result=spawnSync(executable,['-m','python_time.parity','--stdin'],{input:JSON.stringify(vectors),encoding:'utf8',maxBuffer:8*1024*1024,timeout:60000});
assert.equal(result.status,0,result.stderr||result.error?.message);const python=JSON.parse(result.stdout);
for(const [i,vector] of vectors.entries())test(`Seeded cross-language regression: ${vector.id}`,()=>{
 assert.equal(python[i].error,undefined,python[i].error);
 assert.equal(canonicalOutput(evaluateCase(vector)),canonicalOutput(python[i].actual),vector.id);
});
