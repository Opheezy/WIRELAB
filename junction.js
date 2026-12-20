// Splicing inside junction boxes and devices. Every function edits the board it is given and throws a readable
// message, leaving the board unchanged, when the step is not possible.
const BOX={w:76,h:56};
const getSplice=(b,boxId,id)=>partOf(b,boxId)?.splices?.find(s=>s.id===id);
const spliceEnds=(b,boxId,id)=>partEnds(b,boxId).filter(e=>e.c[e.k]===id);
function getEnd(b,partId,ref){const e=partEnds(b,partId).find(e=>e.ref===ref);if(!e)throw Error('That conductor is no longer here.');return e}
function unlocked(b,partId,e){if(getSplice(b,partId,e.c[e.k])?.tight)throw Error('Twist the cap off '+e.c[e.k]+' first.');return e}

// Gather two conductor ends into a new, uncapped group. Nothing is joined electrically yet.
function gatherEnds(b,boxId,refA,refB){
 const box=partOf(b,boxId),x=unlocked(b,boxId,getEnd(b,boxId,refA)),y=unlocked(b,boxId,getEnd(b,boxId,refB));
 if(refA===refB)throw Error('Choose a second conductor.');
 if(y.c[y.k])return joinGroup(b,boxId,refA,y.c[y.k]);
 if(box.type==='splice')throw Error('Use the J terminal on this connector.');
 box.splices??=[];let n=1,slot=0;while(box.splices.some(s=>s.id==='W'+n))n++;while(box.splices.some(s=>s.slot===slot))slot++;
 const s={id:'W'+n,slot,cap:null,tight:false};box.splices.push(s);x.c[x.k]=y.c[y.k]=s.id;tidyBoxes(b);return s
}
function joinGroup(b,boxId,ref,id){
 const s=getSplice(b,boxId,id),e=unlocked(b,boxId,getEnd(b,boxId,ref));
 if(!s)throw Error('That group is gone.');
 if(s.tight)throw Error('Twist the cap off '+id+' first.');
 e.c[e.k]=id;if(s.cap&&spliceEnds(b,boxId,id).length>CAPS[s.cap].max)s.cap=null;tidyBoxes(b);return s
}
function releaseEnd(b,partId,ref){const e=unlocked(b,partId,getEnd(b,partId,ref));e.c[e.k]='';tidyBoxes(b)}
function attachEnd(b,partId,ref,terminal){if(!TYPES[partOf(b,partId).type].includes(terminal))throw Error('No such terminal.');const e=unlocked(b,partId,getEnd(b,partId,ref));e.c[e.k]=terminal;tidyBoxes(b)}
function chooseCap(b,boxId,id,cap){
 const s=getSplice(b,boxId,id),n=spliceEnds(b,boxId,id).length;
 if(s.tight)throw Error('This cap is already seated.');
 if(n>CAPS[cap].max)throw Error('The '+cap+' cap holds '+CAPS[cap].max+' wires here. Pick a larger cap.');
 s.cap=cap
}
// A single unused wire can be capped off safely, such as the neutral at a plain switch.
function capSpare(b,partId,ref){
 const p=partOf(b,partId),e=unlocked(b,partId,getEnd(b,partId,ref));if(p.type==='splice')throw Error('Use the J terminal on this connector.');
 p.splices??=[];let n=1,slot=0;while(p.splices.some(s=>s.id==='W'+n))n++;while(p.splices.some(s=>s.slot===slot))slot++;
 p.splices.push({id:'W'+n,slot,cap:'orange',tight:true,spare:true});e.c[e.k]='W'+n;tidyBoxes(b);return 'W'+n
}
function tightenCap(b,boxId,id){const s=getSplice(b,boxId,id);if(!s?.cap)throw Error('Choose a cap first.');if(spliceEnds(b,boxId,id).length<2)throw Error('Gather at least two conductors.');s.tight=true}
function loosenCap(b,boxId,id){const s=getSplice(b,boxId,id);if(!s?.tight)throw Error('This cap is not seated.');s.tight=false;s.cap=null;tidyBoxes(b)}

// Where a cable crosses the enclosure wall, derived from its drawn path. Connections never depend on it.
function cableEntry(b,r,k){
 const a=partOf(b,r.a),z=partOf(b,r.z),p=partOf(b,r[k]),pts=[[a.x,a.y]];
 for(const [x,y] of [...r.bends,[z.x,z.y]])pts.push([x,pts.at(-1)[1]],[x,y]);
 if(k==='z')pts.reverse();
 const turned=Math.abs(p.angle%180)===90,hw=(turned?BOX.h:BOX.w)/2,hh=(turned?BOX.w:BOX.h)/2;
 for(let i=1;i<pts.length;i++){
  const [x,y]=pts[i],[px,py]=pts[i-1];
  if(Math.abs(x-p.x)<=hw&&Math.abs(y-p.y)<=hh)continue;
  if(y===py)return x>px?{side:'right',x:p.x+hw,y}:{side:'left',x:p.x-hw,y};
  return y>py?{side:'bottom',x,y:p.y+hh}:{side:'top',x,y:p.y-hh};
 }
 return {side:'left',x:p.x-hw,y:p.y}
}
