export function encodeShareCode(payload){
 const bytes=new TextEncoder().encode(JSON.stringify(payload));let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 return 'LOOM-CAL://v1:'+btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function decodeShareCode(text){
 if(typeof text!=='string'||text.length>15_000_000)throw new Error('Share code is too large');
 try{const encoded=text.trim().replace(/^LOOM-CAL:\/\/v1:/,'').replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))));}
 catch{throw new Error('Invalid calendar share code');}
}
