// BX, the shop's armored cable. No ground wire inside, except in cable that brings power in from the panel or a disconnect.
// The armor joins the boxes, and each device is grounded to its box.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify((()=>{'+s+'})())'));
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list,method='bx'){const b=board('BX',false);if(method)b.method=method;for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const land=(r,ends)=>{for(const c of r.cores)[c.a,c.z]=ends[c.color];return r};
 // Panel to switch to light, by hand.
 const hand=(feed='BX 14/2 + ground',leg='BX 14/2')=>{const b=place([['panel',100,200],['switch',350,200],['light',600,200,'S1']],'');land(cable(b,'P1','S1',[],feed),{Black:['L','A'],White:['N',''],Green:['G','G']});land(cable(b,'S1','L1',[],leg),{Black:['B','L'],White:['','N'],Green:['G','G']});
  capTogether(partOf(b,'S1'),partEnds(b,'S1').filter(e=>e.c.color==='White'));return b};
 const fine=w=>{checkFile(clone(w));const t=validate(w);return {pass:t.pass,why:[...t.errors,...checkRules(w,t.circuits)],kinds:[...new Set(w.routes.map(cableKind))].sort(),all:w.routes.every(r=>r.bx),
  grounded:w.routes.every(r=>bringsPower(w,r.a,r.z)===r.cores.some(c=>c.color==='Green')),loose:w.parts.flatMap(p=>partEnds(w,p.id)).filter(e=>!e.c[e.k]).length}};`);
const shop=[['panel',100,100],['disconnect',300,100],['gfci',500,100],['socket',700,100],['switch3',300,300],['switch4',500,300],['switch3',700,300],['light',400,480,'S1+S2+S3'],['light',620,480,'S1+S2+S3']];

test('BX is named from its wires and is told apart from Romex',()=>{
 assert.deepEqual(json(`const b=place([['panel',100,200],['light',400,200]]);return ['14/2','14/3','BX 14/2','BX 14/3','BX 14/4','BX 14/2 + ground','BX 14/4 + ground'].map(k=>cableKind(cable(b,'P1','L1',[],k)))`),['14/2','14/3','BX 14/2','BX 14/3','BX 14/4','BX 14/2 + ground','BX 14/4 + ground']);
 assert.deepEqual(json(`return CABLES['BX 14/4']`),['Black','Red','White','Blue'])});

test('The armor grounds the next box, and power has to come in with a ground inside',()=>{
 assert.deepEqual(json(`return validate(hand()).errors`),[]);
 const bare=json(`return validate(hand('BX 14/2')).errors`);assert.equal(bare.length,1);assert.match(bare[0],/P1 → S1 · needs a ground wire inside/);
 // The same wires in Romex, with no ground, leave the light open.
 assert.ok(json(`const b=hand();b.routes[1].bx=undefined;return validate(b).errors`).some(m=>/L1 · open equipment ground/.test(m)));
 // A ground left loose at the panel leaves every box beyond it open.
 assert.ok(json(`const b=hand();b.routes[0].cores.find(c=>c.color==='Green').a='';return validate(b).errors`).length)});

test('A cable on the load side of a disconnect needs a ground inside too',()=>{
 const r=json(`const b=place([['panel',100,200],['disconnect',350,200],['light',600,200,'always']]);return [kindFor(b,'P1','D1','14/2'),kindFor(b,'D1','L1','14/2'),kindFor(b,'L1','L1','14/3')]`);
 assert.deepEqual(r,['BX 14/2 + ground','BX 14/2 + ground','BX 14/3'])});

test('A junction box has a ground screw once BX runs to it, and passes ground on',()=>{
 const r=json(`const b=place([['panel',100,200],['jbox',350,200],['light',600,200,'always']],'');const f=cable(b,'P1','JB1',[],'BX 14/2 + ground'),l=cable(b,'JB1','L1',[],'BX 14/2'),J=partOf(b,'JB1');
  for(const c of f.cores)c.a={Black:'L',White:'N',Green:'G'}[c.color];for(const c of l.cores)c.z={Black:'L',White:'N'}[c.color];
  for(const x of ['Black','White'])capTogether(J,partEnds(b,'JB1').filter(e=>e.c.color===x));const before=validate(b).errors;attachEnd(b,'JB1',partEnds(b,'JB1').find(e=>e.c.color==='Green').ref,'G');checkFile(clone(b));return {posts:postsOf(J),before,after:validate(b).errors}`);
 assert.deepEqual(r.posts,['G']);assert.ok(r.before.length);assert.deepEqual(r.after,[]);
 assert.deepEqual(json(`return postsOf(partOf(place([['jbox',100,100]]),'JB1'))`),[])});

test('A hot wire touching a BX box shorts to the panel through the armor',()=>{
 assert.equal(json(`const b=hand();return evaluate(b,{S1:true},true).loads.L1`),true);
 assert.ok(json(`const b=hand();const l=b.routes[1].cores.find(c=>c.color==='Black');l.z='G';return validate(b).errors`).some(m=>/line short to ground/.test(m)))});

test('The solver wires a whole board in BX, with grounds only where power comes in',()=>{
 const r=json(`const b=place(${JSON.stringify(shop)});boardSetup(b);return fine(solve(b))`);
 assert.deepEqual(r.why,[]);assert.ok(r.pass&&r.all&&r.grounded);assert.equal(r.loose,0);assert.ok(r.kinds.includes('BX 14/3'))});

test('The shop plan in BX keeps every shop rule, wastes no wire and uses no more cables than Romex',()=>{
 const r=json(`const go=m=>{const b=place(${JSON.stringify(shop)},m);boardSetup(b);const r=shopPlan(b);return {...fine(r.w),left:r.problems.map(x=>x.text),spare:wallSpares(r.w),n:r.w.routes.length}};return {bx:go('bx'),romex:go('romex')}`);
 for(const m of ['bx','romex']){assert.deepEqual(r[m].why,[],m);assert.deepEqual(r[m].left,[],m);assert.equal(r[m].spare,0,m)}
 assert.ok(r.bx.all&&r.bx.grounded);assert.ok(r.bx.n<=r.romex.n,r.bx.n+' BX, '+r.romex.n+' Romex')});

test('One 14/4 carries two travelers, a hot and a neutral, with the travelers on red and blue',()=>{
 const r=json(`const T=t=>({kind:'hot',id:t,terms:[['S1',t],['S2',t]]}),list=[{kind:'neutral',id:'n',terms:[]},{kind:'hot',id:'h',terms:[]},T('T1'),T('T2')];return [shopFits(list,4),shopFits(list,3),shopKind(list),shopSpares(list)]`);
 assert.deepEqual(r,[true,false,'14/4',0]);
 const w=json(`const b=place([['panel',100,300],['switch3',300,300],['switch3',500,300],['light',700,300,'S1+S2'],['socket',900,300,'always']]),r=shopPlan(b),f=r.w.routes.find(x=>cableSize(cableKind(x))==='14/4');return {why:fine(r.w).why,left:r.problems.length,at:f&&Object.fromEntries(f.cores.map(c=>[c.color,[c.a,c.z]]))}`);
 assert.deepEqual(w.why,[]);assert.equal(w.left,0);assert.ok(w.at,'a 14/4 is used');assert.deepEqual([w.at.Red[0][0],w.at.Blue[0][0]],['T','T'])});

test('Choosing BX for a wall wired in Romex rewires it, and a wall wired in BX stays BX',()=>{
 const r=json(`const list=[['panel',100,200],['switch',350,200],['light',600,200,'S1']],b=solve(place(list,'romex'));b.method='bx';const s=shopPlan(b),p=planWork(b).plans[0],c=solve(place(list));delete c.method;add(c,'light',800,200);c.requirements.L2='S1';const q=planWork(c).plans[0];
  return {shop:fine(s.w),plan:fine(p.w),same:!!s.same,add:fine(q.w),kept:q.kept.length,added:q.added.length}`);
 assert.equal(r.same,false);for(const k of ['shop','plan','add']){assert.deepEqual(r[k].why,[],k);assert.ok(r[k].all,k)}assert.deepEqual([r.kept,r.added],[2,1])});

test('Random boards solve in BX',()=>{
 const bad=json(`let seed=5;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},bad=[];
  for(let k=0;k<40;k++){const spots=[];for(let x=0;x<6;x++)for(let y=0;y<3;y++)spots.push([90+x*165,90+y*200]);const spot=()=>spots.splice(rnd(spots.length),1)[0],b=place([]);
   add(b,'panel',...spot());add(b,'switch',...spot());add(b,'switch3',...spot());add(b,'switch3',...spot());for(let i=0;i<rnd(3);i++)add(b,'jbox',...spot());if(k%2)add(b,'gfci',...spot());if(k%3===0)add(b,'disconnect',...spot());if(k%4===0){add(b,'smoke',...spot());add(b,'smoke',...spot())}if(k%5===0)b.requirements[add(b,'halfhot',...spot()).id]='S1';
   for(let i=0;i<4;i++){const p=add(b,i%2?'socket':'light',...spot());if(p.type==='light')b.requirements[p.id]=rnd(2)?'S1':'S2+S3'}boardSetup(b);
   try{const f=fine(solve(b));if(!f.pass||f.why.length||!f.all||!f.grounded||f.loose)bad.push([k,f.why[0]||'shape'])}catch(e){bad.push([k,e.message])}}return bad`);
 assert.deepEqual(bad,[])});

test('Files keep BX, and bad marks are dropped',()=>{
 assert.deepEqual(json(`const b=hand();b.method='bx';const c=checkFile(JSON.parse(JSON.stringify(b)));b.method='pipe';b.routes[0].bx='yes';const d=checkFile(JSON.parse(JSON.stringify(b)));return [c.method,c.routes.map(cableKind),d.method??null,d.routes[0].bx??null]`),['bx',['BX 14/2 + ground','BX 14/2'],null,null])});
