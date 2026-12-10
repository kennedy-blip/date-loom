<script>
 import {onMount} from 'svelte';
 import {Plus,X,Globe,Clock,ArrowUpRight,Search,Shield,Check,Users,Download} from 'lucide-svelte';
 import {findSlots} from '../engines/slotFinder.js';
 import {calendarOccurrences} from '../engines/occurrences.js';
 import {readFreeBusy} from '../engines/freeBusy.js';
 import {wallToInstant,instantToWall} from '../engines/wallClock.js';
 import {loadSetting,saveSetting} from '../db/vault.js';
 export let events=[];
 export let anchor=new Date();
 export let tier='Pro';
 export let onChoose=()=>{};
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const localDate=d=>instantToWall(d,zone).slice(0,10);
 const last=new Date(anchor);last.setDate(last.getDate()+6);
 let from=localDate(anchor),to=localDate(last),duration=45,before=0,after=0,roster=[{id:'owner',name:'You',timeZone:zone,from:'09:00',to:'17:00',days:[1,2,3,4,5],sourceEvents:[]}],results=[],error='',searched=false,signature='',measured=0,ready=false;
 const dayLabels=['S','M','T','W','T','F','S'];
 $: currentSignature=JSON.stringify({from,to,duration,before,after,roster,events});
 $: if(currentSignature!==signature){results=[];searched=false;}
 onMount(()=>{loadSetting('find-roster').then(value=>{if(Array.isArray(value)&&value.length&&value[0].id==='owner')roster=value;ready=true;}).catch(()=>ready=true);});
 function update(id,patch){roster=roster.map(a=>a.id===id?{...a,...patch}:a);error='';}
 function add(){if(tier==='Standard'&&roster.length>=2){error='Switch to the free Pro workspace role to search with 3+ attendees.';return;}roster=[...roster,{id:crypto.randomUUID(),name:`Attendee ${roster.length+1}`,timeZone:'Europe/Berlin',from:'09:00',to:'17:00',days:[1,2,3,4,5],sourceEvents:[]}];}
 function importBusy(id,text){try{update(id,{sourceEvents:readFreeBusy(text)});}catch(e){error=e.message;}}
 function search(){
  error='';
  try{
   if(tier==='Standard'&&roster.length>2)throw new Error('Standard supports 2 attendees. Switch to the free Pro role for 3+.');
   if(roster.some(a=>!a.name.trim()))throw new Error('Give each attendee a name');
   const rangeStart=wallToInstant(`${from}T00:00:00`,roster[0].timeZone);
   const endDay=new Date(`${to}T00:00:00Z`);endDay.setUTCDate(endDay.getUTCDate()+1);
   const rangeEnd=wallToInstant(`${endDay.toISOString().slice(0,10)}T00:00:00`,roster[0].timeZone);
   const attendees=roster.map(a=>{
    const source=calendarOccurrences(a.id==='owner'?events:a.sourceEvents,rangeStart,rangeEnd);
    return {id:a.id,name:a.name,timeZone:a.timeZone,workingHours:Object.fromEntries(a.days.map(day=>[day,[[a.from,a.to]]])),busy:source.filter(e=>e.calendar!=='focus'&&e.availability!=='free'),focus:source.filter(e=>e.calendar==='focus')};
   });
   const start=performance.now();results=findSlots({attendees,rangeStart,rangeEnd,duration:+duration,bufferBefore:+before,bufferAfter:+after});measured=performance.now()-start;
   signature=currentSignature;searched=true;
   saveSetting('find-roster',roster).catch(()=>error='Search works, but attendee preferences could not be saved.');
  }catch(e){error=e.message;results=[];searched=false;}
 }
 const format=(instant,timeZone)=>new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(instant));
