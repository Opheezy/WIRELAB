// X-ray view. Zooming in fades the jacket and box covers to show the colored wires, then opens the insulation to
// show copper and moving electrons. Every path and direction comes from the board's real connections.
// The direction shown is one half of an AC cycle, when electrons leave on the hot and return on the neutral.
const XRAY={ac:false,outlets:true,fault:''};
const FAULT_AMPS=60;

// --- Electricity. Positive flow means electrons move from a conductor's `a` end to its `z` end.
function xrayFlow(b,{outlets=true,fault=''}={}){
 const state=evaluate(b),src=b.parts.find(p=>p.type==='panel'),out={on:false,armor:b.routes.some(r=>r.bx),amps:{},works:{},supply:{},role:{},live:{},fault:null,state};
 if(b.parts.filter(p=>p.type==='panel').length!==1)return out;
 const wires=[],nodeOf={};
 for(const r of b.routes)for(const c of r.cores){
  const a=committed(b,r,c,'a'),z=committed(b,r,c,'z'),p=partOf(b,r.a),q=partOf(b,r.z),id=r.id+':'+c.id;nodeOf[id]=a||z;
  if(a&&z)wires.push({id,a,z,g:100/(40+Math.abs(p.x-q.x)+Math.abs(p.y-q.y))})}
 const joins=state.joined.map(([a,z])=>({id:'in:'+a+'|'+z,a,z,g:200}));
 const union=list=>{const up=new Map(),find=k=>{while(up.has(k))k=up.get(k);return k};for(const {a,z} of list){const x=find(a),y=find(z);if(x!==y)up.set(y,x)}return find};
 // BX armor and box screws are ground paths as well.
 const bonds=bondsOf(b).map(x=>({...x,g:1}));
 const alone=union([...wires,...bonds]),find=union([...wires,...joins,...bonds]),at=(p,t)=>key(p.id,t),hots=hotsOf(src);
 out.on=!!(b.power&&!b.tripped&&!b.breakerOpen&&!state.short);
 // What each wire is for, judged with every switch contact open.
 const jobs=new Map(),job=(k,v)=>{k=alone(k);if(!jobs.has(k))jobs.set(k,v)};
 hots.forEach(t=>job(at(src,t),'hot'));job(at(src,'N'),'neutral');job(at(src,'G'),'ground');
 const each=(type,f)=>b.parts.filter(p=>p.type===type).forEach(f);
 each('gfci',p=>{job(at(p,'LH'),'hot');job(at(p,'LN'),'neutral')});each('disconnect',p=>job(at(p,'B'),'hot'));
 each('switch3',p=>{job(at(p,'T1'),'traveler');job(at(p,'T2'),'traveler')});each('switch4',p=>['A1','A2','B1','B2'].forEach(t=>job(at(p,t),'traveler')));
 for(const t of ['switch','dimmer','photocell'])each(t,p=>{job(at(p,'A'),'switched');job(at(p,'B'),'switched')});each('switch3',p=>job(at(p,'C'),'switched'));each('smoke',p=>job(at(p,'I'),'signal'));
 const live=new Set(hots.map(t=>find(at(src,t))));
 for(const [id,k] of Object.entries(nodeOf)){out.role[id]=k&&jobs.get(alone(k))||'none';out.live[id]=out.on&&!!k&&live.has(find(k))}
 if(!out.on)return out;
 // Each working load draws its planning load from the board rules.
 const push=new Map(),put=(k,v)=>push.set(k,(push.get(k)||0)+v),volts=rulesOf(b).volts||120;
 const feed=p=>HOTS[CIRCUITS.indexOf(state.circuits[p.id])];
 for(const p of b.parts.filter(isLoad)){
  if(!state.loads[p.id]||!feed(p)||(!outlets&&isOutlet(p)))continue;
  const I=loadVA(b,p)/volts*(state.dim[p.id]??1),flip=find(at(p,'L'))===find(at(src,'N')),[h,n]=flip?['N','L']:[p.type==='halfhot'?'S':'L','N'];if(!I)continue;
  put(at(src,feed(p)),I);put(at(p,h),-I);put(at(p,n),I);put(at(src,'N'),-I);out.works[p.id]=flip?-I:I;out.supply[feed(p)]=(out.supply[feed(p)]||0)+I}
 const bad=fault&&partOf(b,fault);
 if(bad&&state.loads[fault]&&feed(bad)){const path=find(at(bad,'G'))===find(at(src,'G'));out.fault={id:fault,path,from:feed(bad)};
  if(path){put(at(src,feed(bad)),FAULT_AMPS);put(at(bad,'L'),-FAULT_AMPS);put(at(bad,'G'),FAULT_AMPS);put(at(src,'G'),-FAULT_AMPS)}}
 // Solve each connected piece as a resistor network, so parallel paths share the current.
 const edges=[...wires,...joins,...bonds].filter(e=>e.a!==e.z),pieces=new Map();
 for(const e of edges){const k=find(e.a);pieces.set(k,[...(pieces.get(k)||[]),e])}
 for(const list of pieces.values()){
  const ids=[...new Set(list.flatMap(e=>[e.a,e.z]))];if(!ids.some(k=>push.get(k)))continue;
  const n=ids.length-1,ix=new Map(ids.map((k,i)=>[k,i-1])),M=Array.from({length:n},(_,i)=>{const row=new Float64Array(n+1);row[n]=push.get(ids[i+1])||0;return row});
  for(const {a,z,g} of list){const i=ix.get(a),j=ix.get(z);if(i>=0)M[i][i]+=g;if(j>=0)M[j][j]+=g;if(i>=0&&j>=0){M[i][j]-=g;M[j][i]-=g}}
  for(let i=0;i<n;i++){let m=i;for(let j=i+1;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[m][i]))m=j;[M[i],M[m]]=[M[m],M[i]];
   for(let j=i+1;j<n;j++){const f=M[j][i]/M[i][i];if(f)for(let k=i;k<=n;k++)M[j][k]-=f*M[i][k]}}
  const V=new Float64Array(n);for(let i=n-1;i>=0;i--){let v=M[i][n];for(let k=i+1;k<n;k++)v-=M[i][k]*V[k];V[i]=v/M[i][i]}
  const volt=k=>ix.get(k)<0?0:V[ix.get(k)];for(const e of list){const I=e.g*(volt(e.a)-volt(e.z));if(Math.abs(I)>1e-4)out.amps[e.id]=I}}
 return out
}
const ROLES={
 hot:{name:'Hot',color:['Black','Red','Blue'],does:'Brings power from the breaker. It is live whenever the breaker is on, even when nothing is running.'},
 switched:{name:'Switched hot',color:['Black','Red','Blue'],does:'Carries power from a switch to what it controls. It is live only while the switch connects it.'},
 traveler:{name:'Traveler',color:['Black','Red','Blue'],does:'One of a pair between 3-way or 4-way switches. Flipping a switch moves the power from one traveler to the other.'},
 neutral:{name:'Neutral',color:['White'],does:'The way back. Current that went out on the hot has to return to the panel, and this wire completes the loop.'},
 ground:{name:'Ground',color:['Green'],does:'The safety wire. It normally carries nothing. If a hot wire touches metal, it gives that current a quick path back so the breaker trips.'},
 signal:{name:'Alarm signal',color:['Red'],does:'Links the smoke alarms. When one senses smoke it signals on this wire, and the others sound too.'},
 none:{name:'Not connected',color:COLORS,does:'Not joined to anything that gives it a job yet.'}};

