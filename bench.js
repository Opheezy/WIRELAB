// The close-up bench: grab conductor ends, land them on terminals, gather splices and twist caps.
// Gestures only move pictures. The board changes once, through edit(), when a gesture completes.
const bench=$('bench'),stage=$('stage'),tray=$('traybody');
const INK={Black:'#171c1e',White:'#f4f1e6',Green:'#2f9b5f',Red:'#d1452f',Blue:'#3b7fd4'};
const TURN=Math.PI*1.5,REACH=42,LIFT=48,MIN_STAGE=400;
let benchId='',pick=null,drag=null,twist=null,view=null,noteText='',noteTimer=0,seated='';
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz=n=>{try{navigator.vibrate?.(n)}catch{}};
const isBox=()=>partOf(b,benchId)?.type==='jbox';
const canSplice=()=>partOf(b,benchId)?.type!=='splice';

function openBench(id){
 const p=partOf(b,id);benchId=id;pick=drag=twist=null;noteText='';
 if(p.type==='jbox'&&!p.open){p.open=true;save();swingLid('off')}
 if(!bench.open)bench.showModal();draw()
}
function closeBench(){if(bench.open)bench.close();if(selected===benchId)selected='';benchId='';drag=twist=pick=null}
function closeLid(id){operate(()=>partOf(b,id).open=false);if(bench.open&&benchId===id){swingLid('on');setTimeout(()=>{if(benchId===id&&!partOf(b,id)?.open)closeBench()},calm()?0:280)}msg(id+' is closed. Your splices are kept inside.')}
function swingLid(way){const lid=$('lidart');lid.className='';void lid.offsetWidth;lid.className=way}
bench.addEventListener('close',()=>{if(bench.open)return;benchId='';drag=twist=pick=null;draw()});
bench.addEventListener('cancel',e=>{if(drag||twist){e.preventDefault();cancelGesture()}else if(pick){e.preventDefault();pick=null;renderBench()}});
$('benchback').onclick=()=>{if(isBox())msg('The lid on '+benchId+' is still off.');closeBench()};$('benchundo').onclick=()=>$('undo').onclick();$('benchredo').onclick=()=>$('redo').onclick();
$('benchlid').onclick=()=>isBox()?closeLid(benchId):closeBench();

function say(text){noteText=text;clearTimeout(noteTimer);noteTimer=setTimeout(()=>{noteText='';if(bench.open&&!drag&&!twist)renderNote()},5000);renderNote()}
function renderNote(){const s=coachStep();$('note').textContent=noteText||(s?s.text:isBox()?'Drag one bare end onto another to start a splice.'+(partOf(b,benchId).screw&&partEnds(b,benchId).some(e=>e.c.color==='Green'&&!e.c[e.k])?' A green ground goes on Box ground.':''):canSplice()?'Drag a bare end onto a terminal, or onto another bare end to cap them together.':'Drag a bare end onto a terminal.')}
function attempt(fn,done){try{edit(fn);if(done)say(tripText||done);return true}catch(e){draw();say(e.message);return false}}

