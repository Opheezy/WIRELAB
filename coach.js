// Works out the single next action for the junction box exercise from the board itself,
// so hints stay right after undo, reload or wiring done in a different order.
function nextStep(b){
 const missing=[['P1','panel'],['S1','switch'],['L1','light']].find(([id,type])=>partOf(b,id)?.type!==type);
 if(missing)return {text:'This exercise needs '+missing[0]+'. Undo its removal or restart the exercise.'};
 const box=b.parts.find(p=>p.type==='jbox');
 if(!box)return {text:'Place a junction box on the dashed outline between P1 and L1.',go:'place',label:'Pick up box'};
 const step=(text,go,label,part=box.id)=>({text,go,label,part});
 const wire=e=>e.c.color.toLowerCase()+' wire from '+e.other;
 for(const [id,kind] of [['P1','Cable'],['S1','Switch cable'],['L1','Cable']])
  if(!b.routes.some(r=>(r.a===id&&r.z===box.id)||(r.z===id&&r.a===box.id)))
   return {text:'Run a '+CABLES[kind].join(', ').toLowerCase()+' cable from '+id+' to '+box.id+'.',go:'route',label:'Pick up cable',part:id,kind};

 // Land the far end of each cable on its device.
 for(const id of ['P1','S1','L1']){
  const ends=partEnds(b,id).filter(e=>e.other===box.id),isSwitch=id==='S1';
  for(const e of ends){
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
 const job=e=>e.otherAt==='G'?'ground':e.otherAt==='N'?'neutral':e.other==='P1'?'feed':e.other==='L1'?'switched':(e.otherAt==='B')===feedB?'feed':'switched';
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
