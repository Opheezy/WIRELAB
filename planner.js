// Changes to a wall that is already wired. Works out what the wiring does now, says what stands in the way of what the
// student wants, and finds the smallest change that gets there. Nothing here edits the board it is given.
//  1. readWall finds which switches really work each load, by flipping them in the simulator.
//  2. diagnose lists every problem, with what caused it and what can be done.
//  3. repairs offers device swaps, or fewer switches, when the parts cannot do the job.
//  4. patchWall adds to the wiring in place. If that cannot work, solve() plans again but favors cables already there.
//  5. A plan is offered only if it passes every test and board rule.
const inWords=n=>['no','one','two','three','four','five','six','seven','eight'][n]||String(n);
const some=(n,one,many=one+'s')=>inWords(n)+' '+(n===1?one:many);
const andList=list=>list.length<2?list.join(''):list.slice(0,-1).join(', ')+' and '+list.at(-1);
const capital=s=>s[0].toUpperCase()+s.slice(1);
const KIND={switch:'single-pole',dimmer:'dimmer',photocell:'photocell',switch3:'3-way',switch4:'4-way',socket:'full hot outlet',fullsw:'full switch outlet',halfhot:'half-switched receptacle',gfci:'GFCI receptacle'};
const isWired=(b,id)=>b.routes.some(r=>r.a===id||r.z===id);
const sameSet=(x,y)=>x.length===y.length&&x.every(v=>y.includes(v));
const passes=w=>{const t=validate(w);return t.pass&&!checkRules(w,t.circuits).length};

