// Check my build: how a board that works could be better, and a tested version of it that is.
//  must   it does not work, or it breaks one of Carl's shop rules.
//  habit  normal trade practice. Not graded here, since only the instructor knows how strictly it counts.
//  clean  the same circuit with less cable, fewer wires, fewer caps or straighter runs.
//  ask    worth a question to the instructor. No better way was found, so it does not count against the build.
// Terminals and caps joined by wire alone, with every switch left out, and which of those joins are neutral.
function wireNets(b){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},loops=[];
 for(const r of b.routes)for(const c of r.cores){if(c.color==='Green')continue;const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(!a||!z)continue;const x=find(a),y=find(z);if(x===y)loops.push({r,c});else parent.set(y,x)}
 const neutral=new Set(b.parts.flatMap(p=>postsOf(p).filter(t=>['N','LN'].includes(t)).map(t=>find(key(p.id,t)))));
 const isNeutral=(r,c)=>['a','z'].some(k=>{const n=committed(b,r,c,k);return n&&neutral.has(find(n))});
 return {find,loops,isNeutral}
}
// Follows the current out to each load and back, in every switch position. What goes out through a cable should come back
// through the same cable. Returns the loads whose hot and neutral part ways, and the cables where that happens.
function splitPaths(b){
 const src=b.parts.find(p=>p.type==='panel'),links=wiresOf(b).links.filter(x=>x[3].color!=='Green'),found=new Map();if(!src)return [];
 const fixed=new Map(),link=(map,a,z,r,d)=>map.set(a,[...(map.get(a)||[]),{to:z,r,d}]);for(const [a,z,r] of links){link(fixed,a,z,r,1);link(fixed,z,a,r,-1)}
 const ready=Object.fromEntries(b.parts.filter(p=>['gfci','disconnect'].includes(p.type)).map(p=>[p.id,true]));
 for(const s of switchStates(b,b.parts.filter(isSwitch)).list){
  const joins=new Map();for(const p of b.parts)for(const [x,y] of contacts(p,{...ready,...s}[p.id]??p.on)){link(joins,key(p.id,x),key(p.id,y),null,0);link(joins,key(p.id,y),key(p.id,x),null,0)}
  const reach=from=>{const prev=new Map([[from,null]]),list=[from];for(const n of list)for(const e of [...(joins.get(n)||[]),...(fixed.get(n)||[])])if(!prev.has(e.to)){prev.set(e.to,{...e,from:n});list.push(e.to)}return prev};
  const walk=(prev,to)=>{const out=[];for(let e=prev.get(to);e;e=prev.get(e.from))if(e.r)out.unshift(e);return out};
  const hots=hotsOf(src).map(t=>reach(key(src.id,t))),back=reach(key(src.id,'N'));
  for(const p of b.parts.filter(isLoad))for(const t of p.type==='halfhot'?['S','L']:['L']){
   const hot=hots.find(h=>h.has(key(p.id,t)));if(!hot||!back.has(key(p.id,'N')))continue;
   const out=walk(hot,key(p.id,t)),home=walk(back,key(p.id,'N')),sum=new Map();
   for(const [list,sign] of [[out,1],[home,-1]])for(const e of list)sum.set(e.r,(sum.get(e.r)||0)+sign*e.d);
   const odd=new Set([...sum].filter(([,n])=>n).map(([r])=>r));if(!odd.size)continue;
   const homeOnly=home.filter((e,i)=>odd.has(e.r)&&home.findLastIndex(x=>x.r===e.r)===i),returns=new Set(homeOnly.map(e=>e.r)),was=found.get(p.id);if(was&&was.size>=odd.size)continue;
   found.set(p.id,{id:p.id,size:odd.size,hot:out.filter((e,i)=>odd.has(e.r)&&!returns.has(e.r)&&out.findIndex(x=>x.r===e.r)===i),back:homeOnly})}}
 return [...found.values()].sort((x,y)=>y.size-x.size)
}
// The boxes a stretch of cable goes through, in order.
function pathText(list){const out=[];for(const {r,d} of list){const [from,to]=d>0?[r.a,r.z]:[r.z,r.a];if(out.at(-1)?.at(-1)!==from)out.push([from]);out.at(-1).push(to)}return out.map(x=>x.join(' → ')).join(', then ')}
// Neutrals on a wire that is not white. When the cable has a white doing another job, the two can simply trade places.
const oddNeutrals=(b,nets=wireNets(b))=>b.routes.flatMap(r=>{const on=r.cores.filter(c=>c.color!=='Green'&&nets.isNeutral(r,c)),white=r.cores.find(c=>c.color==='White');return on.filter(c=>c.color!=='White').map(c=>({r,c,white,swap:!!white&&!on.includes(white)}))});
function whiteNeutrals(b){for(const {r,c,white,swap} of oddNeutrals(b))if(swap&&b.routes.includes(r)&&c.color!=='White'){[c.a,white.a]=[white.a,c.a];[c.z,white.z]=[white.z,c.z]}return b}
// A white wire at work as a hot that is not a traveler. The game marks travelers with tape by itself, but not these.
function whiteHots(b,nets=wireNets(b)){const taped=tapedWhites(b);return b.routes.filter(r=>r.cores.some(c=>c.color==='White'&&committed(b,r,c,'a')&&committed(b,r,c,'z')&&!isSpare(b,r,c)&&!taped.has(r.id+':'+c.id)&&!nets.isNeutral(r,c)))}
// Two boxes that are nearly, but not quite, in line, so the cable between them has to step over.
function nearlyInLine(b,runs=cableRuns(b)){return b.routes.map(r=>{const pts=runs.get(r.id)?.points||[],a=partOf(b,r.a),z=partOf(b,r.z);if(pts.length<4||[a,z].some(p=>p.type==='panel'))return null;
 const dx=Math.abs(a.x-z.x),dy=Math.abs(a.y-z.y),off=Math.min(dx,dy);return off>0&&off<=25&&Math.max(dx,dy)>off*3?{r,flat:dy<dx}:null}).filter(Boolean)}
