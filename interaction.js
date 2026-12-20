const pointers=new Map();let gesture=null;
function point(x,y){let p=wall.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(wall.getScreenCTM().inverse())}
// Parts stay far enough in for their box to fit on the wall. Cable bends may go closer to the edge.
function position(x,y,edge=60){let snap=n=>b.grid?Math.round(n/b.grid)*b.grid:n;return [Math.max(edge,Math.min(b.width-edge,snap(x))),Math.max(edge,Math.min(b.height-edge,snap(y)))]}
function zoom(f,x,y){let c=camera||[0,0,b.width,b.height];if(c[2]*f<(xrayOn()?45:b.width*.18)||c[2]*f>b.width*4)return;camera=[x-(x-c[0])*f,y-(y-c[1])*f,c[2]*f,c[3]*f];xrayOn()?drawWall():draw()}
$('plus').onclick=() =>centerZoom(.8);$('minus').onclick=()=>centerZoom(1.25);function centerZoom(f){let c=camera||[0,0,b.width,b.height];zoom(f,c[0]+c[2]/2,c[1]+c[3]/2)}$('fit').onclick=()=>{if(xrayOn())return xrayGo(0);camera=null;draw()};
wall.onwheel=e=>{e.preventDefault();let p=point(e.clientX,e.clientY);zoom(e.deltaY>0?1.12:.89,p.x,p.y)};
wall.ondragover=e=>e.preventDefault();wall.ondrop=e=>{e.preventDefault();let t=e.dataTransfer.getData('text/plain'),p=point(e.clientX,e.clientY);if(TYPES[t]&&$('view').value!=='Schematic')edit(()=>add(b,t,...position(p.x,p.y)))};
function tap(id,rid,p,core){let xy=position(p.x,p.y);
 if(['Route','Redraw'].includes(tool)){if(!start){if(id){start=id;msg('Tap bends or a destination component.')}return}
 if(!id){bends.push(position(p.x,p.y,10));msg(bends.length+' bend points. Tap destination to finish.');return}
 if(tool==='Redraw'){let r=b.routes.find(r=>r.id===start);if(id!==r?.z)return;edit(()=>r.bends=bends);setTool('Select');inspectRoute(r);return}
 if(id===start)return;let r;edit(()=>r=cable(b,start,id,bends,CABLES[wireKind]||[wireKind]));setTool('Select');if(b.exercise||[r.a,r.z].some(id=>partOf(b,id).type==='jbox'))msg('Cable run from '+r.a+' to '+r.z+'. Tap either end to wire it.');else inspectRoute(r);return}
 if(TYPES[tool]){if($('view').value==='Schematic')return msg('Choose Physical wall to place parts.');let placed;edit(()=>placed=add(b,tool,...xy));if(tool==='jbox'){setTool('Select');msg(placed.id+' placed. Route cables to it, then tap its lid to open it.')}return}
 if(tool==='Move'&&$('view').value!=='Schematic'){if(selected){let q=b.parts.find(x=>x.id===selected);edit(()=>{[q.x,q.y]=xy;selected=''})}else{selected=id;draw()}return}
 if(id){let q=b.parts.find(x=>x.id===id);if(b.power&&!b.tripped&&noNeutral(q))operate(()=>q.on=!q.on);else if(q.type==='jbox')openBench(id);else inspect(id)}else if(rid){const r=b.routes.find(x=>x.id===rid),c=r.cores.find(c=>c.id===core);if(!xrayOn())inspectRoute(r);else if(c&&xrayLook(wall.getScreenCTM().a,fitScale()).stage===2)wireCard(r,c);else cableCard(r)}}
wall.onpointerdown=e=>{flight++;wall.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){gesture={pinch:true,distance:distance()};return}
 gesture={x:e.clientX,y:e.clientY,id:e.target.closest('[data-part]')?.dataset.part,rid:e.target.closest('[data-route]')?.dataset.route,core:e.target.closest('[data-core]')?.dataset.core,base:[...(camera||[0,0,b.width,b.height])],drag:false}}
function distance(){let [a,z]=pointers.values();return Math.max(1,Math.hypot(a[0]-z[0],a[1]-z[1]))}
wall.onpointermove=e=>{if(!pointers.has(e.pointerId)||!gesture)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(gesture.pinch){if(pointers.size===2){let [a,z]=pointers.values(),p=point((a[0]+z[0])/2,(a[1]+z[1])/2),d=distance();zoom(gesture.distance/d,p.x,p.y);gesture.distance=d}return}
 let dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(Math.hypot(dx,dy)>5)gesture.drag=true;if(!gesture.drag)return;
 if(gesture.id&&tool==='Select'&&!xrayOn()&&$('view').value!=='Schematic'){let p=point(e.clientX,e.clientY);wall.querySelector('[data-part="'+gesture.id+'"]').setAttribute('transform','translate('+position(p.x,p.y).join(' ')+')')}
 else if(!gesture.id||xrayOn()){let s=wall.getScreenCTM().a,c=gesture.base;camera=[c[0]-dx/s,c[1]-dy/s,c[2],c[3]];xrayOn()?drawWall():draw()}}
wall.onpointerup=e=>{let g=gesture;pointers.delete(e.pointerId);if(!g)return;if(!pointers.size)gesture=null;if(g.pinch)return;let p=point(e.clientX,e.clientY);if(!g.drag)tap(g.id,g.rid,p,g.core);else if(g.id&&tool==='Select'&&!xrayOn()&&$('view').value!=='Schematic'){let q=b.parts.find(x=>x.id===g.id);edit(()=>{[q.x,q.y]=position(p.x,p.y)})}}
wall.onpointercancel=e=>{pointers.delete(e.pointerId);gesture=null;draw()};

