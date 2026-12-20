// Where each cable runs on the wall. Every device sits in a box with knockouts. A cable leaves through a free
// knockout, keeps its own lane, goes around other boxes and passes through any bends the student tapped.
// Runs are derived from the layout. They are never saved and never affect connections.
const ENCLOSURES={
 // Shop boxes: a light box has one knockout per side. A device box has one top and bottom and three per side.
 octagon:{w:44,h:44,tb:[0],lr:[0]},
 gang:{w:34,h:50,tb:[0],lr:[-30,0,30]},
 panel:{w:46,h:72,tb:[-30,-10,10,30],lr:[-50,-30,-10,10,30,50]},
 disconnect:{w:38,h:54,tb:[-10,10],lr:[-10,10]},
 connector:{w:22,h:14,tb:[0],lr:[0]}};
const enclosureOf=t=>['light','jbox','smoke'].includes(t)?'octagon':t==='panel'?'panel':t==='disconnect'?t:t==='splice'?'connector':'gang';
// Outline of a part's box on the wall, allowing for rotation.
function outline(p){const e=ENCLOSURES[enclosureOf(p.type)];return Math.abs(p.angle%180)===90?{w:e.h,h:e.w,tb:e.lr,lr:e.tb}:e}
// The name tag sits off a top corner, clear of the knockouts.
function tagSpot(b,p){const o=outline(p),left=p.x-o.w-34>0&&(p.type==='jbox'||p.x+o.w+34>b.width);return {x:(left?-1:1)*(o.w+13),y:-o.h-(enclosureOf(p.type)==='octagon'?-2:8)}}

