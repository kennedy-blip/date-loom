<script>
 import {onMount} from 'svelte';
 import {Shield,Sparkles,RotateCcw,ArrowRight,Check,X,Lock,Activity} from 'lucide-svelte';
 import {energyAt,optimizeSchedule,applyOptimization} from '../engines/energyOptimizer.js';
 import {calendarOccurrences} from '../engines/occurrences.js';
 import {instantToWall,wallToInstant} from '../engines/wallClock.js';
 import {loadSetting,saveSetting} from '../db/vault.js';
 export let events=[];
 export let anchor=new Date();
 export let tier='Pro';
 export let onApply=()=>{};
 export let onFocus=()=>{};
 let chronotype=0,points=null,plan=null,signature='',error='',elapsed=0,ready=false;
 const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const pointHours=[6,10,14,18];
 $: monday=(()=>{const d=new Date(anchor);d.setDate(d.getDate()-(d.getDay()+6)%7);d.setHours(0,0,0,0);return d;})();
 $: nextMonday=(()=>{const d=new Date(monday);d.setDate(d.getDate()+7);return d;})();
 $: schedule=calendarOccurrences(events,monday,nextMonday).filter(e=>new Date(e.start)<nextMonday&&new Date(e.end)>monday);
 $: budget=schedule.filter(e=>e.calendar==='focus').reduce((sum,e)=>sum+(Math.min(+new Date(e.end),+nextMonday)-Math.max(+new Date(e.start),+monday))/3600000,0);
 $: curve={chronotype:+chronotype,controlPoints:points};
 $: path=Array.from({length:97},(_,i)=>{const hour=i/4;return `${i?'L':'M'}${hour/24*360},${100-energyAt(hour,curve)*80}`;}).join(' ');
 $: currentSignature=JSON.stringify({events,anchor:+anchor,chronotype,points});
 $: if(plan&&signature!==currentSignature)plan=null;
 onMount(()=>{loadSetting('energy-curve').then(value=>{if(value){try{energyAt(10,value);chronotype=value.chronotype||0;points=value.controlPoints||null;}catch{error='Saved curve was invalid; the default curve is active.';}}ready=true;}).catch(()=>ready=true);});
 function saveCurve(){saveSetting('energy-curve',curve).catch(()=>error='Curve works, but settings could not be saved.');}
 function changePoint(index,value){
  const next=points?points.map(p=>({...p})):pointHours.map(hour=>({hour,value:energyAt(hour)}));
  next[index].value=Math.max(0,Math.min(1,value));points=next;
 }
 function dragPoint(event,index){
  if(event.button!==0)return;event.preventDefault();
  const target=event.currentTarget,svg=target.ownerSVGElement,bounds=svg.getBoundingClientRect(),previous=points?.map(p=>({...p}))||null;
  target.setPointerCapture(event.pointerId);
  const move=e=>{const y=(e.clientY-bounds.top)/bounds.height*120;changePoint(index,(100-y)/80);};
  const clear=()=>{target.removeEventListener('pointermove',move);target.removeEventListener('pointerup',done);target.removeEventListener('pointercancel',cancel);};
  const done=()=>{clear();saveCurve();};const cancel=()=>{clear();points=previous;};
  move(event);target.addEventListener('pointermove',move);target.addEventListener('pointerup',done);target.addEventListener('pointercancel',cancel);
 }
 function optimize(){
  error='';if(tier==='Standard'){error='Select the free Pro role to use Energy Loom.';return;}
  try{const start=performance.now();const result=optimizeSchedule({events:schedule,timeZone,rangeStart:monday.toISOString(),rangeEnd:nextMonday.toISOString(),...curve});elapsed=performance.now()-start;signature=currentSignature;plan=result;}catch(e){error=e.message;}
 }
 function accept(){try{
  // Recheck against the full expanded calendar, then apply the same atomic plan to raw events.
  applyOptimization(schedule,plan);const next=applyOptimization(events,plan);onApply(next);plan=null;
 }catch(e){error=e.message;plan=null;}}
 const localTime=instant=>new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',hour:'numeric',minute:'2-digit'}).format(new Date(instant));
