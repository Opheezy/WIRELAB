// Dimmers and photocells: each controls lights by itself, a dimmer sets how bright, and a photocell needs its own neutral.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify((()=>{'+s+'})())'));
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Controls',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const lit=(w,on)=>evaluate(w,on,true);
 const dimmed=()=>solve(place([['panel',80,200],['dimmer',300,200],['light',500,120,'S1'],['light',700,120,'S1'],['socket',300,420,'always']]));
 const eye=()=>solve(place([['panel',80,200],['photocell',300,200],['light',500,120,'PC1'],['light',700,120,'PC1'],['socket',300,420,'always']]));
 const wireAt=(w,id,t)=>partEnds(w,id).filter(e=>e.c[e.k]===t);`);

test('A dimmer is solved like a single-pole switch and sets how bright its lights are',()=>{
 const r=json(`const w=dimmed(),d=partOf(w,'S1'),t=validate(w);d.level=40;const on=lit(w,{S1:true}),off=lit(w,{S1:false});return {pass:t.pass,errors:t.errors,on:on.loads,off:off.loads,dim:on.dim,offDim:off.dim}`);
 assert.ok(r.pass,r.errors.join());assert.deepEqual([r.on.L1,r.on.L2,r.on.R1],[true,true,true]);assert.deepEqual([r.off.L1,r.off.L2,r.off.R1],[false,false,true]);assert.deepEqual(r.dim,{L1:.4,L2:.4});assert.deepEqual(r.offDim,{})
});
test('A receptacle on a dimmer is refused by the solver and fails the test when wired by hand',()=>{
 const r=json(`const b=place([['panel',80,200],['switch',300,200],['fullsw',500,200,'S1']]);const w=solve(b);partOf(w,'S1').type='dimmer';partOf(b,'S1').type='dimmer';let why='';try{solve(b)}catch(e){why=e.message}return {why,errors:validate(w).errors,plan:planWork(b).plans.length,said:planWork(b).problems.map(p=>p.title)}`);
 assert.match(r.why,/lights only/);assert.ok(r.errors.some(m=>/lights only/.test(m)));assert.equal(r.plan,0);assert.ok(r.said.some(m=>/lights only/.test(m)))
});
test('One dimmer is never picked for a switched outlet by itself',()=>{
 const r=json(`const b=place([['panel',80,200],['dimmer',300,200],['fullsw',500,200]]);return [soleControl(b),b.requirements.R1??null]`);assert.deepEqual(r,[[],null])
});
test('A photocell gets constant hot and a neutral, and works its lights when it is dark',()=>{
 const r=json(`const w=eye(),t=validate(w);return {pass:t.pass,errors:t.errors,whites:wireAt(w,'PC1','N').map(e=>e.c.color),dark:lit(w,{PC1:true}).loads,day:lit(w,{PC1:false}).loads}`);
 assert.ok(r.pass,r.errors.join());assert.ok(r.whites.length&&r.whites.every(c=>c==='White'));assert.deepEqual([r.dark.L1,r.dark.L2,r.dark.R1],[true,true,true]);assert.deepEqual([r.day.L1,r.day.R1],[false,true])
});
test('A photocell with no neutral, or wired backward, never closes and says why',()=>{
 const r=json(`const hand=(into,out,n)=>{const b=place([['panel',80,200],['photocell',300,200],['light',500,200,'PC1']]),f=cable(b,'P1','PC1'),l=cable(b,'PC1','L1'),p=partOf(b,'PC1');
   [['L',into],['N',n?'N':''],['G','G']].forEach(([a,z],i)=>Object.assign(f.cores[i],{a,z}));[[out,'L'],[n?'N':'','N'],['G','G']].forEach(([a,z],i)=>Object.assign(l.cores[i],{a,z}));if(!n)capTogether(p,[{c:f.cores[1],k:'z'},{c:l.cores[1],k:'a'}]);return {errors:validate(b).errors,lit:lit(b,{PC1:true}).loads.L1}};
  return {good:hand('A','B',true),bare:hand('A','B',false),back:hand('B','A',true)}`);
 assert.deepEqual(r.good,{errors:[],lit:true});assert.equal(r.bare.lit,false);assert.ok(r.bare.errors.some(m=>/needs a neutral/.test(m)));assert.equal(r.back.lit,false);assert.ok(r.back.errors.some(m=>/backward/.test(m)))
});
test('Both can join a finished wall, and both follow the shop rules',()=>{
 for(const [type,id] of [['dimmer','S2'],['photocell','PC1']]){
  const r=json(`const b=solve(place([['panel',80,200],['switch',300,200],['light',500,120,'S1'],['socket',300,420,'always']]));add(b,'${type}',500,420);const l=add(b,'light',700,300);b.requirements[l.id]='${id}';const k=planWork(b),p=k.plans[0],s=p&&shopPlan(p.w);return {bad:k.problems.map(x=>x.title),pass:p?.test.pass,cut:p?.removed.length,shop:s?.pass,left:s?.problems.map(x=>x.text),kept:s&&validate(s.w).pass}`);
  assert.deepEqual(r.bad,[]);assert.ok(r.pass&&r.shop&&r.kept);assert.equal(r.cut,0,type+' leaves the old cables alone');assert.deepEqual(r.left,[])}
});
test('They save, swap in the same box and refuse bad brightness',()=>{
 const r=json(`const w=dimmed();partOf(w,'S1').level=35;const back=checkFile(clone(w)),bad=clone(w);partOf(bad,'S1').level=900;checkFile(bad);const sw=clone(w),before=wireAt(sw,'S1','A').length;swapDevice(sw,'S1','switch');return {level:partOf(back,'S1').level,bad:partOf(bad,'S1').level??null,same:wireAt(sw,'S1','A').length===before,gone:partOf(sw,'S1').level??null,pass:validate(sw).pass}`);
 assert.deepEqual(r,{level:35,bad:null,same:true,gone:null,pass:true})
});
test('Forty random walls with dimmers and photocells solve cleanly',()=>{
 const r=json(`let seed=31;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},bad=[];
  for(let k=0;k<40;k++){const spots=[];for(let x=0;x<6;x++)for(let y=0;y<3;y++)spots.push([90+x*160,110+y*180]);const spot=()=>spots.splice(rnd(spots.length),1)[0],list=[['panel',...spot()],['dimmer',...spot()],['photocell',...spot()]];
   for(let i=1+rnd(3);i>0;i--)list.push(['light',...spot(),'S1']);for(let i=1+rnd(3);i>0;i--)list.push(['light',...spot(),'PC1']);if(rnd(2))list.push(['switch',...spot()],['halfhot',...spot(),'S2']);if(rnd(2))list.push(['halfhot',...spot(),'PC1']);if(rnd(2))list.push(['socket',...spot(),'always']);if(rnd(2))list.push(['gfci',...spot(),'always']);
   try{const w=solve(place(list)),t=validate(w);if(!t.pass||checkRules(w,t.circuits).length)bad.push(t.errors)}catch(e){bad.push(e.message)}}return bad`);
 assert.deepEqual(r,[])
});

test('A disconnect can shut off the smoke alarms, linked or alone',()=>{
 for(const n of [1,2,3]){
  const r=json(`const b=place([['panel',80,200],['disconnect',240,200],['smoke',400,120],...(${n}>1?[['smoke',560,120]]:[]),...(${n}>2?[['smoke',720,120]]:[]),['socket',240,420,'always'],['switch',400,420],['light',560,420,'S1']]);b.cutoffs={SA1:'D1'};
   const w=solve(b),t=validate(w),ids=w.parts.filter(isAlarm).map(p=>p.id),on=evaluate(w,{D1:true,SA1:true},true),off=evaluate(w,{D1:false,SA1:true},true),s=shopPlan(w);
   return {pass:t.pass,errors:t.errors,groups:on.groups.length,on:ids.every(id=>on.loads[id]),sound:ids.every(id=>on.sounding[id]),off:ids.some(id=>off.loads[id]||off.sounding[id]),rest:off.loads.R1,kept:checkFile(clone(w)).cutoffs,cut:Object.keys(t.cutBy).length,shop:s.pass&&!evaluate(s.w,{D1:false},true).loads.SA1}`);
  assert.ok(r.pass,n+': '+r.errors);assert.equal(r.groups,1);assert.ok(r.on&&r.sound&&r.rest&&r.shop);assert.equal(r.off,false,'all alarms go off with D1');assert.deepEqual(r.kept,{SA1:'D1'});assert.equal(r.cut,n)}
});
test('Alarms on two disconnects are refused, and an alarm D1 should cut but does not fails the test',()=>{
 const r=json(`const row=[['panel',80,200],['disconnect',240,200],['disconnect',240,420],['smoke',400,120],['smoke',560,120]],b=place(row);b.cutoffs={SA1:'D1',SA2:'D2'};let why='';try{solve(b)}catch(e){why=e.message}const c=solve(place(row));c.cutoffs={SA1:'D1'};return {why,errors:validate(c).errors}`);
 assert.match(r.why,/same disconnect/);assert.ok(r.errors.some(m=>/SA1 · stays on when D1 is off/.test(m)))
});
test('A disconnect for the alarms can be added to a finished wall',()=>{
 const r=json(`const b=solve(place([['panel',80,200],['smoke',400,120],['smoke',560,120],['socket',240,420,'always']]));add(b,'disconnect',240,200);b.cutoffs={SA1:'D1',SA2:'D1'};const k=planWork(b),p=k.plans[0];return {bad:k.problems.map(x=>x.title),pass:!!p?.test.pass,off:p&&evaluate(p.w,{D1:false},true).loads}`);
 assert.deepEqual(r.bad,[]);assert.ok(r.pass);assert.deepEqual([r.off.SA1,r.off.SA2,r.off.R1],[false,false,true])
});