// --- Places inside a box, measured from its center before rotation.
const INSIDE={
 light:{L:[-14,8],N:[14,8],G:[0,24]},socket:{L:[14,2],N:[-14,2],G:[0,31]},fullsw:{L:[14,2],N:[-14,2],G:[0,31]},halfhot:{S:[14,-16],L:[14,18],N:[-14,2],G:[0,31]},smoke:{L:[-15,-10],N:[15,-10],I:[-15,14],G:[15,14]},
 gfci:{L:[14,18],N:[-14,18],LH:[14,-18],LN:[-14,-18],G:[0,34]},switch:{A:[13,16],B:[13,-18],G:[-13,28]},dimmer:{A:[13,16],B:[13,-18],G:[-13,28]},photocell:{A:[13,16],B:[13,-18],N:[-13,-18],G:[-13,28]},
 switch3:{C:[13,16],T1:[-13,-18],T2:[13,-18],G:[-13,28]},switch4:{A1:[-13,-18],A2:[13,-18],B1:[-13,14],B2:[13,14],G:[0,34]},
 disconnect:{A:[12,-26],B:[12,20],G:[-16,34]},panel:{L:[-22,-28],L2:[-22,-6],L3:[-22,16],N:[22,-16],G:[22,24]},splice:{J:[0,0]},jbox:{G:[0,33]}};
