const VERSION=2;
const TYPES={panel:['L','N','G'],light:['L','N','G'],socket:['L','N','G'],fullsw:['L','N','G'],halfhot:['S','L','N','G'],switch:['A','B','G'],dimmer:['A','B','G'],photocell:['A','N','B','G'],switch3:['C','T1','T2','G'],switch4:['A1','A2','B1','B2','G'],splice:['J'],jbox:[],gfci:['L','N','LH','LN','G'],disconnect:['A','B','G'],smoke:['L','N','I','G']};
const names={panel:'Breaker panel',light:'Light fixture',socket:'Outlet (full hot)',fullsw:'Outlet (full switch)',halfhot:'Half-switched receptacle',switch:'Single-pole switch',dimmer:'Dimmer switch',photocell:'Photocell',switch3:'3-way switch',switch4:'4-way switch',splice:'Splice connector',jbox:'Junction box',gfci:'GFCI receptacle',disconnect:'Disconnect switch',smoke:'Smoke alarm'};
const prefix={panel:'P',light:'L',socket:'R',fullsw:'R',halfhot:'R',switch:'S',switch3:'S',switch4:'S',dimmer:'S',photocell:'PC',splice:'J',jbox:'JB',gfci:'GF',disconnect:'D',smoke:'SA'};
// Cap capacities are practice values for this simulator, not manufacturer ratings.
const CAPS={orange:{max:2},yellow:{max:3},red:{max:6}};
// Romex is named by gauge and insulated wires. The ground is extra, as on the jacket.
// BX is the shop's armored cable. It has no ground wire inside: the armor joins the two boxes, and a copper wire grounds each
// device to its box. Cable that brings power in from the panel or a disconnect keeps a green ground inside as well.
const GROUNDED=' + ground',CABLES={'14/2':['Black','White','Green'],'14/3':['Black','Red','White','Green'],...Object.fromEntries([['14/2',['Black','White']],['14/3',['Black','Red','White']],['14/4',['Black','Red','White','Blue']]].flatMap(([k,c])=>[['BX '+k,c],['BX '+k+GROUNDED,[...c,'Green']]]))};
const COLORS=['Black','White','Green','Red','Blue'],isBX=k=>k.startsWith('BX ');
function cableKind(r){const have=r.cores.map(c=>c.color).sort().join();const kind=Object.keys(CABLES).find(k=>isBX(k)===!!r.bx&&[...CABLES[k]].sort().join()===have);return kind||(r.bx?'BX · ':'')+(r.cores.length===1?r.cores[0].color.toLowerCase():r.cores.length+' wires')}
// The size alone, for work that is the same in Romex and BX.
const cableSize=k=>k.replace(/^BX /,'').replace(GROUNDED,'');
// What a wall is wired with: what was chosen for it, or else what is already on it.
const methodOf=b=>b.method||(b.routes.length&&b.routes.every(r=>r.bx)?'bx':'romex');
const bringsPower=(b,a,z)=>[a,z].some(id=>['panel','disconnect'].includes(partOf(b,id)?.type));
// The BX to use between two boxes, with a ground inside where power comes in.
const groundIn=(b,a,z,kind)=>isBX(kind)&&!kind.endsWith(GROUNDED)&&bringsPower(b,a,z)?kind+GROUNDED:kind;
const kindFor=(b,a,z,size)=>methodOf(b)==='bx'?groundIn(b,a,z,'BX '+size):size;
// Ground paths that need no wire landed: BX armor from box to box, and green wires in a junction box to the box itself.
function bondsOf(b){const out=[];for(const r of b.routes)if(r.bx&&[r.a,r.z].every(id=>postsOf(partOf(b,id)).includes('G')))out.push({id:'armor:'+r.id,a:key(r.a,'G'),z:key(r.z,'G')});
 for(const p of b.parts)if(p.screw)for(const e of partEnds(b,p.id))if(e.c.color==='Green'){const at=committed(b,e.r,e.c,e.k);if(at&&at!==key(p.id,'G'))out.push({id:'box:'+e.ref,a:at,z:key(p.id,'G')})}
 return out}
