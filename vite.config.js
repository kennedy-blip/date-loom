import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
export default defineConfig({plugins:[svelte()],server:{host:'0.0.0.0',allowedHosts:true,proxy:{'/api/dateloom':{target:'http://127.0.0.1:8000',changeOrigin:true}}}});
