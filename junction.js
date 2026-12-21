// Splicing inside junction boxes and devices. Every function edits the board it is given and throws a readable
// message, leaving the board unchanged, when the step is not possible.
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
function attachEnd(b,partId,ref,terminal){if(!postsOf(partOf(b,partId)).includes(terminal))throw Error('No such terminal.');const e=unlocked(b,partId,getEnd(b,partId,ref));e.c[e.k]=terminal;tidyBoxes(b)}
// Puts another device in the same box. A wire stays where it is if the new device has that terminal, or comes loose.
function swapDevice(b,id,type){
 const p=partOf(b,id),was=p.type,ends=partEnds(b,id),move=(from,to)=>ends.filter(e=>e.c[e.k]===from).forEach(e=>e.c[e.k]=to);
 // The switched hot follows the job: all of a full switch outlet, or the top half of a half-hot.
 if(was==='fullsw'&&type==='halfhot')move('L','S');if(was==='halfhot'&&type==='fullsw'){move('L','');move('S','L')}
 p.type=type;if(type==='socket'||(type==='gfci'&&!b.requirements[id]))b.requirements[id]='always';else if(isSwitchedOutlet(p)&&b.requirements[id]==='always')delete b.requirements[id];
 p.on=type==='gfci';if(type!=='dimmer')delete p.level;if(type==='gfci')delete b.gfci?.[id];
 for(const e of partEnds(b,id))if(e.c[e.k]&&!terminalsOf(p).includes(e.c[e.k]))e.c[e.k]='';tidyBoxes(b)
}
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
