// Carl's shop rules: runs go through boxes rather than past them, cables never cross or lie on each other,
// and each knockout takes one cable. The shop plan keeps every connection while it reroutes.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Plan',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const finished=(fill=false)=>{const b=place([['panel',945,130],['light',60,60,'S2+S3+S4'],['light',300,90,'S2+S3+S4'],['light',500,90,'S2+S3+S4'],['smoke',640,90],['light',730,280,'S1'],['light',890,290,'S1'],['switch',730,430],['switch3',200,530],['switch4',340,520],['switch3',490,530],['socket',310,310,'always'],['socket',480,290,'always'],['gfci',900,440,'always'],['smoke',630,530]]);b.rules={fill};return solve(b)};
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
 for(const make of ['finished(true)','sample()']){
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

// A wall from Carl's shop that was built by hand with 16 cables. The plan has to be at least as clean.
run(`const carl=()=>{const g='S1+S2+S3',b=place([['panel',60,270],['light',310,100,g],['light',480,100,g],['socket',480,290,'always'],['light',760,100,g],['light',910,100,g],['socket',910,290,'always'],['light',480,530,g],['light',780,530,g],['halfhot',320,290,g],['halfhot',780,290,g],['switch3',320,530],['switch3',910,530],['switch4',630,530],['light',620,100,g],['halfhot',630,290,g]]);const s=b.parts.find(p=>p.type==='switch4'),ids=b.parts.filter(p=>p.type==='switch3').map(p=>p.id);for(const p of b.parts)if(b.requirements[p.id]===g)b.requirements[p.id]=[...ids,s.id].join('+');return b}`);
test('A real shop wall is planned as cleanly as it was built, with white wires as travelers',()=>{
 const r=JSON.parse(run(`(()=>{const b=carl(),r=shopPlan(b),w=r.w,taped=tapedWhites(w);return JSON.stringify({left:r.problems.length,pass:r.pass,cables:w.routes.length,homes:homeRuns(w).length,caps:caps(w),taped:taped.size,
  right:w.routes.every(x=>x.cores.every(c=>c.color!=='White'||!taped.has(x.id+':'+c.id)||!['N','LN'].includes(c.a)&&!['N','LN'].includes(c.z))),same:!!shopPlan(w).same})})()`));
 assert.equal(r.left,0);assert.ok(r.pass);assert.ok(r.cables<=16,r.cables+' cables');assert.equal(r.homes,1);assert.ok(r.caps<=6,r.caps+' caps');assert.ok(r.taped>=2);assert.ok(r.right);assert.ok(r.same,'a clean wall is left as it is')
});
test('The panel feeds the chosen box first',()=>{
 const r=JSON.parse(run(`JSON.stringify(['R2','L1','S1'].map(id=>{const b=carl();b.feed=id;const near=!inTheWay(b,partOf(b,'P1'),partOf(b,id),14,true).length,r=shopPlan(b);return {id,near,left:r.problems.map(x=>x.code),pass:r.pass,to:homeRuns(r.w).map(x=>x.a==='P1'?x.z:x.a),kept:checkFile(clone(r.w)).feed}}))`));
 for(const x of r.filter(x=>x.near)){assert.deepEqual(x.to,[x.id]);assert.equal(x.left.length,0,x.left);assert.ok(x.pass);assert.equal(x.kept,x.id)}
 assert.ok(r.filter(x=>x.near).length>=2);
 assert.ok(run(`(()=>{const w=shopPlan(carl()).w,home=homeRuns(w)[0],to=home.a==='P1'?home.z:home.a;w.feed=to==='L1'?'S1':'L1';return shopCheck(w).some(x=>x.code==='feed')})()`));
 assert.ok(run(`(()=>{const b=carl();b.feed='L1';removePart(b,'L1');const c=carl();c.feed='Z9';checkFile(c);return !('feed' in b)&&!('feed' in c)})()`))
});
test('Only whites working as travelers are taped',()=>{
 assert.ok(run(`(()=>{const b=finished();return tapedWhites(b).size===0&&tapedWhites(sample()).size===0})()`))
});
test('A whole range of walls still works in every switch position after planning',()=>{
 const r=JSON.parse(run(`(()=>{let seed=5;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},out=[];
  for(let k=0;k<16;k++){const spots=[];for(let x=0;x<5;x++)for(let y=0;y<3;y++)spots.push([120+x*180,110+y*190]);const spot=()=>spots.splice(rnd(spots.length),1)[0],g=k%2?'S1+S2':'S1+S2+S3',list=[['panel',...spot()],['switch3',...spot()],['switch3',...spot()],...(k%2?[]:[['switch4',...spot()]])];
   list.push(['light',...spot(),g],['light',...spot(),g],['halfhot',...spot(),g],['socket',...spot(),'always']);if(rnd(2))list.push(['gfci',...spot(),'always']);if(rnd(2))list.push(['smoke',...spot()],['smoke',...spot()]);
   const b=place(list),w=solve(b),r=shopPlan(b);out.push({pass:r.pass,left:r.problems.length,was:shopCheck(w).length,same:behaves(w).split('|').length===behaves(r.w).split('|').length,ok:!!checkFile(clone(r.w))})}
  return JSON.stringify(out)})()`));
 for(const x of r)assert.ok(x.pass&&x.ok&&x.left<=x.was,JSON.stringify(x));
 assert.ok(r.filter(x=>!x.left).length>=12,'most walls keep every rule: '+r.map(x=>x.left))
});

test('A big shop board is planned with no wire left unused, whether it starts bare or wired with spares',()=>{
 const r=JSON.parse(run(`JSON.stringify((()=>{const out=[];for(const x of [390,330]){const b=board('Spares',false);b.width=b.height=1500;
  for(const [id,type,px,py] of [["D1","disconnect",140,480],["P1","panel",60,60],["L1","light",390,490],["L2","light",660,490],["L3","light",960,490],["GF1","gfci",140,720],["R1","socket",330,720],["R2","halfhot",500,720],["R3","socket",660,720],["R4","halfhot",810,720],["R5","socket",960,720],["R6","halfhot",1110,720],["SA1","smoke",330,910],["SA2","smoke",500,910],["SA3","smoke",810,910],["SA4","smoke",960,910],["S1","switch3",330,1140],["L4","light",500,1140],["S2","switch4",660,1140],["L5","light",810,1130],["S3","switch3",970,1130]]){const p=add(b,type,px,py);p.id=id;if(id==='L1')p.x=x}
  const g='S1+S2+S3';b.requirements=Object.fromEntries(b.parts.filter(isLoad).map(p=>[p.id,p.type==='light'||p.type==='halfhot'?g:'always']));
  b.gfci=Object.fromEntries(b.parts.filter(p=>isLoad(p)&&!isAlarm(p)&&p.type!=='gfci').map(p=>[p.id,true]));b.cutoffs=Object.fromEntries(b.parts.filter(isLoad).map(p=>[p.id,'D1']));
  const s=shopPlan(b,60000),w=s.w;out.push({pass:s.pass,left:s.problems.map(q=>q.text),spares:wallSpares(w),cables:w.routes.length,twins:w.routes.length-new Set(w.routes.map(q=>[q.a,q.z].sort().join())).size})}return out})())`));
 for(const x of r){assert.ok(x.pass);assert.deepEqual(x.left,[]);assert.equal(x.spares,0);assert.equal(x.twins,0,'no two cables between the same boxes');assert.ok(x.cables<=23,'no more cables than the board built by hand')}
});
