// Plans a board the way an electrician would, using only 14/2 and 14/3, in Romex or BX.
//  1. Loads that share control are kept together, and every unit is given a branch circuit.
//  2. On each circuit, boxes with constant hot, neutral and ground form one network. Power comes from the panel once
//     and is passed on from box to box. Switched wires and travelers are separate networks and never feed others.
//     Loads that need GFCI protection hang from the LOAD side of a GFCI, and loads with a disconnect from its load side.
//     Each of those is a network of its own, so nothing else is cut off with them.
//     Smoke alarms are linked to each other with 14/3, whose red wire is the interconnect, and share one circuit.
//  3. Each network is the shortest tree that respects box space. Home runs cost far more than cable length.
//  4. The best few plans are laid on the wall and compared on real length, bends and crossings.
//  5. The winner must pass every switch combination and every board rule, or it is rejected.
const HOME_RUN=1e5,OVERFULL=1e7,LINKED=1e9,NEW_CABLE=600;
// Cables already on the wall, while a change to a finished wall is being planned. Using one again is nearly free, so
// the plan keeps what it can.
let held=null;
const pairOf=(u,v,kind)=>[u,v].sort().join()+cableSize(kind),isHeld=(p,q,kind='14/2')=>!!held?.has(pairOf(p.id,q.id,kind));
const lay=(p,q,kind='14/2',turn=30)=>!held?apart(p,q,turn):isHeld(p,q,kind)?1:apart(p,q,turn)+NEW_CABLE;
// `from` is the wall to build on and `was` is the circuit each of its loads is on now.
function solve(original,{from,was={}}={}){
 held=from?new Set(from.routes.filter(r=>!!r.bx===(methodOf(original)==='bx')).map(r=>pairOf(r.a,r.z,cableKind(r)))):null;
 try{return planWall(original,was)}finally{held=null}
}
const stop=m=>{throw Error(m)};
function planWall(original,was){
 const b=clone(original),panels=b.parts.filter(p=>p.type==='panel');if(panels.length!==1)throw Error('Place exactly one breaker panel.');
 if(b.parts.some(p=>p.type==='splice'))throw Error('Automatic routing supports boards without custom splices.');
 if(breakerTooBig(b))throw Error('14 gauge cable needs a breaker of 15 A or less. Change it in Circuits and rules.');
 if(methodOf(b)==='bx')b.method='bx';
 b.routes=[];b.power=b.tripped=b.breakerOpen=false;for(const p of b.parts){if(p.splices)p.splices=[];if(p.type==='jbox'){p.open=false;delete p.screw}if(['gfci','disconnect'].includes(p.type))p.on=true;if(isAlarm(p))p.on=false}
 const units=powerUnits(b);const shared=shareSupplies(b,units);for(const c of shared)if(held&&!c.want){const on=new Set(c.loads.map(id=>was[id]).filter(Boolean));if(on.size===1)c.want=[...on][0]}assignCircuits(b,shared);for(const c of shared)for(const u of c.members)u.circuit=c.circuit;
 const most=Math.max(panels[0].circuits||1,...units.map(u=>CIRCUITS.indexOf(u.circuit)+1));if(most>1)panels[0].circuits=most;
 const plans=planOptions(b,units).map(plan=>{const w=buildPlan(b,plan);const fresh=r=>!held?.has(pairOf(r.a,r.z,cableKind(r)));return {w,score:homeRuns(w).filter(fresh).length*HOME_RUN+runScore(w)+(held?NEW_CABLE*w.routes.filter(fresh).length:0)}}).sort((m,n)=>m.score-n.score);
 let why;for(const {w} of plans){const test=validate(w),bad=[...test.errors,...test.limits,...checkRules(w,test.circuits)];if(!bad.length){w.id=uid();w.name+=' · solution';return w}why??=bad}
 throw Error('No wiring plan passed. '+why.join('. ')+'.')
}
// A box takes one cable per knockout, and its grounds must fit under one cap. The router knows where the knockouts are.
const mostCables=p=>Math.min(CAPS.red.max,typeof holesOf==='function'?holesOf(p).length:Infinity);
const homeRuns=b=>b.routes.filter(r=>[r.a,r.z].some(id=>partOf(b,id).type==='panel'));
// Loads that must stay on one circuit, with the switches that control them.
function powerUnits(b,no=stop){
 const units=[],groups=new Map(),used=new Set();
 for(const p of b.parts.filter(isLoad)){
  const ids=controlIds(b,b.requirements[p.id]);if(!ids){no(isSwitchedOutlet(p)?'Choose which switch works '+p.id+'.':'Choose a control for '+p.id+'.');continue}
  if(!ids.length&&isSwitchedOutlet(p)){no(p.id+' is a '+KIND[p.type]+', so it needs a switch. Put it in a switch group, or swap it for a full hot outlet to keep it all on.');continue}
  if(!ids.length){units.push({loads:[p.id],entry:p.id});continue}
  if(ids.length<2&&!isSingle(partOf(b,ids[0]))){no('Use two 3-way switches to control a load from two places.');continue}
  if(partOf(b,ids[0]).type==='dimmer'&&p.type!=='light'){no(ids[0]+' is a dimmer, and a dimmer is for lights only. Take '+p.id+' out of its group, or swap '+ids[0]+' for a single-pole switch.');continue}
  const k=[...ids].sort().join('+');if(groups.has(k)){groups.get(k).loads.push(p.id);continue}
  for(const id of ids){if(used.has(id))no(id+' is used by two different groups. Give each group its own switches.');used.add(id)}
  const unit={loads:[p.id],ids};groups.set(k,unit);units.push(unit)
 }
 for(const s of b.parts.filter(isOperated))if(!used.has(s.id)&&!(held&&!b.parts.some(q=>b.cutoffs?.[q.id]===s.id)&&![...held].some(k=>k.split(/,|14/).includes(s.id))))units.push({loads:[],entry:s.id});
 for(const u of units){const picks=new Set(u.loads.map(id=>b.circuits?.[id]).filter(Boolean));
  if(picks.size>1)no(u.loads.join(', ')+' share a switch, so they need the same circuit.');
  u.want=[...picks][0];u.parts=[...u.loads,...(u.ids||[]),...(u.loads.length?[]:[u.entry])].map(id=>partOf(b,id));u.va=u.loads.reduce((n,id)=>n+loadVA(b,partOf(b,id)),0)}
 return units
}
// Decides which GFCI or disconnect feeds each unit, then groups everything that must share a circuit because of it.
function shareSupplies(b,units,no=stop){
 const by=new Map(units.filter(u=>u.entry).map(u=>[u.entry,u])),gfcis=units.filter(u=>u.entry&&partOf(b,u.entry).type==='gfci'),most=circuitVA(b),carry=new Map(gfcis.map(g=>[g,g.va]));
 const far=(u,g)=>Math.min(...u.parts.map(p=>apart(p,partOf(b,g.entry))));
 // Linked alarms share one supply, so a disconnect chosen for any of them is for them all.
 const alarmIds=b.parts.filter(isAlarm).map(p=>p.id);
 for(const u of units){const linked=u.loads.some(id=>alarmIds.includes(id)),offs=new Set((linked?alarmIds:u.loads).map(id=>b.cutoffs?.[id]).filter(Boolean));if(offs.size>1)no(linked?'The smoke alarms are linked together, so they need the same disconnect.':u.loads.join(', ')+' share a switch, so they need the same disconnect.');u.off=[...offs][0]||'';u.zone=u.off}
 for(const u of units.filter(u=>u.loads.some(id=>b.gfci?.[id]&&partOf(b,id).type!=='gfci'))){
  // With no GFCI behind its disconnect, the disconnect itself is fed from one.
  const who=u.loads.join(', '),inner=gfcis.filter(g=>g!==u&&g.off===u.off),wrap=u.off&&!inner.length?by.get(u.off):null;if(wrap?.zone)continue;
  if(wrap&&units.some(v=>v.off===u.off&&isAlarm(v.parts[0]))){no(u.off+' shuts off the smoke alarms, so it cannot be fed from a GFCI. Put the GFCI after '+u.off+', or keep the alarms on when '+u.off+' is off.');continue}
  if(u.want==='own'){no(who+' needs a circuit of its own, so it cannot share a GFCI. Use a GFCI receptacle in its place.');continue}
  const va=wrap?units.filter(v=>v.off===u.off).reduce((n,v)=>n+v.va,0):u.va,all=wrap?gfcis.filter(g=>!g.off):inner;
  if(!all.length){no(who+' needs GFCI protection. '+(gfcis.some(g=>g!==u)?'Every GFCI here is shut off by a disconnect that should not affect '+who+'. Add another GFCI, or change what the disconnect shuts off.':'Place a GFCI receptacle and set it to Always powered.'));continue}
  const able=all.filter(g=>g.want!=='own'&&!(g.want&&u.want&&g.want!==u.want)).sort((m,n)=>far(wrap||u,m)-far(wrap||u,n));if(!able.length){no(who+' needs a GFCI receptacle on the same circuit.');continue}
  const pick=able.find(g=>carry.get(g)+va<=most)||able[0];carry.set(pick,carry.get(pick)+va);pick.want||=u.want;(wrap||u).zone=pick.entry
 }
 const alarm=u=>isAlarm(u.parts[0]),first=units.find(alarm),groups=new Map(),top=u=>{while(u.zone)u=by.get(u.zone);return alarm(u)?first:u};for(const u of units)groups.set(top(u),[...(groups.get(top(u))||[]),u]);
 return [...groups.values()].map(members=>{const loads=members.flatMap(u=>u.loads),wants=new Set(members.map(u=>u.want).filter(Boolean)),why=members.length>1&&alarm(members[0])?' are interconnected':members.length>1?' share a GFCI or disconnect':' share a switch';
  if(wants.size>1||(wants.has('own')&&members.some(u=>u.loads.length&&!alarm(u))&&members.filter(u=>u.loads.length).length>1))no(loads.join(', ')+why+', so they need the same circuit.');
  return {members,loads,why,want:[...wants][0],parts:members.flatMap(u=>u.parts),va:members.reduce((n,u)=>n+u.va,0)}})
}
// Uses as few circuits as the rules allow, and keeps neighbors together where there is a choice.
function assignCircuits(b,units){
 const r=rulesOf(b),most=circuitVA(b),bins=CIRCUITS.map(id=>({id,units:[]})),loads=x=>x.units.flatMap(u=>u.loads);
 const fits=(x,u)=>{const all=[...loads(x),...u.loads],real=u.loads.length;if(!real)return true;
  if(x.units.some(v=>v.loads.length&&(v.want==='own'||u.want==='own')))return false;
  return all.reduce((n,id)=>n+loadVA(b,partOf(b,id)),0)<=most&&(!r.outlets||all.length<=r.outlets)&&(!r.separate||!mixedKinds(all.map(id=>partOf(b,id))))};
 for(const u of units){if(u.va>most)throw Error(u.loads.join(', ')+u.why+' and need '+u.va+' VA. One circuit allows '+most+' VA.');if(!fits({units:[]},u))throw Error(u.loads.join(', ')+u.why+', but the board rules do not allow them on one circuit.')}
 const need=units.reduce((n,u)=>n+u.va,0);if(need>most*bins.length)throw Error('This board needs '+need+' VA, which is more than '+bins.length+' circuits can carry at '+most+' VA each. Review Circuits and rules.');
 const rank=u=>!u.loads.length?3:u.want==='own'?1:u.want?0:2,list=[...units].sort((m,n)=>rank(m)-rank(n)||n.va-m.va);
 const gap=(x,u)=>Math.min(1e6,...x.units.flatMap(v=>v.parts).flatMap(p=>u.parts.map(q=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y))));
 let tries=0;
 const place=(i,allowed)=>{
  if(i===list.length)return true;if(++tries>60000)return false;const u=list[i],open=bins.filter(x=>x.units.length),fresh=bins.find(x=>!x.units.length);
  const named=CIRCUITS.includes(u.want);
  const choices=named?[bins[CIRCUITS.indexOf(u.want)]]:[...open.sort((m,n)=>gap(m,u)-gap(n,u)),...(fresh&&open.length<allowed?[fresh]:[])];
  for(const x of choices)if(fits(x,u)&&(x.units.length||open.length<allowed)){x.units.push(u);if(place(i+1,allowed))return true;x.units.pop()}
  return false};
 for(let n=1;n<=bins.length;n++){tries=0;if(place(0,n)){for(const x of bins)for(const u of x.units)u.circuit=x.id;return}}
 throw Error('This board needs more than '+bins.length+' circuits under its rules. Review Circuits and rules.')
}
const apart=(p,q,turn=30)=>{const x=Math.abs(p.x-q.x),y=Math.abs(p.y-q.y);return x+y+(x>15&&y>15?turn:0)};
// Shortest order through the 4-way switches, between fixed 3-way ends.
function switchPath(b,ids){
 const of=t=>ids.filter(id=>partOf(b,id).type===t),ends=of('switch3'),mid=of('switch4');if(ids.length===1)return ids;
 let best=null;const step=(path,left,cost)=>{if(best&&cost>=best.cost)return;if(!left.length){cost+=lay(partOf(b,path.at(-1)),partOf(b,ends[1]),'14/3');if(!best||cost<best.cost)best={cost,path:[...path,ends[1]]};return}
  const here=partOf(b,path.at(-1));for(const id of [...left].sort((m,n)=>lay(here,partOf(b,m),'14/3')-lay(here,partOf(b,n),'14/3')))step([...path,id],left.filter(x=>x!==id),cost+lay(here,partOf(b,id),'14/3'))};
 step([ends[0]],mid,0);return best.path
}
// One candidate: a tree for every constant-power network and every switched network.
function growTrees(b,units,paths,boxes,turn){
 const src=b.parts.find(p=>p.type==='panel'),at=id=>partOf(b,id),trees=[],fixed={},deg={},loop=b.exercise==='junction-box'?b.parts.find(p=>p.type==='jbox'):null;
 // The bottom half of a half-switched receptacle needs constant power, so it is on the circuit's network too.
 // Beside the switch that works its top half, one 14/3 carries both, so that pair is cheaper.
 const half=u=>u.loads.filter(id=>at(id).type==='halfhot'),mate=new Map(units.filter(u=>u.ids).flatMap(u=>{const p=paths.get(u);return p[0]===p.at(-1)?half(u).map(id=>[id,p[0]]):[]}));
 const runThrough=id=>{const f=fixed[id]??={wires:0,grounds:0};f.wires+=3;f.grounds++};
 // Cables between alarms always come first, so the alarms form one unbroken 14/3 run.
 const many=b.parts.filter(isAlarm).length>1,pair=(u,v)=>isAlarm(at(u))&&isAlarm(at(v)),perCable=p=>many&&isAlarm(p)?3:2;
 let cost=0;
 for(const c of CIRCUITS){const mine=units.filter(u=>u.circuit===c);for(const zone of new Set(mine.map(u=>u.zone).sort()))trees.push({id:zone?zone+' load side':c,circuit:c,zone,root:zone||src.id,nodes:mine.filter(u=>u.zone===zone).flatMap(u=>u.ids?[...(loop&&u.ids.length===1?[]:[paths.get(u)[0]]),...half(u)]:[u.entry])})}
 for(const u of units)if(u.ids){const path=paths.get(u),viaBox=loop&&path.length===1;
  for(let i=1;i<path.length;i++){runThrough(path[i-1]);runThrough(path[i]);cost+=1.3*lay(at(path[i-1]),at(path[i]),'14/3')}
  if(viaBox){runThrough(path[0]);runThrough(loop.id);const t=trees.find(t=>t.circuit===u.circuit&&t.zone===u.zone);if(!t.nodes.includes(loop.id))t.nodes.push(loop.id)}
  trees.push({id:path[0]+' switched',unit:u,path,loop:viaBox?loop.id:'',root:viaBox?loop.id:path.at(-1),nodes:[...u.loads]})}
 for(const [id,tree] of boxes)trees.find(t=>t.id===tree).nodes.push(id);
 const over=(id,d=deg[id]||0)=>{const p=at(id),f=fixed[id]||{wires:0,grounds:0};return p===src?0:OVERFULL*(Math.max(0,boxSpace(p,f.wires+perCable(p)*d,f.grounds+d)-boxLimit(b,p)-1e-9)+Math.max(0,f.grounds+d-mostCables(p)))};
 const kindOf=(u,v)=>many&&pair(u,v)?'14/3':'14/2',home=(u,v)=>(u===src.id||v===src.id)&&!isHeld(at(u),at(v))?HOME_RUN:0;
 const span=(u,v)=>lay(at(u),at(v),kindOf(u,v),turn)*(mate.get(u)===v||mate.get(v)===u?.5:1)+home(u,v)-(pair(u,v)?LINKED:0);
 for(const t of trees){t.edges=[];const inside=[t.root],left=new Set(t.nodes);
  while(left.size){let best=null;for(const u of inside)for(const v of left){const w=span(u,v);if(!best||w<best.w)best={u,v,w}}left.delete(best.v);inside.push(best.v);t.edges.push([best.u,best.v]);for(const id of [best.u,best.v])deg[id]=(deg[id]||0)+1}}
 // Swap one cable at a time for a better one, which also moves cables out of boxes that are too full.
 const route=(t,u,v)=>{const from=new Map([[u,null]]),line=[u];for(const x of line){if(x===v)break;for(const e of t.edges){const y=e[0]===x?e[1]:e[1]===x?e[0]:null;if(y&&!from.has(y)){from.set(y,[x,e]);line.push(y)}}}const es=[];for(let x=v;from.get(x);x=from.get(x)[0])es.push(from.get(x)[1]);return es};
 for(let moved=true,n=0;moved&&n<400;n++){moved=false;let best=null;
  for(const t of trees){const ids=[t.root,...t.nodes];
   for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const u=ids[i],v=ids[j],ring=route(t,u,v);if(ring.length<2)continue;
    for(const e of ring){const change={};for(const id of [u,v])change[id]=(change[id]||0)+1;for(const id of e)change[id]=(change[id]||0)-1;
     let d=span(u,v)-span(...e);for(const [id,k] of Object.entries(change))if(k)d+=over(id,(deg[id]||0)+k)-over(id);
     if(d<-1e-6&&(!best||d<best.d))best={d,t,e,u,v}}}}
  if(best){const {t,e,u,v}=best;t.edges.splice(t.edges.indexOf(e),1,[u,v]);deg[u]++;deg[v]++;deg[e[0]]--;deg[e[1]]--;moved=true}}
 for(const t of trees)for(const [u,v] of t.edges)cost+=lay(at(u),at(v),kindOf(u,v))+home(u,v);
 for(const id of Object.keys({...deg,...fixed}))cost+=over(id);
 return {trees,cost}
}
function planOptions(b,units){
 const multi=units.filter(u=>u.ids?.length>1),base=new Map(units.filter(u=>u.ids).map(u=>[u,switchPath(b,u.ids)])),found=new Map();
 const flipped=bits=>new Map([...base].map(([u,p])=>[u,bits.has(u)?[...p].reverse():p]));
 // A pass-through box joins a network only where it saves a home run, space or cable.
 const grow=(bits,turn)=>{const paths=flipped(bits),boxes=[];let best=growTrees(b,units,paths,boxes,turn);
  for(const box of b.exercise==='junction-box'?[]:b.parts.filter(p=>p.type==='jbox')){let add=null;for(const t of best.trees){const next=growTrees(b,units,paths,[...boxes,[box.id,t.id]],turn);if(next.cost<(add?.next.cost??best.cost-10))add={next,t}}if(add){boxes.push([box.id,add.t.id]);best=add.next}}
  return best};
 const keep=p=>found.set(JSON.stringify(p.trees.map(t=>[t.path,t.edges.map(e=>[...e].sort().join()).sort()])),p);
 for(const turn of [10,30,90]){
  if(multi.length<=3)for(let n=0;n<2**multi.length;n++)keep(grow(new Set(multi.filter((u,i)=>n>>i&1)),turn));
  else{let bits=new Set(),best=grow(bits,turn);for(const u of multi){const next=new Set([...bits,u]),p=grow(next,turn);if(p.cost<best.cost){best=p;bits=next}}keep(best)}}
 const all=[...found.values()].sort((m,n)=>m.cost-n.cost);return all.filter(p=>p.cost<=all[0].cost%HOME_RUN*.25+all[0].cost).slice(0,4)
}
// Turns a plan into cables with every conductor landed.
function buildPlan(original,{trees}){
 const b=clone(original),joins=new Map(),at=id=>partOf(b,id),src=b.parts.find(p=>p.type==='panel');
 // Where a wire lands. Inside a pass-through box it joins the other wires of its net.
 const hot=(p,circuit)=>({panel:HOTS[CIRCUITS.indexOf(circuit)],light:'L',socket:'L',fullsw:'L',halfhot:'L',gfci:'L',smoke:'L',switch:'A',dimmer:'A',photocell:'A',switch3:'C',switch4:'A1',disconnect:'A'})[p.type],white=p=>noNeutral(p)?'':'N';
 function run(u,v,kind,wires){
  if(b.exercise==='junction-box'&&at(u).type==='jbox')return run(v,u,kind,Object.fromEntries(Object.entries(wires).map(([c,[x,y,net]])=>[c,[y,x,net]])));
  const r=cable(b,u,v,[],kindFor(b,u,v,kind));wires={White:[white(at(u)),white(at(v)),'neutral'],Green:['G','G','ground'],...wires};
  for(const c of r.cores){const [x,y,net]=wires[c.color];for(const [k,id,t] of [['a',u,x],['z',v,y]])if(at(id).type==='jbox'){const nets=joins.get(id)||new Map();joins.set(id,nets);nets.set(net,[...(nets.get(net)||[]),{c,k}])}else c[k]=t}
 }
 const walk=(t,visit)=>{const seen=new Set([t.root]),line=[t.root];for(const u of line)for(const v of t.edges.map(([x,y])=>x===u?y:y===u?x:null).filter(v=>v&&!seen.has(v)).sort((m,n)=>apart(at(u),at(m))-apart(at(u),at(n)))){seen.add(v);line.push(v);visit(u,v)}};
 for(const t of trees.filter(t=>t.circuit))walk(t,(u,v)=>{const from=at(u),out=t.zone===u&&from.type,linked=isAlarm(from)&&isAlarm(at(v));
  run(u,v,linked?'14/3':'14/2',{...(linked?{Red:['I','I','signal']}:{}),Black:[out==='gfci'?'LH':out?'B':hot(from,t.circuit),hot(at(v),t.circuit),'feed'],...(out==='gfci'?{White:['LN',white(at(v)),'neutral']}:{})})});
 for(const t of trees.filter(t=>t.unit)){
  const {path}=t,net='switched '+path.at(-1),give=p=>isSwitch(p)?(isSingle(p)?'B':'C'):p.type==='halfhot'?'S':'L';
  if(t.loop)run(path[0],t.loop,'14/3',{Black:['A','','feed'],Red:['B','',net]});
  for(let i=1;i<path.length;i++){const away=i===1?['T1','T2']:['B1','B2'],into=i===path.length-1?['T1','T2']:['A1','A2'];run(path[i-1],path[i],'14/3',{Black:[away[0],into[0]],Red:[away[1],into[1]]})}
  walk(t,(u,v)=>run(u,v,'14/2',{Black:[give(at(u)),give(at(v)),net]}))
 }
 // A half-switched receptacle fed constant and switched power from the same box gets one 14/3: black to the bottom,
 // red to the top, and one white.
 for(const h of b.parts.filter(p=>p.type==='halfhot')){
  const far=r=>r.a===h.id?r.z:r.a,two=k=>b.routes.filter(r=>cableSize(cableKind(r))==='14/2'&&[r.a,r.z].includes(h.id)&&at(far(r)).type!=='jbox'&&r.cores.some(c=>c.color==='Black'&&c[r.a===h.id?'a':'z']===k));
  const leg=two('S')[0],feed=leg&&two('L').find(r=>far(r)===far(leg));if(!feed)continue;
  const end=(r,color,k)=>r.cores.find(c=>c.color===color)[k],side=(r,id)=>r.a===id?'a':'z',r=cable(b,h.id,far(feed),[],kindFor(b,h.id,far(feed),'14/3'));
  for(const c of r.cores){const [src,color]=c.color==='Red'?[leg,'Black']:[feed,c.color];c.a=end(src,color,side(src,h.id));c.z=end(src,color,side(src,far(feed)))}
  b.routes=b.routes.filter(x=>x!==feed&&x!==leg)}
 for(const [id,nets] of joins)for(const [net,ends] of nets)if(net==='ground'&&at(id).screw)ends.forEach(e=>e.c[e.k]='G');else capTogether(at(id),ends);
 // Switches and disconnects have no neutral terminal. Whites passing through are capped together, and a single one is capped off.
 for(const s of b.parts.filter(noNeutral)){const whites=partEnds(b,s.id).filter(e=>e.c.color==='White');if(whites.length)capTogether(s,whites)}
 return b
}
// How a plan looks on the wall: cable length, plus a charge for each bend and crossing.
function runScore(b){
 if(typeof cableRuns!=='function')return b.routes.reduce((n,r)=>n+apart(partOf(b,r.a),partOf(b,r.z)),0);
 const runs=[...cableRuns(b).values()].map(r=>r.points),parts=runs.map(p=>p.slice(1).map((z,i)=>[p[i],z]));let score=0;
 runs.forEach((p,i)=>{score+=parts[i].reduce((n,[a,z])=>n+Math.abs(a[0]-z[0])+Math.abs(a[1]-z[1]),0)+25*(p.length-2);
  for(const other of parts.slice(i+1))for(const [a,z] of parts[i])for(const [c,d] of other){const flat=a[1]===z[1];if(flat===(c[1]===d[1]))continue;const [h,v]=flat?[[a,z],[c,d]]:[[c,d],[a,z]],x=v[0][0],y=h[0][1];if((h[0][0]-x)*(h[1][0]-x)<0&&(v[0][1]-y)*(v[1][1]-y)<0)score+=60}});
 return score
}
function capTogether(p,ends){
 const cap=Object.keys(CAPS).find(k=>CAPS[k].max>=ends.length);if(!cap)throw Error(p.id+' would need '+ends.length+' wires under one cap. The largest holds '+CAPS.red.max+'.');
 p.splices??=[];let n=1,slot=0;while(p.splices.some(s=>s.id==='W'+n))n++;while(p.splices.some(s=>s.slot===slot))slot++;const id='W'+n;p.splices.push({id,slot,cap,tight:true,...(ends.length===1?{spare:true}:{})});for(const e of ends)e.c[e.k]=id;return id
}
// Junction box exercise. stage 'splice' starts with every cable routed and landed at its device.
function boxAssignment(mode,stage){
 let b=board('Light through a box',false);Object.assign(b,{width:460,height:600,mode,exercise:'junction-box'});
 add(b,'panel',80,200);const l=add(b,'light',380,200),s=add(b,'switch',230,440);b.requirements[l.id]=s.id;
 if(mode!=='Troubleshooting'&&stage!=='splice')return b;
 const name=b.name,box=add(b,'jbox',230,200);b=solve(b);b.name=name;
 if(mode==='Troubleshooting'){
  b.name='Troubleshooting · junction box';const e=partEnds(b,box.id).find(e=>e.other==='L1'&&e.c.color==='Black');e.c[e.k]='';
  b.power=true;partOf(b,'S1').on=true
 }else{partEnds(b,box.id).forEach(e=>e.c[e.k]='');partOf(b,box.id).splices=[]}
 return b
}
// A light controlled from one, two or three places: panel, switches and light in one chain.
function chainAssignment(mode,exercise){
 const ids=CHAINS[exercise],b=board(['First circuit','Light from two places','Light from three places'][ids.length-1],false);Object.assign(b,{width:460,height:600,mode,exercise});
 add(b,'panel',80,200);add(b,'light',380,200);ids.forEach((id,i)=>add(b,chainType(ids,i),ids.length===1?230:80+300*i/(ids.length-1),440));
 b.requirements.L1=ids.join('+');return b
}
function assignment(mode,exercise,stage){if(CHAINS[exercise])return chainAssignment(mode,exercise);if(exercise==='junction-box')return boxAssignment(mode,stage);let b=chainAssignment(mode,'single-pole');b.name=mode;delete b.exercise;if(mode==='Troubleshooting'){let solved=solve(b);solved.name=mode;solved.routes.at(-1).cores[0].z='';return solved}return b}

