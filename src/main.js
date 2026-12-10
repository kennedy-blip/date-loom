import {Capacitor} from '@capacitor/core';
import App from './App.svelte';
import GuestBooking from './lib/components/GuestBooking.svelte';
import {mount} from 'svelte';
import './app.css';
const guestSlug=new URLSearchParams(location.search).get('book');
mount(guestSlug?GuestBooking:App,{target:document.getElementById('app'),...(guestSlug?{props:{slug:guestSlug}}:{})});
if(!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(console.warn);
