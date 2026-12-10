import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function files(path){return readdirSync(path,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(`${path}/${f.name}`):[`${path}/${f.name}`]);}
const assets=files('dist').filter(p=>!p.endsWith('/sw.js')).map(p=>p.replace(/^dist/,'/').replace(/^\/\//,'/')).sort();
const version=createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0,12);
const source=readFileSync('public/sw.js','utf8').replace('self.__LOOM_PRECACHE__',JSON.stringify(['/',...assets])).replace('__CACHE_VERSION__',version);
writeFileSync('dist/sw.js',source);
console.log(`Offline manifest: ${assets.length} assets including bundled fonts (${version})`);
