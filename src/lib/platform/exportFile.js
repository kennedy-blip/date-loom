import {Capacitor,registerPlugin} from '@capacitor/core';
const CalendarFiles=registerPlugin('CalendarFiles');
/** Native resolves when the chooser opens, not when a receiving app saves. */
export async function exportFile(content,name,type,{native=Capacitor.isNativePlatform(),share=options=>CalendarFiles.shareFile(options),documentRef=globalThis.document,urlAPI=globalThis.URL}={}){
 if(native){await share({content,name});return {chooserOpened:true};}
 const url=urlAPI.createObjectURL(new Blob([content],{type}));
 try{const a=documentRef.createElement('a');a.href=url;a.download=name;documentRef.body.appendChild(a);a.click();a.remove();}finally{setTimeout(()=>urlAPI.revokeObjectURL(url),1000);}
 return {downloadRequested:true};
}
