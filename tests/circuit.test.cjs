const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const memory=new Map(),ctx=vm.createContext({crypto,localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}});
const run=s=>vm.runInContext(s,ctx);
for(const f of ['model','engine','solver'])run(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'));
function check(name,expr){test(name,()=>assert.equal(run('(()=>{let b=solve(assignment("Practical exam"));'+expr+'})()'),true))}
check('Correctly wired lamp responds to its switch','return evaluate(b,{S1:true},true).loads.L1&&!evaluate(b,{S1:false},true).loads.L1');
check('Removing a conductor opens the load','b.routes.find(r=>r.a==="S1").cores=[];return !evaluate(b,{S1:true},true).loads.L1&&!validate(b).pass');
check('Direct short trips circuit model','let r=cable(b,"P1","L1",[],["Black"]);r.cores[0]={color:"Black",a:"L",z:"N"};return evaluate(b,{},true).short');
check('Wrong control assignment fails','add(b,"switch",1,1);b.requirements.L1="S2";return validate(b).errors.some(m=>m.includes("fails required control"))');
check('Unsupported source count cannot pass','add(b,"panel",0,0);return !validate(b).pass&&validate(b).limits.length>0');
check('Solver validates sample board and shared groups','b=board();for(let p of b.parts)if(p.type==="socket"||p.type==="light")b.requirements[p.id]=p.type==="socket"?"always":"S2";return validate(solve(b)).pass&&b.routes.length===0');
check('Moving components preserves all terminals','b.parts[1].x+=212;return validate(b).pass');
check('Project save, load and schema round trip','storage.save(b);return JSON.stringify(checkFile(storage.all()[0]))===JSON.stringify(b)');
check('Routing alone establishes no continuity','b.routes=[];cable(b,"P1","L1");return !evaluate(b,{},true).loads.L1');
check('Missing ground can operate and still fail','b.routes.at(-1).cores.pop();return evaluate(b,{S1:true},true).loads.L1&&!validate(b).pass');
check('Reversed polarity flagged','let p=b.parts.find(p=>p.type==="light");for(let r of b.routes.filter(r=>r.z===p.id))for(let c of r.cores)c.z=({N:"L",L:"N",G:"G"})[c.z];return validate(b).errors.some(m=>m.includes("reversed polarity"))');

