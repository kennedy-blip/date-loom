// DOM integration harness, not a real-browser gesture or GPU acceptance test.
import {Window} from 'happy-dom';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import {build} from 'vite';
import {parityCases,evaluateCase} from '../src/lib/engines/parityCases.js';
import {encodeShareCode} from '../src/lib/engines/shareCode.js';
const window=new Window({url:'http://localhost:5173'});
for(const name of ['HTMLMediaElement','HTMLFormElement','HTMLOptionElement','customElements','window','document','location','history','navigator','localStorage','Element','HTMLElement','HTMLButtonElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','SVGElement','Node','Text','Comment','Document','MutationObserver','Event','CustomEvent','MouseEvent','KeyboardEvent','getComputedStyle','requestAnimationFrame','cancelAnimationFrame']){
 const value=name==='window'?window:window[name];
 Object.defineProperty(globalThis,name,{configurable:true,writable:true,value:typeof value==='function'&&['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'].includes(name)?value.bind(window):value});
}
document.body.innerHTML='<div id="app"></div>';
await build({logLevel:'error',build:{outDir:'.cache/ui-harness',emptyOutDir:true,minify:false,lib:{entry:'tests/ui-entry.js',formats:['es'],fileName:()=> 'app.mjs'},rollupOptions:{output:{inlineDynamicImports:true}}}});
const {start,startInspector,startBooking,startCloud,startGuest,bookingClient,unmount,flushSync,readReplica,syncStore}=await import('../.cache/ui-harness/app.mjs');
let app=start();const originalFetch=globalThis.fetch;
const wait=async(predicate,message)=>{for(let i=0;i<100;i++){flushSync();if(predicate())return;await new Promise(r=>setTimeout(r,10));}throw new Error(message);};
const click=text=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);assert.ok(button,`Button not found: ${text}`);button.click();flushSync();return button;};
try{
 await wait(()=>document.querySelector('.saved')?.textContent.includes('Saved on this device'),'Local vault did not initialize');
 assert.equal(document.querySelectorAll('.event').length,10);
 const input=document.querySelector('input[aria-label="Loom Line natural-language event"]');
 input.value='Gym every mon, wed 7am';input.dispatchEvent(new Event('input',{bubbles:true}));flushSync();assert.match(document.querySelector('.ghost-preview').textContent,/Repeats/);
 input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));flushSync();assert.equal(input.value,'');
 click('Loom Find NEW');
 await wait(()=>document.querySelector('.find-search')&&!document.querySelector('.find-search').disabled,'Find drawer did not initialize');
 click('Add attendee');assert.equal(document.querySelectorAll('.attendee-card').length,2);
 const names=document.querySelectorAll('.attendee-card input');assert.ok(names.length>=8);
 click('Find a little room');await wait(()=>document.querySelector('.find-results-heading')||document.querySelector('.find-intro')?.parentElement.querySelector('.form-error'),'Search did not render results');
 assert.ok(!document.querySelector('.form-error'),document.querySelector('.form-error')?.textContent);
 assert.ok(document.querySelectorAll('.slot-card').length>0,'No shared slots in default test zones');
 click('Use this time');assert.ok(document.querySelector('.event-modal'),'Choosing a slot should open editor');
 click('Create event');await wait(()=>!document.querySelector('.event-modal'),'Save did not close editor');
 document.querySelector('[aria-label="Close drawer"]')?.click();flushSync();
 click('Focus & energy');
 await wait(()=>document.querySelector('.optimizer-card .primary')&&!document.querySelector('.optimizer-card .primary').disabled,'Energy panel did not initialize');
 click('Optimize my week');flushSync();assert.ok(document.querySelector('.optimization-scores'),'Optimizer did not render proposal');
 assert.ok(document.querySelector('.proposal-note').textContent.includes('Nothing has moved'));
 click('Discard proposal');assert.ok(!document.querySelector('.optimization-scores'));
 document.querySelector('[aria-label="Close drawer"]').click();flushSync();
 click('Sync & share');await wait(()=>document.querySelector('.sync-state-card small')?.textContent.includes('local change'),'Queue state did not load');
 const replica=await readReplica(),record=structuredClone(replica.records.find(r=>r.registers.title?.value==='Weekly intentions'));
 record.registers.title={value:'Replicated meeting',stamp:{wall:Date.now()+1000,counter:1,node:'ui-peer'}};
 const paste=document.querySelector('[aria-label="Calendar share code"]');paste.value=encodeShareCode({...replica,records:[record]});paste.dispatchEvent(new Event('input',{bubbles:true}));flushSync();
 click('Review share code');assert.equal(document.querySelector('.merge-preview .primary').disabled,true);
 const consent=document.querySelector('.merge-preview input[type="checkbox"]');consent.checked=true;consent.dispatchEvent(new Event('change',{bubbles:true}));flushSync();click('Apply locally');
 await wait(()=>!document.querySelector('.merge-preview'),'Stamped merge did not finish');
 assert.ok([...document.querySelectorAll('.event strong')].some(e=>e.textContent==='Replicated meeting'),'Merged title was not displayed');
 const pending=await syncStore.queueDepth();assert.ok(pending>0);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.dispatchEvent(new Event('offline'));flushSync();assert.match(document.querySelector('.sync-state-card strong').textContent,/Offline/);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});window.dispatchEvent(new Event('online'));flushSync();assert.match(document.querySelector('.sync-state-card strong').textContent,/Cloud not connected/);assert.equal(await syncStore.queueDepth(),pending,'Online state must not pretend to acknowledge queued edits');
 await unmount(app);app=start();await wait(()=>document.querySelector('.saved')?.textContent.includes('Saved on this device')&&[...document.querySelectorAll('.event strong')].some(e=>e.textContent==='Replicated meeting'),'Reload did not preserve stamped merge');assert.equal(await syncStore.queueDepth(),pending,'Reload must not duplicate queued edits');
 await unmount(app);
 app=startBooking();await wait(()=>document.querySelector('button[type="submit"]'),'Booking builder did not initialize');
 const field=label=>[...document.querySelectorAll('label')].find(e=>e.textContent.trim().startsWith(label))?.querySelector('input');
 const enter=(label,value)=>{const element=field(label);assert.ok(element,label);element.value=value;element.dispatchEvent(new Event('input',{bubbles:true}));flushSync();};
 enter('Page title','Persistent booking draft');click('Add meeting type');click('Add guest question');
 assert.equal(document.querySelectorAll('fieldset').length,2);
 document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>document.body.textContent.includes('Saved on this device. Not published.'),'Booking draft was not saved');
 assert.equal((await syncStore.loadSetting('booking-page-v1')).title,'Persistent booking draft');
 await unmount(app);app=startBooking();await wait(()=>field('Page title')?.value==='Persistent booking draft','Booking draft was not restored');
 assert.equal(document.querySelectorAll('fieldset').length,2);assert.ok(document.body.textContent.includes('Question 1'));
 assert.equal(click('Guest submission uses the published guest page').disabled,true);
 const next=new Date();next.setUTCDate(next.getUTCDate()+2);const day=next.toISOString().slice(0,10);
 enter('First available date',day);enter('Last available date',day);enter('Host timezone','UTC');enter('Minimum notice',0);enter('Preview date',day);
 const weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][next.getUTCDay()];
 const checkbox=[...document.querySelectorAll('.booking-hours label')].find(e=>e.textContent.trim()===weekday)?.querySelector('input');assert.ok(checkbox);
 if(!checkbox.checked){checkbox.checked=true;checkbox.dispatchEvent(new Event('change',{bubbles:true}));flushSync();}
 click('Check available times');assert.ok(document.querySelectorAll('.slot-buttons button').length>0,'Booking availability preview should have slots');
 document.querySelector('.slot-buttons button').click();flushSync();assert.ok(document.body.textContent.includes('Nothing has been reserved'));
 enter('Buffer before',15);assert.equal(document.querySelectorAll('.slot-buttons button').length,0,'Changing booking rules must invalidate old slots');
 enter('Host timezone','Invalid/Zone');click('Check available times');assert.ok(document.querySelector('[role="alert"]'),'Invalid page must not show availability');
 await unmount(app);
 // Synthetic UI-only booking fixtures. They do not establish deployed account or guest acceptance.
 const bookingPage=structuredClone(parityCases.find(v=>v.id==='booking-basic').input.page);
 let cloudPages=[],cloudRows=[{id:'12345678-1234-4234-8234-123456789abc',page_id:'cloud-page',type_id:'intro',guest_name:'Cloud Guest',guest_email:'guest@example.com',starts_at:'2026-12-10T09:00:00Z',ends_at:'2026-12-10T09:30:00Z',status:'pending',meeting_url:'https://meet.jit.si/dateloom-test',answers:{}}],publishedPayload,imported=[];
 globalThis.fetch=async(url,options)=>{
  if(String(url).includes('/auth/'))return new Response(JSON.stringify({access_token:'synthetic-token',expires_in:3600,user:{id:'owner',email:'owner@example.com'}}));
  const body=JSON.parse(options.body);let result;
  if(body.action==='list')result={pages:cloudPages,bookings:cloudRows};
  else if(body.action==='save'){publishedPayload=body;cloudPages=[{id:'cloud-page',slug:body.page.slug,config:body.page,published:true,revision:1,busy_updated_at:new Date().toISOString()}];result=cloudPages[0];}
  else if(body.action==='status'){cloudRows=cloudRows.map(r=>r.id===body.id?{...r,status:body.status}:r);result=cloudRows[0];}
  else if(body.action==='unpublish'){cloudPages=cloudPages.map(p=>({...p,published:false,revision:p.revision+1}));result=cloudPages[0];}
  else throw new Error('Unexpected owner action');
  return new Response(JSON.stringify(result));
 };
 bookingClient.forgetSession();app=startCloud({page:bookingPage,events:[],onReconcile:async next=>{imported=next;return true;}});flushSync();
 enter('Booking account email','owner@example.com');enter('Booking account password','synthetic-password');document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
 await wait(()=>document.body.textContent.includes('Signed in as owner@example.com')&&!document.body.textContent.includes('Contacting booking service'),'Booking account sign-in did not render');
 assert.equal(click('Publish booking page').disabled,true,'Publication must require explicit consent');
 const publishConsent=document.querySelector('.booking-cloud input[type="checkbox"]');publishConsent.checked=true;publishConsent.dispatchEvent(new Event('change',{bubbles:true}));flushSync();click('Publish booking page');
 await wait(()=>publishedPayload&&document.body.textContent.includes('Published with a fresh busy snapshot'),'Explicit publication did not finish');assert.equal(publishedPayload.published,true);assert.deepEqual(publishedPayload.busy,[]);
 click('Confirm Cloud Guest');await wait(()=>cloudRows[0].status==='confirmed'&&!document.body.textContent.includes('Contacting booking service'),'Confirmation did not finish');
 click('Import booking changes to calendar');await wait(()=>imported.length===1,'Explicit booking reconciliation did not run');assert.equal(imported[0].status,'CONFIRMED');
 click('Unpublish intro-call');await wait(()=>cloudPages[0].published===false&&!document.body.textContent.includes('Contacting booking service'),'Unpublish did not finish');
 click('Forget booking session');assert.equal(bookingClient.currentSession(),null);await unmount(app);
 let reserveCalls=[],failOnce=true,guestStatus='pending';
 window.history.replaceState(null,'','/?book=intro-call');
 globalThis.fetch=async(url,options)=>{const body=JSON.parse(options.body);let result;
  if(body.action==='availability')result={page:bookingPage,typeId:'intro',date:'2026-12-10',slots:[{start:'2026-12-10T09:00:00.000Z',end:'2026-12-10T09:30:00.000Z'}]};
  else if(body.action==='reserve'){reserveCalls.push(body);if(failOnce){failOnce=false;throw new Error('Synthetic ambiguous network failure');}result={id:'guest-booking',typeId:'intro',start:body.start,end:'2026-12-10T09:30:00Z',status:'pending',meetingUrl:''};}
  else if(body.action==='receipt')result={id:'guest-booking',typeId:'intro',start:'2026-12-10T09:00:00Z',end:'2026-12-10T09:30:00Z',status:guestStatus,meetingUrl:guestStatus==='confirmed'?'https://meet.jit.si/dateloom-test':''};
  else throw new Error('Unexpected guest action');return new Response(JSON.stringify(result));};
 app=startGuest('intro-call');await wait(()=>document.querySelector('.guest-card .slot-buttons button'),'Guest availability did not render');
 document.querySelector('.guest-card .slot-buttons button').click();flushSync();enter('Your name','Guest');enter('Your email','guest@example.com');
 document.querySelector('.guest-card form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>document.body.textContent.includes('Details are locked')&&!document.body.textContent.includes('Contacting booking service'),'Ambiguous request must lock fields and retain token');
 assert.equal(field('Your name').disabled,true);assert.ok(window.location.hash.includes('receipt='),'Request token must be recoverable before a response arrives');click('Retry same booking request');document.querySelector('.guest-card form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>document.body.textContent.includes('Request received.'),'Guest retry did not render pending receipt');assert.deepEqual(reserveCalls[0],reserveCalls[1]);assert.ok(window.location.hash.includes('receipt='));
 guestStatus='confirmed';click('Refresh receipt status');await wait(()=>document.body.textContent.includes('Your meeting is confirmed.'),'Confirmed guest receipt did not render');assert.ok([...document.querySelectorAll('a')].some(a=>a.textContent==='Open confirmed Jitsi meeting'));
 await unmount(app);app=startGuest('intro-call');await wait(()=>document.body.textContent.includes('Your meeting is confirmed.'),'Receipt URL did not recover after reload');assert.equal(document.querySelector('.guest-card form'),null);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.dispatchEvent(new Event('offline'));flushSync();assert.equal(click('Refresh receipt status').disabled,true);assert.match(document.body.textContent,/Nothing is queued offline/);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});window.history.replaceState(null,'','/');await unmount(app);
 globalThis.fetch=async()=>new Response('missing',{status:404});
 app=startInspector();await wait(()=>document.querySelector('.python-state.unavailable'),'Missing Python API should be labelled unavailable');
 assert.equal(document.querySelectorAll('.runtime-checks > details').length,12);assert.equal(document.querySelectorAll('.runtime-checks > details.check-failed').length,0,'Local JS board must keep passing without Python');
 // Synthetic UI fixture only. Real Python computations and HTTP are verified by separate suites.
 let requests=0;const parityFixture={service:'date-loom-python-parity',fixtureVersion:1,runtime:{language:'Python',version:'3.12.0-ui-fixture',tzdataSource:'UI test fixture only',tzdataVersion:'not a deployed runtime'},vectors:parityCases.filter(v=>v.golden).map(v=>({id:v.id,engine:v.engine,input:v.input,actual:evaluateCase(v),milliseconds:1}))};
 globalThis.fetch=async()=>{requests++;return new Response(JSON.stringify(parityFixture),{status:200,headers:{'content-type':'application/json'}});};
 document.querySelector('[aria-label="Verify Python parity"]').click();await wait(()=>document.querySelector('.python-state.verified'),'Inspector did not show independently compared parity fixture');assert.match(document.querySelector('.python-state').textContent,/12\/12/);assert.equal(requests,1);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:false});document.querySelector('[aria-label="Verify Python parity"]').click();await wait(()=>document.querySelector('.python-state.unavailable'),'Offline parity should show unavailable, not stale verified');assert.equal(requests,1,'Offline Inspector must not send a parity request');assert.equal(document.querySelectorAll('.runtime-checks > details.check-failed').length,0);
 console.log('PASS · DOM integration: calendar, persistent booking builder/availability, owner publication/confirmation/import, guest retry/receipt/offline, Find/Energy, replica consent/reload, offline queue honesty, and Inspector unavailable/verified/offline states');
}finally{globalThis.fetch=originalFetch;await unmount(app);window.happyDOM.abort();}
