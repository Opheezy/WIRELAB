// Carl's shop rules: runs go through boxes rather than past them, cables never cross or lie on each other,
// and each knockout takes one cable. The shop plan keeps every connection while it reroutes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Plan',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const finished=()=>solve(place([['panel',945,130],['light',60,60,'S2+S3+S4'],['light',300,90,'S2+S3+S4'],['light',500,90,'S2+S3+S4'],['smoke',640,90],['light',730,280,'S1'],['light',890,290,'S1'],['switch',730,430],['switch3',200,530],['switch4',340,520],['switch3',490,530],['socket',310,310,'always'],['socket',480,290,'always'],['gfci',900,440,'always'],['smoke',630,530]]));
 // What each switch position lights, so a plan can be shown to work the same as the wall it came from.
 const behaves=w=>{const sw=w.parts.filter(isSwitch).map(p=>p.id),out=[];for(let m=0;m<1<<sw.length;m++){const c=clone(w);sw.forEach((id,i)=>partOf(c,id).on=!!(m>>i&1));const l=evaluate(c,Object.fromEntries(c.parts.filter(p=>['gfci','disconnect'].includes(p.type)).map(p=>[p.id,true])),true).loads;out.push(Object.keys(l).sort().filter(k=>l[k]).join())}return out.join('|')};
 const sample=()=>{const b=board('S');for(const p of b.parts)if(p.type==='socket')b.requirements[p.id]='always';else if(p.type==='light')b.requirements[p.id]='S1';return solve(b)};
 const caps=w=>w.parts.reduce((n,p)=>n+splicesOf(p).filter(s=>!s.spare).length,0);`);

test('The checker finds a run past a box, a crossing, and two cables in one knockout',()=>{
 const r=JSON.parse(run(`(()=>{const b=place([['panel',600,60],['socket',100,300],['socket',300,300],['socket',500,300],['light',300,500],['light',300,140]]);
  const run=(a,z,ka,kz)=>{const r=cable(b,a,z);if(ka)r.ka=ka;if(kz)r.kz=kz;return r};
  run('R1','R3');run('L1','L2');const one=shopCheck(b).map(x=>x.code);
  b.routes=[];run('R1','L2',null,'1:0');run('R3','L2',null,'1:0');const two=shopCheck(b).map(x=>x.code);
  return JSON.stringify({one,two})})()`));
 assert.ok(r.one.includes('around'),'R1 to R3 passes R2: '+r.one);
 assert.ok(r.one.includes('cross'),'the two cables cross: '+r.one);
 assert.ok(r.two.includes('hole'),'both cables in one knockout of L2: '+r.two)
});

test('The shop plan keeps every connection and follows the rules on the sample walls',()=>{
 for(const make of ['finished()','sample()']){
  const r=JSON.parse(run(`(()=>{const b=${make},before=shopCheck(b).length,saved=JSON.stringify(b),r=shopPlan(b);
   return JSON.stringify({before,after:r.problems.length,pass:r.pass,same:behaves(b)===behaves(r.w),untouched:JSON.stringify(b)===saved,loads:!!checkFile(JSON.parse(JSON.stringify(r.w))),caps:caps(r.w),wasCaps:caps(b),errors:validate(r.w).errors})})()`));
  assert.ok(r.before>0,make+' starts with runs to fix');
  assert.equal(r.after,0,make+' ends with every shop rule kept');
  assert.ok(r.pass,make+' still passes: '+r.errors);
  assert.ok(r.same,make+' lights the same loads in every switch position');
  assert.ok(r.untouched,'the wall it was given is left alone');
  assert.ok(r.loads,'the plan saves and loads')
 }
});

test('Every run the plan lays is drawn exactly as planned, and the plan never breaks more rules than the wall did',()=>{
 const r=JSON.parse(run(`(()=>{let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,out=[];
  for(let n=0;n<6;n++){const b=board('R',false);add(b,'panel',900,60);const types=['light','socket','switch','light','socket','smoke'],ids=[];
   for(let i=0;i<7;i++){const p=add(b,types[i%types.length],80+Math.round(rnd()*7)*110,180+Math.round(rnd()*4)*110);ids.push(p)}
   if(new Set(ids.map(p=>p.x+','+p.y)).size<ids.length)continue;
   for(const p of ids)if(isLoad(p))b.requirements[p.id]=p.type==='light'&&ids.some(q=>q.type==='switch')?ids.find(q=>q.type==='switch').id:'always';
   let w;try{w=solve(b)}catch{continue}
   const r=shopPlan(w),runs=cableRuns(r.w),again=cableRuns(JSON.parse(JSON.stringify(r.w)));
   out.push({before:shopCheck(w).length,after:r.problems.length,pass:r.pass,drawn:r.w.routes.every(x=>JSON.stringify(runs.get(x.id).points)===JSON.stringify(again.get(x.id).points))})}
  return JSON.stringify(out)})()`));
 assert.ok(r.length>=3,'enough walls were tried');
 for(const x of r){assert.ok(x.pass,'still passes');assert.ok(x.after<=x.before,'no worse: '+x.before+' → '+x.after);assert.ok(x.drawn,'drawn as planned')}
});