// --- Layout. One stage unit is one CSS pixel unless the stage is very short.
function layout(){
 const p=partOf(b,benchId),cw=stage.clientWidth||360,ch=stage.clientHeight||MIN_STAGE,T=26;
 const ends=partEnds(b,benchId),homes={},cables=[];
 const sides={left:[],right:[],top:[],bottom:[]};
 for(const c of partEntries(b,p))sides[c.entry.side].push(c);
 const tall=p.type!=='jbox'&&sides.top.length&&sides.bottom.length?540:MIN_STAGE,k=Math.max(1,tall/ch),W=cw*k,H=ch*k;
 for(const [side,list] of Object.entries(sides)){
  const flat=side==='left'||side==='right',span=(flat?H:W)-2*T-50;
  const along=c=>c.entry[flat?'y':'x'];
  list.sort((m,n)=>along(m)-along(n)||(m.r.id<n.r.id?-1:1));
  const count=list.reduce((n,c)=>n+Math.max(1,c.r.cores.length),0)+(list.length-1)*.35,gap=Math.min(52,span/Math.max(1,count));
  let at=(flat?H:W)/2-gap*(count-1)/2;
  for(const c of list){
   const first=at,own=ends.filter(e=>e.r===c.r&&e.k===c.k);
   for(const e of own){homes[e.ref]=side==='left'?{x:T+48,y:at}:side==='right'?{x:W-T-48,y:at}:side==='top'?{x:at,y:T+60}:{x:at,y:H-T-64};at+=gap}
   if(!own.length)at+=gap;
   const mid=(first+at-gap)/2;at+=gap*.35;
   const other=c.k==='a'?c.r.z:c.r.a,twins=b.routes.filter(r=>(r.a===benchId&&r.z===other)||(r.z===benchId&&r.a===other));
   cables.push({side,r:c.r,k:c.k,label:other+(twins.length>1?' #'+(twins.indexOf(c.r)+1):''),x:side==='left'?T:side==='right'?W-T:mid,y:side==='top'?T:side==='bottom'?H-T:mid})
  }
 }
 // Keep neighbouring bare ends far enough apart for a fingertip.
 const list=Object.values(homes);
 for(let i=0;i<8;i++)for(const a of list)for(const z of list){if(a===z)continue;let dx=z.x-a.x,dy=z.y-a.y,d=Math.hypot(dx,dy)||1;if(d>=44)continue;const s=(44-d)/2/d;a.x-=dx*s;a.y-=dy*s;z.x+=dx*s;z.y+=dy*s}
 for(const h of list){h.x=Math.max(T+34,Math.min(W-T-34,h.x));h.y=Math.max(T+34,Math.min(H-T-40,h.y))}
 // Device terminals sit in a row clear of the cables, which leaves the middle open for splices.
 const spots={},all=postsOf(p),low=sides.top.length&&!sides.bottom.length,gap=Math.min(124,(W-2*T-20)/Math.max(1,all.length));
 const rowY=low?H-T-44:T+(sides.top.length?150:62);
 all.forEach((t,i)=>spots[t]={x:W/2+(i-(all.length-1)/2)*gap,y:rowY,w:Math.min(92,gap-8)});
 {
  const device=all.length>0,rows=Math.max(device?1:2,Math.ceil((1+Math.max(-1,...splicesOf(p).map(s=>s.slot)))/2)),top=device&&!low?rowY+34:T+(sides.top.length?112:24),bottom=device&&low?rowY-60:H-T-(sides.bottom.length?108:30);
  for(const s of splicesOf(p))spots[s.id]={x:W/2+(s.slot%2?1:-1)*Math.max(50,W*.13),y:top+(bottom-top)*(Math.floor(s.slot/2)+.5)/rows}
 }
 return {p,W,H,T,ends,homes,cables,spots,low,taped:tapedWhites(b)}
}
function restingPoint(e){
 const at=e.c[e.k],spot=view.spots[at];if(!at||!spot)return {...view.homes[e.ref],kind:'loose'};
 const mates=view.ends.filter(o=>o.c[o.k]===at),i=mates.findIndex(o=>o.ref===e.ref)-(mates.length-1)/2;
 return getSplice(b,benchId,at)?{x:spot.x+i*7,y:spot.y+10,kind:'gathered'}:{x:spot.x+i*20,y:spot.y,kind:'landed'}
}
function wirePath(e,to){
 const c=view.cables.find(c=>c.r===e.r&&c.k===e.k),order=c.r.cores.indexOf(e.c)-(c.r.cores.length-1)/2,flat=c.side==='left'||c.side==='right';
 const dx={left:1,right:-1}[c.side]||0,dy={top:1,bottom:-1}[c.side]||0,x=c.x+dx*12+(flat?0:order*8),y=c.y+dy*12+(flat?order*8:0);
 const far=Math.hypot(to.x-x,to.y-y),pull=Math.min(90,Math.max(16,far*.45));
 const end=to.kind==='gathered'?[to.x,to.y+58]:to.kind==='landed'?[to.x,to.y+(view.low?-62:62)]:[to.x-dx*Math.min(28,far*.4),to.y-dy*Math.min(28,far*.4)+(to.kind==='held'?26:0)];
 return 'M'+x+' '+y+' C'+(x+dx*pull)+' '+(y+dy*pull)+' '+end.join(' ')+' '+to.x+' '+to.y
}

