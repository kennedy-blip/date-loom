import fixtures from '../../../python_time/tests/golden_vectors.json' with {type:'json'};
import {expandRecurrence} from './rruleEngine.js';
import {parseEvent} from './chronoParse.js';
import {findSlots} from './slotFinder.js';
import {optimizeSchedule} from './energyOptimizer.js';
import {bookingSlots} from './bookingEngine.js';
import {wallToInstant} from './wallClock.js';
export const parityCases=fixtures.cases;
export const fixtureVersion=fixtures.version;
export function evaluateCase(vector){
 switch(vector.engine){
  case 'recurrence':return expandRecurrence(vector.input);
  case 'parser':return parseEvent(vector.input.text,vector.input.now,vector.input.timeZone);
  case 'slots':return findSlots(vector.input);
  case 'booking':return bookingSlots(vector.input);
  case 'optimizer':return optimizeSchedule(vector.input);
  case 'timezone':return wallToInstant(vector.input.local,vector.input.timeZone).toISOString();
  default:throw new Error('Unknown engine');
 }
}
export function projectResult(vector,actual){
 if(Array.isArray(vector.project))return Object.fromEntries(vector.project.map(key=>[key,actual[key]]));
 if(vector.project==='safeSlots')return actual.length>0&&actual.every(s=>s.start>='2025-01-07T15:00:00.000Z'&&s.end<='2025-01-07T16:00:00.000Z');
 if(vector.project==='firstStart')return actual[0]?.start;
 if(vector.project==='energyMove')return {to:actual.moves[0]?.to,end:actual.moves[0]?.end,delta:actual.delta};
 return actual;
}
// Semantic canonical JSON comparison, without object-key-order false negatives.
export function canonicalOutput(value){
 if(Array.isArray(value))return `[${value.map(canonicalOutput).join(',')}]`;
 if(value&&typeof value==='object')return `{${Object.keys(value).filter(key=>value[key]!==undefined).sort().map(key=>JSON.stringify(key)+':'+canonicalOutput(value[key])).join(',')}}`;
 return JSON.stringify(value);
}