// How much there is on a wall.
function buildSize(w){const runs=cableRuns(w);return {cables:w.routes.length,spares:wallSpares(w),wires:w.routes.reduce((n,r)=>n+r.cores.length,0),caps:w.parts.reduce((n,p)=>n+splicesOf(p).filter(s=>!s.spare).length,0),bends:[...runs.values()].reduce((n,r)=>n+Math.max(0,r.points.length-2),0)}}
const SIZE_NAMES={cables:['cable'],spares:['unused wire'],wires:['wire inside the cables','wires inside the cables'],caps:['wire cap'],bends:['bend']};
// Whole walls are compared in this order, so a shorter job never wins by breaking a rule or a habit.
function buildScore(w){const t=validate(w),nets=wireNets(w),z=buildSize(w);return [t.pass?0:1,checkRules(w,t.circuits).length,shopCheck(w).length,new Set(splitPaths(w).flatMap(x=>[...x.hot,...x.back].map(e=>e.r))).size,oddNeutrals(w,nets).length,nets.loops.length,z.cables+2*z.spares,z.wires,z.caps,z.bends]}
const scoreLess=(x,y)=>{const i=x.findIndex((v,i)=>v!==y[i]);return i>=0&&x[i]<y[i]};
// Saving nothing but bends is worth it only when it takes less new cable than the bends it saves.
const worthIt=(x,y)=>x.score.slice(0,-1).some((v,i)=>v!==y.score[i])||compareWalls(x.w,y.w).added.length<x.score.at(-1)-y.score.at(-1);
// Lines a shop plan up with the wall it came from, so cables that stay keep their names and landings.
// Reconcile keeps old bends for a matched cable; the shop path is the point, so it goes back on, turned if the cable was.
function alignPlan(old,w){
 // The path rides on the cable itself, since reconcile can hand back fresh copies of the cables.
 for(const x of w.routes)x.path={a:x.a,bends:x.bends,ka:x.ka,kz:x.kz};reconcile(old,w);
 for(const x of w.routes){const s=x.path,turn=s.a!==x.a;delete x.path;x.bends=turn?[...s.bends].reverse():s.bends;const [ka,kz]=turn?[s.kz,s.ka]:[s.ka,s.kz];for(const [k,v] of [['ka',ka],['kz',kz]])if(v)x[k]=v;else delete x[k];x.lock=true}
 return w
}
function reroutedIn(old,kept){const key=x=>JSON.stringify([x.a,x.z,x.bends,x.ka,x.kz]),before=new Map(old.routes.map(x=>[x.id,key(x)]));return kept.filter(x=>before.get(x.id)!==key(x))}
// The best version of this wall that could be found, or null. It starts from the wall itself with its neutrals moved to
// white, then tries whole layouts. A layout has to beat that to be offered, so nothing is moved for no gain.
function betterBuild(b,budget=8000){
 const old=clone(b),mine=buildScore(old),mixed=old.routes.some(r=>r.bx)&&old.routes.some(r=>!r.bx);if(mine[0])return null;
 let best={w:whiteNeutrals(clone(old))};best.score=buildScore(best.w);if(!scoreLess(best.score,mine))best={w:old,score:mine};
 if(!mixed&&!old.parts.some(p=>p.type==='splice')){
  const design=clone(old);design.method=old.routes[0]?.bx?'bx':'romex';
  for(const [make,share] of [[()=>design,.7],[()=>solve({...clone(design),routes:[],parts:clone(design.parts).map(p=>{delete p.splices;return p.type==='jbox'?{...p,splices:[]}:p})}),.3]])try{
   const w=shopTry(make(),performance.now(),budget*share).w;Object.assign(w,{id:b.id,name:b.name,power:false,tripped:false,breakerOpen:false});if(old.method)w.method=old.method;
   const tidy=whiteNeutrals(alignPlan(old,w)),score=buildScore(tidy);if(scoreLess(score,best.score)&&worthIt(best,{w:tidy,score}))best={w:tidy,score}}catch{}}
 if(best.w===old)return null;
 const d=compareWalls(old,best.w);return {w:best.w,drops:[],test:validate(best.w),...d,rerouted:reroutedIn(old,d.kept)}
}
// What a plan does to the runs, box to box, in words. A run that only changes size is said as one change.
function planWords(p){
 const pair=r=>[r.a,r.z].sort().join('|'),gone=[...p.removed],out=[],size=r=>cableKind(r);
 for(const r of p.added){const i=gone.findIndex(g=>pair(g)===pair(r));if(i<0)out.push('Add '+size(r)+' from '+r.a+' to '+r.z);else out.push('Change '+r.a+' → '+r.z+' from '+size(gone.splice(i,1)[0])+' to '+size(r))}
 return [...out.filter(x=>x.startsWith('Add')),...gone.map(r=>'Remove '+size(r)+' from '+r.a+' to '+r.z),...out.filter(x=>!x.startsWith('Add'))]
}
// Everything worth saying about a build that works. `hint` gives the student something to look for. `fix` is the answer.
function reviewBuild(b,better=betterBuild(b)){
 const test=validate(b),nets=wireNets(b),runs=cableRuns(b),out=[],name=r=>r.a+' → '+r.z,say=x=>out.push({routes:[],parts:[],...x,title:capital(x.title)});
 for(const x of shopCheck(b,runs))say({level:'must',code:x.code,title:x.text,hint:'This breaks one of Carl\'s shop rules. What could the cable do instead?',why:'He looks at the runs once the board works.',fix:shopAdvice(b,x).fix,routes:x.routes,parts:x.parts});
 for(const r of b.routes)if(!CABLES[cableKind(r)])say({level:'must',code:'whole',title:name(r)+' is not a whole Romex or BX cable',hint:'Count the wires in this cable. Which one is missing or extra?',why:'Shop boards are wired with whole cables.',fix:'Take it out and run a whole cable there.',routes:[r.id]});
 for(const m of checkRules(b,test.circuits))say({level:'must',code:'rule',title:m,hint:'Look at what is set in Circuits and rules.',why:'You turned this limit on for this board.',fix:'Move wires or loads until it is under the limit, or change the limit.',parts:b.parts.filter(p=>p.id===m.split(' · ')[0]).map(p=>p.id)});
 if(!test.pass)return {test,findings:out,good:[],notes:[],better:null};
 const split=splitPaths(b),odd=oddNeutrals(b,nets),hot=whiteHots(b,nets),steps=better?planWords(better):[],cured=better&&!splitPaths(better.w).length,mend=cured?steps.filter(x=>!x.startsWith('Change')):[],notes=[];
 if(split.length){const x=split[0],ids=split.map(s=>s.id);
  // The hot can go around in a ring and end where it began, with no neutral beside it.
  const ring=!x.back.length,way=x.hot.length?pathText(x.hot):'',home=x.back.length?pathText([...x.back].reverse().map(e=>({r:e.r,d:-e.d}))):'';
  // With no layout found that avoids it, this is something to ask about, not something the student did wrong.
  say({level:cured?'habit':'ask',code:'split',title:some(ids.length,'part')+(ids.length===1?' has its hot and neutral':' have their hot and neutral')+' in different cables',hint:'Follow the hot to '+x.id+' from the panel, then follow its neutral back. Do they go through the same cables?',why:'Current going out and coming back in one cable cancels out. Split up, it can heat metal boxes and armor'+(b.routes.some(r=>r.bx)?', which matters most in BX':'')+'.',
   fix:'For '+x.id+(way?', the hot goes '+way:'')+(ring?' with no neutral beside it':(way?', but':',')+' the neutral comes back '+home)+'.'+(ids.length>1?' The same goes for '+andList(ids.slice(1))+'.':'')+(cured?' Keep both in one cable the whole way.'+(mend.length&&mend.length<5?'\nOne way to do it:\n'+mend.join('.\n')+'.':' The better version shows one way.'):'\nNo layout tried here avoids it, and avoiding it can take more cable. Ask your instructor whether it matters on this board.'),hot:x.hot.map(e=>e.r.id),back:x.back.map(e=>e.r.id),routes:[...x.hot,...x.back].map(e=>e.r.id),parts:[x.id]})}
 if(odd.length){const swap=odd.filter(x=>x.swap),two=odd.filter(x=>!x.swap&&x.white),none=odd.filter(x=>!x.white),rs=[...new Set(odd.map(x=>x.r))];
  say({level:'habit',code:'neutral',title:some(rs.length,'cable')+(rs.length===1?' has a neutral':' have a neutral')+' that is not white',hint:'Open the boxes at the ends of the lit '+(rs.length===1?'cable':'cables')+'. Which color is landed on the neutral?',why:'White means neutral to the next person who opens the box. Another color there looks like a hot.',
   fix:[...swap.map(x=>name(x.r)+': swap the white and the '+x.c.color.toLowerCase()+' at both ends, so white is the neutral.'),...two.map(x=>name(x.r)+': this cable carries two neutrals, white and '+x.c.color.toLowerCase()+'. Send one of them through another cable.'),...none.map(x=>name(x.r)+': use a cable with a white wire for this neutral.')].join('\n'),routes:rs.map(r=>r.id)})}
 if(hot.length)say({level:'habit',code:'whitehot',title:some(hot.length,'white wire')+(hot.length===1?' is':' are')+' working as a hot',hint:'Which wire in the lit '+(hot.length===1?'cable':'cables')+' is live, but looks like a neutral?',why:'A white that is not a neutral should be marked, or the next person may take it for one.',fix:hot.map(name).join(', ')+': wrap black tape on the white at both ends, or give that job to a black or red wire.',routes:hot.map(r=>r.id)});
 if(nets.loops.length){const rs=[...new Set(nets.loops.map(x=>x.r))];say({level:'habit',code:'loop',title:'The same wire reaches a box two ways',hint:'Start at the lit cable and follow one color all the way around. Do you end up where you started?',why:'A loop is wire you do not need, and it makes a fault harder to find.',fix:'Open the loop at '+andList(rs.map(name))+': cap off or take out the '+andList([...new Set(nets.loops.map(x=>x.c.color.toLowerCase()))])+' there. Test again afterward.',routes:rs.map(r=>r.id)})}
 const now=buildSize(b),then=better&&buildSize(better.w),less=then?Object.keys(now).filter(k=>then[k]<now[k]):[],more=then?Object.keys(now).filter(k=>then[k]>now[k]):[],line=nearlyInLine(b,runs);
 if(then&&less.length&&scoreLess(Object.values({...then,cables:then.cables+2*then.spares}),Object.values({...now,cables:now.cables+2*now.spares}))){
  const words=(ks,how='fewer ')=>andList(ks.map(k=>{const n=Math.abs(now[k]-then[k]),[one,many=one+'s']=SIZE_NAMES[k];return inWords(n)+' '+how+(n===1?one:many)}));
  say({level:'clean',code:'size',title:'It can be wired with '+words(less),hint:less.join()==='bends'?'Look for a cable that turns. Could it leave from another box and run straight?':'Look for a box where wires only pass through. Could they take a shorter way?',why:'Less cable and fewer caps means less to go wrong, and less to check.'+(more.length?' It does take '+words(more,'more ')+'.':''),fix:steps.length?steps.join('.\n')+'.':'Move the wires as the better version shows.',routes:better.removed.map(r=>r.id)})}
 for(const {r,flat} of line)if(!better||better.w.routes.some(x=>[x.a,x.z].sort().join()===[r.a,r.z].sort().join()))say({level:'clean',code:'line',title:r.a+' and '+r.z+' are almost in line',hint:'Why does this cable need a bend?',why:'Boxes in line let the cable run straight.',fix:'Move '+r.a+' or '+r.z+' so they sit at the same '+(flat?'height':'distance across')+', then run the cable straight.',routes:[r.id],parts:[r.a,r.z]});
 // What is already right, said only when it was checked.
 const straight=[...runs.values()].filter(r=>r.points.length<=2).length,good=['It works in '+(test.tested===1?'the one position there is':'all '+test.tested+' switch positions tested')+'.'];
 if(!out.some(x=>x.level==='must'))good.push('No shop rule is broken: runs go through boxes, nothing crosses, and each knockout has one cable.');
 if(!now.spares)good.push('No wire is left unused.');if(b.routes.length>1&&straight*2>=b.routes.length)good.push(straight+' of '+b.routes.length+' cables run perfectly straight.');
 if(!odd.length)good.push('Every neutral is white.');if(!split.length)good.push('Every hot and its neutral stay in the same cables.');
 // How crowded the boxes are. Good to know, but the box sizes are a guess, so it is not counted against the build.
 const s=rulesOf(b),tight=b.parts.map(p=>{const e=partEnds(b,p.id),g=e.filter(x=>x.c.color==='Green').length,max=boxLimit({rules:{...s,fill:true}},p);return {id:p.id,use:boxSpace(p,e.length-g,groundsAt(b,p.id,e)),max}}).filter(x=>x.use>x.max).sort((x,y)=>y.use/y.max-x.use/x.max);
 if(tight.length&&!s.fill)notes.push('Crowded boxes: '+andList(tight.slice(0,4).map(x=>x.id))+(tight.length>4?' and '+(tight.length-4)+' more':'')+'. By the usual count '+tight[0].id+' needs '+tight[0].use+' cubic inches. Use a deep box there.');
 return {test,findings:out,good,notes,better}
}