const BOX_CAPS=[[-15,-13],[15,-13],[-15,14],[15,14],[0,0],[0,-27],[0,28],[-28,0],[28,0]],DEVICE_CAPS=[[0,4],[0,-10],[0,16],[-8,-28],[8,-28]];
function insideSpot(p,t){
 const s=splicesOf(p).find(s=>s.id===t),list=p.type==='jbox'?BOX_CAPS:DEVICE_CAPS,[x,y]=s?list[s.slot%list.length]:INSIDE[p.type]?.[t]||[0,0],a=p.angle*Math.PI/180;
 return [p.x+x*Math.cos(a)-y*Math.sin(a),p.y+x*Math.sin(a)+y*Math.cos(a)]
}
// A run moved sideways by o, so wires in one cable stay side by side around every bend.
function offsetRun(points,o){
 const p=points.filter((q,i)=>!i||q[0]!==points[i-1][0]||q[1]!==points[i-1][1]);if(p.length<2)return points;
 const side=p.slice(1).map((q,i)=>[-Math.sign(q[1]-p[i][1])*o,Math.sign(q[0]-p[i][0])*o]);
 return p.map(([x,y],i)=>{const m=side[i-1]||side[i],n=side[i]||m,same=m[0]===n[0]&&m[1]===n[1],back=m[0]===-n[0]&&m[1]===-n[1];return same||back?[x+m[0],y+m[1]]:[x+m[0]+n[0],y+m[1]+n[1]]})
}
// Arrowheads along the straight stretches, pointing the way the electrons move.
function arrows(points,o,amps){
 const p=offsetRun(points,o);let out='';
 for(let i=1;i<p.length;i++){const [a,z]=[p[i-1],p[i]],len=Math.hypot(z[0]-a[0],z[1]-a[1]),n=Math.floor(len/26)||(len>14?1:0),turn=Math.atan2(z[1]-a[1],z[0]-a[0])*180/Math.PI+(amps<0?180:0);
  for(let k=0;k<n;k++){const f=(k+.5)/n;out+=`<path class="arrow" transform="translate(${(a[0]+(z[0]-a[0])*f).toFixed(1)},${(a[1]+(z[1]-a[1])*f).toFixed(1)}) rotate(${turn.toFixed(0)})" d="M-1.500 -1.300L1.700 0L-1.500 1.300Z"/>`}}
 return out
}
const INWARD={left:[1,0],right:[-1,0],top:[0,1],bottom:[0,-1]},PITCH=3;
// One unbroken line for a conductor: terminal, box, cable, box, terminal.
function corePath(b,r,c,run){
 const o=(r.cores.indexOf(c)-(r.cores.length-1)/2)*PITCH,pts=offsetRun(run.points,o),f=n=>n.map(v=>+v.toFixed(2)).join(' ');
 const end=(k,[x,y])=>{const p=partOf(b,r[k]),[dx,dy]=INWARD[run.ends[k].side],known=terminalsOf(p).includes(c[k]),t=known?insideSpot(p,c[k]):[x+dx*13,y+dy*13];return {t,near:[x+dx*9,y+dy*9],out:known?[t[0]-dx*3,t[1]-dy*3]:t}};
 const a=end('a',pts[0]),z=end('z',pts.at(-1));
 return 'M'+f(a.t)+' C'+f(a.out)+' '+f(a.near)+' '+f(pts[0])+runPath(pts).replace(/^M\S+ \S+/,'')+' C'+f(z.near)+' '+f(z.out)+' '+f(z.t)
}

