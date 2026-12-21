// Touch on the wall: one finger pans or drags a part, two fingers zoom and pan together, a tap selects.
// Every time a finger lands or lifts, the gesture starts again from where the wall is now, so nothing jumps.
let gesture=null,moveFrame=0;
// The knockout picked on the box a cable starts from.
let startHole={id:'',k:''};
function point(x,y){let p=wall.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(wall.getScreenCTM().inverse())}
// Parts stay far enough in for their box to fit on the wall. Cable bends may go closer to the edge.
function position(x,y,edge=60){let snap=n=>b.grid?Math.round(n/b.grid)*b.grid:n;return [Math.max(edge,Math.min(b.width-edge,snap(x))),Math.max(edge,Math.min(b.height-edge,snap(y)))]}

// --- The view, as pixels per wall unit and the wall point at the middle of the screen.
function viewNow(){const c=camera||[0,0,b.width,b.height];return {s:Math.min((wall.clientWidth||1)/c[2],(wall.clientHeight||1)/c[3]),x:c[0]+c[2]/2,y:c[1]+c[3]/2}}
const zoomLimits=()=>{const fit=fitScale();return [fit*.8,Math.max(fit*5.5,(wall.clientWidth||1)/(xrayOn()?45:180))]};
// The middle of the screen always stays on the wall, so the wall can never be lost off screen.
function setView({s,x,y}){
 const [least,most]=zoomLimits(),w=wall.clientWidth||1,h=wall.clientHeight||1;s=Math.max(least,Math.min(most,s));
 x=Math.max(0,Math.min(b.width,x));y=Math.max(0,Math.min(b.height,y));camera=[x-w/s/2,y-h/s/2,w/s,h/s]
}
// Zooms while holding wall point x,y still on the screen.
function zoom(f,x,y){const v=viewNow(),[least,most]=zoomLimits(),s=Math.max(least,Math.min(most,v.s/f)),k=v.s/s;flight++;setView({s,x:x+(v.x-x)*k,y:y+(v.y-y)*k});moveView()}
function centerZoom(f){const v=viewNow();zoom(f,v.x,v.y)}
$('plus').onclick=()=>centerZoom(.7);$('minus').onclick=()=>centerZoom(1/.7);$('fit').onclick=()=>{if(xrayOn())return xrayGo(0);camera=null;draw()};
wall.onwheel=e=>{e.preventDefault();let p=point(e.clientX,e.clientY);zoom(e.deltaY>0?1.12:.89,p.x,p.y)};
wall.ondragover=e=>e.preventDefault();wall.ondrop=e=>{e.preventDefault();let t=e.dataTransfer.getData('text/plain'),p=point(e.clientX,e.clientY);if(TYPES[t]&&$('view').value!=='Schematic')edit(()=>add(b,t,...position(p.x,p.y)))};

