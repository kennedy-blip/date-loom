import {compareText} from './deterministic.js';
import {wallFields,wallToInstant} from './wallClock.js';
const MINUTE=60000,DAY=86400000;
const clamp=x=>Math.min(1,Math.max(0,x));
const gaussian=(x,mean,sigma)=>Math.exp(-.5*((x-mean)/sigma)**2);
export function guessLoad(title=''){
 if(/deep|report|writ|research|code|design|strategy|analysis|explor/i.test(title))return 'high';
 if(/lunch|coffee|break|walk|admin|email|wrap|reflect/i.test(title))return 'low';return 'medium';
}
/** Default weights: morning 1.0, evening .7, afternoon dip -.55. */
export function energyAt(hour,{chronotype=0,controlPoints=null}={}){
 if(!Number.isFinite(hour)||!Number.isFinite(chronotype)||Math.abs(chronotype)>2)throw new Error('Invalid energy curve');
 if(controlPoints){
  if(!Array.isArray(controlPoints)||controlPoints.length!==4||controlPoints.some(p=>!Number.isFinite(p.hour)||!Number.isFinite(p.value)||p.value<0||p.value>1||p.hour<0||p.hour>24))throw new Error('Use four valid energy control points');
  const points=[...controlPoints].sort((a,b)=>a.hour-b.hour);if(new Set(points.map(p=>p.hour)).size!==4)throw new Error('Control-point hours must be distinct');
  const shifted=hour-chronotype;
  if(shifted<=points[0].hour)return points[0].value;if(shifted>=points[3].hour)return points[3].value;
  for(let i=1;i<points.length;i++)if(shifted<=points[i].hour){const a=points[i-1],b=points[i];return a.value+(b.value-a.value)*(shifted-a.hour)/(b.hour-a.hour);}
 }
 return clamp(gaussian(hour,10+chronotype,2)+.7*gaussian(hour,18+chronotype,2.5)-.55*gaussian(hour,14,1.2));
}
export function matchEnergy(energy,load){return load==='high'?energy+(energy>=.7?.5:0):load==='low'?1-.5*energy:1-Math.abs(energy-.55);}
const parse=value=>{const n=Date.parse(value);if(!Number.isFinite(n))throw new Error('Invalid event timestamp');return n;};
function numeric(events){return events.map(e=>{const start=parse(e.start),end=parse(e.end);if(end<=start)throw new Error('Event end must follow its start');return {...e,start,end,load:e.load||guessLoad(e.title)};});}
function scorer(timeZone,curve){
 const cache=new Map();
 const meta=start=>{if(!cache.has(start)){const f=wallFields(start,timeZone);cache.set(start,{energy:energyAt(f[3]+f[4]/60,curve),day:`${f[0]}-${f[1]}-${f[2]}`});}return cache.get(start);};
 const energy=start=>meta(start).energy;
 return schedule=>{
  const ordered=[...schedule].sort((a,b)=>a.start-b.start||compareText(a.id,b.id));let score=0;
  for(let i=0;i<ordered.length;i++){
   const event=ordered[i];if(event.calendar!=='focus')score+=matchEnergy(energy(event.start),event.load);
   if(i){const prev=ordered[i-1],gap=(event.start-prev.end)/MINUTE;
    // Per-day adjacency and fragmentation only (night gaps don't count).
    if(meta(prev.end-1).day===meta(event.start).day){
     if(gap>=0&&gap<15)score-=.5;
     if(gap>=15&&gap<60)score-=.75;
    }
   }
   for(let j=0;j<i;j++){const other=ordered[j];if((event.calendar==='focus'||other.calendar==='focus')&&event.start<other.end&&event.end>other.start)score-=3;}
  }return score;
 };
}
export function scoreSchedule(events,{timeZone='UTC',chronotype=0,controlPoints=null}={}){
 energyAt(10,{chronotype,controlPoints});return scorer(timeZone,{chronotype,controlPoints})(numeric(events));
}
function randomGenerator(seed){let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
const round=n=>Math.round(n*1e6)/1e6;
/** Deterministic bounded annealing: pinned, focus, recurring and non-flexible events never move. */
export function optimizeSchedule({events,timeZone='UTC',rangeStart,rangeEnd,chronotype=0,controlPoints=null,seed=55,iterations=2000,workStart=9,workEnd=17}){
 if(!Array.isArray(events)||events.length>500)throw new Error('Use at most 500 events');
 if(!Number.isInteger(iterations)||iterations<1||iterations>2000)throw new Error('Use 1–2,000 iterations');
 if(!Number.isFinite(workStart)||!Number.isFinite(workEnd)||workStart<0||workEnd>24||workEnd<=workStart)throw new Error('Invalid optimizer working hours');
 energyAt(10,{chronotype,controlPoints});
 const lower=parse(rangeStart),upper=parse(rangeEnd);if(upper<=lower||upper-lower>32*DAY)throw new Error('Choose a range of up to 31 days');
 let current=numeric(events);if(new Set(current.map(e=>e.id)).size!==current.length)throw new Error('Event IDs must be unique');
 const original=current.map(e=>({...e}));
 const movable=current.map((e,i)=>e.flexible&&!e.pinned&&!e.rrule&&!e.seriesId&&e.calendar!=='focus'&&e.start>=lower&&e.end<=upper?i:-1).filter(i=>i>=0);
 const score=scorer(timeZone,{chronotype,controlPoints}),before=score(current),random=randomGenerator(seed),instantCache=new Map();
 const localDay=instant=>{const f=wallFields(instant,timeZone);return Date.UTC(f[0],f[1]-1,f[2]);};
 const instant=(day,minute)=>{const key=`${day}:${minute}`;if(!instantCache.has(key)){const d=new Date(day);instantCache.set(key,+wallToInstant([d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),Math.floor(minute/60),minute%60,0],timeZone));}return instantCache.get(key);};
 const domains=new Map();
 for(const i of movable){const e=current[i],len=e.end-e.start,day=localDay(e.start),options=[];
  for(const offset of [-1,0,1]){const d=day+offset*DAY;if([0,6].includes(new Date(d).getUTCDay()))continue;
   for(let minute=Math.ceil(workStart*2)*30;minute+len/MINUTE<=workEnd*60;minute+=30){const start=instant(d,minute),end=start+len;if(start>=lower&&end<=upper)options.push({start,end,day:d});}}
  domains.set(i,options);
 }
 // A deterministic coarse placement pass can cross pinned-anchor barriers that
 // short annealing steps cannot cross without temporarily overlapping an event.
 let currentScore=before;
 for(const index of movable){
  let placement=current[index],placementScore=currentScore;
  for(const target of domains.get(index)){
   if(current.some((other,i)=>i!==index&&target.start<other.end&&target.end>other.start))continue;
   const candidate=[...current];candidate[index]={...current[index],start:target.start,end:target.end};const nextScore=score(candidate);
   if(nextScore>placementScore+1e-9){placement=candidate[index];placementScore=nextScore;}
  }
  current[index]=placement;currentScore=placementScore;
 }
 let best=current.map(e=>({...e})),bestScore=currentScore;
 for(let iteration=0;iteration<iterations&&movable.length;iteration++){
  const index=movable[Math.floor(random()*movable.length)],event=current[index],domain=domains.get(index);if(!domain.length)continue;
  const target=domain[Math.floor(random()*domain.length)],distance=Math.abs(target.start-event.start)/MINUTE;
  if(distance<30||(distance>120&&Math.abs(target.day-localDay(event.start))<DAY))continue;
  if(current.some((other,i)=>i!==index&&target.start<other.end&&target.end>other.start))continue;
  const candidate=[...current];candidate[index]={...event,start:target.start,end:target.end};const nextScore=score(candidate),delta=nextScore-currentScore;
  const temperature=Math.pow(.05,iteration/Math.max(1,iterations-1));
  if(delta>0||random()<Math.exp(delta/temperature)){current=candidate;currentScore=nextScore;if(nextScore>bestScore+1e-9){bestScore=nextScore;best=current.map(e=>({...e}));}}
 }
 const moves=best.flatMap((event,index)=>{const old=original[index];if(event.start===old.start)return [];const f=wallFields(event.start,timeZone),local=`${String(f[3]).padStart(2,'0')}:${String(f[4]).padStart(2,'0')}`;return [{id:event.id,title:event.title,from: new Date(old.start).toISOString(),fromEnd:new Date(old.end).toISOString(),to:new Date(event.start).toISOString(),end:new Date(event.end).toISOString(),reason:`${event.load} cognitive load at ${local} local; improves the overall energy, adjacency and fragmentation score without overlapping another event.`,load:event.load}];}).sort((a,b)=>compareText(a.to,b.to)||compareText(a.id,b.id));
 return {before:round(before),after:round(bestScore),delta:round(bestScore-before),moves,iterations:movable.length?iterations:0,timeZone};
}
/** Stale plans fail closed: no partial application or automatic mutations. */
export function applyOptimization(events,plan){
 const ids=new Set();
 for(const move of plan.moves){if(ids.has(move.id))throw new Error('Duplicate optimization move');ids.add(move.id);const old=events.find(e=>e.id===move.id);if(!old||parse(old.start)!==parse(move.from)||parse(old.end)!==parse(move.fromEnd)||!old.flexible||old.pinned||old.rrule||old.calendar==='focus')throw new Error('The calendar changed. Run optimization again.');if(parse(move.end)-parse(move.to)!==parse(old.end)-parse(old.start))throw new Error('Optimization must preserve event duration');}
 const next=events.map(event=>{const move=plan.moves.find(m=>m.id===event.id);return move?{...event,start:move.to,end:move.end}:event;});
 for(const e of next.filter(e=>ids.has(e.id))){if(!Number.isFinite(Date.parse(e.start))||!Number.isFinite(Date.parse(e.end))||+new Date(e.end)<=+new Date(e.start)||next.some(o=>o.id!==e.id&&parse(e.start)<parse(o.end)&&parse(e.end)>parse(o.start)))throw new Error('A suggested move conflicts with the current calendar');}
 return next;
}
