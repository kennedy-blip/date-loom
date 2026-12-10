import {parityCases,evaluateCase,projectResult,canonicalOutput} from './parityCases.js';
const labels={recurrence:'Recurrence',parser:'Parser',slots:'Loom Find',optimizer:'Energy Loom',timezone:'Timezone'};
export function runGoldenVectors(){
 return parityCases.filter(vector=>vector.golden).map(vector=>{
  const start=performance.now();
  try{const actual=projectResult(vector,evaluateCase(vector));return {id:vector.id,name:vector.name,engine:labels[vector.engine],passed:canonicalOutput(actual)===canonicalOutput(vector.expected),milliseconds:performance.now()-start,actual,expected:vector.expected};}
  catch(error){return {id:vector.id,name:vector.name,engine:labels[vector.engine],passed:false,milliseconds:performance.now()-start,error:error.message};}
 });
}
