<script>
 import {onMount} from 'svelte';
 import {syncStore,subscribeVault} from '../db/vault.js';
 import {RotateCw} from 'lucide-svelte';
 let data=null,error='';
 async function refresh(){try{data=await syncStore.diagnostics();}catch(e){error=e.message;}}
 onMount(()=>{refresh();return subscribeVault(refresh);});
</script>
<section class="sync-diagnostics"><div class="checks-title"><h3>Local vault & sync internals</h3><button title="Refresh sync diagnostics" onclick={refresh}><RotateCw size={14}/></button></div>{#if data}<div class="permission"><span>IndexedDB stores</span><small>{data.stores.length} · {data.stores.join(', ')}</small></div><div class="permission"><span>CRDT records / tombstones</span><small>{data.recordCount} / {data.tombstones}</small></div><div class="permission"><span>Durable queue depth</span><small>{data.queueDepth}</small></div><div class="permission"><span>Server transport</span><small>NOT CONNECTED</small></div><details><summary>Hybrid Logical Clock</summary><pre>{JSON.stringify({node:data.node,...data.clock},null,2)}</pre></details><details><summary>Pending operations (first 100)</summary><pre>{JSON.stringify(data.queue.map(({seq,opId,id,retryCount,nextAttemptAt,lastError,leaseOwner,leaseUntil})=>({seq,opId,id,retryCount,nextAttemptAt,lastError,leaseOwner,leaseUntil})),null,2)}</pre></details>{/if}{#if error}<p class="form-error">{error}</p>{/if}</section>