function tap(id,rid,p,core){let xy=position(p.x,p.y);
 if(['Route','Redraw'].includes(tool)){if(!start){if(id){start=id;startHole={id,k:holeNear(partOf(b,id),p.x,p.y)};msg('Tap bends or a destination component.')}return}
 if(!id){bends.push(position(p.x,p.y,10));msg(bends.length+' bend points. Tap destination to finish.');return}
 if(tool==='Redraw'){let r=b.routes.find(r=>r.id===start);if(id!==r?.z)return;edit(()=>{r.bends=bends;delete r.lock});setTool('Select');inspectRoute(r);return}
 if(id===start)return;let r;edit(()=>{r=cable(b,start,id,bends,CABLES[wireKind]?groundIn(b,start,id,wireKind):[wireKind]);if(startHole.id===start&&startHole.k)r.ka=startHole.k;const kz=holeNear(partOf(b,id),p.x,p.y);if(kz)r.kz=kz});setTool('Select');if(b.exercise||[r.a,r.z].some(id=>partOf(b,id).type==='jbox'))msg('Cable run from '+r.a+' to '+r.z+'. Tap either end to wire it.');else inspectRoute(r);return}
 if(TYPES[tool]){if($('view').value==='Schematic')return msg('Choose Physical wall to place parts.');let placed;edit(()=>placed=add(b,tool,...xy));if(tool==='jbox'){setTool('Select');msg(placed.id+' placed. Route cables to it, then tap its lid to open it.')}else if(b.routes.length&&!b.mode&&(isLoad(placed)||isSwitch(placed)))msg(placed.id+' placed. Cable it yourself, or open Menu, Circuit solver to see how it can join this wall.');return}
 if(tool==='Move'&&$('view').value!=='Schematic'){if(selected){let q=b.parts.find(x=>x.id===selected);edit(()=>{[q.x,q.y]=xy;selected=''})}else{selected=id;draw()}return}
 if(id){let q=b.parts.find(x=>x.id===id);if(b.power&&!b.tripped&&isOperated(q)){if(q.type==='dimmer')dimId=q.id;operate(()=>q.on=!q.on);if(isPhotocell(q)&&!tripText)msg(q.on?'Dark at '+q.id+'. It closes, and its lights come on.':'Daylight at '+q.id+'. It opens, and its lights go off.')}else if(q.type==='jbox')openBench(id);else inspect(id)}else if(rid){const r=b.routes.find(x=>x.id===rid),c=r.cores.find(c=>c.id===core);if(!xrayOn())inspectRoute(r);else if(c&&xrayLook(wall.getScreenCTM().a,fitScale()).stage===2)wireCard(r,c);else cableCard(r)}}

