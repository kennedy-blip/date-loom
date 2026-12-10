<script>
 import {onMount} from 'svelte';
 import {Capacitor} from '@capacitor/core';
 import {LocalNotifications} from '@capacitor/local-notifications';
 import {createReminderScheduler} from '../platform/reminders.js';
 import {loadSetting,saveSetting} from '../db/vault.js';
 export let events=[];
 export let ready=false;
 export let visible=false;
 const native=Capacitor.isNativePlatform(),sync=createReminderScheduler(LocalNotifications);
 let enabled=false,loaded=false,status='Not enabled',error='',busy=false,refresh=0;
 $: if(native&&loaded&&ready){events;enabled;refresh;reconcile(events,enabled);}
 async function reconcile(snapshot,active){try{const result=await sync(snapshot,active);status=result.state==='scheduled'?`${result.count} reminders scheduled on this device`:result.state;error='';}catch(e){error=`Reminders not synchronized: ${e.message}`;}}
 onMount(()=>{
  let disposed=false;
  if(native)loadSetting('native-reminders',false).then(value=>{if(!disposed){enabled=value===true;loaded=true;}}).catch(e=>{error=e.message;});
  const resume=()=>{refresh+=1;};document.addEventListener('visibilitychange',resume);
  const timer=setInterval(resume,3600000);
  return()=>{disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',resume);};
 });
 async function toggle(){busy=true;error='';try{
  const next=!enabled;
  if(next&&(await LocalNotifications.requestPermissions()).display!=='granted')throw new Error('Notification permission was not granted. Enable notifications in Android settings and try again.');
  await saveSetting('native-reminders',next);enabled=next;
 }catch(e){error=e.message;}finally{busy=false;}}
 async function test(){busy=true;try{
  if((await LocalNotifications.requestPermissions()).display!=='granted')throw new Error('Notification permission was not granted');
  await LocalNotifications.createChannel({id:'calendar-reminders',name:'Calendar reminders',importance:3,visibility:0});
  await LocalNotifications.schedule({notifications:[{id:2147483647,title:'Date Loom test',body:'Native notification delivery test',channelId:'calendar-reminders',schedule:{at:new Date(Date.now()+15000)},extra:{dateLoomTest:true}}]});status='Test requested for 15 seconds from now. Delivery is not yet verified.';
 }catch(e){error=e.message;}finally{busy=false;}}
</script>
{#if visible}
 <section class="panel-card"><h3>Native reminders</h3>
 {#if native}
 <p>{status}</p><button class="secondary" disabled={busy||!loaded} onclick={toggle}>{enabled?'Disable and cancel reminders':'Enable native reminders'}</button>
 <button class="secondary" disabled={busy||!enabled} onclick={test}>Test notification in 15 seconds</button>
 <p>Schedules up to 64 reminders in the next 30 days. Reopen the app at least every 30 days to refresh recurring events. Android battery saving, notification settings and Do Not Disturb may delay or suppress delivery. Force-stopping the app prevents delivery until reopened. No exact-alarm permission is requested.</p>
 <p>Use “remind me 10 minutes before” in Loom Line, or choose a reminder in the event editor. Sample events never notify. Notifications show event titles on your device according to your Android privacy settings.</p>
 {#if error}<p role="alert">{error}</p>{/if}
 {:else}<p>Available in the Android APK only. Browser notification permission alone does not schedule native reminders.</p>{/if}
 </section>
{/if}
