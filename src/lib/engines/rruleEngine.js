import {parseWall, wallStamp, wallFields, wallToInstant} from './wallClock.js';
const DAY = 86400000;
const DAYS = ['SU','MO','TU','WE','TH','FR','SA'];
const list = value => value ? value.split(',') : [];
export function parseRule(value) {
  const rule=Object.fromEntries(String(value).replace(/^RRULE:/i,'').toUpperCase().split(';').map(s=>s.split('=')));
  const allowed=['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','BYMONTHDAY','BYMONTH','BYSETPOS','WKST'];
  if(Object.keys(rule).some(k=>!allowed.includes(k))) throw new Error('Unsupported recurrence property');
  if(!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(rule.FREQ)) throw new Error('Unsupported recurrence frequency');
  for(const key of ['INTERVAL','COUNT']) if(rule[key] && (!/^\d+$/.test(rule[key]) || +rule[key]<1)) throw new Error(`Invalid ${key}`);
  for(const [key,min,max] of [['BYMONTH',1,12],['BYMONTHDAY',-31,31],['BYSETPOS',-366,366]]) {
    if(list(rule[key]).some(n=>!/^[-+]?\d+$/.test(n)||+n<min||+n>max||+n===0)) throw new Error(`Invalid ${key}`);
  }
  if(rule.WKST&&!DAYS.includes(rule.WKST)) throw new Error('Invalid WKST');
  if(list(rule.BYDAY).some(d=>!/^([+-]?[1-9]\d?)?(MO|TU|WE|TH|FR|SA|SU)$/.test(d))) throw new Error('Invalid BYDAY');
  if(rule.UNTIL&&!/^\d{8}T\d{6}Z$/.test(rule.UNTIL)) throw new Error('UNTIL must be a UTC timestamp');
  if(rule.COUNT&&rule.UNTIL) throw new Error('Use COUNT or UNTIL, not both');
  if(rule.UNTIL)parseWall(rule.UNTIL.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/,'$1-$2-$3T$4:$5:$6'));
  if(['DAILY','WEEKLY'].includes(rule.FREQ)&&list(rule.BYDAY).some(d=>/^[+-]?\d/.test(d)))throw new Error('Ordinal BYDAY requires MONTHLY or YEARLY');
  return rule;
}
const monthLength=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const startWeek=(stamp,wkst)=>{const d=new Date(stamp);return stamp-((d.getUTCDay()-wkst+7)%7)*DAY;};
function ordinalMatch(d,token,yearly) {
  const match=token.match(/^([+-]?\d+)?([A-Z]{2})$/), ordinal=Number(match[1]||0);
  if(d.getUTCDay()!==DAYS.indexOf(match[2])) return false;
  if(!ordinal) return true;
  const y=d.getUTCFullYear(),m=d.getUTCMonth();
  const first=yearly?Date.UTC(y,0,1):Date.UTC(y,m,1);
  const last=yearly?Date.UTC(y+1,0,0):Date.UTC(y,m+1,0);
  const index=Math.floor((+d-first)/DAY/7)+1;
  const reverse=-(Math.floor((last-d)/DAY/7)+1);
  return ordinal>0?index===ordinal:reverse===ordinal;
}
/**
 * Expand wall-clock-first. The monthly default deliberately clamps from the
 * ORIGINAL day (Jan 31 -> Feb 28 -> Mar 31), as required by Date Loom's vectors.
 * The supplied COUNT counts the full series, including occurrences before rangeStart.
 */
export function expandRecurrence({start,timeZone='UTC',rrule,rangeStart,rangeEnd,limit=1000}) {
  const rule=parseRule(rrule), interval=+(rule.INTERVAL||1), count=+(rule.COUNT||Infinity);
  if(!Number.isInteger(limit)||limit<1||limit>100000) throw new Error('Invalid expansion limit');
  const fields=String(start).endsWith('Z')?wallFields(start,timeZone):parseWall(start);
  const [sy,sm,sd,hh,mm,ss]=fields;
  const startStamp=Date.UTC(sy,sm-1,sd), startInstant=+wallToInstant(fields,timeZone);
  const until=rule.UNTIL?Date.parse(rule.UNTIL.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/,'$1-$2-$3T$4:$5:$6Z')):Infinity;
  const lower=rangeStart?+new Date(rangeStart):-Infinity, upper=rangeEnd?+new Date(rangeEnd):Infinity;
  if(Number.isNaN(lower)||Number.isNaN(upper)) throw new Error('Invalid recurrence range');
  const byMonth=list(rule.BYMONTH).map(Number), byMonthDay=list(rule.BYMONTHDAY).map(Number), byDay=list(rule.BYDAY), setPos=list(rule.BYSETPOS).map(Number);
  const wkst=DAYS.indexOf(rule.WKST||'MO'), out=[];
  let seen=0;
  // Bounded horizon prevents unbounded invalid rules from hanging a browser.
  for(let period=0;period<20000;period++) {
    let first,last;
    if(rule.FREQ==='DAILY') first=startStamp+period*interval*DAY,last=first+DAY;
    else if(rule.FREQ==='WEEKLY') first=startWeek(startStamp,wkst)+period*interval*7*DAY,last=first+7*DAY;
    else if(rule.FREQ==='MONTHLY') first=Date.UTC(sy,sm-1+period*interval,1),last=Date.UTC(sy,sm+period*interval,1);
    else first=Date.UTC(sy+period*interval,0,1),last=Date.UTC(sy+period*interval+1,0,1);
    if(first>Math.min(upper,until)+2*DAY) break;
    let candidates=[];
    for(let stamp=first;stamp<last;stamp+=DAY) {
      const d=new Date(stamp), y=d.getUTCFullYear(),m=d.getUTCMonth(),day=d.getUTCDate();
      if(byMonth.length&&!byMonth.includes(m+1)) continue;
      if(byMonthDay.length&&!byMonthDay.some(n=>day===(n>0?n:monthLength(y,m)+n+1))) continue;
      if(byDay.length&&!byDay.some(t=>ordinalMatch(d,t,rule.FREQ==='YEARLY'&&!byMonth.length)))continue;
      if(rule.FREQ==='WEEKLY'&&!byDay.length&&d.getUTCDay()!==new Date(startStamp).getUTCDay())continue;
      if(['MONTHLY','YEARLY'].includes(rule.FREQ)&&!byDay.length&&!byMonthDay.length&&day!==Math.min(sd,monthLength(y,m)))continue;
      if(rule.FREQ==='YEARLY'&&!byMonth.length&&!byDay.length&&!byMonthDay.length&&m!==sm-1)continue;
      candidates.push([y,m+1,day,hh,mm,ss]);
    }
    if(setPos.length)candidates=[...new Set(setPos.map(n=>n>0?n-1:candidates.length+n))].sort((a,b)=>a-b).map(i=>candidates[i]).filter(Boolean);
    for(const candidate of candidates) {
      const instant=+wallToInstant(candidate,timeZone);
      if(instant<startInstant)continue;
      if(instant>until)return out;
      if(++seen>count)return out;
      if(instant>=upper)return out;
      if(instant>=lower)out.push(new Date(instant).toISOString());
      if(out.length>=limit||seen>=count)return out;
    }
  }
  return out;
}
