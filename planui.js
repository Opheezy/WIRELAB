// The circuit solver's screens: who works with whom, what is in the way, and a plan to look over before anything changes.
let groupEdit=[],groupOpen=-1,adopted=[],paired=[];
const groupName=g=>g.loads.length?andList(g.loads):'New group';
// Fills in the usual GFCI and disconnect setup. What it filled in is said once, on the next screen that opens.
let setupSaid=[];
function applySetup(){const c=clone(b),notes=boardSetup(c);if(notes.length)edit(()=>{for(const k of ['gfci','cutoffs','setup'])if(c[k])b[k]=c[k];else delete b[k]});else if(c.setup)b.setup=c.setup;if(notes.length)setupSaid=notes}
function saySetup(){if(!setupSaid.length)return;el('p','Set up like a shop board: '+setupSaid.join('. ')+'.',body,'good');setupSaid=[]}
// Offers the usual setup on a wall that has other choices or other wiring.
function wholeButton(parent,next){
 const c=clone(b);delete c.gfci;c.cutoffs=Object.fromEntries(Object.entries(b.cutoffs||{}).filter(([id])=>isAlarm(partOf(b,id))));c.setup='auto';if(!boardSetup(c).length)return;
 const g=b.parts.filter(p=>p.type==='gfci'),d=b.parts.find(p=>p.type==='disconnect');btn('Put the whole board on '+(g.length===1?g[0].id:d.id),()=>{edit(()=>{for(const k of ['gfci','cutoffs','setup'])if(c[k])b[k]=c[k];else delete b[k]});next()},parent)}
// What the solver and the shop plan wire this wall with.
function methodButtons(parent,next){const row=el('div','',parent,'row chipset');for(const [v,label] of [['romex','Romex'],['bx','BX']]){const on=methodOf(b)===v,n=btn((on?'✓ ':'')+label,()=>{edit(()=>b.method=v);next()},row,on?'active':'');n.setAttribute('aria-pressed',on)}
 if(wrongMethod(b))el('p',b.routes.some(r=>r.bx)&&b.routes.some(r=>!r.bx)?'This wall has both Romex and BX. A plan here uses only the one you pick.':'The cables on this wall now are '+(methodOf(b)==='bx'?'Romex':'BX')+'. A plan replaces them.',parent,'amber')}
const bxNote='BX has no ground wire inside, except where it brings power in from the panel or a disconnect. Bushings, connectors and the copper wire from each device to its box are put on for you.';
// Whether the disconnect takes the smoke alarms with it. It is asked once for each wall, and can be changed later.
function smokeButtons(d,parent,next){const row=el('div','',parent,'row chipset'),off=b.parts.some(p=>isAlarm(p)&&b.cutoffs?.[p.id]===d);
 for(const [label,want,on] of [['Stay on',false,b.smokes==='stay'&&!off],['Go off with '+d,true,off]]){const n=btn((on?'✓ ':'')+label,()=>{edit(()=>setSmokes(b,d,want));next()},row,on?'active':'');n.setAttribute('aria-pressed',on)}}