const SIDES=['right','bottom','left','top'],DX=[1,0,-1,0],DY=[0,1,0,-1];
// Every knockout of a box on the wall: its side, which one along that side ("side:number"), and where it is.
function holesOf(p){const o=outline(p),out=[];for(let d=0;d<4;d++){const flat=d%2===0,sign=d<2?1:-1,list=flat?o.lr:o.tb;list.forEach((s,n)=>out.push({k:d+':'+n,d,n,count:list.length,side:SIDES[d],x:flat?p.x+sign*o.w:p.x+s,y:flat?p.y+s:p.y+sign*o.h}))}return out}
// The knockout nearest a wall point. Near the middle of the box no hole is meant, so the router picks.
function holeNear(p,x,y){if(!p)return '';const o=outline(p);if(Math.abs(x-p.x)<o.w*.45&&Math.abs(y-p.y)<o.h*.45)return '';let best=null;for(const h of holesOf(p)){const d=Math.hypot(h.x-x,h.y-y);if(!best||d<best.d)best={d,k:h.k}}return best?.k||''}
const HOLE_SIDE={right:'Right side',bottom:'Bottom',left:'Left side',top:'Top'};
function holeName(h){if(h.count===1)return HOLE_SIDE[h.side];const flat=h.d%2===0;if(flat&&h.count===3)return HOLE_SIDE[h.side]+' · '+['top','middle','bottom'][h.n];return HOLE_SIDE[h.side]+' · '+(h.n+1)+' from the '+(flat?'top':'left')}
const COST={turn:5,cross:10,corner:20,beside:4,overlap:60,box:40,tag:6,taken:90};
function wallGrid(b){
 let G=10;while(b.width*b.height/G/G>15000)G*=2;
 const nx=Math.floor(b.width/G),ny=Math.floor(b.height/G),n=(nx+1)*(ny+1),g={G,nx,ny,n,at:(i,j)=>j*(nx+1)+i,block:new Uint16Array(n),eh:new Uint8Array(n),ev:new Uint8Array(n),nh:new Uint8Array(n),nv:new Uint8Array(n),corner:new Uint8Array(n),taken:new Set()};
 const fill=(x0,x1,y0,y1,cost)=>{for(let j=Math.max(0,Math.ceil(y0/G));j<=Math.min(ny,y1/G);j++)for(let i=Math.max(0,Math.ceil(x0/G));i<=Math.min(nx,x1/G);i++)g.block[g.at(i,j)]+=cost};
 for(const p of b.parts){const o=outline(p),t=tagSpot(b,p);fill(p.x-o.w-9,p.x+o.w+9,p.y-o.h-9,p.y+o.h+9,COST.box);fill(p.x+t.x-20,p.x+t.x+20,p.y+t.y-12,p.y+t.y+12,COST.tag)}
 return g
}
// Knockouts of one box, each with the wall point just outside it where a run starts.
function knockouts(g,p){
 const o=outline(p),out=[],G=g.G;
 for(let d=0;d<4;d++){const flat=d%2===0,sign=d<2?1:-1,edge=(flat?p.x:p.y)+sign*(flat?o.w:o.h),lane=(sign>0?Math.ceil((edge+14)/G):Math.floor((edge-14)/G));
  (flat?o.lr:o.tb).forEach((s,n)=>{const along=Math.round(((flat?p.y:p.x)+s)/G),i=flat?lane:along,j=flat?along:lane;
   if(i<1||j<1||i>=g.nx||j>=g.ny)return;out.push({key:p.id+':'+d+':'+n,d,n,i,j,x:flat?edge:along*G,y:flat?along*G:edge})})}
 return out
}
// Cheapest lane from any start to any goal. Turns, crossings and running beside another cable all cost extra.
function findLane(g,starts,goals){
 const S=g.n*4,dist=new Float64Array(S).fill(Infinity),prev=new Int32Array(S).fill(-1),from=new Map(),heap=[];
 const push=(f,s)=>{let i=heap.length;heap.push([f,s]);while(i){const p=(i-1)>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,s]};
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c}heap[i]=last}return top};
 const ends=new Map();let i0=1e9,i1=-1,j0=1e9,j1=-1;
 for(const t of goals){const k=g.at(t.i,t.j);ends.set(k,[...(ends.get(k)||[]),t]);i0=Math.min(i0,t.i);i1=Math.max(i1,t.i);j0=Math.min(j0,t.j);j1=Math.max(j1,t.j)}
 const left=(i,j)=>Math.max(0,i0-i,i-i1)+Math.max(0,j0-j,j-j1);
 for(const s of starts){const k=g.at(s.i,s.j)*4+s.d;if(s.cost<dist[k]){dist[k]=s.cost;from.set(k,s);push(s.cost+left(s.i,s.j),k)}}
 let best=null;
 while(heap.length){
  const [f,s]=pop();if(best&&f>=best.cost)break;
  const d=s%4,k=s>>2,i=k%(g.nx+1),j=(k-i)/(g.nx+1),c=dist[s];if(f>c+left(i,j)+1e-9)continue;
  for(const t of ends.get(k)||[]){if(t.d!==undefined&&t.d===d)continue;const total=c+t.cost+(t.d===undefined||(t.d+2)%4===d?0:COST.turn);if(!best||total<best.cost)best={cost:total,state:s,goal:t}}
  for(let e=0;e<4;e++){
   if((e+2)%4===d)continue;const ni=i+DX[e],nj=j+DY[e];if(ni<1||nj<1||ni>=g.nx||nj>=g.ny)continue;
   const q=g.at(ni,nj),edge=Math.min(k,q),flat=e%2===0,used=flat?g.eh:g.ev,side=flat?g.nx+1:1;
   let w=1+g.block[q]+(used[edge]?COST.overlap:0)+(used[edge-side]?COST.beside:0)+(used[edge+side]?COST.beside:0)+((flat?g.nv:g.nh)[q]?COST.cross:0)+(g.corner[q]?COST.corner:0);
   if(e!==d)w+=COST.turn+(g.nh[k]||g.nv[k]?COST.corner:0);
   const v=q*4+e;if(c+w<dist[v]){dist[v]=c+w;prev[v]=s;from.delete(v);push(c+w+left(ni,nj),v)}
  }
 }
 if(!best)return null;
 const cells=[];let s=best.state;for(;;){const k=s>>2,i=k%(g.nx+1);cells.unshift([i,(k-i)/(g.nx+1)]);if(from.has(s))break;s=prev[s]}
 return {cells,start:from.get(s),goal:best.goal,d:best.state%4}
}
function occupy(g,run){
 run.keys.forEach(k=>g.taken.add(k));const c=run.cells;
 c.forEach(([i,j],n)=>{const k=g.at(i,j),dirs=[c[n-1],c[n+1]].map((m,x)=>m?m[1]===j:run.flat[x]);
  if(dirs[0]!==dirs[1])g.corner[k]=1;for(const flat of dirs)(flat?g.nh:g.nv)[k]=1;
  const m=c[n+1];if(m)(m[1]===j?g.eh:g.ev)[Math.min(k,g.at(...m))]=1})
}
function straightRun(a,z){const side=(p,q)=>({side:q.x>=p.x?'right':'left',x:p.x,y:p.y});return {points:[[a.x,a.y],[z.x,a.y],[z.x,z.y]],cells:[],keys:[],flat:[],ends:{a:side(a,z),z:side(z,a)}}}
// ka and kz are the knockouts the student chose at each end. Without one, the cheapest free hole is used.
// A locked cable was planned whole, so between its bends it runs straight, exactly as planned.
function layRun(g,a,z,bends,ka,kz,lock){
 const ports=(p,k)=>{const all=knockouts(g,p).map(h=>({...h,cost:g.taken.has(h.key)?COST.taken:0})),mine=k&&all.find(h=>h.d+':'+h.n===k);return mine?[{...mine,cost:0}]:all};
 let starts=ports(a,ka),cells=[],first=null,last=null;const goals=ports(z,kz);if(!starts.length||!goals.length)return straightRun(a,z);
 const stops=bends.map(([x,y])=>({i:Math.max(1,Math.min(g.nx-1,Math.round(x/g.G))),j:Math.max(1,Math.min(g.ny-1,Math.round(y/g.G))),cost:0}));
 const line=(s,t)=>{if(s.i!==t.i&&s.j!==t.j)return null;const di=Math.sign(t.i-s.i),dj=Math.sign(t.j-s.j),cells=[[s.i,s.j]];let i=s.i,j=s.j;while(i!==t.i||j!==t.j){i+=di;j+=dj;cells.push([i,j])}return {cells,start:s,goal:t,d:di>0?0:di<0?2:dj>0?1:dj<0?3:s.d}};
 for(const stop of [...stops,null]){
  const leg=(lock&&starts.length===1&&(stop||goals.length===1)&&line(starts[0],stop||goals[0]))||findLane(g,starts,stop?[stop]:goals);if(!leg)return straightRun(a,z);
  first??=leg.start;cells.push(...(cells.length?leg.cells.slice(1):leg.cells));last=leg.goal;if(stop)starts=[{...stop,d:leg.d}]
 }
 const all=[[first.x,first.y],...cells.map(([i,j])=>[i*g.G,j*g.G]),[last.x,last.y]];
 const points=all.filter((p,n)=>{const q=all[n-1],r=all[n+1];return !q||!r||!((q[0]===p[0]&&p[0]===r[0])||(q[1]===p[1]&&p[1]===r[1]))});
 return {points,cells,keys:[first.key,last.key],flat:[first.d%2===0,last.d%2===0],ends:{a:{side:SIDES[first.d],x:first.x,y:first.y},z:{side:SIDES[last.d],x:last.x,y:last.y}}}
}
// Cables keep their lanes as new ones are added, so only the first changed cable and those after it are laid again.
let laid={wall:'',runs:[]};
function cableRuns(b){
 const wall=JSON.stringify([b.width,b.height,b.parts.map(p=>[p.id,p.type,p.x,p.y,p.angle])]),sigs=b.routes.map(r=>JSON.stringify([r.id,r.a,r.z,r.bends,r.ka,r.kz,r.lock]));
 if(laid.wall!==wall||laid.runs.length!==sigs.length||sigs.some((s,i)=>laid.runs[i].sig!==s)){
  const old=laid.wall===wall?laid.runs:[],runs=[],g=wallGrid(b);let same=true;
  b.routes.forEach((r,i)=>{same&&=old[i]?.sig===sigs[i];const run=same?old[i].run:layRun(g,partOf(b,r.a),partOf(b,r.z),r.bends,r.ka,r.kz,r.lock);occupy(g,run);runs.push({sig:sigs[i],id:r.id,run})});
  laid={wall,runs}
 }
 return new Map(laid.runs.map(x=>[x.id,x.run]))
}
// The knockout a cable uses at one end.
const cableEntry=(b,r,k)=>cableRuns(b).get(r.id).ends[k];
// Romex bends in a curve, not a sharp corner.
function runPath(points){
 let d='M'+points[0].join(' ');
 for(let i=1;i<points.length-1;i++){const [p,q,r]=[points[i-1],points[i],points[i+1]],cut=(m,n)=>{const l=Math.hypot(m[0]-n[0],m[1]-n[1])||1,c=Math.min(10,l/2);return [n[0]+(m[0]-n[0])*c/l,n[1]+(m[1]-n[1])*c/l]};d+=' L'+cut(p,q).join(' ')+' Q'+q.join(' ')+' '+cut(r,q).join(' ')}
 return d+' L'+points.at(-1).join(' ')
}
