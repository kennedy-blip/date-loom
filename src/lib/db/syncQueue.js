export function retryDelay(retryCount,random=Math.random){
 if(!Number.isInteger(retryCount)||retryCount<1)throw new Error('Invalid retry count');
 const jitter=.75+Math.max(0,Math.min(1,random()))*.5;
 return Math.min(30000,Math.round(Math.min(30000,500*2**Math.min(retryCount-1,16))*jitter));
}
/** Injected transport must acknowledge this exact operation ID. No transport = no drain. */
export async function drainQueue({store,transport,isOnline=()=>true,now=Date.now,random=Math.random,owner=crypto.randomUUID(),maxBatch=50,signal}){
 const pending=()=>store.queueDepth();
 if(!transport)return {state:'disconnected',sent:0,pending:await pending()};
 if(!isOnline())return {state:'offline',sent:0,pending:await pending()};
 let sent=0,failed=0;
 for(let i=0;i<maxBatch&&!signal?.aborted&&isOnline();i++){
  const operation=await store.claimNext(now(),owner,30000);if(!operation)break;
  const controller=new AbortController(),abort=()=>controller.abort(signal?.reason);
  signal?.addEventListener('abort',abort,{once:true});
  let timer;
  try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Sync acknowledgement timed out'));},20000);});
   const response=await Promise.race([transport(operation,{signal:controller.signal}),timeout]);
   if(response?.ack!==operation.opId)throw new Error('Server did not acknowledge this operation');
   if(await store.acknowledge(operation.seq,owner))sent++;
  }catch(error){failed++;await store.retry(operation.seq,owner,{now:now(),delay:retryDelay(operation.retryCount+1,random),error:String(error?.message||error).slice(0,240)});}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 return {state:signal?.aborted?'paused':!isOnline()?'offline':failed?'retrying':'ready',sent,failed,pending:await pending()};
}
/** Connect a real transport later; never substitute a simulator that acknowledges data. */
export function startSync({store,transport,isOnline=()=>globalThis.navigator?.onLine!==false,onState=()=>{},interval=1000,...options}){
 let stopped=false,running=false,timer,controller;
 async function run(){
  if(stopped||running)return;running=true;controller=new AbortController();
  try{onState(await drainQueue({store,transport,isOnline,...options,signal:controller.signal}));}
  catch(error){onState({state:'error',error:error.message});}
  finally{running=false;if(!stopped)timer=setTimeout(run,interval);}
 }
 run();return {wake(){clearTimeout(timer);run();},stop(){stopped=true;clearTimeout(timer);controller?.abort();}};
}