</script>
<p class="find-intro">A good time for everyone. Without the back-and-forth.</p>
<div class="info-strip"><Shield size={17}/><span>Works entirely on this device. Your calendars are included; other attendees use only the working hours and busy data you supply. No external calendars are connected.</span></div>
<div class="find-roster">{#each roster as attendee,i (attendee.id)}<section class="attendee-card">
 <div class="attendee-card-heading"><span class="attendee-index">{i+1}</span><strong>{attendee.id==='owner'?'Your availability':attendee.name}</strong>{#if i>0}<button title="Remove {attendee.name}" onclick={()=>roster=roster.filter(a=>a.id!==attendee.id)}><X size={14}/></button>{/if}</div>
 <div class="form-row"><label>Name<input aria-label="Attendee {i+1} name" value={attendee.name} oninput={e=>update(attendee.id,{name:e.target.value})}/></label><label>Timezone<input aria-label="Attendee {i+1} timezone" value={attendee.timeZone} onchange={e=>update(attendee.id,{timeZone:e.target.value})} placeholder="Europe/Berlin" list="find-timezones"/></label></div>
 <div class="day-choices">{#each dayLabels as day,index}<button class:chosen={attendee.days.includes(index)} title={['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][index]} aria-pressed={attendee.days.includes(index)} onclick={()=>update(attendee.id,{days:attendee.days.includes(index)?attendee.days.filter(d=>d!==index):[...attendee.days,index]})}>{day}</button>{/each}</div>
 <div class="form-row working-times"><label>Work starts<input type="time" value={attendee.from} onchange={e=>update(attendee.id,{from:e.target.value})}/></label><label>Work ends<input type="time" value={attendee.to} onchange={e=>update(attendee.id,{to:e.target.value})}/></label></div>
 {#if i===0}<small class="availability-source"><Check size={11}/> All your calendars, including hidden and focus blocks</small>{:else}<details class="busy-import"><summary>{attendee.sourceEvents.length?`${attendee.sourceEvents.length} busy records supplied`:'No busy data supplied · working hours only'}</summary><p>Paste a LOOM-CAL://v1: code or ICS calendar. Event titles are discarded; recurring busy times are retained.</p><textarea aria-label="Busy calendar for {attendee.name}" placeholder="LOOM-CAL://v1:… or BEGIN:VCALENDAR…" onchange={e=>importBusy(attendee.id,e.target.value)}></textarea>{#if attendee.sourceEvents.length}<button class="clear-busy" onclick={()=>update(attendee.id,{sourceEvents:[]})}>Clear supplied busy times</button>{/if}</details>{/if}
 </section>{/each}</div>
<datalist id="find-timezones">{#each ['Africa/Nairobi','UTC','America/New_York','America/Los_Angeles','Europe/Berlin','Europe/London','Asia/Kolkata','Asia/Tokyo','Australia/Sydney'] as z}<option value={z}></option>{/each}</datalist>
<button class="secondary find-add" onclick={add}><Plus size={14}/> Add attendee</button>
<div class="form-row"><label>From<input type="date" bind:value={from}/></label><label>Through<input type="date" bind:value={to}/></label></div>
<div class="form-row"><label>Meeting duration<select bind:value={duration}>{#each [15,30,45,60,90,120] as minutes}<option value={minutes}>{minutes} minutes</option>{/each}</select></label><label>Buffer before<select bind:value={before}>{#each [0,5,10,15,30,60] as minutes}<option value={minutes}>{minutes} minutes</option>{/each}</select></label></div>
<label>Buffer after<select bind:value={after}>{#each [0,5,10,15,30,60] as minutes}<option value={minutes}>{minutes} minutes</option>{/each}</select></label>
<button class="primary find-search" onclick={search} disabled={!ready}><Search size={15}/> Find a little room</button>
{#if error}<p class="form-error" role="alert">{error}</p>{/if}
{#if searched}<div class="find-results-heading"><h3>{results.length?'Your best shared windows':'No shared windows'}</h3><small>Ranked for your group</small></div>{#if !results.length}<p class="find-empty">Try a wider date range, shorter meeting, or different working hours. Busy and focus time will never be booked over.</p>{/if}{#each results as slot,index}<article class="slot-card"><div class="slot-rank">{index===0?'BEST FIT':`OPTION ${index+1}`}<span>{slot.score.toFixed(2)} fit</span></div><h3>{format(slot.start,roster[0].timeZone)}</h3><p class="slot-duration"><Clock size={12}/> {duration} minutes · {roster[0].timeZone.replaceAll('_',' ')}</p><div class="world-ribbon">{#each roster as a}<span><strong>{a.name}</strong>{new Intl.DateTimeFormat('en-GB',{timeZone:a.timeZone,hour:'2-digit',minute:'2-digit'}).format(new Date(slot.start))}–{new Intl.DateTimeFormat('en-GB',{timeZone:a.timeZone,hour:'2-digit',minute:'2-digit'}).format(new Date(slot.end))}<small>{a.timeZone.split('/').at(-1).replaceAll('_',' ')}</small></span>{/each}</div><p class="slot-explanation">{slot.explanation}</p><button class="secondary" onclick={()=>onChoose({...slot,attendees:roster.map(a=>({id:a.id,name:a.name,timeZone:a.timeZone})),duration:+duration})}>Use this time <ArrowUpRight size={14}/></button></article>{/each}{/if}
