// Carl's shop rules for cable runs, and a planner that follows them. Romex and BX are held to the same rules.
//  1. A cable never runs around a box. If a box stands between two others, the cable stops in it, the wires are
//     spliced under caps, and a new cable carries on.
//  2. A cable never crosses or lies over another.
//  3. One cable per knockout.
// The planner keeps what every switch works. It changes which boxes the wires pass through, which cables carry them, and
// where those cables run. White wires carry travelers where a cable has no neutral, and get marked with black tape.
const SHOP_NAME="Carl's shop rules";
const shopBoxes=b=>b.parts.filter(p=>p.type!=='splice');
// Boxes in the way between two others. A cable may go straight, or turn once, along either side of the rectangle
// between the two boxes. A box is in the way when it sits on both of those paths, or when the run would pass so close
// by it that going through it costs almost nothing. That wider rule only steers the plan; the check uses the strict one.
function inTheWay(b,p,q,m=14,strict=false){
 const hits=path=>shopBoxes(b).filter(c=>c!==p&&c!==q&&path.some(([x0,y0,x1,y1])=>{const o=outline(c);return c.x+o.w+m>Math.min(x0,x1)&&c.x-o.w-m<Math.max(x0,x1)&&c.y+o.h+m>Math.min(y0,y1)&&c.y-o.h-m<Math.max(y0,y1)}));
 const a=hits([[p.x,p.y,q.x,p.y],[q.x,p.y,q.x,q.y]]),z=hits([[p.x,p.y,p.x,q.y],[p.x,q.y,q.x,q.y]]),side=a.length<=z.length?a:z;
 // A box is also in the way when going through it would hardly make the run longer: the cable passes right by it.
 if(strict)return side;const d=(m,n)=>Math.abs(m.x-n.x)+Math.abs(m.y-n.y),far=d(p,q),by=shopBoxes(b).filter(c=>c!==p&&c!==q&&!side.includes(c)&&d(p,c)+d(c,q)<=far*1.15+20);
 return [...side,...by]
}
// Every way a wall breaks the shop rules, each with where it is and what it involves.
function shopCheck(b,runs=cableRuns(b)){
 const out=[],list=b.routes.map(r=>({r,run:runs.get(r.id)})).filter(x=>x.run);
 const name=r=>r.a+' → '+r.z;
 for(const {r,run} of list){const a=partOf(b,r.a),z=partOf(b,r.z),way=inTheWay(b,a,z,14,true);
  const over=shopBoxes(b).filter(c=>c!==a&&c!==z&&!way.includes(c)&&segmentsOf(run.points).some(s=>nearBox(s,c,8)));
  const past=[...way,...over];if(past.length){const c=past[0];out.push({code:'around',routes:[r.id],parts:past.map(p=>p.id),at:[c.x,c.y],text:name(r)+' runs around '+andList(past.map(p=>p.id))+' instead of through '+(past.length>1?'them':'it')})}}
 // Crossings and overlaps.
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const x=meet(list[i].run.points,list[j].run.points);if(x)out.push({code:'cross',routes:[list[i].r.id,list[j].r.id],parts:[],at:x.at,text:name(list[i].r)+(x.overlap?' lies over ':' crosses ')+name(list[j].r)})}
 // The box the instructor wants fed first.
 const panel=b.parts.find(p=>p.type==='panel'),home=b.routes.filter(r=>[r.a,r.z].includes(panel?.id));
 if(b.feed&&panel&&home.length&&!home.some(r=>[r.a,r.z].includes(b.feed)))out.push({code:'feed',routes:[],parts:[b.feed],at:[panel.x,panel.y],text:'The panel feeds '+andList([...new Set(home.map(r=>r.a===panel.id?r.z:r.a))])+' first, not '+b.feed});
 // Knockouts. A box can take as many cables as it has holes, one in each.
 const holes=new Map();for(const {r,run} of list){if(!run.keys.length){out.push({code:'hole',routes:[r.id],parts:[r.a,r.z],at:[partOf(b,r.a).x,partOf(b,r.a).y],text:name(r)+' has no free knockout to use'});continue}for(const k of run.keys)holes.set(k,[...(holes.get(k)||[]),r])}
 for(const p of shopBoxes(b)){if(p.type==='panel')continue;const n=b.routes.filter(r=>r.a===p.id||r.z===p.id).length,have=holesOf(p).length;
  if(n>have)out.push({code:'full',routes:[],parts:[p.id],at:[p.x,p.y],text:p.id+' has '+n+' cables but only '+have+' knockouts'});
  else for(const [k,rs] of holes)if(k.startsWith(p.id+':')&&rs.length>1)out.push({code:'hole',routes:rs.map(r=>r.id),parts:[p.id],at:[p.x,p.y],text:andList(rs.map(name))+' share one knockout in '+p.id})}
 return out
}
const segmentsOf=pts=>pts.slice(1).map((z,i)=>[pts[i],z]);
const nearBox=([a,z],c,m)=>{const o=outline(c);return Math.max(a[0],z[0])>c.x-o.w-m&&Math.min(a[0],z[0])<c.x+o.w+m&&Math.max(a[1],z[1])>c.y-o.h-m&&Math.min(a[1],z[1])<c.y+o.h+m};
// Where two runs meet: a crossing, or a stretch where one lies over the other.
function meet(p,q){
 for(const [a,z] of segmentsOf(p))for(const [c,d] of segmentsOf(q)){
  const flat=a[1]===z[1],other=c[1]===d[1];
  if(flat!==other){const [h,v]=flat?[[a,z],[c,d]]:[[c,d],[a,z]],x=v[0][0],y=h[0][1];if((h[0][0]-x)*(h[1][0]-x)<0&&(v[0][1]-y)*(v[1][1]-y)<0)return {at:[x,y]};continue}
  const axis=flat?1:0,along=1-axis;if(Math.abs(a[axis]-c[axis])>2)continue;
  const lo=Math.max(Math.min(a[along],z[along]),Math.min(c[along],d[along])),hi=Math.min(Math.max(a[along],z[along]),Math.max(c[along],d[along]));
  if(hi-lo>4){const at=[0,0];at[axis]=a[axis];at[along]=(lo+hi)/2;return {at,overlap:true}}}
 return null
}

