<script>
 import PythonParity from './PythonParity.svelte';
 import {onMount} from 'svelte';
 import {Check, X, RotateCw} from 'lucide-svelte';
 import {runGoldenVectors} from '../engines/goldenVectors.js';
 import {expandRecurrence} from '../engines/rruleEngine.js';
 import {findSlots} from '../engines/slotFinder.js';
 import {optimizeSchedule} from '../engines/energyOptimizer.js';
 let results=[],benchmarks=[];
 function measure(name,target,run){const start=performance.now();run();return {name,target,ms:performance.now()-start};}
 function run(){
  results=runGoldenVectors();
  const attendees=['UTC','Europe/Berlin','America/New_York','America/Chicago','Europe/London'].map((timeZone,i)=>({id:String(i),name:`Attendee ${i+1}`,timeZone}));
  const events=Array.from({length:40},(_,i)=>{const d=new Date(Date.UTC(2025,0,6+Math.floor(i/8),9+i%8));return {id:String(i),title:`Flexible work ${i+1}`,start:d.toISOString(),end:new Date(+d+30*60000).toISOString(),flexible:true,load:i%3===0?'high':'low'};});
  benchmarks=[measure('1,000 DST-aware occurrences',50,()=>expandRecurrence({start:'2025-01-01T09:00:00',timeZone:'America/New_York',rrule:'FREQ=DAILY;COUNT=1000'})),measure('5 attendees × 1 week',100,()=>findSlots({attendees,rangeStart:'2025-01-06T00:00:00Z',rangeEnd:'2025-01-13T00:00:00Z',duration:30})),measure('40-event energy search',100,()=>optimizeSchedule({events,timeZone:'America/New_York',rangeStart:'2025-01-06T00:00:00Z',rangeEnd:'2025-01-13T00:00:00Z'}))];
 }
 onMount(run);
</script>
<div class="runtime-checks">
 <PythonParity/>
 <div class="checks-title"><h3>JavaScript golden vectors</h3><button title="Run checks again" onclick={run}><RotateCw size={14}/></button></div>
 <p class="check-caption">Runs all four browser engines independently of Python. Green checks here are JavaScript golden results, not network parity claims.</p>
 <p class="vector-discrepancy">Specification discrepancy: the original 14:00 slot overlaps A's 13:00–15:00 busy interval. That expected result cannot pass safely. The checks below verify conflict exclusion and separately verify 14:00 with that busy interval removed.</p>
 {#each results as result}<details class:check-failed={!result.passed}><summary><span class="check-state">{#if result.passed}<Check size={13}/>{:else}<X size={13}/>{/if}</span><span>{result.name}<small>{result.engine}</small></span><code>{result.milliseconds.toFixed(2)} ms</code></summary><pre>{JSON.stringify({expected:result.expected,actual:result.actual,error:result.error},null,2)}</pre></details>{/each}
 <h3>Device-local benchmarks</h3>
 {#each benchmarks as benchmark}<div class="benchmark-result"><span>{benchmark.name}</span><strong>{benchmark.ms.toFixed(1)} ms</strong><small>Live measurement · {benchmark.ms<benchmark.target?'under':'over'} the {benchmark.target} ms target. Warm runtime, not a cross-device guarantee.</small></div>{/each}
</div>
