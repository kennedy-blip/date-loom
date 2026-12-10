import {Capacitor} from '@capacitor/core';
import App from './App.svelte';
import {mount} from 'svelte';
import './app.css';
mount(App,{target:document.getElementById('app')});
if(!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(console.warn);