// --- Gestures
// Where the fingers are: their middle, and how far apart they are.
function grip(){const [a,z=a]=[...pointers.values()];return {x:(a.x+z.x)/2,y:(a.y+z.y)/2,d:Math.max(24,Math.hypot(a.x-z.x,a.y-z.y))}}
function regrip(){const r=wall.getBoundingClientRect(),v=viewNow(),g=grip(),left=r.left+r.width/2,top=r.top+r.height/2;gesture.base={s:v.s,d:g.d,left,top,x:v.x+(g.x-left)/v.s,y:v.y+(g.y-top)/v.s}}
const partNode=id=>[...wall.querySelectorAll('[data-part]')].find(n=>n.dataset.part===id);
function putBack(){fx.letGo();const p=gesture?.carry&&partOf(b,gesture.part);if(p)partNode(p.id)?.setAttribute('transform','translate('+p.x+','+p.y+')');if(gesture)gesture.carry=null}
function endMove(){fx.letGo();gesture=null;cancelAnimationFrame(moveFrame);moveFrame=0;wall.classList.remove('moving')}
// Forgets every finger. Used whenever the screen changes under a gesture, so none can be left behind.
function dropGesture(){putBack();pointers.clear();endMove()}
wall.onpointerdown=e=>{
 if(e.pointerType==='mouse'&&e.button)return;
 // The first finger of a new touch. Any finger still on the list never told us it lifted.
 if(e.isPrimary&&pointers.size)dropGesture();
 if(pointers.size>=2)return;
 flight++;try{wall.setPointerCapture(e.pointerId)}catch{}
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,target:e.target});const at=s=>e.target.closest(s)?.dataset;
 if(pointers.size===1)gesture={x:e.clientX,y:e.clientY,slop:e.pointerType==='mouse'?4:9,moved:false,part:at('[data-part]')?.part,route:at('[data-route]')?.route,core:at('[data-core]')?.core,
  // With the Cable tool, a finger that starts on a part and moves pulls a cable out of it.
  rope:tool==='Route'&&tool!=='Redraw'&&!!at('[data-part]')&&!xrayOn()&&$('view').value!=='Schematic'};
 else{putBack();gesture.moved=true;gesture.drags=false;if(gesture.roping){gesture.roping=false;fx.ropeCancel()}}
 regrip()
};
wall.onpointermove=e=>{
 const f=pointers.get(e.pointerId);if(!f||!gesture)return;
 // A mouse that comes back with no button held was let go somewhere else.
 if(e.pointerType==='mouse'&&!e.buttons)return dropGesture();
 f.x=e.clientX;f.y=e.clientY;
 if(!gesture.moved){if(Math.hypot(f.x-gesture.x,f.y-gesture.y)<gesture.slop)return;gesture.moved=true;gesture.drags=!!gesture.part&&tool==='Select'&&!xrayOn()&&$('view').value!=='Schematic';if(gesture.rope&&pointers.size===1){gesture.roping=true;const s=point(gesture.x,gesture.y);gesture.hole=holeNear(partOf(b,gesture.part),s.x,s.y);fx.ropeStart(gesture.part,gesture.hole)}}
 if(!moveFrame)moveFrame=requestAnimationFrame(applyMove)
};
// Runs once per screen refresh, however many touch events arrive.
function applyMove(){
 moveFrame=0;if(!gesture?.moved||!pointers.size)return;const g=grip(),o=gesture.base;wall.classList.add('moving');
 if(gesture.roping){const p=point(g.x,g.y);fx.ropeMove(p.x,p.y,partUnder(g.x,g.y));return}
 if(gesture.drags){const p=point(g.x,g.y);gesture.carry=position(p.x,p.y);partNode(gesture.part)?.setAttribute('transform','translate('+gesture.carry.join(',')+')'+fx.carry(gesture.part,...gesture.carry));return}
 const [least,most]=zoomLimits(),s=Math.max(least,Math.min(most,o.s*g.d/o.d));
 setView({s,x:o.x-(g.x-o.left)/s,y:o.y-(g.y-o.top)/s});moveView()
}
// The part under a finger, other than the one a cable is being pulled from.
// A finger just outside a box, on its knockouts, still counts.
function partUnder(x,y){let id=document.elementFromPoint(x,y)?.closest?.('[data-part]')?.dataset.part;if(!id||id===gesture?.part){const p=point(x,y);id=b.parts.find(q=>{const o=outline(q);return q.id!==gesture?.part&&Math.abs(q.x-p.x)<=o.w+18&&Math.abs(q.y-p.y)<=o.h+18})?.id}return id&&id!==gesture?.part&&partOf(b,id)?id:null}
function lift(e,canceled){
 const f=pointers.get(e.pointerId),g=gesture;if(!f)return;
 if(!canceled&&g?.moved){f.x=e.clientX;f.y=e.clientY}
 if(moveFrame){cancelAnimationFrame(moveFrame);applyMove()}
 pointers.delete(e.pointerId);if(!g)return;
 // One finger left after a pinch keeps panning from where it is.
 if(pointers.size)return regrip();
 if(g.roping){const to=canceled?null:partUnder(e.clientX,e.clientY);endMove();
  // Letting go on another part lays the cable exactly as tapping the two parts would.
  if(to){if(start!==g.part){start=g.part;bends=[]}startHole={id:g.part,k:g.hole};fx.ropeLand();tap(to,null,point(e.clientX,e.clientY))}
  else{fx.ropeCancel();if(!canceled){start=g.part;bends=[];startHole={id:g.part,k:g.hole};msg('Let go on another box to lay the cable. Or tap it.')}}
  return}
 if(canceled)putBack();const to=g.carry;endMove();
 if(canceled)return;
 if(!g.moved)tap(g.part,g.route,point(e.clientX,e.clientY),g.core);
 else if(to){const q=partOf(b,g.part);if(q){fx.land(q.id);edit(()=>{[q.x,q.y]=to})}}
}
wall.onpointerup=e=>lift(e,false);wall.onpointercancel=e=>lift(e,true);wall.addEventListener('lostpointercapture',e=>lift(e,true));
addEventListener('blur',dropGesture);document.addEventListener('visibilitychange',()=>{if(document.hidden)dropGesture()});
// Safari zooms the page itself on a pinch. The app does its own zooming.
for(const t of ['gesturestart','gesturechange'])document.addEventListener(t,e=>e.preventDefault(),{passive:false});
