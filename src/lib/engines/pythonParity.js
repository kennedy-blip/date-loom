import {parityCases,fixtureVersion,evaluateCase,projectResult,canonicalOutput} from './parityCases.js';
/** Read-only, fixed-fixture verification. Never transmits user calendar data. */
export async function verifyPython({fetcher=globalThis.fetch,online=globalThis.navigator?.onLine!==false,signal,timeout=8000}={}){
 if(!online)throw new Error('Offline: JavaScript engines remain available. Python verification needs connectivity.');
 const controller=new AbortController(),abort=()=>controller.abort(signal?.reason);
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await fetcher('/api/dateloom?action=parity',{signal:controller.signal,cache:'no-store',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error(`Python endpoint unavailable (HTTP ${response.status}).`);
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Python endpoint did not return JSON. JavaScript calendar operation is unaffected.');
  const body=await response.json(),expected=parityCases.filter(vector=>vector.golden);
  if(body.service!=='date-loom-python-parity'||body.fixtureVersion!==fixtureVersion||body.runtime?.language!=='Python'||!/^\d+\.\d+\.\d+/.test(body.runtime.version||''))throw new Error('Unexpected Python parity service or fixture version.');
  if(!Array.isArray(body.vectors)||body.vectors.length!==expected.length||new Set(body.vectors.map(v=>v.id)).size!==expected.length)throw new Error('Python returned an incomplete or duplicate vector set.');
  const results=expected.map(vector=>{
   const remote=body.vectors.find(v=>v.id===vector.id);
   if(!remote||remote.engine!==vector.engine||canonicalOutput(remote.input)!==canonicalOutput(vector.input))throw new Error(`Python fixtures are stale or mismatched: ${vector.id}`);
   const start=performance.now(),actual=evaluateCase(vector),jsMilliseconds=performance.now()-start;
   const matches=!remote.error&&canonicalOutput(actual)===canonicalOutput(remote.actual);
   const goldenPassed=canonicalOutput(projectResult(vector,actual))===canonicalOutput(vector.expected);
   return {id:vector.id,name:vector.name,engine:vector.engine,passed:Boolean(matches&&goldenPassed),jsMilliseconds,pythonMilliseconds:remote.milliseconds,js:actual,python:remote.actual,error:remote.error||(!matches?'Full JavaScript/Python outputs differ':!goldenPassed?'Independent golden expectation failed':null)};
  });
  return {runtime:body.runtime,results,passed:results.every(v=>v.passed),milliseconds:body.milliseconds};
 }catch(error){if(controller.signal.aborted)throw new Error('Python verification was cancelled or timed out. JavaScript remains available.');throw error;}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
