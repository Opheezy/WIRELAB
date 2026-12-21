// Sounds, glows, sparks and the springy cable you drag from box to box.
// All of it is for show: nothing here changes the wall, and if any of it fails the game carries on.
const fx=(()=>{
 const safe=f=>(...a)=>{try{return f(...a)}catch(e){}};
 const calm=()=>matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const NS='http://www.w3.org/2000/svg';

 // --- Sound, made on the spot so there are no files to load.
 let ctx=null,muted=localStorage.getItem('wirelab.sound')==='off';const lastPlayed={};
 function audio(){if(muted)return null;if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ctx=new A()}if(ctx.state==='suspended')ctx.resume();return ctx}
 // Phones only allow sound after a touch, so the first touch wakes it up.
 addEventListener('pointerdown',safe(()=>{if(!muted)audio()}),{capture:true,passive:true});
 function tone(f1,f2,dur,type='sine',vol=.12,delay=0){const a=audio();if(!a)return;const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+dur);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(a.destination);o.start(t);o.stop(t+dur+.03)}
 function hiss(dur,vol=.12,freq=2000,delay=0){const a=audio();if(!a)return;const n=Math.max(1,Math.floor(a.sampleRate*dur)),buf=a.createBuffer(1,n,a.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**2;const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=buf;f.type='bandpass';f.frequency.value=freq;g.gain.value=vol;s.connect(f).connect(g).connect(a.destination);s.start(a.currentTime+delay)}
 const SOUND={
  click:()=>{hiss(.025,.3,3800);tone(2200,1100,.025,'square',.035)},
  clunk:()=>{hiss(.07,.35,500);tone(150,60,.13,'triangle',.22)},
  lightOn:()=>{tone(620,930,.14,'sine',.07);tone(1240,1240,.1,'sine',.025,.03)},
  lightOff:()=>tone(500,280,.12,'sine',.05),
  socketOn:()=>{tone(880,880,.06,'sine',.07);tone(1320,1320,.09,'sine',.07,.07)},
  socketOff:()=>{tone(660,660,.05,'sine',.05);tone(440,440,.08,'sine',.05,.06)},
  zap:()=>{hiss(.3,.45,1700);tone(130,35,.32,'sawtooth',.1)},
  snap:()=>{hiss(.02,.35,5200);tone(900,1800,.06,'triangle',.08)},
  grab:()=>tone(240,420,.07,'sine',.05),
  boing:()=>{tone(300,160,.18,'triangle',.07)},
  thud:()=>{hiss(.045,.2,380);tone(120,70,.08,'sine',.16)},
  twist:()=>{for(let i=0;i<4;i++)hiss(.014,.2,4200,i*.035)},
  alarm:()=>{for(let i=0;i<3;i++)tone(3100,3100,.09,'square',.035,i*.16)}
 };
 // The same sound twice in one moment plays once, so twenty lights coming on do not roar.
 const play=safe(k=>{if(muted||!SOUND[k])return;const now=performance.now();if(now-(lastPlayed[k]||0)<70)return;lastPlayed[k]=now;SOUND[k]()});
 const buzz=safe(ms=>navigator.vibrate?.(ms));

 // --- A drawing layer over the wall. A redraw of the wall takes it away, so it is put back on every frame.
 function layer(){let g=wall.querySelector(':scope>#fx');if(!g){g=document.createElementNS(NS,'g');g.id='fx';g.setAttribute('pointer-events','none')}if(g!==wall.lastChild)wall.appendChild(g);return g}
 const node=(tag,attrs,parent)=>{const n=document.createElementNS(NS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);parent?.appendChild(n);return n};
 const partAt=id=>[...wall.querySelectorAll('[data-part]')].find(n=>n.dataset.part===id);
 const center=id=>{const p=partOf(b,id);return p?[p.x,p.y]:null};
 // Where a cable meets a box: the chosen knockout, or the middle when none is chosen.
 const spotOf=(id,k)=>{const p=partOf(b,id),h=k&&p&&holesOf(p).find(h=>h.k===k);return h?[h.x,h.y]:center(id)};

 // One loop runs while anything moves, and stops when nothing does.
 const movers=new Set();let frame=0;
 function loop(){frame=0;for(const m of [...movers])if(safe(m)()===false)movers.delete(m);if(movers.size)frame=requestAnimationFrame(loop)}
 function move(m){movers.add(m);if(!frame)frame=requestAnimationFrame(loop)}

 // --- Sparks that fly out and fall.
 function sparks(x,y,n=14,colors=['#ffe27a','#ffb13b','#fff6c9']){if(calm())return;const g=node('g',{},layer()),bits=[];
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=2+Math.random()*5;bits.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2,life:1,dot:node('circle',{r:1.6+Math.random()*2,fill:colors[i%colors.length]},g)})}
  move(()=>{layer().appendChild(g);let alive=false;for(const p of bits){p.vy+=.35;p.vx*=.97;p.x+=p.vx;p.y+=p.vy;p.life-=.035;if(p.life>0)alive=true;p.dot.setAttribute('cx',p.x.toFixed(1));p.dot.setAttribute('cy',p.y.toFixed(1));p.dot.setAttribute('opacity',Math.max(0,p.life).toFixed(2))}if(!alive){g.remove();return false}})}
 // A ring that grows and fades, where something connects.
 function ring(x,y,color='#5ee08f'){if(calm())return;const c=node('circle',{cx:x,cy:y,r:8,fill:'none',stroke:color,'stroke-width':4},layer());let t=0;
  move(()=>{layer().appendChild(c);t+=.06;c.setAttribute('r',(8+t*46).toFixed(1));c.setAttribute('opacity',Math.max(0,1-t).toFixed(2));if(t>=1){c.remove();return false}})}
 // A spark that runs along a new cable from one end to the other.
 function runAlong(routeId){if(calm())return;const run=cableRuns(b).get(routeId);if(!run)return;const L=layer(),path=node('path',{d:runPath(run.points),fill:'none',stroke:'none'},L),glow=node('circle',{r:9,fill:'#fff3a0',opacity:.55},L),dot=node('circle',{r:4,fill:'#fff'},L),len=path.getTotalLength();let t=0;
  move(()=>{for(const n of [path,glow,dot])L.appendChild(n);t+=.045;const q=path.getPointAtLength(len*Math.min(1,t));for(const n of [glow,dot]){n.setAttribute('cx',q.x);n.setAttribute('cy',q.y)}if(t>=1){path.remove();glow.remove();dot.remove();const r=b.routes.find(r=>r.id===routeId);const e=r&&center(r.z);if(e)ring(...e);return false}})}

 // Squeezes a part for a moment, as if it were pressed. Added on top of where it sits, so its place never changes.
 function squeeze(id,values='1;.9;1.06;1',dur=.24,type='scale'){if(calm())return;const g=partAt(id);if(!g)return;const a=node('animateTransform',{attributeName:'transform',type,values,dur:dur+'s',additive:'sum',begin:'indefinite',fill:'remove'},g);a.beginElement?.();setTimeout(()=>a.remove(),dur*1000+60)}

 // --- What changed since the last drawing, to make it heard and seen.
 let last=null,landing=null;
 function after(r){
  const now={id:b.id,power:!!(b.power&&!b.breakerOpen),tripped:!!b.tripped,on:{},loads:{...r.loads},sounding:{...r.sounding},tight:0,parts:b.parts.length,routes:b.routes.map(r=>r.id)};
  for(const p of b.parts){now.on[p.id]=p.on;if(p.splices)now.tight+=p.splices.filter(s=>s.tight).length}
  const was=last;last=now;if(!was||was.id!==now.id)return;
  if(now.tripped&&!was.tripped){play('zap');buzz(120);const p=b.parts.find(p=>p.type==='panel');if(p)sparks(p.x,p.y,26,['#ff6a3d','#ffd25e','#fff']);for(const f of r.faults||[]){const q=partOf(b,f.id);if(q)sparks(q.x,q.y,12)}}
  else if(now.power!==was.power)play('clunk');
  let flipped=false;for(const id in now.on)if(id in was.on&&was.on[id]!==now.on[id]){const p=partOf(b,id);if(isSwitch(p)||p.type==='disconnect'||p.type==='gfci'){flipped=true;squeeze(id)}}
  if(flipped)play('click');
  const lit=[],dark=[];for(const id in now.loads)if(id in was.loads&&!!was.loads[id]!==!!now.loads[id])(now.loads[id]?lit:dark).push(partOf(b,id));
  const sockets=l=>l.filter(isOutlet),named=p=>p.type==='halfhot'?p.id+' top half':p.id;
  if(lit.some(p=>p?.type==='light'))play('lightOn');else if(dark.some(p=>p?.type==='light'))play('lightOff');
  if(sockets(lit).length)play('socketOn');else if(sockets(dark).length)play('socketOff');
  for(const p of lit){const h=partAt(p.id)?.querySelector('.halo');if(h&&!calm())h.classList.add(p.type==='light'?'flick':'pop')}
  // A receptacle has no light of its own, so say it out loud when one changes and the power did not just go on or off.
  if(now.power===was.power&&!now.tripped&&!tripText&&!sheet.open&&!(typeof bench!=='undefined'&&bench.open)){const on=sockets(lit).map(named),off=sockets(dark).map(named);
   if(on.length||off.length)msg([on.length?list(on)+(on.length>1?' are':' is')+' live':'',off.length?list(off)+(off.length>1?' are':' is')+' dead':''].filter(Boolean).join('. ')+'.')}
  if(Object.keys(now.sounding).some(id=>now.sounding[id]&&!was.sounding[id]))play('alarm');
  if(now.tight>was.tight)play('twist');
  if(now.parts>was.parts)play('thud');
  const added=now.routes.filter(id=>!was.routes.includes(id));if(added.length){play('snap');buzz(18);for(const id of added)runAlong(id)}
  if(landing){const id=landing;landing=null;squeeze(id,'1.08;.94;1.02;1',.32)}
 }
 const list=a=>a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a.at(-1);

 // --- A part being carried leans into the way it moves, then settles. Its place is only what the finger says.
 let carried=null;
 function carry(id,x,y){
  if(calm())return '';if(!carried||carried.id!==id)carried={id,x,y,tilt:0,vx:0};
  carried.vx=carried.vx*.6+(x-carried.x)*.4;carried.x=x;carried.y=y;
  if(!carried.running){carried.running=true;move(()=>{const c=carried;if(!c)return false;c.tilt+=(Math.max(-14,Math.min(14,c.vx*1.2))-c.tilt)*.3;c.vx*=.82;partAt(c.id)?.setAttribute('transform','translate('+c.x+','+c.y+') rotate('+c.tilt.toFixed(2)+')');if(Math.abs(c.tilt)<.05&&Math.abs(c.vx)<.05){c.running=false;return false}})}
  return ' rotate('+carried.tilt.toFixed(2)+')'}
 function letGo(){carried=null}
 // A part that was just put down bounces once on the next drawing.
 function land(id){landing=id}

 // --- The cable you drag. It hangs and swings like a real one, from the box it started at to your finger.
 let rope=null;
 const SEG=18;
 function ropeStart(from,hole){
  const s=spotOf(from,hole);if(!s)return;ropeCancel(true);
  const pts=[...Array(SEG)].map((_,i)=>({x:s[0],y:s[1],px:s[0],py:s[1]}));
  rope={from,hole,toHole:'',pts,end:[...s],aim:[...s],target:null,mode:'pull',g:null};play('grab');buzz(8);
  move(()=>stepRope())}
 function ropeMove(x,y,target){if(!rope)return;rope.aim=[x,y];const k=target?holeNear(partOf(b,target),x,y):'';if(target!==rope.target||k!==rope.toHole){if(target){play('grab');buzz(6)}}rope.target=target;rope.toHole=k}
 function stepRope(){
  const r=rope;if(!r)return false;const s=spotOf(r.from,r.hole);if(!s){rope=null;return false}
  const goal=r.mode==='back'?s:r.target?spotOf(r.target,r.toHole)||r.aim:r.aim;
  // The end follows the finger, and a box under it pulls the end in a little.
  const k=r.mode==='back'?.28:r.target?.45:1;r.end[0]+=(goal[0]-r.end[0])*k;r.end[1]+=(goal[1]-r.end[1])*k;
  const dist=Math.hypot(r.end[0]-s[0],r.end[1]-s[1]),rest=Math.max(4,dist*1.1/(SEG-1));
  for(const p of r.pts){const vx=(p.x-p.px)*.94,vy=(p.y-p.py)*.94;p.px=p.x;p.py=p.y;p.x+=vx;p.y+=vy+(calm()?0:1.1)}
  for(let n=0;n<10;n++){r.pts[0].x=s[0];r.pts[0].y=s[1];const e=r.pts[SEG-1];e.x=r.end[0];e.y=r.end[1];
   for(let i=1;i<SEG;i++){const a=r.pts[i-1],z=r.pts[i],dx=z.x-a.x,dy=z.y-a.y,d=Math.hypot(dx,dy)||1,f=(d-rest)/d/2;if(i>1){a.x+=dx*f;a.y+=dy*f}if(i<SEG-1){z.x-=dx*f;z.y-=dy*f}}}
  drawRope(s);
  if(r.mode==='back'&&dist<6){r.g?.remove();rope=null;return false}
 }
 function drawRope(s){
  const r=rope,L=layer();if(!r.g)r.g=node('g',{class:'rope'},L);L.appendChild(r.g);
  let d='M'+r.pts[0].x.toFixed(1)+' '+r.pts[0].y.toFixed(1);for(let i=1;i<SEG-1;i++){const a=r.pts[i],z=r.pts[i+1];d+='Q'+a.x.toFixed(1)+' '+a.y.toFixed(1)+' '+((a.x+z.x)/2).toFixed(1)+' '+((a.y+z.y)/2).toFixed(1)}d+='L'+r.end[0].toFixed(1)+' '+r.end[1].toFixed(1);
  const kind=CABLES[wireKind]?wireKind:'',single=!kind,line=(c,w,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${x}/>`;
  const t=r.target&&center(r.target),o=partOf(b,r.target),box=o&&outline(o);
  // The box under the finger shows all its knockouts, and the one the cable will use is ringed.
  const holes=o?holesOf(o).map(h=>h.k===r.toHole?`<circle cx="${h.x}" cy="${h.y}" r="11" fill="#5ee08f" stroke="#fff" stroke-width="3"/>`:`<circle cx="${h.x}" cy="${h.y}" r="6" fill="#fff8" stroke="#1f9a55" stroke-width="2"/>`).join(''):'';
  r.g.innerHTML=(box?`<rect x="${t[0]-box.w-9}" y="${t[1]-box.h-9}" width="${2*box.w+18}" height="${2*box.h+18}" rx="10" fill="#5ee08f22" stroke="#5ee08f" stroke-width="3" stroke-dasharray="7 5" class="aimed"/>`+holes:'')
   +`<circle cx="${s[0]}" cy="${s[1]}" r="13" fill="none" stroke="#f0bb62" stroke-width="3" opacity=".8"/>`
   +line('#0004',15,' transform="translate(2,5)"')+(single?line('#2c3233',6)+line(WIRE[wireKind]||'#303637',4):isBX(kind)?armorArt(d):line('#3d4243',10)+line('#f3efe0',7)+(kind==='14/3'?line('#c8402f',2):''))
   +`<circle cx="${r.end[0]}" cy="${r.end[1]}" r="6" fill="#d98a3d" stroke="#7a4a1c" stroke-width="1.5"/>`}
 // Let go on another box: the cable is laid for real by the same code as tapping, and the drawn one goes away.
 function ropeLand(){if(!rope)return;rope.g?.remove();const s=rope.target&&spotOf(rope.target,rope.toHole);rope=null;if(s){sparks(s[0],s[1],10,['#a8ffcb','#5ee08f','#fff'])}}
 // Let go on nothing: it springs back into its box.
 function ropeCancel(quiet){if(!rope)return;if(quiet||calm()){rope.g?.remove();rope=null;return}rope.mode='back';rope.target=null;play('boing')}

 function setMuted(m){muted=m;localStorage.setItem('wirelab.sound',m?'off':'on');if(!m){audio();play('click')}}
 return {after:safe(after),play,sparks:safe(sparks),carry:(...a)=>{try{return carry(...a)}catch{return ''}},letGo:safe(letGo),land:safe(land),ropeStart:safe(ropeStart),ropeMove:safe(ropeMove),ropeLand:safe(ropeLand),ropeCancel:safe(ropeCancel),get roping(){return !!rope&&rope.mode==='pull'},get muted(){return muted},setMuted}
})();