// What works each load now: {ids} for switches that each flip it, {always}, {dead}, or {unclear}.
function readWall(b){
 const sw=b.parts.filter(p=>isSwitch(p)&&isWired(b,p.id)).map(p=>p.id),loads=b.parts.filter(isLoad),out={},seen=new Map(),wires=wiresOf(b);
 const ready=Object.fromEntries(b.parts.filter(p=>['gfci','disconnect','smoke'].includes(p.type)).map(p=>[p.id,!isAlarm(p)]));
 const look=on=>{const k=sw.map(id=>+on.has(id)).join('');if(!seen.has(k))seen.set(k,evaluate(b,{...ready,...Object.fromEntries(sw.map(id=>[id,on.has(id)]))},true,wires).loads);return seen.get(k)};
 // Flip each switch against several backgrounds to see which loads notice.
 const backs=[()=>false,()=>true,i=>i%2,i=>i%3===0,i=>i>>1&1,i=>i*5%7<3].map(f=>new Set(sw.filter((_,i)=>f(i)))),notice=Object.fromEntries(loads.map(p=>[p.id,new Set()]));
 for(const back of backs){const base=look(back);for(const id of sw){const next=new Set(back);if(!next.delete(id))next.add(id);const now=look(next);for(const p of loads)if(now[p.id]!==base[p.id])notice[p.id].add(id)}}
 for(const p of loads){
  const ids=sw.filter(id=>notice[p.id].has(id)),rest=!!look(new Set())[p.id];
  if(!ids.length){out[p.id]=rest?{ids,always:true}:{ids,dead:true};continue}
  let fair=ids.length<=8&&!(ids.length===1&&rest&&isSingle(partOf(b,ids[0])));
  for(let i=0;fair&&i<2**ids.length;i++){const on=ids.filter((_,j)=>i>>j&1);fair=look(new Set(on))[p.id]===(rest!==(on.length%2===1))}
  out[p.id]=fair?{ids}:{ids,unclear:true}}
 return out
}
// Loads that share a control, whether or not their switches can do it.
function controlGroups(b){
 const groups=new Map();
 for(const p of b.parts.filter(canShutOff)){const req=b.requirements[p.id];if(typeof req!=='string'||!req||req==='always')continue;
  const ids=b.parts.filter(s=>isSwitch(s)&&req.split('+').includes(s.id)).map(s=>s.id),k=ids.join('+');if(!ids.length)continue;
  if(!groups.has(k))groups.set(k,{ids,loads:[]});groups.get(k).loads.push(p.id)}
 return [...groups.values()]
}
// Fills in a missing control from the wiring, where the wiring leaves no doubt. Returns what it filled in.
function adoptWiring(b,read=readWall(b)){
 const out=[];
 for(const p of b.parts.filter(canShutOff)){
  if(b.requirements[p.id]||!isWired(b,p.id))continue;const now=read[p.id];if(now.dead||now.unclear)continue;
  if(now.always&&isSwitchedOutlet(p))continue;const req=now.always?'always':now.ids.join('+');if(!now.always&&!controlIds(b,req))continue;
  if(controlGroups(b).some(g=>!sameSet(g.ids,now.ids)&&g.ids.some(id=>now.ids.includes(id))))continue;
  b.requirements[p.id]=req;out.push(p.id+(now.always?' is always on':' is on '+andList(now.ids)))}
 return out
}
// The switches on the wall when they can only make one control: a single-pole, or one full 3-way or 4-way set.
function onlyControl(b){const ids=b.parts.filter(isSwitch).map(p=>p.id);return ids.length&&fitsJob(b,ids)?ids:null}
// A switched outlet with no switch chosen gets the only control there is. With more than one, the student picks.
function soleControl(b){
 const ids=onlyControl(b),list=ids&&partOf(b,ids[0]).type!=='dimmer'?b.parts.filter(p=>isSwitchedOutlet(p)&&!controlIds(b,b.requirements[p.id])?.length).map(p=>p.id):[];
 for(const id of list)b.requirements[id]=ids.join('+');
 return list.length?[andList(list)+(list.length===1?' works':' work')+' from '+andList(ids)+', the only '+(ids.length===1?'switch':'switches')+' here']:[]
}
// The usual shop board: one disconnect first, then one GFCI, and every light, switch and outlet on its load side. Smoke
// alarms are never on the GFCI. A wall gets this unless its own choices say otherwise. Returns what was filled in.
function boardSetup(b,force=false){
 if(b.mode||b.exercise||b.setup==='own')return [];
 const of=t=>b.parts.filter(p=>p.type===t),gfcis=of('gfci'),cuts=of('disconnect'),loads=b.parts.filter(canShutOff),r=rulesOf(b),picks=new Set(loads.map(p=>b.circuits?.[p.id]||''));
 // It only fits when everything may share one circuit.
 const one=picks.size<2&&!picks.has('own')&&loads.reduce((n,p)=>n+loadVA(b,p),0)<=circuitVA(b)&&(!r.outlets||loads.length<=r.outlets)&&(!r.separate||!mixedKinds(loads));
 const g=one&&gfcis.length===1&&b.requirements[gfcis[0].id]==='always'?gfcis[0].id:'',d=one&&cuts.length===1?cuts[0].id:'';
 const same=(m,n)=>JSON.stringify(Object.entries(m||{}).sort())===JSON.stringify(Object.entries(n||{}).sort()),alarms=b.parts.filter(isAlarm).map(p=>p.id),off=alarms.some(id=>b.cutoffs?.[id]);
 const want=g?Object.fromEntries(loads.filter(p=>p.id!==g).map(p=>[p.id,true])):gfcis.length?b.gfci:undefined;
 const cut=d?Object.fromEntries([...loads.map(p=>p.id),...(off?alarms:[])].map(id=>[id,d])):b.cutoffs,done=same(want,b.gfci)&&same(cut,b.cutoffs);
 // Choices made before this existed are kept as they are.
 if(!b.setup&&!done&&(Object.keys(b.gfci||{}).length||Object.keys(b.cutoffs||{}).length)){b.setup='own';return []}
 if(!g&&!d&&!b.setup)return [];
 // Wiring already on the wall is not overruled. The student is asked instead.
 if(!b.setup&&!done&&!force&&setupClash(b).length)return [];
 b.setup='auto';if(done)return [];
 if(want)b.gfci=want;else delete b.gfci;if(cut)b.cutoffs=cut;
 return setupText(b)
}
// Loads already wired another way than the usual setup would have them, on a wall where nobody has chosen.
function setupClash(b){
 if(b.setup||!b.routes.length)return [];const c=clone(b);if(!boardSetup(c,true).length)return [];const r=validate(c);
 return b.parts.filter(p=>canShutOff(p)&&r.circuits[p.id]&&r.errors.some(m=>m.startsWith(p.id+' · needs GFCI protection')||m.startsWith(p.id+' · stays on when'))).map(p=>p.id)
}
// The usual setup in words, for the wall as it is.
function setupText(b){
 const g=b.parts.filter(p=>p.type==='gfci'),d=b.parts.filter(p=>p.type==='disconnect'),one=x=>x.length===1&&x[0].id,rest=Object.keys(b.gfci||{}).length;
 return [...(one(g)&&rest?[one(g)+' protects every light, switch and outlet']:[]),...(one(d)&&Object.keys(b.cutoffs||{}).length?[one(d)+' comes first and shuts '+(one(g)&&rest?'that whole side':'everything after it')+' off']:[])]
}
// The one disconnect that could shut off the smoke alarms, while nobody has said whether it should.
function smokesOpen(b){const d=b.parts.filter(p=>p.type==='disconnect'),a=b.parts.filter(isAlarm);return !b.mode&&!b.exercise&&d.length===1&&a.length&&b.smokes!=='stay'&&!a.some(p=>b.cutoffs?.[p.id])?d[0].id:''}
function setSmokes(b,d,off){b.cutoffs={...b.cutoffs};for(const p of b.parts.filter(isAlarm))if(off)b.cutoffs[p.id]=d;else delete b.cutoffs[p.id];if(off)delete b.smokes;else b.smokes='stay'}
// Walls saved before outlets came in types. An old outlet on a switch becomes a full switch outlet, any other is full hot.
function sortOutlets(b){
 const open=b.parts.filter(p=>['socket','gfci'].includes(p.type)&&!b.requirements[p.id]);let read={};if(open.some(p=>isWired(b,p.id)))try{read=readWall(b)}catch{}
 for(const p of open){const now=read[p.id];if(!now?.ids.length)b.requirements[p.id]='always';else if(p.type==='socket'){p.type='fullsw';const req=now.ids.join('+');if(!now.unclear&&controlIds(b,req))b.requirements[p.id]=req}}
 for(const p of b.parts)if(p.type==='socket'&&b.requirements[p.id]!=='always')p.type='fullsw';else if(isSwitchedOutlet(p)&&b.requirements[p.id]==='always')delete b.requirements[p.id];
 return b
}
const wantTypes=n=>n===1?['switch']:['switch3','switch3',...Array(n-2).fill('switch4')];
// A dimmer or a photocell does a single-pole's job.
const jobType=p=>isSingle(p)?'switch':p.type;
const fitsJob=(b,ids)=>String(ids.map(id=>jobType(partOf(b,id))).sort())===String(wantTypes(ids.length).sort());

