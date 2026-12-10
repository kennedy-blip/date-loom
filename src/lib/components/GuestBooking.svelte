<script>
 import {exportICS} from '../engines/ics.js';
 import {exportFile} from '../platform/exportFile.js';
 import {onMount} from 'svelte';
 import {bookingClient} from '../booking/client.js';
 import {validateGuest} from '../engines/bookingEngine.js';
 export let slug='';
 let page=null,typeId='',date='',slots=[],slot='',name='',email='',answers={},busy=false,error='',notice='',receipt=null,pending=null,recovering=false,loaded='',online=true;
 let requestId=crypto.randomUUID();
 $: type=page?.types.find(t=>t.id===typeId);
 $: signature=JSON.stringify({typeId,date});
 $: if(signature!==loaded)slots=[];
 $: meetingLink=receipt?.status==='confirmed'&&/^https:\/\/meet\.jit\.si\/[a-zA-Z0-9-]+$/.test(receipt.meetingUrl||'')?receipt.meetingUrl:'';
 onMount(()=>{
  online=navigator.onLine!==false;const update=()=>online=navigator.onLine!==false;window.addEventListener('online',update);window.addEventListener('offline',update);
  document.querySelector('meta[name="referrer"]')?.setAttribute('content','no-referrer');
  const token=new URLSearchParams(location.hash.slice(1)).get('receipt');
  if(token){requestId=token;recovering=true;run(checkReceipt);}else run(load);
  return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 });
 async function run(work){if(busy)return;busy=true;error='';try{await work();}catch(e){error=e.message;}finally{busy=false;}}
 async function load(){const result=await bookingClient.call({action:'availability',slug,...(typeId?{typeId}:{}),...(date?{date}:{})});page=result.page;typeId=result.typeId;date=result.date;slots=result.slots;slot='';loaded=JSON.stringify({typeId,date});}
 function acceptReceipt(result){if(!result?.id||!['pending','confirmed','declined','cancelled'].includes(result.status)||!Number.isFinite(Date.parse(result.start))||!Number.isFinite(Date.parse(result.end))||Date.parse(result.end)<=Date.parse(result.start))throw new Error('Invalid receipt response. Keep your request token and retry.');receipt=result;location.hash=`receipt=${encodeURIComponent(requestId)}`;}
 async function checkReceipt(){acceptReceipt(await bookingClient.call({action:'receipt',slug,requestId}));}
 function submit(){run(async()=>{
  if(!pending){if(!type||!slots.some(s=>s.start===slot))throw new Error('Choose a currently displayed slot.');const guest=validateGuest({name,email,answers,requestId,start:slot},type);pending={action:'reserve',slug,typeId,...guest};location.hash=`receipt=${encodeURIComponent(requestId)}`;}
  try{acceptReceipt(await bookingClient.call(pending));}catch(e){if(e.status>=400&&e.status<500&&e.status!==429){pending=null;requestId=crypto.randomUUID();slots=[];history.replaceState(null,'',location.pathname+location.search);}throw e;}
 });}
 const format=value=>new Date(value).toLocaleString(undefined,{timeZone:page?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone,dateStyle:'medium',timeStyle:'short'});
