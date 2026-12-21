// Changes to walls that are already wired: what is read from them, what is explained, and what is left alone.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','planner','coach','render'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Plan',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const G='S2+S3+S4',SIX='S2+S3+S4+S5+S6+S7';
 // The wall from the request, already working, with S5 to S7 newly placed beside it.
 const finished=()=>solve(place([['panel',945,130],['light',60,60,G],['light',300,90,G],['light',500,90,G],['smoke',640,90],['light',730,280,'S1'],['light',890,290,'S1'],['switch',730,430],['switch3',200,530],['switch4',340,520],['switch3',490,530],['socket',310,310,'always'],['socket',480,290,'always'],['gfci',900,440,'always'],['smoke',630,530]]));
 const photo=()=>{const b=finished();add(b,'switch3',60,210);add(b,'switch3',60,510);add(b,'switch4',60,350);for(const id of ['L1','L2','L3'])b.requirements[id]=SIX;return b};
 const loads=(b,on)=>evaluate(b,{...Object.fromEntries(b.parts.filter(p=>['gfci','disconnect'].includes(p.type)).map(p=>[p.id,true])),...on},true).loads;
 // A plan must be valid, loadable, honest about what it kept, and leave the board it was given alone.
 function sound(b,r,p){
  const w=p.w,bad=[];try{checkFile(clone(w))}catch(e){bad.push(e.message)}
  const t=validate(w);if(!t.pass)bad.push(...t.errors,...t.limits);bad.push(...checkRules(w,t.circuits));
  for(const x of p.kept){const o=r.old.routes.find(y=>y.id===x.id);if(!o||String([o.a,o.z,cableKind(o)])!==String([x.a,x.z,cableKind(x)]))bad.push('kept '+x.id)}
  if(p.kept.length+p.removed.length!==r.old.routes.length||p.kept.length+p.added.length!==w.routes.length)bad.push('counts');
  if(w.parts.map(q=>q.id).join()!==b.parts.map(q=>q.id).join()||w.parts.some((q,i)=>q.x!==b.parts[i].x||q.y!==b.parts[i].y))bad.push('parts');
  if(w.routes.some(x=>!(cableKind(x) in CABLES)&&!r.old.routes.some(o=>o.id===x.id)))bad.push('new cable is not Romex');
  if(planSteps(r.old,p).some(s=>/undefined|NaN|\\bon  |under a cap with \\./.test(s)))bad.push('steps '+planSteps(r.old,p).find(s=>/undefined|NaN|\\bon  |under a cap with \\./.test(s)));
  return bad}
 const work=b=>{const was=JSON.stringify(b),r=planWork(b);r.bad=r.plans.flatMap(p=>sound(b,r,p));if(JSON.stringify(b)!==was)r.bad.push('board changed');return r};`);
const check=(name,body)=>test(name,()=>{const r=run('(()=>{'+body+'})()');assert.equal(r,true,JSON.stringify(r))});

check('The wiring tells which switches work each load','const r=readWall(finished());return r.L1.ids.join("+")===G&&r.L5.ids.join()==="S1"&&r.GF1.always&&r.SA1.always');
check('A broken traveler or an unwired light is not read as a working control','const b=finished(),t=b.routes.find(r=>[r.a,r.z].includes("S3")),c=t.cores.find(c=>c.color==="Red");c.z="";const p=add(b,"light",700,200),r=readWall(b);return !!(r.L1.unclear||r.L1.dead||r.L1.ids.join("+")!==G)&&r[p.id].dead');
check('Four 3-ways and two 4-ways are explained, not called a missing control','const p=diagnose(photo());return p.length===1&&p[0].code==="mix"&&/two 3-ways, one at each end, and four 4-ways/.test(p[0].why)&&/four 3-ways and two 4-ways/.test(p[0].why)||p');
check('Adding three switches swaps the two unwired 3-ways and opens one cable','const r=work(photo()),p=r.plans[0];return !r.bad.length&&p.swaps.map(s=>s.id+s.to).join()==="S5switch4,S6switch4"&&p.removed.length===1&&p.added.length===4&&p.kept.length===13&&!p.moved.length||[r.bad,p?.swaps]');
check('Every one of 64 positions of six switches is right, and any flip changes all three lights','const w=planWork(photo()).plans[0].w,ids=SIX.split("+");for(let i=0;i<64;i++){const s=Object.fromEntries(ids.map((id,j)=>[id,!!(i>>j&1)])),a=loads(w,s);if(a.L1!==a.L2||a.L2!==a.L3)return "lights differ";for(const id of ids){const z=loads(w,{...s,[id]:!s[id]});if(z.L1===a.L1||z.L2===a.L2||z.L3===a.L3)return id+" at "+i;if(z.R1!==true||z.SA1!==true||z.L4!==a.L4||z.GF1!==true)return "unrelated"}}return true');
check('Using fewer switches is offered last, and says which are left out','const r=planWork(photo()),p=r.plans.at(-1);return p.drops[0].left.join()==="S5,S6"&&!p.swaps.length&&r.plans.slice(0,-1).every(q=>!q.drops.length)');
check('Missing controls come from the wiring, or with choices when it cannot tell','const b=finished();delete b.requirements.L5;delete b.requirements.GF1;const x=add(b,"light",800,60),r=work(b);return r.assumed.join()==="L5 is on S1,GF1 is always on"&&r.problems.length===1&&r.problems[0].code==="missing"&&r.problems[0].parts[0]===x.id&&r.problems[0].actions.length>=2&&!r.plans.length');
check('Every problem is listed at once','const b=photo();add(b,"light",800,60);b.gfci={R1:true};b.circuits={R1:"own"};const c=diagnose(b).map(p=>p.code);return ["mix","missing","supply"].every(x=>c.includes(x))||c');
check('A switch in two groups gives choices that work','const b=finished();b.requirements.L1="S1";b.requirements.L2=b.requirements.L3=G;b.requirements.L4=b.requirements.L5=b.requirements.L1="S1+S2+S4";const p=diagnose(b).find(p=>p.code==="conflict");if(!p||p.actions.length<2)return p;return p.actions.every(a=>{const c=clone(b);a.set(c);return !diagnose(c).some(x=>x.code==="conflict")})');
check('A finished wall needs nothing','const r=work(finished()),p=r.plans[0];return !r.bad.length&&!p.added.length&&!p.removed.length&&!p.moved.length&&planState(p)==="Your wall already does this"');
const kept=(name,change,expect)=>check(name,'const b=finished(),n=b.routes.length;'+change+';const r=work(b),p=r.plans[0];if(!p)return r.problems.map(x=>x.title+x.why);const got={add:p.added.length,cut:p.removed.length,swap:p.swaps.length,moved:p.moved.length};return !r.bad.length&&('+expect+')||[r.bad,got,p.added.map(x=>x.a+x.z),p.removed.map(x=>x.a+x.z)]');
kept('A light joins a switch group with one cable','const x=add(b,"light",420,200);b.requirements[x.id]=G','got.add===1&&!got.cut&&!got.moved');
kept('A receptacle joins the circuit with one cable','const x=add(b,"socket",200,420);b.requirements[x.id]="always"','got.add===1&&!got.cut&&!got.moved&&!p.circuits');
kept('An alarm joins the others with one 14/3','b.rules={octagonBox:30};add(b,"smoke",400,420)','got.add===1&&!got.cut&&cableKind(p.added[0])==="14/3"&&p.w.parts.filter(isAlarm).some(q=>[p.added[0].a,p.added[0].z].includes(q.id))');
kept('Where the alarm boxes are full, one cable moves to make room','b.rules={fill:true};add(b,"smoke",400,420)','got.add===2&&got.cut===1&&!got.moved');
kept('A new switch and light leave the rest alone','add(b,"switch",420,420);const x=add(b,"light",560,180);b.requirements[x.id]="S5"','got.add===2&&!got.cut&&!got.moved');
kept('A new 3-way pair leaves the rest alone','add(b,"switch3",420,420);add(b,"switch3",80,300);const x=add(b,"light",420,200);b.requirements[x.id]="S5+S6"','got.add===3&&!got.cut&&!got.moved');
kept('A light that asks for GFCI protection hangs from the LOAD side','const x=add(b,"light",940,300);b.requirements[x.id]="always";b.gfci={[x.id]:true}','got.add===1&&!got.cut&&p.test.guards.L6?.join()==="GF1"');
kept('One switch becomes two places with a swap and most cables kept','add(b,"switch3",560,400);b.requirements.L4=b.requirements.L5="S1+S5"','got.swap===1&&p.swaps[0].id==="S1"&&p.kept.length>=n-3');
kept('Two lights on one switch can be split','add(b,"switch",880,180);b.requirements.L5="S5"','p.kept.length>=n-4');
kept('Two groups can become one','b.requirements.L4=b.requirements.L5=G','p.kept.length>=n-4');
check('With no GFCI on the wall, a receptacle is offered as the swap','const b=solve(place([["panel",80,150],["socket",300,150,"always"],["socket",500,150,"always"],["light",700,150,"always"]]));b.gfci={L1:true};const r=work(b),p=r.plans[0];return !r.bad.length&&p.swaps[0]?.to==="gfci"&&p.test.guards.L1?.length===1||[r.bad,r.problems]');
check('A load too big for the circuit brings in another breaker and says so','const b=solve(place([["panel",80,150],...Array.from({length:8},(_,i)=>["socket",200+i%4*180,150+(i>>2)*200,"always"])]));b.rules={auto:false};const x=add(b,"socket",800,500);b.requirements[x.id]="always";const r=work(b),p=r.plans[0];return !r.bad.length&&p.circuits===1&&!p.removed.length&&p.added.length===1&&/more circuit/.test(planState(p))||[r.bad,p?.circuits]');
check('More than the panel can carry is refused with the reason','const b=place([["panel",80,150],...Array.from({length:25},(_,i)=>["socket",200+i%7*110,100+(i>>2)*70,"always"])]);b.rules={auto:false};const r=work(b);return !r.plans.length&&r.problems.some(p=>/more than 3 circuits/.test(p.title))');
// Hand wiring the solver would never choose: power comes to the light first and a 14/2 drops to the switch.
run(`const loop=()=>{const b=place([['panel',100,200],['light',350,150,'S1'],['switch',350,420]]);const f=cable(b,'P1','L1'),d=cable(b,'L1','S1'),L=partOf(b,'L1');
  [['L',''],['N','N'],['G','G']].forEach(([a,z],i)=>Object.assign(f.cores[i],{a,z}));[['L','B'],['','A'],['G','G']].forEach(([a,z],i)=>Object.assign(d.cores[i],{a,z}));capTogether(L,[{c:f.cores[0],k:'z'},{c:d.cores[1],k:'a'}]);return b}`);
check('Working hand wiring of another style is left as it is','const b=loop(),first=validate(b).pass,x=add(b,"socket",600,200);b.requirements[x.id]="always";const r=work(b),p=r.plans[0];return first&&!r.bad.length&&p.added.length===1&&!p.removed.length&&!p.moved.length||[first,r.bad,r.problems,p?.removed.length]');
check('A loose wire on a finished wall is found, and the plan lands it again','const b=finished(),r0=b.routes.find(r=>[r.a,r.z].includes("L2")&&[r.a,r.z].includes("L3"));r0.cores[0].a="";const r=work(b),p=r.plans[0];return r.faults.length>0&&!r.bad.length&&!p.added.length&&!p.removed.length&&p.moved.length>0||[r.faults,r.bad,p?.added.length,p?.removed.length]');
check('A short on the wall is reported and planned out','const b=finished(),c=partEnds(b,"L3")[0].r.cores;const k=partEnds(b,"L3")[0].k;c[0][k]="N";const r=work(b);return r.faults.some(m=>/short/.test(m))&&!r.bad.length&&r.plans.length>0');
check('A wall of more than eight switches is still tested group by group','const b=photo();for(let i=0;i<3;i++){const s=add(b,"switch",150+i*120,420),l=add(b,"light",400+i*60,190);b.requirements[l.id]=s.id}const r=work(b),p=r.plans[0];if(!p||r.bad.length)return [r.bad,r.problems];const t=validate(p.w),c=clone(p.w),e=partEnds(c,"S7").find(e=>e.c.color==="Red");e.c[e.k]="";return t.pass&&!t.every&&t.tested>=128&&!validate(c).pass');
check('The steps can be done by hand: swapping a device keeps the wires that still fit','const b=finished();swapDevice(b,"R1","gfci");const ok=validate(b).pass;swapDevice(b,"S2","switch4");checkFile(clone(b));const e=partEnds(b,"S2");return ok&&e.filter(x=>x.c.color==="Green").every(x=>x.c[x.k]==="G")&&e.filter(x=>x.c.color==="White").every(x=>x.c[x.k])&&e.filter(x=>x.c.color==="Black").every(x=>!x.c[x.k])');
check('A chosen knockout is used, saved, and a bad one is dropped on load','const b=finished(),r=b.routes[0],now=cableEntry(b,r,"z"),pick=holesOf(partOf(b,r.z)).find(h=>h.side!==now.side);r.kz=pick.k;const e=cableEntry(b,r,"z"),copy=JSON.parse(JSON.stringify(b));checkFile(copy);copy.routes[0].kz="9:x";checkFile(copy);return e.side===pick.side&&Math.abs(e.x-pick.x)+Math.abs(e.y-pick.y)<=20&&!("kz" in copy.routes[0])&&validate(b).pass');
check('Every box lists its knockouts by name','return ["light","socket","switch3","panel"].every(t=>{const b=board("k",false),p=add(b,t,400,300),h=holesOf(p);return h.length===({light:4,socket:8,switch3:8,panel:20})[t]&&new Set(h.map(holeName)).size===h.length&&holeNear(p,p.x,p.y)===""&&holeNear(p,h[0].x+2,h[0].y)===h[0].k})');
check('An unused switch with no cable is not a fault','const b=finished();add(b,"switch",420,420);const t=validate(b);return t.pass&&t.idle.join()==="S5"');
check('Seventy random changes to random walls are sound, or say why not',`let seed=5;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)};let solved=0;
 for(let k=0;k<70;k++){
  const spots=[];for(let x=0;x<7;x++)for(let y=0;y<4;y++)spots.push([80+x*140,90+y*135]);const spot=()=>spots.splice(rnd(spots.length),1)[0];
  const list=[['panel',...spot()]];let s=0;if(rnd(2))list.push(['gfci',...spot(),'always']);
  for(let i=1+rnd(2);i>0;i--){s++;list.push(['switch',...spot()]);for(let j=1+rnd(2);j>0;j--)list.push(['light',...spot(),'S'+s])}
  if(rnd(2)){list.push(['switch3',...spot()],['switch3',...spot()],['light',...spot(),'S'+(s+1)+'+S'+(s+2)]);s+=2}
  for(let i=1+rnd(2);i>0;i--)list.push(['socket',...spot(),'always']);for(let i=rnd(3);i>0;i--)list.push(['smoke',...spot()]);
  let b=place(list);try{b=solve(b)}catch(e){return k+' setup '+e.message}
  const any=t=>{const l=b.parts.filter(t);return l[rnd(l.length)]},put=(t,req)=>{const p=add(b,t,...spot());if(req)b.requirements[p.id]=req;return p};
  for(let i=1+rnd(2);i>0;i--)[()=>put('light',any(p=>p.type==='light')&&b.requirements.L1),()=>put('socket','always'),()=>put('smoke'),
   ()=>{const n=put(['switch','switch3','switch4'][rnd(3)]),l=any(p=>p.type==='light'),old=b.requirements[l.id];for(const p of b.parts)if(b.requirements[p.id]===old&&old!=='always')b.requirements[p.id]=old+'+'+n.id},
   ()=>{const p=any(p=>p.type==='socket');[p.x,p.y]=spot()},()=>{const p=any(p=>p.type==='light');b.requirements[p.id]='always'},()=>{const r=any(p=>p.type==='light');if(b.parts.filter(p=>p.type==='light').length>1)removePart(b,r.id)}][rnd(7)]();
  const r=work(b);if(r.bad.length)return k+' '+r.bad;if(!r.plans.length){if(!r.problems.length||!r.problems[0].title)return k+' silent';if(r.problems.some(p=>p.code==='failed')&&!/space|cap|circuit|GFCI/.test(r.problems.map(p=>p.why).join()))return k+' '+JSON.stringify(r.problems)}else solved++}
 return solved>=60||solved`);
