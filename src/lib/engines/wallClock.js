// UTC-valued Dates below represent wall-clock fields, not actual instants.
const formatters = new Map();
export function wallFields(instant, timeZone = 'UTC') {
  if (!formatters.has(timeZone)) formatters.set(timeZone, new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
    minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }));
  const parts = Object.fromEntries(formatters.get(timeZone).formatToParts(new Date(instant)).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second].map(Number);
}
export const wallStamp = fields => Date.UTC(fields[0], fields[1] - 1, ...fields.slice(2));
export function parseWall(value) {
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) throw new Error('Expected a local YYYY-MM-DDTHH:mm[:ss] date');
  const fields = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)];
  const d = new Date(wallStamp(fields));
  if (d.getUTCFullYear() !== fields[0] || d.getUTCMonth() + 1 !== fields[1] || d.getUTCDate() !== fields[2] || fields[3] > 23 || fields[4] > 59 || fields[5] > 59) throw new Error('Invalid local date');
  return fields;
}
export function instantToWall(instant, timeZone = 'UTC') {
  const [y,m,d,h,min,s] = wallFields(instant, timeZone);
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}T${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}
export function wallToInstant(local, timeZone = 'UTC') {
  const fields = Array.isArray(local) ? local : parseWall(local);
  const target = wallStamp(fields);
  // Collect both offsets on either side of a transition, including non-hour changes.
  const offsets = new Set();
  for (const hours of [-48,-24,0,24,48]) {
    const probe = target + hours * 3600000;
    offsets.add(wallStamp(wallFields(probe,timeZone)) - probe);
  }
  const matches = [...offsets].map(offset => target-offset).filter(t => wallStamp(wallFields(t,timeZone)) === target);
  if (matches.length) return new Date(Math.min(...matches)); // first occurrence of overlaps
  // A gap shifts to the FIRST valid local minute, not by the size of the gap.
  // Offset discovery is reused while advancing through even a skipped civil day.
  for (let minute=1; minute<=2880; minute++) {
    const next = Math.floor(target/60000)*60000 + minute*60000;
    const valid = [...offsets].map(offset=>next-offset).filter(t=>wallStamp(wallFields(t,timeZone))===next);
    if(valid.length) return new Date(Math.min(...valid));
  }
  throw new Error('Could not resolve local time');
}
