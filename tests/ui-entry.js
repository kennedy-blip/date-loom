import {mount,unmount,flushSync} from 'svelte';
import App from '../src/App.svelte';
export function start(){return mount(App,{target:document.getElementById('app')});}
export {unmount,flushSync};
export {exportReplica as readReplica,syncStore} from '../src/lib/db/vault.js';
import RuntimeChecks from '../src/lib/components/RuntimeChecks.svelte';
export function startInspector(){return mount(RuntimeChecks,{target:document.getElementById('app')});}
import BookingDrawer from '../src/lib/components/BookingDrawer.svelte';
export function startBooking(events=[]){return mount(BookingDrawer,{target:document.getElementById('app'),props:{events}});}
import BookingCloud from '../src/lib/components/BookingCloud.svelte';
import GuestBooking from '../src/lib/components/GuestBooking.svelte';
export function startCloud(props){return mount(BookingCloud,{target:document.getElementById('app'),props});}
export function startGuest(slug){return mount(GuestBooking,{target:document.getElementById('app'),props:{slug}});}
export {bookingClient} from '../src/lib/booking/client.js';