// --- Drawing. `look` holds how solid the jacket and insulation are (1 to 0) and the part of the wall in view.
const GAP=4;
function electrons(d,amps,look,fault){
 const dots=(cls,style)=>`<path class="electron ${cls}" d="${d}" style="${style}"/><path class="electron shine ${cls}" d="${d}" style="${style}"/>`;
 if(!amps)return `<path class="electron still" d="${d}"/>`;
 const v=fault?17:2.6+6*Math.sqrt(Math.min(1,Math.abs(amps)/look.most)),sign=amps>0?-1:1,now=look.now/1000,time=look.ac?1.5:GAP/v;
 return dots(look.ac?'sway':'go',`--d:${(sign*(look.ac?v*.9:GAP)).toFixed(2)}px;animation-duration:${time.toFixed(3)}s;animation-delay:-${(now%(time*2)).toFixed(3)}s`)
}
function metal(d,amps,look,{fault=false,skin='#4a3527',live=false}={}){
 const bare=look.skin<.98;
 return (live&&bare?`<path class="halo2" d="${d}"/>`:'')+`<path d="${d}" stroke="${skin}" stroke-width="2.8"/>`+(bare?`<path d="${d}" stroke="#7a3f18" stroke-width="1.7"/><path d="${d}" stroke="#e09a5f" stroke-width="1.45"/>`+electrons(d,amps,look,fault):'')
}
function xrayLayer(b,flow,look){
 const [vx,vy,vw,vh]=look.view,seen=(x0,y0,x1,y1)=>x1>=vx&&x0<=vx+vw&&y1>=vy&&y0<=vy+vh,runs=cableRuns(b);let boxes='',cables='',works='',marks='';
 const l=p=>p.map(v=>v.toFixed(2)).join(' '),inner=look.skin<.98;
 for(const p of b.parts){const o=outline(p);if(!seen(p.x-o.w-30,p.y-o.h-30,p.x+o.w+30,p.y+o.h+30))continue;
  const S=t=>insideSpot(p,t),e=ENCLOSURES[enclosureOf(p.type)],on=flow.on&&flow.state.loads[p.id];
  boxes+=`<g transform="translate(${p.x},${p.y}) rotate(${p.angle})">${enclosureOf(p.type)==='octagon'?`<polygon points="${OCTAGON(44)}"/>`:`<rect x="${-e.w}" y="${-e.h}" width="${2*e.w}" height="${2*e.h}" rx="4"/>`}</g>`;
  const line=(a,z,mid)=>'M'+l(a)+(mid?' Q'+l(mid)+' ':' L')+l(z),local=(x,y)=>{const a=p.angle*Math.PI/180;return [p.x+x*Math.cos(a)-y*Math.sin(a),p.y+x*Math.sin(a)+y*Math.cos(a)]};
  // Contacts inside switches, GFCIs and disconnects, drawn in the position they are in now.
  const shut=flow.state.joined.filter(([a])=>a.startsWith(p.id+'.'));
  for(const [a,z] of shut)works+=metal(line(S(a.split('.')[1]),S(z.split('.')[1])),flow.amps['in:'+a+'|'+z]||0,look,{skin:'#b9c0bd'});
  if(!shut.length)for(const [a,z] of contacts(p,true)){const s=S(a),t=S(z),[nx,ny]=[-(t[1]-s[1])*.45,(t[0]-s[0])*.45];works+=`<path d="${line(s,[s[0]+(t[0]-s[0])*.72+nx,s[1]+(t[1]-s[1])*.72+ny])}" stroke="#b9c0bd" stroke-width="2.8"/>`}
  if(isLoad(p)){const I=flow.works[p.id]||0,plug=isOutlet(p);
   if(p.type==='light'){const a=S('L'),z=S('N');if(on)boxes+=`<circle class="glow" cx="${p.x}" cy="${p.y}" r="38"/>`;works+=metal('M'+l(a)+[[-14,-12],[-9,-12],[-7,-18],[-3,-8],[0,-18],[3,-8],[7,-18],[9,-12],[14,-12]].map(q=>' L'+l(local(...q))).join('')+' L'+l(z),I,look,{skin:on?'#fff1a8':'#8f9997'})}
   else if(p.type==='smoke')works+=metal(line(S('L'),S('N'),local(0,-30)),I,look,{skin:'#8f9997'});
   else if(I)works+=metal(line(S(p.type==='halfhot'?'S':'L'),S('N'),local(0,p.type==='gfci'?32:22)),I,look,{skin:'#8f9997'});
   if(plug&&I&&inner)works+=`<text x="${local(0,10)[0]}" y="${local(0,10)[1]}">in use</text>`}
  if(p.type==='panel'){
   for(const t of hotsOf(p)){const I=flow.supply[t]||0;if(I)works+=metal(line(S('N'),S(t),local(0,-70)),I,look,{skin:'#8f9997'})}
   if(flow.fault?.path)works+=metal(line(S('G'),S(flow.fault.from),local(0,70)),FAULT_AMPS,look,{skin:'#8f9997',fault:true});
   if(inner)works+=`<text x="${local(0,-58)[0]}" y="${local(0,-58)[1]}">from the utility</text>`}
  if(flow.fault?.id===p.id)works+=metal(line(S('L'),S('G')),flow.fault.path?FAULT_AMPS:0,look,{skin:'#ff5a3c',fault:true})+`<circle class="spark" cx="${S('L')[0]}" cy="${S('L')[1]}" r="6"/>`;
  for(const t of postsOf(p)){const [x,y]=S(t);works+=`<circle class="post ${t==='G'?'g':['N','LN'].includes(t)?'n':'h'}" cx="${x}" cy="${y}" r="3"/>`+(inner?`<text x="${x}" y="${y-4.6}">${p.type==='panel'&&t!=='N'&&t!=='G'?(p.circuits>1?terminalLabel(p,t):'Breaker'):TERMINAL_LABELS[p.type]?.[t]||({L:'Hot',N:'Neutral',G:'Ground',A:'In',B:'Out'})[t]||''}</text>`:'')}
  for(const s of splicesOf(p)){const [x,y]=S(s.id);works+=`<circle cx="${x}" cy="${y}" r="4.2" fill="${s.tight?capInk[s.cap]:'none'}" fill-opacity=".45" stroke="${s.tight?capInk[s.cap]:'#ffd36b'}" stroke-width="1" ${s.tight?'':'stroke-dasharray="2 1.500"'}/>`}
 }
 const taped=tapedWhites(b);for(const r of b.routes){const run=runs.get(r.id),xs=run.points.map(p=>p[0]),ys=run.points.map(p=>p[1]);if(!seen(Math.min(...xs)-50,Math.min(...ys)-50,Math.max(...xs)+50,Math.max(...ys)+50))continue;
  const bed=runPath(run.points),wide=Math.max(6,r.cores.length*PITCH+1.5);cables+=r.bx?`<path d="${bed}" class="armorbed" stroke="${Math.abs(flow.amps['armor:'+r.id]||0)>FAULT_AMPS/2?'#ff5a3c':'#aebaba'}" stroke-opacity=".75" stroke-width="${wide+3}"/><path d="${bed}" stroke="#4d5b61" stroke-width="${wide}"/>`:`<path d="${bed}" stroke="#e7eadf" stroke-opacity=".5" stroke-width="${wide}"/>`;
  for(const c of r.cores){const id=r.id+':'+c.id,d=corePath(b,r,c,run),I=flow.amps[id]||0;
   cables+=`<g data-route="${esc(r.id)}" data-core="${c.id}">`+metal(d,I,look,{skin:WIRE[c.color],live:flow.live[id],fault:Math.abs(I)>FAULT_AMPS/2})+(look.skin>.01?`<path d="${d}" stroke="${WIRE[c.color]}" stroke-width="2.8" opacity="${look.skin.toFixed(2)}"/>`+(taped.has(id)?`<path class="tape" pathLength="100" d="${d}" stroke="#15191a" stroke-width="3.2" stroke-linecap="butt" stroke-dasharray="0 6 4 80 4 100" opacity="${look.skin.toFixed(2)}"/>`:''):'')+`<path d="${d}" stroke="transparent" stroke-width="${PITCH}"/></g>`;
   if(I&&!look.ac&&look.skin<.5)marks+=arrows(run.points,(r.cores.indexOf(c)-(r.cores.length-1)/2)*PITCH,I)}}
 return `<g class="xray" fill="none" stroke-linecap="round" stroke-linejoin="round"><g class="xbox">${boxes}</g>${cables}<g pointer-events="none">${marks}</g><g class="xworks" pointer-events="none">${works}</g></g>`
}

