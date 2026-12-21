// Half-switched receptacles: the top half follows its switch, the bottom half stays hot, and they share one neutral.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Half',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const halves=(w,on)=>{const c=clone(w);for(const [id,v] of Object.entries(on))partOf(c,id).on=v;c.power=true;return evaluate(c).halves};`);

test('It has three terminals besides ground, named for each half',()=>{
 const r=JSON.parse(run(`JSON.stringify({posts:TYPES.halfhot,labels:TYPES.halfhot.map(t=>terminalLabel('halfhot',t)),load:isLoad({type:'halfhot'})})`));
 assert.deepEqual(r.posts.filter(t=>t!=='G'),['S','L','N']);
 assert.deepEqual(r.labels,['Top · SW','Bottom · hot','Neutral','Ground']);
 assert.ok(r.load)
});

test('The solver wires it: one 14/3 from its switch, the top half switched and the bottom half always on',()=>{
 const r=JSON.parse(run(`(()=>{const w=solve(place([['panel',80,200],['halfhot',380,200,'S1'],['switch',380,420]])),t=validate(w);
  return JSON.stringify({pass:t.pass,errors:t.errors,cables:w.routes.map(r=>[r.a,r.z,cableKind(r)].join(' ')),off:halves(w,{S1:false}).R1,on:halves(w,{S1:true}).R1})})()`));
 assert.ok(r.pass,r.errors.join('. '));
 assert.deepEqual(r.off,{top:false,bottom:true});
 assert.deepEqual(r.on,{top:true,bottom:true});
 assert.ok(r.cables.some(c=>/R1 S1 14\/3|S1 R1 14\/3/.test(c)),'one 14/3 between the switch and the receptacle: '+r.cables)
});

test('It also works from two 3-way switches, beside lights and a plain receptacle',()=>{
 const r=JSON.parse(run(`(()=>{const w=solve(place([['panel',80,200],['halfhot',380,200,'S1+S2'],['light',600,200,'S1+S2'],['socket',380,60,'always'],['switch3',300,420],['switch3',600,420]])),t=validate(w);
  return JSON.stringify({pass:t.pass,errors:t.errors,shop:shopPlan(w).pass})})()`));
 assert.ok(r.pass,r.errors.join('. '));
 assert.ok(r.shop,'the shop plan keeps it working')
});

test('A bottom half without constant power fails the test, and always-on asks for a switch',()=>{
 const r=JSON.parse(run(`(()=>{const w=solve(place([['panel',80,200],['halfhot',380,200,'S1'],['switch',380,420]]));
  for(const x of w.routes)for(const c of x.cores)for(const k of ['a','z'])if(x[k]==='R1'&&c[k]==='L')c[k]='';
  let always='';try{solve(place([['panel',80,200],['halfhot',380,200,'always']]))}catch(e){always=e.message}
  return JSON.stringify({errors:validate(w).errors,always})})()`));
 assert.ok(r.errors.some(m=>/R1 · bottom half has no power/.test(m)),r.errors.join('. '));
 assert.match(r.always,/half-switched receptacle/)
});