// --- Drawing
const tagText=(x,y,text,cls='')=>`<g class="tag ${cls}" transform="translate(${x},${y})"><rect x="${-text.length*3.4-5}" y="-9" width="${text.length*6.8+10}" height="17" rx="4"/><text text-anchor="middle" y="4">${esc(text)}</text></g>`;
const cableName=e=>view.cables.find(c=>c.r===e.r&&c.k===e.k).label;
function capArt(cap,progress,id){
 const w=({orange:13,yellow:16,red:19})[cap],h=({orange:34,yellow:40,red:46})[cap];
 return `<g class="cap" data-cap="${id}" transform="translate(0,${-20*(1-progress)}) rotate(${9*(1-progress)})" opacity="${progress===1?1:.82}"><path d="M${-w} 18 L${-w*.62} ${18-h} Q0 ${10-h} ${w*.62} ${18-h} L${w} 18 Q0 25 ${-w} 18Z" fill="${capInk[cap]}" stroke="#1a1f20" stroke-width="1.5"/><path class="ribs" d="M${-w*.5} 15L${-w*.32} ${21-h}M0 17V${18-h}M${w*.5} 15L${w*.32} ${21-h}" stroke="#0004" stroke-width="3" fill="none"/><path d="M${-w*.72} 8L${-w*.5} ${23-h}" stroke="#fff7" stroke-width="2.5"/></g>`
}
function wireArt(e){
 const to=restingPoint(e),d=wirePath(e,to),loose=to.kind==='loose',on=pick==='e:'+e.ref,inCap=getSplice(b,benchId,e.c[e.k]);
 const name=e.c.color+(view.taped.has(e.r.id+':'+e.c.id)?' taped traveler':'')+' conductor from '+cableName(e)+', '+(loose?'loose':e.c[e.k]+(inCap?inCap.tight?' capped':' not capped':''));
 return `<g class="wire ${to.kind} ${on?'picked':''}" data-end="${esc(e.ref)}" ${!inCap?`role="button" tabindex="0" aria-label="${esc(name)}"`:''}><path class="hit" d="${d}"/><path class="edge" d="${d}"/><path class="ink" d="${d}" stroke="${INK[e.c.color]}"/>${view.taped.has(e.r.id+':'+e.c.id)?`<path class="tape" pathLength="100" d="${d}" stroke="#15191a" stroke-width="9" fill="none" stroke-linecap="butt" stroke-dasharray="0 70 7 3 7 100" pointer-events="none"/>`:''}<g class="tip" transform="translate(${to.x},${to.y})">${loose?'<circle class="ring" r="15"/>':''}<circle class="hit" r="${loose?25:inCap?1:17}"/><rect class="copper" x="-3" y="-11" width="6" height="15" rx="2.5"/></g></g>`
}
function spliceArt(s){
 const {x,y}=view.spots[s.id],n=spliceEnds(b,benchId,s.id).length,on=pick==='s:'+s.id,state=s.tight?(n>1||s.spare?'done':'ready single'):s.cap?'ready':'open';
 return `<g class="splice ${state} ${on?'picked':''} ${seated===s.id?'justseated':''}" data-splice="${s.id}" transform="translate(${x},${y})" role="button" tabindex="0" aria-label="${s.id}, ${n} conductors, ${s.tight?s.cap+' cap seated':s.cap?s.cap+' cap not tightened':'no cap'}"><rect class="hit" x="-38" y="-46" width="76" height="92"/><ellipse class="halo" rx="33" ry="36"/>${s.cap?capArt(s.cap,s.tight?1:0,s.id):''}${s.tight&&(n>1||s.spare)?'<g transform="translate(17,-19)"><circle r="9" fill="#2f9b5f" stroke="#fff" stroke-width="1.5"/><path d="M-4 0l3 3 5-6" fill="none" stroke="#fff" stroke-width="2.2"/></g>':''}${tagText(0,46,s.id+(s.spare?' · spare':s.tight?' · '+n+(n===1?' wire':' wires'):s.cap?' · twist':' · open'),state)}</g>`
}
function terminalArt(t){
 const {x,y,w}=view.spots[t];
 return `<g class="terminal" data-terminal="${t}" transform="translate(${x},${y})" role="button" tabindex="0" aria-label="Terminal ${terminalLabel(view.p,t)}"><rect class="hit" x="${-w/2-3}" y="-42" width="${w+6}" height="80"/><rect x="${-w/2}" y="-21" width="${w}" height="42" rx="8" class="plate"/><circle r="14" fill="${t==='G'?'#3f8f61':t==='N'||t==='LN'?'#c3c8c6':t==='I'?'#b8452f':['C','A1','A2'].includes(t)&&view.p.type!=='switch'?'#4a5052':'#c99a4b'}" stroke="#262d2e" stroke-width="2"/><path d="M-8 4L8 -4" stroke="#262d2e" stroke-width="3"/>${tagText(0,view.low?33:-32,terminalLabel(view.p,t))}</g>`
}
function renderBench(){
 if(!bench.open)return;
 if(!partOf(b,benchId)){closeBench();return}
 drag=twist=null;renderStrip();view=layout(); // the strip sets how much room the stage has
 const {p,W,H,T}=view,focus=document.activeElement?.closest?.('#stage [tabindex]'),at=focus&&{...focus.dataset};
 if(pick?.startsWith('e:')&&!view.ends.some(e=>'e:'+e.ref===pick))pick=null;
 if(pick?.startsWith('s:')&&!p.splices?.some(s=>'s:'+s.id===pick))pick=null;
 $('benchtitle').textContent=p.id+' · '+({jbox:'Box',switch:'Switch',dimmer:'Dimmer',photocell:'Photocell',switch3:'3-way',switch4:'4-way',light:'Light',socket:'Full hot',fullsw:'Full switch',halfhot:'Half-hot',panel:'Panel',splice:'Connector',gfci:'GFCI',disconnect:'Disconnect',smoke:'Smoke'})[p.type];$('benchlid').textContent=p.type==='jbox'?'Close lid':'Done';
 $('benchundo').disabled=!past.length;$('benchredo').disabled=!future.length;
 stage.setAttribute('viewBox','0 0 '+W+' '+H);
 const cables=view.cables.map(c=>{const flat=c.side==='left'||c.side==='right',s=c.side==='left'||c.side==='top'?-1:1;
  const jacket=flat?`<rect x="${s<0?-4:W-T-12}" y="${c.y-12}" width="${T+16}" height="24" rx="4"/>`:`<rect x="${c.x-14}" y="${s<0?-4:H-T-12}" width="28" height="${T+16}" rx="4"/>`;
  const label=c.label+' · '+cableKind(c.r),half=label.length*3.4+7;
  const tag=flat?tagText(s<0?half+2:W-half-2,c.y+(p.type==='jbox'||view.low?-1:1)*(Math.max(1,c.r.cores.length)*26+18),label,'cable'):tagText(Math.max(half,Math.min(W-half,c.x+half+20)),s<0?11:H-11,label,'cable');
  // BX comes in through a connector, with a red bushing where the wires leave the armor.
  const bush=!c.r.bx?'':flat?`<rect class="bush" x="${s<0?T+6:W-T-13}" y="${c.y-9}" width="7" height="18" rx="3"/>`:`<rect class="bush" x="${c.x-9}" y="${s<0?T+6:H-T-13}" width="18" height="7" rx="3"/>`;
  return `<g class="jacket${c.r.bx?' armor':''}">${jacket}${bush}</g>${tag}`}).join('');
 // Bare ends are drawn last so finished wiring never hides them or takes their taps.
 const wires=[...view.ends].sort((m,n)=>!m.c[m.k]-!n.c[n.k]).map(wireArt).join('');
 const tags=view.ends.filter(e=>!e.c[e.k]).map(e=>'<g data-tag="'+esc(e.ref)+'">'+tagText(view.homes[e.ref].x,view.homes[e.ref].y+25,cableName(e)+' '+({Black:'Blk',White:'Wht',Green:'Grn',Red:'Red',Blue:'Blu'})[e.c.color])+'</g>').join('');
 const face=splicesOf(p).map(spliceArt).join('');
 // With BX, a copper wire already runs from the device's ground to the box.
 const g=view.spots.G,tail=g&&p.type!=='panel'&&view.cables.some(c=>c.r.bx)?`<g class="tail"><path d="M${g.x} ${g.y} C${g.x+g.w/2} ${g.y} ${g.x+g.w/2-2} ${view.low?H-T-24:T+24} ${g.x+g.w/2-4} ${view.low?H-T-9:T+9}"/><circle cx="${g.x+g.w/2-4}" cy="${view.low?H-T-9:T+9}" r="6"/></g>`:'';
 const back=tail+postsOf(p).map(terminalArt).join('');
 // The same box as on the wall: clipped corners for an octagon, and a ring for each unused knockout.
 const cut=enclosureOf(p.type)==='octagon'?38:6,shell='M'+(T+cut)+' '+T+'H'+(W-T-cut)+'L'+(W-T)+' '+(T+cut)+'V'+(H-T-cut)+'L'+(W-T-cut)+' '+(H-T)+'H'+(T+cut)+'L'+T+' '+(H-T-cut)+'V'+(T+cut)+'Z';
 const spare=p.type==='splice'?[]:[-30,30].flatMap(n=>[['top',W/2+n,T+13],['bottom',W/2+n,H-T-13],['left',T+13,H/2+n],['right',W-T-13,H/2+n]]).filter(([s])=>!view.cables.some(c=>c.side===s)&&!(s==='bottom'&&view.low));
 const holes=spare.map(([,x,y])=>'<circle class="knockout" cx="'+x+'" cy="'+y+'" r="9"/>').join('');
 const empty=view.cables.length?'':`<text class="empty" x="${W/2}" y="${H/2}" text-anchor="middle">No cables yet. Route one to ${p.id} on the wall.</text>`;
 stage.innerHTML=`<rect width="${W}" height="${H}" class="stud"/><path d="${shell}" stroke-linejoin="round" class="shell ${p.type==='jbox'?'box':'device'}"/>${holes}${cables}${back}${wires}${tags}${face}<g id="aim"></g>${empty}`;
 stage.classList.toggle('choosing',!!pick?.startsWith('e:'));
 if(at){const same=[...stage.querySelectorAll('[tabindex]')].find(n=>Object.entries(at).every(([k,v])=>n.dataset[k]===v));same?.focus({preventScroll:true})}
 renderTray();renderNote()
}
function renderStrip(){
 const strip=$('strip'),state=evaluate(b);strip.replaceChildren();
 btn(powerLabel(),()=>$('power').onclick(),strip,b.power&&!b.tripped?'live':'').id='benchpower';
 for(const s of b.parts.filter(isOperated).sort((m,n)=>(n.id===benchId)-(m.id===benchId)).slice(0,3))btn(s.id+(isPhotocell(s)?s.on?' dark':' daylight':isSingle(s)||s.type==='disconnect'?s.on?' on':' off':s.on?' ↓':' ↑'),()=>operate(()=>{const q=partOf(b,s.id);q.on=!q.on}),strip,s.on&&(isSingle(s)||s.type==='disconnect')?'on':'').dataset.switch=s.id;
 for(const l of b.parts.filter(isLoad).sort((m,n)=>(n.id===benchId)-(m.id===benchId)).slice(0,4))el('span',(state.loads[l.id]?'☀ ':'○ ')+l.id+(state.sounding[l.id]?' sounding':isAlarm(l)?state.loads[l.id]?' on':' off':state.loads[l.id]?' lit':' dark'),strip,'lamp'+(state.loads[l.id]?' lit':''))
}
function dialArt(s){return `<svg id="dial" viewBox="-60 -60 120 120" role="img" aria-label="Twist ${s.tight?'counter-clockwise to remove':'clockwise to tighten'}"><circle r="52" class="track"/><circle id="dialring" r="52" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90)${s.tight?' scale(1,-1)':''}"/><g id="dialcap"><path d="M-40 -8Q-30 -14 -24 -24A34 34 0 0 1 24 -24Q30 -14 40 -8V8Q30 14 24 24A34 34 0 0 1 -24 24Q-30 14 -40 8Z" fill="${capInk[s.cap]}" stroke="#1a1f20" stroke-width="2"/><circle r="19" fill="#0002"/>${[0,45,90,135,180,225,270,315].map(a=>`<path d="M0 -27V-21" transform="rotate(${a})" stroke="#0005" stroke-width="4"/>`).join('')}</g><g ${s.tight?'transform="scale(-1,1)"':''} fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M-9 -9A13 13 0 1 1 0 13"/><path d="M6 7L-1 13L6 19"/></g></svg>`}
function renderTray(){
 tray.replaceChildren();const p=view.p,s=pick?.startsWith('s:')&&getSplice(b,benchId,pick.slice(2)),e=pick?.startsWith('e:')&&view.ends.find(e=>'e:'+e.ref===pick);
 if(s&&s.cap){
  const row=el('div','',tray,'twistrow');row.innerHTML=dialArt(s);const side=el('div','',row,'twistside'),n=spliceEnds(b,benchId,s.id).length;
  el('b',s.id+' · '+n+(n===1?' wire':' wires')+' · '+(s.tight?'capped':s.cap+' cap'),side);
  el('span',s.tight?'Circle counter-clockwise to take it off.':'Circle clockwise on the cap.',side);
  const acts=el('div','',side,'row');btn(s.tight?'Remove cap':'Tighten cap',()=>turnCap(s.id),acts,s.tight?'':'gold');if(!s.tight)btn('Other cap',()=>attempt(()=>getSplice(b,benchId,s.id).cap=null),acts);
  $('dial').onpointerdown=ev=>{const r=$('dial').getBoundingClientRect();startTwist(ev,$('dial'),s.id,r.x+r.width/2,r.y+r.height/2)};bindGesture($('dial'))
 }else if(s){
  const mates=spliceEnds(b,benchId,s.id),chips=el('div','',tray,'chips');el('b',s.id,chips);
  for(const m of mates){const c=btn(m.c.color+' '+cableName(m)+' ×',()=>attempt(()=>releaseEnd(b,benchId,m.ref),m.c.color+' from '+cableName(m)+' is loose.'),chips,'chip');c.setAttribute('aria-label','Release '+m.c.color+' from '+cableName(m));c.style.setProperty('--ink',INK[m.c.color])}
  const caps=el('div','',tray,'caps');
  for(const [cap,{max}] of Object.entries(CAPS)){const c=btn('',()=>{if(attempt(()=>chooseCap(b,benchId,s.id,cap)))say('Twist the cap clockwise until it seats.')},caps,'capbtn');c.dataset.capchoice=cap;c.disabled=mates.length>max;c.innerHTML='<svg viewBox="-22 -32 44 60" aria-hidden="true">'+capArt(cap,1,'')+'</svg><span>'+cap+'<small>'+(max===2?'2 wires':'2–'+max+' wires')+'</small></span>'}
 }else if(e){
  el('p',isBox()?'Now tap another bare end or an open group.':!canSplice()?'Now tap the terminal.':'Now tap a terminal, or another bare end to splice them.',tray);
  const row=el('div','',tray,'row');btn('Cancel',()=>{pick=null;renderBench()},row);if(canSplice())btn('Cap as spare',()=>{if(attempt(()=>capSpare(b,benchId,e.ref))){pick=null;buzz(15);renderBench();say(e.c.color+' from '+cableName(e)+' is capped off.')}},row);if((!isBox()||postsOf(partOf(b,benchId)).includes(e.c[e.k]))&&e.c[e.k])btn('Disconnect',()=>attempt(()=>releaseEnd(b,benchId,e.ref),'Disconnected. The end is loose.'),row)
 }else{
  const row=el('div','',tray,'row'),c=coachStep();
  if(c&&c.go&&!(c.go==='open'&&c.part===benchId)&&!['place','route'].includes(c.go))btn(c.label,()=>coachGo(c),row,'gold');
  btn((p.type==='jbox'?'Box':'Part')+' options',()=>inspect(benchId),row);if(p.type==='gfci')btn(p.on?'Press TEST':'Press RESET',()=>{const done=pressGfci(p);say(done)},row);if(isAlarm(p)&&b.power)btn(p.on?'Clear the smoke':'Press TEST',()=>{const done=pressAlarm(p);say(done)},row);if(b.power)el('span','Simulated power is on. On a real job, de-energize and verify first.',tray,'caution')
 }
}

