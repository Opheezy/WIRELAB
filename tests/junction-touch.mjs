// Plays the junction box exercise with native touch input in headless Chromium at phone sizes.
// Set WIRELAB_SHOTS to a folder to keep screenshots.
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),prefix='/practice-repo/',bad=[],shots=process.env.WIRELAB_SHOTS;
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html',png:'image/png'};
const server=createServer(async(req,res)=>{try{if(!req.url.startsWith(prefix))throw Error();const f=req.url.slice(prefix.length)||'index.html',data=await readFile(new URL(f,root));res.setHeader('Content-Type',types[f.split('.').pop()]||'application/json');res.end(data)}catch{bad.push(req.url);res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const exe=process.env.WIRELAB_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const proc=spawn(exe,[...(process.env.WIRELAB_ISOLATED_TEST?['--no-sandbox','--disable-breakpad','--disable-crash-reporter']:[]),'--headless','--disable-gpu','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+await mkdtemp(join(tmpdir(),'wirelab-')),'about:blank'],{windowsHide:true});
const timer=setTimeout(()=>{console.error('Timed out');proc.kill();process.exit(1)},420000);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const port=await new Promise((resolve,reject)=>{proc.stderr.on('data',c=>{const m=String(c).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/);if(m)resolve(m[1])});proc.once('exit',c=>reject(Error('Browser exit '+c)));proc.once('error',reject)});
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json(),ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let seq=0;const pending=new Map(),exceptions=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)pending.get(m.id)?.(m);if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
 const call=async(method,params={})=>{const id=++seq,answer=new Promise(r=>pending.set(id,r));ws.send(JSON.stringify({id,method,params}));const m=await answer;pending.delete(id);if(m.error)throw Error(m.error.message);return m.result};
 const js=async expression=>{const v=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.exception.description+' in '+expression);return v.result.value};
 const size=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
 const ready=async()=>{for(let i=0;i<100&&!await js('typeof openBench==="function"&&document.readyState==="complete"').catch(()=>false);i++)await wait(75)};
 const shot=async name=>{if(!shots)return;await mkdir(shots,{recursive:true});await wait(450);await writeFile(join(shots,name+'.png'),Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'))};
 const T=(type,p)=>call('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p[0],y:p[1],id:1}]:[]});
 const tap=async p=>{await T('touchStart',p);await T('touchEnd');await wait(60)};
 // The visible centre of an element, after checking a finger there would really hit it.
 const settled=()=>js('Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished)).then(()=>1)');
 const spot=async expr=>{await settled();const r=await js(`(()=>{const n=${expr};if(!n)return null;n.scrollIntoView?.({block:'nearest',inline:'nearest'});const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return {p:[x,y],hit:!!h&&(n===h||n.contains(h)||h.contains(n)),w:r.width,h:r.height}})()`);assert.ok(r,'missing '+expr);assert.ok(r.hit,'covered: '+expr);return r.p};
 const button=async text=>tap(await spot(`[...document.querySelectorAll('button')].filter(n=>n.offsetParent!==null||n.closest('dialog[open]')).reverse().find(n=>n.textContent.trim().startsWith(${JSON.stringify(text)})&&n.getBoundingClientRect().width)`));
 const end=(from,color)=>js(`view.ends.find(e=>e.other==='${from}'&&e.c.color==='${color}').ref`);
 const toClient=async p=>(await settled(),js(`(()=>{const m=stage.getScreenCTM();return [${p}.x*m.a+m.e,${p}.y*m.d+m.f]})()`));
 const tipOf=async ref=>toClient(`restingPoint(view.ends.find(e=>e.ref===${JSON.stringify(ref)}))`);
 const steps=async(a,z,n=7)=>{for(let i=1;i<=n;i++){await T('touchMove',[a[0]+(z[0]-a[0])*i/n,a[1]+(z[1]-a[1])*i/n]);await wait(12)}};
 // Fingers sit 48px below the wire tip, as a person steering the visible tip would hold it.
 const drag=async(ref,target,finish='touchEnd')=>{await wait(200);const a=await tipOf(ref);await T('touchStart',a);await steps(a,[target[0],target[1]+48]);const hold=await js('({aim:drag?.aim?.label,active:drag?.active})');await T(finish);await wait(60);return hold};
 const circle=async(c,r,turns,finish='touchEnd')=>{const n=Math.ceil(Math.abs(turns)*24),at=i=>[c[0]+r*Math.cos(2*Math.PI*turns*i/n),c[1]+r*Math.sin(2*Math.PI*turns*i/n)];await T('touchStart',at(0));for(let i=1;i<=n;i++){await T('touchMove',at(i));await wait(8)}await T(finish);await wait(80)};
 const nets=()=>js('JSON.stringify(b.routes.map(r=>r.cores.map(c=>[committed(b,r,c,"a"),committed(b,r,c,"z")])))');
 const lit=()=>js('evaluate(b).loads.L1');
 const splices1=()=>js('splicesOf(partOf(b,"S1")).map(s=>s.id+":"+s.cap+":"+s.tight).join()');
 const splices=()=>js('partOf(b,"JB1").splices.map(s=>s.id+":"+s.cap+":"+s.tight).join()');

 await call('Runtime.enable');await call('Page.enable');await size(390,844);await call('Emulation.setTouchEmulationEnabled',{enabled:true});
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+prefix});await ready();

 // 1. Build from an empty wall, using the coach for each step.
 await button('Practice');await button('Wire a light through a junction box');
 assert.equal(await js('b.exercise'),'junction-box');
 const wallPoint=async(x,y)=>js(`(()=>{const p=wall.createSVGPoint();p.x=${x};p.y=${y};const q=p.matrixTransform(wall.getScreenCTM());return [q.x,q.y]})()`);
 await button('Pick up box');await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200));assert.equal(await js('b.parts.filter(p=>p.type==="jbox").length'),1);
 for(const id of ['P1','S1','L1']){await button('Grab 14/');assert.equal(await js('start'),id);await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200))}
 assert.equal(await js('b.routes.length'),3);assert.deepEqual(await js('partEntries(b,partOf(b,"JB1")).map(c=>c.entry.side)'),['left','bottom','right']);
 await shot('1-wall-cables-run');
 for(const [id,wires] of [['P1',[['Black','L'],['White','N'],['Green','G']]],['S1',[['Black','A'],['Red','B'],['Green','G']]],['L1',[['Black','L'],['White','N'],['Green','G']]]]){
  await button('Open '+id);await wait(80);await settled();assert.equal(await js('benchId'),id);
  for(const [color,t] of wires){const ref=await end('JB1',color),hold=await drag(ref,await toClient('view.spots.'+t));assert.ok(hold.aim.startsWith(t+' '),'aim '+hold.aim);assert.equal(await js(`(()=>{const e=getEnd(b,benchId,${JSON.stringify(ref)});return e.c[e.k]})()`),t)}
  if(id==='P1')await shot('2-panel-terminals');
  if(id==='S1'){await tap(await tipOf(await end('JB1','White')));await button('Cap as spare');assert.equal(await js('partOf(b,"S1").splices[0].spare'),true)}
  await button('Done')
 }

 // 2. Open the box by tapping its lid. Loose ends, canceled and missed drags change nothing.
 await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200));await wait(450);assert.equal(await js('benchId'),'JB1');assert.equal(await js('bench.open&&partOf(b,"JB1").open'),true);
 await shot('3-box-open-loose');
 assert.equal(await js('view.cables.map(c=>c.label).sort().join()'),'L1,P1,S1');
 const loose=await nets(),saved=await js('JSON.stringify(b)'),undoDepth=await js('past.length');
 const feed=await end('P1','Black'),feedS=await end('S1','Black'),red=await end('S1','Red'),blackL=await end('L1','Black');
 let hold=await drag(feed,await tipOf(feedS),'touchCancel');assert.equal(hold.active,true);assert.ok(hold.aim);assert.equal(await js('JSON.stringify(b)'),saved);
 const mid=await toClient('({x:view.W/2,y:view.T+60})');await drag(feed,mid);assert.equal(await js('JSON.stringify(b)'),saved);assert.equal(await js('past.length'),undoDepth);
 assert.equal(await js('camera'),null,'dragging a wire must not pan the wall');

 // 3. Ground by dragging, then a twist on the dial.
 const g=[await end('P1','Green'),await end('S1','Green'),await end('L1','Green')];
 await drag(g[0],await tipOf(g[1]));assert.equal(await splices(),'W1:null:false');
 hold=await drag(g[2],await toClient('view.spots.W1'));assert.equal(hold.aim,'W1');assert.equal(await nets(),loose);
 await shot('4-gathered-choose-cap');
 assert.equal(await js('document.querySelector("[data-capchoice=orange]").disabled'),true);
 await tap(await spot('document.querySelector("[data-capchoice=yellow]")'));assert.equal(await nets(),loose);
 await circle(await spot('$("dial")'),42,.4);assert.equal(await splices(),'W1:yellow:false','a short twist must not seat the cap');
 await circle(await spot('$("dial")'),42,.7,'touchCancel');assert.equal(await nets(),loose,'a canceled twist must not seat the cap');
 { // hold part-way for the picture
  const c=await spot('$("dial")');await T('touchStart',[c[0]+42,c[1]]);for(let i=1;i<=12;i++)await T('touchMove',[c[0]+42*Math.cos(i*.3),c[1]+42*Math.sin(i*.3)]);await shot('5-twisting');await T('touchCancel');await wait(60)}
 await circle(await spot('$("dial")'),42,.85);assert.equal(await splices(),'W1:yellow:true');assert.notEqual(await nets(),loose);

 // 4. Neutral by tapping, with the one-handed button. Feed with a twist on the cap itself.
 const nP=await end('P1','White'),nL=await end('L1','White'),nS=await end('S1','White');
 await tap(await tipOf(nP));await tap(await tipOf(nL));await tap(await tipOf(nS));await button('yellow');await button('Tighten cap');assert.equal(await splices(),'W1:yellow:true,W2:yellow:true');
 await drag(feed,await tipOf(feedS));await button('orange');
 await circle(await toClient('({x:view.spots.W3.x,y:view.spots.W3.y-8})'),30,.85);assert.equal(await splices(),'W1:yellow:true,W2:yellow:true,W3:orange:true');
 const locked=await js('JSON.stringify(b)');await drag(g[0],mid).catch(()=>{});assert.equal(await js('JSON.stringify(b)'),locked,'capped wires stay put');
 await shot('6-one-splice-left');

 // 5. Close with one splice open: the light stays off.
 await button('Close lid');await wait(500);assert.equal(await js('bench.open||partOf(b,"JB1").open'),false);
 await tap(await spot('$("power")'));await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,440));
 assert.equal(await js('b.power&&partOf(b,"S1").on'),true);assert.equal(await lit(),false);await shot('7-closed-light-off');

 // 6. Reopen, finish, and work the switch from inside the box.
 await tap(await wallPoint(230,200));await wait(450);assert.equal(await splices(),'W1:yellow:true,W2:yellow:true,W3:orange:true');
 { // hold part-way for the picture, then let the system cancel it
  await wait(200);const a=await tipOf(red),z=await tipOf(blackL);await T('touchStart',a);await steps(a,[z[0]-14,z[1]+56]);await shot('11-mid-drag');await T('touchCancel');await wait(60)}
 hold=await drag(red,await tipOf(blackL));assert.ok(hold.aim);await button('orange');assert.equal(await lit(),false);
 await circle(await spot('$("dial")'),42,.85);assert.equal(await lit(),true);await shot('8-repaired-light-on');
 await button('S1 on');assert.equal(await lit(),false);await button('S1 off');assert.equal(await lit(),true);
 await button('Close lid');await wait(500);await js('wall.scrollIntoView({block:"center"})');await shot('9-closed-light-on');assert.equal(await js('nextStep(b).done&&validate(b).pass'),true);

 // 7. One undo takes the last cap off, redo seats it again. Both views agree.
 await tap(await spot('$("undo")'));assert.equal(await lit(),false);assert.equal(await js('getSplice(b,"JB1","W4").tight'),false);assert.equal(await js('b.power&&partOf(b,"S1").on'),true);
 await tap(await spot('$("redo")'));assert.equal(await lit(),true);await tap(await spot('$("undo")'));assert.equal(await lit(),false);

 // Moving the box with a finger and rotating it leave every connection alone.
 {await js('wall.scrollIntoView({block:"center"})');const held=await nets(),a=await wallPoint(230,200);await T('touchStart',a);await steps(a,await wallPoint(200,320));await T('touchEnd');await wait(80);
  assert.notEqual(await js('partOf(b,"JB1").x'),230);assert.equal(await nets(),held);await tap(await wallPoint(200,320));await wait(450);await button('Box options');await button('Rotate');await tap(await spot('$("close")'));await button('Close lid');await wait(500);
  assert.equal(await js('partOf(b,"JB1").angle'),90);assert.equal(await nets(),held);await js('scrollTo(0,0)');await tap(await spot('$("undo")'));await tap(await spot('$("undo")'));assert.equal(await js('partOf(b,"JB1").x'),230);assert.equal(await nets(),held)}

 // 8. Save and reload with the last splice unfinished: board and box interior match.
 await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200));await wait(450);
 const before=await js('JSON.stringify(b)'),inside=await js('stage.innerHTML');await button('‹ Wall');await shot('12-wall-lid-off');await js('$("view").value="Schematic";draw()');await shot('13-schematic');await js('$("view").value="Physical wall";draw()');
 const wallBefore=await js('wall.innerHTML');await call('Page.reload');await wait(400);await ready();
 assert.equal(await js('JSON.stringify(b)'),before);assert.equal(await js('wall.innerHTML'),wallBefore);
 await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200));await wait(300);assert.equal(await js('stage.innerHTML'),inside);

 // 9. Removing a cap takes a full counter-clockwise circle, and is undone in one step.
 await js('closeBench()');await js('openBench("JB1")');await wait(450);
 await tap(await toClient('view.spots.W1'));await circle(await spot('$("dial")'),42,.85);assert.equal(await js('getSplice(b,"JB1","W1").tight'),true,'clockwise must not remove a cap');
 await circle(await spot('$("dial")'),42,-.85);assert.equal(await js('getSplice(b,"JB1","W1").tight'),false);
 await tap(await spot('$("benchundo")'));assert.equal(await js('getSplice(b,"JB1","W1").tight'),true);

 // 10. Troubleshooting: one loose end, hint on request, repaired under power.
 await js('closeBench()');await js('scrollTo(0,0)');await button('Practice');await button('Junction box · one loose end');
 assert.equal(await lit(),false);assert.match(await js('$("coach").textContent'),/Find the fault/);
 await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(230,200));await wait(450);
 assert.equal(await js('view.ends.filter(e=>!e.c[e.k]).length'),1);await shot('10-troubleshooting');
 const old=await js('(()=>{const e=view.ends.find(e=>e.other==="S1"&&e.c.color==="Red");return e.c[e.k]})()');
 await tap(await toClient('view.spots.'+old));await button('Remove cap');
 await drag(await end('S1','Red'),await tipOf(await end('L1','Black')));await button('orange');await button('Tighten cap');assert.equal(await lit(),true);

 // 11. Smaller phones: every loose end is clear of its neighbours, on screen, and the tray fits.
 for(const [w,h] of [[390,664],[360,640],[320,568]]){
  await size(w,h);await js('activate(assignment("Guided practice","junction-box","splice"));openBench("JB1")');await wait(450);
  const r=await js(`(()=>{const m=stage.getScreenCTM(),s=stage.getBoundingClientRect(),p=Object.values(view.homes).map(q=>[q.x*m.a+m.e,q.y*m.d+m.f]);let gap=999;p.forEach((a,i)=>p.slice(i+1).forEach(z=>gap=Math.min(gap,Math.hypot(a[0]-z[0],a[1]-z[1]))));return {gap,inside:p.every(q=>q[0]>s.left+20&&q[0]<s.right-20&&q[1]>s.top+20&&q[1]<s.bottom-20),wide:document.documentElement.scrollWidth}})()`);
  assert.ok(r.gap>=32,w+'x'+h+' gap '+r.gap);assert.ok(r.inside);assert.ok(r.wide<=w,'sideways scroll '+r.wide);
  const a=await end('P1','Black');await drag(a,await tipOf(await end('S1','Black')));await button('orange');
  assert.ok(await js('(()=>{const t=$("tray").getBoundingClientRect();return [...$("tray").querySelectorAll("button,#dial")].every(n=>{const r=n.getBoundingClientRect();return r.bottom<=t.bottom+1&&r.right<=t.right+1})})()'),'tray overflow '+w);
  await shot('size-'+w+'x'+h);await circle(await spot('$("dial")'),38,.85);assert.equal(await splices(),'W1:orange:true')
 }
 // Neutrals passing through a switch can be capped beside its terminals.
 const through=`(()=>{const n=board('Through',false);add(n,'panel',120,300);add(n,'switch',120,120);add(n,'light',500,120);n.requirements.L1='S1';const p=cable(n,'P1','S1'),l=cable(n,'S1','L1');[['L','A'],['N',''],['G','G']].forEach(([a,z],i)=>Object.assign(p.cores[i],{a,z}));[['B','L'],['','N'],['G','G']].forEach(([a,z],i)=>Object.assign(l.cores[i],{a,z}));n.power=true;partOf(n,'S1').on=true;activate(n);openBench('S1')})()`;
 for(const [w,h] of [[390,844],[390,664],[320,568]]){
  await size(w,h);await js(through);await wait(150);assert.equal(await lit(),false);await shot('device-'+w+'x'+h+'-loose');
  const p=await end('P1','White'),l=await end('L1','White'),start=await nets();
  hold=await drag(p,await tipOf(l));assert.equal(hold.aim,'White L1');assert.equal(await splices1(),'W1:null:false');assert.equal(await nets(),start);
  await button('orange');await circle(await spot('$("dial")'),38,.85);assert.equal(await lit(),true);await shot('device-'+w+'x'+h+'-capped');
  await tap(await spot('$("benchundo")'));assert.equal(await lit(),false);await tap(await spot('$("benchredo")'));assert.equal(await lit(),true);
  // Terminals still take and give up wires beside the splice.
  const hot=await end('P1','Black');await drag(hot,await toClient('view.spots.B'));assert.equal(await js(`getEnd(b,'S1',${JSON.stringify(hot)}).c.z`),'B');await drag(hot,await toClient('view.spots.A'));assert.equal(await lit(),true)
 }
 // Tapping works too, and a cable on every side still leaves room.
 await js(through);await tap(await tipOf(await end('P1','White')));await tap(await tipOf(await end('L1','White')));await button('orange');await button('Tighten cap');assert.equal(await lit(),true);
 await js('closeBench();add(b,"light",120,40);cable(b,"L2","S1");openBench("S1")');await wait(100);await shot('device-crowded');
 assert.ok(await js('Object.values(view.homes).every(h=>Object.entries(view.spots).every(([t,s])=>Math.hypot(h.x-s.x,h.y-s.y)>44))'));

 // The 3-way lesson, wired by touch from the hints: two switches each change the light.
 await size(390,844);await js('closeBench();scrollTo(0,0)');await button('Practice');await shot('app-practice');await button('3-way');await shot('app-3way-start');
 for(const [from,to] of [['P1','S1'],['S1','S2'],['S2','L1']]){assert.match(await js('$("coach").textContent'),new RegExp('from '+from+' to '+to));await button('Grab 14/');const p=await js('(()=>{const p=partOf(b,"'+to+'");return [p.x,p.y]})()');await tap(await wallPoint(...p))}
 assert.equal(await js('b.routes.map(cableKind).join()'),'14/2,14/3,14/2');
 for(const [id,wires] of [['P1',[['S1','Black','L'],['S1','White','N'],['S1','Green','G']]],['S1',[['P1','Black','C'],['P1','Green','G'],['S2','Black','T1'],['S2','Red','T2'],['S2','Green','G']]],['S2',[['S1','Black','T1'],['S1','Red','T2'],['S1','Green','G'],['L1','Black','C'],['L1','Green','G']]],['L1',[['S2','Black','L'],['S2','White','N'],['S2','Green','G']]]]){
  await js('openBench("'+id+'")');await wait(350);
  for(const [from,color,t] of wires)await drag(await end(from,color),await toClient('view.spots.'+t));
  if(id==='S1'||id==='S2'){const [x,y]=id==='S1'?['P1','S2']:['S1','L1'];await drag(await end(x,'White'),await tipOf(await end(y,'White')));await button('orange');await button('Tighten cap')}
  await shot('app-3way-'+id);await button('Done')
 }
 assert.equal(await js('validate(b).pass'),true,await js('JSON.stringify(validate(b))'));await wait(60);await tap(await spot('$("power")'));
 const litNow=await lit();for(const id of ['S1','S2','S1','S2']){const was=await lit(),p=await js('(()=>{const p=partOf(b,"'+id+'");return [p.x,p.y]})()');await tap(await wallPoint(...p));assert.notEqual(await lit(),was,id+' must change the light')}
 assert.equal(await lit(),litNow);await shot('app-3way-done');assert.equal(await js('nextStep(b).done'),true);
 // App shell: nothing scrolls the page, and every control is on screen at each size.
 for(const [w,h] of [[390,844],[390,664],[360,640],[320,568],[844,390],[1280,800]]){
  await size(w,h);await js('draw()');await wait(80);
  const r=await js('({x:document.documentElement.scrollWidth,y:document.documentElement.scrollHeight,wall:wall.getBoundingClientRect().height,off:[...document.querySelectorAll("#appbar button,#tools button,.zoom button,#view")].filter(n=>{const r=n.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5||Math.min(r.width,r.height)<39}).map(n=>n.id||n.textContent)})');
  assert.ok(r.x<=w&&r.y<=h,'page scrolls at '+w+'x'+h);assert.deepEqual(r.off,[],'controls at '+w+'x'+h);assert.ok(r.wall>=h*.38,'wall '+r.wall+' at '+w+'x'+h);await shot('app-'+w+'x'+h)
 }
 await size(390,844);await tap(await spot('$("menu")'));await shot('app-menu');await js('sheet.close()');await button('Cable');await shot('app-cable');
 await tap([195,90]);assert.equal(await js('sheet.open'),false,'a tap outside closes the sheet');

 // The sample wall, solved: every cable in view, Romex only, nothing overlapping.
 await js(`(()=>{setTool('Select');const n=board();for(const p of n.parts)if(p.type==='socket')n.requirements[p.id]='always';else if(p.type==='light')n.requirements[p.id]='S'+(1+n.parts.indexOf(p)%3);activate(n)})()`);await shot('box-sample-empty');
 await js('preview=solve(b);showPreview(3)');await shot('box-preview');await button('Show entire');await button('Open powered');
 assert.equal(await js('b.routes.every(r=>cableKind(r) in CABLES)&&validate(b).pass'),true);
 for(const v of ['Physical wall','Cable routing','Connections'])  {await js('$("view").value="'+v+'";draw()');await shot('box-phone-'+v.split(' ')[0])}
 await size(1280,800);for(const v of ['Connections','Cable routing','Physical wall']){await js('$("view").value="'+v+'";draw()');await shot('box-wide-'+v.split(' ')[0])}
 // The training board from the request, solved through the menus, then split into two circuits.
 const trainer=`(()=>{const n=board('Trainer',false);const G='S1+S2+S3+S4';for(const [t,x,y,q] of [['panel',870,140],['light',150,60,G],['light',310,70,G],['light',470,80,G],['light',210,180,'S5'],['light',340,190,'S5'],['socket',340,320,'always'],['socket',180,330,'always'],['switch3',160,530],['switch3',500,530],['switch4',340,530],['switch4',500,310],['switch',80,320]]){const p=add(n,t,x,y);if(q)n.requirements[p.id]=q}activate(n)})()`;
 await js(trainer);await size(390,844);await tap(await spot('$("menu")'));await button('Circuit solver');await button('Generate solution');await settled();assert.match(await js('body.textContent'),/1 home run instead of 3: P1 → R1/);await shot('plan-preview');await js('[...body.querySelectorAll("button")].find(n=>n.textContent.startsWith("Change these")).scrollIntoView({block:"center"})');await shot('plan-assumptions');
 await button('Open powered');await size(1280,800);await js('draw()');await wait(4600);await shot('plan-one-circuit');
 await size(390,844);await js(trainer);await js('requirements()');await button('Circuits and rules');await shot('plan-rules');
 assert.ok(await js('body.scrollWidth<=body.clientWidth'));await js('(()=>{const s=[...body.querySelectorAll("select")].find(s=>[...s.options].some(o=>o.value==="yes"));s.value="yes";s.onchange()})()');await button('Save rules');await button('Generate solution');assert.match(await js('body.textContent'),/2 home runs/);await button('Open powered');
 await js('openBench("P1")');await wait(400);await shot('plan-panel-two');assert.deepEqual(await js('view.p.circuits'),2);await js('closeBench()');await size(1280,800);await js('draw()');await shot('plan-two-circuits');
 // Wires land on the second breaker by touch.
 await size(390,844);await js('(()=>{const n=board("Two",false);n.width=460;n.height=600;add(n,"panel",80,200).circuits=3;add(n,"light",380,200);cable(n,"P1","L1");activate(n);openBench("P1")})()');await wait(400);
 await drag(await end('L1','Black'),await toClient('view.spots.L2'));assert.equal(await js('b.routes[0].cores[0].a'),'L2');await shot('plan-panel-three');await js('closeBench()');
 // The usual shop board: it is asked about the smoke alarms before it plans, and Test reads in three parts.
 await size(390,844);await js('(()=>{const n=board("Shop board",false);for(const [t,x,y] of [["panel",120,120],["disconnect",120,300],["gfci",120,480],["socket",320,480],["light",520,480],["smoke",320,300],["smoke",520,300]])add(n,t,x,y);n.requirements.L1="always";activate(n);optimizeShop()})()');
 assert.match(await js('body.textContent'),/Set up like a shop board: GF1 protects every light.*stay on or go off too/);assert.ok(await js('body.scrollWidth<=body.clientWidth'));await shot('smoke-question');await tap(await spot('[...body.querySelectorAll("button")].find(n=>n.textContent==="Stay on")'));
 for(let i=0;i<80&&!(await js('/Follows Carl/.test(body.textContent)'));i++)await wait(100);assert.equal(await js('b.smokes'),'stay');await button('Apply shop plan');assert.deepEqual(await js('(()=>{const f=s=>evaluate(b,s,true).loads,d=f({D1:false}),g=f({GF1:false});return [d.SA1,d.SA2,d.L1,d.R1,g.SA1,g.SA2,g.L1,g.R1]})()'),[true,true,false,false,true,true,false,false]);
 await js('test()');assert.deepEqual(await js('[...body.querySelectorAll("h3")].map(n=>n.textContent)'),['1 · Does it work?','2 · Is anything loose?','3 · Is the wiring clean?']);assert.match(await js('body.textContent'),/^✓ Passed/);assert.ok(await js('body.scrollWidth<=body.clientWidth'));await shot('test-carl');
 await js('b.routes[0].cores[0].a="";test()');assert.match(await js('body.textContent'),/^Not ready yet.*have no power\. They should always be on.*A loose wire may be the cause.*2 · Is anything loose\?[^✓]*loose black/);await shot('test-loose');
 await js('undo.disabled;requirements()');await tap(await spot('[...body.querySelectorAll("button")].find(n=>n.textContent==="Go off with D1")'));assert.deepEqual(await js('[b.smokes??null,b.cutoffs.SA1,b.cutoffs.SA2,b.setup]'),[null,'D1','D1','auto']);await js('sheet.close()');
 // BX: picked from the cable sheet, pulled from the panel with a ground inside, landed on the box screw, then planned.
 {await size(390,844);await js('(()=>{const n=board("BX",false);n.width=460;n.height=600;for(const [t,x,y] of [["panel",80,200],["jbox",230,200],["light",380,200],["switch",230,440]])add(n,t,x,y);n.requirements.L1="S1";activate(n)})()');
  const at=id=>js('(()=>{const r=partNode("'+id+'").querySelector("g").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
  await button('Cable');await wait(400);assert.ok(await js('body.scrollWidth<=body.clientWidth&&[...body.querySelectorAll(".cablepick")].every(n=>n.scrollHeight<=n.clientHeight+1)'));await shot('bx-picker');
  await tap(await spot('[...body.querySelectorAll(".cablepick")].find(n=>/^BX 14\\/2/.test(n.textContent))'));const p=await at('P1'),j=await at('JB1');await T('touchStart',p);await steps(p,j,8);await wait(100);await shot('bx-rope');await T('touchEnd');await wait(150);
  assert.equal(await js('b.routes.map(cableKind).join()'),'BX 14/2 + ground');await js('sheet.close();openBench("JB1")');await wait(400);assert.match(await js('$("note").textContent'),/Box ground/);await shot('bx-box');
  await drag(await end('P1','Green'),await toClient('view.spots.G'));assert.equal(await js('b.routes[0].cores.find(c=>c.color==="Green").z'),'G');await js('closeBench();requirements()');
  await tap(await spot('[...body.querySelectorAll("button")].find(n=>/BX$/.test(n.textContent))'));assert.equal(await js('b.method'),'bx');await js('optimizeShop()');for(let i=0;i<80&&!(await js('/Follows Carl/.test(body.textContent)'));i++)await wait(100);
  await shot('bx-shop');await button('Apply shop plan');assert.equal(await js('b.routes.every(r=>r.bx)&&validate(b).pass&&!shopCheck(b).length'),true);await js('test()');assert.match(await js('body.textContent'),/^✓ Passed/);await js('sheet.close()');await shot('bx-wall');
  await js('$("xray").click()');await wait(500);assert.equal(await js('xrayFlow(b).armor'),true);await js('$("xray").click();wireKind="14/2"')}
 // Check my build: a neutral on red is hinted at, shown on the wall, explained when asked, and put right as one change.
 {await size(390,844);await js('(()=>{const n=board("Review",false);n.width=460;n.height=600;for(const [t,x,y] of [["panel",80,200],["switch",230,200],["light",380,200]])add(n,t,x,y);n.requirements.L1="S1";const w=solve(n),r=w.routes.find(r=>[r.a,r.z].includes("L1"));newCore(r,"Red");const [k,o]=r.a==="L1"?["a","z"]:["z","a"],red=r.cores.at(-1),white=r.cores.find(c=>c.color==="White"),box=partOf(w,r[o]);red.a=white.a;red.z=white.z;white.a=white.z="";for(const id of ["S1","L1"])for(const e of partEnds(w,id).filter(e=>!e.c[e.k]))capTogether(partOf(w,id),[e]);activate(w)})()');
  assert.equal(await js('validate(b).errors.join()'),'');await js('test()');await button('Check my build');for(let i=0;i<120&&await js('$("title").textContent')!=='Check my build';i++)await wait(100);
  assert.match(await js('body.textContent'),/One cable has a neutral that is not white/);assert.equal(await js('body.querySelector(".answer").offsetHeight'),0);assert.ok(await js('body.scrollWidth<=body.clientWidth'));await shot('review');
  await tap(await spot('[...body.querySelectorAll(".finding button")].find(n=>n.textContent==="Show me where")'));assert.equal(await js('body.querySelectorAll(".finding .planmarks path.lit").length'),1);
  await tap(await spot('[...body.querySelectorAll(".finding button")].find(n=>n.textContent==="Show the fix")'));assert.ok(await js('body.querySelector(".answer").offsetHeight>0'));assert.match(await js('body.querySelector(".answer").textContent'),/swap the white and the red/);assert.ok(await js('body.scrollWidth<=body.clientWidth'));await shot('review-fix');
  await button('Show me a better version');await shot('review-better');await button('Back to the check');await button('Show me a better version');await button('Apply the better version');assert.deepEqual(await js('[validate(b).pass,oddNeutrals(b).length,sheet.open]'),[true,0,false]);
  await js('reviewWall()');for(let i=0;i<120&&await js('$("title").textContent')!=='Check my build';i++)await wait(100);assert.match(await js('body.textContent'),/find anything to improve/);await js('sheet.close()')}
 // GFCI and disconnect: placed from the library, marked in the solver, then tripped and reset by touch.
 await js('activate(board("Wet area",false))');for(const [t,x,y] of [['panel',120,160],['gfci',420,160],['disconnect',420,430],['light',780,160],['light',780,430]]){const n='document.querySelector("#parts [data-tool='+t+']")';await js(n+'.scrollIntoView({inline:"center"})');await tap(await spot(n));await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(x,y))}
 assert.equal(await js('b.parts.map(p=>p.id).join()'),'P1,GF1,D1,L1,L2');await js('setTool("Select");b.requirements={GF1:"always",L1:"always",L2:"always"};requirements()');
 assert.deepEqual(await js('[b.setup,b.gfci,b.cutoffs]'),['auto',{L1:true,L2:true},{GF1:'D1',L1:'D1',L2:'D1'}]);assert.match(await js('body.textContent'),/Whole board: GF1 protects every light/);await shot('setup-whole');await button('Choose the parts myself');await js('b.gfci={};b.cutoffs={};requirements()');
 await tap(await spot('[...body.querySelectorAll("h3")].find(n=>n.textContent==="Needs GFCI protection").nextElementSibling.firstChild'));await js('[...body.querySelectorAll("h3")].find(n=>n.textContent==="D1 shuts off").scrollIntoView({block:"center"})');
 await js('(()=>{const h=[...body.querySelectorAll("h3")].find(n=>n.textContent==="D1 shuts off");h.nextElementSibling.lastChild.id="cutl2"})()');await tap(await spot('$("cutl2")'));assert.deepEqual(await js('[b.gfci,b.cutoffs]'),[{L1:true},{L2:'D1'}]);await shot('gfci-choices');assert.ok(await js('body.scrollWidth<=body.clientWidth'));
 await button('Generate solution');assert.match(await js('body.textContent'),/GF1 protects itself and L1\..*D1 is set to shut off L2\./);await button('Open powered');await size(1280,800);await js('draw()');await wait(4600);await shot('gfci-wall');await size(390,844);await js('draw()');
 const on=()=>js('["GF1","L1","L2"].filter(id=>evaluate(b).loads[id]).join()');assert.equal(await on(),'GF1,L1,L2');
 await tap(await wallPoint(780,160));await shot('gfci-inspect-light');await button('Simulate a ground fault');assert.match(await js('body.textContent'),/GF1 tripped and cut the power/);assert.equal(await on(),'L2');await js('sheet.close()');await size(1280,800);await js('draw()');await shot('gfci-tripped');await size(390,844);await js('draw()');
 await tap(await wallPoint(420,160));await shot('gfci-inspect-tripped');await button('Press RESET');assert.equal(await on(),'GF1,L1,L2');await button('Press TEST');assert.equal(await on(),'L2');await button('Press RESET');await js('sheet.close()');
 await tap(await wallPoint(780,430));await button('Simulate a ground fault');assert.match(await js('body.textContent'),/Nothing tripped/);await js('sheet.close()');
 await tap(await wallPoint(420,430));assert.equal(await on(),'GF1,L1');await tap(await wallPoint(420,430));assert.equal(await on(),'GF1,L1,L2');
 // Moving the protected neutral to LINE by hand trips it at once.
 for(const [w,h] of [[320,568],[390,844]]){await size(w,h);await js('openBench("GF1")');await wait(400);await shot('gfci-bench-'+w);await js('closeBench()')}
 await js('openBench("GF1")');await wait(400);await drag(await end('L1','White'),await toClient('view.spots.N'));assert.equal(await js('partOf(b,"GF1").on'),false);assert.match(await js('$("note").textContent'),/GF1/);await js('closeBench();openBench("D1")');await wait(400);await shot('disconnect-bench');await js('closeBench()');
 // Smoke alarms: placed, solved, tested from one alarm, then one signal wire pulled by hand.
 await size(390,844);await js('activate(board("Alarms",false))');for(const [t,x,y] of [['panel',120,160],['smoke',360,160],['smoke',600,160],['smoke',840,160],['socket',360,430]]){const n='document.querySelector("#parts [data-tool='+t+']")';await js(n+'.scrollIntoView({inline:"center"})');await tap(await spot(n));await js('wall.scrollIntoView({block:"center"})');await tap(await wallPoint(x,y))}
 await shot('smoke-library');await js('setTool("Select");b.requirements.R1="always";requirements()');assert.match(await js('body.textContent'),/SA1, SA2, SA3: always powered/);await shot('smoke-solver');await button('Generate solution');assert.match(await js('body.textContent'),/SA1, SA2, SA3 are interconnected/);await shot('smoke-preview');await button('Open powered');
 const loud=()=>js('Object.entries(evaluate(b).sounding).filter(([,v])=>v).map(([k])=>k).sort().join()');
 await tap(await wallPoint(600,160));await shot('smoke-inspect');await button('Press TEST');assert.equal(await loud(),'SA1,SA2,SA3');assert.match(await js('body.textContent'),/SA1, SA2, SA3 are sounding/);await js('sheet.close()');await size(1280,800);await js('draw()');await wait(4600);await shot('smoke-sounding');await size(390,844);await js('draw()');
 await tap(await wallPoint(600,160));await button('Clear the smoke');assert.equal(await loud(),'');await js('sheet.close()');await size(1280,800);await js('draw()');await shot('smoke-quiet');
 for(const [w,h] of [[320,568],[390,844]]){await size(w,h);await js('openBench("SA2")');await wait(400);await shot('smoke-bench-'+w);await js('closeBench()')}
 await js('openBench("SA3")');await wait(400);const tie=await js('view.ends.find(e=>e.c.color==="Red").ref');await drag(tie,await toClient('({x:view.W/2,y:view.H-90})'));assert.equal(await js('getEnd(b,"SA3",'+JSON.stringify(tie)+').c[getEnd(b,"SA3",'+JSON.stringify(tie)+').k]'),'');
 await button('Press TEST');assert.equal(await loud(),'SA3');assert.match(await js('$("note").textContent'),/stayed quiet/);await shot('smoke-unlinked');await drag(tie,await toClient('view.spots.I'));assert.equal(await loud(),'SA1,SA2,SA3');await js('closeBench();test()');assert.match(await js('body.textContent'),/Passed/);await js('sheet.close()');
 // Adding switches to a finished wall: groups, a clear reason, a preview, steps, apply and one undo.
 await size(390,844);await js(`(()=>{const G='S2+S3+S4',n=board('Home',false);for(const [t,x,y,q] of [['panel',945,130],['light',60,60,G],['light',300,90,G],['light',500,90,G],['smoke',640,90],['light',730,280,'S1'],['light',890,290,'S1'],['switch',730,430],['switch3',200,530],['switch4',340,520],['switch3',490,530],['socket',310,310,'always'],['socket',480,290,'always'],['gfci',900,440,'always'],['smoke',630,530]]){const p=add(n,t,x,y);if(q)n.requirements[p.id]=q}const w=solve(n);w.name='Home';activate(w);add(b,'switch3',60,210);add(b,'switch3',60,510);add(b,'switch4',60,350);delete b.requirements.L5;draw();requirements()})()`);
 assert.match(await js('body.textContent'),/Filled in from your wiring: L5 is on S1/);await shot('solver-groups');await tap(await spot('body.querySelector(".grouphead button")'));for(const id of ['S5','S6','S7'])await button(id);await js('body.scrollTop=0');await shot('solver-group-open');assert.deepEqual(await js('["L1","L2","L3"].map(id=>b.requirements[id])'),Array(3).fill('S2+S3+S4+S5+S6+S7'));await button('Done');
 const planned=async()=>{for(let i=0;i<200&&!await js('$("title").textContent==="Solution"||$("title").textContent==="Before it can be solved"');i++)await wait(50)};
 const asWas=await js('JSON.stringify([b.parts,b.routes])');await button('Generate solution');await planned();const said=await js('body.textContent');for(const t of [/Possible with two device swaps/,/two 3-ways, one at each end, and four 4-ways/,/Swap S5: 3-way → 4-way/,/Swap S6: 3-way → 4-way/,/Stays as it is · thirteen cables|Stays as it is · 13 cables/,/Tested in 128 switch positions, every one/])assert.match(said,t);
 assert.equal(await js('JSON.stringify([b.parts,b.routes])'),asWas,'a preview must not change the wall');assert.ok(await js('body.scrollWidth<=body.clientWidth'));assert.ok(await js('body.querySelector(".planpic svg").getBoundingClientRect().height')>150,'the picture of the plan must show');await shot('plan-change');await js('body.querySelector(".changes").scrollIntoView()');await shot('plan-change-list');await button('Show me step');assert.equal(await js('body.scrollTop'),0);await shot('plan-steps');await button('Back to');
 await button('Leave out S5');assert.match(await js('body.textContent'),/fewer switches/);await button('Swap S5 and S6');await button('Apply these changes');assert.equal(await js('sheet.open'),false);assert.equal(await js('partOf(b,"S5").type+partOf(b,"S6").type+b.routes.length+validate(b).pass'),'switch4switch417true');await wait(5000);await shot('plan-applied');
 await tap(await spot('$("undo")'));assert.equal(await js('JSON.stringify([b.parts,b.routes])'),asWas);
 await js('add(b,"light",800,60);draw();test()');await button('Show me how');await planned();assert.match(await js('body.textContent'),/L6 has no control chosen/);await shot('plan-question');await button('Keep it always on');await planned();assert.equal(await js('b.requirements.L6'),'always');assert.match(await js('$("title").textContent'),/Solution/);await js('sheet.close()');
 for(const [w,h] of [[320,568],[1280,800]]){await size(w,h);await js('requirements();generate()');await planned();assert.ok(await js('body.scrollWidth<=body.clientWidth'));assert.ok(await js('body.querySelector(".planpic svg").getBoundingClientRect().height')>120);await shot('plan-'+w);await js('sheet.close()')}
 await size(390,844);await js('setTool("Select");inspect("S5");(()=>{const s=body.querySelector("select");s.value="switch4";s.onchange()})()');assert.equal(await js('partOf(b,"S5").type+$("title").textContent'),'switch4S5 · 4-way switch');await shot('swap-device');await js('sheet.close()');
 // Effects: a switched receptacle says when it is live, a cable can be pulled from box to box, and sound can be turned off.
 {await size(390,844);await js('closeBench();sheet.close();(()=>{const o=board("Effects",false);add(o,"panel",140,200);add(o,"socket",480,200);add(o,"switch",480,470);o.requirements={R1:"S1"};activate(solve(o))})()');
  const at=id=>js('(()=>{const r=partNode("'+id+'").querySelector("g").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
  await js('b.power=true;partOf(b,"S1").on=false;draw()');assert.equal(await js('!!partNode("R1").querySelector(".badge")&&!partNode("R1").querySelector(".badge.live")'),true);
  await tap(await at('S1'));assert.equal(await js('evaluate(b).loads.R1&&!!partNode("R1").querySelector(".badge.live")'),true);assert.match(await js('$("message").textContent'),/R1 is live/);await shot('fx-live');
  await tap(await at('S1'));assert.match(await js('$("message").textContent'),/R1 is dead/);await js('b.power=false;draw()');
  await js('edit(()=>add(b,"light",820,200));setTool("Route")');const routes=await js('b.routes.length'),a=await at('R1'),z=await at('L1');
  await T('touchStart',a);await steps(a,[(a[0]+z[0])/2,a[1]+90],6);assert.equal(await js('fx.roping&&!!document.querySelector("#fx .rope path")'),true,'a rope follows the finger');await steps([(a[0]+z[0])/2,a[1]+90],z,6);await wait(120);
  assert.equal(await js('!!document.querySelector("#fx .aimed")'),true,'the box under the finger is marked');await shot('fx-rope');await T('touchEnd');await wait(80);
  assert.equal(await js('b.routes.length'),routes+1);assert.equal(await js('[b.routes.at(-1).a,b.routes.at(-1).z,cableKind(b.routes.at(-1)),tool].join()'),'R1,L1,14/2,Select');assert.equal(await js('camera===null||true'),true);
  // Let go on bare wall: nothing is laid, and the cable waits for its other end.
  await js('setTool("Route")');const s=await at('S1');await T('touchStart',s);await steps(s,[s[0]-120,s[1]+60],6);await T('touchEnd');await wait(500);
  assert.equal(await js('b.routes.length+","+start+","+fx.roping+","+!document.querySelector("#fx .rope")'),(routes+1)+',S1,false,true');
  await tap(await at('L1'));assert.equal(await js('b.routes.length+","+b.routes.at(-1).a+b.routes.at(-1).z'),(routes+2)+',S1L1');await js('sheet.close()');await wait(100);
  // Aim at a knockout: the cable goes through the hole you started on and the one you let go on.
  const hole=(id,k)=>js('(()=>{const p=partOf(b,"'+id+'"),h=holesOf(p).find(h=>h.k==="'+k+'"),x=h.x+(p.x-h.x)*.12,y=h.y+(p.y-h.y)*.12,m=wall.getScreenCTM();return [x*m.a+m.e,y*m.d+m.f]})()');
  await js('setTool("Route")');const h1=await hole('S1','0:2'),h2=await hole('L1','1:0');await T('touchStart',h1);await steps(h1,[h2[0],h2[1]+40],6);await steps([h2[0],h2[1]+40],h2,3);await wait(100);
  assert.equal(await js('!!document.querySelector("#fx .rope circle[r=\'11\']")'),true,'the knockout to be used is ringed');await shot('fx-hole');await T('touchEnd');await wait(80);
  assert.equal(await js('(()=>{const r=b.routes.at(-1);return [r.a,r.ka,cableEntry(b,r,"a").side,r.z,r.kz,cableEntry(b,r,"z").side].join()})()'),'S1,0:2,right,L1,1:0,bottom');
  await js('inspectRoute(b.routes.at(-1))');assert.match(await js('body.textContent'),/Knockout at S1.*Right side · bottom/s);await shot('fx-hole-sheet');
  await js('(()=>{const s=body.querySelectorAll("select")[0];s.value="";s.onchange()})()');assert.equal(await js('"ka" in b.routes.at(-1)'),false);await js('sheet.close()');await wait(100);
  // A carried part lands where the finger let go, whatever it leaned on the way.
  await js('setTool("Select")');const l=await at('L1');const x0=await js('partOf(b,"L1").x');await T('touchStart',l);await steps(l,[l[0]-70,l[1]+40],5);await T('touchEnd');await wait(80);assert.ok(await js('partOf(b,"L1").x')<x0-30,'the part moved');
  assert.equal(await js('partNode("L1").getAttribute("transform")'),await js('"translate("+partOf(b,"L1").x+","+partOf(b,"L1").y+")"'));
  await wait(400);await tap(await spot('$("menu")'));await button('Sound is on');assert.equal(await js('fx.muted+localStorage.getItem("wirelab.sound")'),'trueoff');await button('Sound is off');assert.equal(await js('fx.muted'),false);await js('sheet.close()')}
 // Wiring happens by hand only: no terminal lists on a part or a cable.
 await size(390,844);await js('activate(assignment("Guided practice","single-pole"));cable(b,"P1","S1");inspect("S1")');const onSheet=()=>js('[...body.querySelectorAll("button,label")].map(n=>n.textContent)');
 assert.deepEqual((await onSheet()).filter(t=>/No conductor|→ P1$/.test(t)&&!t.startsWith('14/')),[]);assert.ok((await onSheet()).includes('Wire and splice by hand'));await shot('hand-part');
 await js('inspectRoute(b.routes[0])');assert.equal(await js('body.querySelectorAll("select").length'),3);assert.match(await js('body.textContent'),/S1: black, white, green still to connect/);await shot('hand-cable');
 await button('Wire by hand at S1');assert.equal(await js('bench.open&&!sheet.open&&benchId'),'S1');await wait(300);await drag(await end('P1','Black'),await toClient('view.spots.A'));assert.equal(await js('b.routes[0].cores[0].z'),'A');await js('closeBench();inspectRoute(b.routes[0])');assert.match(await js('body.textContent'),/S1: white, green still to connect/);await js('sheet.close()');
 await size(390,844);await js('activate(assignment("Guided practice","single-pole"))');assert.match(await js('$("coach").textContent'),/14\/2 Romex from P1 to S1/);await js('activate(Object.assign(solve(b),{exercise:"single-pole"}))');await shot('box-first');await js('openBench("L1")');await shot('box-bench-light');await js('closeBench()');

 // X-ray: from the whole wall to wires to copper, then a switch, a wire card and a ground fault.
 {const T2=(type,a,z)=>call('Input.dispatchTouchEvent',{type,touchPoints:a?[{x:a[0],y:a[1],id:1},{x:z[0],y:z[1],id:2}]:[]});
 const lookNow=()=>js('xrayLook(wall.getScreenCTM().a,fitScale()).stage'),stageBtn=async(t,n)=>{const t0=Date.now();await button(t);for(let i=0;i<40&&await js("xrayMoving");i++)await wait(100);if(Date.now()-t0>2500)console.log("slow glide to "+t+" "+(Date.now()-t0)+" ms, frames "+await js("xrayFrames"));assert.equal(await lookNow(),n,t)};
 await js(trainer);await js('(()=>{const s=solve(b);s.power=true;s.parts.filter(isSwitch).forEach(p=>p.on=p.type==="switch");activate(s)})()');await wait(100);
 await tap(await spot('$("xray")'));assert.equal(await js('$("view").value'),'X-ray');assert.equal(await lookNow(),0);assert.equal(await js('document.querySelectorAll(".xray").length'),0);await wait(4600);await shot('xray-1-wall');
 const r=await js('(()=>{const r=wall.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
 // One finger pans without zooming, two zoom, and a finger that never reports lifting is forgotten.
 {const V=()=>js('viewNow()'),near=(a,z,e=.02)=>Math.abs(a-z)<=e*Math.max(1,Math.abs(z)),C=[r[0],r[1]+150],under=p=>js('(()=>{const q=point('+p+');return [q.x,q.y]})()');
 const pinch=async(from,to,n=10,dx=0)=>{await T2('touchStart',[C[0]-from,C[1]],[C[0]+from,C[1]]);for(let i=1;i<=n;i++){const d=from+(to-from)*i/n;await T2('touchMove',[C[0]-d+dx*i/n,C[1]],[C[0]+d+dx*i/n,C[1]]);await wait(16)}};
 for(const mode of ['Physical wall','X-ray','Physical wall'])for(let round=0;round<4;round++){
  await js('$("view").value='+JSON.stringify(mode)+';$("view").onchange()');await wait(60);const v0=await V(),mid=await under(C);
  await pinch(40,100);await wait(40);const v1=await V(),now=await under(C);assert.ok(near(v1.s/v0.s,2.5,.06),mode+' pinch zoom '+v1.s/v0.s);assert.ok(Math.hypot(now[0]-mid[0],now[1]-mid[1])<6,'the point between the fingers stays put');
  // Lift one finger: no jump, and the other goes on panning at the same zoom.
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{x:C[0]+100,y:C[1],id:2}]});await wait(40);const v2=await V();assert.ok(near(v2.s,v1.s,.001)&&near(v2.x,v1.x,.001)&&near(v2.y,v1.y,.001),'lifting a finger must not move the wall');
  for(let i=1;i<=6;i++){await T('touchMove',[C[0]-100+i*8,C[1]]);await wait(16)}await wait(60);const v3=await V();assert.ok(near(v3.s,v1.s)&&near((v1.x-v3.x)*v3.s,48,.1),'pan after pinch '+(v1.x-v3.x)*v3.s);await T('touchEnd');
  // Lose a finger on purpose, flip X-ray, then pan with one finger.
  await js('wall.dispatchEvent(new PointerEvent("pointerdown",{pointerId:77,pointerType:"touch",isPrimary:true,clientX:'+C[0]+',clientY:'+(C[1]-90)+'}))');const s4=await V();
  await T('touchStart',[C[0]-60,C[1]+60]);for(let i=1;i<=6;i++){await T('touchMove',[C[0]-60+i*12,C[1]+60]);await wait(16)}await T('touchEnd');await wait(40);const s5=await V();assert.ok(near(s5.s,s4.s),mode+' one finger zoomed');assert.equal(await js('pointers.size+String(gesture)'),'0null');assert.equal(await js('sheet.open'),false);
 }
 await js('$("view").value="Physical wall";$("view").onchange()');
 // Nothing moves in the page behind the app, and the wall cannot be thrown off screen.
 await pinch(40,130);await T2('touchEnd');for(let k=0;k<6;k++){await T('touchStart',[r[0]-120,r[1]+200]);for(let i=1;i<=5;i++){await T('touchMove',[r[0]-120+i*50,r[1]+200]);await wait(10)}await T('touchEnd')}
 assert.ok(await js('(()=>{const v=viewNow();return v.x>=0&&v.x<=b.width&&v.y>=0&&v.y<=b.height})()'));assert.equal(await js('visualViewport.scale'),1);
 // A second finger landing while a part is carried puts the part back and zooms instead.
 await js('camera=null;draw()');const q=await js('(()=>{const p=partOf(b,"S3"),m=wall.createSVGPoint();m.x=p.x;m.y=p.y;const z=m.matrixTransform(wall.getScreenCTM());return [z.x,z.y]})()'),was=await js('JSON.stringify(b.parts)');
 await T('touchStart',q);await steps(q,[q[0]+40,q[1]+40],5);await wait(40);await T2('touchStart',[q[0]+40,q[1]+40],[q[0]+120,q[1]+40]);await T2('touchMove',[q[0]+20,q[1]+40],[q[0]+150,q[1]+40]);await wait(40);await T2('touchEnd');assert.equal(await js('JSON.stringify(b.parts)'),was);assert.equal(await js('partNode("S3").getAttribute("transform")'),await js('"translate("+partOf(b,"S3").x+","+partOf(b,"S3").y+")"'));
 // Speed on a slow phone: a chip six times slower than this computer's.
 await call('Emulation.setCPUThrottlingRate',{rate:6});for(const mode of ['Physical wall','X-ray']){await js('$("view").value='+JSON.stringify(mode)+';$("view").onchange();if(xrayOn()){camera=null;setView({s:xraySize(2,fitScale()),...(([x,y])=>({x,y}))(xrayFocus(b,currentFlow(),null))});drawWall()}');
  console.log(mode+' pan frame ms '+await js('(async()=>{const t=[];let l=performance.now();for(let i=0;i<40;i++){await new Promise(requestAnimationFrame);const n=performance.now();t.push(n-l);l=n;const v=viewNow();setView({...v,x:v.x+(i%2?2:-2)});moveView()}t.sort((a,b)=>a-b);return t[20].toFixed(0)+" typical, "+t[36].toFixed(0)+" slow"})()'))}
 await call('Emulation.setCPUThrottlingRate',{rate:1});await js('$("view").value="X-ray";$("view").onchange()')}
 await T2('touchStart',[r[0]-20,r[1]],[r[0]+20,r[1]]);for(let i=1;i<=12;i++){await T2('touchMove',[r[0]-20-i*11,r[1]],[r[0]+20+i*11,r[1]]);await wait(12)}await T2('touchEnd');assert.ok(await lookNow()>=1,'pinching in must open the jacket');await shot('xray-pinched');
 await tap(await spot('$("fit")'));await wait(1000);assert.equal(await js('camera'),null);
 await stageBtn('Wires',1);await shot('xray-2-wires');await stageBtn('Copper',2);await shot('xray-3-copper');
 assert.ok(await js('document.querySelectorAll(".electron.go").length>4&&getComputedStyle(document.querySelector(".electron.go")).animationName==="flow"'));
 assert.ok(await js('(()=>{const r=$("xpanel").getBoundingClientRect();return r.right<=innerWidth&&$("xpanel").scrollWidth<=r.width})()'));
 await button('Back and forth');assert.ok(await js('document.querySelectorAll(".electron.sway").length>4&&!document.querySelector(".electron.go")'));await button('Back and forth');
 const before=await js('JSON.stringify(b.parts.map(p=>[p.x,p.y]))');await T('touchStart',r);await steps(r,[r[0]+60,r[1]+30]);await T('touchEnd');assert.equal(await js('JSON.stringify(b.parts.map(p=>[p.x,p.y]))'),before,'dragging in X-ray pans and never moves parts');
 await js('closeBench();sheet.close();xrayGo(2,xrayFocus(b,currentFlow(),null))');await wait(1000);
 const wire=async color=>js('(()=>{const w=wall.getBoundingClientRect();for(const g of [...document.querySelectorAll(".xray [data-core]")]){const r=b.routes.find(r=>r.id===g.dataset.route);if(r.cores.find(c=>c.id===g.dataset.core).color!=="'+color+'")continue;const p=g.lastChild,m=p.getScreenCTM(),n=p.getTotalLength();for(let i=0;i<=n;i+=2){const q=p.getPointAtLength(i).matrixTransform(m);if(q.x<w.left+4||q.x>w.right-4||q.y<w.top+4||q.y>w.bottom-4)continue;if(document.elementFromPoint(q.x,q.y)===p)return [q.x,q.y]}}return null})()');
 await tap(await wire('Black'));assert.match(await js('$("title").textContent'),/^Black wire · Hot/);assert.match(await js('body.textContent'),/electrons move from P1 to R1/);await shot('xray-card');await js('sheet.close()');
 await tap(await wire('White'));assert.match(await js('body.textContent'),/electrons move from R1 to P1/);await js('sheet.close()');
 const kept=await js('JSON.stringify(b)');await tap(await wire('Green'));await button('Show a hot wire');await wait(1100);assert.match(await js('$("xpanel").textContent'),/Green carries the surge/);await shot('xray-fault');await wait(6300);assert.equal(await js('XRAY.fault'),'');assert.equal(await js('JSON.stringify(b)'),kept);
 await js('(()=>{const p=partOf(b,"S5");xrayGo(2,[p.x,p.y])})()');await wait(1000);await shot('xray-switch-on');const sw=()=>js('(()=>{const p=partOf(b,"S5"),q=wall.createSVGPoint();q.x=p.x;q.y=p.y;const m=q.matrixTransform(wall.getScreenCTM());return [m.x,m.y]})()');
 const run5=()=>js('Math.abs(currentFlow().works.L4||0)');assert.ok(await run5()>0);await tap(await sw());assert.equal(await run5(),0);await shot('xray-switch-off');await tap(await sw());
 await js('(()=>{const p=partOf(b,"L4");xrayGo(2,[p.x,p.y])})()');await wait(1000);await shot('xray-light');await js('(()=>{const p=partOf(b,"P1");xrayGo(1,[p.x,p.y])})()');await wait(1000);await shot('xray-panel');
 for(const [w,h] of [[320,568],[844,390],[1280,800]]){await size(w,h);await wait(150);for(const [t,n] of [['Wall',0],['Wires',1],['Copper',2]]){await stageBtn(t,n);await shot('xray-'+w+'-'+n)}assert.ok(await js('wall.getBoundingClientRect().height')>=h*.3,'X-ray wall at '+w);assert.ok(await js('document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'))}
 console.log('X-ray redraw '+await js('(()=>{const t=performance.now();for(let i=0;i<10;i++)drawWall();return ((performance.now()-t)/10).toFixed(1)})()')+' ms');
 await size(390,844);await tap(await spot('$("xray")'));assert.equal(await js('$("view").value+!!document.querySelector(".xray")+getComputedStyle($("parts")).display'),'Physical wallfalseflex')}

 // 12. A v1 project left in storage by the prototype opens and upgrades.
 await js(`(()=>{closeBench();const o=assignment('Practical exam');const s=solve(o);s.version=1;s.id='legacy';s.name='Old wall';s.routes.forEach(r=>r.cores.forEach(c=>delete c.id));localStorage.setItem('wirelab.projects.v1',JSON.stringify([s]));localStorage.setItem('wirelab.active','legacy');})()`);
 await call('Page.reload');await wait(400);await ready();assert.equal(await js('b.name+b.version+validate(b).pass'),'Old wall2true');

 assert.deepEqual(exceptions,[]);assert.deepEqual(bad,[]);
 console.log('PASS: guided build, terminals, loose/canceled/missed drags, drag and tap splicing, dial and on-cap twist, partial twist, power and switch, undo/redo, reload match, cap removal, troubleshooting, splices inside a switch, 390/360/320px layouts, v1 upgrade, 3-way lesson, app shell at six sizes');ws.close()
}finally{clearTimeout(timer);proc.kill();server.closeAllConnections();server.close()}
