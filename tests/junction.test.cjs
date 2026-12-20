const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const memory=new Map(),ctx=vm.createContext({crypto,structuredClone,localStorage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}});
const run=s=>vm.runInContext(s,ctx);
for(const f of ['model','junction','runs','engine','solver','coach','render','schematic'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`
 const at=(b,id,color)=>partEnds(b,'JB1').find(e=>e.other===id&&e.c.color===color).ref;
 const lit=(b,on=true)=>evaluate(b,{S1:on},true).loads.L1;
 function splice(b,ends,cap='red'){const s=gatherEnds(b,'JB1',...ends.slice(0,2));ends.slice(2).forEach(r=>joinGroup(b,'JB1',r,s.id));chooseCap(b,'JB1',s.id,cap);tightenCap(b,'JB1',s.id);return s.id}
 const start=()=>assignment('Guided practice','junction-box','splice');
 const GROUND=b=>[at(b,'P1','Green'),at(b,'S1','Green'),at(b,'L1','Green')],NEUTRAL=b=>[at(b,'P1','White'),at(b,'L1','White'),at(b,'S1','White')],FEED=b=>[at(b,'P1','Black'),at(b,'S1','Black')],SWITCHED=b=>[at(b,'S1','Red'),at(b,'L1','Black')];
 const wired=()=>{const b=start();for(const g of [GROUND,NEUTRAL,FEED,SWITCHED])splice(b,g(b));return b};
`);
const check=(name,body)=>test(name,()=>{const r=run('(()=>{'+body+'})()');assert.equal(r,true,JSON.stringify(r))});

check('A box with every end loose joins nothing','const b=start();return !lit(b)&&!evaluate(b,{},true).short&&!validate(b).pass');
check('Four independent splices in one box light the lamp through the switch','const b=wired();return lit(b)&&!lit(b,false)&&!evaluate(b,{},true).short&&validate(b).pass');
check('One open splice keeps the lamp dark while the others hold','const b=start();[GROUND,NEUTRAL,FEED].forEach(g=>splice(b,g(b)));return !lit(b)&&validate(b).errors.some(m=>m==="JB1 · red conductor from S1 is loose")');
check('Gathering and choosing a cap change nothing until the cap is tight','const b=start();[GROUND,NEUTRAL,FEED].forEach(g=>splice(b,g(b)));const s=gatherEnds(b,"JB1",...SWITCHED(b));const gathered=lit(b);chooseCap(b,"JB1",s.id,"orange");const capped=lit(b);tightenCap(b,"JB1",s.id);return !gathered&&!capped&&lit(b)');
check('Removing a cap opens only its own splice','const b=wired(),id=getEnd(b,"JB1",at(b,"S1","Red"));loosenCap(b,"JB1",id.c[id.k]);return !lit(b)&&partOf(b,"JB1").splices.filter(s=>s.tight).length===3&&spliceEnds(b,"JB1",id.c[id.k]).length===2');
check('Splicing hot to neutral in the box is a short','const b=start();splice(b,[at(b,"P1","Black"),at(b,"P1","White")]);return evaluate(b,{},true).short');
check('A seated cap locks its wires and refuses new ones','const b=start(),id=splice(b,FEED(b)),before=JSON.stringify(b);let n=0;for(const f of [()=>releaseEnd(b,"JB1",at(b,"P1","Black")),()=>joinGroup(b,"JB1",at(b,"L1","Black"),id),()=>gatherEnds(b,"JB1",at(b,"L1","Black"),at(b,"P1","Black"))])try{f()}catch{n++}return n===3&&JSON.stringify(b)===before');
check('A cap that is too small is refused, and outgrowing a cap clears it','const b=start(),s=gatherEnds(b,"JB1",...GROUND(b).slice(0,2));chooseCap(b,"JB1",s.id,"orange");joinGroup(b,"JB1",at(b,"L1","Green"),s.id);let no=false;try{chooseCap(b,"JB1",s.id,"orange")}catch{no=true}return s.cap===null&&no');
check('Releasing one of two gathered ends returns both to loose','const b=start();gatherEnds(b,"JB1",...FEED(b));releaseEnd(b,"JB1",at(b,"P1","Black"));return partOf(b,"JB1").splices.length===0&&partEnds(b,"JB1").every(e=>!e.c[e.k])');
check('Moving, rotating, re-bending and closing the box keep every connection','const b=wired(),ends=()=>JSON.stringify(partEnds(b,"JB1").map(e=>[e.ref,committed(b,e.r,e.c,e.k)])),before=ends(),p=partOf(b,"JB1");p.x+=70;p.y-=90;p.angle=90;p.open=true;b.routes[0].bends=[[200,400]];p.open=false;return ends()===before&&validate(b).pass');
check('Cables enter and leave on different sides','const b=wired();const side=id=>{const r=b.routes.find(r=>r.a===id);return cableEntry(b,r,"z").side};return side("P1")==="left"&&side("L1")==="right"&&side("S1")==="bottom"');
check('Deleting a cable removes only its own ends from the splices','const b=wired();b.routes=b.routes.filter(r=>r.a!=="L1");tidyBoxes(b);checkFile(b);return partOf(b,"JB1").splices.length===4&&evaluate(b,{S1:true},true).issues.some(m=>m.includes("holds only one conductor"))');
check('Export and import keep which ends belong under each cap','const b=wired();loosenCap(b,"JB1","W4");const s=gatherEnds(b,"JB1",...SWITCHED(b));chooseCap(b,"JB1",s.id,"yellow");const copy=checkFile(JSON.parse(JSON.stringify(b)));return JSON.stringify(copy)===JSON.stringify(b)&&partOf(copy,"JB1").splices.find(x=>x.id===s.id).cap==="yellow"&&!lit(copy)');
check('Corrupt splice data is rejected','const bad=[b=>partOf(b,"JB1").splices.pop(),b=>partOf(b,"JB1").splices[0].cap="huge",b=>partOf(b,"JB1").splices[0].cap=null,b=>partOf(b,"JB1").splices[0].id="<b>",b=>partOf(b,"JB1").open="yes",b=>b.version=3];return bad.every(f=>{const b=wired();f(b);try{checkFile(b);return false}catch{return true}})');
check('The schematic draws only committed box connections','const b=wired(),lines=b=>(schematic(b).match(/data-route/g)||[]).length,all=lines(b);loosenCap(b,"JB1","W4");return all===10&&lines(b)===8');
check('The solver wires through one box and passes the same test','const b=assignment("Guided practice","junction-box","splice"),s=solve(b);return validate(s).pass&&partOf(s,"JB1").splices.length===4&&partOf(b,"JB1").splices.length===0');
check('Troubleshooting has exactly one loose end and a dark lamp','const b=assignment("Troubleshooting","junction-box"),loose=partEnds(b,"JB1").filter(e=>!e.c[e.k]);checkFile(b);return loose.length===1&&b.power&&partOf(b,"S1").on&&!evaluate(b).loads.L1');
check('Bypassing the box does not pass the exercise','const b=wired();b.exercise="";const direct=solve(Object.assign(clone(b),{parts:b.parts.filter(p=>p.type!=="jbox"),routes:[]}));direct.exercise="junction-box";const jb=add(direct,"jbox",230,300);return validate(direct).errors.includes("Feed L1 through the junction box")');

// P1 feeds S1, and S1 feeds L1, so the neutral passes through the switch box.
run(`const through=()=>{const b=board('Through',false);add(b,'panel',100,200);add(b,'switch',300,200);add(b,'light',500,200);b.requirements.L1='S1';
 const p=cable(b,'P1','S1'),l=cable(b,'S1','L1');[['L','A'],['N',''],['G','G']].forEach(([a,z],i)=>Object.assign(p.cores[i],{a,z}));[['B','L'],['','N'],['G','G']].forEach(([a,z],i)=>Object.assign(l.cores[i],{a,z}));return b};
 const whites=b=>partEnds(b,'S1').filter(e=>e.c.color==='White').map(e=>e.ref);
 const capWhites=b=>{const s=gatherEnds(b,'S1',...whites(b));chooseCap(b,'S1',s.id,'orange');tightenCap(b,'S1',s.id);return s.id}`);
check('Neutrals capped inside a switch complete the light circuit','const b=through(),before=lit(b);capWhites(b);checkFile(b);return !before&&lit(b)&&!lit(b,false)&&validate(b).pass');
check('A device splice does nothing until capped and stays clear of the terminals','const b=through(),s=gatherEnds(b,"S1",...whites(b));const open=lit(b);chooseCap(b,"S1",s.id,"orange");const ready=lit(b);tightenCap(b,"S1",s.id);return !open&&!ready&&lit(b)&&!evaluate(b,{S1:true},true).short&&validate(b).errors.length===0');
check('A wire capped in a device cannot also be moved to a terminal','const b=through();capWhites(b);const before=JSON.stringify(b);try{attachEnd(b,"S1",whites(b)[0],"A");return false}catch{return JSON.stringify(b)===before}');
check('Device splices survive export and appear in the schematic','const b=through(),n=b=>(schematic(b).match(/data-route/g)||[]).length,open=n(b);capWhites(b);const copy=checkFile(JSON.parse(JSON.stringify(b)));return lit(copy)&&open===4&&n(copy)===6');
check('The solver starts clean on a wall with device splices','const b=through();capWhites(b);const s=solve(b);checkFile(s);return validate(s).pass&&splicesOf(partOf(s,"S1")).length===1');

// Multi-location switching
run(`const ways=n=>{const b=board('Ways',false);add(b,'panel',100,200);add(b,'light',500,200);add(b,'switch3',200,400);for(let i=2;i<n;i++)add(b,'switch4',200+i*50,400);add(b,'switch3',500,400);b.requirements.L1=b.parts.filter(isSwitch).map(s=>s.id).join('+');return b};
 const states=n=>Array.from({length:2**n},(_,i)=>Object.fromEntries(Array.from({length:n},(_,j)=>['S'+(j+1),!!(i>>j&1)])))`);
for(const n of [2,3,4])check('Every flip of any of '+n+' switches changes the light','const b=solve(ways('+n+'));return validate(b).pass&&states('+n+').every(s=>Object.keys(s).every(k=>evaluate(b,s,true).loads.L1!==evaluate(b,{...s,[k]:!s[k]},true).loads.L1))');
check('A 4-way crosses its travelers','const p={type:"switch4"};return JSON.stringify([contacts(p,false),contacts(p,true)])===JSON.stringify([[["A1","B1"],["A2","B2"]],[["A1","B2"],["A2","B1"]]])');
check('Swapping a common with a traveler fails the test','const b=solve(ways(2));for(const e of partEnds(b,"S2"))e.c[e.k]=({C:"T1",T1:"C"})[e.c[e.k]]||e.c[e.k];return !validate(b).pass');
check('Swapping the two travelers still works','const b=solve(ways(2));for(const e of partEnds(b,"S2"))e.c[e.k]=({T1:"T2",T2:"T1"})[e.c[e.k]]||e.c[e.k];return validate(b).pass');
check('Control from several places needs exactly two 3-way switches','const b=ways(3);return !!controlIds(b,"S1+S2+S3")&&!controlIds(b,"S1+S2")&&!controlIds(b,"S1+S1+S3")&&!controlIds(b,"S1+S9")');
check('Removing a switch clears requirements that used it','const b=ways(2);removePart(b,"S2");return !("L1" in b.requirements)');
check('Romex is named from its wires, including cables saved before the names','const b=ways(2);return cableKind(cable(b,"P1","S1"))==="14/2"&&cableKind(cable(b,"S1","S2",[],CABLES["14/3"]))==="14/3"&&cableKind(cable(b,"P1","S1",[],["Red"]))==="red"&&cableKind(cable(b,"P1","S1",[],["Black","Red","Green"]))==="3 wires"');
check('A spare wire can be capped off, saved and uncapped','const b=through(),ref=whites(b)[0],id=capSpare(b,"S1",ref);checkFile(JSON.parse(JSON.stringify(b)));const quiet=!evaluate(b).issues.some(m=>m.includes("only one"));loosenCap(b,"S1",id);const e=getEnd(b,"S1",ref);return quiet&&e.c[e.k]===""&&splicesOf(partOf(b,"S1")).length===0');

// The solver uses real cable, and cable runs stay apart
run(`const romexOnly=b=>b.routes.length>0&&b.routes.every(r=>cableKind(r)in CABLES);
 const sample=()=>{const b=board();for(const p of b.parts)if(p.type==='socket')b.requirements[p.id]='always';else if(p.type==='light')b.requirements[p.id]='S'+(1+b.parts.indexOf(p)%3);return b};
 const mixed=()=>{const b=ways(3);b.width=1000;b.height=590;add(b,'switch',700,400);add(b,'light',700,200);b.requirements.L2='S4';add(b,'socket',860,200);add(b,'socket',860,400);b.requirements.R1=b.requirements.R2='always';add(b,'switch',330,520);add(b,'switch3',860,520);return b};
 const boxed=b=>{add(b,'jbox',320,300);return b};
 // Problems on a wall: cables sharing a lane or a knockout, or running over a box.
 function clashes(b){const seen=new Map(),holes=new Set(),bad=[];
  for(const [id,r] of cableRuns(b)){
   for(const k of r.keys){if(holes.has(k))bad.push('knockout '+k);holes.add(k)}
   r.cells.forEach((c,i)=>{const n=r.cells[i+1];if(n){const e=[c,n].map(String).sort().join('|');if(seen.has(e))bad.push('lane '+e);seen.set(e,id)}
    for(const p of b.parts){const o=outline(p);if(Math.abs(c[0]*10-p.x)<=o.w&&Math.abs(c[1]*10-p.y)<=o.h)bad.push('over '+p.id)}})}
  return bad}`);
for(const [name,make] of [['the sample wall','sample()'],['3-way, 4-way, plain and unused switches','mixed()'],['a junction box with 3-way switches','boxed(mixed())'],['one switch','assignment("Practical exam")']]){
 check('The solver uses only 14/2 and 14/3 on '+name,'const b=solve('+make+');checkFile(clone(b));return romexOnly(b)&&validate(b).pass&&b.parts.every(p=>partEnds(b,p.id).every(e=>e.c[e.k]))');
 test('Solved cables keep their own lanes and knockouts on '+name,()=>assert.equal(run('clashes(solve('+make+')).join()'),''))
}
check('Two cables between the same boxes run side by side','const b=board("Twin",false);add(b,"panel",100,200);add(b,"light",400,200);cable(b,"P1","L1");cable(b,"P1","L1");return clashes(b).length===0');
check('A run goes around a box in its way','const b=board("Detour",false);add(b,"panel",100,200);add(b,"light",700,200);add(b,"socket",400,200);cable(b,"P1","L1");return clashes(b).length===0');
check('A run passes through the bends the student taps','const b=board("Bends",false);add(b,"panel",100,200);add(b,"light",700,200);const r=cable(b,"P1","L1",[[300,500],[600,500]]);const cells=cableRuns(b).get(r.id).cells.map(String);return cells.includes("30,50")&&cells.includes("60,50")');
check('Adding a cable leaves earlier runs where they were','const b=solve(sample()),last=b.routes.pop(),was=JSON.stringify([...cableRuns(b)]);b.routes.push(last);const now=[...cableRuns(b)];now.pop();return JSON.stringify(now)===was');
check('Cables to a part at the wall edge or off the grid still draw','const b=board("Edge",false);b.grid=0;add(b,"panel",3,4);add(b,"light",997.3,588);add(b,"switch",333.7,211.2);cable(b,"P1","L1");cable(b,"S1","L1");cable(b,"S1","P1");return !/NaN|undefined/.test(renderWall(b,"Physical wall",""))');
check('Every wall view renders each box','const b=solve(mixed());return ["Physical wall","Cable routing","Connections"].every(v=>{const s=renderWall(b,v,"L1");return !/NaN|undefined/.test(s)&&b.parts.every(p=>s.includes(\'data-part="\'+p.id+\'"\'))})');

// Power planning. This is the training board from the request: it used to take three home runs.
run(`function place(list){const b=board('Plan',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const trainer=()=>place([['panel',870,140],['light',150,60,'S1+S2+S3+S4'],['light',310,70,'S1+S2+S3+S4'],['light',470,80,'S1+S2+S3+S4'],['light',210,180,'S5'],['light',340,190,'S5'],['socket',340,320,'always'],['socket',180,330,'always'],['switch3',160,530],['switch3',500,530],['switch4',340,530],['switch4',500,310],['switch',80,320]]);
 const home=b=>homeRuns(b).map(r=>[r.a,r.z].join('-')).sort().join();
 const links=b=>b.routes.map(r=>[r.a,r.z].sort().join('-'));
 // Every box that passes constant power on must itself be on an unswitched hot.
 const clean=b=>{checkFile(clone(b));const t=validate(b);return t.pass&&!checkRules(b,t.circuits).length&&romexOnly(b)&&!clashes(b).length&&b.parts.every(p=>partEnds(b,p.id).every(e=>e.c[e.k]))};
 const bars=n=>place([['panel',80,150],...Array.from({length:n},(_,i)=>['socket',200+(i%7)*110,150+Math.floor(i/7)*200,'always'])]);`);
check('The training board takes one home run, shared from the receptacles','const b=solve(trainer());return clean(b)&&home(b)==="P1-R1"&&["R1-R2","R2-S1","R2-S5"].every(k=>links(b).includes(k))||JSON.stringify(links(b))');
check('On that board each group still works alone, and receptacles stay on','const b=solve(trainer());for(let i=0;i<32;i++){const s=Object.fromEntries([1,2,3,4,5].map(n=>["S"+n,!!(i>>(n-1)&1)])),l=evaluate(b,s,true).loads,odd=[1,2,3,4].filter(n=>s["S"+n]).length%2===1,up=evaluate(b,{S1:false,S2:false,S3:false,S4:false},true).loads.L1!==odd;if(![l.L1,l.L2,l.L3].every(v=>v===up)||l.L4!==s.S5||l.L5!==s.S5||!l.R1||!l.R2)return "state "+i}return true');
check('Moving the panel changes which box is fed first','const b=trainer();partOf(b,"P1").x=80;partOf(b,"P1").y=440;const s=solve(b);return clean(s)&&homeRuns(s).length===1&&home(s)!=="P1-R1"');
check('Independent switches share power when there is no receptacle','const b=solve(place([["panel",80,150],["switch",300,420],["switch",450,420],["switch",600,420],["light",300,150,"S1"],["light",450,150,"S2"],["light",600,150,"S3"]]));return clean(b)&&home(b)==="P1-S1"&&links(b).includes("S1-S2")&&links(b).includes("S2-S3")');
check('Switched lights and receptacles never feed constant power','const b=solve(place([["panel",80,150],["switch",250,300],["socket",400,150,"S1"],["light",520,150,"S1"],["socket",640,150,"always"],["light",760,150,"always"]])),l=evaluate(b,{S1:false},true).loads;return clean(b)&&homeRuns(b).length===1&&!l.R1&&!l.L1&&l.R2&&l.L2&&!links(b).some(k=>["L1-R2","R1-R2","L1-L2","L2-R1"].includes(k))');
check('Separate lighting and receptacle circuits need two home runs','const b=trainer();b.rules={separate:true};const s=solve(b),c=validate(s).circuits;return clean(s)&&homeRuns(s).length===2&&c.R1===c.R2&&c.L1===c.L4&&c.R1!==c.L1');
check('A dedicated receptacle gets a home run of its own','const b=trainer();b.circuits={R2:"own"};const s=solve(b),c=validate(s).circuits;return clean(s)&&homeRuns(s).length===2&&Object.entries(c).every(([id,k])=>id==="R2"||k!==c.R2)');
check('Chosen circuits are kept','const b=trainer();b.circuits={R1:"C3",L4:"C2",L1:"C1"};const s=solve(b),c=validate(s).circuits;return clean(s)&&homeRuns(s).length===3&&c.R1==="C3"&&c.L4==="C2"&&c.L1==="C1"');
check('Load limits split a board into as few circuits as they allow','const n=k=>{const s=solve(bars(k));return clean(s)&&homeRuns(s).length};return [n(8),n(9),n(16),n(17)].join()==="1,2,2,3"');
check('A limit on loads per circuit is followed','const b=trainer();b.rules={outlets:4};const s=solve(b);return clean(s)&&homeRuns(s).length===2');
check('A board beyond three circuits is refused with a reason','try{solve(bars(25))}catch(e){return e.message.includes("more than 3 circuits")}return false');
check('Loads on one switch cannot be split between circuits','const b=trainer();b.circuits={L1:"C1",L2:"C2"};try{solve(b)}catch(e){return e.message.includes("share a switch")}return false');
check('Full boxes force a different route, or another home run','const row=[["panel",80,150],["socket",300,150,"always"],["socket",300,360,"always"],["socket",480,150,"always"],["socket",300,-0+520,"always"]],b=place(row);b.rules={gangBox:14};const s=solve(b),pair=place([["panel",80,150],["switch3",300,150],["switch3",500,150],["light",700,150,"S1+S2"],["switch3",300,400],["switch3",500,400],["light",700,400,"S3+S4"]]),p=solve(pair);pair.rules={gangBox:22};const roomy=solve(pair);return clean(s)&&s.parts.every(q=>q.type!=="socket"||partEnds(s,q.id).length<=6)&&clean(p)&&homeRuns(p).length===2&&clean(roomy)&&homeRuns(roomy).length===1');
check('A pass-through box is used where it saves cable and left empty where it does not','const list=[["panel",100,300],["socket",500,100,"always"],["socket",500,500,"always"],["socket",860,300,"always"]],b=place(list),far=place(list);add(b,"jbox",500,300);add(far,"jbox",100,520);const s=solve(b),f=solve(far);return clean(s)&&partEnds(s,"JB1").length===12&&clean(f)&&partEnds(f,"JB1").length===0');
check('A breaker too large for 14 gauge is refused','const b=trainer();b.rules={amps:20};try{solve(b)}catch(e){return e.message.includes("15 A")}return false');
check('Solving does not change the board it was given','const b=trainer(),was=JSON.stringify(b);solve(b);return JSON.stringify(b)===was');
run(`const two=()=>{const b=trainer();b.rules={separate:true};return solve(b)};`);
check('Joining two circuits is caught','const b=two(),r=cable(b,"P1","P1",[],["Black"]);Object.assign(r.cores[0],{a:"L",z:"L2"});return validate(b).errors.some(m=>m.includes("C1 and C2 are connected together"))');
check('A neutral borrowed from another circuit is caught','const b=two(),c=validate(b).circuits,h=homeRuns(b);const [x,y]=h.map(r=>r.cores.find(k=>k.color==="White"));const lamp=b.routes.find(r=>r.z==="R2"||r.a==="R2");const w=lamp.cores.find(k=>k.color==="White");b.routes=b.routes.filter(r=>r!==lamp);const hot=cable(b,"R1","R2",[],["Black","Green"]);Object.assign(hot.cores[0],{a:"L",z:"L"});Object.assign(hot.cores[1],{a:"G",z:"G"});const n=cable(b,"L4","R2",[],["White"]);Object.assign(n.cores[0],{a:"N",z:"N"});return evaluate(b,{},true).loads.R2&&validate(b).errors.some(m=>m.startsWith("R2 · neutral borrowed"))');
check('Neutrals of two circuits joined away from the panel are caught','const b=two(),n=cable(b,"R1","L4",[],["White"]);Object.assign(n.cores[0],{a:"N",z:"N"});return validate(b).errors.some(m=>m.includes("share a neutral away from the panel"))');
check('A load wired to the wrong circuit fails','const b=two();b.circuits={R1:validate(b).circuits.L1};return validate(b).errors.some(m=>m.startsWith("R1 · wire it to circuit"))');
check('Circuits and rules survive export, and bad ones are refused','const b=two();b.circuits={R1:"C1"};const same=JSON.stringify(checkFile(clone(b)))===JSON.stringify(b);const bad=[x=>x.rules={amps:"15"},x=>x.rules={nope:1},x=>x.circuits={R1:"C9"},x=>x.circuits={Z9:"C1"},x=>partOf(x,"P1").circuits=7,x=>partOf(x,"R1").circuits=2];return same&&bad.every(f=>{const x=clone(b);f(x);try{checkFile(x);return false}catch{return true}})');
check('Sixty random boards all solve cleanly','let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)};for(let k=0;k<60;k++){const spots=[];for(let x=0;x<6;x++)for(let y=0;y<3;y++)spots.push([90+x*160,110+y*180]);const spot=()=>spots.splice(rnd(spots.length),1)[0];const list=[["panel",...spot()]];let s=0;for(let i=rnd(3);i>0;i--){s++;list.push(["switch",...spot()]);for(let j=1+rnd(2);j>0;j--)list.push([rnd(4)?"light":"socket",...spot(),"S"+s])}if(rnd(2)){const ids=["S"+(s+1),"S"+(s+2)];list.push(["switch3",...spot()],["switch3",...spot()]);s+=2;if(rnd(2)){s++;ids.push("S"+s);list.push(["switch4",...spot()])}list.push(["light",...spot(),ids.join("+")])}for(let i=1+rnd(3);i>0;i--)list.push([rnd(3)?"socket":"light",...spot(),"always"]);const b=place(list);if(!rnd(3)&&!Object.entries(b.requirements).some(([p,q])=>q!=="always"&&Object.entries(b.requirements).some(([o,r])=>r===q&&o[0]!==p[0])))b.rules={separate:true};const w=solve(b),t=validate(w),bad=[...t.errors,...t.limits,...checkRules(w,t.circuits)];if(bad.length||!romexOnly(w)||homeRuns(w).length!==(partOf(w,"P1").circuits||1))return k+" "+bad+" home "+home(w)+" circuits "+partOf(w,"P1").circuits}return true');

// Plays the exercise by doing only what each hint asks.
function follow(setup,limit){return run(`(()=>{let b=${setup};const seen=[];
 for(let n=0;n<${limit};n++){const s=nextStep(b);seen.push(s.text);if(s.done)return {done:true,seen,pass:validate(b).pass};let m;
  if(s.go==='place')add(b,'jbox',310,220);
  else if(s.go==='route')cable(b,s.part,s.to,[],CABLES[s.kind]);
  else if(m=s.text.match(/^At (\\w+), tap the white wire/)){const e=partEnds(b,m[1]).find(e=>e.c.color==='White');capSpare(b,m[1],e.ref)}
  else if(m=s.text.match(/^At (\\w+), drag the white wire from (\\w+) onto the white wire from (\\w+)/)){const f=id=>partEnds(b,m[1]).find(e=>e.other===id&&e.c.color==='White').ref;gatherEnds(b,m[1],f(m[2]),f(m[3]))}
  else if(m=s.text.match(/^At (\\w+), drag the (\\w+) wire from (\\w+) onto (.+)\\.$/)){const e=partEnds(b,m[1]).find(e=>e.other===m[3]&&e.c.color.toLowerCase()===m[2]);attachEnd(b,m[1],e.ref,TYPES[partOf(b,m[1]).type].find(t=>terminalLabel(partOf(b,m[1]).type,t)===m[4]))}
  else if(m=s.text.match(/^At (\\w+), choose a cap for (W\\d+)/))chooseCap(b,m[1],m[2],'orange');
  else if(m=s.text.match(/^At (\\w+), twist the cap on (W\\d+)/))tightenCap(b,m[1],m[2]);
  else if(m=s.text.match(/^At (\\w+), drag the (\\w+) wire onto (\\w+)/)){const e=partEnds(b,m[1]).find(e=>e.c.color.toLowerCase()===m[2]&&!e.c[e.k]);attachEnd(b,m[1],e.ref,m[3])}
  else if(m=s.text.match(/drag the (\\w+) wire from (\\w+) onto the (\\w+) wire from (\\w+)/)){const f=(c,id)=>partEnds(b,'JB1').find(e=>e.other===id&&e.c.color.toLowerCase()===c).ref;gatherEnds(b,'JB1',f(m[1],m[2]),f(m[3],m[4]))}
  else if(m=s.text.match(/^Drag the (\\w+) wire from (\\w+) onto (W\\d+)/))joinGroup(b,'JB1',partEnds(b,'JB1').find(e=>e.other===m[2]&&e.c.color.toLowerCase()===m[1]).ref,m[3]);
  else if(m=s.text.match(/^Tap (W\\d+) and choose a cap that holds (\\d)/))chooseCap(b,'JB1',m[1],m[2]>2?'red':'orange');
  else if(m=s.text.match(/^Twist the cap on (W\\d+)/))tightenCap(b,'JB1',m[1]);
  else if(m=s.text.match(/(W\\d+)\\. Twist that cap off/))loosenCap(b,'JB1',m[1]);
  else if(s.go==='power')b.power=true;else if(s.go==='switch')partOf(b,'S1').on=true;else if(s.go==='lid')partOf(b,'JB1').open=false;
  else return {stuck:s.text,seen}}
 return {stuck:'limit',seen}})()`)}
for(const [name,setup] of [['from an empty wall','assignment("Guided practice","junction-box")'],['from pre-run cables','start()'],['through the loose-end repair','assignment("Troubleshooting","junction-box")'],['through the first circuit','assignment("Guided practice","single-pole")'],['through the 3-way lesson','assignment("Guided practice","three-way")'],['through the 4-way lesson','assignment("Guided practice","four-way")']])
 test('Hints alone lead '+name+' to a passing circuit',()=>{const r=follow(setup,60);assert.ok(r.done&&r.pass,JSON.stringify(r))});
test('Hints catch a splice that mixes jobs, and accept either switch contact',()=>{
 assert.match(run('(()=>{const b=start();gatherEnds(b,"JB1",at(b,"P1","Black"),at(b,"L1","White"));return nextStep(b).text})()'),/different job/);
 assert.equal(run('(()=>{const b=start();splice(b,GROUND(b));splice(b,NEUTRAL(b));splice(b,[at(b,"P1","Black"),at(b,"S1","Red")]);splice(b,[at(b,"S1","Black"),at(b,"L1","Black")]);b.power=partOf(b,"S1").on=true;return nextStep(b).done===true&&validate(b).pass})()'),true)
});

const v1=()=>({version:1,id:'old',name:'My old wall',width:1000,height:590,grid:10,parts:[{id:'P1',type:'panel',x:180,y:270,angle:0,on:false},{id:'L1',type:'light',x:690,y:180,angle:0,on:false},{id:'S1',type:'switch',x:445,y:365,angle:0,on:true},{id:'J1',type:'splice',x:300,y:300,angle:0,on:false}],
 routes:[{id:'r1',a:'P1',z:'J1',bends:[[200,300]],cores:[{color:'Black',a:'L',z:'J'}]},{id:'r2',a:'J1',z:'S1',bends:[],cores:[{color:'Black',a:'J',z:'A'}]},{id:'r3',a:'S1',z:'L1',bends:[],cores:[{color:'Red',a:'B',z:'L'}]},{id:'r4',a:'P1',z:'L1',bends:[],cores:[{color:'White',a:'N',z:'N'},{color:'Green',a:'G',z:'G'}]},{id:'r5',a:'P1',z:'S1',bends:[],cores:[{color:'Green',a:'G',z:'G'}]}],requirements:{L1:'S1'},power:true,tripped:false});
test('A v1 project imports with its wiring and splice connector unchanged',()=>{
 ctx.file=JSON.stringify(v1());
 const r=run('(()=>{const b=checkFile(JSON.parse(file));return {version:b.version,pass:validate(b).pass,lit:evaluate(b).loads.L1,ids:b.routes.map(r=>r.id).join(),cores:b.routes[3].cores.map(c=>c.id).join(),bends:JSON.stringify(b.routes[0].bends)}})()');
 assert.deepEqual({...r},{version:2,pass:true,lit:true,ids:'r1,r2,r3,r4,r5',cores:'c1,c2',bends:'[[200,300]]'})
});
test('v1 projects already in browser storage load and save as v2',()=>{
 memory.set('wirelab.projects.v1',JSON.stringify([v1()]));
 assert.equal(run('(()=>{const b=storage.all()[0];checkFile(b);storage.save(b);return validate(b).pass&&storage.all().length===1&&storage.all()[0].version===2&&storage.all()[0].name==="My old wall"})()'),true)
});
