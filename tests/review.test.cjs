// Check my build: what it finds on a board that works, and that the better version it offers is tested and keeps the job.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify((()=>{'+s+'})())'));
for(const f of ['model','junction','runs','engine','solver','planner','shop','review'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Review',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const land=(r,ends)=>{for(const c of r.cores)[c.a,c.z]=ends[c.color];return r},capAll=(b,id,colors)=>{const e=partEnds(b,id).filter(e=>colors.includes(e.c.color)&&!e.c[e.k]);if(e.length)capTogether(partOf(b,id),e)};
 // Panel to switch to light. The neutral can ride along, be on red, or go home in a cable of its own.
 const light=how=>{const b=place([['panel',100,200],['switch',350,200],['light',600,how==='step'?210:200,'S1']]);
  land(cable(b,'P1','S1',[],'14/2'),{Black:['L','A'],White:[how==='apart'?'':'N',''],Green:['G','G']});
  if(how==='red'){land(cable(b,'S1','L1',[],'14/3'),{Black:['B','L'],Red:['','N'],White:['',''],Green:['G','G']});capAll(b,'S1',['Red']);
   const [r0,r1]=b.routes,s=partOf(b,'S1').splices[0],w=r0.cores.find(c=>c.color==='White');w.z=s.id;delete s.spare;s.cap='yellow';for(const id of ['S1','L1'])capAll(b,id,['White'])}
  else{land(cable(b,'S1','L1',[],'14/2'),{Black:['B','L'],White:['',how==='apart'?'':'N'],Green:['G','G']});capAll(b,'S1',['White'])}
  if(how==='apart'){for(const id of ['P1','L1'])for(const e of partEnds(b,id).filter(e=>!e.c[e.k]))capTogether(partOf(b,id),[e]);const r=cable(b,'P1','L1',[[100,400],[600,400]],'14/2');land(r,{Black:['',''],White:['N','N'],Green:['G','G']});for(const id of ['P1','L1'])capAll(b,id,['Black'])}
  return b};
 const codes=r=>r.findings.map(x=>x.level+' '+x.code);`);

test('A clean board has nothing to improve, and is told what is right',()=>{
 const r=json(`const b=light(),was=JSON.stringify(b),r=reviewBuild(b);return {pass:r.test.pass,why:r.test.errors,codes:codes(r),better:!!r.better,good:r.good,same:was===JSON.stringify(b)}`);
 assert.ok(r.pass,r.why.join());assert.deepEqual(r.codes,[]);assert.equal(r.better,false);assert.ok(r.same);assert.ok(r.good.includes('Every neutral is white.'));assert.ok(r.good.includes('Every hot and its neutral stay in the same cables.'))});

test('A neutral on red is pointed out, and the better version has it on white',()=>{
 const r=json(`const b=light('red'),r=reviewBuild(b),x=r.findings.find(x=>x.code==='neutral');return {pass:r.test.pass,why:r.test.errors,level:x?.level,fix:x?.fix,after:oddNeutrals(r.better.w).length,ok:r.better.test.pass}`);
 assert.ok(r.pass,r.why.join());assert.equal(r.level,'habit');assert.match(r.fix,/S1 → L1: swap the white and the red/);assert.equal(r.after,0);assert.ok(r.ok)});

test('Swapping a neutral to white changes no connection',()=>{
 const r=json(`const b=light('red'),w=whiteNeutrals(clone(b)),nets=x=>netsOf(x).map(n=>n.kind+n.terms.map(String).sort()).sort();return {a:nets(b),z:nets(w),pass:validate(w).pass,cables:w.routes.map(cableKind)}`);
 assert.deepEqual(r.a,r.z);assert.ok(r.pass);assert.deepEqual(r.cables,['14/2','14/3'])});

test('A hot and neutral in different cables are followed, and a layout that keeps them together is found',()=>{
 const r=json(`const b=light('apart'),r=reviewBuild(b),x=r.findings.find(x=>x.code==='split');return {pass:r.test.pass,why:r.test.errors,level:x?.level,title:x?.title,fix:x?.fix,hot:x?.hot.length,back:x?.back.length,left:splitPaths(r.better.w).length,ok:r.better.test.pass,cables:r.better.w.routes.length,size:codes(r)}`);
 assert.ok(r.pass,r.why.join());assert.equal(r.level,'habit');assert.equal(r.hot,2);assert.equal(r.back,1);assert.match(r.fix,/the hot goes P1 → S1 → L1, but the neutral comes back L1 → P1/);assert.equal(r.left,0);assert.ok(r.ok);assert.equal(r.cables,2)});

test('A split with no better layout is only something to ask about',()=>{
 const r=json(`const r=reviewBuild(light('apart'),null),x=r.findings.find(x=>x.code==='split');return [x.level,x.fix]`);assert.equal(r[0],'ask');assert.match(r[1],/No layout tried here avoids it/)});

test('Boxes that are nearly in line are pointed out',()=>{
 const r=json(`const x=reviewBuild(light('step')).findings.find(x=>x.code==='line');return [x?.level,x?.title,x?.fix]`);assert.deepEqual(r.slice(0,2),['clean','S1 and L1 are almost in line']);assert.match(r[2],/same height/)});

test('A broken shop rule comes first, and a board that fails gets no tips',()=>{
 const r=json(`const b=light();b.routes[1].cores[0].z='';const bad=reviewBuild(b);const w=place([['panel',100,200],['light',350,200,'always'],['light',600,200,'always']]);for(const id of ['L1','L2'])land(cable(w,'P1',id,id==='L2'?[[100,400],[600,400]]:[],'14/2'),{Black:['L','L'],White:['N','N'],Green:['G','G']});const m=reviewBuild(w);return {bad:[bad.test.pass,bad.findings.length,!!bad.better],first:codes(m)[0],why:m.test.errors}`);
 assert.deepEqual(r.bad,[false,0,false]);assert.equal(r.first,'must around',r.why.join())});

test('The better version keeps every load on its own switches, in BX and Romex',()=>{
 for(const method of ['romex','bx']){const r=json(`const b=place([['panel',100,100],['disconnect',300,100],['gfci',500,100],['socket',700,100],['switch3',300,300],['switch4',500,300],['switch3',700,300],['light',400,480,'S1+S2+S3'],['light',620,480,'S1+S2+S3']]);b.method='${method}';const w=solve(b),r=reviewBuild(w,betterBuild(w,3000)),x=r.better;return {pass:r.test.pass,better:!!x,ok:!x||(x.test.pass&&JSON.stringify(x.w.requirements)===JSON.stringify(w.requirements)&&x.w.routes.every(q=>!!q.bx===('${method}'==='bx'))&&scoreLess(buildScore(x.w),buildScore(w))),loads:!x||(checkFile(clone(x.w)),true)}`);
  assert.ok(r.pass);assert.ok(r.ok);assert.ok(r.loads)}});

test('Lining a plan up with the wall keeps its paths, even when reconcile hands back fresh cables',()=>{
 const r=json(`const was=reconcile;try{reconcile=(old,w)=>{w.routes=clone(w.routes);const r=w.routes[0];[r.a,r.z]=[r.z,r.a]};const w=light();Object.assign(w.routes[0],{bends:[[200,100],[300,100]],ka:'0:0',kz:'2:1'});alignPlan(light(),w);return w.routes.map(r=>[r.bends,r.ka,r.kz,'path' in r])}finally{reconcile=was}`);
 assert.deepEqual(r[0],[[[300,100],[200,100]],'2:1','0:0',false]);assert.equal(r[1][3],false)});
