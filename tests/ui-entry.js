import {mount,unmount,flushSync} from 'svelte';
import App from '../src/App.svelte';
export function start(){return mount(App,{target:document.getElementById('app')});}
export {unmount,flushSync};
export {exportReplica as readReplica,syncStore} from '../src/lib/db/vault.js';
import RuntimeChecks from '../src/lib/components/RuntimeChecks.svelte';
export function startInspector(){return mount(RuntimeChecks,{target:document.getElementById('app')});}
import BookingDrawer from '../src/lib/components/BookingDrawer.svelte';
export function startBooking(events=[]){return mount(BookingDrawer,{target:document.getElementById('app'),props:{events}});}
