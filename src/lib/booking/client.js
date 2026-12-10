import {validatePage} from '../engines/bookingEngine.js';
export const projectURL='https://yvldkceoeenwzxmvakuq.supabase.co';
// Publishable key by design. This is NOT a service-role key or an owner credential.
const publicKey='sb_publishable_HamYzhDMYd7r87v3-on7HA_5SHEI1ub';
export const bookingEndpoint=`${projectURL}/functions/v1/dateloom-booking`;
export function createBookingClient({fetchFn=(...args)=>fetch(...args),online=()=>globalThis.navigator?.onLine!==false,now=Date.now}={}){
 let session=null;
 async function send(url,body,headers={}){
  if(!online())throw Object.assign(new Error('Connectivity is required. Nothing was submitted.'),{status:0,offline:true});
  let response;try{response=await fetchFn(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});}catch{throw Object.assign(new Error('Connection interrupted. For a booking request, retry without changing its details or check its receipt.'),{status:0});}
  let result;try{result=await response.json();}catch{throw Object.assign(new Error('The booking service returned an unreadable response. Check the receipt before retrying.'),{status:0});}
  if(!response.ok)throw Object.assign(new Error(result.error||'Booking request failed'),{status:response.status});
  return result;
 }
 function currentSession(){if(session&&session.expiresAt<=now())session=null;return session;}
 return {
  currentSession,
  async signIn(email,password){
   const result=await send(`${projectURL}/auth/v1/token?grant_type=password`,{email,password},{apikey:publicKey});
   if(typeof result.access_token!=='string'||!result.user?.id||(!Number.isFinite(result.expires_in)||result.expires_in<=0||result.expires_in>604800))throw new Error('Invalid authentication response');
   session={token:result.access_token,userId:result.user.id,email:result.user.email||email,expiresAt:now()+result.expires_in*1000};return currentSession();
  },
  forgetSession(){session=null;},
  async call(input,{owner=false}={}){
   const active=currentSession();if(owner&&!active)throw Object.assign(new Error('Sign in to your booking account first.'),{status:401});
   const result=await send(bookingEndpoint,input,owner?{authorization:`Bearer ${active.token}`}:{ });
   if(input.action==='availability'){
    result.page=validatePage(result.page);
    if(!Array.isArray(result.slots)||result.slots.length>100||result.slots.some(s=>!Number.isFinite(Date.parse(s.start))||!Number.isFinite(Date.parse(s.end))||Date.parse(s.end)<=Date.parse(s.start)))throw new Error('Invalid availability response');
   }
   return result;
  }
 };
}
export const bookingClient=createBookingClient();