// --- Choosing by tap or keyboard
function connect(ref,target){
 const e=getEnd(b,benchId,ref),what=e.c.color+' from '+cableName(e);
 let group;const ok=attempt(()=>{if(target.end)group=gatherEnds(b,benchId,ref,target.end).id;else if(target.splice)group=joinGroup(b,benchId,ref,target.splice).id;else attachEnd(b,benchId,ref,target.terminal)});
 if(!ok)return;
 buzz(12);pick=group?'s:'+group:null;renderBench();say(tripText?tripText:group?what+' is in '+group+'. '+(getSplice(b,benchId,group).cap?'Twist its cap to finish.':'Add more, or choose a cap.'):what+' is on '+terminalLabel(view.p,target.terminal)+'.')
}
function tapEnd(ref){
 const e=view.ends.find(e=>e.ref===ref),at=e.c[e.k],held=pick?.startsWith('e:')?pick.slice(2):'';
 if(getSplice(b,benchId,at))return tapSplice(at);
 if(held&&held!==ref&&at)return connect(held,{terminal:at});
 if(held&&held!==ref&&canSplice())return connect(held,{end:ref});
 if(!at&&pick?.startsWith('s:')&&!getSplice(b,benchId,pick.slice(2)).tight)return connect(ref,{splice:pick.slice(2)});
 pick=held===ref?null:'e:'+ref;noteText='';renderBench();if(pick)say(e.c.color+(view.taped.has(e.r.id+':'+e.c.id)?' traveler, marked with black tape,':' conductor')+' from '+cableName(e)+'.')
}
function tapSplice(id){if(pick?.startsWith('e:')&&!getSplice(b,benchId,id).tight)return connect(pick.slice(2),{splice:id});pick=pick==='s:'+id?null:'s:'+id;noteText='';renderBench()}
function tapTerminal(t){if(pick?.startsWith('e:'))return connect(pick.slice(2),{terminal:t});say('Choose a bare end first, then this terminal.')}
function tapNode(n){if(n?.dataset.splice)tapSplice(n.dataset.splice);else if(n?.dataset.end)tapEnd(n.dataset.end);else if(n?.dataset.terminal)tapTerminal(n.dataset.terminal);else if(pick){pick=null;renderBench()}}
stage.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const n=e.target.closest('[tabindex]');if(n){e.preventDefault();tapNode(n)}});
function turnCap(id){
 const tight=getSplice(b,benchId,id).tight;
 if(!attempt(()=>tight?loosenCap(b,benchId,id):tightenCap(b,benchId,id)))return;
 buzz(tight?15:[12,40,25]);if(!tight){pick=null;seated=id}renderBench();seated='';
 say(tight?'Cap off. '+(getSplice(b,benchId,id)?id+' is open.':'The wire is loose.'):id+' is capped and connected.')
}

