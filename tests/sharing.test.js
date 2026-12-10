import {test} from 'node:test';import assert from 'node:assert/strict';
import {encodeShareCode,decodeShareCode} from '../src/lib/engines/shareCode.js';
import {printableMonth} from '../src/lib/engines/printMonth.js';
test('Unicode share envelope uses base64url and roundtrips stamps',()=>{const data={version:1,events:[{title:'Coffee 🌱 & café'}],records:[{id:'x',registers:{}}]};const code=encodeShareCode(data);assert.match(code,/^LOOM-CAL:\/\/v1:[A-Za-z0-9_-]+$/);assert.deepEqual(decodeShareCode(code),data);assert.throws(()=>decodeShareCode('bad code'));});
test('printable six-row month keeps every date and escapes event markup',()=>{const html=printableMonth([{id:'x',title:'<script>alert("bad")</script>',start:new Date(2026,7,31,10).toISOString(),end:new Date(2026,7,31,11).toISOString()}],new Date(2026,7,1));assert.equal((html.match(/<section class=/g)||[]).length,42);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/>31<\/strong>/);});
