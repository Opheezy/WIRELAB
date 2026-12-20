const TYPES={panel:['L','N','G'],light:['L','N','G'],socket:['L','N','G'],switch:['A','B','G'],splice:['J']};
const names={panel:'Breaker panel',light:'Light fixture',socket:'Duplex receptacle',switch:'Single-pole switch',splice:'Splice connector'};
const prefix={panel:'P',light:'L',socket:'R',switch:'S',splice:'J'};
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join('-'), clone=x=>JSON.parse(JSON.stringify(x));
function board(name='Training wall',sample=true){
 let b={version:1,id:uid(),name,width:1000,height:590,grid:10,parts:[],routes:[],requirements:{},power:false,tripped:false};
 if(sample){add(b,'panel',100,255);for(let i=0;i<4;i++){add(b,'light',300+180*i,100);add(b,'socket',300+180*i,240)}for(let i=0;i<2;i++)add(b,'light',395+270*i,375);for(let i=0;i<3;i++)add(b,'switch',315+i*245,490)}
 return b
}
function add(b,type,x,y){let i=1;while(b.parts.some(p=>p.id===prefix[type]+i))i++;let p={id:prefix[type]+i,type,x,y,angle:0,on:false};b.parts.push(p);return p}
const key=(id,t)=>id+'.'+t;
function cable(b,a,z,bends=[],colors=['Black','White','Green']){let r={id:uid(),a,z,bends,cores:colors.map(color=>({color,a:'',z:''}))};b.routes.push(r);return r}
function removePart(b,id){b.parts=b.parts.filter(p=>p.id!==id);b.routes=b.routes.filter(r=>r.a!==id&&r.z!==id);delete b.requirements[id];for(const k in b.requirements)if(b.requirements[k]===id)delete b.requirements[k]}
function checkFile(b){if(b?.version!==1||typeof b.id!=='string'||typeof b.name!=='string'||!Array.isArray(b.parts)||!Array.isArray(b.routes)||!b.requirements||typeof b.requirements!=='object'||![b.width,b.height,b.grid].every(n=>Number.isFinite(n)&&n>=0)||b.width<200||b.height<200)throw Error('Invalid project format');
 let ids=new Set();for(const p of b.parts){if(!Object.hasOwn(TYPES,p.type)||!/^\w+$/.test(p.id)||ids.has(p.id)||![p.x,p.y,p.angle].every(Number.isFinite))throw Error('Invalid component');ids.add(p.id)}
 for(const r of b.routes){if(!ids.has(r.a)||!ids.has(r.z)||!Array.isArray(r.bends)||!r.bends.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))||!Array.isArray(r.cores)||!r.cores.every(c=>['Black','White','Green','Red'].includes(c.color)&&['a','z'].every(k=>c[k]===''||TYPES[b.parts.find(p=>p.id===r[k]).type].includes(c[k]))))throw Error('Invalid cable')}return b}
const storage={all:()=>JSON.parse(localStorage.getItem('wirelab.projects.v1')||'[]'),save(b){let all=this.all().filter(x=>x.id!==b.id);localStorage.setItem('wirelab.projects.v1',JSON.stringify([...all,b]));localStorage.setItem('wirelab.active',b.id)},remove(id){localStorage.setItem('wirelab.projects.v1',JSON.stringify(this.all().filter(x=>x.id!==id)))}};

