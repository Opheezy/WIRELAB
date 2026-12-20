// Builds a solution from 14/2 and 14/3 Romex only. Power runs to each switch and on through its loads.
function solve(original){
 const b=clone(original),panels=b.parts.filter(p=>p.type==='panel');if(panels.length!==1)throw Error('Place exactly one breaker panel.');
 if(b.parts.some(p=>p.type==='splice'))throw Error('Automatic routing supports boards without custom splices.');
 const src=panels[0],boxes=b.parts.filter(p=>p.type==='jbox'),box=boxes[0];if(boxes.length>1)throw Error('Automatic routing supports one junction box.');
 b.routes=[];for(const p of b.parts)if(p.splices)p.splices=[];b.power=false;b.tripped=false;b.breakerOpen=false;if(box)box.open=false;
 const loads=b.parts.filter(p=>['socket','light'].includes(p.type)),switches=b.parts.filter(isSwitch),jobs=new Map(),used=new Set();
 for(const p of loads)if(!controlIds(b,b.requirements[p.id]))throw Error('Choose a control for '+p.id+'.');
 const ground=['G','G'],onward={Black:['L','L'],White:['N','N'],Green:ground};
 // ends: for each color, the terminal at each end. An empty white is capped in the box later.
 function run(a,z,kind,ends){const r=cable(b,a,z,[],CABLES[kind]);for(const c of r.cores)[c.a,c.z]=ends[c.color];return r}
 // A cable into the junction box. jobs decides which wires share a cap.
 function toBox(id,kind,ends){for(const c of run(id,box.id,kind,Object.fromEntries(Object.entries(ends).map(([k,[t]])=>[k,[t,'']]))).cores){const job=ends[c.color][1];jobs.set(job,[...(jobs.get(job)||[]),c])}}
 // One octagon box takes six cables here. Anything beyond that runs straight from the panel.
 const room=n=>box&&partEnds(b,box.id).filter(e=>e.c.color==='Green').length+n<=CAPS.red.max;
 const feed=(id,hot)=>{const n=isSwitch(partOf(b,id))?'':'N';if(room(1))toBox(id,'14/2',{Black:[hot,'feed'],White:[n,'neutral'],Green:['G','ground']});else run(src.id,id,'14/2',{Black:['L',hot],White:['N',n],Green:ground})};
 // Visits loads nearest first, so each run is short.
 function daisy(from,list,first){let at=partOf(b,from),next=first;for(const rest=[...list];rest.length;){rest.sort((m,n)=>Math.hypot(m.x-at.x,m.y-at.y)-Math.hypot(n.x-at.x,n.y-at.y));const p=rest.shift();if(typeof next==='function')next(p);else run(at.id,p.id,'14/2',next);next=onward;at=p}}
 const group=req=>loads.filter(p=>b.requirements[p.id]===req);
 if(box)toBox(src.id,'14/2',{Black:['L','feed'],White:['N','neutral'],Green:['G','ground']});
 daisy(room(1)?box.id:src.id,group('always'),p=>feed(p.id,'L'));
 for(const s of switches.filter(s=>s.type==='switch')){
  const mine=group(s.id);used.add(s.id);
  if(mine.length&&room(2)){toBox(s.id,'14/3',{Black:['A','feed'],Red:['B','switched '+s.id],White:['','neutral'],Green:['G','ground']});daisy(box.id,mine,p=>toBox(p.id,'14/2',{Black:['L','switched '+s.id],White:['N','neutral'],Green:['G','ground']}))}
  else{feed(s.id,'A');daisy(s.id,mine,{Black:['B','L'],White:['','N'],Green:ground})}
 }
 for(const req of new Set(loads.map(p=>b.requirements[p.id]))){
  const ids=controlIds(b,req);if(!ids.length||(ids.length===1&&partOf(b,ids[0]).type==='switch'))continue;
  if(ids.length<2)throw Error('Use two 3-way switches to control a load from two places.');
  for(const id of ids){if(used.has(id))throw Error(id+' is used by two different groups. Give each group its own switches.');used.add(id)}
  const ends=ids.filter(id=>partOf(b,id).type==='switch3'),path=[ends[0],...ids.filter(id=>partOf(b,id).type==='switch4'),ends[1]];
  feed(path[0],'C');
  for(let i=1;i<path.length;i++){const away=i===1?['T1','T2']:['B1','B2'],into=i===path.length-1?['T1','T2']:['A1','A2'];run(path[i-1],path[i],'14/3',{Black:[away[0],into[0]],Red:[away[1],into[1]],White:['',''],Green:ground})}
  daisy(path.at(-1),group(req),{Black:['C','L'],White:['','N'],Green:ground})
 }
 for(const s of switches)if(!used.has(s.id))feed(s.id,s.type==='switch3'?'C':'A1');
 for(const cores of jobs.values())if(cores.length>1)capTogether(box,cores.map(c=>({c,k:'z'})));
 // Switches have no neutral terminal. Whites passing through are capped together, and a single one is capped off.
 for(const s of switches){const whites=partEnds(b,s.id).filter(e=>e.c.color==='White');if(whites.length)capTogether(s,whites)}
 const test=validate(b);if(!test.pass)throw Error([...test.errors,...test.limits].join('\n'));b.id=uid();b.name+=' · solution';return b
}
function capTogether(p,ends){
 const cap=Object.keys(CAPS).find(k=>CAPS[k].max>=ends.length);if(!cap)throw Error(p.id+' would need '+ends.length+' wires under one cap. The largest holds '+CAPS.red.max+'.');
 p.splices??=[];const slot=p.splices.length,id='W'+(slot+1);p.splices.push({id,slot,cap,tight:true,...(ends.length===1?{spare:true}:{})});for(const e of ends)e.c[e.k]=id
}
// Junction box exercise. stage 'splice' starts with every cable routed and landed at its device.
function boxAssignment(mode,stage){
 let b=board('Light through a box',false);Object.assign(b,{width:460,height:600,mode,exercise:'junction-box'});
 add(b,'panel',80,200);const l=add(b,'light',380,200),s=add(b,'switch',230,440);b.requirements[l.id]=s.id;
 if(mode!=='Troubleshooting'&&stage!=='splice')return b;
 const name=b.name,box=add(b,'jbox',230,200);b=solve(b);b.name=name;
 if(mode==='Troubleshooting'){
  b.name='Troubleshooting · junction box';const e=partEnds(b,box.id).find(e=>e.other==='L1'&&e.c.color==='Black');e.c[e.k]='';
  b.power=true;partOf(b,'S1').on=true
 }else{partEnds(b,box.id).forEach(e=>e.c[e.k]='');partOf(b,box.id).splices=[]}
 return b
}
// A light controlled from one, two or three places: panel, switches and light in one chain.
function chainAssignment(mode,exercise){
 const ids=CHAINS[exercise],b=board(['First circuit','Light from two places','Light from three places'][ids.length-1],false);Object.assign(b,{width:460,height:600,mode,exercise});
 add(b,'panel',80,200);add(b,'light',380,200);ids.forEach((id,i)=>add(b,chainType(ids,i),ids.length===1?230:80+300*i/(ids.length-1),440));
 b.requirements.L1=ids.join('+');return b
}
function assignment(mode,exercise,stage){if(CHAINS[exercise])return chainAssignment(mode,exercise);if(exercise==='junction-box')return boxAssignment(mode,stage);let b=chainAssignment(mode,'single-pole');b.name=mode;delete b.exercise;if(mode==='Troubleshooting'){let solved=solve(b);solved.name=mode;solved.routes.at(-1).cores[0].z='';return solved}return b}

