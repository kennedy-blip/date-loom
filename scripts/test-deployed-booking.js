// Anonymous, non-mutating deployed boundary checks; no account credentials.
const url='https://yvldkceoeenwzxmvakuq.supabase.co/functions/v1/dateloom-booking';
const cases=[
 {name:'GET rejects unsupported method',options:{method:'GET'},status:405},
 {name:'CORS preflight',options:{method:'OPTIONS'},status:204},
 {name:'owner list requires verified session',options:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'list',actor:'11111111-1111-4111-8111-111111111111'})},status:401},
 {name:'JSON content type required',options:{method:'POST',headers:{'content-type':'text/plain'},body:'{}'},status:415},
 {name:'malformed JSON is rejected',options:{method:'POST',headers:{'content-type':'application/json'},body:'{'},status:400},
 {name:'public admission fails closed for absent page',options:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'availability',slug:`smoke-${crypto.randomUUID().slice(0,8)}`})},status:429},
 {name:'large input is bounded',options:{method:'POST',headers:{'content-type':'application/json'},body:'x'.repeat(192*1024+1)},status:413}
];
let failures=0;
for(const check of cases){
 try{
  const result=await fetch(url,{...check.options,signal:AbortSignal.timeout(45000)});
  if(result.status!==check.status)throw new Error(`expected HTTP ${check.status}, received ${result.status}`);
  if(check.options.method!=='OPTIONS'&&result.headers.get('cache-control')!=='no-store')throw new Error('Missing no-store header');
  await result.body?.cancel();console.log(`PASS · ${check.name}`);
 }catch(error){failures++;console.error(`::error::${check.name}: ${String(error.message).replaceAll('\n',' ')}`);}
}
if(failures)process.exitCode=1;