// --- Dragging
const local=e=>{const p=stage.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(stage.getScreenCTM().inverse())};
function targets(ref){
 const posts=postsOf(view.p).map(terminal=>({...view.spots[terminal],terminal,label:terminalLabel(view.p,terminal)}));
 if(!canSplice())return posts;
 return [...posts,...splicesOf(view.p).map(s=>({...view.spots[s.id],splice:s.id,blocked:s.tight,label:s.tight?s.id+' is capped':s.id})),
  ...view.ends.filter(e=>!e.c[e.k]&&e.ref!==ref).map(e=>({...view.homes[e.ref],end:e.ref,label:e.c.color+' '+cableName(e)}))]
}
function aimAt(ref,tip,finger){
 const all=targets(ref),near=(p,reach)=>all.map(t=>({t,d:Math.hypot(t.x-p.x,t.y-p.y)})).filter(o=>o.d<=reach).sort((m,n)=>m.d-n.d)[0]?.t;
 return near(tip,REACH)||near(finger,26)||null
}
function moveWire(ref,to){
 const n=[...stage.querySelectorAll('[data-end]')].find(n=>n.dataset.end===ref);if(!n)return;
 const d=wirePath(view.ends.find(e=>e.ref===ref),to);n.querySelectorAll('path').forEach(p=>p.setAttribute('d',d));n.querySelector('.tip').setAttribute('transform','translate('+to.x+','+to.y+')')
}
// Slide the redrawn wire from where it was let go to where it now rests.
function settle(ref,from){
 if(calm())return;const e=view.ends.find(e=>e.ref===ref);if(!e)return;const to=restingPoint(e),t0=performance.now(),mine=view;
 const tick=now=>{if(view!==mine||drag)return;const k=Math.min(1,(now-t0)/170),f=1-(1-k)**3;moveWire(ref,{x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f,kind:to.kind});if(k<1)requestAnimationFrame(tick)};tick(t0)
}
function bindGesture(node){node.onpointermove=moveGesture;node.onpointerup=endGesture;node.onpointercancel=e=>{if((drag||twist)?.id===e.pointerId)cancelGesture()}}
function cancelGesture(){drag=twist=null;renderBench()}
stage.onpointerdown=e=>{
 if(e.isPrimary&&(drag||twist))cancelGesture(); // a finger that never reported lifting
 if(drag||twist||e.button>0)return;
 const node=e.target.closest('[data-splice],[data-end],[data-terminal]'),splice=node?.dataset.splice&&getSplice(b,benchId,node.dataset.splice);
 if(splice?.cap){const m=stage.getScreenCTM(),s=view.spots[splice.id];return startTwist(e,stage,splice.id,s.x*m.a+m.e,(s.y-8)*m.d+m.f,node)}
 stage.setPointerCapture(e.pointerId);drag={id:e.pointerId,node,ref:node?.dataset.end,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse',active:false}
};
function moveGesture(e){
 if(twist?.id===e.pointerId)return moveTwist(e);
 if(drag?.id!==e.pointerId)return;
 const dist=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
 if(!drag.active){if(dist<7||!drag.ref)return;const held=view.ends.find(o=>o.ref===drag.ref);
  if(getSplice(b,benchId,held.c[held.k])?.tight){if(!drag.told){drag.told=true;say('Twist the cap off '+held.c[held.k]+' before moving its wires.')}return}
  drag.active=true;buzz(6);const n=[...stage.querySelectorAll('[data-end]')].find(n=>n.dataset.end===drag.ref);n.classList.add('held');[...stage.querySelectorAll('[data-tag]')].find(t=>t.dataset.tag===drag.ref)?.remove();stage.classList.add('dragging')}
 const finger=local(e),tip={x:finger.x,y:finger.y-(drag.touch?Math.min(LIFT,dist):0),kind:'held'};drag.tip=tip;
 const aim=aimAt(drag.ref,tip,finger);if(aim&&!aim.blocked&&(aim.splice||aim.end||aim.terminal)!==drag.key)buzz(5);drag.aim=aim;drag.key=aim&&(aim.splice||aim.end||aim.terminal);
 moveWire(drag.ref,tip);
 $('aim').innerHTML=(aim?`<circle class="${aim.blocked?'blocked':'snap'}" cx="${aim.x}" cy="${aim.y}" r="${aim.end?24:36}"/>`:'')+`<circle class="tipring" cx="${tip.x}" cy="${tip.y-4}" r="15"/>`+(aim?tagText(Math.max(50,Math.min(view.W-50,tip.x)),Math.max(12,tip.y-38),(aim.blocked?'':'→ ')+aim.label,aim.blocked?'blocked':'snap'):'')
}
function endGesture(e){
 if(twist?.id===e.pointerId)return endTwist();
 if(drag?.id!==e.pointerId)return;
 const g=drag;drag=null;stage.classList.remove('dragging');
 if(!g.active){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<12&&!g.told)tapNode(g.node);return}
 const held=view.ends.find(o=>o.ref===g.ref),was=held.c[held.k],name=held.c.color+' from '+cableName(held),aim=g.aim;
 if(aim&&!aim.blocked&&(aim.splice||aim.terminal)!==was||aim?.end)connect(g.ref,aim);
 else if(aim&&!aim.blocked){renderBench()}
 else if(was){pick=null;attempt(()=>releaseEnd(b,benchId,g.ref),name+' is loose.')}
 else{renderBench();say(aim?.blocked?aim.label+'. Twist that cap off to add a wire.':name+' is still loose.')}
 settle(g.ref,g.tip)
}

