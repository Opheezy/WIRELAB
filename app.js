const $=id=>document.getElementById(id),wall=$('wall'),sheet=$('sheet'),body=$('body');
let b=storage.all().find(p=>p.id===localStorage.getItem('wirelab.active'))||board(),past=[],future=[],tool='Select',selected='',start='',bends=[],wireKind='14/2',preview=null,camera=null;sortOutlets(b);
let toastTimer=0;
// Fingers on the wall now: where each one is, and what it first touched.
const pointers=new Map();
// Messages fade after a moment, but stay while a tool is waiting for a tap.
function msg(s){$('message').textContent=s;$('toast').className='';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{if(tool==='Select')$('toast').className='hide'},4500)}
function save(){try{storage.save(b)}catch{msg('Storage unavailable. Export your project from the menu.')}}
// Why a GFCI tripped on the last change, so other messages do not cover it.
let tripText='';
function draw(){let r=evaluate(b),was=b.tripped;tripText='';if(b.power&&!b.breakerOpen&&r.short&&!b.tripped){b.tripped=true;save()}
 if(b.power&&!b.breakerOpen&&!b.tripped&&r.faults.length){for(const f of r.faults)partOf(b,f.id).on=false;save();const f=r.faults[0];tripText=f.id+' tripped because '+f.why+'.';if(typeof renderBench==='function'&&bench.open)say(tripText);else tell(tripText)}
 drawWall();$('project').textContent=b.name;$('count').textContent=b.parts.length+(b.parts.length===1?' part · ':' parts · ')+b.routes.length+(b.routes.length===1?' cable':' cables');$('power').textContent=b.tripped?'⚠ Tripped':b.power?(b.breakerOpen?'Breaker off':'⚡ On'):'⚡ Off';$('power').setAttribute('aria-label',powerLabel());$('power').className=b.power&&!b.tripped?'live':'';$('undo').disabled=!past.length;$('redo').disabled=!future.length;document.querySelectorAll('[data-tool]').forEach(el=>el.classList.toggle('active',el.dataset.tool===tool));$('cancel').hidden=tool==='Select';drawCoach();drawDimmer();if(typeof renderBench==='function')renderBench();fx.after(b.tripped!==was||tripText?evaluate(b):r)}
function drawWall(){
 const on=xrayOn();document.body.classList.toggle('xraying',on);$('xray').setAttribute('aria-pressed',on);
 if(on)drawXray();else paint(renderWall(b,$('view').value,selected));aim()}
const aim=()=>wall.setAttribute('viewBox',(camera||[0,0,b.width,b.height]).join(' '));
// Swaps in a new picture. What a finger is touching stays in the page, hidden, because some phones stop reporting
// a touch once the thing it began on is gone.
function paint(html){
 const held=[...pointers.values()].map(f=>f.target);
 for(const n of [...wall.childNodes])if(held.some(t=>n.contains(t)))n.style.display='none';else n.remove();
 wall.insertAdjacentHTML('afterbegin',html)}