// Every problem with what is being asked for. \`actions\` are choices only the student can make.
function diagnose(b,read=readWall(b)){
 const out=[],add1=(code,parts,title,why,fix,actions=[])=>out.push({code,parts,title,why,fix,actions});
 const panels=b.parts.filter(p=>p.type==='panel'),groups=controlGroups(b),set=(ids,req)=>b=>{for(const id of ids)b.requirements[id]=req};
 if(panels.length!==1)add1('panel',panels.map(p=>p.id),panels.length?'There are '+inWords(panels.length)+' breaker panels.':'There is no breaker panel.','Every circuit here starts at one panel.',panels.length?'Remove the extra panel.':'Place a panel on the wall.');
 const joints=b.parts.filter(p=>p.type==='splice').map(p=>p.id);
 if(joints.length)add1('custom',joints,andList(joints)+(joints.length===1?' is a loose connector.':' are loose connectors.'),'The solver plans splices inside boxes only.','Remove '+(joints.length===1?'it':'them')+' and splice inside a junction box instead.');
 if(!b.parts.some(isLoad))add1('empty',[],'There is nothing to power yet.','A circuit needs at least one light, receptacle or alarm.','Place a load on the wall.');
 for(const p of b.parts.filter(canShutOff))if(!b.requirements[p.id]||!groups.some(g=>g.loads.includes(p.id))&&b.requirements[p.id]!=='always'){
  const now=read[p.id],wiredTo=isWired(b,p.id)&&now.ids.length?'Its wiring reaches '+andList(now.ids)+' now'+(now.unclear?', but they do not work it cleanly.':'.'):isWired(b,p.id)&&now.dead?'It has cable but gets no power now.':'It is not wired yet.';
  if(isSwitchedOutlet(p)){
   // Its type already says it is switched. The only question left is which switch.
   const used=new Set(groups.flatMap(g=>g.ids)),free=b.parts.filter(s=>isSwitch(s)&&!used.has(s.id)),ones=free.filter(s=>isSingle(s)&&s.type!=='dimmer').slice(0,4).map(s=>[s.id]),ways=free.filter(s=>!isSingle(s)).map(s=>s.id),picks=[...ones,...(ways.length>1&&fitsJob(b,ways)?[ways]:[])];
   const acts=[...groups.filter(g=>!g.ids.some(id=>partOf(b,id).type==='dimmer')).slice(0,3).map(g=>({label:'Same switch as '+andList(g.loads),set:set([p.id],g.ids.join('+'))})),...picks.map(ids=>({label:'Use '+andList(ids),set:set([p.id],ids.join('+'))}))];
   add1('missing',[p.id],'Which switch works '+p.id+'?',p.id+' is a '+KIND[p.type]+'. '+wiredTo,acts.length?'Choose one:':'Place a switch for it on the wall, or make it always hot.',acts.length?acts:[{label:'Make it a full hot outlet',set:b=>swapDevice(b,p.id,'socket')}]);continue}
  add1('missing',[p.id],p.id+' has no control chosen.','The solver cannot tell what should turn it on. '+wiredTo,'Choose one:',[...groups.slice(0,3).map(g=>({label:'Work it with '+andList(g.loads),set:set([p.id],g.ids.join('+'))})),{label:'Keep it always on',set:set([p.id],'always')}])}
 for(const g of groups){if(fitsJob(b,g.ids))continue;
  const n=g.ids.length,kinds=['switch3','switch4','switch','dimmer','photocell'].map(t=>[t,g.ids.filter(id=>partOf(b,id).type===t)]).filter(x=>x[1].length),who=andList(g.loads);
  const have=andList(kinds.map(([t,ids])=>some(ids.length,KIND[t])));
  if(n===1)add1('mix',g.ids,g.ids[0]+' is a '+KIND[partOf(b,g.ids[0]).type]+' working '+who+' by itself.','Control from one place takes a single-pole switch. A 3-way only moves power between two travelers, and a 4-way only crosses them, so each needs partners.','Swap it for a single-pole, or add switches to the group.');
  else add1('mix',g.ids,andList(g.ids)+' cannot all work '+who+' as they are.','Control from '+inWords(n)+' places takes two 3-ways, one at each end'+(n>2?', and '+some(n-2,'4-way')+' between them':'')+'. This group has '+have+'. '+(kinds.some(([t,ids])=>t==='switch3'&&ids.length>2)?'A 3-way in the middle has one common, so it cannot pass both travelers on.':kinds.some(([t])=>['switch','dimmer','photocell'].includes(t))?'A '+KIND[kinds.find(([t])=>['switch','dimmer','photocell'].includes(t))[0]]+' has no travelers, so it can only cut the others off.':'A 4-way at the end has no common for the feed or the light.'),'Swap '+some(wantTypes(n).length-matchCount(b,g.ids),'switch','switches')+', or use fewer.')}
 const shared=[...new Set(groups.flatMap(g=>g.ids))].filter(id=>groups.filter(g=>g.ids.includes(id)).length>1);
 if(shared.length){const mine=groups.filter(g=>g.ids.some(id=>shared.includes(id))),loads=mine.flatMap(g=>g.loads),all=b.parts.filter(s=>mine.some(g=>g.ids.includes(s.id))).map(s=>s.id);
  add1('conflict',shared,andList(shared)+(shared.length===1?' is':' are')+' in more than one group.',mine.map(g=>andList(g.loads)+' on '+andList(g.ids)).join(', and ')+'. One switch has one output, so it cannot work two groups on its own.','Choose one:',[{label:'Work '+andList(loads)+' together from '+andList(all),set:set(loads,all.join('+'))},
   ...mine.map(g=>{const others=mine.filter(o=>o!==g).map(o=>[o,o.ids.filter(id=>!g.ids.includes(id))]);return others.every(([,ids])=>ids.length)?{label:'Give '+andList(shared.filter(id=>g.ids.includes(id)))+' to '+andList(g.loads)+' only',set:x=>others.forEach(([o,ids])=>set(o.loads,ids.join('+'))(x))}:null}).filter(Boolean)])}
 // Supply problems are checked with the control problems set aside, so both show at once.
 if(panels.length===1&&!joints.length&&b.parts.some(isLoad)){
  const c=clone(b),bad=new Set(out.flatMap(p=>p.code==='missing'?p.parts:['mix','conflict'].includes(p.code)?groups.filter(g=>g.ids.some(id=>p.parts.includes(id))).flatMap(g=>g.loads):[]));
  for(const id of bad){c.requirements[id]='always';if(isSwitchedOutlet(partOf(c,id)))partOf(c,id).type='socket'}
  const found=[],no=m=>found.push(m);if(breakerTooBig(b))no('14 gauge cable needs a breaker of 15 A or less. Change it in Circuits and rules.');
  try{const units=powerUnits(c,no),shares=shareSupplies(c,units,no);if(!found.length)assignCircuits(c,shares)}catch(e){no(e.message)}
  for(const m of new Set(found)){const gfci=/needs GFCI protection\. Place a GFCI/.test(m);add1(gfci?'gfci':'supply',[],m,'','')}}
 return out
}
function matchCount(b,ids){const left=wantTypes(ids.length);return ids.filter(id=>{const i=left.indexOf(jobType(partOf(b,id)));if(i<0)return false;left.splice(i,1);return true}).length}

