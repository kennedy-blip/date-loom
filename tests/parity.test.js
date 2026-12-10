import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {parityCases,evaluateCase,projectResult,canonicalOutput} from '../src/lib/engines/parityCases.js';
const executable=process.env.PYTHON||(existsSync('.venv/bin/python')?'.venv/bin/python':'python3');
const result=spawnSync(executable,['-m','python_time.parity','--stdin'],{input:JSON.stringify(parityCases),encoding:'utf8',maxBuffer:8*1024*1024,timeout:60000});
assert.equal(result.status,0,result.stderr||result.error?.message);
const python=JSON.parse(result.stdout);
for(const vector of parityCases)test(`JS/Python full output: ${vector.id}`,()=>{
 const actual=evaluateCase(vector),remote=python.find(r=>r.id===vector.id);assert.ok(remote);assert.equal(remote.error,undefined,remote.error);
 assert.equal(canonicalOutput(actual),canonicalOutput(remote.actual),JSON.stringify({case:vector.id,js:actual,python:remote.actual},null,2));
 if('expected' in vector)assert.equal(canonicalOutput(projectResult(vector,actual)),canonicalOutput(vector.expected));
});