// Follows a pan or zoom. The picture itself is only redrawn when X-ray needs to show something new.
function moveView(){if(xrayOn()&&xrayStale())drawWall();else aim()}
const powerLabel=()=>b.tripped?'⚠ Breaker tripped':b.power?(b.breakerOpen?'○ Breaker open':'● Power on'):'○ Power off';
// Wiring and layout changes go through edit() and can be undone. A failed edit changes nothing.
function edit(fn){let before=clone(b);try{fn();tidyBoxes(b)}catch(e){b=before;throw e}past.push(before);if(past.length>100)past.shift();future=[];draw();save()}
// Operating the board (power, breaker, switches, lids) is not wiring, so undo skips over it.
function operate(fn){fn();draw();save()}
function stepHistory(from,to){if(!from.length)return;const now=b;to.push(clone(now));b=from.pop();for(const k of ['power','tripped','breakerOpen'])b[k]=now[k];for(const p of b.parts){const q=partOf(now,p.id);if(q?.type===p.type){p.on=q.on;if(q.level)p.level=q.level;if(p.type==='jbox')p.open=q.open}}draw();save()}
function activate(next){dropGesture();save();b=sortOutlets(next);past=[];future=[];camera=null;selected=start='';tool='Select';coachShown='';sheet.close();closeBench();draw();save();msg(b.exercise?'Follow the steps above the wall, or work ahead on your own.':b.mode?'Assignment: S1 controls L1. Use Test to evaluate your work.':'Tap a part to wire it. Drag a part to move it.')}
function setTool(t){tool=t;start='';bends=[];selected='';sheet.close();closeBench();draw();msg(t==='Route'?'Drag from a knockout on one box to a knockout on the next. Or tap the boxes one at a time.':TYPES[t]?'Tap the wall to place '+names[t]+'.':t==='Move'?'Tap a component, then tap its new position.':'Drag components or tap to inspect. Drag empty space to pan.')}
// Problems show inside the open sheet, or as a message on the wall.
function tell(text){if(!sheet.open)return msg(text);document.querySelector('#body .warn')?.remove();const n=document.createElement('p');n.className='warn';n.setAttribute('role','alert');n.textContent=text;body.prepend(n);n.scrollIntoView({block:'nearest'})}
function listRow(name,help,icon,fn){const n=btn('',fn,body,'listrow');n.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg>';const t=el('span','',n);el('b',name,t);if(help)el('small',help,t);return n}
function dialog(title){$('title').textContent=title;body.replaceChildren();if(!sheet.open)sheet.showModal();body.scrollTop=sheet.scrollTop=0}
function el(tag,txt,parent=body,cls=''){let e=document.createElement(tag);e.textContent=txt;e.className=cls;parent.append(e);return e}
function btn(label,fn,parent=body,cls=''){let n=el('button',label,parent,cls);n.onclick=()=>{try{fn()}catch(e){tell(e.message)}};return n}
function select(label,items,value,change,parent=body){let l=el('label',label,parent),s=el('select','',l);for(let [v,t] of items){let o=el('option',t,s);o.value=v} s.value=value;s.onchange=()=>change(s.value);return s}
function input(label,value,type='text'){let l=el('label',label),n=el('input','',l);n.type=type;n.value=value;return n}
// The buttons on a GFCI. Both need power, as on a real one.
function pressGfci(p){
 if(p.on){if(!evaluate(b).loads[p.id])throw Error('TEST does nothing until '+p.id+' has power on its LINE side.');operate(()=>p.on=false);return p.id+' tripped. Everything on its LOAD side is off.'}
 const r=evaluate(b,{[p.id]:true});if(!r.loads[p.id])throw Error(p.id+' will not reset. It needs power on its LINE side.');
 operate(()=>p.on=true);return p.on?p.id+' is reset.':p.id+' tripped again. The fault is still there.'}
function groundFault(p){
 if(!evaluate(b).loads[p.id])throw Error(p.id+' has no power, so nothing can leak. Turn it on first.');
 const g=faultAt(b,p.id);if(!g)return 'Nothing tripped. No GFCI protects '+p.id+'. A person could get a shock here, and the breaker would not open for a leak this small.';
 operate(()=>g.on=false);return g.id+' tripped and cut the power. Open '+g.id+' and press RESET.'}
// TEST, or smoke at one alarm. Every alarm joined to it by the signal wire sounds too.
function pressAlarm(p){
 if(p.on){operate(()=>p.on=false);const left=Object.entries(evaluate(b).sounding).filter(([,v])=>v).map(([k])=>k);return p.id+' is clear.'+(left.length?' Still sounding: '+left.join(', ')+'.':'')}
 if(!evaluate(b).loads[p.id])throw Error(p.id+' has no 120 V power. Battery backup is not modeled.');
 operate(()=>p.on=true);const s=evaluate(b).sounding,all=b.parts.filter(isAlarm).map(q=>q.id),on=all.filter(id=>s[id]),off=all.filter(id=>!s[id]);
 return (on.length>1?on.join(', ')+' are sounding.':p.id+' is sounding.')+(off.length?' '+off.join(', ')+' stayed quiet. Check their power and the red signal wires between alarms.':'')}
function inspect(id){selected=id;draw();let p=b.parts.find(x=>x.id===id);dialog(id+' · '+names[p.type]);let pic=el('div','',body,'pic');pic.innerHTML=mini(p.type,p);el('strong',p.type==='jbox'?(p.open?'Lid off':'Lid on'):p.type==='gfci'&&!p.on?'Tripped':evaluate(b).sounding[id]?'Sounding':isOperated(p)?switchState(p):p.type==='halfhot'?(h=>'Top half '+(h?.top?'on':'off')+' · bottom half '+(h?.bottom?'on':'off'))(evaluate(b).halves[id]):isLoad(p)?(evaluate(b).loads[id]?'Energized':'Unpowered'):names[p.type],pic);
 if(p.type==='gfci'){el('p','LINE takes the feed. Anything wired to LOAD is protected, and goes off when this trips. To pass power on without protection, use the LINE terminals.');btn(p.on?'Press TEST':'Press RESET',()=>{const done=pressGfci(p);inspect(id);tell(done)})}
 if(p.type==='disconnect'){el('p','Opens the hot only. Cap the white wires together inside, and never run the neutral through the switch.');btn(p.on?'Turn disconnect off':'Turn disconnect on',()=>{operate(()=>p.on=!p.on);inspect(id)})}
 if(isPhotocell(p)){el('p','Turns its lights on when it is dark. Hot in takes constant hot, Neutral takes a white of its own, and To light feeds the lights. Cover the eye to test it in daylight.')}
 if(p.type==='dimmer'){el('p','Wires like a single-pole switch, with constant hot on Hot in. It is for lights only, never receptacles. Real dimmers also need bulbs marked dimmable.');dimSlider(p,body)}
 if(isAlarm(p)){el('p','Needs constant hot and neutral. The red wire of 14/3 joins the Signal terminals, so every alarm sounds when one does. Never tie the signal wire to hot, neutral or ground. The ground lands on the box.');if(b.power)btn(p.on?'Clear the smoke':'Press TEST',()=>{const done=pressAlarm(p);inspect(id);tell(done)})}
 if(isLoad(p)&&b.power)btn('Simulate a ground fault here',()=>{const done=groundFault(p);inspect(id);tell(done)});
 btn(p.type==='jbox'?'Open box and splice':'Wire and splice by hand',()=>{sheet.close();openBench(id)},body,'gold');
 for(const s of splicesOf(p))el('p',s.id+' · '+(s.tight?'capped':'no cap seated')+' · '+spliceEnds(b,id,s.id).map(e=>e.c.color+' from '+e.other).join(', '));
 if(p.type==='panel')select('Branch circuits',[[1,'1'],[2,'2'],[3,'3']],p.circuits||1,v=>{edit(()=>{p.circuits=+v;for(const e of partEnds(b,id))if(HOTS.slice(+v).includes(e.c[e.k]))e.c[e.k]=''});inspect(id)});
 if(p.type==='panel')btn(b.tripped?'Reset breaker':b.breakerOpen?'Close breaker':'Open breaker',()=>{operate(()=>{if(b.tripped){b.tripped=false;b.power=false;b.breakerOpen=true}else b.breakerOpen=!b.breakerOpen});inspect(id)});if(isSwitch(p))btn(isPhotocell(p)?p.on?'Uncover the eye (daylight)':'Cover the eye (dark)':p.type==='dimmer'?p.on?'Turn dimmer off':'Turn dimmer on':p.type!=='switch'?'Flip switch':p.on?'Open switch':'Close switch',()=>{operate(()=>p.on=!p.on);inspect(id)});
 const kin=[['switch','dimmer','photocell','switch3','switch4'],['socket','fullsw','halfhot','gfci']].find(k=>k.includes(p.type));if(kin)select('Device in this box',kin.map(t=>[t,names[t]]),p.type,v=>{edit(()=>swapDevice(b,id,v));inspect(id)});
 btn('Run a cable from '+id,()=>{setTool('Route');start=id;msg('Tap bend points or the destination component.')});
 for(const r of b.routes.filter(r=>r.a===id||r.z===id))btn(cableKind(r)+' · '+r.a+' → '+r.z,()=>inspectRoute(r));
 let row=el('div','',body,'row');btn('Rotate',()=>{edit(()=>p.angle=(p.angle+90)%360);inspect(id)},row);btn('Duplicate',()=>{edit(()=>Object.assign(add(b,p.type,Math.min(b.width-45,p.x+60),p.y),{angle:p.angle}));sheet.close()},row);btn('Remove',()=>{edit(()=>removePart(b,id));sheet.close()},row)}
// Wires are landed by hand in the close-up view. This sheet only says what is left to do and changes the cable itself.
function inspectRoute(r){
 dialog(cableKind(r)+' · '+r.a+' → '+r.z);
 for(const [k,id] of [['a',r.a],['z',r.z]]){const loose=r.cores.filter(c=>!committed(b,r,c,k)).map(c=>c.color.toLowerCase());el('p',id+': '+(!r.cores.length?'no wires in this cable.':loose.length?loose.join(', ')+' still to connect.':'every wire is connected.'))}
 if(r.cores.some(c=>tapedWhites(b).has(r.id+':'+c.id)))el('p','The white wire is a traveler here, so it is marked with black tape.');
 if(r.bx)el('p',r.cores.some(c=>c.color==='Green')?bringsPower(b,r.a,r.z)?'This one brings power in, so it has a ground wire inside. Land the green on ground at both ends.':'This one has a ground wire inside. Land the green on ground at both ends.':bringsPower(b,r.a,r.z)?'This one brings power in, so it needs a ground wire inside. Add a green wire below.':'No ground wire inside. The armor grounds one box to the other. Bushings, connectors and the copper wire from each device to its box are put on for you.');
 // The knockout the cable goes through at each end. Changing it moves only the cable, never a wire.
 const run=cableRuns(b).get(r.id);for(const [k,id] of [['a',r.a],['z',r.z]]){const key='k'+k,p=partOf(b,id),used=run.keys[k==='a'?0:1];if(!p||p.type==='splice')continue;
  select('Knockout at '+id,[['','Best fit, picked for you'],...holesOf(p).map(h=>[h.k,holeName(h)])],r[key]||'',v=>{edit(()=>{if(v)r[key]=v;else delete r[key];delete r.lock});inspectRoute(r)});
  if(r[key]&&used&&used!==id+':'+r[key])el('p','That knockout is too close to the edge of the wall, so the cable uses another.',body,'warn');
  else if(used&&[...cableRuns(b)].some(([rid,x])=>rid!==r.id&&x.keys.includes(used)))el('p','Another cable already goes through this knockout at '+id+'.',body,'warn')}
 const hands=el('div','',body,'row');for(const id of [r.a,r.z])btn('Wire by hand at '+id,()=>{sheet.close();openBench(id)},hands,'gold');
 btn('Redraw pathway',()=>{setTool('Redraw');start=r.id;msg('Tap bends, then tap '+r.z+' to finish.')});btn('Remove cable',()=>{edit(()=>b.routes=b.routes.filter(x=>x!==r));sheet.close()});
 el('h3','Sandbox · change the wires inside');
 select('Add a wire',[['','Choose color'],...COLORS.map(x=>[x,x])],'',v=>{if(v){edit(()=>newCore(r,v));inspectRoute(r)}});
 if(r.cores.length){const row=el('div','',body,'row');for(const c of r.cores)btn('Remove '+c.color.toLowerCase(),()=>{edit(()=>r.cores.splice(r.cores.indexOf(c),1));inspectRoute(r)},row)}}
// Brightness, live under the finger. It is a setting on the wall, like a switch position, so undo skips it.
function dimSlider(p,parent){
 const l=el('label','Brightness',parent,'dim'),n=el('input','',l),v=el('b',dimLevel(p)+'%',l);n.type='range';n.min=DIM_LEAST;n.max=100;n.step=5;n.value=dimLevel(p);n.setAttribute('aria-label',p.id+' brightness');
 n.oninput=()=>{const q=partOf(b,p.id);if(!q)return;q.level=+n.value;v.textContent=n.value+'%';drawWall()};n.onchange=()=>{save();draw()};return l}
// With the power on, the last dimmer tapped keeps its slider on the wall while it is on.
let dimId='';
function drawDimmer(){
 const box=$('dimbar'),p=partOf(b,dimId),show=!!p&&p.type==='dimmer'&&p.on&&b.power&&!b.tripped&&!b.breakerOpen&&!xrayOn()&&$('view').value!=='Schematic';
 box.hidden=!show;if(!show){box.replaceChildren();return}if(box.dataset.id===p.id&&box.firstChild){const n=box.querySelector('input');if(document.activeElement!==n){n.value=dimLevel(p);box.querySelector('b').textContent=dimLevel(p)+'%'}return}
 box.replaceChildren();box.dataset.id=p.id;dimSlider(p,box).firstChild.textContent=p.id}
const switchState=p=>isPhotocell(p)?(p.on?'Dark · closed':'Daylight · open'):p.type==='dimmer'?(p.on?'On · '+dimLevel(p)+'%':'Off'):['switch','disconnect'].includes(p.type)?(p.on?'Closed':'Open'):p.on?'Down':'Up';
function routing(){dialog('Run a cable');
 const kinds=[['Romex','',[['14/2','Black, white and ground. Feeds, lights and receptacles.'],['14/3','Black, red, white and ground. Travelers, switch runs and links between smoke alarms.']]],['BX','No ground wire inside. The armor and box are the ground. From the panel or a disconnect, a ground wire is added inside for you.',[['BX 14/2','Black and white. Feeds, lights and receptacles.'],['BX 14/3','Black, red and white. Travelers and switch runs.'],['BX 14/4','Black, red, white and blue. Two travelers with a hot and a neutral.']]]];
 if(methodOf(b)==='bx')kinds.reverse();
 for(const [family,note,list] of kinds){el('h3',family);if(note)el('p',note);for(const [k,help] of list){const n=btn('',()=>{wireKind=k;setTool('Route')},body,'cablepick');n.append(...CABLES[k].map(c=>{const i=document.createElement('i');i.className='core '+c;return i}));const t=el('span','',n);el('b',isBX(k)?k:k+' Romex',t);el('small',help,t)}}
 el('p','Single conductors · for sandbox experiments. Shop boards use whole cables.');const row=el('div','',body,'row');for(const c of COLORS)btn(c,()=>{wireKind=c;setTool('Route')},row)}
// Failed controls in plain words, one line for all the parts with the same trouble. A part with no power is not also told
// that it lacks GFCI protection.
function plainFaults(list){
 const why=new Map(),rest=[],dead=new Set();for(const m of list){const x=m.match(/^(\w+) · fails required control \((.*)\)$/);if(!x){rest.push(m);continue}why.set(x[2],[...(why.get(x[2])||[]),x[1]]);if(x[2]==='always')dead.add(x[1])}
 return [...[...why].map(([req,ids])=>req==='always'?andList(ids)+(ids.length===1?' has':' have')+' no power. '+(ids.length===1?'It':'They')+' should always be on':andList(ids)+(ids.length===1?' does':' do')+' not work from '+andList(req.split('+'))+' in every position'),...rest.filter(m=>!(/ · needs GFCI protection/.test(m)&&dead.has(m.split(' · ')[0])))]}
// Test looks at a wall in the order Carl does: does it work, is anything loose, and is the wiring clean.
const LOOSE=/ is loose$| · loose | has no seated cap$| holds only one conductor$/;
function test(){
 let paired=[];if(!b.mode&&!b.exercise){const c=clone(b);paired=soleControl(c);if(paired.length)edit(()=>b.requirements=c.requirements);applySetup()}
 const r=validate(b),shop=!b.exercise&&b.mode!=='Practical exam',wired=b.routes.length>0,loose=r.errors.filter(m=>LOOSE.test(m)),wrong=[...plainFaults(r.errors.filter(m=>!LOOSE.test(m))),...r.limits.map(x=>'Unsupported · '+x)];
 const untidy=!wired?[]:[...shopCheck(b).map(x=>x.text),...b.routes.filter(r=>!CABLES[cableKind(r)]).map(r=>r.a+' → '+r.z+' is not a whole Romex or BX cable'),...checkRules(b,r.circuits)],extra=wired?tidyNotes(b):[];
 dialog('Circuit test');el('strong',!r.pass?'Not ready yet':shop&&untidy.length?'It works. The wiring needs cleaning up':'✓ Passed',body,r.pass&&!(shop&&untidy.length)?'good':'amber');
 if(paired.length)el('p',paired.join('. ')+'.',body,'good');saySetup();
 const part=(title,list,good,most=99)=>{el('h3',title);if(!list.length)return el('p','✓ '+good,body,'good');for(const m of list.slice(0,most))el('div',m,body,'card');if(list.length>most)el('p','And '+(list.length-most)+' more.')};
 part('1 · Does it work?',wrong,r.tested>1?'Everything turned on and off as it should in '+r.tested+' switch positions.':'Everything has power.');if(wrong.length&&loose.length)el('p','A loose wire may be the cause. See part 2.',body,'amber');
 if(b.setup==='auto'&&wrong.some(m=>/needs GFCI protection|stays on when/.test(m)))btn('This board is different',()=>{edit(()=>{b.setup='own';delete b.gfci;b.cutoffs=Object.fromEntries(Object.entries(b.cutoffs||{}).filter(([id])=>isAlarm(partOf(b,id))))});test()});
 for(const t of protection(b,r))el('p',t);if(r.idle.length)el('p','Not connected to anything: '+r.idle.join(', ')+'.');
 const clash=!b.mode&&!b.exercise?setupClash(b):[];if(clash.length){const c=el('div','',body,'card'),g=b.parts.filter(p=>p.type==='gfci');el('p',andList(clash)+(clash.length===1?' is':' are')+' not on the load side of '+(g.length===1?g[0].id:b.parts.find(p=>p.type==='disconnect').id)+'. On a shop board everything but the smoke alarms usually is.',c);wholeButton(c,test);btn('This board is different',()=>{edit(()=>b.setup='own');test()},c)}
 const d=smokesOpen(b);if(d){const c=el('div','',body,'card');el('p',smokeAsk(d),c);smokeButtons(d,c,test)}
 part('2 · Is anything loose?',loose,wired?'Every wire is landed or under a tight cap.':'No cables yet.');
 if(wired){part('3 · Is the wiring clean?',untidy,'Runs go through boxes, nothing crosses, and each knockout has one cable.',6);if(untidy.length&&!shop)el('p','Clean wiring is not graded in this lesson.');for(const t of extra)el('p',t)}
 if(!r.pass&&b.mode!=='Practical exam'&&!b.exercise&&wired)btn('Show me how to fix it',()=>{requirements();generate()},body,'gold');
 if(b.tripped)btn('Reset breaker with power off',()=>{operate(()=>{b.power=false;b.tripped=false});test()});
 if(r.pass&&canReview())btn('Check my build',reviewWall,body,'gold');if(r.pass&&wired)btn('Optimize for shop',optimizeShop);
 el('p','Educational model only. Physical installations require qualified inspection before energizing.')}
// Not rules, but signs that a cleaner layout may exist.
function tidyNotes(w){
 const spare=w.routes.filter(r=>r.cores.some(c=>isSpare(w,r,c)&&['a','z'].every(k=>c[k]))).map(r=>r.a+' → '+r.z),seen=new Set(),twin=new Set();for(const r of w.routes){const k=[r.a,r.z].sort().join(' and ');if(seen.has(k))twin.add(k);seen.add(k)}
 return [...(spare.length?['Could be cleaner: '+andList(spare)+(spare.length===1?' has':' have')+' a wire nobody uses.']:[]),...[...twin].map(k=>'Could be cleaner: more than one cable runs between '+k+'.')]}
// What each GFCI protects and what each disconnect shuts off.
function protection(w,r){const loads=w.parts.filter(isLoad),list=x=>x.map(p=>p.id).join(', ');return [
 ...w.parts.filter(p=>p.type==='gfci').map(g=>{const on=loads.filter(p=>r.guards[p.id]?.includes(g.id));return g.id+' protects itself'+(on.length?' and '+list(on):' only')+'.'}),
 ...w.parts.filter(p=>p.type==='disconnect').map(d=>{const on=loads.filter(p=>w.cutoffs?.[p.id]===d.id);return on.length?d.id+' is set to shut off '+list(on)+'.':d.id+' has no load assigned to it.'}),
 ...alarmNotes(w,r)]}
function alarmNotes(w,r){const ids=w.parts.filter(isAlarm).map(p=>p.id),planned=new Set(ids.map(id=>w.cutoffs?.[id]).filter(Boolean));return [
 ...(ids.length>1&&r.pass?[ids.join(', ')+' are interconnected. When one sounds, they all do.']:[]),
 ...ids.map(id=>[id,(r.cutBy[id]||[]).filter(x=>partOf(w,x).type==='disconnect'&&!planned.has(x)&&w.smokes!=='stay')]).filter(([,x])=>x.length).map(([id,x])=>'Not graded: '+id+' loses power with '+x.join(' and ')+'.'),
 ...(ids.length&&r.pass&&w.parts.some(p=>p.type==='gfci')?['The smoke alarms stay on when a GFCI trips.']:[]),
 ...(planned.size&&ids.some(id=>r.cutBy[id]?.some(x=>planned.has(x)))?[[...planned].join(' and ')+' shuts off the smoke alarms, as you chose.']:[])]}
// Every planning assumption is the instructor's to change.
function circuitRules(){dialog('Circuits and rules');const r=rulesOf(b);
 el('p','These are practice assumptions for the solver. Change them to match your blueprint or your instructor.');
 let auto=r.auto,fill=r.fill;const limits=[],sizes=[],show=()=>{limits.forEach(n=>n.style.display=auto?'none':'');sizes.forEach(n=>n.style.display=fill?'':'none')};
 select('Panel power',[['','Automatic'],['set','Breaker limits']],auto?'':'set',v=>{auto=!v;show()});
 select('Box fill',[['','Not checked'],['check','Check it']],fill?'check':'',v=>{fill=!!v;show()});
 const fields=[['amps','Breaker (amps, 15 or less)'],['volts','Voltage'],['percent','Use up to (% of breaker)'],['lightVA','Each light (VA)'],['socketVA','Each receptacle (VA)'],['smokeVA','Each smoke alarm (VA)'],['outlets','Most loads per circuit (0 = any)'],['gangBox','Gang box (cubic inches)'],['octagonBox','Octagon box (cubic inches)']].map(([k,label])=>[k,label,input(label,r[k],'number')]);
 for(const [k,,n] of fields)if(['amps','volts','percent'].includes(k))limits.push(n.closest('label')||n);else if(k.endsWith('Box'))sizes.push(n.closest('label')||n);show();
 let separate=r.separate;select('Lights and receptacles',[['','May share a circuit'],['yes','Separate circuits']],separate?'yes':'',v=>separate=!!v);
 btn('Save rules',()=>{const next={auto,fill,separate};for(const [k,label,n] of fields){const v=+n.value;if(!Number.isFinite(v)||n.value===''||v<0||(k!=='outlets'&&!v))throw Error(label+' needs a number above 0.');next[k]=v}if(!auto&&next.amps>15)throw Error('14 gauge cable needs a breaker of 15 A or less.');if(next.percent>100)throw Error('Use 100% of the breaker or less.');edit(()=>b.rules=next);requirements()},body,'gold');
 const loads=b.parts.filter(isLoad);if(loads.length)el('h3','Circuit for each load');
 for(const p of loads)select(p.id+' · '+names[p.type],[['','Solver decides'],...CIRCUITS.map(c=>[c,c]),['own','Dedicated circuit']],b.circuits?.[p.id]||'',v=>edit(()=>{b.circuits={...b.circuits};if(v)b.circuits[p.id]=v;else delete b.circuits[p.id]}));
 btn('Back to solver',()=>requirements())}
// Where power comes from in a solution, and what the plan takes for granted.
function planSummary(w){
 const test=validate(w),r=rulesOf(w),home=homeRuns(w),units=powerUnits(w),old=(units.some(u=>!u.ids&&u.loads.length)?1:0)+units.filter(u=>u.ids||!u.loads.length).length;
 el('p',home.length+(home.length===1?' home run':' home runs')+(old>home.length?' instead of '+old:'')+': '+home.map(h=>h.a+' → '+h.z).join(', ')+'. Everything else is fed from a box that already has constant hot and neutral.');
 for(const c of CIRCUITS){const on=w.parts.filter(p=>test.circuits[p.id]===c);if(on.length)el('div',c+' · '+on.reduce((n,p)=>n+loadVA(w,p),0)+(r.auto?'':' of '+circuitVA(w))+' VA · '+on.map(p=>p.id).join(', '),body,'card')}
 const idle=w.parts.filter(p=>p.type==='jbox'&&!partEnds(w,p.id).length).map(p=>p.id);if(idle.length)el('p',idle.join(', ')+' would not save any cable here, so the plan leaves it empty.');
 el('p','Assumes '+(r.auto?'lab power that carries any load, ':r.amps+' A circuits at '+r.volts+' V loaded to '+r.percent+'%, ')+r.lightVA+' VA per light, '+r.socketVA+' VA per receptacle, '+(w.parts.some(isAlarm)?r.smokeVA+' VA per smoke alarm, ':'')+(r.fill?r.gangBox+' cubic inch gang boxes and '+r.octagonBox+' cubic inch octagon boxes. ':'and no limit on box fill. ')+'Use a pigtail where several wires share a terminal. Only the loads you marked get GFCI protection. Where code requires GFCI or AFCI is not checked.');
 for(const t of protection(w,test))el('p',t);
 btn('Change these assumptions',circuitRules)}
function showPreview(n){dialog('Solution preview');el('strong','✓ Validated across all switch states',body,'good');{const n=k=>preview.routes.filter(r=>cableKind(r)===k).length;el('p',andList([...new Set(preview.routes.map(cableKind))].sort().map(k=>n(k)+' × '+k))+(preview.routes.some(r=>r.bx)?'':' Romex')+'. Add one cable at a time, or show them all.')}let sub=clone(preview);sub.routes=sub.routes.slice(0,n);let svg=el('div','');svg.innerHTML='<svg viewBox="0 0 '+b.width+' '+b.height+'" width="100%">'+renderWall(sub,'Physical wall','')+'</svg>';const spot=(id,t)=>{const s=getSplice(preview,id,t);return s?s.spare?'capped off in '+id:'cap '+t+' in '+id:id+' '+(['gfci','disconnect','smoke','dimmer','photocell'].includes(partOf(preview,id).type)?terminalLabel(partOf(preview,id),t):t)};
 for(const r of [...sub.routes].reverse()){const c=el('div','',body,'card');el('strong',r.a+' → '+r.z+' · '+cableKind(r),c);for(const x of r.cores)el('div',x.color+': '+spot(r.a,x.a)+' to '+spot(r.z,x.z),c)}planSummary(preview);if(n<preview.routes.length){btn('Add next cable',()=>showPreview(n+1));btn('Show entire solution',()=>showPreview(preview.routes.length))}btn('Open powered solution copy',()=>{let original=clone(b);original.id=preview.id;original.name=preview.name;preview.power=true;preview.parts.filter(isSwitch).forEach(p=>p.on=isSingle(p));activate(preview);past.push(original);draw()},body,'gold')}
function projects(){dialog('Saved projects');for(const p of storage.all()){let group=el('div','',body,'card');el('strong',p.name,group);let row=el('div','',group,'row');btn('Open',()=>activate(clone(p)),row);btn('Duplicate',()=>activate({...clone(p),id:uid(),name:p.name+' · copy'}),row);btn('Delete',()=>{if(confirm('Delete '+p.name+'?')){storage.remove(p.id);if(p.id===b.id){b=storage.all().at(-1)||board();activate(b)}projects()}},row)}}
function menu(){dialog('Menu');listRow('Saved projects','Open, copy or delete a wall',ICON.folder,projects);listRow('New project','Start with a blank or sample wall',ICON.plus,()=>{dialog('New project');let name=input('Project name','Untitled wall');btn('Create blank wall',()=>activate(board(name.value||'Untitled wall',false)));btn('Create sample wall',()=>activate(board(name.value||'Training wall')))});if(canReview())listRow('Check my build','See how to make your wiring better',ICON.find,reviewWall);listRow('Circuit solver','Plan a wall, or see how to change this one',ICON.bulb,()=>requirements());listRow('Board settings','Name, size and snap spacing',ICON.gear,settings);listRow(fx.muted?'Sound is off':'Sound is on',fx.muted?'Tap to turn it on':'Tap to turn it off','<path d="M4 9h4l5-4v14l-5-4H4z"/>'+(fx.muted?'<path d="M17 9l5 6M22 9l-5 6"/>':'<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>'),()=>{fx.setMuted(!fx.muted);menu()});listRow('How to use WireLab','',ICON.help,help);listRow('Import JSON','Load a project file',ICON.down,()=>$('file').click());listRow('Export JSON','Save a copy to move or back up',ICON.up,()=>{let u=URL.createObjectURL(new Blob([JSON.stringify(b,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=b.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)})}
const ICON={folder:'<path d="M3 6h6l2 2h10v11H3z"/>',plus:'<path d="M12 5v14M5 12h14"/>',bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V16h7v-2.100A6 6 0 0 0 12 3z"/>',gear:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500v.01"/>',down:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',up:'<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',box:'<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M1 12h3M20 12h3M12 19v3"/>',flip:'<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 8h4v8h-4zM10 12h4"/>',find:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',exam:'<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>'};
function practice(){const go=(...a)=>()=>activate(assignment(...a)),G='Guided practice',T='Troubleshooting';dialog('Practice');
 el('h3','Guided, one step at a time');
 listRow('Wire a light through a junction box','Run cables, land wires, twist caps',ICON.box,go(G,'junction-box'));listRow('Junction box · cables already run','Skip to the splices',ICON.box,go(G,'junction-box','splice'));listRow('3-way · a light from two places','Commons and travelers',ICON.flip,go(G,'three-way'));listRow('4-way · a light from three places','A 4-way between two 3-ways',ICON.flip,go(G,'four-way'));listRow('First circuit · S1 controls L1','Panel to switch to light with 14/2',ICON.bulb,go(G,'single-pole'));
 el('h3','Troubleshooting');listRow('Junction box · one loose end','The light is dark. Find out why.',ICON.find,go(T,'junction-box'));listRow('First circuit · one open conductor','Find and repair the break',ICON.find,go(T));
 el('h3','Exam');listRow('Practical exam','Wire S1 to control L1 without hints',ICON.exam,go('Practical exam'))}
// Guided practice shows one step at a time. Troubleshooting shows a step only when asked.
let coachShown='';
function coachStep(){if(!b.exercise)return null;const s=nextStep(b);return b.mode==='Troubleshooting'&&!s.done&&coachShown!==s.text?{text:'L1 stays dark with S1 on. Find the fault inside the box and repair it.',go:'hint',label:'Hint'}:s}
function coachGo(s){
 if(s.go==='hint')coachShown=nextStep(b).text;
 if(s.go==='place')return setTool('jbox');
 if(s.go==='route'){wireKind=s.kind;setTool('Route');start=s.part;selected=s.part;draw();msg('Cable started at '+s.part+'. Tap the wall for bends, then tap '+s.to+'.');return}
 if(s.go==='cable')return inspectRoute(b.routes.find(r=>r.id===s.cable));
 if(s.go==='open')return openBench(s.part);
 if(s.go==='lid')return closeLid(s.part);
 if(s.go==='inspect')return inspect(s.part);
 if(s.go==='power')return $('power').onclick();
 if(s.go==='switch')return operate(()=>{const p=partOf(b,s.part);p.on=!p.on});
 if(s.go==='test')return test();
 draw()}
function drawCoach(){const box=$('coach'),s=coachStep();box.hidden=!s;if(!s)return;box.replaceChildren();box.className=s.done?'done':'';
 const armed=tool==='jbox'&&s.go==='place'?'Tap the dashed outline to place the box.':tool==='Route'&&s.go==='route'&&start?'Now tap '+s.to+' to finish the cable from '+start+'.':'';
 el('p',armed||s.text,box);if(armed)btn('Cancel',()=>setTool('Select'),box);else if(s.go)btn(s.label,()=>coachGo(s),box,'gold');
 if(s.go==='place'&&$('view').value!=='Schematic'){const p=partOf(b,'P1'),l=partOf(b,'L1');wall.insertAdjacentHTML('beforeend','<polygon transform="translate('+(p.x+l.x)/2+','+(p.y+l.y)/2+')" points="'+OCTAGON(44)+'" fill="#fff3" stroke="#1d5f96" stroke-width="2.5" stroke-dasharray="7 5" pointer-events="none"/>')}}
function hint(){dialog('Guided practice');el('p',chainStep(b).text);btn('Return to wall',()=>sheet.close())}
function settings(){dialog('Board settings');let nm=input('Project name',b.name),w=input('Width',b.width,'number'),h=input('Height',b.height,'number'),g=input('Snap spacing (0 = off)',b.grid,'number');btn('Apply settings',()=>{if(+w.value<300||+h.value<220||+g.value<0||+g.value>100)throw Error('Use at least 300 × 220 and snap spacing 0–100.');camera=null;edit(()=>{Object.assign(b,{name:nm.value||'Untitled wall',width:+w.value,height:+h.value,grid:+g.value});for(let p of b.parts){p.x=Math.min(p.x,b.width-45);p.y=Math.min(p.y,b.height-60)}});sheet.close()})}
$('file').onchange=async e=>{try{let p=checkFile(JSON.parse(await e.target.files[0].text()));p.id=uid();activate(p)}catch(err){msg(err.message);sheet.close()}e.target.value=''};
$('menu').onclick=menu;$('close').onclick=()=>sheet.close();$('cancel').onclick=()=>{setTool('Select');msg('Canceled.')};
// Tap outside to close, but only when the touch began there. The tap that opens a sheet must not close it.
let outside=false;sheet.onpointerdown=e=>outside=e.target===sheet;sheet.onclick=e=>{if(outside&&e.target===sheet)sheet.close();outside=false};$('view').onchange=()=>{dropGesture();camera=null;flight++;if(xrayOn())setTool('Select');draw()};$('xray').onclick=toggleXray;addEventListener('resize',()=>{if(xrayOn())drawWall()});$('power').onclick=()=>{if(b.tripped)return test();operate(()=>b.power=!b.power);if(b.tripped)test()};
for(let id of ['undo','redo'])$(id).onclick=()=>id==='undo'?stepHistory(past,future):stepHistory(future,past);
for(let t of ['light','jbox','switch','dimmer','photocell','switch3','switch4','socket','fullsw','halfhot','gfci','disconnect','smoke','panel','splice']){let n=btn('',()=>setTool(t),$('parts'),'item');n.dataset.tool=t;n.draggable=true;n.ondragstart=e=>e.dataTransfer.setData('text/plain',t);n.innerHTML=mini(t)+'<span>'+({light:'Light',jbox:'Octagon',switch:'Switch',dimmer:'Dimmer',photocell:'Photocell',switch3:'3-way',switch4:'4-way',socket:'Full hot',fullsw:'Full switch',halfhot:'Half-hot',gfci:'GFCI',disconnect:'Disconnect',smoke:'Smoke',panel:'Panel',splice:'Connector'})[t]+'</span>';if(t!=='panel')n.firstChild.setAttribute('viewBox',['light','jbox','smoke'].includes(t)?'-48 -48 96 96':'-58 -58 116 116');n.setAttribute('aria-label','Place '+names[t])}
for(const [txt,t,fn,icon] of [['Select','Select',()=>setTool('Select'),'<path d="M5 3l5 16 2.5-6.5L19 10z"/>'],['Cable','Route',routing,'<path d="M5 3v5a4 4 0 0 0 4 4h6a4 4 0 0 1 4 4v5M2.500 6h5M16.500 18h5"/>'],['Test','Test',test,'<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>'],['Practice','Practice',practice,'<path d="M2 9l10-5 10 5-10 5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500M22 9v6"/>'],['Hint','Hint',()=>b.exercise?coachGo(coachStep()):b.mode==='Guided practice'?hint():help(),ICON.help]]){const n=btn('',fn,$('tools'));n.dataset.tool=t;n.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg>'+txt}
function help(){dialog('Workbench guide');el('p','Select a library part, then tap the wall to place it. Drag a component to move it.');el('p','Tap Cable, pick 14/2 or 14/3, then drag from one box to the next, or tap two components. Tap empty wall between them to add bends. Then tap either part, choose Wire and splice by hand, and drag each bare end onto its terminal.');el('p','In Menu, Circuit solver, group the lights and switches that work together. On a wired wall it shows what to add, swap or move, and keeps the rest. Run Test to check your wiring. With power on, tap a switch to operate it.');el('p','On a GFCI receptacle, land the feed on LINE. Wire anything it should protect from LOAD. With power on, open any load and choose Simulate a ground fault here.');el('p','With power on, tap a dimmer to turn it on, then slide its brightness. Tap a photocell to cover its eye, as if night fell.');el('p','Run 14/2 to the first smoke alarm, then 14/3 from alarm to alarm. Join the red wires on Signal. With power on, open any alarm and press TEST.');el('p','Tap X-ray, then zoom in. The cable jacket clears to show the colored wires, and closer still the copper and its moving electrons. Tap a wire to see what it is for.');el('p','Wires passing through a switch, light or receptacle can be capped together inside it, beside the terminals.');el('p','Tap a junction box to open it. Drag one bare end onto another to gather them, choose a cap, then twist it clockwise or press Tighten cap. Only a seated cap joins wires. Drag the box on the wall to move it, or use Box options inside to rotate it.')}
draw();save();msg('Tap a part to wire it, or pick a part below.');