const smokeAsk=d=>'When '+d+' is off, should the smoke alarms stay on or go off too?';
function askSmokes(next){applySetup();const d=smokesOpen(b);if(!d)return false;dialog('Smoke alarms');saySetup();el('p',smokeAsk(d));smokeButtons(d,body,next);el('p','Either way they are never on the GFCI. You can change this later in Circuit solver.');return true}
// Loads that work together share one set of switches. The groups live in the board's requirements.
function requirements(stay){
 if(!stay){groupOpen=-1;adopted=[];const c=clone(b);const notes=adoptWiring(c);paired=soleControl(c);if(notes.length||paired.length){edit(()=>b.requirements=c.requirements);adopted=notes}applySetup();groupEdit=controlGroups(b)}
 const at=stay?[body.scrollTop,sheet.scrollTop]:[0,0];dialog('Circuit solver');
 const loads=b.parts.filter(canShutOff),sw=b.parts.filter(isSwitch),alarms=b.parts.filter(isAlarm),again=()=>requirements(true);
 el('p','Put the lights, switched outlets and switches that work together in one group. Then generate a solution.');
 if(adopted.length)el('p','Filled in from your wiring: '+adopted.join('. ')+'.',body,'good');
 if(paired.length)el('p',paired.join('. ')+'.',body,'good');
 saySetup();
 const write=fn=>{edit(()=>{const always=new Set(loads.filter(p=>b.requirements[p.id]==='always').map(p=>p.id));fn(always);
  for(const p of loads){const g=groupEdit.find(g=>g.loads.includes(p.id));if(always.has(p.id))b.requirements[p.id]='always';else if(g?.ids.length)b.requirements[p.id]=g.ids.join('+');else delete b.requirements[p.id]}});again()};
 const chips=(list,on,label,tap)=>{const row=el('div','',body,'row chipset');for(const p of list){const yes=on(p),n=btn((yes?'✓ ':'')+label(p),()=>tap(p,yes),row,yes?'active':'');n.setAttribute('aria-pressed',yes)}return row};
 el('h3','Switch groups');
 groupEdit.forEach((g,i)=>{
  const card=el('div','',body,'card group'),head=el('div','',card,'grouphead'),text=el('span','',head);el('b',groupName(g),text);
  el('small',g.ids.length?'Worked by '+andList(g.ids):'No switch chosen yet',text);
  btn(groupOpen===i?'Done':'Edit',()=>{groupOpen=groupOpen===i?-1:i;again()},head);
  if(g.ids.length&&g.loads.length&&!fitsJob(b,g.ids))el('p',g.ids.length===1?'A '+KIND[partOf(b,g.ids[0]).type]+' cannot work alone. The solver will show a fix.':'These switches do not fit together yet. The solver will show a fix.',card,'amber');
  if(g.ids.length===1&&partOf(b,g.ids[0]).type==='dimmer'){const no=g.loads.filter(id=>partOf(b,id).type!=='light');if(no.length)el('p',g.ids[0]+' is a dimmer, which is for lights only. Take out '+andList(no)+'.',card,'amber')}
  if(groupOpen!==i)return;
  const inside=(title,list,on,label,tap)=>{el('small',title,card);const row=chips(list,on,label,tap);card.append(row)};
  inside('Works these',loads.filter(p=>p.type!=='socket'),p=>g.loads.includes(p.id),p=>p.id,(p,yes)=>write(always=>{always.delete(p.id);for(const o of groupEdit)o.loads=o.loads.filter(id=>id!==p.id);if(!yes)g.loads=loads.filter(q=>q===p||g.loads.includes(q.id)).map(q=>q.id)}));
  if(sw.length)inside('From these switches',sw,p=>g.ids.includes(p.id),p=>p.id+' · '+KIND[p.type],(p,yes)=>write(()=>{g.ids=yes?g.ids.filter(id=>id!==p.id):sw.filter(q=>q===p||g.ids.includes(q.id)).map(q=>q.id)}));
  else el('p','There are no switches on the wall yet.',card);
  btn('Remove group',()=>write(()=>{groupEdit.splice(i,1);groupOpen=-1}),card)});
 btn('+ New switch group',()=>{groupEdit.push({ids:[],loads:[]});groupOpen=groupEdit.length-1;again()});
 el('h3','Always powered');
 if(alarms.length)el('p',alarms.map(p=>p.id).join(', ')+(alarms.length>1?': always powered, on one circuit, and linked with 14/3 so they sound together.':': always powered. Add more alarms and they are linked with 14/3.'));
 const hot=loads.filter(p=>p.type==='socket').map(p=>p.id);if(hot.length)el('p',andList(hot)+(hot.length===1?': full hot outlet.':': full hot outlets.')+' Nothing to choose.');
 chips(loads.filter(p=>p.type!=='socket'&&!isSwitchedOutlet(p)),p=>b.requirements[p.id]==='always',p=>p.id,(p,yes)=>write(always=>{if(yes)return always.delete(p.id);always.add(p.id);for(const g of groupEdit)g.loads=g.loads.filter(id=>id!==p.id)}));
 const need=loads.filter(p=>isSwitchedOutlet(p)&&!b.requirements[p.id]).map(p=>p.id);if(need.length)el('p',andList(need)+(need.length===1?' needs its switch. Add it':' need their switch. Add each')+' to a switch group above.',body,'amber');
 const open=loads.filter(p=>!b.requirements[p.id]&&!isSwitchedOutlet(p)).map(p=>p.id);if(open.length)el('p',andList(open)+(open.length===1?' has':' have')+' no control yet. Add '+(open.length===1?'it':'each')+' to a group, or tap it here to keep it always on.',body,'amber');
 const pick=(list,map,value)=>chips(list,p=>b[map]?.[p.id]===value,p=>p.id,(p,yes)=>{edit(()=>{b.setup='own';b[map]={...b[map]};if(yes)delete b[map][p.id];else b[map][p.id]=value});again()});
 const gfcis=b.parts.filter(p=>p.type==='gfci'),cuts=b.parts.filter(p=>p.type==='disconnect'),whole=b.setup==='auto'?setupText(b):[];
 if(whole.length){el('h3',gfcis.length&&cuts.length?'GFCI and disconnect':gfcis.length?'GFCI protection':'Disconnect');el('p','Whole board: '+whole.join('. ')+'.');btn('Choose the parts myself',()=>{edit(()=>b.setup='own');again()})}
 else wholeButton(body,again);
 const guard=whole.length?[]:loads.filter(p=>p.type!=='gfci');if(guard.length){el('h3','Needs GFCI protection');pick(guard,'gfci',true);if(!b.parts.some(p=>p.type==='gfci'))el('p','There is no GFCI receptacle on the wall yet. The solver can suggest one.')}
 for(const d of whole.length?[]:cuts){el('h3',d.id+' shuts off');
  // Linked alarms go on and off together, so they share one button.
  chips([...loads,...(cuts.length>1?alarms.slice(0,1):[])],p=>(isAlarm(p)?alarms:[p]).some(q=>b.cutoffs?.[q.id]===d.id),p=>isAlarm(p)?'Smoke alarm'+(alarms.length>1?'s':'')+' · '+andList(alarms.map(q=>q.id)):p.id,(p,yes)=>{edit(()=>{b.setup='own';b.cutoffs={...b.cutoffs};for(const q of isAlarm(p)?alarms:[p])if(yes)delete b.cutoffs[q.id];else b.cutoffs[q.id]=d.id});again()})}
 if(cuts.length===1&&alarms.length){el('h3','Smoke alarms');el('p',smokeAsk(cuts[0].id),body,smokesOpen(b)?'amber':'');smokeButtons(cuts[0].id,body,again)}
 el('h3','Wire it with');methodButtons(body,again);
 listRow('Circuits and rules',(rulesOf(b).auto?'Automatic lab power':circuitVA(b)+' VA per circuit')+', box fill and circuit choices',ICON.gear,circuitRules);
 el('p',b.routes.length?'The solver keeps the cables you have and shows every change before anything moves.':(methodOf(b)==='bx'?bxNote+' The solver':'The solver uses 14/2 and 14/3 Romex. It')+' brings power from the panel once per circuit, then shares it between boxes that have constant hot and neutral.');
 btn('Generate solution',generate,body,'gold');
 btn('Optimize for shop',optimizeShop);
 if(b.routes.length)btn('Start over with a fresh layout',()=>{const fresh=()=>{preview=solve(b);showPreview(1)};if(!askSmokes(fresh))fresh()});
 [body.scrollTop,sheet.scrollTop]=at
}
let planRun=0;
// A wired wall gets a plan of changes. An empty one gets a whole layout, shown a cable at a time.
function generate(){
 if(askSmokes(generate))return;
 if(!b.routes.length&&!diagnose(b).length){preview=solve(b);return showPreview(1)}
 dialog('Checking your wall');el('p','Reading the wiring and testing every switch position…').setAttribute('role','status');
 const run=++planRun;setTimeout(()=>{if(run!==planRun||!sheet.open||$('title').textContent!=='Checking your wall')return;try{showPlan(planWork(b),0)}catch(e){requirements();tell(e.message)}},60)
}
// One problem: what it is, why it happens, and what to do, with any choice only the student can make.
function problemCard(p,quiet){
 const card=el('div','',body,'card problem');el('strong',p.title,card);if(p.why)el('p',p.why,card);if(p.fix&&!quiet)el('p',p.fix,card);
 if(p.actions.length){const row=el('div','',card,'row');for(const a of p.actions)btn(a.label,()=>{edit(()=>a.set(b));generate()},row)}
 return card}
