<script>
 import {onMount} from 'svelte';
 import {Check,X,CloudOff,RotateCw,GitCompareArrows} from 'lucide-svelte';
 import {verifyPython} from '../engines/pythonParity.js';
 let state='idle',report=null,error='',controller;
 async function run(){
  controller?.abort();const active=new AbortController();controller=active;
  state='checking';report=null;error='';
  try{const result=await verifyPython({signal:active.signal});if(controller===active){report=result;state=result.passed?'verified':'mismatch';}}
  catch(e){if(controller===active){state='unavailable';error=e.message;}}
 }
 onMount(()=>{run();return()=>{controller?.abort();controller=null;};});
</script>
<section class="python-parity" aria-label="Live Python parity">
 <div class="checks-title"><h3>Live JavaScript ↔ Python</h3><button aria-label="Verify Python parity" title="Verify Python parity" disabled={state==='checking'} onclick={run}><RotateCw size={14}/></button></div>
 <p class="check-caption">Read-only verification against built-in fixtures. No calendar events or account data leave this device.</p>
 <div class="python-state {state}" role="status">{#if state==='checking'}<RotateCw size={15}/><span>Running the Python mirrors…</span>{:else if state==='verified'}<Check size={15}/><span>{report.results.length}/{report.results.length} full-output matches</span>{:else if state==='mismatch'}<X size={15}/><span>A parity mismatch needs attention</span>{:else}<CloudOff size={15}/><span>Python verification unavailable</span>{/if}</div>
 {#if error}<p class="python-unavailable">{error}<br/>The local JavaScript board below still runs offline.</p>{/if}
 {#if report}<p class="python-runtime">Python {report.runtime.version} · {report.runtime.tzdataSource} {report.runtime.tzdataVersion||''}<br/>Target runtime: Python 3.12. {report.runtime.version.startsWith('3.12.')?'Target runtime verified.':'This verification used the version shown above, not 3.12.'}</p><div class="parity-column-labels"><span>FULL NORMALIZED OUTPUT</span><span>JS / PYTHON</span></div>{#each report.results as result}<details class="parity-row" class:check-failed={!result.passed}><summary><span class="check-state">{#if result.passed}<Check size={12}/>{:else}<X size={12}/>{/if}</span><span>{result.name}<small>{result.engine}</small></span><code>{result.jsMilliseconds.toFixed(2)} / {Number(result.pythonMilliseconds).toFixed(2)} ms</code></summary><pre>{JSON.stringify({error:result.error,javaScript:result.js,python:result.python},null,2)}</pre></details>{/each}{/if}
</section>