// --- Twisting
function startTwist(e,node,id,cx,cy,tapped){
 if(drag||twist)return;e.preventDefault();node.setPointerCapture(e.pointerId);
 twist={id:e.pointerId,splice:id,cx,cy,x:e.clientX,y:e.clientY,last:null,total:0,far:0,tapped,dir:getSplice(b,benchId,id).tight?-1:1};trackTwist(e)
}
function trackTwist(e){
 const dx=e.clientX-twist.cx,dy=e.clientY-twist.cy;if(Math.hypot(dx,dy)<10){twist.last=null;return}
 const a=Math.atan2(dy,dx);if(twist.last!==null){let d=a-twist.last;d-=Math.round(d/(2*Math.PI))*2*Math.PI;if(Math.abs(d)<1.6)twist.total=Math.max(0,Math.min(TURN,twist.total+d*twist.dir))}twist.last=a
}
function moveTwist(e){
 twist.far=Math.max(twist.far,Math.hypot(e.clientX-twist.x,e.clientY-twist.y));trackTwist(e);
 const f=twist.total/TURN,on=twist.dir>0?f:1-f;
 const cap=stage.querySelector('[data-cap="'+twist.splice+'"]');if(cap){cap.setAttribute('transform','translate(0,'+-20*(1-on)+') rotate('+9*(1-on)+')');cap.querySelector('.ribs').setAttribute('transform','translate('+Math.sin(twist.total*4)*4+',0)')}
 $('dialring')?.setAttribute('stroke-dasharray',f*100+' 100');$('dialcap')?.setAttribute('transform','rotate('+twist.total*twist.dir*180/Math.PI+')');
 if(f>=1){const id=twist.splice;twist=null;turnCap(id)}
}
function endTwist(){const t=twist;twist=null;if(t.tapped&&t.far<9)return tapNode(t.tapped);renderBench();if(t.far>=9)say(t.dir>0?'Not seated yet. Keep circling clockwise.':'Cap still on. Keep circling counter-clockwise.')}
bindGesture(stage);
// Claim touches on the stage and dial. Otherwise a quick drag counts as a fling and the browser swallows the next tap.
bench.addEventListener('touchstart',e=>{if(e.target.closest('#stage,#dial'))e.preventDefault()},{passive:false});
addEventListener('resize',()=>{if(bench.open&&!drag&&!twist)renderBench()});
