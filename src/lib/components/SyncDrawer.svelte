<script>
 import {exportFile} from '../platform/exportFile.js';
 import {onMount} from 'svelte';
 import {Cloud,CloudOff,Download,Upload,Copy,Check,FileText,Shield,ArrowRight} from 'lucide-svelte';
 import {syncStore,exportReplica,subscribeVault} from '../db/vault.js';
 import {encodeShareCode,decodeShareCode} from '../engines/shareCode.js';
 import {exportICS,importICS,validateEvent} from '../engines/ics.js';
 import {printableMonth} from '../engines/printMonth.js';
 export let events=[];
 export let anchor=new Date();
 export let onImportEvents=()=>{};
 export let onMerge=()=>{};
 export let notify=()=>{};
 let depth=0,online=navigator.onLine!==false,fileInput,snapshotInput,paste='',error='',preview=null,consent=false,busy=false,filter='all';
 $: exported=filter==='all'?events:events.filter(e=>e.calendar===filter);
 async function refresh(){try{depth=await syncStore.queueDepth();}catch{error='Could not read the local vault';}}
 onMount(()=>{refresh();const unsubscribe=subscribeVault(refresh),update=()=>{online=navigator.onLine!==false;refresh();};window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{unsubscribe();window.removeEventListener('online',update);window.removeEventListener('offline',update);};});
 async function download(text,name,type){try{return await exportFile(text,name,type);}catch(e){error=`Export failed: ${e.message}`;}}
 async function copy(privateReplica=false){try{const value=privateReplica?await exportReplica():{version:1,calendar:{name:filter==='all'?'Date Loom':filter},events:exported};await navigator.clipboard.writeText(encodeShareCode(value));notify(privateReplica?'Private stamped replica copied':'Calendar share code copied');}catch(e){error=e.message||'Clipboard is unavailable. Download a backup instead.';}}
 async function importICSFile(file){if(!file)return;error='';try{const imported=importICS(await file.text());await onImportEvents(imported);notify(`${imported.length} events read from calendar`);}catch(e){error=e.message;}}
 function inspect(payload){
  error='';preview=null;consent=false;
  try{
   if(payload?.format==='date-loom-crdt'){
    if(payload.version!==1||!Array.isArray(payload.records)||payload.records.length>10000)throw new Error('Unsupported replica snapshot');
    preview={payload,kind:'replica',count:payload.records.length,deletions:payload.records.filter(r=>r?.registers?.$alive?.value===false).length};
   }else{const imported=Array.isArray(payload)?payload:payload.events;if(!Array.isArray(imported)||imported.length>10000)throw new Error('Invalid calendar events');imported.forEach(validateEvent);preview={payload:imported,kind:'events',count:imported.length,deletions:0};}
  }catch(e){error=e.message;}
 }
 async function readSnapshot(file){if(!file)return;try{if(file.size>15_000_000)throw new Error('Snapshot is too large');inspect(JSON.parse(await file.text()));}catch(e){error=e.message;}}
 async function apply(){if(!preview||!consent||busy)return;busy=true;error='';try{if(preview.kind==='replica'){const result=await onMerge(preview.payload);notify(`${result.changed} stamped records merged locally`);}else{await onImportEvents(preview.payload);notify('Calendar events imported locally');}preview=null;paste='';consent=false;await refresh();}catch(e){error=e.message;}finally{busy=false;}}
</script>
<p class="find-intro">Your plans belong to you. Take them anywhere.</p>
<div class="sync-state-card"><span class="sync-state-icon">{#if online}<Cloud size={23}/>{:else}<CloudOff size={23}/>{/if}</span><div><strong>{online?'Saved locally. Cloud not connected.':'Offline. Your vault is still here.'}</strong><small>{depth} local change{depth===1?'':'s'} waiting for a server connection</small></div></div>
<p class="sync-explanation">No server acknowledges changes in this build. The durable queue stays on this device; going online alone does not clear it. You can exchange stamped snapshots manually.</p>
<label>Export calendar<select bind:value={filter}><option value="all">All calendars</option>{#each [...new Set(events.map(e=>e.calendar||'personal'))] as calendar}<option value={calendar}>{calendar}</option>{/each}</select></label>
<h3>Take your plans with you</h3>
<div class="sync-actions"><button class="secondary" onclick={()=>download(exportICS(exported),'date-loom.ics','text/calendar')}><Download size={15}/> Export calendar (.ics)</button><input type="file" accept=".ics,text/calendar" hidden bind:this={fileInput} onchange={e=>importICSFile(e.target.files[0])}/><button class="secondary" onclick={()=>fileInput.click()}><Upload size={15}/> Import calendar (.ics)</button><button class="secondary" onclick={()=>copy()}><Copy size={15}/> Copy event-only share code</button><button class="secondary" onclick={()=>download(JSON.stringify(exported,null,2),'date-loom-events.json','application/json')}><FileText size={15}/> Export events (.json)</button><button class="secondary" onclick={()=>download(printableMonth(exported,anchor),'date-loom-month.html','text/html')}><Download size={15}/> Download printable month</button></div>
<section class="replica-backup"><div class="replica-label"><Shield size={15}/><span>PRIVATE OFFLINE REPLICA</span></div><h3>Keep the history that keeps you in sync.</h3><p>Stamped backups include event fields and deletion tombstones. Only share them with your own devices or trusted collaborators. They can update or delete matching events when merged.</p><button class="secondary" onclick={async()=>{try{download(JSON.stringify(await exportReplica(),null,2),'date-loom-replica.json','application/json');}catch(e){error=e.message;}}}><Download size={15}/> Download stamped replica</button><button class="secondary" onclick={()=>copy(true)}><Copy size={15}/> Copy private replica code</button><input type="file" accept=".json,application/json" hidden bind:this={snapshotInput} onchange={e=>readSnapshot(e.target.files[0])}/><button class="secondary" onclick={()=>snapshotInput.click()}><Upload size={15}/> Review snapshot file</button></section>
<h3>Bring a calendar back in</h3><label class="share-paste-label">Calendar or private replica code<textarea aria-label="Calendar share code" bind:value={paste} placeholder="Paste LOOM-CAL://v1:…"></textarea></label><button class="secondary review-code" disabled={!paste.trim()} onclick={()=>{try{inspect(decodeShareCode(paste));}catch(e){error=e.message;}}}>Review share code <ArrowRight size={14}/></button>
{#if preview}<section class="merge-preview"><h3>{preview.kind==='replica'?'Review a stamped merge':'Review event import'}</h3><p>{preview.count} record{preview.count===1?'':'s'} · {preview.deletions} deletion tombstone{preview.deletions===1?'':'s'}</p><p>{preview.kind==='replica'?'Newer field stamps win. Deletions can hide matching events. Missing records never delete unrelated local events.':'Only new event IDs will be added. Existing events are not overwritten by unstamped imports.'}</p><label class="check-label"><input type="checkbox" bind:checked={consent}/>{preview.kind==='replica'?'Merge fields and honor stamped deletions':'Import these new events locally'}</label><button class="primary" disabled={!consent||busy} onclick={apply}><Check size={15}/>{busy?'Applying…':'Apply locally'}</button><button class="secondary" disabled={busy} onclick={()=>preview=null}>Cancel</button></section>{/if}
{#if error}<p class="form-error" role="alert">{error}</p>{/if}