// Ways to make the parts fit the job. Each is a copy of the wall with devices swapped or a switch left out.
function repairs(b,problems,read){
 const sets=[];
 for(const g of controlGroups(b).filter(g=>!fitsJob(b,g.ids))){
  const list=[],n=g.ids.length,now=read[g.loads.find(id=>isWired(b,id))]?.ids||[];
  const option=types=>{const swaps=g.ids.map((id,i)=>({id,from:partOf(b,id).type,to:types[i]})).filter(s=>s.from!==s.to);return {swaps,cost:swaps.reduce((c,s)=>c+10+(isWired(b,s.id)?25:0),0)}};
  if(n===1)list.push(option(['switch']));
  else for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)list.push(option(g.ids.map((_,k)=>k===i||k===j?'switch3':'switch4')));
  list.sort((x,y)=>x.cost-y.cost);list.splice(3);
  // Or leave out the switches that do not fit, if two 3-ways remain.
  const of=t=>g.ids.filter(id=>jobType(partOf(b,id))===t).sort((x,y)=>now.includes(y)-now.includes(x)),ends=of('switch3').slice(0,2),keep=ends.length===2?g.ids.filter(id=>ends.includes(id)||of('switch4').includes(id)):of('switch').slice(0,1);
  if(keep.length&&keep.length<n)list.push({swaps:[],drop:{loads:g.loads,ids:keep,left:g.ids.filter(id=>!keep.includes(id))},cost:1e3});
  sets.push(list)}
 if(problems.some(p=>p.code==='gfci')){const need=b.parts.filter(p=>b.gfci?.[p.id]),near=p=>Math.min(...need.map(q=>p===q?0:apart(p,q)));
  const list=b.parts.filter(p=>p.type==='socket'&&b.requirements[p.id]==='always'&&!b.cutoffs?.[p.id]).sort((x,y)=>near(x)-near(y)).slice(0,2).map(p=>({swaps:[{id:p.id,from:'socket',to:'gfci'}],cost:10}));if(!list.length)return [];sets.push(list)}
 if(!sets.length)return [{board:b,swaps:[],drops:[]}];
 // The best of each, then one change at a time from that.
 const picks=[sets.map(s=>s[0])];sets.forEach((s,i)=>s.slice(1).forEach(o=>picks.push(picks[0].map((p,j)=>j===i?o:p))));
 return picks.map(pick=>{const c=clone(b),swaps=pick.flatMap(o=>o.swaps),drops=pick.map(o=>o.drop).filter(Boolean);
  for(const s of swaps){const p=partOf(c,s.id);p.type=s.to;if(s.to==='gfci'){p.on=true;delete c.gfci?.[s.id]}}
  for(const d of drops)for(const id of d.loads)c.requirements[id]=d.ids.join('+');return {board:c,swaps,drops}})
}

