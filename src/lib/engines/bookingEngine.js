import {workingWindows,subtractIntervals,unionIntervals} from './slotFinder.js';
import {parseWall,wallToInstant} from './wallClock.js';
const DAY=86400000,MINUTE=60000;
const text=(value,name,max,required=true)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Error(`Invalid ${name}`);return value.trim();};
const integer=(value,name,min,max)=>{if(!Number.isInteger(value)||value<min||value>max)throw new Error(`Invalid ${name}`);return value;};
export function validatePage(input){
 if(!input||typeof input!=='object')throw new Error('Invalid booking page');
 const slug=text(input.slug,'page slug',48);if(!/^[a-z0-9][a-z0-9-]{2,47}$/.test(slug))throw new Error('Use a 3–48 character lowercase slug');
 const timeZone=text(input.timeZone,'timezone',80);new Intl.DateTimeFormat('en',{timeZone}).format(0);
 const dateStart=text(input.dateStart,'start date',10),dateEnd=text(input.dateEnd,'end date',10);parseWall(dateStart);parseWall(dateEnd);
 const span=Date.parse(dateEnd)-Date.parse(dateStart);if(span<0||span>60*DAY)throw new Error('Booking date limits must span at most 60 days');
 if(!Array.isArray(input.types)||input.types.length<1||input.types.length>20)throw new Error('Use 1–20 meeting types');
 const types=input.types.map(type=>{
  const id=text(type.id,'meeting type ID',32);if(!/^[a-z0-9-]+$/.test(id))throw new Error('Invalid meeting type ID');
  const duration=integer(type.duration,'duration',5,240);if(duration%5)throw new Error('Use a duration in 5-minute steps');
  if(!['jitsi','text'].includes(type.location))throw new Error('Invalid meeting location');
  const questions=type.questions??[];if(!Array.isArray(questions)||questions.length>5)throw new Error('Use at most five custom questions');
  const normalized=questions.map(q=>{const id=text(q.id,'question ID',32);if(!/^[a-z0-9-]+$/.test(id))throw new Error('Invalid question ID');if(typeof q.required!=='boolean')throw new Error('Invalid required flag');return {id,label:text(q.label,'question',240),required:q.required};});
  if(new Set(normalized.map(q=>q.id)).size!==normalized.length)throw new Error('Duplicate question IDs');
  return {id,name:text(type.name,'meeting name',100),duration,location:type.location,locationText:text(type.locationText??'','location',200,false),questions:normalized};
 });
 if(new Set(types.map(t=>t.id)).size!==types.length)throw new Error('Duplicate meeting type IDs');
 const weeklyHours={};
 for(let day=0;day<7;day++){
  const windows=input.weeklyHours?.[day]??[];if(!Array.isArray(windows)||windows.length>3)throw new Error('Use at most three working windows per day');
  weeklyHours[day]=windows.map(window=>{if(!Array.isArray(window)||window.length!==2)throw new Error('Invalid working window');const valid=(s,end)=>typeof s==='string'&&/^\d{2}:\d{2}$/.test(s)&&+s.slice(3)<60&&(+s.slice(0,2)<24||(end&&s==='24:00'));if(!valid(window[0],false)||!valid(window[1],true)||window[0]===window[1])throw new Error('Invalid working window');return [...window];});
 }
 return {slug,title:text(input.title,'page title',100),hostName:text(input.hostName,'host name',60),timeZone,dateStart,dateEnd,bufferBefore:integer(input.bufferBefore,'buffer before',0,120),bufferAfter:integer(input.bufferAfter,'buffer after',0,120),minNotice:integer(input.minNotice,'minimum notice',0,10080),weeklyHours,types};
}
export function bookingSlots({page:input,typeId,date,busy=[],reserved=[],now}){
 const page=validatePage(input),type=page.types.find(t=>t.id===typeId);if(!type)throw new Error('Unknown meeting type');
 parseWall(date);if(date.length!==10)throw new Error('Choose a calendar date');
 const reference=typeof now==='number'?now:Date.parse(now);if(!Number.isFinite(reference))throw new Error('A valid reference time is required');
 if(date<page.dateStart||date>page.dateEnd)return [];
 const next=new Date(Date.parse(date)+DAY).toISOString().slice(0,10),lower=+wallToInstant(`${date}T00:00:00`,page.timeZone),upper=+wallToInstant(`${next}T00:00:00`,page.timeZone);
 const before=page.bufferBefore*MINUTE,after=page.bufferAfter*MINUTE;
 const blocked=unionIntervals([...busy,...reserved]).map(([a,b])=>[a-after,b+before]);
 const windows=workingWindows({timeZone:page.timeZone,workingHours:page.weeklyHours},lower,upper).map(([a,b])=>[a+before,b-after]).filter(([a,b])=>b>a);
 const slots=[];
 for(const [from,to] of subtractIntervals(windows,blocked))for(let start=Math.ceil(Math.max(from,reference+page.minNotice*MINUTE)/(15*MINUTE))*15*MINUTE;start+type.duration*MINUTE<=to;start+=15*MINUTE){slots.push({start:new Date(start).toISOString(),end:new Date(start+type.duration*MINUTE).toISOString()});if(slots.length>=100)return slots;}
 return slots;
}
export function validateGuest(input,type){
 const name=text(input.name,'guest name',100),email=text(input.email,'email',254);if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw new Error('Enter a valid email address');
 const requestId=text(input.requestId,'request ID',80);if(!/^[a-zA-Z0-9_-]{16,80}$/.test(requestId))throw new Error('Invalid request ID');
 const start=text(input.start,'start time',30);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(start)||!Number.isFinite(Date.parse(start)))throw new Error('Choose a valid UTC slot');parseWall(start.slice(0,19));
 const answers={};for(const question of type.questions){const value=text(input.answers?.[question.id]??'','answer',2000,question.required);answers[question.id]=value;}
 return {name,email,requestId,start:new Date(start).toISOString(),answers};
}
export function bookingEvent(booking){
 return {id:`booking-${booking.id}`,bookingId:booking.id,title:`${booking.typeName} · ${booking.guestName||'Guest'}`,start:booking.start,end:booking.end,calendar:'bookings',timeZone:booking.timeZone,meetingUrl:booking.meetingUrl||'',location:booking.locationText||'',video:!!booking.meetingUrl,status:booking.status==='confirmed'?'CONFIRMED':['declined','cancelled'].includes(booking.status)?'CANCELLED':'TENTATIVE',pinned:true,flexible:false,load:'medium'};
}