// --- Zoom. `px` is how many screen pixels one wall unit covers, and `fit` is the same with the whole wall in view.
const clamp01=v=>Math.max(0,Math.min(1,v)),openAt=fit=>Math.max(1.25,fit*1.15);
function xrayLook(px,fit){const a=openAt(fit),jacket=1-clamp01((px-a)/(a*.5)),skin=1-clamp01((px-a*2.2)/(a*1.1));return {jacket,skin,stage:jacket>.5?0:skin>.5?1:2}}
const xraySize=(stage,fit)=>openAt(fit)*[0,1.95,4.6][stage];
// Where to look: the closest stretch of cable, or beside a working box when starting from the whole wall.
function xrayFocus(b,flow,from){
 const runs=cableRuns(b);if(!b.routes.length)return from||[b.width/2,b.height/2];
 if(!from){const busy=r=>r.cores.reduce((n,c)=>n+Math.abs(flow.amps[r.id+':'+c.id]||0),0),r=[...b.routes].sort((m,n)=>busy(n)-busy(m))[0],k=partOf(b,r.a).type==='panel'?'z':'a',e=runs.get(r.id).ends[k],[dx,dy]=INWARD[e.side];return [e.x+dx*5,e.y+dy*5]}
 let best=null;for(const {points} of runs.values())for(let i=1;i<points.length;i++){const [a,z]=[points[i-1],points[i]],x=Math.max(Math.min(a[0],z[0]),Math.min(Math.max(a[0],z[0]),from[0])),y=Math.max(Math.min(a[1],z[1]),Math.min(Math.max(a[1],z[1]),from[1])),d=Math.hypot(x-from[0],y-from[1]);if(!best||d<best.d)best={d,at:[x,y]}}
 return best.at
}
const XRAY_TEXT=(flow,stage,any)=>!any?'No cables yet. Wire this wall, or solve it, then come back to see inside.':
 flow.fault?(flow.fault.path?'Hot is touching metal at '+flow.fault.id+'. '+(flow.armor?'The armor and the ground wire carry':'Green carries')+' the surge back to the panel.':'Hot is touching metal at '+flow.fault.id+', and its ground is open. The metal stays live and the breaker never trips.'):
 stage===0?'From the outside, every cable looks alike. Zoom in to see through it.':
 stage===1?'Black and red bring power. White takes it back. Green stands by for safety.'+(flow.on?'':' Power is off now.'):
 !flow.on?'Power is off. The electrons are still in the copper, but nothing is pushing them.':
 'It is all the same copper. Only the color tells you its job. '+(XRAY.ac?'AC electrons rock back and forth 60 times a second, slowed way down here.':'Blue electrons go out on hot and back on neutral. This is half of one AC cycle.');

