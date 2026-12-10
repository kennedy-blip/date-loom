<script>
 import BookingCloud from './BookingCloud.svelte';
 import {onMount} from 'svelte';
 import {loadSetting,saveSetting} from '../db/vault.js';
 import {validatePage,bookingSlots} from '../engines/bookingEngine.js';
 import {calendarOccurrences} from '../engines/occurrences.js';
 import {instantToWall,wallToInstant} from '../engines/wallClock.js';
 export let events=[];
 export let onReconcile=async()=>false;
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const today=instantToWall(new Date(),zone).slice(0,10);
 const end=new Date(`${today}T00:00:00Z`);end.setUTCDate(end.getUTCDate()+30);
 const defaults=()=>({slug:'time-to-connect',title:'A little time to connect',hostName:'You',timeZone:zone,dateStart:today,dateEnd:end.toISOString().slice(0,10),bufferBefore:0,bufferAfter:0,minNotice:60,weeklyHours:Object.fromEntries(Array.from({length:7},(_,d)=>[d,d>0&&d<6?[['09:00','17:00']]:[]])),types:[{id:'intro',name:'Introduction',duration:30,location:'jitsi',locationText:'',questions:[]}]});
 let page=defaults(),ready=false,error='',message='',saving=false,hasSaved=false,saved='',typeId='intro',previewDate=today,results=[],searched=false,signature='',slot='';
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 $: current=JSON.stringify({page,events,previewDate,typeId});
 $: dirty=JSON.stringify(page)!==saved;
 $: if(current!==signature){results=[];searched=false;slot='';}
 onMount(()=>{let active=true;loadSetting('booking-page-v1').then(value=>{if(!active)return;if(value){page=validatePage(value);typeId=page.types[0].id;previewDate=page.dateStart;hasSaved=true;saved=JSON.stringify(page);}}).catch(e=>{if(active)error=`Could not restore booking page: ${e.message}`;}).finally(()=>{if(active)ready=true;});return()=>active=false;});
 async function save(){error='';message='';try{const normalized=validatePage(page);saving=true;await saveSetting('booking-page-v1',normalized);saved=JSON.stringify(normalized);hasSaved=true;message='Saved on this device. Not published.';}catch(e){error=e.message;}finally{saving=false;}}
 function addType(){page={...page,types:[...page.types,{id:`meeting-${crypto.randomUUID().slice(0,8)}`,name:'New meeting',duration:30,location:'text',locationText:'',questions:[]}]};}
 function hours(day,enabled){page.weeklyHours[day]=enabled?[['09:00','17:00']]:[];page={...page};}
 function search(){error='';message='';try{
  const valid=validatePage(page),start=wallToInstant(`${previewDate}T00:00:00`,valid.timeZone),end=new Date(+start+3*86400000);
  const expanded=calendarOccurrences(events,new Date(+start-86400000),end);
  if(expanded.some(e=>e.recurrenceError))throw new Error('A recurring event could not be expanded; availability is unsafe to show.');
  results=bookingSlots({page:valid,typeId,date:previewDate,now:Date.now(),busy:expanded.filter(e=>e.availability!=='free'&&e.status!=='CANCELLED')});
  signature=current;searched=true;slot='';
 }catch(e){error=e.message;results=[];searched=false;}}
 const time=value=>new Intl.DateTimeFormat('en',{timeZone:page.timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(value));
</script>
<p>Build your booking page, with a little breathing room.</p>
<div class="info-strip">Device draft · saving below does not publish. Online publication requires sign-in and explicit consent in the Online booking section.</div>
{#if !ready}<p role="status">Loading saved page…</p>{:else}
<form onsubmit={e=>{e.preventDefault();save();}}>
 <label>Page title<input required maxlength="100" bind:value={page.title}/></label>
 <div class="form-row"><label>Host name<input required maxlength="60" bind:value={page.hostName}/></label><label>Page slug<input required pattern="[a-z0-9][a-z0-9-]{2,47}" bind:value={page.slug}/></label></div>
 <label>Host timezone<input required bind:value={page.timeZone}/></label>
 <div class="form-row"><label>First available date<input required type="date" bind:value={page.dateStart}/></label><label>Last available date<input required type="date" bind:value={page.dateEnd}/></label></div>
 <small>Date limits may span at most 60 days. Times below use the host timezone.</small>
 <h3>Weekly availability</h3>
 {#each days as day,index}
 <div class="booking-hours"><label class="check-label"><input type="checkbox" checked={!!page.weeklyHours[index]?.length} onchange={e=>hours(index,e.currentTarget.checked)}/>{day}</label>
 {#each page.weeklyHours[index]||[] as window,w}<div class="form-row"><label>From · {day}<input required type="time" bind:value={page.weeklyHours[index][w][0]}/></label><label>Until · {day}<input required type="time" bind:value={page.weeklyHours[index][w][1]}/></label></div>{/each}</div>
 {/each}
 <div class="form-row"><label>Buffer before (minutes)<input type="number" min="0" max="120" required bind:value={page.bufferBefore}/></label><label>Buffer after (minutes)<input type="number" min="0" max="120" required bind:value={page.bufferAfter}/></label></div>
 <label>Minimum notice (minutes)<input required type="number" min="0" max="10080" bind:value={page.minNotice}/></label>
 <h3>Meeting types</h3>
 {#each page.types as type,i (type.id)}
 <fieldset class="panel-card"><legend>Meeting {i+1}</legend>
 <label>Meeting name<input required maxlength="100" bind:value={type.name}/></label>
 <label>Duration (minutes)<input required type="number" min="5" max="240" step="5" bind:value={type.duration}/></label>
 <label>Location<select bind:value={type.location}><option value="jitsi">Jitsi Meet</option><option value="text">Custom location</option></select></label>
 {#if type.location==='text'}<label>Location details<input maxlength="200" bind:value={type.locationText}/></label>{:else}<small>A unique meeting link will require a confirmed online reservation.</small>{/if}
 <h4>Guest questions</h4>
 {#each type.questions as question,q (question.id)}
 <label>Question {q+1}<input required maxlength="240" bind:value={question.label}/></label>
 <label class="check-label"><input type="checkbox" bind:checked={question.required}/>Required answer</label>
 <button type="button" class="secondary" onclick={()=>{type.questions=type.questions.filter(x=>x.id!==question.id);}}>Remove question {q+1}</button>
 {/each}
 <button type="button" class="secondary" disabled={type.questions.length>=5} onclick={()=>{type.questions=[...type.questions,{id:`q-${crypto.randomUUID().slice(0,8)}`,label:'What would you like to discuss?',required:false}];}}>Add guest question</button>
 <button type="button" class="secondary" disabled={page.types.length===1} onclick={()=>{page.types=page.types.filter(t=>t.id!==type.id);if(typeId===type.id)typeId=page.types[0].id;}}>Remove meeting type</button>
 </fieldset>{/each}
 <button type="button" class="secondary" disabled={page.types.length>=20} onclick={addType}>Add meeting type</button>
 <button class="primary" type="submit" disabled={saving}>{saving?'Saving…':'Save booking draft'}</button>
 <p role="status">{!hasSaved?'Not yet saved on this device':dirty?'Unsaved changes':'Draft matches saved settings'}{message?` · ${message}`:''}</p>
</form>
<BookingCloud {page} {events} {onReconcile} onLoad={value=>{page=value;typeId=page.types[0].id;previewDate=page.dateStart;}}/>
<h3>Availability preview</h3>
<p>Checks this device’s calendar, including recurring events and focus time. It does not reserve a slot or send invitations.</p>
<label>Preview meeting<select bind:value={typeId}>{#each page.types as type}<option value={type.id}>{type.name} · {type.duration} min</option>{/each}</select></label>
<label>Preview date<input type="date" bind:value={previewDate}/></label>
<button class="secondary" onclick={search}>Check available times</button>
{#if searched}<div class="slot-buttons">{#each results as result}<button class:chosen={slot===result.start} onclick={()=>slot=result.start}>{time(result.start)}</button>{/each}</div>{#if !results.length}<p>No available slots for this date and notice period.</p>{/if}{/if}
{#if slot}<p role="status">Preview only: {time(slot)}. Nothing has been reserved.</p>{/if}
<button class="primary" disabled>Guest submission uses the published guest page</button>
{/if}
{#if error}<p class="form-error" role="alert">{error}</p>{/if}
