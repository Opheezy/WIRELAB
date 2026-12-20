const VERSION=2;
const TYPES={panel:['L','N','G'],light:['L','N','G'],socket:['L','N','G'],switch:['A','B','G'],splice:['J'],jbox:[]};
const names={panel:'Breaker panel',light:'Light fixture',socket:'Duplex receptacle',switch:'Single-pole switch',splice:'Splice connector',jbox:'Junction box'};
const prefix={panel:'P',light:'L',socket:'R',switch:'S',splice:'J',jbox:'JB'};
// Cap capacities are practice values for this simulator, not manufacturer ratings.
const CAPS={orange:{max:2},yellow:{max:3},red:{max:6}};
const CABLES={'Cable':['Black','White','Green'],'Switch cable':['Black','Red','Green']};
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join('-'), clone=x=>JSON.parse(JSON.stringify(x));
function board(name='Training wall',sample=true){
 let b={version:VERSION,id:uid(),name,width:1000,height:590,grid:10,parts:[],routes:[],requirements:{},power:false,tripped:false};
 if(sample){add(b,'panel',100,255);for(let i=0;i<4;i++){add(b,'light',300+180*i,100);add(b,'socket',300+180*i,240)}for(let i=0;i<2;i++)add(b,'light',395+270*i,375);for(let i=0;i<3;i++)add(b,'switch',315+i*245,490)}
 return b
}
function add(b,type,x,y){let i=1;while(b.parts.some(p=>p.id===prefix[type]+i))i++;let p={id:prefix[type]+i,type,x,y,angle:0,on:false};if(type==='jbox')Object.assign(p,{open:false,splices:[]});b.parts.push(p);return p}
const key=(id,t)=>id+'.'+t;
const partOf=(b,id)=>b.parts.find(p=>p.id===id);
function newCore(r,color){let i=1;while(r.cores.some(c=>c.id==='c'+i))i++;let c={id:'c'+i,color,a:'',z:''};r.cores.push(c);return c}
function cable(b,a,z,bends=[],colors=CABLES.Cable){let r={id:uid(),a,z,bends,cores:[]};colors.forEach(color=>newCore(r,color));b.routes.push(r);return r}
function removePart(b,id){b.parts=b.parts.filter(p=>p.id!==id);b.routes=b.routes.filter(r=>r.a!==id&&r.z!==id);delete b.requirements[id];for(const k in b.requirements)if(b.requirements[k]===id)delete b.requirements[k];tidyBoxes(b)}
// Every conductor end that arrives at a part. `ref` is stable across edits, moves, saves and reloads.
function partEnds(b,id){const out=[];for(const r of b.routes)for(const k of ['a','z'])if(r[k]===id)for(const c of r.cores)out.push({ref:r.id+':'+c.id+':'+k,r,c,k,other:r[k==='a'?'z':'a'],otherAt:c[k==='a'?'z':'a']});return out}
// The electrical node a conductor end is committed to, or '' while it is loose or only gathered.
// This is the single source of truth for the engine, schematic and wall views.
function committed(b,r,c,k){
 if(!c[k])return '';
 const p=partOf(b,r[k]);
 if(!p||TYPES[p.type].includes(c[k]))return key(r[k],c[k]);
 const s=splicesOf(p).find(s=>s.id===c[k]);return s?.tight?key(p.id,s.id):''
}
// Any device has room for capped splices beside its terminals. A junction box has only splices.
const splicesOf=p=>p?.splices||[];
const terminalsOf=p=>[...TYPES[p.type],...splicesOf(p).map(s=>s.id)];
// Drops groups that deleted cables or released ends have emptied. An uncapped group needs two ends.
function tidyBoxes(b){for(const p of b.parts)if(p.splices){const ends=partEnds(b,p.id);p.splices=p.splices.filter(s=>{const m=ends.filter(e=>e.c[e.k]===s.id);if(m.length>=(s.tight?1:2))return true;m.forEach(e=>e.c[e.k]='');return false})}}
// v1 -> v2: conductors gain stable IDs and junction boxes become available. Wiring is unchanged.
function migrate(b){
 if(b?.version!==1||!Array.isArray(b.routes))return b;
 const seen=new Set();
 for(const r of b.routes){if(!r||typeof r!=='object')continue;if(typeof r.id!=='string'||!r.id||seen.has(r.id))r.id=uid();seen.add(r.id);if(Array.isArray(r.cores))r.cores.forEach((c,i)=>{if(c&&typeof c==='object')c.id='c'+(i+1)})}
 b.version=VERSION;return b
}
function checkFile(b){migrate(b);if(b?.version!==VERSION||typeof b.id!=='string'||typeof b.name!=='string'||!Array.isArray(b.parts)||!Array.isArray(b.routes)||!b.requirements||typeof b.requirements!=='object'||![b.width,b.height,b.grid].every(n=>Number.isFinite(n)&&n>=0)||b.width<200||b.height<200)throw Error('Invalid project format');
 let ids=new Set();for(const p of b.parts){if(!Object.hasOwn(TYPES,p.type)||!/^\w+$/.test(p.id)||ids.has(p.id)||![p.x,p.y,p.angle].every(Number.isFinite))throw Error('Invalid component');ids.add(p.id);
  if(p.type==='jbox'||p.splices!==undefined){const seen=new Set(),slots=new Set();if((p.type==='jbox'&&typeof p.open!=='boolean')||p.type==='splice'||!Array.isArray(p.splices)||!p.splices.every(s=>{const ok=s&&/^W\d+$/.test(s.id)&&!seen.has(s.id)&&Number.isInteger(s.slot)&&s.slot>=0&&s.slot<100&&!slots.has(s.slot)&&(s.cap===null||Object.hasOwn(CAPS,s.cap))&&typeof s.tight==='boolean'&&(!s.tight||s.cap);seen.add(s?.id);slots.add(s?.slot);return ok}))throw Error('Invalid splices on '+p.id)}}
 const routes=new Set();
 for(const r of b.routes){const cores=new Set();if(typeof r.id!=='string'||!r.id||routes.has(r.id)||!ids.has(r.a)||!ids.has(r.z)||!Array.isArray(r.bends)||!r.bends.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))||!Array.isArray(r.cores)||!r.cores.every(c=>{const ok=typeof c.id==='string'&&c.id&&!cores.has(c.id)&&['Black','White','Green','Red'].includes(c.color)&&['a','z'].every(k=>c[k]===''||terminalsOf(partOf(b,r[k])).includes(c[k]));cores.add(c.id);return ok}))throw Error('Invalid cable');routes.add(r.id)}
 for(const p of b.parts)for(const s of splicesOf(p)){const n=partEnds(b,p.id).filter(e=>e.c[e.k]===s.id).length;if(n<(s.tight?1:2)||(s.cap&&n>CAPS[s.cap].max))throw Error('Invalid splice')}
 return b}
// The storage key predates the v2 format and stays the same so existing projects are found.
const storage={all:()=>JSON.parse(localStorage.getItem('wirelab.projects.v1')||'[]').map(migrate),save(b){let all=this.all().filter(x=>x.id!==b.id);localStorage.setItem('wirelab.projects.v1',JSON.stringify([...all,b]));localStorage.setItem('wirelab.active',b.id)},remove(id){localStorage.setItem('wirelab.projects.v1',JSON.stringify(this.all().filter(x=>x.id!==id)))}};
