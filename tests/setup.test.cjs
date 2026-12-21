// The usual shop setup: a disconnect first, then one GFCI with every light, switch and outlet on its load side, and
// smoke alarms that never sit behind the GFCI.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({crypto,structuredClone,performance,localStorage:{getItem:()=>null,setItem(){}}}),run=s=>vm.runInContext(s,ctx),json=s=>JSON.parse(run('JSON.stringify((()=>{'+s+'})())'));
for(const f of ['model','junction','runs','engine','solver','planner','shop'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
run(`function place(list){const b=board('Setup',false);for(const [type,x,y,req] of list){const p=add(b,type,x,y);if(req)b.requirements[p.id]=req}return b}
 const shopBoard=(...more)=>place([['panel',80,80],['disconnect',80,260],['gfci',80,440],['socket',280,440],['switch',480,440],['light',480,260,'S1'],['halfhot',680,440,'S1'],['smoke',280,620],['smoke',480,620],...more]);`);

test('One disconnect and one GFCI put the whole board in line, without the alarms',()=>{
 const r=json(`const b=shopBoard(),notes=boardSetup(b),again=boardSetup(b);return {notes,again,setup:b.setup,gfci:Object.keys(b.gfci).sort(),cut:Object.keys(b.cutoffs).sort(),ask:smokesOpen(b)}`);
 assert.equal(r.notes.length,2);assert.deepEqual(r.again,[]);assert.equal(r.setup,'auto');assert.deepEqual(r.gfci,['L1','R1','R2']);assert.deepEqual(r.cut,['GF1','L1','R1','R2']);assert.equal(r.ask,'D1')
});
for(const off of [false,true])test('The alarms '+(off?'go off with':'stay on without')+' the disconnect, as answered, and never sit behind the GFCI',()=>{
 const r=json(`const b=shopBoard();boardSetup(b);setSmokes(b,'D1',${off});boardSetup(b);const out={ask:smokesOpen(b),saved:checkFile(clone(b)).smokes??null};for(const [k,w] of [['solve',solve(b)],['shop',shopPlan(b,30000).w]]){const f=s=>evaluate(w,{S1:true,...s},true).loads,t=validate(w);out[k]={pass:t.pass,errors:t.errors,d:f({D1:false}),g:f({GF1:false}),all:Object.values(f({})).every(Boolean)}}return out`);
 assert.equal(r.ask,'');assert.equal(r.saved,off?null:'stay');
 for(const k of ['solve','shop']){const x=r[k];assert.ok(x.pass,x.errors.join());assert.ok(x.all);for(const id of ['SA1','SA2']){assert.equal(x.d[id],!off);assert.equal(x.g[id],true)}for(const id of ['L1','R1','R2']){assert.equal(x.d[id],false);assert.equal(x.g[id],false)}}
});
test('Test fails alarms that go off with D1 after they were told to stay on',()=>{
 const r=json(`const b=shopBoard();boardSetup(b);setSmokes(b,'D1',true);const w=solve(b),a=validate(w).pass;setSmokes(w,'D1',false);return [a,validate(w).errors]`);
 assert.equal(r[0],true);assert.deepEqual(r[1].map(m=>/goes off with D1/.test(m)),[true,true])
});
test('A new part joins the setup, and removing the GFCI takes its choices away',()=>{
 const r=json(`const b=shopBoard();boardSetup(b);setSmokes(b,'D1',true);add(b,'light',680,260);add(b,'smoke',680,620);b.requirements.L2='S1';const n=boardSetup(b).length,one=[b.gfci.L2,b.cutoffs.L2,b.cutoffs.SA3];removePart(b,'GF1');boardSetup(b);return [n>0,one,b.gfci??null,b.cutoffs.L2]`);
 assert.deepEqual(r,[true,[true,'D1','D1'],null,'D1'])
});
test('Choices already made, lessons, two GFCIs and dedicated circuits are left alone',()=>{
 const r=json(`const own=shopBoard();own.gfci={R1:true};const a=boardSetup(own);const two=shopBoard(['gfci',680,80]);boardSetup(two);const ded=shopBoard();ded.circuits={R1:'own'};const c=boardSetup(ded);const les=shopBoard();les.exercise='three-way';const d=boardSetup(les);const tight=shopBoard();tight.rules={auto:false,amps:5};const e=boardSetup(tight);const bare=place([['panel',80,80],['light',300,80,'always']]),f=boardSetup(bare);return {own:[a,own.setup,own.gfci],two:two.gfci??null,ded:c,les:d,tight:e,bare:[f,bare.setup??null]}`);
 assert.deepEqual(r,{own:[[],'own',{R1:true}],two:null,ded:[],les:[],tight:[],bare:[[],null]})
});
test('A disconnect fed from the GFCI cannot carry the alarms',()=>{
 const r=json(`const b=place([['panel',80,80],['gfci',80,260],['disconnect',80,440],['light',280,440,'always'],['smoke',480,440]]);b.setup='own';b.gfci={L1:true};b.cutoffs={L1:'D1',SA1:'D1'};try{solve(b);return ''}catch(e){return e.message}`);
 assert.match(r,/cannot be fed from a GFCI/)
});

test('Wiring already on the wall is asked about, not overruled',()=>{
 const r=json(`const b=place([['panel',80,80],['gfci',80,260],['light',280,260,'always'],['light',480,260,'always']]),w=solve(b),n=boardSetup(w),clash=setupClash(w);boardSetup(w,true);const right=solve(w);delete right.setup;delete right.gfci;return {n,clash,forced:w.setup,fits:boardSetup(right).length,setup:right.setup}`);
 assert.deepEqual(r,{n:[],clash:['L1','L2'],forced:'auto',fits:1,setup:'auto'})
});