// Wires joined end to end, with every switch, GFCI and disconnect taken out. What is still live here is always live.
function bareNets(b){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k};
 for(const r of b.routes)for(const c of r.cores){const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(!a||!z)continue;const x=find(a),y=find(z);if(x!==y)parent.set(y,x)}
 for(const {a,z} of bondsOf(b)){const x=find(a),y=find(z);if(x!==y)parent.set(y,x)}
 return find
}
// Wiring on the wall that is not the kind chosen for it.
const wrongMethod=b=>b.routes.some(r=>!!r.bx!==(methodOf(b)==='bx'));
// Adds new parts to the wiring in place, leaving every other cable and connection alone. Throws when that cannot work.
function patchWall(target,old,read,was){
 const w=clone(target),at=id=>partOf(w,id),src=w.parts.find(p=>p.type==='panel'),circ={...was},most=circuitVA(w),r=rulesOf(w);
 if(w.method&&wrongMethod(w))stop('The cables change to '+(w.method==='bx'?'BX':'Romex'));
 Object.assign(w,{power:false,tripped:false,breakerOpen:false});for(const p of w.parts){if(['gfci','disconnect'].includes(p.type))p.on=true;if(isAlarm(p))p.on=false}
 for(const p of w.parts)if(isWired(w,p.id)&&partOf(old,p.id).type!==p.type&&p.type!=='gfci')stop(p.id+' changes type');
 const hotOf=p=>({switch:'A',dimmer:'A',photocell:'A',switch3:'C',switch4:'A1'})[p.type]||'L',fresh=id=>!isWired(w,id);
 function land(p,c,k,node){
  if(node==='cap'){const taped=tapedWhites(w),s=splicesOf(p).find(s=>partEnds(w,p.id).some(e=>e.c!==c&&!taped.has(e.r.id+':'+e.c.id)&&e.c.color==='White'&&e.c[e.k]===s.id));if(!s)return capTogether(p,[{c,k}]);node=s.id}
  c[k]=node;const s=splicesOf(p).find(s=>s.id===node);if(!s)return;
  const n=partEnds(w,p.id).filter(e=>e.c[e.k]===node).length;s.cap=Object.keys(CAPS).find(x=>CAPS[x].max>=n)||stop(p.id+' has no room under a cap');if(n>1)delete s.spare}
 function run(p,q,kind,from,to){const x=cable(w,p.id,q.id,[],kindFor(w,p.id,q.id,kind));for(const c of x.cores){land(p,c,'a',from[c.color]);land(q,c,'z',to[c.color])}return x}
 const room=(p,wires)=>{const e=partEnds(w,p.id),g=e.filter(x=>x.c.color==='Green').length;return (p===src||w.routes.filter(x=>x.a===p.id||x.z===p.id).length<holesOf(p).length)&&boxSpace(p,e.length-g+wires,groundsAt(w,p.id,e)+1)<=boxLimit(w,p)+1e-9};
 // Can these loads join this circuit under the board rules?
 const allowed=(circuit,ids)=>{const on=w.parts.filter(p=>circ[p.id]===circuit&&!ids.includes(p.id)),all=[...on,...ids.map(at)],want=ids.map(id=>w.circuits?.[id]).filter(Boolean);
  return all.reduce((n,p)=>n+loadVA(w,p),0)<=most&&(!r.outlets||all.length<=r.outlets)&&(!r.separate||!mixedKinds(all))&&want.every(x=>x==='own'?!on.length:x===circuit)&&!on.some(p=>w.circuits?.[p.id]==='own')};
 // The nearest box with the right hot, neutral and ground, and room for one more cable.
 function nearest(q,zones,wires,only=()=>true){
  const find=bareNets(w),ground=find(key(src.id,'G'));let best=null;
  for(const z of zones)for(const p of w.parts){
   if(p===q||!only(p)||(!isWired(w,p.id)&&p!==src)||(z.panel&&p!==src)||!room(p,wires))continue;
   const on=net=>terminalsOf(p).find(t=>find(key(p.id,t))===find(net)),h=z.panel?z.hot.split('.')[1]:on(z.hot),n=on(z.neutral),g=on(key(src.id,'G'));if(!h||!n||!g||find(key(p.id,g))!==ground)continue;
   const cost=apart(p,q)+(z.panel?2500:p===src?1500:0);if(!best||cost<best.cost)best={p,z,cost,from:{Black:h,White:n,Green:g}}}
  return best}
 function supply(ids){
  const guard=ids.some(id=>w.gfci?.[id]&&at(id).type!=='gfci'),hots=hotsOf(src),N=key(src.id,'N');
  const zones=guard?w.parts.filter(p=>p.type==='gfci'&&isWired(w,p.id)&&circ[p.id]).map(p=>({hot:key(p.id,'LH'),neutral:key(p.id,'LN'),circuit:circ[p.id]})):[...hots.map((t,i)=>({hot:key(src.id,t),neutral:N,circuit:CIRCUITS[i]})),...(hots.length<3?[{hot:key(src.id,HOTS[hots.length]),neutral:N,circuit:CIRCUITS[hots.length],panel:true}]:[])];
  return zones.filter(z=>allowed(z.circuit,ids))}
 function take(s,ids){if(s.z.panel)src.circuits=hotsOf(src).length+1;for(const id of ids)circ[id]=s.z.circuit}
 const feedTo=(p)=>({Black:hotOf(p),White:noNeutral(p)?'cap':'N',Green:'G'});
 // Hangs loads on one network, nearest first.
 function join(ids,zones){if(ids.some(id=>at(id).type==='halfhot'))stop('A half-hot outlet needs two hots');const left=new Set(ids);while(left.size){let best=null;for(const id of left){const s=nearest(at(id),zones(),2);if(s&&(!best||s.cost<best.s.cost))best={id,s}}if(!best)stop('No box has room');run(best.s.p,at(best.id),'14/2',best.s.from,feedTo(at(best.id)));circ[best.id]??=best.s.z.circuit;left.delete(best.id)}}

 const always=w.parts.filter(p=>isLoad(p)&&w.requirements[p.id]==='always').sort((p,q)=>(q.type==='gfci')-(p.type==='gfci'));
 for(const p of always)if(!fresh(p.id)&&!read[p.id].always)stop(p.id+' needs rewiring');
 for(const list of [always.filter(p=>!isAlarm(p)),always.filter(isAlarm)]){const left=new Set(list.filter(p=>fresh(p.id)));
  while(left.size){let best=null;const linked=p=>isAlarm(p)&&w.parts.some(q=>isAlarm(q)&&isWired(w,q.id));
   for(const p of left){const s=linked(p)?nearest(p,supply([p.id]),3,isAlarm):nearest(p,supply([p.id]),2);if(s&&(!best||s.cost<best.s.cost))best={p,s}}
   if(!best)stop('No box can feed '+[...left][0].id);const {p,s}=best,link=linked(p);take(s,[p.id]);run(s.p,p,link?'14/3':'14/2',{...s.from,Red:'I'},{...feedTo(p),Red:'I'});left.delete(p)}}

 for(const g of controlGroups(w)){
  const have=g.loads.filter(id=>!fresh(id)),need=g.loads.filter(fresh);
  if(have.length){
   const now=read[have[0]];if(now.unclear||now.dead||!now.ids.length||!have.every(id=>sameSet(read[id].ids,now.ids)&&!read[id].unclear)||!now.ids.every(id=>g.ids.includes(id)))stop(andList(g.loads)+' needs rewiring');
   const more=g.ids.filter(id=>!now.ids.includes(id));if(more.length)insert(now.ids,more);
   if(need.length&&!allowed(circ[have[0]],need))stop('No circuit has room');for(const id of need)circ[id]=circ[have[0]];
   join(need,()=>[{hot:key(have[0],at(have[0]).type==='halfhot'?'S':'L'),neutral:key(have[0],'N'),circuit:circ[have[0]]}]);continue}
  if(g.ids.some(id=>!fresh(id)))stop(andList(g.ids)+' needs rewiring');
  const line=switchPath(w,g.ids),ways=(line.length>1?[line,[...line].reverse()]:[line]).map(path=>({path,s:nearest(at(path[0]),supply(g.loads),2),out:Math.min(...g.loads.map(id=>apart(at(id),at(path.at(-1)))))})).filter(x=>x.s).sort((x,y)=>x.s.cost+x.out-y.s.cost-y.out);
  if(!ways.length)stop('No box can feed '+g.ids[0]);const {path,s}=ways[0];take(s,g.loads);run(s.p,at(path[0]),'14/2',s.from,feedTo(at(path[0])));
  for(let i=1;i<path.length;i++)run(at(path[i-1]),at(path[i]),'14/3',out(path[i-1]),into(path[i]));
  const last=path.at(-1),cap=isPhotocell(at(last))?'N':splicesOf(at(last)).find(s=>partEnds(w,last).some(e=>e.c.color==='White'&&e.c[e.k]===s.id))?.id||stop('No neutral at '+last);
  join(g.loads,()=>[{hot:key(last,path.length>1?'C':'B'),neutral:key(last,cap),circuit:s.z.circuit}])}
 return w;

 function out(id){return at(id).type==='switch4'?{Black:'B1',Red:'B2',White:'cap',Green:'G'}:{Black:'T1',Red:'T2',White:'cap',Green:'G'}}
 function into(id){return at(id).type==='switch4'?{Black:'A1',Red:'A2',White:'cap',Green:'G'}:{Black:'T1',Red:'T2',White:'cap',Green:'G'}}
 // Opens one traveler cable and runs it through the new 4-ways instead.
 function insert(had,more){
  if(had.length<2||!more.every(id=>fresh(id)&&at(id).type==='switch4'))stop('The switches need rewiring');
  const pass=(x,k)=>x.cores.filter(c=>['Black','Red'].includes(c.color)).every(c=>/^[TAB][12]$/.test(c[k])),spots=w.routes.filter(x=>had.includes(x.a)&&had.includes(x.z)&&cableSize(cableKind(x))==='14/3'&&pass(x,'a')&&pass(x,'z'));
  let best=null;
  for(const x of spots){const walk=(here,left,path,cost)=>{if(best&&cost>=best.cost)return;if(!left.length){cost+=apart(at(here),at(x.z));if(!best||cost<best.cost)best={x,path,cost};return}
    for(const id of [...left].sort((m,n)=>apart(at(here),at(m))-apart(at(here),at(n))).slice(0,left.length>5?2:9))walk(id,left.filter(v=>v!==id),[...path,id],cost+apart(at(here),at(id)))};walk(x.a,more,[],-apart(at(x.a),at(x.z)))}
  if(!best)stop('No traveler cable to open');
  const {x,path}=best,ends=k=>Object.fromEntries(x.cores.map(c=>[c.color,c[k]])),from=ends('a'),to=ends('z');w.routes=w.routes.filter(y=>y!==x);
  const chain=[x.a,...path,x.z];for(let i=1;i<chain.length;i++)run(at(chain[i-1]),at(chain[i]),'14/3',i===1?from:out(chain[i-1]),i===chain.length-1?to:into(chain[i]))}
}
// Where every wire at a part lands. Wires under a cap are named by the wires they share it with.
function landing(b,id,refs){
 const ends=partEnds(b,id).filter(e=>!refs||refs.has(e.ref)),out={};
 for(const e of ends){const at=e.c[e.k];out[e.ref]=!at?'':getSplice(b,id,at)?(getSplice(b,id,at).tight?'cap ':'open ')+ends.filter(o=>o.c[o.k]===at).map(o=>o.ref).sort().join():at}
 return out
}
// Lines a new plan up with the wall it came from: the same cables stay the same cables, landed as they were.
function reconcile(old,w){
 const pool=[...old.routes],took=new Map();
 const flip=r=>{[r.a,r.z]=[r.z,r.a];r.cores.forEach(c=>{[c.a,c.z]=[c.z,c.a]})};
 for(const r of w.routes){
  const fit=o=>cableKind(o)===cableKind(r)&&sameSet([o.a,o.z],[r.a,r.z]),score=o=>o.cores.reduce((n,c)=>{const m=r.cores.find(x=>x.color===c.color),k=o.a===r.a?['a','z']:['z','a'];return n+(c.a===m[k[0]])+(c.z===m[k[1]])},0);
  const o=pool.filter(fit).sort((x,y)=>score(y)-score(x))[0];if(!o)continue;pool.splice(pool.indexOf(o),1);if(o.a!==r.a)flip(r);
  r.id=o.id;r.bends=clone(o.bends);const cores=o.cores.map(c=>r.cores.find(x=>x.color===c.color));cores.forEach((c,i)=>c.id=o.cores[i].id);r.cores=cores;took.set(r,old.routes.indexOf(o))}
 w.routes.sort((x,y)=>(took.get(x)??1e6)-(took.get(y)??1e6));
 const ids=(b,id)=>b.routes.filter(r=>r.a===id||r.z===id).map(r=>r.id).sort().join();
 const back=id=>{const p=partOf(w,id),q=partOf(old,id),was=Object.fromEntries(partEnds(old,id).map(e=>[e.ref,e.c[e.k]]));for(const e of partEnds(w,id))e.c[e.k]=was[e.ref];if(q.splices)p.splices=clone(q.splices);else delete p.splices};
 const list=w.parts.filter(p=>{const q=partOf(old,p.id);return q.type===p.type&&ids(old,p.id)&&ids(old,p.id)===ids(w,p.id)&&partEnds(old,p.id).every(e=>committed(old,e.r,e.c,e.k))&&JSON.stringify(landing(old,p.id))!==JSON.stringify(landing(w,p.id))}).map(p=>p.id);
 const keep=()=>JSON.stringify([w.parts,w.routes]),restore=s=>{[w.parts,w.routes]=JSON.parse(s)};
 if(list.length){const s=keep();list.forEach(back);if(!passes(w)){restore(s);for(const id of list.slice(0,8)){const s=keep();back(id);if(!passes(w))restore(s)}}}
 return w
}
// What a plan changes on the wall.
function compareWalls(old,w){
 const had=new Set(old.routes.map(r=>r.id)),has=new Set(w.routes.map(r=>r.id)),kept=w.routes.filter(r=>had.has(r.id)),added=w.routes.filter(r=>!had.has(r.id)),removed=old.routes.filter(r=>!has.has(r.id));
 const refs=new Set(kept.flatMap(r=>r.cores.flatMap(c=>['a','z'].map(k=>r.id+':'+c.id+':'+k)))),moved=[];
 for(const p of w.parts){const x=landing(old,p.id,refs),y=landing(w,p.id,refs),ends=Object.keys(y).filter(k=>x[k]!==y[k]);if(ends.length)moved.push({id:p.id,ends})}
 const swaps=w.parts.filter(p=>partOf(old,p.id).type!==p.type).map(p=>({id:p.id,from:partOf(old,p.id).type,to:p.type}));
 return {kept,added,removed,moved,swaps,circuits:Math.max(0,hotsOf(w.parts.find(p=>p.type==='panel')).length-hotsOf(old.parts.find(p=>p.type==='panel')).length)}
}
function planChange(target,old,read,was){
 const tidy=w=>Object.assign(w,{id:old.id,name:old.name,power:false,tripped:false,breakerOpen:false});let why;
 if(old.routes.length){
  try{const w=tidy(patchWall(target,old,read,was));if(passes(w))return {w}}catch{}
  for(const circuits of [was,{}])try{const w=tidy(reconcile(old,solve(target,{from:old,was:circuits})));if(passes(w))return {w}}catch(e){why??=e.message}}
 try{const w=tidy(reconcile(old,solve(target)));if(passes(w))return {w}}catch(e){why??=e.message}
 return {why:why||'No wiring plan passed every test.'}
}
// Everything the solver screen needs: what is wrong now, and the tested plans that would put it right, best first.
function planWork(b){
 const old=clone(b),read=readWall(old),target=clone(b),assumed=adoptWiring(target,read),sole=soleControl(target),problems=diagnose(target,read);
 const out={old,read,assumed,problems,plans:[],faults:wallFaults(old)},blocked=problems.some(p=>!['mix','gfci'].includes(p.code));if(blocked)return out;
 const was=old.routes.length?validate(old).circuits:{};let why;
 for(const {board,swaps,drops} of repairs(target,problems,read)){
  const {w,why:no}=planChange(board,old,read,was);if(!w){why??=no;continue}
  const d=compareWalls(old,w),test=validate(w),far=d.added.reduce((n,r)=>n+apart(partOf(w,r.a),partOf(w,r.z)),0);
  out.plans.push({w,drops,test,...d,cost:(drops.length?1e6:0)+d.swaps.length*300+d.removed.length*800+d.added.length*400+d.moved.length*60+far})}
 out.plans.sort((x,y)=>x.cost-y.cost);const sure=new Set();out.plans=out.plans.filter(p=>{const k=JSON.stringify([p.swaps,p.w.requirements]);return !sure.has(k)&&sure.add(k)}).slice(0,4);
 if(!out.plans.length)problems.push({code:'failed',parts:[],title:'No safe plan was found for this wall.',why:why||'None of the swaps the solver tried passed every test.',fix:'Your wall has not been changed. Try moving a device, checking your choices in Circuits and rules, or asking for less at once.',actions:[]});
 return out
}
// Faults in the wiring as it stands, apart from what is still being asked for.
function wallFaults(b){
 if(!b.routes.length)return [];const ready=Object.fromEntries(b.parts.filter(p=>['gfci','disconnect'].includes(p.type)).map(p=>[p.id,true])),r=evaluate(b,ready,true);
 return r.issues.filter(m=>!b.parts.some(p=>!isWired(b,p.id)&&m.startsWith(p.id+' ')))
}
const planState=p=>p.drops.length?'Possible with fewer switches':p.swaps.length?'Possible with '+some(p.swaps.length,'device swap'):p.circuits?'Possible with '+some(p.circuits,'more circuit'):p.removed.length||p.moved.length?'Possible with some rewiring':p.added.length?'Possible. It only needs new cable':'Your wall already does this';
// What the student is after, in one line for each group that changes.
function planGoal(b,read){
 const lines=controlGroups(b).filter(g=>!g.loads.every(id=>!read[id].unclear&&sameSet(read[id].ids,g.ids))).map(g=>andList(g.loads)+(g.loads.length===1?' works':' work')+' from '+(g.ids.length===1?g.ids[0]:andList(g.ids)+', and any one switch changes '+(g.loads.length===1?'it':'them')));
 const on=b.parts.filter(p=>b.requirements[p.id]==='always'&&!read[p.id].always).map(p=>p.id);if(on.length)lines.push(andList(on)+(on.length===1?' is':' are')+' always powered');
 return lines.length?lines.map(x=>capital(x)+'.').join(' '):'Keep every light and receptacle working as it does now.'
}
// Where one wire goes, in words.
function spotText(w,p,e){
 const at=e.c[e.k],s=getSplice(w,p.id,at);if(!s)return 'on '+terminalLabel(p,at);if(s.spare)return 'capped off by itself';
 return 'under a cap with '+andList(partEnds(w,p.id).filter(o=>o!==e&&o.ref!==e.ref&&o.c[o.k]===at).map(o=>o.c.color.toLowerCase()+' from '+o.other))
}
function planSteps(old,p){
 const {w}=p,taped=tapedWhites(w),hue=(r,c)=>c.color.toLowerCase()+(taped.has(r.id+':'+c.id)?' (a traveler, marked with black tape)':''),out=['Turn the power off and leave it off until the last step.'],ends=(r,k)=>{const q=partOf(w,r[k]);return 'At '+q.id+': '+r.cores.map(c=>hue(r,c)+' '+spotText(w,q,partEnds(w,q.id).find(e=>e.r===r&&e.c===c&&e.k===k))).join(', ')+'.'};
 for(const s of p.swaps)out.push('Swap '+s.id+' from a '+KIND[s.from]+' to a '+KIND[s.to]+'.');
 for(const r of p.removed)out.push('Remove the '+cableKind(r)+' from '+r.a+' to '+r.z+'.');
 for(const r of p.added)out.push('Run '+cableKind(r)+' from '+r.a+' to '+r.z+'.\n'+ends(r,'a')+'\n'+ends(r,'z'));
 for(const m of p.moved){const q=partOf(w,m.id);out.push('At '+m.id+', move '+andList(partEnds(w,m.id).filter(e=>m.ends.includes(e.ref)).map(e=>'the '+hue(e.r,e.c)+' from '+e.other+' '+spotText(w,q,e)))+'.')}
 if(p.circuits)out.push('At the panel, '+some(p.circuits,'more breaker is','more breakers are')+' now in use.');
 out.push('Turn the power on and flip every switch. Then run Test.');return out
}
