import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
const executable=process.env.PYTHON||(existsSync('.venv/bin/python')?'.venv/bin/python':'python3');
const target=process.argv[2],args=target==='api'?['-u','-m','api.dateloom',...process.argv.slice(3)]:target==='tests'?['-m','unittest','discover','-s','python_time/tests','-p','test_*.py']:['-m','python_time.parity',...process.argv.slice(3)];
const child=spawn(executable,args,{stdio:'inherit'});
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill(signal));
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
child.on('exit',code=>process.exitCode=code??1);