// A half-switched receptacle has the tab broken off on the brass side: the top half has its own switched hot,
// the bottom half stays hot, and both halves share one neutral.
const TERMINAL_LABELS={jbox:{G:'Box ground'},dimmer:{A:'Hot in',B:'To light',G:'Ground'},photocell:{A:'Hot in',N:'Neutral',B:'To light',G:'Ground'},halfhot:{S:'Top · SW',L:'Bottom · hot',N:'Neutral',G:'Ground'},switch3:{C:'Common',T1:'Trav 1',T2:'Trav 2',G:'Ground'},switch4:{A1:'In A1',A2:'In A2',B1:'Out B1',B2:'Out B2',G:'Ground'},gfci:{L:'Line H',N:'Line N',LH:'Load H',LN:'Load N',G:'Ground'},disconnect:{A:'Line',B:'Load',G:'Ground'},smoke:{L:'Hot',N:'Neutral',I:'Signal',G:'Ground'}};
const TERMINAL_HELP={L:'line',N:'neutral',G:'ground',A:'contact A',B:'contact B',J:'joins all'};
// Takes a part, or just its type. A panel with several circuits names each breaker's hot terminal.
const terminalLabel=(p,t)=>p?.circuits>1?(HOTS.includes(t)?'C'+(HOTS.indexOf(t)+1)+' hot':{N:'Neutral',G:'Ground'}[t]):TERMINAL_LABELS[p?.type||p]?.[t]||t+' · '+TERMINAL_HELP[t];
// A panel has one hot terminal per branch circuit, and one neutral bar and one ground bar for all of them.
const HOTS=['L','L2','L3'],CIRCUITS=['C1','C2','C3'];
const hotsOf=p=>HOTS.slice(0,p.circuits||1);
// A junction box shows its ground screw once BX runs to it.
const postsOf=p=>p.type==='panel'?[...hotsOf(p),'N','G']:p.type==='jbox'&&p.screw?['G']:TYPES[p.type];
// Practice assumptions for planning a board. An instructor can change every one of them. 0 outlets means no limit.
// `fill` counts the wires in each box against its size. Off unless the instructor checks it.
// `auto` is lab power: the panel feeds a project of any size, and the breaker numbers are only used with it off.
const RULES={auto:true,amps:15,volts:120,percent:80,lightVA:100,socketVA:180,smokeVA:10,outlets:0,fill:false,gangBox:18,octagonBox:21.5,separate:false};
const rulesOf=b=>({...RULES,...b.rules});
// A dimmer and a photocell each control lights by themselves, as a single-pole switch does. A photocell's `on` means it is
// dark at its eye, which closes it. It is an electronic device, so unlike a switch it needs a neutral of its own.
const isSingle=p=>['switch','dimmer','photocell'].includes(p?.type);
const isSwitch=p=>isSingle(p)||['switch3','switch4'].includes(p?.type);
const isPhotocell=p=>p?.type==='photocell';
// Parts a tap works when the power is on.
const isOperated=p=>isSwitch(p)||p?.type==='disconnect';
// How bright a dimmer lets its lights go, in percent.
const DIM_LEAST=10,dimLevel=p=>p.level??100;
const isLoad=p=>['light','socket','fullsw','halfhot','gfci','smoke'].includes(p?.type);
const isOutlet=p=>['socket','fullsw','halfhot','gfci'].includes(p?.type);
// The type says how an outlet is fed. A `socket` is always hot. These two need a switch, for all of it or its top half.
const isSwitchedOutlet=p=>['fullsw','halfhot'].includes(p?.type);
// Smoke alarms always have power, so they are never put behind a switch or GFCI on purpose. A disconnect may shut them off.
const isAlarm=p=>p?.type==='smoke';
const canShutOff=p=>isLoad(p)&&!isAlarm(p);
const canFeed=p=>!!p&&!['panel','splice'].includes(p.type);
// Terminals that hold a traveler: the wires between 3-way and 4-way switches.
const TRAVELERS=['T1','T2','A1','A2','B1','B2'];
// Devices with no neutral terminal. White wires pass through them under a cap.
const noNeutral=p=>isOperated(p)&&!isPhotocell(p);
// A GFCI passes hot and neutral from LINE to LOAD until it trips. A disconnect opens the hot only.
// For both, `on` is the working position.
// Which terminals a switch joins in each position. A 3-way moves its common between travelers.
// A 4-way passes the travelers straight through or crosses them.
function contacts(p,on){
 if(isSingle(p))return on?[['A','B']]:[];
 if(p.type==='switch3')return [['C',on?'T2':'T1']];
 if(p.type==='switch4')return on?[['A1','B2'],['A2','B1']]:[['A1','B1'],['A2','B2']];
 if(p.type==='gfci')return on?[['L','LH'],['N','LN']]:[];
 if(p.type==='disconnect')return on?[['A','B']]:[];
 return []
}
// A load's requirement is 'always', one switch ID, or IDs joined by '+' for control from several places.
// Returns the switch IDs, or null when the choice cannot work on this board.
function controlIds(b,req){
 if(typeof req!=='string'||!req)return null;if(req==='always')return [];
 const ids=req.split('+'),types=ids.map(id=>partOf(b,id)).map(p=>isSwitch(p)?p.type:'');
 if(ids.length===1)return types[0]?ids:null;
 return new Set(ids).size===ids.length&&types.filter(t=>t==='switch3').length===2&&types.filter(t=>t==='switch4').length===ids.length-2?ids:null
}
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join('-'), clone=x=>JSON.parse(JSON.stringify(x));
function board(name='Training wall',sample=true){
 let b={version:VERSION,id:uid(),name,width:1000,height:590,grid:10,parts:[],routes:[],requirements:{},power:false,tripped:false};
 if(sample){add(b,'panel',100,255);for(let i=0;i<4;i++){add(b,'light',300+180*i,100);add(b,'socket',300+180*i,240)}for(let i=0;i<2;i++)add(b,'light',395+270*i,375);for(let i=0;i<3;i++)add(b,'switch',315+i*245,490)}
 return b
}
function add(b,type,x,y){let i=1;while(b.parts.some(p=>p.id===prefix[type]+i))i++;let p={id:prefix[type]+i,type,x,y,angle:0,on:['gfci','disconnect'].includes(type)};if(type==='jbox')Object.assign(p,{open:false,splices:[]});b.parts.push(p);if(isAlarm(p)||['socket','gfci'].includes(type))b.requirements[p.id]='always';return p}
const key=(id,t)=>id+'.'+t;
const partOf=(b,id)=>b.parts.find(p=>p.id===id);
function newCore(r,color){let i=1;while(r.cores.some(c=>c.id==='c'+i))i++;let c={id:'c'+i,color,a:'',z:''};r.cores.push(c);return c}
// `what` is the name of a cable, or a list of colors for loose wires.
function cable(b,a,z,bends=[],what='14/2'){let r={id:uid(),a,z,bends,cores:[]};if(typeof what==='string'&&isBX(what)){r.bx=true;for(const id of [a,z])if(partOf(b,id)?.type==='jbox')partOf(b,id).screw=true}(typeof what==='string'?CABLES[what]:what).forEach(color=>newCore(r,color));b.routes.push(r);return r}
function removePart(b,id){b.parts=b.parts.filter(p=>p.id!==id);b.routes=b.routes.filter(r=>r.a!==id&&r.z!==id);delete b.requirements[id];if(b.feed===id)delete b.feed;for(const map of [b.circuits,b.gfci,b.cutoffs])if(map)delete map[id];for(const k in b.cutoffs)if(b.cutoffs[k]===id)delete b.cutoffs[k];for(const k in b.requirements)if(String(b.requirements[k]).split('+').includes(id))delete b.requirements[k];tidyBoxes(b)}
// Every conductor end that arrives at a part. `ref` is stable across edits, moves, saves and reloads.
function partEnds(b,id){const out=[];for(const r of b.routes)for(const k of ['a','z'])if(r[k]===id)for(const c of r.cores)out.push({ref:r.id+':'+c.id+':'+k,r,c,k,other:r[k==='a'?'z':'a'],otherAt:c[k==='a'?'z':'a']});return out}
// The electrical node a conductor end is committed to, or '' while it is loose or only gathered.
// This is the single source of truth for the engine, schematic and wall views.
function committed(b,r,c,k){
 if(!c[k])return '';
 const p=partOf(b,r[k]);
 if(!p||postsOf(p).includes(c[k]))return key(r[k],c[k]);
 const s=splicesOf(p).find(s=>s.id===c[k]);return s?.tight?key(p.id,s.id):''
}
// Any device has room for capped splices beside its terminals. A junction box has only splices.
const splicesOf=p=>p?.splices||[];
const terminalsOf=p=>[...postsOf(p),...splicesOf(p).map(s=>s.id)];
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
 // A cable's chosen knockouts must look like side:number, or the router picks instead.
 for(const r of b.routes)if(r&&typeof r==='object')for(const k of ['ka','kz']){if(r[k]!==undefined&&!/^[0-3]:\d{1,2}$/.test(r[k]))delete r[k]}for(const r of b.routes)if(r&&typeof r==='object'){if(r.lock!==undefined&&r.lock!==true)delete r.lock;if(r.bx!==undefined&&r.bx!==true)delete r.bx}
 let ids=new Set();for(const p of b.parts){if(!Object.hasOwn(TYPES,p.type)||!/^\w+$/.test(p.id)||ids.has(p.id)||![p.x,p.y,p.angle].every(Number.isFinite))throw Error('Invalid component');ids.add(p.id);if(p.level!==undefined&&(p.type!=='dimmer'||!Number.isInteger(p.level)||p.level<DIM_LEAST||p.level>100))delete p.level;if(p.type==='jbox'&&(p.screw===true||b.routes.some(r=>r?.bx&&(r.a===p.id||r.z===p.id))))p.screw=true;else delete p.screw;if(p.circuits!==undefined&&(p.type!=='panel'||![1,2,3].includes(p.circuits)))throw Error('Invalid panel');
  if(p.type==='jbox'||p.splices!==undefined){const seen=new Set(),slots=new Set();if((p.type==='jbox'&&typeof p.open!=='boolean')||p.type==='splice'||!Array.isArray(p.splices)||!p.splices.every(s=>{const ok=s&&/^W\d+$/.test(s.id)&&!seen.has(s.id)&&Number.isInteger(s.slot)&&s.slot>=0&&s.slot<100&&!slots.has(s.slot)&&(s.cap===null||Object.hasOwn(CAPS,s.cap))&&typeof s.tight==='boolean'&&(!s.tight||s.cap)&&(s.spare===undefined||(s.spare===true&&s.tight));seen.add(s?.id);slots.add(s?.slot);return ok}))throw Error('Invalid splices on '+p.id)}}
 if(b.rules!==undefined&&(!b.rules||typeof b.rules!=='object'||!Object.entries(b.rules).every(([k,v])=>Object.hasOwn(RULES,k)&&typeof v===typeof RULES[k]&&(typeof v==='boolean'||(Number.isFinite(v)&&v>=0)))))throw Error('Invalid board rules');
 if(b.circuits!==undefined&&(!b.circuits||typeof b.circuits!=='object'||!Object.entries(b.circuits).every(([k,v])=>ids.has(k)&&[...CIRCUITS,'own'].includes(v))))throw Error('Invalid circuit choice');
 // Loads that need GFCI protection, and the disconnect that shuts each load off.
 if(b.gfci!==undefined&&(!b.gfci||typeof b.gfci!=='object'||!Object.entries(b.gfci).every(([k,v])=>canShutOff(partOf(b,k))&&v===true)))throw Error('Invalid GFCI choice');
 if(b.cutoffs!==undefined&&(!b.cutoffs||typeof b.cutoffs!=='object'||!Object.entries(b.cutoffs).every(([k,v])=>isLoad(partOf(b,k))&&partOf(b,v)?.type==='disconnect')))throw Error('Invalid disconnect choice');
 // The box the panel feeds first, when the instructor names one.
 if(b.feed!==undefined&&!canFeed(partOf(b,b.feed)))delete b.feed;
 // Who chose the GFCI and disconnect sides, and whether the alarms were told to stay on with the disconnect off.
 if(b.setup!==undefined&&!['auto','own'].includes(b.setup))delete b.setup;if(b.smokes!==undefined&&b.smokes!=='stay')delete b.smokes;
 // What the wall is to be wired with, when someone chose.
 if(b.method!==undefined&&!['romex','bx'].includes(b.method))delete b.method;
 for(const p of b.parts)if(isAlarm(p))b.requirements[p.id]='always';
 const routes=new Set();
 for(const r of b.routes){const cores=new Set();if(typeof r.id!=='string'||!r.id||routes.has(r.id)||!ids.has(r.a)||!ids.has(r.z)||!Array.isArray(r.bends)||!r.bends.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))||!Array.isArray(r.cores)||!r.cores.every(c=>{const ok=typeof c.id==='string'&&c.id&&!cores.has(c.id)&&COLORS.includes(c.color)&&['a','z'].every(k=>c[k]===''||terminalsOf(partOf(b,r[k])).includes(c[k]));cores.add(c.id);return ok}))throw Error('Invalid cable');routes.add(r.id)}
 for(const p of b.parts)for(const s of splicesOf(p)){const n=partEnds(b,p.id).filter(e=>e.c[e.k]===s.id).length;if(n<(s.tight?1:2)||(s.spare&&n!==1)||(s.cap&&n>CAPS[s.cap].max))throw Error('Invalid splice')}
 return b}
// The storage key predates the v2 format and stays the same so existing projects are found.
const storage={all:()=>JSON.parse(localStorage.getItem('wirelab.projects.v1')||'[]').map(migrate),save(b){let all=this.all().filter(x=>x.id!==b.id);localStorage.setItem('wirelab.projects.v1',JSON.stringify([...all,b]));localStorage.setItem('wirelab.active',b.id)},remove(id){localStorage.setItem('wirelab.projects.v1',JSON.stringify(this.all().filter(x=>x.id!==id)))}};