// --- What a working wall joins together: each set of terminals wired to one another, apart from ground.
function netsOf(w,circuits=validate(w).circuits){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,z)=>{a=find(a);z=find(z);if(a!==z)parent.set(z,a)};
 const green=new Set(),nodes=new Set();
 // Every neutral meets at the panel's bar, so the bar is taken apart: each circuit's neutral is its own net.
 const node=(r,c,k)=>{if(!c[k])return '';const p=partOf(w,r[k]);return r[k]+'.'+c[k]+(p?.type==='panel'&&['N','G'].includes(c[k])?'#'+r.id+c.id:'')};
 for(const r of w.routes)for(const c of r.cores){const a=node(r,c,'a'),z=node(r,c,'z');for(const n of [a,z])if(n)nodes.add(n);if(a&&z)join(a,z);if(c.color==='Green'&&a)green.add(a)}
 const groups=new Map();for(const n of nodes){const k=find(n);groups.set(k,[...(groups.get(k)||[]),n])}
 const ground=new Set([...green].map(find)),nets=[];let i=0;
 // The circuit a net belongs to: from the breaker it leaves, the loads on it, or the loads its switches work.
 const ruled=id=>w.parts.filter(q=>isLoad(q)&&(controlIds(w,w.requirements[q.id])?.includes(id)||w.cutoffs?.[q.id]===id)).map(q=>circuits[q.id]).find(Boolean);
 for(const [k,list] of groups){if(ground.has(k))continue;
  const terms=list.map(n=>{const at=n.indexOf('.'),id=n.slice(0,at),t=n.slice(at+1).split('#')[0],p=partOf(w,id);return p&&postsOf(p).includes(t)?[id,t]:null}).filter(Boolean);
  const parts=[...new Set(terms.map(t=>t[0]))];if(parts.length<2)continue;
  const kind=terms.some(t=>['N','LN'].includes(t[1]))?'neutral':terms.some(t=>t[1]==='I')?'signal':'hot';
  const breaker=terms.find(t=>partOf(w,t[0]).type==='panel'&&HOTS.includes(t[1]));
  const circuit=breaker?CIRCUITS[HOTS.indexOf(breaker[1])]:parts.map(id=>circuits[id]).find(Boolean)||parts.map(ruled).find(Boolean)||null;
  nets.push({id:'n'+(++i),kind,terms,parts,circuit})}
 // Feeds first, so neutrals can follow them into the same cables, then switch legs and travelers, then signals.
 const rank=n=>n.kind==='hot'?(n.parts.some(id=>partOf(w,id).type==='panel')?0:1):n.kind==='neutral'?2:3;
 return nets.sort((x,y)=>rank(x)-rank(y)||y.parts.length-x.parts.length)
}
// --- Choosing which boxes each net passes through.
// A full box fails the test, so it is worse than breaking a shop rule.
const SHOP={shake:300,newCable:150,share:.15,pass:45,twin:600,spare:900,beside:60,broken:1e6,full:1e8};
const isTraveler=n=>n.kind==='hot'&&n.terms.every(t=>TRAVELERS.includes(t[1]));
// Constant hot comes from a breaker, a GFCI's load side or a disconnect. It takes black, and a switched wire beside it takes red.
const isConstant=(w,n)=>n.kind==='hot'&&n.terms.some(([id,t])=>{const k=partOf(w,id).type;return k==='panel'||(k==='gfci'&&['L','LH'].includes(t))||(k==='disconnect'&&['A','B'].includes(t))});
// What a cable carries. White is the neutral, or a traveler when the cable has no neutral. So 14/2 can carry a pair of
// travelers, and 14/3 can carry two travelers and a hot. BX also comes in 14/4, with room for two travelers, a hot and a neutral.
const shopMost=w=>methodOf(w)==='bx'?4:3;
function shopFits(list,most=3){const white=list.filter(n=>n.kind==='neutral').length,hot=list.length-white;return white<2&&(hot<most||(hot===most&&!white&&list.some(isTraveler)))}
const shopWires=list=>Math.max(2,list.length+(list.some(n=>n.kind==='neutral'||isTraveler(n))?0:1)),shopKind=list=>'14/'+shopWires(list);
// Wires a cable would leave unused. Every one has to be capped off at both ends, so a good plan has none.
const shopSpares=list=>shopWires(list)-list.length;
const isSpare=(w,r,c)=>['a','z'].some(k=>!c[k]||splicesOf(partOf(w,r[k])).some(s=>s.id===c[k]&&s.spare)),wallSpares=w=>w.routes.reduce((n,r)=>n+r.cores.filter(c=>isSpare(w,r,c)).length,0);
// Shuffles the same way every time, so the same wall always gets the same plan.
const shuffler=seed=>list=>{const o=[...list];for(let i=o.length-1;i>0;i--){seed=(seed*1103515245+12345)%2147483648;const j=Math.floor(seed/2147483648*(i+1));[o[i],o[j]]=[o[j],o[i]]}return o};
// One layout: each net is grown as the cheapest tree through the boxes, then nets and whole cables are lifted out and
// grown again for as long as that makes the wall cheaper.
function shopTopology(w,nets,banned=new Set(),until=Infinity){
 const boxes=shopBoxes(w),ids=boxes.map(p=>p.id),at=id=>partOf(w,id),src=ids.find(id=>at(id).type==='panel'),part=new Map(boxes.map(p=>[p.id,p]));
 const ek=(u,v)=>u<v?u+'|'+v:v+'|'+u,len=new Map(),way=new Map(),beside=new Map();
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const u=ids[i],v=ids[j],k=ek(u,v);len.set(k,apart(at(u),at(v)));const block=inTheWay(w,at(u),at(v),14,true).length;way.set(k,block);beside.set(k,inTheWay(w,at(u),at(v)).length-block)}
 // The stretches a person would lay: between neighbors with nothing in the way, shortest first, none crossing another.
 const flat=new Set(),lines=[],cut=([a,z],[c,d])=>{if([c,d].some(q=>q===a||q===z))return false;const s=(p,q,r)=>Math.sign((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x));return s(a,z,c)*s(a,z,d)<0&&s(c,d,a)*s(c,d,z)<0};
 const feedKey=w.feed&&ids.includes(w.feed)?ek(src,w.feed):'';
 for(const k of [...len.keys()].filter(k=>!way.get(k)).sort((x,y)=>(y===feedKey)-(x===feedKey)||len.get(x)-len.get(y))){const [u,v]=k.split('|'),seg=[at(u),at(v)];if(lines.some(l=>cut(seg,l)))continue;lines.push(seg);flat.add(k)}
 // The box the panel must feed first. It holds for the circuit that box is on.
 const feedOn=feedKey&&nets.find(n=>n.circuit&&n.parts.includes(w.feed))?.circuit,astray=(k,net)=>!!feedKey&&k!==feedKey&&k.split('|').includes(src)&&(!feedOn||!net.circuit||net.circuit===feedOn);
 const holes=new Map(boxes.map(p=>[p.id,p.id===src?Infinity:holesOf(p).length])),limit=new Map(boxes.map(p=>[p.id,boxLimit(w,p)]));
 const same=(m,n)=>!m.circuit||!n.circuit||m.circuit===n.circuit,wires=shopWires,most=shopMost(w);
 let edges=new Map(),count=new Map(ids.map(id=>[id,0])),fill=new Map(ids.map(id=>[id,0])),lifted='';
 // Room is kept for the wires each box still has to receive for its own device, so a run passing through cannot take it.
 const pend=new Map(ids.map(id=>[id,{h:0,n:0}])),owe=(net,d)=>{for(const id of net.parts)pend.get(id)[net.kind==='neutral'?'n':'h']+=d};for(const n of nets)owe(n,1);
 const roomy=(id,more,cables,net)=>{const max=limit.get(id);if(max===Infinity)return true;const q={...pend.get(id)};if(net.parts.includes(id))q[net.kind==='neutral'?'n':'h']--;const later=Math.max(q.n,Math.ceil(q.h/2));return boxSpace(part.get(id),fill.get(id)+more+q.h+later,count.get(id)+cables+later)<=max+1e-9};
 // A cable already on this stretch with a wire to spare. A cable never mixes circuits.
 const slot=(k,net)=>(edges.get(k)||[]).find(c=>c.nets.every(m=>same(m,net))&&shopFits([...c.nets,net],most));
 const bad=(k,net)=>SHOP.broken*(way.get(k)+(banned.has(k)||!flat.has(k)?1:0)+(astray(k,net)?3:0));
 function step(u,v,net){
  const k=ek(u,v),s=slot(k,net),base=len.get(k);let cost=base*(s?SHOP.share:1)+(s?0:SHOP.beside*beside.get(k))+SHOP.spare*(shopSpares([...(s?.nets||[]),net])-(s?shopSpares(s.nets):0))+bad(k,net)+(k===lifted?SHOP.full:0);
  if(!s)cost+=SHOP.newCable+(edges.get(k)?.length?SHOP.twin:0);
  const more=s?wires([...s.nets,net])-wires(s.nets):2;
  for(const id of [u,v]){if(!s&&count.get(id)>=holes.get(id))cost+=SHOP.broken;if(more&&!roomy(id,more,s?0:1,net))cost+=SHOP.full}
  return Math.max(1,cost)}
 // Passing through can bring two new cables into the box, so there must be room for both.
 const through=(id,net)=>net.parts.includes(id)?0:id===src?SHOP.broken:SHOP.pass+(roomy(id,4,2,net)?0:SHOP.full);
 const tally=(k,wire,cable)=>{for(const id of k.split('|')){fill.set(id,fill.get(id)+wire);count.set(id,count.get(id)+cable)}};
 function put(k,net){const s=slot(k,net);if(!s){const [a,z]=k.split('|');edges.set(k,[...(edges.get(k)||[]),{nets:[net],a,z}]);return tally(k,2,1)}
  const was=wires(s.nets);edges.set(k,edges.get(k).map(c=>c===s?{...c,nets:[...c.nets,net]}:c));tally(k,wires([...s.nets,net])-was,0)}
 function pull(net){for(const [k,list] of [...edges])for(const s of list)if(s.nets.includes(net)){
   const rest=s.nets.filter(n=>n!==net);tally(k,(rest.length?wires(rest):0)-wires(s.nets),rest.length?0:-1);
   const next=edges.get(k).map(c=>c===s?{...c,nets:rest}:c).filter(c=>c.nets.length);if(next.length)edges.set(k,next);else edges.delete(k)}owe(net,1)}
 function grow(net){
  const tree=new Set([net.parts.includes(src)?src:net.parts[0]]),left=new Set(net.parts.filter(id=>!tree.has(id)));
  while(left.size){
   // Cheapest way from the tree so far to any box still to reach.
   const dist=new Map(),prev=new Map(),done=new Set();for(const id of tree)dist.set(id,0);let reach=null;
   for(;;){let u=null;for(const [id,d] of dist)if(!done.has(id)&&(u===null||d<dist.get(u)))u=id;if(u===null)break;done.add(u);if(left.has(u)){reach=u;break}
    const pass=tree.has(u)?0:through(u,net),d0=dist.get(u)+pass;for(const v of ids){if(done.has(v)||tree.has(v))continue;const d=d0+step(u,v,net);if(d<(dist.get(v)??Infinity)){dist.set(v,d);prev.set(v,u)}}}
   if(!reach)break;
   for(let v=reach;!tree.has(v);v=prev.get(v)){put(ek(prev.get(v),v),net);tree.add(v);left.delete(v)}}
  owe(net,-1)}
 // What the whole layout costs, and which nets had to break a rule.
 function total(){
  let sum=0;const inside=new Map();
  for(const [k,list] of edges)list.forEach((c,i)=>{sum+=SHOP.newCable+SHOP.beside*beside.get(k)+SHOP.spare*shopSpares(c.nets)+len.get(k)*(1+SHOP.share*(c.nets.length-1))+(i?SHOP.twin:0)+Math.max(...c.nets.map(n=>bad(k,n)));
   for(const n of c.nets)for(const id of k.split('|'))if(!n.parts.includes(id))inside.set(n.id+id,id)});
  for(const id of inside.values())sum+=id===src?SHOP.broken:SHOP.pass;
  for(const id of ids){sum+=SHOP.broken*Math.max(0,count.get(id)-holes.get(id));if(count.get(id)&&boxSpace(part.get(id),fill.get(id),count.get(id))>limit.get(id)+1e-9)sum+=SHOP.full}
  return sum}
 const save=()=>[new Map(edges),new Map(count),new Map(fill)],back=x=>{[edges,count,fill]=x.map(m=>new Map(m))};
 for(const net of nets)grow(net);
 let now=total();
 const attempt=(list,skip='')=>{const was=save();list.forEach(pull);lifted=skip;list.forEach(grow);lifted='';const t=total();if(t<now-1){now=t;return true}back(was);return false};
 for(let again=true,n=0;again&&n<8&&performance.now()<until;n++){again=false;
  for(const net of nets)if(attempt([net]))again=true;
  for(const [k,list] of [...edges])for(const c of list){if(performance.now()>until)break;if(!edges.get(k)?.includes(c))continue;if(attempt(c.nets,k)||(c.nets.length>1&&attempt([...c.nets].reverse(),k)))again=true}
  for(const x of nets)for(const y of nets){if(x===y||performance.now()>until)continue;if(x.parts.some(id=>y.parts.includes(id))&&attempt([x,y]))again=true}}
 // Small swaps can settle on a poor layout. Lifting a few nets at random and growing them again gets past it.
 const pick=shuffler(7);for(let n=0;n<SHOP.shake&&nets.length>3&&performance.now()<until;n++)attempt(pick(nets).slice(0,3+n%3));
 edges.forced=new Set([...edges].flatMap(([k,list])=>list.flatMap(c=>c.nets.filter(n=>bad(k,n)>0||k.split('|').some(id=>count.get(id)>holes.get(id))).map(n=>n.id))));edges.cost=now;return edges
}

