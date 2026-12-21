// How the wires are landed. It is the same in every switch position, so a test of many positions reads it once.
function wiresOf(b){
 const issues=[],links=[];
 for(const r of b.routes)for(const c of r.cores){let open=false;
 for(const k of ['a','z']){const p=partOf(b,r[k]);if(!p||committed(b,r,c,k)||(!c[k]&&p.type!=='jbox'))continue;open=true;issues.push(p.id+' · '+c.color.toLowerCase()+' conductor from '+r[k==='a'?'z':'a']+(c[k]?' is in '+c[k]+', which has no seated cap':' is loose'))}
 if(['a','z'].some(k=>!c[k]&&partOf(b,r[k])?.type!=='jbox')){issues.push(r.a+' → '+r.z+' · loose '+c.color.toLowerCase()+' conductor');open=true}
 if(open)continue;
 const ok=['a','z'].every(k=>{const p=partOf(b,r[k]);return p&&terminalsOf(p).includes(c[k])});if(!ok){issues.push('Invalid terminal on '+r.a+' → '+r.z);continue}links.push([committed(b,r,c,'a'),committed(b,r,c,'z'),r,c])}
 for(const p of b.parts)for(const s of splicesOf(p))if(s.tight&&!s.spare&&partEnds(b,p.id).filter(e=>e.c[e.k]===s.id).length<2)issues.push(p.id+' · '+s.id+' holds only one conductor');
 // Power comes in with a ground wire inside, so the whole project is grounded back to the panel.
 for(const r of b.routes)if(r.bx&&bringsPower(b,r.a,r.z)&&!r.cores.some(c=>c.color==='Green'))issues.push(r.a+' → '+r.z+' · needs a ground wire inside. BX that brings power in from the panel or a disconnect always has one');
 return {issues,links,bonds:bondsOf(b).map(x=>[x.a,x.z])}
}
function evaluate(b,states={},energized=b.power&&!b.tripped&&!b.breakerOpen,wires=wiresOf(b)){
 const issues=[...wires.issues],links=wires.links,faults=[],unsupported=[],loads={},halves={},dim={},circuits={},sounding={},sources=b.parts.filter(p=>p.type==='panel');
 // Electrical nets, with the contacts of some devices held open.
 const isOn=p=>states[p.id]??p.on,locked=new Set(),pairs=off=>b.parts.filter(p=>!off.has(p.id)).flatMap(p=>contacts(p,isOn(p)).map(c=>c.map(t=>key(p.id,t))));
 const nets=off=>{const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k};for(let [a,z] of [...links,...wires.bonds,...pairs(off)]){a=find(a);z=find(z);if(a!==z)parent.set(z,a)}return find};
 let find=nets(locked);
 if(sources.length!==1){unsupported.push('Exactly one breaker panel is required');return {issues,unsupported,loads,halves:{},dim,circuits,faults,sounding,groups:[],joined:[],short:false}}
 const net=(p,t)=>find(key(p.id,t)),src=sources[0],hots=hotsOf(src),gfcis=b.parts.filter(p=>p.type==='gfci'&&isOn(p));
 // A GFCI fed on its LOAD terminals will not set, so nothing passes through it.
 for(const g of gfcis){const f=nets(new Set([...locked,g.id])),hot=t=>hots.some(h=>f(key(src.id,h))===f(key(g.id,t)));if(hot('LH')&&!hot('L'))locked.add(g.id)}
 if(locked.size)find=nets(locked);
 // A photocell only works with its own neutral, and with the feed on its input. Otherwise it never closes.
 for(const p of b.parts.filter(p=>isPhotocell(p)&&!isIdle(b,p))){const f=nets(new Set([...locked,p.id])),at=t=>f(key(p.id,t)),live=t=>hots.some(h=>f(key(src.id,h))===at(t));
  const why=at('N')!==f(key(src.id,'N'))?'needs a neutral to work. Land a white neutral on it':live('B')&&!live('A')?'is wired backward. The hot goes on Hot in, and the light on To light':'';if(why){issues.push(p.id+' · '+why);locked.add(p.id)}}
 if(locked.size)find=nets(locked);
 const live=hots.map(t=>net(src,t)),n=net(src,'N'),g=net(src,'G'),short=live.includes(n)||live.includes(g);
 if(short)issues.push(src.id+' · line short to '+(live.includes(n)?'neutral':'ground'));
 live.forEach((l,i)=>{const j=live.indexOf(l);if(j<i)issues.push(src.id+' · circuits '+CIRCUITS[j]+' and '+CIRCUITS[i]+' are connected together')});
 if(n===g)issues.push(src.id+' · neutral and equipment ground connected downstream');
 for(const r of b.routes)for(const c of r.cores){
   const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(c.color==='Green'&&a&&z&&find(a)!==g)issues.push(r.a+' → '+r.z+' · grounding conductor outside ground net');
 }
 for(const p of b.parts){if(postsOf(p).includes('G')&&net(p,'G')!==g&&!isIdle(b,p)&&(p.type!=='jbox'||partEnds(b,p.id).length))issues.push(p.id+' · open equipment ground');
 if(!isLoad(p))continue;
 if(locked.has(p.id)){issues.push(p.id+' · power is on the LOAD terminals, so it will not set. Move it to LINE');loads[p.id]=false;continue}
 // A half-switched receptacle: `loads` is its top half, the one its switch works. `halves` has both.
 const half=p.type==='halfhot',s=half?net(p,'S'):null,a=net(p,'L'),z=net(p,'N'),reverse=a===n&&live.includes(z),known=[...live,n,g],feed=live.indexOf(reverse?z:a)>=0||!half?live.indexOf(reverse?z:a):live.indexOf(s);
 if(feed>=0)circuits[p.id]=CIRCUITS[feed];
 if(reverse)issues.push(p.id+' · reversed polarity');
 if(z!==n&&!reverse)issues.push(p.id+' · missing neutral return');
 if(!known.includes(a)&&!known.includes(z)&&a!==z)unsupported.push(p.id+' · floating load network');
 const works=t=>!!(energized&&!short&&(p.type!=='gfci'||isOn(p))&&((live.includes(t)&&z===n)||reverse));
 if(half){halves[p.id]={top:works(s),bottom:works(a)};loads[p.id]=halves[p.id].top}else loads[p.id]=works(a)}
 // A light is dimmed by a dimmer when it would go out without it.
 for(const d of b.parts.filter(p=>p.type==='dimmer'&&isOn(p)&&!isIdle(b,p))){const f=nets(new Set([...locked,d.id])),hot=hots.map(h=>f(key(src.id,h)));for(const p of b.parts)if(isLoad(p)&&(p.type==='halfhot'?['S','L']:['L']).some(t=>live.includes(net(p,t))&&!hot.includes(f(key(p.id,t))))){dim[p.id]=Math.min(dim[p.id]??1,dimLevel(d)/100);if(p.type!=='light')issues.push(p.id+' · is fed through dimmer '+d.id+'. A dimmer is for lights only')}}
 const groups=alarmGroups();
 // A GFCI trips when the current going out on its hot does not all come back on its neutral.
 if(!short)for(const g of gfcis){if(locked.has(g.id)||!live.includes(net(g,'L')))continue;
  const f=nets(new Set([...locked,g.id])),ahead=[...hots,'N'].map(t=>f(key(src.id,t))),fed=(p,t)=>[...live,n].includes(net(p,t)),past=(p,t)=>!ahead.includes(f(key(p.id,t)));
  const split=b.parts.find(p=>isLoad(p)&&p!==g&&fed(p,'L')&&fed(p,'N')&&past(p,'L')!==past(p,'N'));
  const why=f(key(g.id,'LN'))===f(key(src.id,'G'))?'a neutral touches ground after it':!past(g,'LH')||!past(g,'LN')?'a LOAD wire is also tied to the wiring ahead of it':split?split.id+' needs both its hot and its neutral from the LOAD side':'';
  if(why){faults.push({id:g.id,why});issues.push(g.id+' · will trip because '+why)}}
 if(hots.length>1&&!short)neutralIssues(b,src,pairs(locked),links,circuits).forEach(m=>issues.push(m));
 return {issues,unsupported,loads,halves,dim,circuits,faults,sounding,groups,joined:pairs(locked),short}
 // Alarms whose signal wires meet. Smoke at one (its `on`) sounds every powered alarm in its group.
 function alarmGroups(){
  const found=new Map();
  for(const p of b.parts.filter(isAlarm)){
   const s=net(p,'I'),bad=live.includes(s)?'the hot':s===n?'a neutral':s===g?'a ground':'';
   if(bad)issues.push(p.id+' · signal wire is tied to '+bad+'. Join it only to the other alarms');
   const k=bad?p.id:s;found.set(k,[...(found.get(k)||[]),p])}
  for(const list of found.values()){
   const on=[...new Set(list.map(p=>circuits[p.id]).filter(Boolean))].sort();if(on.length>1)issues.push(list.map(p=>p.id).join(', ')+' · interconnected alarms are on '+on.join(' and ')+'. Keep them on one circuit');
   for(const p of list)sounding[p.id]=!!loads[p.id]&&list.some(q=>loads[q.id]&&isOn(q)&&circuits[q.id]===circuits[p.id])}
  return [...found.values()].map(list=>list.map(p=>p.id))
 }
}
// White wires working as travelers. They can be live, so they are marked with black tape wherever they are drawn.
function tapedWhites(b){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},whites=[],out=new Set();
 for(const r of b.routes)for(const c of r.cores){const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(a&&z){const x=find(a),y=find(z);if(x!==y)parent.set(y,x)}if(c.color==='White'&&(a||z))whites.push([r.id+':'+c.id,a||z])}
 if(!whites.length)return out;
 const nets=on=>new Set(b.parts.flatMap(p=>postsOf(p).filter(t=>on(p,t)).map(t=>find(key(p.id,t))))),carry=nets((p,t)=>isSwitch(p)&&TRAVELERS.includes(t)),neutral=nets((p,t)=>['N','LN'].includes(t));
 for(const [id,node] of whites){const n=find(node);if(carry.has(n)&&!neutral.has(n))out.add(id)}
 return out
}
// A switch or disconnect with no cable yet does nothing, so it is not a fault.
const isIdle=(b,p)=>isOperated(p)&&!b.routes.some(r=>r.a===p.id||r.z===p.id);
// The switch positions to test, starting with every switch off. Up to eight switches get every combination. On a bigger
// wall each group gets every combination of its own switches, with all the others off and then on.
function switchStates(b,sw){
 const all=ids=>Array.from({length:2**ids.length},(_,i)=>Object.fromEntries(ids.map((id,j)=>[id,!!(i&(1<<j))]))),ids=sw.map(s=>s.id);
 if(ids.length<=8)return {list:all(ids),every:true};
 const groups=new Map();for(const p of b.parts.filter(isLoad)){const g=controlIds(b,b.requirements[p.id]);if(g?.length)groups.set([...g].sort().join(),g)}
 const used=new Set([...groups.values()].flat()),sets=[...groups.values(),...ids.filter(id=>!used.has(id)).map(id=>[id])];
 const rest=v=>Object.fromEntries(ids.map(id=>[id,v]));
 return {list:[rest(false),...sets.filter(g=>g.length<=8).flatMap(g=>[false,true].flatMap(v=>all(g).map(s=>({...rest(v),...s}))))],every:false,tooBig:sets.find(g=>g.length>8)}
}
// Every neutral meets at the panel bar, so that bar is taken apart here. Away from the panel, each circuit's
// neutral must stay separate and return beside its own hot.
function neutralIssues(b,src,joined,links,circuits){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},bar=key(src.id,'N'),home=[],out=[];
 for(const [a,z,r,c] of links){
  const ends=[a,z].map((k,i)=>k===bar?bar+i+r.id+c.id:k);if(a===bar||z===bar)home.push([ends[a===bar?0:1],r]);
  const [x,y]=ends.map(find);if(x!==y)parent.set(y,x)}
 for(const [a,z] of joined){const x=find(a),y=find(z);if(x!==y)parent.set(y,x)}
 const owners=new Map();
 for(const [node,r] of home){const net=find(node),set=owners.get(net)||new Set();owners.set(net,set);for(const c of r.cores)for(const k of ['a','z'])if(r[k]===src.id&&HOTS.includes(c[k]))set.add(CIRCUITS[HOTS.indexOf(c[k])])}
 for(const set of owners.values())if(set.size>1)out.push(src.id+' · '+[...set].sort().join(' and ')+' share a neutral away from the panel');
 for(const [id,circuit] of Object.entries(circuits)){const set=owners.get(find(key(id,'N')));if(set?.size&&!set.has(circuit))out.push(id+' · neutral borrowed from '+[...set][0]+' on a '+circuit+' load')}
 return out
}
// The GFCI that trips for a ground fault at an energized load: the closest one ahead of it, or none.
function faultAt(b,id){
 const without=g=>evaluate(b,{[g.id]:false}).loads,ahead=b.parts.filter(p=>p.type==='gfci'&&p.on&&!without(p)[id]);
 const depth=g=>ahead.filter(o=>o!==g&&!without(o)[g.id]).length;return ahead.sort((m,n)=>depth(n)-depth(m))[0]||null
}
const CHAINS={'single-pole':['S1'],'three-way':['S1','S2'],'four-way':['S1','S2','S3']};
const chainType=(ids,i)=>ids.length===1?'switch':i&&i<ids.length-1?'switch4':'switch3';
function validate(b){
 let errors=new Set(),limits=new Set(),sw=b.parts.filter(isSwitch),loads=b.parts.filter(isLoad),gfcis=b.parts.filter(p=>p.type==='gfci'),cuts=b.parts.filter(p=>p.type==='disconnect');
 // Graded with every GFCI set and every disconnect closed, then with each one opened in turn.
 const ready=Object.fromEntries([...gfcis,...cuts].map(p=>[p.id,true])),lost={},kept={},cutBy={};
 if(['Practical exam','Guided practice','Troubleshooting'].includes(b.mode)){
   const chain=CHAINS[b.exercise],need=chain||['S1'];
   for(const [id,type] of [['P1','panel'],...need.map((id,i)=>[id,chainType(need,i)]),['L1','light']])if(!b.parts.some(p=>p.id===id&&p.type===type))errors.add('Assignment requires '+id+' · '+type);
   if(b.requirements.L1!==need.join('+'))errors.add('Assignment requires '+need.join(' and ')+' to control L1');
 }
 if(b.exercise==='junction-box'){
   const boxes=b.parts.filter(p=>p.type==='jbox');if(!boxes.length)errors.add('Assignment requires a junction box');
   for(const p of boxes)if(p.open)errors.add(p.id+' · close the lid');
   const bare=clone(b);for(const p of bare.parts)if(p.type==='jbox')p.splices.forEach(s=>s.tight=false);
   if(evaluate(bare,Object.fromEntries(sw.map(s=>[s.id,true])),true).loads.L1)errors.add('Feed L1 through the junction box')
 }
 if(!loads.length)errors.add('Place at least one load');
 const plan=switchStates(b,sw);if(plan.tooBig)limits.add('Testing supports up to eight switches in one group');
 for(const p of loads)if(!controlIds(b,b.requirements[p.id]))errors.add(p.id+(isSwitchedOutlet(p)?' · choose which switch works it':' · specify its required behavior'));
 // Multi-location control has no fixed "on" position: every flip of any switch must change the light.
 const rest={},circuits={},wires=wiresOf(b);
 for(let i=0;i<plan.list.length;i++){const states={...ready,...plan.list[i]},r=evaluate(b,states,true,wires);
 r.issues.forEach(x=>errors.add(x));Object.assign(circuits,r.circuits);
  if(r.groups.length>1){const main=[...r.groups].sort((m,n)=>n.length-m.length)[0];for(const id of r.groups.filter(x=>x!==main).flat())errors.add(id+' · is not interconnected with '+main[0]+'. Join the red signal wires with 14/3')}r.unsupported.forEach(x=>limits.add(x));
 for(const d of cuts){const off=evaluate(b,{...states,[d.id]:false},true,wires);off.issues.forEach(x=>errors.add(x));for(const p of loads)if(b.cutoffs?.[p.id]===d.id&&off.loads[p.id])errors.add(p.id+' · stays on when '+d.id+' is off');for(const p of loads)if(isAlarm(p)&&r.loads[p.id]&&!off.loads[p.id])(cutBy[p.id]??=new Set()).add(d.id)}
 for(const g of gfcis){const off=evaluate(b,{...states,[g.id]:false},true,wires).loads;for(const p of loads)if(p!==g&&r.loads[p.id])((off[p.id]?kept:lost)[p.id]??=new Set()).add(g.id)}
 for(const p of loads)if(p.type==='halfhot'&&!r.halves[p.id]?.bottom&&r.halves[p.id])errors.add(p.id+' · bottom half has no power. Land constant hot on its bottom brass screw');
 for(const p of loads){let req=b.requirements[p.id],ids=controlIds(b,req);if(!ids)continue;if(i===0)rest[p.id]=r.loads[p.id];
  const want=!ids.length||(ids.length===1&&isSingle(partOf(b,ids[0]))?states[ids[0]]:ids.reduce((v,id)=>v!==states[id],rest[p.id]));if(r.loads[p.id]!==want)errors.add(p.id+' · fails required control ('+req+')')}}
 const guards={};for(const p of loads){const by=[...(lost[p.id]||[])].filter(g=>!kept[p.id]?.has(g));if(by.length)guards[p.id]=by;if(b.gfci?.[p.id]&&p.type!=='gfci'&&!by.length)errors.add(p.id+' · needs GFCI protection. Feed it from the LOAD side of a GFCI receptacle')}
 for(const p of loads){const want=b.circuits?.[p.id],have=circuits[p.id];if(!want||!have)continue;
  if(want==='own'){if(loads.some(q=>q!==p&&circuits[q.id]===have&&!(isAlarm(p)&&isAlarm(q))))errors.add(p.id+' · needs a circuit of its own')}
  else if(have!==want)errors.add(p.id+' · wire it to circuit '+want+', not '+have)}
 for(const p of loads)if(isAlarm(p)&&guards[p.id])guards[p.id].forEach(g=>(cutBy[p.id]??=new Set()).add(g));
 // Tripping a GFCI must never silence an alarm. A disconnect may, unless the alarms were set to stay on.
 for(const [id,by] of Object.entries(cutBy))for(const x of by){const gfci=partOf(b,x).type==='gfci';if(gfci||b.smokes==='stay')errors.add(id+' · goes off '+(gfci?'when '+x+' trips':'with '+x)+'. Feed the smoke alarms ahead of '+x)}
 return {tested:plan.list.length,every:plan.every,idle:b.parts.filter(p=>isIdle(b,p)).map(p=>p.id),errors:[...errors],limits:[...limits],circuits,guards,cutBy:Object.fromEntries(Object.entries(cutBy).map(([k,v])=>[k,[...v]])),pass:!errors.size&&!limits.size}
}
// --- Board rules. These are planning assumptions, not a code check.
const loadVA=(b,p)=>rulesOf(b)[{light:'lightVA',smoke:'smokeVA'}[p.type]||'socketVA'];
// Smoke alarms may share either kind of circuit.
const mixedKinds=list=>new Set(list.filter(p=>!isAlarm(p)).map(p=>p.type==='light')).size>1;
const circuitVA=b=>{const r=rulesOf(b);return r.auto?Infinity:r.amps*r.volts*r.percent/100};
const breakerTooBig=b=>{const r=rulesOf(b);return !r.auto&&r.amps>15};
// Space used in a box, in cubic inches: 2 for each insulated 14 AWG wire, for up to four grounds together
// (and a quarter of that for each extra one), and twice for a switch or receptacle.
const boxSpace=(p,wires,grounds)=>2*(wires+(grounds?1+Math.max(0,grounds-4)/4:0)+(isSwitch(p)||isOutlet(p)?2:0));
// The grounds in a box. With BX there is also the copper wire that grounds the device to its box.
const groundsAt=(b,id,ends=partEnds(b,id))=>ends.filter(e=>e.c.color==='Green').length+(b.routes.some(r=>r.bx&&(r.a===id||r.z===id))?1:0);
const boxLimit=(b,p)=>['panel','splice','disconnect'].includes(p.type)?Infinity:!rulesOf(b).fill?Infinity:rulesOf(b)[['light','jbox','smoke'].includes(p.type)?'octagonBox':'gangBox'];
function checkRules(b,circuits=validate(b).circuits){
 const r=rulesOf(b),out=[],most=circuitVA(b);
 if(breakerTooBig(b))out.push('14 gauge cable needs a breaker of 15 A or less');
 for(const c of CIRCUITS){const on=b.parts.filter(p=>circuits[p.id]===c),va=on.reduce((n,p)=>n+loadVA(b,p),0);
  if(va>most)out.push(c+' · '+va+' VA is over the '+most+' VA limit');
  if(r.outlets&&on.length>r.outlets)out.push(c+' · '+on.length+' loads, limit '+r.outlets);
  if(r.separate&&mixedKinds(on))out.push(c+' · lights and receptacles must be on separate circuits')}
 for(const p of b.parts){const ends=partEnds(b,p.id),green=ends.filter(e=>e.c.color==='Green').length,use=boxSpace(p,ends.length-green,groundsAt(b,p.id,ends)),max=boxLimit(b,p);if(ends.length&&use>max+1e-9)out.push(p.id+' · box is over full, '+use+' of '+max+' cubic inches')}
 return out
}

