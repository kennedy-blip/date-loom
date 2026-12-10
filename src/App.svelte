<script>
 import NativeReminders from './lib/components/NativeReminders.svelte';
 import {exportFile} from './lib/platform/exportFile.js';
 import {onMount} from 'svelte';
 import {CalendarDays,ChevronLeft,ChevronRight,Plus,Search,ArrowUpRight,ArrowRight,Check,Globe,Settings,Shield,Leaf,Link,Clock,Video,MoreHorizontal,X,Download,Smartphone,Monitor,Command,Sparkles,PanelLeft,ExternalLink,CheckCheck,Cloud,Sun,Moon,SlidersHorizontal,Trash2,Copy,Menu} from 'lucide-svelte';
 import BookingDrawer from './lib/components/BookingDrawer.svelte';
 import SyncDrawer from './lib/components/SyncDrawer.svelte';
 import SyncDiagnostics from './lib/components/SyncDiagnostics.svelte';
 import EnergyPanel from './lib/components/EnergyPanel.svelte';
 import {guessLoad} from './lib/engines/energyOptimizer.js';
 import FindDrawer from './lib/components/FindDrawer.svelte';
 import RuntimeChecks from './lib/components/RuntimeChecks.svelte';
 import {calendarOccurrences,editOccurrence,deleteOccurrence} from './lib/engines/occurrences.js';
 import {parseRule} from './lib/engines/rruleEngine.js';
 import {instantToWall,wallToInstant} from './lib/engines/wallClock.js';
 import {parseEvent} from './lib/engines/chronoParse.js';
 import {loadEvents,saveEvents,loadSetting,saveSetting,mergeReplica,subscribeVault} from './lib/db/vault.js';
 import {exportICS} from './lib/engines/ics.js';
 let today=new Date(), anchor=new Date(), view='Week', drawer='', query='', events=[], selected=null, theme=storedTheme(), tier='Pro', phone=false, toast='', hidden=[], search='', editing=false, title='', date='', time='09:00', duration=60, calendar='work', video=false, flexible=false, previewMoves=false, ready=false, recurrence='', editScope='this', eventZone=Intl.DateTimeFormat().resolvedOptions().timeZone, formError='', storageState='Loading local vault', draftRange=null, cognitiveLoad='medium', pinned=false, eventAttendees=[], meetingUrl='', reminderMinutes=-1, reminderEvents=[];
 const calendars=[{id:'work',name:'Work',color:'#b4a1dc'},{id:'personal',name:'Personal',color:'#a8c5a2'},{id:'focus',name:'Focus time',color:'#d9bc7c'},{id:'bookings',name:'Bookings',color:'#89b6c9'}];
 const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 $: monday=(()=>{const d=new Date(anchor);d.setDate(d.getDate()-((d.getDay()+6)%7));d.setHours(0,0,0,0);return d;})();
 $: days=Array.from({length:view==='Day'?1:7},(_,i)=>{const d=new Date(view==='Day'?anchor:monday);d.setDate(d.getDate()+i);return d;});
 $: monthLabel=anchor.toLocaleDateString('en-US',{month:'long',year:'numeric'});
 $: expanded=calendarOccurrences(events, new Date(anchor.getFullYear(),anchor.getMonth(),-7),new Date(anchor.getFullYear(),anchor.getMonth()+1,8));
 $: visible=expanded.filter(e=>!hidden.includes(e.calendar)&&e.title.toLowerCase().includes(search.toLowerCase()));
 $: parsedQuick=previewQuick(query,today);
 $: ghost=parsedQuick.event;
 function previewQuick(text,reference){if(!text.trim())return {event:null,error:''};try{return {event:parseEvent(text,reference),error:''};}catch(error){return {event:null,error:error.message};}}
 $: weekEvents=visible.filter(e=>new Date(e.start)>=monday&&new Date(e.start)<new Date(+monday+7*86400000));
 $: monthDays=(()=>{const d=new Date(anchor.getFullYear(),anchor.getMonth(),1);d.setDate(d.getDate()-(d.getDay()+6)%7);const last=new Date(anchor.getFullYear(),anchor.getMonth()+1,0);const count=Math.ceil(((last-d)/86400000+1)/7)*7;return Array.from({length:count},(_,i)=>{const next=new Date(d);next.setDate(d.getDate()+i);return next;});})();
 const sameDay=(a,b)=>new Date(a).toDateString()===new Date(b).toDateString();
 const fmt=s=>new Date(s).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
 const shortTime=s=>new Date(s).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toLowerCase().replace(':00','');
 const color=id=>calendars.find(c=>c.id===id)?.color||'#b4a1dc';
 function storedTheme(){try{return localStorage.getItem('loom-theme')||'obsidian';}catch{return 'obsidian';}}
 function notify(s){toast=s;setTimeout(()=>toast='',3500);}
 let persistenceRevision=0;
 async function persist(){
  const revision=++persistenceRevision,snapshot=structuredClone(events);storageState='Saving on this device';
  try{
   await saveEvents(snapshot);
   if(revision===persistenceRevision){const merged=await loadEvents();if(revision===persistenceRevision){events=merged;reminderEvents=structuredClone(merged);storageState='Saved on this device';}}
   return true;
  }catch{if(revision===persistenceRevision)storageState='Not saved · storage unavailable';notify('Storage unavailable. Keep this window open.');return false;}
 }
 function seed(){const mon=new Date(today);mon.setDate(mon.getDate()-(mon.getDay()+6)%7);const make=(day,hour,min,len,title,calendar,extra={})=>{let d=new Date(mon);d.setDate(d.getDate()+day);d.setHours(hour,min,0,0);return {id:crypto.randomUUID(),title,start:d.toISOString(),end:new Date(+d+len*60000).toISOString(),calendar,sample:true,...extra};};return [make(0,9,0,60,'Weekly intentions','personal'),make(0,11,0,90,'Brand exploration','work',{flexible:true,attendee:'Alex'}),make(1,10,0,60,'Product sync','work',{attendee:'Design team',video:true}),make(1,13,0,60,'Lunch with Maya','personal'),make(2,9,0,120,'Deep work','focus'),make(2,13,30,60,'Website exploration','work',{flexible:true}),make(3,10,0,45,'Discovery call','bookings',{video:true,attendee:'Jamie Chen'}),make(3,14,0,60,'Design review','work',{attendee:'Design team'}),make(4,9,30,60,'Coffee & a good book','personal'),make(4,12,0,90,'Wrap up & reflect','work')];}
 onMount(()=>{
  let disposed=false;
  async function initialize(){
   try{
    events=await loadEvents();reminderEvents=structuredClone(events);storageState='Preparing local calendar';
    if(!await loadSetting('sample-seeded',false)){if(!events.length){events=seed();if(await persist())await saveSetting('sample-seeded',true);}else await saveSetting('sample-seeded',true);}
    if(!storageState.startsWith('Not saved'))storageState='Saved on this device';
   }catch{storageState='Local vault unavailable';notify('Local storage is unavailable. Export a backup before closing.');}
   if(disposed)return;
   ready=true;document.querySelector('input[aria-label="Loom Line natural-language event"]')?.focus();
  }
  initialize();
  const unsubscribe=subscribeVault(async({source})=>{if(source!=='peer'||!ready||disposed)return;const revision=persistenceRevision;try{const next=await loadEvents();if(!disposed&&revision===persistenceRevision){events=next;reminderEvents=structuredClone(next);storageState='Saved on this device';}}catch{notify('Could not refresh changes from another tab');}});
  const t=setInterval(()=>today=new Date(),60000);
  return()=>{disposed=true;clearInterval(t);unsubscribe();};
 });
 function addQuick(){if(!ghost)return;events=[...events,{...ghost,id:crypto.randomUUID()}];query='';persist();notify('A little more organized. Event added.');}
 function navigate(dir){const d=new Date(anchor);if(view==='Month')d.setMonth(d.getMonth()+dir);else d.setDate(d.getDate()+dir*(view==='Day'?1:7));anchor=d;}
 function openEditor(e=null,d=null,h=9){
  reminderMinutes=e?.reminders?.[0]??-1;selected=e;title=e?.title||'';eventZone=e?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
  const local=instantToWall(e?.start||d||anchor,eventZone);date=local.slice(0,10);time=e?local.slice(11,16):`${String(h).padStart(2,'0')}:00`;
  duration=e?(new Date(e.end)-new Date(e.start))/60000:60;calendar=e?.calendar||'work';video=e?.video||false;flexible=e?.flexible||false;recurrence=e?.rrule||'';cognitiveLoad=e?.load||guessLoad(e?.title||'');pinned=e?.pinned||false;eventAttendees=e?.attendees||(e?.attendee?[{name:e.attendee}]:[]);meetingUrl=e?.meetingUrl||`https://meet.jit.si/dateloom-${crypto.randomUUID()}`;editScope='this';formError='';editing=true;
 }
 function saveEvent(){
  if(!title.trim())return;
  try{
   if(recurrence)parseRule(recurrence);
   const start=wallToInstant(`${date}T${time}:00`,eventZone);
   const patch={title,reminders:reminderMinutes<0?[]:[Number(reminderMinutes)],start:start.toISOString(),end:new Date(+start+duration*60000).toISOString(),calendar,video,flexible,load:cognitiveLoad,pinned,attendees:eventAttendees,meetingUrl:video?meetingUrl:'',rrule:recurrence,timeZone:eventZone};
   if(selected)events=editOccurrence(events,selected,patch,editScope);
   else events=[...events,{...patch,id:crypto.randomUUID()}];
   persist();editing=false;notify(selected?'Event updated':'Event added to your calendar');
  }catch(error){formError=error.message;}
 }
 function removeEvent(){events=deleteOccurrence(events,selected,editScope);persist();editing=false;notify('Event deleted');}
 function drop(e,d,h){
  e.preventDefault();const id=e.dataTransfer.getData('text/plain'),old=expanded.find(x=>x.id===id);if(!old)return;
  const start=new Date(d);start.setHours(h,0,0,0);
  events=editOccurrence(events,old,{start:start.toISOString(),end:new Date(+start+(new Date(old.end)-new Date(old.start))).toISOString()},'this');
  persist();notify(old.seriesId?'Only this occurrence moved':'Event moved');
 }
 function resizeEvent(event,newDuration){
  const duration=Math.max(15,Math.min(720,newDuration));
  events=editOccurrence(events,event,{end:new Date(+new Date(event.start)+duration*60000).toISOString()},'this');persist();
 }
 function startResize(pointer,event){
  if(pointer.button!==0)return;
  pointer.preventDefault();pointer.stopPropagation();
  const handle=pointer.currentTarget,block=handle.closest('.event'),startY=pointer.clientY,initial=(new Date(event.end)-new Date(event.start))/60000;
  let next=initial;block.draggable=false;block.classList.add('resizing');handle.setPointerCapture(pointer.pointerId);
  const move=e=>{next=Math.max(15,Math.min(720,Math.round((initial+(e.clientY-startY)/1.12)/15)*15));block.style.height=`${Math.max(40,next*1.12-4)}px`;};
  const finish=e=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',cancel);block.draggable=true;block.classList.remove('resizing');if(next!==initial){resizeEvent(event,next);notify('Event duration updated');}};
  const cancel=()=>{next=initial;block.style.height=`${Math.max(40,initial*1.12-4)}px`;finish();};
  handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',cancel);
 }
 function startCreate(pointer,day){
  if(pointer.button!==0)return;
  const cell=pointer.currentTarget,column=cell.parentElement,top=column.getBoundingClientRect().top,startY=pointer.clientY;
  const minute=y=>Math.max(7*60,Math.min(19*60,Math.round(((y-top)/1.12+7*60)/15)*15));
  const from=minute(startY);let moved=false;
  cell.setPointerCapture(pointer.pointerId);
  const move=e=>{if(Math.abs(e.clientY-startY)<6&&!moved)return;moved=true;const to=minute(e.clientY);draftRange={day:day.toDateString(),from:Math.min(from,to),to:Math.max(from+15,to)};};
  const clean=()=>{cell.removeEventListener('pointermove',move);cell.removeEventListener('pointerup',finish);cell.removeEventListener('pointercancel',cancel);};
  const finish=()=>{const range=draftRange;clean();draftRange=null;if(moved&&range){openEditor(null,day,Math.floor(range.from/60));time=`${String(Math.floor(range.from/60)).padStart(2,'0')}:${String(range.from%60).padStart(2,'0')}`;duration=range.to-range.from;}};
  const cancel=()=>{clean();draftRange=null;};
  cell.addEventListener('pointermove',move);cell.addEventListener('pointerup',finish);cell.addEventListener('pointercancel',cancel);
 }
 function download(content,name,type){return exportFile(content,name,type).catch(error=>notify(`Export failed: ${error.message}`));}


