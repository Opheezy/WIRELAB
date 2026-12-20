// Works out the single next action for the junction box exercise from the board itself,
// so hints stay right after undo, reload or wiring done in a different order.
function nextStep(b){
 if(CHAINS[b.exercise])return chainStep(b);
 const missing=[['P1','panel'],['S1','switch'],['L1','light']].find(([id,type])=>partOf(b,id)?.type!==type);
 if(missing)return {text:'This exercise needs '+missing[0]+'. Undo its removal or restart the exercise.'};
 const box=b.parts.find(p=>p.type==='jbox');
 if(!box)return {text:'Place a junction box on the dashed outline between P1 and L1.',go:'place',label:'Pick up box'};
 const step=(text,go,label,part=box.id)=>({text,go,label,part});
 const wire=e=>e.c.color.toLowerCase()+' wire from '+e.other;
 for(const [id,kind] of [['P1','14/2'],['S1','14/3'],['L1','14/2']])
  if(!b.routes.some(r=>(r.a===id&&r.z===box.id)||(r.z===id&&r.a===box.id)))
   return {text:'Run '+kind+' Romex from '+id+' to '+box.id+'.',go:'route',label:'Grab '+kind,part:id,to:box.id,kind};

 // Land the far end of each cable on its device.
 for(const id of ['P1','S1','L1']){
  const ends=partEnds(b,id).filter(e=>e.other===box.id),isSwitch=id==='S1';
  for(const e of ends){
   if(isSwitch&&e.c.color==='White'&&ends.some(o=>o.r===e.r&&o.c.color==='Red')){
    if(getSplice(b,id,e.c[e.k])?.spare)continue;
    return step('At '+id+', tap the white wire and choose Cap as spare. This switch does not need a neutral.','open','Open '+id,id)
   }
   const at=e.c[e.k],green=e.c.color==='Green';
   const taken=t=>ends.some(o=>o!==e&&o.r===e.r&&o.c[o.k]===t);
   let want=green?'G':isSwitch?(e.c.color==='Black'?'A':'B'):e.c.color==='White'?'N':'L';
   if(isSwitch&&!green&&taken(want))want=want==='A'?'B':'A';
   const ok=isSwitch&&!green?['A','B'].includes(at)&&!taken(at):at===want;
   if(!ok)return step((at?'At '+id+', move the '+e.c.color.toLowerCase()+' wire from '+at+' to ':'At '+id+', drag the '+e.c.color.toLowerCase()+' wire onto ')+want+'.','open','Open '+id,id)
  }
 }

 // Splice by the job each wire does, read from the terminal at its far end.
 const ends=partEnds(b,box.id).filter(e=>e.otherAt&&['P1','S1','L1'].includes(e.other));
 const group=e=>e.c[e.k],at=(id,t)=>ends.filter(e=>e.other===id&&e.otherAt===t);
 const feedB=at('P1','L').some(p=>group(p)&&at('S1','B').some(s=>group(s)===group(p)));
 const job=e=>e.otherAt==='G'?'ground':e.otherAt==='N'||getSplice(b,e.other,e.otherAt)?'neutral':e.other==='P1'?'feed':e.other==='L1'?'switched':(e.otherAt==='B')===feedB?'feed':'switched';
 const open=text=>step(text,'open','Open '+box.id);
 for(const s of box.splices){
  const m=ends.filter(e=>group(e)===s.id),odd=m.find(e=>job(e)!==job(m[0]));
  if(odd)return open(s.tight?s.id+' joins wires that do different jobs. Twist its cap off.':'Pull the '+wire(odd)+' out of '+s.id+'. It does a different job.')
 }
 for(const j of ['ground','neutral','feed','switched']){
  const want=ends.filter(e=>job(e)===j);if(want.length<2)continue;
  const size=id=>want.filter(e=>group(e)===id).length;
  const s=box.splices.filter(s=>size(s.id)).sort((x,y)=>size(y.id)-size(x.id))[0];
  if(!s)return open('In '+box.id+', drag the '+wire(want[0])+' onto the '+wire(want[1])+'.');
  const left=want.find(e=>group(e)!==s.id);
  if(left){
   if(s.tight)return open('The '+wire(left)+' is not under the cap on '+s.id+'. Twist that cap off.');
   const other=getSplice(b,box.id,group(left));
   return open(other?.tight?'Twist the cap off '+other.id+'.':'Drag the '+wire(left)+' onto '+s.id+'.')
  }
  if(!s.cap)return open('Tap '+s.id+' and choose a cap that holds '+want.length+' wires.');
  if(!s.tight)return open('Twist the cap on '+s.id+' clockwise until it seats.')
 }
 const result=validate(b),real=result.errors.filter(m=>!m.endsWith('close the lid'));
 if(real.length||result.limits.length)return step('Run Test: '+(real[0]||result.limits[0])+'.','test','Run test');
 if(box.open)return step('All splices are capped. Close the lid on '+box.id+'.','lid','Close lid');
 if(b.tripped||b.breakerOpen)return step('Open P1 and reset the breaker.','inspect','Open P1','P1');
 if(!b.power)return step('Turn on simulated power.','power','Power on');
 if(!partOf(b,'S1').on)return step('Tap S1 to switch the light on.','switch','Flip S1','S1');
 return {text:'Exercise complete. S1 controls L1 through '+box.id+'.',go:'test',label:'Run test',done:true}
}