</script>
<p class="find-intro">Your attention is worth protecting.</p>
<div class="focus-summary"><Shield size={25}/><div><strong>{budget.toFixed(1)} hours</strong><small>reserved for deep work this week</small></div></div>
<p class="focus-disclosure">Focus blocks are hard exclusions in Loom Find and Energy Loom. Automatic regeneration and invitation handling are not connected yet.</p>
<div class="energy-section-title"><h3>Your natural rhythm</h3><small>{points?'CUSTOM CURVE':'TWO-PEAK MODEL'}</small></div>
<div class="interactive-energy"><svg viewBox="0 0 360 120" aria-label="Energy curve with four adjustable control points"><defs><linearGradient id="energy-area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b7c799" stop-opacity=".24"/><stop offset="1" stop-color="#b7c799" stop-opacity="0"/></linearGradient></defs><path d="{path} L360,110 L0,110 Z" fill="url(#energy-area)"/><line x1="0" x2="360" y1="44" y2="44" stroke="#b7c79922" stroke-dasharray="3 5"/><path d={path} fill="none" stroke="#b7c799" stroke-width="2"/>{#each pointHours as hour,i}<circle cx={(hour+(points?+chronotype:0))/24*360} cy={100-(points?.[i]?.value??energyAt(hour,curve))*80} r="5" fill="#d0dfb8" stroke="#344329" stroke-width="2" role="slider" tabindex="0" aria-label="Energy at {hour}:00" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((points?.[i]?.value??energyAt(hour,curve))*100)} onpointerdown={e=>dragPoint(e,i)} onkeydown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();changePoint(i,(points?.[i]?.value??energyAt(hour,curve))+(e.key==='ArrowUp'?.05:-.05));saveCurve();}}}/>{/each}</svg><div class="curve-axis"><span>12 AM</span><span>6 AM</span><span>NOON</span><span>6 PM</span><span>12 AM</span></div></div>
<p class="curve-hint">Drag the four dots, or focus one and use ↑ / ↓. High-load work belongs near the peaks.</p>
<label>Chronotype<input aria-label="Chronotype" type="range" min="-2" max="2" step=".25" bind:value={chronotype} onchange={saveCurve}/><div class="range-label"><span>Early bird −2h</span><span>Night owl +2h</span></div></label>
<button class="curve-reset" onclick={()=>{points=null;chronotype=0;saveCurve();}}><RotateCcw size={12}/> Reset to natural curve</button>
<button class="secondary focus-add" onclick={onFocus}><Shield size={15}/> Add a protected focus block</button>
<section class="optimizer-card"><span class="eyebrow">ENERGY LOOM</span><h3>A gentler kind of productivity.</h3><p>Match flexible work to your energy. Searches this week, within 9 AM–5 PM on weekdays. Pinned events, recurring events and focus blocks stay put.</p><div class="optimizer-count"><Lock size={12}/> {schedule.filter(e=>!e.flexible||e.pinned||e.rrule||e.calendar==='focus').length} fixed <span>·</span> <Sparkles size={12}/> {schedule.filter(e=>e.flexible&&!e.pinned&&!e.rrule&&e.calendar!=='focus').length} flexible</div><button class="primary" disabled={!ready||tier==='Standard'} onclick={optimize}><Sparkles size={15}/> Optimize my week</button>{#if tier==='Standard'}<p class="curve-hint">Available in the free Pro workspace role.</p>{/if}
 {#if plan}<div class="optimization-scores"><div><small>BEFORE</small><strong>{plan.before.toFixed(2)}</strong></div><ArrowRight size={17}/><div><small>PROPOSED</small><strong>{plan.after.toFixed(2)}</strong></div><span>+{plan.delta.toFixed(2)}</span></div><p class="proposal-note">Nothing has moved. Review each suggestion, then Accept or Discard.</p>{#each plan.moves as move}<div class="energy-move"><strong>{move.title}</strong><div>{localTime(move.from)} <ArrowRight size={11}/> {localTime(move.to)}</div><p>{move.reason}</p></div>{/each}{#if !plan.moves.length}<p class="find-empty">No improving moves found. Mark an event flexible in its editor to include it, or adjust your curve.</p>{:else}<button class="primary accept-plan" onclick={accept}><Check size={15}/> Accept {plan.moves.length} move{plan.moves.length===1?'':'s'}</button>{/if}<button class="secondary discard-plan" onclick={()=>plan=null}><X size={14}/> Discard proposal</button>{/if}
</section>
{#if error}<p class="form-error" role="alert">{error}</p>{/if}
