import {build} from 'vite';
await build({configFile:false,logLevel:'error',build:{outDir:'.cache/booking-api',emptyOutDir:true,minify:false,target:'es2022',lib:{entry:'supabase/functions/dateloom-booking/index.js',formats:['es'],fileName:()=> 'index.js'},rollupOptions:{output:{inlineDynamicImports:true}}}});
console.log('Built server-only Edge Function source in .cache/booking-api/index.js (not deployed)');