// --- Laying the cables: one knockout each, no crossing, never past a box.
// Short cables go first. Cables that still break a rule are lifted out, with any cable they clash with, and laid
// again around the ones that are fine, free to pick any knockout that is left.
function shopLay(w,tries=14,until=Infinity){
 const saved={...COST};Object.assign(COST,{box:SHOP.broken,overlap:SHOP.broken,cross:SHOP.broken,corner:SHOP.broken,taken:SHOP.broken});
 try{
  const at=id=>partOf(w,id),size=r=>apart(at(r.a),at(r.z)),runs=new Map(),fixed=new Map(w.routes.map(r=>[r.id,[r.ka,r.kz]]));
  const lay=(r,g,free)=>{const [ka,kz]=free?[]:fixed.get(r.id),run=layRun(g,at(r.a),at(r.z),[],ka,kz);occupy(g,run);runs.set(r.id,run)};
  let g=wallGrid(w);for(const r of [...w.routes].sort((x,y)=>size(x)-size(y)))lay(r,g,false);
  let best=null;
  for(let n=0;n<tries;n++){
   const bad=shopCheck(w,runs);if(!best||bad.length<best.score)best={score:bad.length,runs:new Map(runs)};if(!bad.length||performance.now()>until)break;
   const hit=new Set(bad.flatMap(x=>x.routes)),list=w.routes.filter(r=>hit.has(r.id));
   // Every other time the clashing cables go in the opposite order, so each gets a turn at the best path.
   list.sort((x,y)=>n%2?size(y)-size(x):size(x)-size(y));
   g=wallGrid(w);for(const r of w.routes)if(!hit.has(r.id))occupy(g,runs.get(r.id));for(const r of list)lay(r,g,true)}
  // Each cable then gets one more look: with the others in place, a straighter run through other knockouts is taken.
  const messy=run=>run.points.slice(1).reduce((n,p,i)=>n+Math.abs(p[0]-run.points[i][0])+Math.abs(p[1]-run.points[i][1]),0)+40*(run.points.length-2);
  for(let again=true,n=0;again&&n<3;n++){again=false;for(const r of w.routes){if(performance.now()>until)break;const old=best.runs.get(r.id);if(old.points.length<3)continue;
   const g=wallGrid(w);for(const q of w.routes)if(q!==r)occupy(g,best.runs.get(q.id));const run=layRun(g,at(r.a),at(r.z),[]);if(!run.keys.length||messy(run)>=messy(old)-1)continue;
   const next=new Map(best.runs).set(r.id,run),score=shopCheck(w,next).length;if(score<=best.score){best={score,runs:next};again=true}}}
  for(const r of w.routes){const run=best.runs.get(r.id);r.bends=run.points.slice(1,-1).map(p=>[...p]);r.lock=true;if(run.keys.length){r.ka=run.keys[0].slice(r.a.length+1);r.kz=run.keys[1].slice(r.z.length+1)}else{delete r.ka;delete r.kz}}
  return best.score
 }finally{Object.assign(COST,saved)}
}
// Gives each cable the knockout on each box that faces where it goes. Two cables trade holes whenever that brings
// both nearer where they are going, which also keeps them from crossing as they leave the box.
function pickHoles(w){
 for(const p of shopBoxes(w)){const mine=w.routes.filter(r=>r.a===p.id||r.z===p.id),free=holesOf(p);if(!mine.length)continue;
  const far=(r,k)=>{const q=partOf(w,r.a===p.id?r.z:r.a),h=free.find(h=>h.k===k);return Math.abs(h.x-q.x)+Math.abs(h.y-q.y)},end=r=>r.a===p.id?'ka':'kz';
  const pairs=[];for(const r of mine)for(const h of free)pairs.push({r,h,cost:far(r,h.k)});
  pairs.sort((x,y)=>x.cost-y.cost);const used=new Set(),done=new Set();
  for(const {r,h} of pairs){if(used.has(h.k)||done.has(r))continue;used.add(h.k);done.add(r);r[end(r)]=h.k}
  for(let again=true,n=0;again&&n<20;n++){again=false;for(const x of mine)for(const y of mine){if(x===y||!x[end(x)]||!y[end(y)])continue;const a=x[end(x)],z=y[end(y)];if(far(x,z)+far(y,a)<far(x,a)+far(y,z)-1){x[end(x)]=z;y[end(y)]=a;again=true}}}}
}// --- Turning the chosen stretches into cables with every wire landed.
function shopBuild(design,nets,edges){
 const w=clone(design);if(methodOf(w)==='bx')w.method='bx';const net=new Map(nets.map(n=>[n.id,n])),ends=new Map(),at=id=>partOf(w,id),add=(id,key,e)=>{const k=id+'|'+key;ends.set(k,[...(ends.get(k)||[]),e])};
 w.routes=[];for(const p of w.parts){delete p.splices;if(p.type==='jbox'){Object.assign(p,{open:false,splices:[]});delete p.screw}}
 for(const list of edges.values())for(const s of list){
  // White is the neutral. With no neutral in the cable, white takes a traveler when there is more than one wire to carry.
  const kind=shopKind(s.nets),rank=n=>n.kind==='signal'?3:isTraveler(n)?2:isConstant(w,n)?0:1,hots=s.nets.filter(n=>n.kind!=='neutral').sort((x,y)=>rank(x)-rank(y)||(x.id<y.id?-1:1)),r=cable(w,s.a,s.z,[],kindFor(w,s.a,s.z,kind));
  let white=s.nets.find(n=>n.kind==='neutral');if(!white&&hots.length>1){const i=hots.findLastIndex(isTraveler);if(i>=0)[white]=hots.splice(i,1)}
  const of={Black:hots[0]?.id??null,Red:hots[1]?.id??null,Blue:hots[2]?.id??null,White:white?.id??null};
  for(const c of r.cores)for(const k of ['a','z'])add(r[k],c.color==='Green'?'ground':of[c.color]??'spare',{c,k})}
 for(const p of w.parts){
  for(const [key,list] of [...ends].filter(([k])=>k.startsWith(p.id+'|')).map(([k,v])=>[k.slice(p.id.length+1),v])){
   if(key==='ground'){if(postsOf(p).includes('G'))list.forEach(e=>e.c[e.k]='G');else capTogether(p,list);continue}
   if(key==='spare'){for(const e of list)capTogether(p,[e]);continue}
   const terms=net.get(key).terms.filter(t=>t[0]===p.id).map(t=>t[1]);
   if(!terms.length){if(list.length<2)throw Error('A wire of '+p.id+' has nowhere to go.');capTogether(p,list);continue}
   if(list.length<terms.length)throw Error(p.id+' needs a jumper between '+andList(terms)+'.');
   list.forEach((e,i)=>e.c[e.k]=terms[Math.min(i,terms.length-1)])}}
 return w
}