// --- Controls. These run only in the app.
let xrayMade='',xrayFlowAt='',xrayFlowNow=null,flight=0,faultTimer=0,xrayMoving=false,xrayFrames=0;
let drawnLook=null;
// True when the view has left the part that was drawn, or the covers should look more or less solid.
function xrayStale(){
 const d=drawnLook,v=viewNow(),w=wall.clientWidth/v.s/2,h=wall.clientHeight/v.s/2,l=xrayLook(v.s,fitScale()),r=n=>Math.round(n*20)/20;
 if(!d||r(l.jacket)!==d.jacket||r(l.skin)!==d.skin||l.stage!==d.stage)return true;if(l.jacket===1)return false;
 return v.x-w<d.view[0]||v.y-h<d.view[1]||v.x+w>d.view[0]+d.view[2]||v.y+h>d.view[1]+d.view[3]
}
const xrayOn=()=>$('view').value==='X-ray';
function currentFlow(){const k=JSON.stringify([b.parts,b.routes,b.power,b.tripped,b.breakerOpen,b.rules,XRAY.outlets,XRAY.fault]);if(k!==xrayFlowAt){xrayFlowAt=k;xrayFlowNow=xrayFlow(b,XRAY)}return xrayFlowNow}
const fitScale=()=>Math.min(wall.clientWidth/b.width,wall.clientHeight/b.height)||1;
function drawXray(){
 const cam=camera||[0,0,b.width,b.height],w=wall.clientWidth||1,h=wall.clientHeight||1,px=Math.min(w/cam[2],h/cam[3]),look=xrayLook(px,fitScale()),flow=currentFlow(),far=1.9;for(const k of ['jacket','skin'])look[k]=Math.round(look[k]*20)/20;
 const cx=cam[0]+cam[2]/2,cy=cam[1]+cam[3]/2;Object.assign(look,{view:[cx-w/px/2*far,cy-h/px/2*far,w/px*far,h/px*far],ac:XRAY.ac,now:performance.now(),most:Math.max(.1,...Object.values(flow.amps).map(Math.abs).filter(v=>v<FAULT_AMPS/2))});
 drawnLook=look;paint(renderWall(b,'X-ray',selected,{jacket:look.jacket,layer:look.jacket<1?xrayLayer(b,flow,look):''}));
 const made=JSON.stringify([look.stage,XRAY,flow.on,flow.fault,!!b.routes.length]);if(made!==xrayMade){xrayMade=made;xrayPanel(look.stage,flow)}
}
function xrayPanel(stage,flow){
 const box=$('xpanel'),held=box.contains(document.activeElement)?document.activeElement.textContent:'';box.replaceChildren();
 const steps=el('div','',box,'xsteps');['Wall','Wires','Copper'].forEach((t,i)=>btn(t,()=>xrayGo(i),steps,i===stage?'active':'').setAttribute('aria-pressed',i===stage));
 el('p',XRAY_TEXT(flow,stage,b.routes.length),box).setAttribute('role','status');
 const row=el('div','',box,'xopts'),chip=(text,on,fn)=>btn(text,fn,row,on?'active':'').setAttribute('aria-pressed',on);
 chip('Back and forth (AC)',XRAY.ac,()=>{XRAY.ac=!XRAY.ac;drawXray()});chip('Outlets in use',XRAY.outlets,()=>{XRAY.outlets=!XRAY.outlets;drawXray()});
 [...box.querySelectorAll('button')].find(n=>n.textContent===held)?.focus()
}
// Glide to a zoom level. Any touch on the wall stops it.
function xrayGo(stage,at){
 const w=wall.clientWidth,h=wall.clientHeight,cam=camera||[0,0,b.width,b.height],s0=Math.min(w/cam[2],h/cam[3]),c0=[cam[0]+cam[2]/2,cam[1]+cam[3]/2];
 const s1=stage?xraySize(stage,fitScale()):fitScale(),c1=stage?at||xrayFocus(b,currentFlow(),camera?c0:null):[b.width/2,b.height/2],set=(s,c)=>camera=[c[0]-w/s/2,c[1]-h/s/2,w/s,h/s],mine=++flight,t0=performance.now();
 const done=()=>{xrayMoving=false;if(stage)set(s1,c1);else camera=null;drawWall()};if(matchMedia('(prefers-reduced-motion: reduce)').matches)return done();
 xrayMoving=true;xrayFrames=0;const tick=now=>{if(mine!==flight||!xrayOn()){if(mine===flight)xrayMoving=false;return}xrayFrames++;const t=Math.min(1,Math.max(0,(now-t0)/700)),k=t*t*(3-2*t);if(t===1)return done();
  const s=s0*(s1/s0)**k,m=Math.abs(s1-s0)<1e-6?k:(1/s0-1/s)/(1/s0-1/s1);set(s,[c0[0]+(c1[0]-c0[0])*m,c0[1]+(c1[1]-c0[1])*m]);moveView();requestAnimationFrame(tick)};requestAnimationFrame(tick)
}
// What one wire is for and what it is doing now.
function wireCard(r,c){
 const flow=currentFlow(),id=r.id+':'+c.id,role=ROLES[flow.role[id]],I=flow.amps[id]||0,live=flow.live[id],kind=flow.role[id];
 dialog(c.color+' wire · '+role.name);const top=el('div','',body,'cablepick');el('i','',top,'core '+c.color);const t=el('span','',top);el('b',r.a+' → '+r.z,t);el('small',cableKind(r),t);
 el('h3','What it is for');el('p',role.does);el('h3','Right now');
 el('p',!flow.on?'Power is off. Nothing is pushing the electrons.':Math.abs(I)>1e-3?'Carrying about '+(Math.abs(I)<1?Math.abs(I).toFixed(2):Math.abs(I).toFixed(1))+' A. In this half of the AC cycle, electrons move from '+(I>0?r.a+' to '+r.z:r.z+' to '+r.a)+'.':live?'Live, with nothing flowing. Do not touch it: 120 V is waiting for any path, including you.':kind==='ground'?'Nothing is flowing, which is how it should be.':'No current.');
 el('h3','Why the color matters');el('p',tapedWhites(b).has(id)?'White usually means neutral. This one is a traveler, so it is marked with black tape to warn the next person that it can be live.':role.color.includes(c.color)?'Without its insulation this is plain copper, the same as every other wire here. '+({Black:'Black warns the next person that it can be live.',Red:'Red warns the next person that it can be live, and tells it apart from black.',Blue:'Blue warns the next person that it can be live, and tells it apart from black and red.',White:'White tells the next person it is the return, not a feed.',Green:'Green tells the next person it is only for safety.'})[c.color]:'This '+c.color.toLowerCase()+' wire is doing the job of a '+role.name.toLowerCase()+'. It still works, because copper is copper, but the color now tells the next person something untrue.');
 if(kind==='ground')btn('Show a hot wire touching metal',()=>{sheet.close();showFault(r)},body,'gold');
 btn('Edit this cable',()=>inspectRoute(r))
}
function cableCard(r){const flow=currentFlow();dialog(cableKind(r)+' · '+r.a+' → '+r.z);el('p','Inside this cable, each wire has its own job. Pick one.');
 for(const c of r.cores){const n=btn('',()=>wireCard(r,c),body,'cablepick'),role=ROLES[flow.role[r.id+':'+c.id]];el('i','',n,'core '+c.color);const t=el('span','',n);el('b',c.color+' · '+role.name,t);el('small',flow.amps[r.id+':'+c.id]?'Carrying current now':flow.live[r.id+':'+c.id]?'Live, nothing flowing':'No current now',t)}
 btn('Edit this cable',()=>inspectRoute(r))}
// A picture only. The board itself is not changed.
function showFault(r){
 const on=currentFlow().state.loads,near=[r.a,r.z].find(id=>on[id]),id=near||b.parts.find(p=>isLoad(p)&&on[p.id])?.id;if(!b.power||!id)return msg('Turn on power and a light first. Then this can show a fault.');
 dropGesture();XRAY.fault=id;const p=partOf(b,id),flow=currentFlow();xrayGo(2,[p.x,p.y]);clearTimeout(faultTimer);
 faultTimer=setTimeout(()=>{XRAY.fault='';if(xrayOn()){drawXray();msg(flow.fault?.path?'A real breaker trips in a split second here. '+(flow.armor?'The armor and ground':'Green')+' gave the surge a way home.':'With no ground, nothing trips and '+id+' stays dangerous to touch.')}},7000)
}
function toggleXray(){$('view').value=xrayOn()?'Physical wall':'X-ray';$('view').onchange()}