</script>
<div class="guest-shell" data-theme="obsidian"><main class="guest-card">
 <a href="/">date loom</a><p class="eyebrow">MAKE A LITTLE TIME</p>
 {#if !online}<div class="info-strip" role="status">Offline · guest requests require connectivity. Nothing is queued offline.</div>{/if}
 {#if receipt}
 <h1>{receipt.status==='confirmed'?'Your meeting is confirmed.':receipt.status==='pending'?'Request received.':`Booking ${receipt.status}.`}</h1>
 <p>{format(receipt.start)} – {format(receipt.end)}</p><small>Times shown in {page?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone}.</small><p>Status: <strong>{receipt.status}</strong></p>
 {#if receipt.status==='pending'}<p>Your host must confirm this request. Keep this private receipt link and check back; no confirmation email was sent.</p>{/if}
 {#if meetingLink}<a class="primary" href={meetingLink} target="_blank" rel="noreferrer">Open confirmed Jitsi meeting</a>{/if}
 {#if receipt.status==='confirmed'}<button class="secondary" disabled={busy} onclick={()=>run(async()=>{await exportFile(exportICS([{id:`booking-${receipt.id}`,title:page?.types.find(t=>t.id===receipt.typeId)?.name||'Confirmed meeting',start:receipt.start,end:receipt.end,status:'CONFIRMED',meetingUrl:meetingLink}]),'date-loom-confirmation.ics','text/calendar');})}>Download confirmation (.ics)</button>{/if}
 <button class="secondary" disabled={busy||!online} onclick={()=>run(checkReceipt)}>Refresh receipt status</button>
 <button class="secondary" disabled={busy} onclick={()=>run(async()=>{if(!navigator.clipboard?.writeText)throw new Error('Copy unavailable. Copy the private link from the address bar.');await navigator.clipboard.writeText(location.href);notice='Private receipt link copied. Share it only with people you trust.';})}>Copy private receipt link</button>
 <small>This URL contains a private receipt token. Anyone with the link can view this status and a confirmed meeting link. Do not post it publicly.</small>
 {:else}
 <h1>{page?.title||'A little time to connect.'}</h1>
 {#if page}<p>With {page.hostName} · times in {page.timeZone}</p>
 <p>Availability reflects the host’s uploaded calendar snapshot, not offline changes. Requests are tentative until confirmed. No emails are sent.</p>
 <label>Meeting type<select disabled={busy||!!pending} bind:value={typeId} onchange={()=>{answers={};slot='';}}>{#each page.types as item}<option value={item.id}>{item.name} · {item.duration} min</option>{/each}</select></label>
 <label>Booking date<input disabled={busy||!!pending} type="date" min={page.dateStart} max={page.dateEnd} bind:value={date}/></label>
 <button class="secondary" disabled={busy||!online||!!pending} onclick={()=>run(load)}>Refresh guest availability</button>
 <div class="slot-buttons">{#each slots as result}<button class:chosen={slot===result.start} disabled={busy||!!pending} onclick={()=>slot=result.start}>{format(result.start)}</button>{/each}</div>
 {#if !slots.length&&!busy}<p>No slots displayed. Choose a date and refresh availability. If the host’s snapshot has expired, ask them to refresh it.</p>{/if}
 <form onsubmit={e=>{e.preventDefault();submit();}}>
 <label>Your name<input required maxlength="100" autocomplete="name" disabled={busy||!!pending} bind:value={name}/></label>
 <label>Your email<input required type="email" maxlength="254" autocomplete="email" disabled={busy||!!pending} bind:value={email}/></label>
 {#each type?.questions||[] as question}<label>{question.label}{question.required?' *':''}<textarea maxlength="2000" required={question.required} disabled={busy||!!pending} bind:value={answers[question.id]}></textarea></label>{/each}
 <button class="primary" type="submit" disabled={busy||!online||(!pending&&!slots.some(s=>s.start===slot))}>{pending?'Retry same booking request':'Request this time'}</button>
 </form>{/if}
 {#if pending}<p role="status">Your request may have reached the host. Details are locked so a retry cannot create a second request.</p><button class="secondary" disabled={busy||!online} onclick={()=>run(checkReceipt)}>Check request receipt</button>{/if}
 {#if recovering}<p>A private request token was recovered from this URL. Check its receipt again before starting another request. If it remains unavailable, contact the host; an interrupted request may still be processing.</p><button class="secondary" disabled={busy||!online} onclick={()=>run(checkReceipt)}>Check private receipt</button>{:else if !page}<button class="secondary" disabled={busy||!online} onclick={()=>run(load)}>Load guest availability</button>{/if}
 {/if}
 {#if busy}<p role="status">Contacting booking service…</p>{/if}
 {#if notice}<p role="status">{notice}</p>{/if}
 {#if error}<p class="form-error" role="alert">{error}</p>{/if}
 </main></div>
<style>
 .guest-shell{min-height:100vh;padding:clamp(20px,6vw,70px);background:#171a18;color:#ecebe5}.guest-card{display:block;max-width:620px;margin:auto;padding:clamp(22px,5vw,48px);border:1px solid #383e36;border-radius:24px;background:#21261f}.guest-card h1{font-size:clamp(28px,5vw,44px);line-height:1.15}.guest-card p{line-height:1.7}.guest-card small{display:block;line-height:1.6;margin:16px 0}.guest-card label{display:flex;flex-direction:column;gap:8px;margin:18px 0}.guest-card input,.guest-card select,.guest-card textarea{padding:12px;max-width:100%}.guest-card button{margin:6px 6px 6px 0}.guest-card a{color:inherit}
</style>
