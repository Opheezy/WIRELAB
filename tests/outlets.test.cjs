// The outlet you place says how it is fed, so the solver only ever asks which switch, and only when there is a choice.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Outlets',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const lit=(w,on)=>{const c=clone(w);for(const [id,v] of Object.entries(on))partOf(c,id).on=v;c.power=true;const r=evaluate(c);return {loads:r.loads,halves:r.halves}};`);
const get=s=>JSON.parse(run(`JSON.stringify((()=>{${s}})())`));

test('Full hot outlets and GFCIs are always powered as soon as they are placed',()=>{
 const r=get(`const b=place([['panel',80,200],['socket',300,200],['gfci',500,200]]);return {req:b.requirements,ask:diagnose(b).map(p=>p.title),pass:validate(solve(b)).pass}`);
 assert.deepEqual(r,{req:{R1:'always',GF1:'always'},ask:[],pass:true})
});

test('One switch on the wall works the switched outlets without asking',()=>{
 const r=get(`const b=place([['panel',80,200],['fullsw',300,200],['halfhot',500,200],['socket',700,200],['switch',400,420]]),notes=soleControl(b),w=solve(b);
  return {notes,ask:diagnose(b).length,pass:validate(w).pass,off:lit(w,{S1:false}),on:lit(w,{S1:true})}`);
 assert.equal(r.ask,0);assert.ok(r.pass);assert.match(r.notes[0],/R1 and R2 work from S1/);
 assert.deepEqual(r.off,{loads:{R1:false,R2:false,R3:true},halves:{R2:{top:false,bottom:true}}});
 assert.deepEqual(r.on.loads,{R1:true,R2:true,R3:true})
});

test('One 3-way pair counts as one control',()=>{
 const r=get(`const b=place([['panel',80,200],['fullsw',400,200],['switch3',300,420],['switch3',600,420]]);soleControl(b);return {req:b.requirements.R1,pass:validate(solve(b)).pass}`);
 assert.deepEqual(r,{req:'S1+S2',pass:true})
});

test('With several switches it asks which one, never whether it is switched',()=>{
 const r=get(`const b=place([['panel',80,200],['fullsw',300,200],['halfhot',500,200],['light',700,200,'S1'],['switch',300,420],['switch',500,420],['switch',700,420]]),notes=soleControl(b),ask=diagnose(b);
  const labels=ask.map(p=>[p.title,p.actions.map(a=>a.label)]);ask[0].actions.find(a=>a.label==='Use S2').set(b);diagnose(b)[0].actions.find(a=>a.label==='Use S3').set(b);return {notes,labels,left:diagnose(b).length,pass:validate(solve(b)).pass}`);
 assert.deepEqual(r.notes,[]);
 assert.deepEqual(r.labels,[['Which switch works R1?',['Same switch as L1','Use S2','Use S3']],['Which switch works R2?',['Same switch as L1','Use S2','Use S3']]]);
 assert.equal(r.left,0);assert.ok(r.pass)
});

test('With no switch it offers a full hot outlet, and that solves',()=>{
 const r=get(`const b=place([['panel',80,200],['halfhot',300,200]]),ask=diagnose(b);ask[0].actions[0].set(b);return {n:ask.length,label:ask[0].actions[0].label,type:partOf(b,'R1').type,pass:validate(solve(b)).pass}`);
 assert.deepEqual(r,{n:1,label:'Make it a full hot outlet',type:'socket',pass:true})
});

test('Older walls are sorted by how each outlet was set or wired, and still pass',()=>{
 const r=get(`const b=solve(place([['panel',80,200],['socket',300,200,'S1'],['socket',500,200],['socket',700,200,'S1'],['light',300,60],['switch',400,420]].map(x=>x[0]==='light'?[...x,'S1']:x)));
  delete b.requirements.R2;delete b.requirements.R3;const w=sortOutlets(checkFile(clone(b))),once=JSON.stringify(w);sortOutlets(w);
  return {types:['R1','R2','R3'].map(id=>partOf(w,id).type),req:w.requirements,same:JSON.stringify(w)===once,pass:validate(w).pass}`);
 assert.deepEqual(r.types,['fullsw','socket','fullsw']);assert.equal(r.req.R2,'always');assert.equal(r.req.R3,'S1');assert.ok(r.same&&r.pass)
});

test('Swapping the outlet type changes how it must be fed',()=>{
 const r=get(`const b=place([['panel',80,200],['fullsw',300,200,'S1'],['switch',300,420]]),w=solve(b),out=[];
  for(const t of ['halfhot','socket','fullsw']){swapDevice(w,'R1',t);out.push(w.requirements.R1||'')}const h=solve(b);swapDevice(h,'R1','halfhot');return {out,top:lit(h,{S1:true}).halves.R1,off:lit(h,{S1:false}).halves.R1}`);
 assert.deepEqual(r,{out:['S1','always',''],top:{top:true,bottom:false},off:{top:false,bottom:false}})
});

test('A wired wall takes new outlets of every type',()=>{
 const r=get(`const b=solve(place([['panel',80,200],['light',300,100,'S1'],['switch',300,420]]));add(b,'socket',500,200);add(b,'fullsw',700,200);add(b,'halfhot',500,420);soleControl(b);const p=planWork(b);
  return {ask:p.problems.map(x=>x.title),plans:p.plans.length,pass:p.plans[0]&&validate(p.plans[0].w).pass}`);
 assert.deepEqual(r.ask,[]);assert.ok(r.plans&&r.pass)
});
