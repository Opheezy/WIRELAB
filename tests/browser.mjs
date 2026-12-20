import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),prefix='/practice-repo/',bad=[];
const server=createServer(async(req,res)=>{try{if(!req.url.startsWith(prefix))throw Error();let f=req.url.slice(prefix.length)||'index.html';let data=await readFile(new URL(f,root));res.setHeader('Content-Type',({'js':'text/javascript','css':'text/css','svg':'image/svg+xml','html':'text/html'})[f.split('.').pop()]||'application/json');res.end(data)}catch{bad.push(req.url);res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const exe=process.env.WIRELAB_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const proc=spawn(exe,[...(process.env.WIRELAB_ISOLATED_TEST ? ['--no-sandbox','--disable-breakpad','--disable-crash-reporter'] : []),'--headless','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+await mkdtemp(join(tmpdir(),'wirelab-')),'about:blank'],{windowsHide:true});
const timer=setTimeout(()=>{proc.kill();process.exit(1)},45000);
try{
 const port=await new Promise((resolve,reject)=>{proc.stderr.on('data',chunk=>{let m=String(chunk).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/);if(m)resolve(m[1])});proc.once('exit',c=>reject(Error('Browser exit '+c)));proc.once('error',reject)});
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let seq=0,pending=new Map(),exceptions=[];ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id)pending.get(m.id)?.(m);if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text)};
 async function call(method,params={}){let id=++seq;let answer=new Promise(r=>pending.set(id,r));ws.send(JSON.stringify({id,method,params}));let m=await answer;pending.delete(id);if(m.error)throw Error(m.error.message);return m.result}
 async function js(expression){let v=await call('Runtime.evaluate',{expression,returnByValue:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.exception.description);return v.result.value}
 await call('Runtime.enable');await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await call('Emulation.setTouchEmulationEnabled',{enabled:true});
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+prefix});
 for(let i=0;i<100&&!await js('typeof tap==="function"');i++)await new Promise(r=>setTimeout(r,75));
 assert.equal(await js('b.parts.length'),14);
 async function touch(x,y){await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await new Promise(r=>setTimeout(r,80))}
 let [x,y]=await js('(()=>{let r=document.querySelector(".item").getBoundingClientRect();return [r.x+20,r.y+20]})()');await touch(x,y);assert.equal(await js('tool'),'light');
 ;[x,y]=await js('(()=>{let r=wall.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');await touch(x,y);assert.equal(await js('b.parts.length'),15);
 await js('setTool("Select")');await touch(x,y);assert.equal(await js('sheet.open'),true);
 assert.deepEqual(exceptions,[]);assert.deepEqual(bad,[]);console.log('PASS: repository subpath, mobile library selection, touch placement, terminal inspection');ws.close()
}finally{clearTimeout(timer);proc.kill();server.closeAllConnections();server.close()}