</script>

<svelte:head><meta name="description" content="A calmer kind of calendar. Plan your days, protect your focus, and make room for what matters with Date Loom."/></svelte:head>

<div class="app {theme} {phone?'phone-mode':''}">
 <aside class="sidebar">
  <a class="brand" href="/" onclick={(e)=>{e.preventDefault();drawer='';}}><span class="brandmark">≋</span>date<span class="brand-light">loom</span><span class="brand-dot">®</span></a>
  <div class="workspace"><span class="avatar">K</span><div>Kennedy's workspace<small>Personal workspace</small></div><ChevronRight size={14}/></div>
  <button class="create" onclick={()=>openEditor()}><Plus size={17}/> Create event <kbd>C</kbd></button>
  <div class="nav-label">YOUR WORKSPACE</div>
  <nav>
   <button class:active={!drawer} onclick={()=>drawer=''}><CalendarDays size={18}/> Calendar <span class="nav-badge">{today.getDate()}</span></button>
   <button class:active={drawer==='Booking pages'} onclick={()=>drawer='Booking pages'}><Link size={18}/> Booking pages</button>
   <button class:active={drawer==='Loom Find'} onclick={()=>drawer='Loom Find'}><Sparkles size={18}/> Loom Find <span class="new-tag">NEW</span></button>
   <button class:active={drawer==='Focus & energy'} onclick={()=>drawer='Focus & energy'}><Shield size={18}/> Focus & energy</button>
   <button class:active={drawer==='Sync & share'} onclick={()=>drawer='Sync & share'}><Cloud size={18}/> Sync & share</button>
  </nav>
  <div class="nav-label calendar-label">MY CALENDARS <button title="Add calendar" onclick={()=>{const name=prompt('Calendar name');if(name)notify('Custom calendars are coming in a later build.');}}><Plus size={14}/></button></div>
  <div class="calendar-list">{#each calendars as c}<button onclick={()=>hidden=hidden.includes(c.id)?hidden.filter(x=>x!==c.id):[...hidden,c.id]}><span class="checkbox" style="--cal:{c.color};opacity:{hidden.includes(c.id)?'.25':'1'}"><Check size={11}/></span>{c.name}<span class="calendar-menu">···</span></button>{/each}</div>
  <div class="mini-calendar"><div class="mini-header">{monthLabel}<div><button onclick={()=>navigate(-1)} aria-label="Previous week"><ChevronLeft size={13}/></button><button onclick={()=>navigate(1)} aria-label="Next week"><ChevronRight size={13}/></button></div></div><div class="mini-grid">{#each ['M','T','W','T','F','S','S'] as d}<span class="mini-day">{d}</span>{/each}{#each monthDays as d}<button class:muted={d.getMonth()!==anchor.getMonth()} class:mini-today={sameDay(d,today)} class:in-week={d>=monday&&d<new Date(+monday+7*86400000)} onclick={()=>anchor=d}>{d.getDate()}</button>{/each}</div></div>
  <div class="sidebar-bottom"><div class="focus-card"><span class="tiny-spark"><Leaf size={16}/></span><p>A little space to focus.<small>Your best work needs room.</small></p><button onclick={()=>drawer='Focus & energy'}>Protect your time <ArrowUpRight size={13}/></button></div><button class="settings-link" onclick={()=>drawer='Settings'}><Settings size={17}/> Settings & preferences</button><div class="profile"><span class="avatar profile-avatar">KM</span><div>Kennedy M.<small>Personal account</small></div><button onclick={()=>tier=tier==='Pro'?'Admin':tier==='Admin'?'Standard':'Pro'} class="tier">{tier}<span>⌄</span></button></div></div>
 </aside>
 <main class:depth={drawer||editing}>
  <header><div class="breadcrumb">Workspace <ChevronRight size={12}/> <span>Calendar</span></div><div class="header-right"><span class="saved"><span></span> {storageState}</span><span class="divider"></span><button title="Mobile frame preview" class:chosen={phone} onclick={()=>phone=!phone}>{#if phone}<Monitor size={17}/>{:else}<Smartphone size={17}/>{/if}</button><button title="Download & exports" onclick={()=>drawer='Download hub'}><Download size={17}/></button><span class="avatar header-avatar">K</span></div></header>
  <section class="calendar-heading"><div><div class="eyebrow">YOUR TIME, THOUGHTFULLY WOVEN</div><h1>A little more in rhythm<span>.</span></h1><p>Make room for what matters. We'll handle the moving pieces.</p></div><div class="date-stamp"><span class="sun-icon"><Sun size={18}/></span><div>{today.toLocaleDateString('en-US',{weekday:'long'})}<strong>{today.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</strong></div></div></section>
  <section class="loom-entry"><div class="loom-icon"><Sparkles size={19}/></div><input aria-label="Loom Line natural-language event" bind:value={query} onkeydown={(e)=>{if(e.key==='Enter')addQuick();}} placeholder="A thought, a plan, a little time for something…"/><span class="entry-example">Try “Lunch with Sara tomorrow at 1pm”</span><button title="Create from natural language" onclick={addQuick}><span class="enter-key">↵</span></button></section>
  {#if ghost}<div class="ghost-preview"><Sparkles size={13}/> {ghost.title} · {new Date(ghost.start).toLocaleDateString()} · {fmt(ghost.start)}–{fmt(ghost.end)} {ghost.rrule?'· Repeats':''} <span>↵ to create</span></div>{/if}
  {#if parsedQuick.error}<div class="quick-error" role="status">{parsedQuick.error}</div>{/if}
  <div class="calendar-toolbar"><div class="period"><h2>{monthLabel}</h2><span class="week-number">W{Math.ceil(((monday-new Date(monday.getFullYear(),0,1))/86400000+1)/7)}</span><div class="arrows"><button onclick={()=>navigate(-1)} aria-label="Previous"><ChevronLeft size={16}/></button><button onclick={()=>navigate(1)} aria-label="Next"><ChevronRight size={16}/></button></div><button class="today-button" onclick={()=>anchor=new Date()}>Today</button></div><div class="toolbar-right"><div class="view-switch">{#each ['Day','Week','Month','Agenda'] as v}<button class:chosen={view===v} onclick={()=>view=v}>{v}</button>{/each}</div><button class="toolbar-icon" title="Search events" onclick={()=>drawer='Search'}><Search size={17}/></button><button class="toolbar-icon" title="Calendar preferences" onclick={()=>drawer='Settings'}><SlidersHorizontal size={17}/></button></div></div>
  <section class="calendar-surface">
  {#if view==='Week'||view==='Day'}
   <div class="week-head" style="--days:{days.length}"><div class="timezone-label">GMT{(-today.getTimezoneOffset()/60)>=0?'+':''}{-today.getTimezoneOffset()/60}<small>LOCAL</small></div>{#each days as d}<div class="day-heading" class:weekend={d.getDay()===0||d.getDay()===6} class:current={sameDay(d,today)}><span>{d.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase()}</span><strong>{d.getDate()}</strong>{#if sameDay(d,today)}<i></i>{/if}</div>{/each}</div>
   <div class="all-day" style="--days:{days.length}"><span>all-day</span>{#each days as d,i}<div>{#if i===0}<button onclick={()=>notify('A fresh start. Plan your week, your way.')}><span>✧</span> A fresh start</button>{/if}{#if i===4}<button class="all-day-personal" onclick={()=>notify('Sample reminder — take a moment for yourself.')}>Payday, treat yourself ✦</button>{/if}</div>{/each}</div>
   <div class="time-scroll"><div class="time-grid" style="--days:{days.length}"><div class="time-labels">{#each Array.from({length:12},(_,i)=>i+7) as h}<div>{h===12?'12 PM':h>12?`${h-12} PM`:`${h} AM`}</div>{/each}</div>{#each days as d}<div class="day-column" class:weekend={d.getDay()===0||d.getDay()===6}>{#each Array.from({length:12},(_,i)=>i+7) as h}<button class="hour-cell" aria-label="Create event {d.toDateString()} at {h}" ondblclick={()=>openEditor(null,d,h)} onpointerdown={e=>startCreate(e,d)} ondragover={e=>e.preventDefault()} ondrop={e=>drop(e,d,h)}></button>{/each}{#each visible.filter(e=>sameDay(e.start,d)) as e}<button class="event {e.calendar}" class:focus-event={e.calendar==='focus'} style="--event-color:{color(e.calendar)};top:{((new Date(e.start).getHours()-7)*60+new Date(e.start).getMinutes())*1.12}px;height:{Math.max(40,(new Date(e.end)-new Date(e.start))/60000*1.12-4)}px" draggable="true" ondragstart={ev=>ev.dataTransfer.setData('text/plain',e.id)} onclick={()=>openEditor(e)}><div class="event-top">{#if e.calendar==='focus'}<Shield size={12}/>{/if}<strong>{e.title}</strong>{#if e.video}<Video size={12}/>{/if}</div><span class="event-time">{shortTime(e.start)} – {shortTime(e.end)}</span>{#if (new Date(e.end)-new Date(e.start))>=3600000}<span class="event-detail">{#if e.calendar==='focus'}Time for the important things{:else if e.attendee}<span class="attendee-dot">{e.attendee[0]}</span>{e.attendee}{:else if e.flexible}<span>✧</span> Flexible{:else}Just for you{/if}</span>{/if}<span class="event-bottom event-resize" role="slider" tabindex="0" aria-label="Resize {e.title}" aria-valuemin="15" aria-valuemax="720" aria-valuenow={(new Date(e.end)-new Date(e.start))/60000} onpointerdown={ev=>startResize(ev,e)} onclick={ev=>ev.stopPropagation()} onkeydown={ev=>{if(['ArrowDown','ArrowUp'].includes(ev.key)){ev.preventDefault();ev.stopPropagation();resizeEvent(e,(new Date(e.end)-new Date(e.start))/60000+(ev.key==='ArrowDown'?15:-15));}}}></span></button>{/each}{#if draftRange?.day===d.toDateString()}<div class="draft-event" style="top:{(draftRange.from-7*60)*1.12}px;height:{(draftRange.to-draftRange.from)*1.12}px">{Math.floor(draftRange.from/60)}:{String(draftRange.from%60).padStart(2,'0')} · {draftRange.to-draftRange.from} min</div>{/if}{#if sameDay(d,today)&&today.getHours()>=7&&today.getHours()<19}<div class="now-line" style="top:{((today.getHours()-7)*60+today.getMinutes())*1.12}px"><i></i><span>{fmt(today)}</span></div>{/if}</div>{/each}</div></div>
  {:else if view==='Month'}<div class="month-weekdays">{#each weekdays as d}<span>{d}</span>{/each}</div><div class="month-grid">{#each monthDays as d}<div class:muted={d.getMonth()!==anchor.getMonth()} ondblclick={()=>openEditor(null,d)} role="presentation"><button class:date-today={sameDay(d,today)} onclick={()=>{anchor=d;view='Day';}}>{d.getDate()}</button>{#each visible.filter(e=>sameDay(e.start,d)) as e}<button class="month-event" style="--event-color:{color(e.calendar)}" onclick={()=>openEditor(e)}>{shortTime(e.start)} {e.title}</button>{/each}</div>{/each}</div>
  {:else}<div class="agenda-list"><p class="agenda-note">Recurring events are shown for the selected month and its surrounding week.</p>{#each [...visible].sort((a,b)=>a.start.localeCompare(b.start)) as e}<button onclick={()=>openEditor(e)}><div class="agenda-date">{new Date(e.start).toLocaleDateString('en-US',{month:'short'})}<strong>{new Date(e.start).getDate()}</strong></div><span class="agenda-dot" style="background:{color(e.calendar)}"></span><div><strong>{e.title}</strong><small>{fmt(e.start)} – {fmt(e.end)} · {calendars.find(c=>c.id===e.calendar)?.name}</small></div><ArrowUpRight size={16}/></button>{/each}{#if !visible.length}<p>No plans yet. A little room for possibility.</p>{/if}</div>{/if}
  </section>
  <footer><span><span class="live-dot"></span> Your time is in a good place.</span><span><span class="sample-dot"></span> Sample — delete anytime <span class="footer-divider">|</span> {Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_',' ')} <Globe size={12}/></span></footer>
 </main>
 <button class="help-button" onclick={()=>drawer='A little help'}>?</button>
 {#if drawer}<div class="drawer-backdrop" onclick={()=>drawer=''} role="presentation"></div>{/if}<aside class="drawer" style:display={drawer?undefined:'none'}><div class="drawer-heading"><span class="eyebrow">A LITTLE MORE POSSIBILITY</span><button onclick={()=>{drawer='';search='';}} aria-label="Close drawer"><X size={21}/></button></div><h2>{drawer}</h2>
 {#if drawer==='Booking pages'}<BookingDrawer {events} onReconcile={async next=>{events=next;return await persist();}}/>
 {:else if drawer==='Loom Find'}<FindDrawer {events} {anchor} {tier} onChoose={slot=>{openEditor(null,new Date(slot.start));const local=instantToWall(slot.start,eventZone);date=local.slice(0,10);time=local.slice(11,16);duration=slot.duration;eventAttendees=slot.attendees.slice(1);title=slot.attendees.length>1?`Meeting with ${slot.attendees.slice(1).map(a=>a.name).join(', ')}`:'Time to connect';drawer='';}}/>
 {:else if drawer==='Focus & energy'}<EnergyPanel {events} {anchor} {tier} onApply={next=>{events=next;persist();notify('Accepted energy-friendly moves applied');}} onFocus={()=>{openEditor();title='Deep work';calendar='focus';pinned=true;drawer='';}}/>
 {:else if drawer==='Sync & share'}<SyncDrawer {events} {anchor} {notify} onImportEvents={async imported=>{events=[...events,...imported.filter(e=>!events.some(x=>x.id===e.id))];if(!await persist())throw new Error('Import is not saved. Export a backup before closing.');}} onMerge={async payload=>{const result=await mergeReplica(payload);events=result.events;reminderEvents=structuredClone(events);storageState='Saved on this device';return result;}}/>
 {:else if drawer==='Settings'}<p>Make this little corner of time your own.</p><h3>Appearance</h3><div class="theme-options">{#each [['obsidian','Dark Obsidian'],['frost','Daylight Frost'],['night','Night Owl'],['eco','Eco Glass']] as t}<button class:chosen={theme===t[0]} onclick={()=>{theme=t[0];try{localStorage.setItem('loom-theme',theme);}catch{notify('Theme changed, but settings storage is unavailable');}}}><span class="theme-dot {t[0]}"></span>{t[1]}{#if theme===t[0]}<Check size={15}/>{/if}</button>{/each}</div><label>Workspace role<select bind:value={tier}><option>Standard</option><option>Pro</option><option>Admin</option></select></label>{#if tier==='Admin'}<button class="secondary" onclick={()=>drawer='Admin Inspector'}>Open Admin Inspector <ArrowRight size={15}/></button>{/if}<h3>Permissions</h3><div class="permission"><span>Glass lighting</span><small>SIMULATOR ACTIVE · cursor</small></div><div class="permission"><span>Persistent storage</span><button onclick={async()=>notify(await navigator.storage?.persist?.()?'Durable storage enabled':'Durable storage not granted')}>Enable</button></div><div class="permission"><span>Gamepad</span><small>UNUSED</small></div>
 {:else if drawer==='Search'}<p>Find a little piece of your week.</p><div class="search-field"><Search size={18}/><input bind:value={search} placeholder="Search all events…"/></div>{#each visible as e}<button class="suggestion" onclick={()=>{openEditor(e);drawer='';}}><span><strong>{e.title}</strong><small>{new Date(e.start).toLocaleDateString()} · {fmt(e.start)}</small></span><ArrowUpRight size={15}/></button>{/each}
 {:else if drawer==='Download hub'}<p>Your calendar, wherever the day takes you.</p><div class="panel-card"><Smartphone size={32}/><h3>A little closer to native.</h3><p>Version 1.0.0-build.57 · Web preview</p><p>Android preview target: v1.0.0-build.57. Check the GitHub release for a CI-built, debug-signed APK and checksums. Native device acceptance is not yet verified.</p><a class="secondary" href="https://github.com/kennedy-blip/date-loom/releases/tag/v1.0.0-build.57" target="_blank" rel="noreferrer">Check APK release · v1.0.0-build.57</a><button class="secondary" onclick={()=>{phone=!phone;drawer='';}}>Try the interactive phone frame <ArrowRight size={15}/></button></div><button class="primary" onclick={()=>download(exportICS(events),'date-loom.ics','text/calendar')}><Download size={16}/> Download your calendar</button>
 {:else if drawer==='Admin Inspector'&&tier==='Admin'}<p>Honest signals. No simulated passing checks.</p><RuntimeChecks/><SyncDiagnostics/><div class="permission"><span>JavaScript date parser</span><small>IMPLEMENTED · anchored grammar</small></div><div class="permission"><span>IndexedDB vault</span><small>5 STORES</small></div><div class="permission"><span>Python engine parity</span><small>OPTIONAL SERVICE · VERIFY ABOVE</small></div><div class="permission"><span>Native plugins</span><small>EXPORT BRIDGE · DEVICE UNVERIFIED</small></div><div class="permission"><span>TypeScript source</span><small>0.0% · BUILD GUARD</small></div>
 {:else}<p>A calendar with a little breathing room.</p><div class="panel-card"><h3>Start with a thought.</h3><p>Type “Lunch with Sara tomorrow at 1pm for 45m” into the Loom Line and press Enter.</p><h3>Make it yours.</h3><p>Double-click an empty hour to create an event. Drag events to a new hour. Click any event to edit or delete it.</p><h3>Your plans stay here.</h3><p>Events save on this device, even offline. Export an ICS backup from Sync & share.</p></div>{/if}
 <NativeReminders events={reminderEvents} {ready} visible={drawer==='Settings'}/>
 </aside>
 {#if editing}<div class="modal-backdrop" onclick={()=>editing=false} role="presentation"></div><section class="event-modal"><div class="drawer-heading"><span class="eyebrow">MAKE A LITTLE TIME</span><button onclick={()=>editing=false} aria-label="Close editor"><X size={20}/></button></div><h2>{selected?'Your plans, refined.':'Something to look forward to.'}</h2><form onsubmit={e=>{e.preventDefault();saveEvent();}}><label>Event name<input required bind:value={title} placeholder="What are you making time for?"/></label><div class="form-row"><label>Date<input required type="date" bind:value={date}/></label><label>Time<input required type="time" bind:value={time}/></label></div><div class="form-row"><label>Duration<select bind:value={duration}>{#if ![15,30,45,60,90,120,180].includes(duration)}<option value={duration}>{duration} minutes</option>{/if}{#each [15,30,45,60,90,120,180] as n}<option value={n}>{n} minutes</option>{/each}</select></label><label>Calendar<select bind:value={calendar}>{#each calendars as c}<option value={c.id}>{c.name}</option>{/each}</select></label></div><label>Repeats<select bind:value={recurrence}><option value="">Does not repeat</option><option value="FREQ=DAILY">Every day</option><option value="FREQ=WEEKLY">Every week</option><option value="FREQ=MONTHLY">Every month</option><option value="FREQ=YEARLY">Every year</option>{#if recurrence&&!['FREQ=DAILY','FREQ=WEEKLY','FREQ=MONTHLY','FREQ=YEARLY'].includes(recurrence)}<option value={recurrence}>Custom: {recurrence}</option>{/if}</select></label><label>Reminder<select bind:value={reminderMinutes}><option value={-1}>None</option>{#each [0,5,10,15,30,60,1440] as m}<option value={m}>{m===0?"At event time":`${m} minutes before`}</option>{/each}{#if reminderMinutes>=0&&![0,5,10,15,30,60,1440].includes(reminderMinutes)}<option value={reminderMinutes}>{reminderMinutes} minutes before</option>{/if}</select></label><label>Event timezone<input required bind:value={eventZone} placeholder="Africa/Nairobi"/></label>{#if selected?.seriesId}<label>Apply changes to<select bind:value={editScope}><option value="this">Only this event</option><option value="following">This and following events</option><option value="all">All events in this series</option></select></label>{/if}{#if formError}<p class="form-error" role="alert">{formError}</p>{/if}<label class="check-label"><input type="checkbox" bind:checked={video}/> Include a Jitsi Meet video link</label><label>Cognitive load<select bind:value={cognitiveLoad}><option value="low">Low · light tasks and recharge</option><option value="medium">Medium · everyday work</option><option value="high">High · deep thinking and creation</option></select></label><label class="check-label"><input type="checkbox" bind:checked={flexible}/> Flexible time · open to a better rhythm</label><label class="check-label"><input type="checkbox" bind:checked={pinned}/> Pin this event · optimizer must not move it</label>{#if video}<a class="video-link" href={meetingUrl} target="_blank" rel="noreferrer">Open Jitsi meeting · free, no account <ExternalLink size={13}/></a>{/if}{#if eventAttendees.length}<div class="event-attendees">{#each eventAttendees as attendee}<span><Globe size={11}/>{attendee.name}</span>{/each}<small>Invitation details only. No messages are sent.</small></div>{/if}{#if selected}<button class="secondary event-invite-download" type="button" onclick={()=>{const invite={...selected,rrule:selected.seriesId?'':selected.rrule,...(video?{meetingUrl}:{} )};download(exportICS([invite]),'date-loom-invitation.ics','text/calendar');notify('Invitation downloaded — share it with your guests');}}><Download size={13}/> Download saved event invitation (.ics)</button>{/if}<div class="modal-actions">{#if selected}<button class="delete-button" type="button" onclick={removeEvent}><Trash2 size={17}/></button>{/if}<button class="secondary" type="button" onclick={()=>editing=false}>Cancel</button><button class="primary" type="submit">{selected?'Save changes':'Create event'}<ArrowRight size={15}/></button></div></form></section>{/if}
 {#if toast}<div class="toast"><CheckCheck size={17}/>{toast}</div>{/if}
</div>
{#snippet CornerEnter()}<span class="enter-key">↵</span>{/snippet}
