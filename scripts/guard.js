import {readdirSync} from 'node:fs';
function walk(p){for(const f of readdirSync(p,{withFileTypes:true})){if(['node_modules','.git','dist'].includes(f.name))continue;const n=`${p}/${f.name}`;if(f.isDirectory())walk(n);else if(/\.(ts|tsx)$/.test(f.name)||f.name==='tsconfig.json')throw Error(`TypeScript artifact: ${n}`)}}walk('.');console.log('PASS · 0.0% TypeScript');