const section=(title,count)=>{const d=document.createElement('details'),s=document.createElement('summary');s.textContent=title+' · '+count;d.append(s);body.append(d);return d};
function showPlan(r,i){
 const p=r.plans[i];if(!p)return showProblems(r);
 dialog(i?'Another way':'Solution');const none=!p.added.length&&!p.removed.length&&!p.moved.length&&!p.swaps.length;
 el('strong',(none?'✓ ':'')+planState(p),body,'verdict '+(none?'good':p.swaps.length||p.drops.length?'amber':'good'));
 saySetup();el('p',planGoal(p.w,r.read));
 if(r.assumed.length)el('p','Kept as wired: '+r.assumed.join('. ')+'.');
 if(!none){
  const pic=el('div','',body,'planpic');pic.innerHTML=planPicture(r.old,p);
  const key=el('div','',body,'plankey');for(const [c,t,n] of [['new','New cable',p.added.length],['gone','Removed',p.removed.length],['swap','Swapped device',p.swaps.length],['land','Wires moved',p.moved.length]])if(n)el('span',t,key,c);el('span','Stays',key,'stay')}
 for(const x of r.problems)problemCard(x,p.drops.length);
 for(const d of p.drops)el('p',andList(d.loads)+' would work from '+andList(d.ids)+'. '+andList(d.left)+(d.left.length===1?' stays':' stay')+' on the wall without '+(d.left.length===1?'a job':'jobs')+'.');
 if(r.faults.length){const c=el('div','',body,'card problem');el('strong',p.moved.length||p.removed.length||p.added.length?'The plan also fixes faults in the wiring now':'Faults in the wiring now',c);for(const m of r.faults.slice(0,4))el('p',m+'.',c);if(r.faults.length>4)el('p','And '+(r.faults.length-4)+' more.',c)}
 if(!none){
  el('h3','What changes');const list=el('div','',body,'card changes'),line=(c,t)=>el('p',t,list,c),name=x=>cableKind(x)+' · '+x.a+' → '+x.z;
  for(const s of p.swaps)line('swap','Swap '+s.id+': '+KIND[s.from]+' → '+KIND[s.to]);
  for(const x of p.removed)line('gone','Remove '+name(x));for(const x of p.added)line('new','Add '+name(x));
  for(const m of p.moved)line('land','Move '+some(m.ends.length,'wire')+' inside '+m.id);if(p.circuits)line('new','Use '+some(p.circuits,'more breaker')+' at the panel');
  if(p.kept.length){const d=section('Stays as it is',some(p.kept.length,'cable'));el('p',p.kept.map(name).join(', ')+'.',d)}
 }
 el('p','✓ Tested in '+p.test.tested+' switch positions'+(p.test.every?', every one there is':', each group against the others on and off')+'. Shorts, grounds, neutrals, polarity, GFCI trips, circuit load and box space all pass.',body,'good');
 for(const t of protection(p.w,p.test))el('p',t);
 if(!none){btn('Apply these changes',()=>applyPlan(r,p),body,'gold');btn('Show me step by step',()=>showSteps(r,i))}
 if(r.plans.length>1){el('h3','Other ways');r.plans.forEach((q,n)=>{if(n!==i)listRow(q.drops.length?'Leave out '+andList(q.drops.flatMap(d=>d.left)):q.swaps.length?'Swap '+andList(q.swaps.map(s=>s.id)):planState(q),'Add '+q.added.length+', remove '+q.removed.length+', keep '+some(q.kept.length,'cable'),n?ICON.flip:ICON.bulb,()=>showPlan(r,n))})}
 if(r.problems.length||p.swaps.length)btn('Change my groups',()=>requirements());
 btn(none?'Close':'Cancel and keep my wall',()=>sheet.close());
 el('p','A pass here means the simulated circuit works. It is not a code inspection.')
}
function showProblems(r){
 dialog('Before it can be solved');el('strong',r.problems.length===1?'One thing to settle':capital(some(r.problems.length,'thing'))+' to settle',body,'verdict amber');saySetup();
 for(const x of r.problems)problemCard(x);
 if(r.faults.length){const c=el('div','',body,'card problem');el('strong','Faults in the wiring now',c);for(const m of r.faults.slice(0,4))el('p',m+'.',c)}
 btn('Change my groups',()=>requirements(),body,'gold');btn('Close',()=>sheet.close())
}
function showSteps(r,i){
 dialog('Step by step');el('p','Do these by hand to practice, or go back and apply them all at once. Your wall has not changed yet.');
 const list=el('ol','',body,'steps');for(const s of planSteps(r.old,r.plans[i]))el('li',s,list);btn('Back to the solution',()=>showPlan(r,i),body,'gold')
}
// Puts the plan on the wall as one change, so one undo brings the old wall back.
function applyPlan(r,p){
 if(JSON.stringify([b.parts.map(q=>[q.id,q.type,q.x,q.y]),b.routes])!==JSON.stringify([r.old.parts.map(q=>[q.id,q.type,q.x,q.y]),r.old.routes]))throw Error('The wall has changed since this plan was made. Generate it again.');
 const w=clone(p.w);edit(()=>{for(const q of w.parts)if(isSwitch(q)){const now=partOf(b,q.id);q.on=now.on;if(now.level)q.level=now.level}Object.assign(b,{parts:w.parts,routes:w.routes,requirements:w.requirements,power:false,tripped:false,breakerOpen:false});for(const k of ['gfci','cutoffs','circuits'])if(w[k])b[k]=w[k]});
 sheet.close();msg('Done. Power is off. Turn it on and try the switches, or tap Undo to go back.')
}
// The wall after the plan, with what is new, gone and swapped marked on it.
function planPicture(old,p){
 const w=clone(p.w);w.routes.push(...clone(p.removed));for(const q of w.parts)if(old.routes.length&&splicesOf(q).length)q.open=false;
 const gone=new Set(p.removed.map(r=>r.id)),fresh=new Set(p.added.map(r=>r.id)),runs=cableRuns(w),ring=(id,c)=>{const q=partOf(w,id),o=outline(q);return `<rect x="${q.x-o.w-9}" y="${q.y-o.h-9}" width="${2*o.w+18}" height="${2*o.h+18}" rx="10" class="${c}"/>`};
 const marks=w.routes.filter(r=>gone.has(r.id)||fresh.has(r.id)).map(r=>{const pts=runs.get(r.id).points;return `<path d="${runPath(pts)}" class="${gone.has(r.id)?'gone':'new'}"/>`}).join('');
 const shown=clone(w);shown.routes=w.routes.filter(r=>!gone.has(r.id));
 return `<svg viewBox="0 0 ${w.width} ${w.height}" role="img" aria-label="${p.added.length} new cables, ${p.removed.length} removed, ${p.swaps.length} devices swapped"><g>${renderWall(shown,'Physical wall','')}</g><g class="planmarks">${marks}${p.moved.map(m=>ring(m.id,'land')).join('')}${p.swaps.map(s=>ring(s.id,'swap')).join('')}</g></svg>`
}
// Carl's shop rules: no run passes beside a box it could go through, no cables cross or lie on each other,
// and one cable per knockout. The shop plan keeps every connection and reroutes the cables to keep those rules.
let shopRun=0;
function optimizeShop(){
 if(!b.parts.some(p=>p.type==='panel'))return tell('Add a panel first. The shop plan starts at the panel.');
 if(askSmokes(optimizeShop))return;
 dialog('Checking for Carl\'s shop');el('p','Trying runs through nearby boxes, one cable per knockout, with no crossings… A big wall can take a few seconds.').setAttribute('role','status');
 const run=++shopRun;setTimeout(()=>{if(run!==shopRun||!sheet.open||$('title').textContent!=='Checking for Carl\'s shop')return;try{showShop(shopWork(b))}catch(e){sheet.close();tell(e.message)}},60)
}
// The shop plan lined up with the wall, so the same cables keep their names, and what changes is listed.
function shopWork(b){
 const old=clone(b);soleControl(old);const r=shopPlan(old),w=r.w;if(!r.same)alignPlan(old,w);
 const d=compareWalls(old,w),rerouted=r.same?[]:reroutedIn(old,d.kept);
 return {old,shop:r,plan:{w,drops:[],test:validate(w),...d,rerouted},now:old.routes.length?shopCheck(old):[]}
}
function showShop(r){
 const {shop,plan:p,now}=r,w=p.w,left=shop.problems,caps=q=>q.parts.reduce((n,x)=>n+splicesOf(x).filter(s=>!s.spare).length,0);
 const capped=w.parts.filter(x=>splicesOf(x).some(s=>!s.spare)).length;
 dialog(r.review?'A better version':'Carl\'s shop');
 el('strong',shop.same?(left.length?'No better layout found':'✓ Your runs already follow Carl\'s shop rules'):left.length?'Closest plan: '+some(left.length,'rule')+' still broken':'✓ Follows Carl\'s shop rules',body,'verdict '+(left.length?'amber':'good'));
 saySetup();el('p','Shop rules: a cable never runs past a box it could go through, cables never cross or lie on each other, and each knockout takes one cable.');
 if(!r.review){methodButtons(body,optimizeShop);if(w.routes.some(x=>x.bx))el('p',bxNote);
 const src=w.parts.find(x=>x.type==='panel'),near=shopBoxes(w).filter(x=>canFeed(x)&&(x.id===b.feed||!inTheWay(w,src,x,14,true).length));
 if(near.length)select('Panel feeds first',[['','Shortest, picked for you'],...near.map(x=>[x.id,x.id+' · '+names[x.type]])],b.feed||'',v=>{edit(()=>{if(v)b.feed=v;else delete b.feed});optimizeShop()})}
 if(now.length&&!shop.same)el('p','Your runs now break '+some(now.length,'rule')+'. This plan '+(left.length?'brings that down to '+inWords(left.length)+'.':'keeps them all.'));
 if(shop.same&&left.length)el('p','Every plan tried broke more rules than your runs do now, so your wall stays as it is. Here is what stops it, and what would fix it.');
 const pic=el('div','',body,'planpic');pic.innerHTML=shopPicture(r);
 if(!shop.same){const key=el('div','',body,'plankey');for(const [c,t,n] of [['new','New cable',p.added.length],['gone','Removed',p.removed.length],['land','Rerouted',p.rerouted.length]])if(n)el('span',t,key,c);if(left.length)el('span','Rule broken',key,'gone');el('span','Stays',key,'stay')
  const was=n=>r.old.routes.length?' (was '+inWords(n)+')':'';el('p',some(w.routes.length,'cable')+was(r.old.routes.length)+', '+some(caps(w),'wire cap')+was(caps(r.old))+' in '+some(capped,'box','boxes')+'.')}
 left.slice(0,8).forEach((x,i)=>{const card=el('div','',body,'card problem');el('strong',(i+1)+'. '+x.text,card);el('p',x.fix,card)});
 if(left.length>8)el('p','And '+(left.length-8)+' more of the same kind.');
 if(left.some(x=>/box fill/.test(x.fix))){const s=rulesOf(w);el('p','Box fill counts '+s.gangBox+' cubic inch device boxes and '+s.octagonBox+' cubic inch octagon boxes. If Carl\'s boxes are deeper, set their size and try again.');listRow('Circuits and rules','Box sizes and circuit choices',ICON.gear,circuitRules)}
 if(!shop.same){
  el('h3','What changes');const list=el('div','',body,'card changes'),line=(c,t)=>el('p',t,list,c),name=x=>cableKind(x)+' · '+x.a+' → '+x.z;
  for(const x of p.removed)line('gone','Remove '+name(x));for(const x of p.added)line('new','Add '+name(x));for(const x of p.rerouted)line('land','Reroute '+name(x));
  for(const m of p.moved)line('land','Move '+some(m.ends.length,'wire')+' inside '+m.id);
  if(p.kept.length-p.rerouted.length>0){const d=section('Stays as it is',some(p.kept.length-p.rerouted.length,'cable'));el('p',p.kept.filter(x=>!p.rerouted.includes(x)).map(name).join(', ')+'.',d)}
  el('p',p.test.pass?'✓ Tested in '+p.test.tested+' switch positions. Every light and receptacle still works the same way.':'This plan does not pass the circuit test yet. Use it as a guide only.',body,p.test.pass?'good':'amber');
  btn(r.review?'Apply the better version':'Apply shop plan',()=>applyPlan({old:r.old},p),body,'gold');btn('Show me step by step',()=>{dialog('Step by step');el('p','Do these by hand to practice. Your wall has not changed yet.');const ol=el('ol','',body,'steps');for(const s of shopSteps(r.old,p))el('li',s,ol);btn(r.review?'Back to the better version':'Back to the shop plan',()=>showShop(r),body,'gold')})}
 if(r.review)btn('Back to the check',()=>showReview(r.review,r.old));else if(shop.same&&!left.length&&canReview()){el('p','This looks at how the cables run. Check my build also looks at wire colors, and for a way to use less.');btn('Check my build',reviewWall,body,'gold')}
 btn(shop.same||!(p.added.length||p.removed.length||p.rerouted.length)?'Close':'Cancel and keep my wall',()=>sheet.close());
 el('p','Shop rules as you described them. A pass here is not a code inspection.')
}
function shopSteps(old,p){const out=planSteps(old,p);out.splice(out.length-1,0,...p.rerouted.map(x=>'Reroute the '+cableKind(x)+' from '+x.a+' to '+x.z+' along the path shown, in its own knockout at each end.'));return out}
// The shop plan on the wall, with new and rerouted cables marked and each broken rule numbered where it happens.
function shopPicture(r){
 const {plan:p,shop}=r,w=p.w,show=shop.same?w:{...p,removed:p.removed};let svg=planPicture(r.old,shop.same?{...p,added:[],removed:[],moved:[],swaps:[]}:show);
 const runs=cableRuns(w),moved=p.rerouted.map(x=>`<path d="${runPath(runs.get(x.id).points)}" class="land"/>`).join('');
 const dots=shop.problems.slice(0,8).map((x,i)=>x.at?`<g class="shopmark"><circle cx="${x.at[0]}" cy="${x.at[1]}" r="15"/><text x="${x.at[0]}" y="${x.at[1]+5}">${i+1}</text></g>`:'').join('');
 return svg.replace('</g></svg>',moved+dots+'</g></svg>')
}
// --- Check my build: what to fix, what is good practice, and what could be cleaner. Each one gives a hint first, and the
// answer only when it is asked for.
const canReview=()=>b.routes.length>0&&!b.exercise&&!b.mode;
let reviewRun=0;
function reviewWall(){
 if(!b.routes.length)return tell('Run some cables first. Check my build looks at the wiring.');
 if(askSmokes(reviewWall))return;
 dialog('Checking your build');el('p','Testing every switch position, following each hot and neutral, and looking for a better layout… A big wall can take a few seconds.').setAttribute('role','status');
 const run=++reviewRun;setTimeout(()=>{if(run!==reviewRun||!sheet.open||$('title').textContent!=='Checking your build')return;const old=clone(b);soleControl(old);try{showReview(reviewBuild(old),old)}catch(e){sheet.close();tell(e.message)}},60)
}
const REVIEW_PARTS=[['must','Must fix','It breaks a rule of Carl\'s shop.'],['habit','Good trade habits','Normal practice on a job. These do not fail your board. Ask your instructor how strictly they count.'],['clean','Could be cleaner','It works as it is. This would take less, or look neater.'],['ask','Worth asking about','Nothing you did wrong. No better way was found here.']];
function showReview(r,old){
 dialog('Check my build');saySetup();
 if(!r.test.pass){
  el('strong','Get it working first',body,'verdict amber');el('p','Once it passes the test, come back and this will look for ways to make it better.');
  const list=[...plainFaults(r.test.errors),...r.test.limits.map(x=>'Unsupported · '+x)];for(const m of list.slice(0,6))el('div',m,body,'card');if(list.length>6)el('p','And '+(list.length-6)+' more.');
  btn('Show me how to fix it',()=>{requirements();generate()},body,'gold');return btn('Close',()=>sheet.close())}
 const count=l=>r.findings.filter(x=>x.level===l).length,must=count('must'),rest=count('habit')+count('clean');
 el('strong',must?'It works. '+capital(some(must,'thing'))+' to fix':rest?'✓ It works. '+capital(some(rest,'way'))+' to make it better':'✓ I couldn\'t find anything to improve',body,'verdict '+(must?'amber':'good'));
 if(!must&&!rest)el('p','That covers what this check knows how to look for. Your instructor may still see something it can\'t.');
 for(const [level,title,help] of REVIEW_PARTS){const list=r.findings.filter(x=>x.level===level);if(!list.length)continue;el('h3',title);el('p',help);list.slice(0,8).forEach(x=>findingCard(x,old));if(list.length>8)el('p','And '+(list.length-8)+' more of the same kind.')}
 if(r.better)btn('Show me a better version',()=>showShop({old,shop:{w:r.better.w,problems:shopCheck(r.better.w).map(x=>({...x,...shopAdvice(r.better.w,x)})),same:false},plan:r.better,now:shopCheck(old),review:r}),body,rest||must?'gold':'');
 el('h3','What you did well');const card=el('div','',body,'card');for(const g of r.good)el('p','✓ '+g,card,'good');
 for(const n of r.notes)el('p',n);
 btn('Close',()=>sheet.close());el('p','This checks the simulated board. It is not a code inspection.')
}
function findingCard(x,old){
 const card=el('div','',body,'card problem finding');el('strong',x.title,card);el('p',x.hint,card);const row=el('div','',card,'row'),more=el('div','',card,'answer');more.hidden=true;
 if(x.routes.length||x.parts.length){const see=btn('Show me where',()=>{const on=card.querySelector('.planpic');if(on){on.remove();card.querySelector('.plankey')?.remove();see.textContent='Show me where';return}
   see.textContent='Hide the picture';const pic=document.createElement('div');pic.className='planpic';pic.innerHTML=findingPicture(old,x);row.before(pic);
   if(x.hot){const key=document.createElement('div');key.className='plankey';for(const [c,t,n] of [['hotway','Hot to ',x.hot.length],['backway','Neutral from ',x.back.length]])if(n)el('span',t+x.parts[0],key,c);row.before(key)}},row)}
 const tell=btn(x.level==='ask'?'Tell me more':'Show the fix',()=>{more.hidden=!more.hidden;tell.textContent=more.hidden?(x.level==='ask'?'Tell me more':'Show the fix'):'Hide';tell.setAttribute('aria-expanded',!more.hidden)},row);tell.setAttribute('aria-expanded',false);
 el('p',x.fix,more);el('p','Why: '+x.why,more);return card
}
// The wall with only this finding lit. A split path shows where the hot goes and where the neutral goes.
function findingPicture(w,x){
 const runs=cableRuns(w),shown=clone(w);for(const p of shown.parts)if(splicesOf(p).length)p.open=false;
 const lines=[...new Set(x.routes)].filter(id=>runs.has(id)).map(id=>`<path d="${runPath(runs.get(id).points)}" class="${x.back?.includes(id)?'backway':x.hot?'hotway':'lit'}"/>`).join('');
 const rings=x.parts.map(id=>{const q=partOf(w,id);if(!q)return '';const o=outline(q);return `<rect x="${q.x-o.w-9}" y="${q.y-o.h-9}" width="${2*o.w+18}" height="${2*o.h+18}" rx="10" class="lit"/>`}).join('');
 // Empty wall around the board is left out, so the cables are as big as they can be on a phone.
 const xs=w.parts.map(p=>p.x),ys=w.parts.map(p=>p.y),l=Math.max(0,Math.min(...xs)-90),t=Math.max(0,Math.min(...ys)-90),wide=Math.min(w.width,Math.max(...xs)+90)-l,high=Math.min(w.height,Math.max(...ys)+90)-t;
 return `<svg viewBox="${l} ${t} ${wide} ${high}" role="img" aria-label="${esc(x.title)}"><g>${renderWall(shown,'Physical wall','')}</g><g class="planmarks">${lines}${rings}</g></svg>`
}