// --- The whole job: keep the wiring's connections, and find runs that follow the shop rules.
// Returns the new wall, whether it follows every rule, and what is still wrong with suggestions.
// How much work a wall is: its cables, and the wires in them that go to waste.
const shopSize=w=>w.routes.length+2*wallSpares(w);
function shopPlan(b,budget=6000){
 if(b.parts.some(p=>p.type==='splice'))throw Error('Optimize for shop works on walls without loose splice connectors.');
 const start=performance.now(),now=validate(b),design=now.pass?clone(b):solve(b);let r=shopTry(design,start,budget);
 // Wiring that already works is kept, unless starting over breaks fewer rules or needs fewer cables.
 if(now.pass&&performance.now()-start<budget*.7)try{const x=shopTry(solve(b),performance.now(),budget*.4),bad=q=>[q.test.errors.length+q.test.limits.length+checkRules(q.w,q.test.circuits).length?1:0,q.broken,shopSize(q.w)],m=bad(r),n=bad(x),i=m.findIndex((v,i)=>v!==n[i]);if(i>=0&&n[i]<m[i])r=x}catch{}
 const {w,test}=r;Object.assign(w,{id:b.id,name:b.name,power:false,tripped:false,breakerOpen:false});
 const pass=test.pass&&!checkRules(w,test.circuits).length,problems=shopCheck(w).map(x=>({...x,...shopAdvice(w,x)}));
 // A plan that breaks more shop rules than the runs already on the wall is no help: say so and keep the wall as it is.
 const mine=now.pass?shopCheck(b):null;
 // The same goes for a wall that keeps every rule already, unless the plan saves cable runs.
 if(mine&&(!pass||(!wrongMethod(b)&&mine.length<=problems.length&&(problems.length||shopSize(b)<=shopSize(w)))))return {w:clone(b),test:now,problems:mine.map(x=>({...x,...shopAdvice(b,x)})),pass:true,same:true};
 return {w,test,problems,pass}
}function shopTry(design,start,budget){
 const nets=netsOf(design,validate(design).circuits);
 let best=null,order=nets,mix=false;const banned=new Set(),shuffle=shuffler(5);
 for(let round=0;round<10;round++){
  // Growing the nets in another order can end in a different layout, so a few are tried and the cheapest is laid.
  const turns=mix?[1,2,3,4].map(()=>shuffle(nets)):[order,[...order].reverse(),[...order].sort((x,y)=>(y.kind==='neutral')-(x.kind==='neutral')),[...order].sort((x,y)=>isTraveler(y)-isTraveler(x))];let edges=null;
  for(const t of turns){if(edges&&performance.now()>start+budget*.6)break;const e=shopTopology(design,t,banned,start+budget*.7);if(!edges||e.cost<edges.cost-1)edges=e}
  let w;try{w=shopBuild(design,nets,edges)}catch(e){if(!best)throw e;break}
  let t1=performance.now();pickHoles(w);const broken=shopLay(w,14,start+budget);if(globalThis.SHOPLOG)console.log('round',round,'lay',Math.round(performance.now()-t1),'broken',broken);const test=validate(w),bad=[...test.errors,...test.limits,...checkRules(w,test.circuits)];
  const score=(bad.length?1e4:0)+broken*100+shopSize(w)+[...cableRuns(w).values()].reduce((n,r)=>n+r.points.length,0)/1e3;if(!best||score<best.score)best={w,score,test,broken,round};
  const clean=!broken&&!bad.length;if(clean&&!wallSpares(w))break;if(performance.now()-start>budget*(best.broken||best.test.errors.length?1:.5)||round-best.round>=3)break;
  // A clean plan with a wire left over is planned again from other starting orders. The better plan is kept.
  if(clean){mix=true;continue}
  // A stretch that could not be laid cleanly is left out next time, so the nets find another way.
  // Nets that had to break a rule are planned first next time, before others take the boxes they need.
  const late=order.filter(n=>edges.forced.has(n.id));if(late.length){order=[...late,...order.filter(n=>!edges.forced.has(n.id))]}
  const problems=shopCheck(w);let more=!!late.length;const span=r=>apart(partOf(w,r.a),partOf(w,r.z));for(const x of problems){const rs=x.routes.map(id=>w.routes.find(r=>r.id===id)).sort((m,n)=>span(n)-span(m));const r=rs[0];if(!r)continue;const k=r.a<r.z?r.a+'|'+r.z:r.z+'|'+r.a;if(!banned.has(k)){banned.add(k);more=true}}if(!more)break}
 return best
}
// What to do about a rule the plan could not keep, and why it could not be kept.
// A box can take a cable passing through only when its box fill leaves room for a cable in and a cable out.
function shopRoom(w,id){const p=partOf(w,id),max=boxLimit(w,p);if(max===Infinity)return true;const e=partEnds(w,p.id),g=e.filter(x=>x.c.color==='Green').length;return boxSpace(p,e.length-g+4,groundsAt(w,p.id,e)+2)<=max+1e-9}
function shopAdvice(w,x){
 const inch=id=>{const p=partOf(w,id);return p.type==='octagonBox'||['light','smoke'].includes(p.type)?'octagon':'device'},list=a=>a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a.at(-1);
 if(x.code==='feed')return {fix:'Run the cable from the panel to '+x.parts[0]+' first, and carry on from there.'};
 if(x.code==='full')return {fix:'Move a box so fewer cables need to meet in '+x.parts[0]+', or add a junction box beside it to gather them.'};
 if(x.code==='hole')return {fix:'Every knockout on '+x.parts[0]+' is taken. Add a junction box near it so the runs can share one cable.'};
 if(x.code==='cross')return {fix:'Add a junction box at the marked spot so both runs stop there, or move one of the boxes a little.'};
 const tight=x.parts.filter(id=>!shopRoom(w,id)),open=x.parts.filter(id=>!tight.includes(id));
 const why=tight.length?list(tight)+(tight.length>1?' are':' is')+' too full to take one more cable in and out (box fill). ':'';
 return {fix:why+(open.length?'Land the cable in '+list(open)+', cap the wires there, and go on with a new cable.':'Use a deeper box, move the box out of the path, or add a junction box at the marked spot.')}
}
