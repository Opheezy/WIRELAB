function solve(original){
 const b=clone(original),panels=b.parts.filter(p=>p.type==='panel');if(panels.length!==1)throw Error('Place exactly one breaker panel.');
 if(b.parts.some(p=>p.type==='splice'))throw Error('Automatic routing supports boards without custom splices.');
 const src=panels[0].id;const boxes=b.parts.filter(p=>p.type==='jbox');if(boxes.length>1)throw Error('Automatic routing supports one junction box.');b.routes=[];for(const p of b.parts)if(p.splices)p.splices=[];b.power=false;b.tripped=false;b.breakerOpen=false;
 function link(a,z,pairs){let r=cable(b,a,z,[],pairs.map(p=>p[2]));r.cores.forEach((c,i)=>Object.assign(c,{a:pairs[i][0],z:pairs[i][1]}))}
 const multi=[...new Set(Object.values(b.requirements))].filter(r=>controlIds(b,r)?.some(id=>partOf(b,id).type!=='switch'));
 if(boxes.length&&multi.length)throw Error('Automatic routing with 3-way switches needs a wall without a junction box.');
 if(boxes.length)solveThroughBox(b,src,boxes[0]);else{
 for(const s of b.parts.filter(p=>p.type==='switch'))link(src,s.id,[['L','A','Black'],['G','G','Green']]);
 for(const s of b.parts.filter(p=>['switch3','switch4'].includes(p.type)))link(src,s.id,[['G','G','Green']]);
 const last={};
 for(const req of multi){const ids=controlIds(b,req);if(ids.length<2)throw Error('Use two 3-way switches to control a load from two places.');
  const ends=ids.filter(id=>partOf(b,id).type==='switch3'),path=[ends[0],...ids.filter(id=>partOf(b,id).type==='switch4'),ends[1]];
  link(src,path[0],[['L','C','Black']]);
  for(let i=1;i<path.length;i++){const out=i===1?['T1','T2']:['B1','B2'],into=i===path.length-1?['T1','T2']:['A1','A2'];link(path[i-1],path[i],[[out[0],into[0],'Black'],[out[1],into[1],'Red']])}
  last[req]=ends[1]}
 for(const p of b.parts.filter(p=>['socket','light'].includes(p.type))){let req=b.requirements[p.id];if(!controlIds(b,req))throw Error('Choose a control for '+p.id+'.');
 let pairs=[['N','N','White'],['G','G','Green']];if(req==='always')pairs.unshift(['L','L','Black']);else if(last[req])link(last[req],p.id,[['C','L','Black']]);else link(req,p.id,[['B','L','Red']]);link(src,p.id,pairs)}}
 const test=validate(b);if(!test.pass)throw Error([...test.errors,...test.limits].join('\n'));b.id=uid();b.name+=' · solution';return b
}
// One cable per device, all meeting in the box, with a separate cap for each job.
function solveThroughBox(b,src,box){
 box.splices=[];box.open=false;
 const jobs=new Map(),switches=b.parts.filter(p=>p.type==='switch'),loads=b.parts.filter(p=>['light','socket'].includes(p.type));
 function run(id,kind,far){const r=cable(b,id,box.id,[],CABLES[kind]);r.cores.forEach((c,i)=>{if(far[i][0]==='spare')capSpare(b,id,r.id+':'+c.id+':a');else c.a=far[i][0];const job=far[i][1];jobs.set(job,[...(jobs.get(job)||[]),c])})}
 run(src,'14/2',[['L','feed'],['N','neutral'],['G','ground']]);
 for(const s of switches)if(loads.some(p=>b.requirements[p.id]===s.id))run(s.id,'14/3',[['A','feed'],['B','switched '+s.id],['spare','neutral'],['G','ground']]);
  else{const r=cable(b,s.id,box.id,[],['Green']);r.cores[0].a='G';jobs.get('ground').push(r.cores[0])}
 for(const p of loads){const req=b.requirements[p.id];if(req!=='always'&&!switches.some(s=>s.id===req))throw Error('Choose a control for '+p.id+'.');run(p.id,'14/2',[['L',req==='always'?'feed':'switched '+req],['N','neutral'],['G','ground']])}
 for(const cores of jobs.values()){if(cores.length<2)continue;
  const cap=Object.keys(CAPS).find(k=>CAPS[k].max>=cores.length);if(!cap)throw Error('This wall needs '+cores.length+' wires under one cap. The largest holds '+CAPS.red.max+'.');
  const n=box.splices.length;box.splices.push({id:'W'+(n+1),slot:n,cap,tight:true});cores.forEach(c=>c.z='W'+(n+1))}
}
// Junction box exercise. stage 'splice' starts with every cable routed and landed at its device.
function boxAssignment(mode,stage){
 let b=board('Light through a junction box',false);Object.assign(b,{width:460,height:600,mode,exercise:'junction-box'});
 add(b,'panel',80,200);const l=add(b,'light',380,200),s=add(b,'switch',230,440);b.requirements[l.id]=s.id;
 if(mode!=='Troubleshooting'&&stage!=='splice')return b;
 const name=b.name,box=add(b,'jbox',230,200);b=solve(b);b.name=name;
 if(mode==='Troubleshooting'){
  b.name='Troubleshooting · junction box';const e=partEnds(b,box.id).find(e=>e.other==='L1'&&e.c.color==='Black');e.c[e.k]='';
  b.power=true;partOf(b,'S1').on=true
 }else{partEnds(b,box.id).forEach(e=>e.c[e.k]='');partOf(b,box.id).splices=[]}
 return b
}
// A light controlled from two or three places: panel, switches and light in one chain.
function chainAssignment(mode,exercise){
 const ids=CHAINS[exercise],b=board(ids.length===2?'Light from two places':'Light from three places',false);Object.assign(b,{width:460,height:600,mode,exercise});
 add(b,'panel',80,170);add(b,'light',380,170);ids.forEach((id,i)=>add(b,i&&i<ids.length-1?'switch4':'switch3',80+300*i/(ids.length-1),440));
 b.requirements.L1=ids.join('+');return b
}
function assignment(mode,exercise,stage){if(CHAINS[exercise])return chainAssignment(mode,exercise);if(exercise==='junction-box')return boxAssignment(mode,stage);let b=board(mode,false);add(b,'panel',180,270);let l=add(b,'light',690,180),s=add(b,'switch',445,365);b.requirements[l.id]=s.id;b.mode=mode;if(mode==='Troubleshooting'){let solved=solve(b);solved.name=mode;solved.routes.at(-1).cores[0].z='';return solved}return b}