// The first circuit, 3-way and 4-way lessons: which terminal, or the neutral splice, each wire belongs on.
function chainPlan(b){
 const ids=CHAINS[b.exercise]||['S1'],path=['P1',...ids,'L1'],plain={Black:'L',White:'N',Green:'G'};
 return path.slice(1).map((z,i)=>{
  const a=path[i],ends=(id,out)=>{
   const type=partOf(b,id).type;if(!type.startsWith('switch'))return plain;
   if(type==='switch')return {Black:out?'B':'A',White:'splice',Green:'G'};
   if(type==='switch4')return out?{Black:'B1',Red:'B2',White:'splice',Green:'G'}:{Black:'A1',Red:'A2',White:'splice',Green:'G'};
   return i===0||i===path.length-2?{Black:'C',White:'splice',Green:'G'}:{Black:'T1',Red:'T2',White:'splice',Green:'G'}};
  return {a,z,kind:i===0||i===path.length-2?'14/2':'14/3',at:{[a]:ends(a,true),[z]:ends(z,false)}}
 })
}
function chainStep(b){
 const ids=CHAINS[b.exercise]||['S1'],path=['P1',...ids,'L1'],gone=path.find(id=>!partOf(b,id));
 if(gone)return {text:'This exercise needs '+gone+'. Undo its removal or restart the exercise.'};
 const result=validate(b),open=(id,text)=>({text:'At '+id+', '+text,go:'open',label:'Open '+id,part:id});
 if(!result.pass){
  const plan=chainPlan(b);
  for(const c of plan){
   c.r=b.routes.find(r=>(r.a===c.a&&r.z===c.z)||(r.a===c.z&&r.z===c.a));
   if(!c.r)return {text:'Run '+c.kind+' Romex from '+c.a+' to '+c.z+'.'+(c.kind==='14/3'?' The black and red wires are the travelers.':''),go:'route',label:'Grab '+c.kind,part:c.a,to:c.z,kind:c.kind};
   if(c.kind==='14/3'&&!c.r.cores.some(x=>x.color==='Red'))return {text:'The cable from '+c.a+' to '+c.z+' has no red traveler. Remove it and run 14/3.',go:'cable',label:'Open cable',cable:c.r.id}
  }
  for(const id of path){
   const ends=partEnds(b,id),whites=[];
   for(const c of plan.filter(c=>c.at[id]))for(const e of ends.filter(e=>e.r===c.r)){
    const want=c.at[id][e.c.color],at=e.c[e.k];if(!want)continue;
    if(want==='splice'){whites.push(e);continue}
    const mates=ends.filter(o=>o.r===e.r&&o!==e).map(o=>o.c[o.k]),pair=/^(T|A|B)[12]$/.test(want)?[want[0]+'1',want[0]+'2']:[want];
    if(pair.includes(at)&&!(pair.length>1&&mates.includes(at)))continue;
    if(getSplice(b,id,at)?.tight)return open(id,'twist the cap off '+at+'. The '+e.c.color.toLowerCase()+' wire belongs on '+terminalLabel(partOf(b,id).type,want)+'.');
    return open(id,'drag the '+e.c.color.toLowerCase()+' wire from '+e.other+' onto '+terminalLabel(partOf(b,id).type,pair.find(t=>!mates.includes(t)))+'.')
   }
   if(whites.length>1){
    const [x,y]=whites,s=getSplice(b,id,x.c[x.k]),t=getSplice(b,id,y.c[y.k]);
    if(!s||s!==t){const stuck=[s,t].find(v=>v?.tight);return open(id,stuck?'twist the cap off '+stuck.id+'.':'drag the white wire from '+x.other+' onto the white wire from '+y.other+'.')}
    if(!s.cap)return open(id,'choose a cap for '+s.id+'.');
    if(!s.tight)return open(id,'twist the cap on '+s.id+' clockwise until it seats.')
   }
  }
  return {text:'Run Test: '+(result.errors[0]||result.limits[0])+'.',go:'test',label:'Run test'}
 }
 if(b.tripped||b.breakerOpen)return {text:'Open P1 and reset the breaker.',go:'inspect',label:'Open P1',part:'P1'};
 if(!b.power)return {text:'Turn on simulated power.',go:'power',label:'Power on'};
 return {text:'Exercise complete. '+(ids.length===1?'Flip S1 to work L1.':'Flip any switch, '+ids.join(' or ')+', and L1 changes.'),go:'test',label:'Run test',done:true}
}
