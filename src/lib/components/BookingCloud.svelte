<script>
 import {onMount} from 'svelte';
 import {bookingClient} from '../booking/client.js';
 import {bookingBusySnapshot,reconcileBookings} from '../booking/reconcile.js';
 import {validatePage} from '../engines/bookingEngine.js';
 export let page;
 export let events=[];
 export let onLoad=()=>{};
 export let onReconcile=async()=>false;
 let session=bookingClient.currentSession(),email='',password='',snapshot={pages:[],bookings:[]},busy=false,error='',message='',consent=false;
 $: cloud=snapshot.pages.find(p=>p.slug===page.slug);
 $: signature=JSON.stringify({page,events});
 let acknowledged='';
 $: if(signature!==acknowledged)consent=false;
 function checkConsent(checked){acknowledged=signature;consent=checked;}
 async function run(work){if(busy)return;busy=true;error='';message='';try{await work();}catch(e){error=e.message;if(e.status===401){bookingClient.forgetSession();session=null;}}finally{busy=false;}}
 async function refresh(){snapshot=await bookingClient.call({action:'list'},{owner:true});if(!Array.isArray(snapshot.pages)||!Array.isArray(snapshot.bookings))throw new Error('Invalid owner response');}
 onMount(()=>{if(session)run(refresh);});
 function signIn(){run(async()=>{try{session=await bookingClient.signIn(email,password);await refresh();}finally{password='';}});}
 function publish(){run(async()=>{if(!consent||acknowledged!==signature)throw new Error('Review publication consent again after changing your calendar or page.');const valid=validatePage(page),intervals=bookingBusySnapshot(events,valid);await bookingClient.call({action:'save',page:valid,busy:intervals,published:true,revision:cloud?.revision??null},{owner:true});await refresh();consent=false;message='Published with a fresh busy snapshot. Refresh within 10 minutes to keep accepting requests.';});}
 function unpublish(slug){run(async()=>{await bookingClient.call({action:'unpublish',slug},{owner:true});await refresh();message='Page unpublished. Existing receipts remain accessible to their holders.';});}
 function update(id,status){run(async()=>{await bookingClient.call({action:'status',id,status},{owner:true});await refresh();message='Booking status updated. No email was sent. Import changes to update this device’s calendar.';});}
 function importBookings(){run(async()=>{await refresh();const next=reconcileBookings(events,snapshot);if(!await onReconcile(next.events))throw new Error('Calendar import could not be saved.');message=`${next.imported} booking records reconciled. ${next.skipped} locally edited records left unchanged.`;});}
 function link(slug){if(location.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname))return '';return `${location.origin}/?book=${encodeURIComponent(slug)}`;}
</script>
<section class="booking-cloud panel-card">
 <h3>Online booking</h3>
 <p>Separate from your device draft. Uses the shared Aura Tides account system; only your Date Loom pages are managed here.</p>
 {#if !session}
 <form onsubmit={e=>{e.preventDefault();signIn();}}>
 <label>Booking account email<input required type="email" autocomplete="username" bind:value={email}/></label>
 <label>Booking account password<input required type="password" autocomplete="current-password" bind:value={password}/></label>
 <button class="primary" disabled={busy} type="submit">Sign in to booking</button>
 </form><small>Use an existing shared-project account. Passwords are sent only to Supabase Auth and are not saved. New-account registration is not enabled here.</small>
 {:else}
 <p>Signed in as {session.email}. Session is kept in memory only; reload requires sign-in again.</p>
 <button class="secondary" disabled={busy} onclick={()=>run(refresh)}>Refresh cloud bookings</button>
 <button class="secondary" disabled={busy} onclick={()=>{bookingClient.forgetSession();session=null;snapshot={pages:[],bookings:[]};consent=false;}}>Forget booking session</button>
 <p>Publication shares the page title, host name, questions and available slots. Private event titles are not uploaded; only busy intervals are sent. Offline changes are not automatically synced. Snapshots expire after 10 minutes.</p>
 <label class="check-label"><input type="checkbox" checked={consent} disabled={busy} onchange={e=>checkConsent(e.currentTarget.checked)}/>I agree to publish this page and upload this calendar’s busy intervals.</label>
 <button class="primary" disabled={busy||!consent} onclick={publish}>{cloud?.published?'Republish / refresh availability':'Publish booking page'}</button>
 {#if cloud}<p>{cloud.published?'Published':'Unpublished'} · revision {cloud.revision} · snapshot {cloud.busy_updated_at?new Date(cloud.busy_updated_at).toLocaleString():'not uploaded'}</p>{/if}
 {#each snapshot.pages as remote (remote.id)}
 <div class="panel-card"><strong>{remote.config.title}</strong><p>{remote.slug} · {remote.published?'published':'private'}</p>
 <button class="secondary" disabled={busy} onclick={()=>onLoad(validatePage(remote.config))}>Load {remote.slug} into draft</button>
 {#if remote.published}<button class="secondary" disabled={busy} onclick={()=>unpublish(remote.slug)}>Unpublish {remote.slug}</button>
 {#if link(remote.slug)}<a href={link(remote.slug)} target="_blank" rel="noreferrer">Open guest page · {remote.slug}</a><small>This host supplies the link. Development-preview links are temporary; APK localhost links cannot be shared.</small>{:else}<small>Open Date Loom on a public HTTPS web host to obtain a shareable guest link.</small>{/if}{/if}</div>
 {/each}
 <h4>Guest requests</h4>
 <p>Pending requests block availability. Confirmation is manual; guests check their private receipt. No notification emails are sent.</p>
 {#each snapshot.bookings as row (row.id)}
 <div class="panel-card"><strong>{row.guest_name}</strong><p>{new Date(row.starts_at).toLocaleString()} · {row.status}</p><small>{row.guest_email}</small>
 {#each Object.entries(row.answers||{}) as [question,answer]}<p>{question}: {answer}</p>{/each}
 {#if row.status==='pending'}<button class="secondary" disabled={busy} onclick={()=>update(row.id,'confirmed')}>Confirm {row.guest_name}</button><button class="secondary" disabled={busy} onclick={()=>update(row.id,'declined')}>Decline {row.guest_name}</button>{/if}
 {#if row.status==='confirmed'}<button class="secondary" disabled={busy} onclick={()=>update(row.id,'cancelled')}>Cancel {row.guest_name}</button>{/if}</div>
 {/each}
 {#if !snapshot.bookings.length}<p>No requests in this account.</p>{/if}
 <button class="secondary" disabled={busy||!snapshot.bookings.length} onclick={importBookings}>Import booking changes to calendar</button>
 <small>Explicit import only. Confirmed bookings are added; updates to previously imported bookings are applied only if you have not edited them locally.</small>
 {/if}
 {#if busy}<p role="status">Contacting booking service…</p>{/if}
 {#if message}<p role="status">{message}</p>{/if}
 {#if error}<p class="form-error" role="alert">{error}</p>{/if}
</section>
