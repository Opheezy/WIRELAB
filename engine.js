function evaluate(b,states={},energized=b.power&&!b.tripped&&!b.breakerOpen){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,z)=>{a=find(a);z=find(z);if(a!==z)parent.set(z,a)};
 const issues=[],unsupported=[],loads={},circuits={},links=[],sources=b.parts.filter(p=>p.type==='panel');
 for(const r of b.routes)for(const c of r.cores){let open=false;
 for(const k of ['a','z']){const p=partOf(b,r[k]);if(!p||committed(b,r,c,k)||(!c[k]&&p.type!=='jbox'))continue;open=true;issues.push(p.id+' · '+c.color.toLowerCase()+' conductor from '+r[k==='a'?'z':'a']+(c[k]?' is in '+c[k]+', which has no seated cap':' is loose'))}
 if(['a','z'].some(k=>!c[k]&&partOf(b,r[k])?.type!=='jbox')){issues.push(r.a+' → '+r.z+' · loose '+c.color.toLowerCase()+' conductor');open=true}
 if(open)continue;
 const ok=['a','z'].every(k=>{const p=partOf(b,r[k]);return p&&terminalsOf(p).includes(c[k])});if(!ok){issues.push('Invalid terminal on '+r.a+' → '+r.z);continue}links.push([committed(b,r,c,'a'),committed(b,r,c,'z'),r,c]);join(...links.at(-1))}
 for(const p of b.parts)for(const s of splicesOf(p))if(s.tight&&!s.spare&&partEnds(b,p.id).filter(e=>e.c[e.k]===s.id).length<2)issues.push(p.id+' · '+s.id+' holds only one conductor');
 for(const p of b.parts)for(const [a,z] of contacts(p,states[p.id]??p.on))join(key(p.id,a),key(p.id,z));
 if(sources.length!==1){unsupported.push('Exactly one breaker panel is required');return {issues,unsupported,loads,circuits,short:false}}
 const net=(p,t)=>find(key(p.id,t)),src=sources[0],hots=hotsOf(src),live=hots.map(t=>net(src,t)),n=net(src,'N'),g=net(src,'G'),short=live.includes(n)||live.includes(g);
 if(short)issues.push(src.id+' · line short to '+(live.includes(n)?'neutral':'ground'));
 live.forEach((l,i)=>{const j=live.indexOf(l);if(j<i)issues.push(src.id+' · circuits '+CIRCUITS[j]+' and '+CIRCUITS[i]+' are connected together')});
 if(n===g)issues.push(src.id+' · neutral and equipment ground connected downstream');
 for(const r of b.routes)for(const c of r.cores){
   const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(c.color==='Green'&&a&&z&&find(a)!==g)issues.push(r.a+' → '+r.z+' · grounding conductor outside ground net');
 }
 for(const p of b.parts){if(TYPES[p.type].includes('G')&&net(p,'G')!==g)issues.push(p.id+' · open equipment ground');
 if(!['light','socket'].includes(p.type))continue;
 const a=net(p,'L'),z=net(p,'N'),reverse=a===n&&live.includes(z),known=[...live,n,g],feed=live.indexOf(reverse?z:a);
 if(feed>=0)circuits[p.id]=CIRCUITS[feed];
 if(reverse)issues.push(p.id+' · reversed polarity');
 if(z!==n&&!reverse)issues.push(p.id+' · missing neutral return');
 if(!known.includes(a)&&!known.includes(z)&&a!==z)unsupported.push(p.id+' · floating load network');
 loads[p.id]=!!(energized&&!short&&((live.includes(a)&&z===n)||reverse))}
 if(hots.length>1&&!short)neutralIssues(b,src,states,links,circuits).forEach(m=>issues.push(m));
 return {issues,unsupported,loads,circuits,short}
}
// Every neutral meets at the panel bar, so that bar is taken apart here. Away from the panel, each circuit's
// neutral must stay separate and return beside its own hot.
function neutralIssues(b,src,states,links,circuits){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},bar=key(src.id,'N'),home=[],out=[];
 for(const [a,z,r,c] of links){
  const ends=[a,z].map((k,i)=>k===bar?bar+i+r.id+c.id:k);if(a===bar||z===bar)home.push([ends[a===bar?0:1],r]);
  const [x,y]=ends.map(find);if(x!==y)parent.set(y,x)}
 for(const p of b.parts)for(const [a,z] of contacts(p,states[p.id]??p.on)){const x=find(key(p.id,a)),y=find(key(p.id,z));if(x!==y)parent.set(y,x)}
 const owners=new Map();
 for(const [node,r] of home){const net=find(node),set=owners.get(net)||new Set();owners.set(net,set);for(const c of r.cores)for(const k of ['a','z'])if(r[k]===src.id&&HOTS.includes(c[k]))set.add(CIRCUITS[HOTS.indexOf(c[k])])}
 for(const set of owners.values())if(set.size>1)out.push(src.id+' · '+[...set].sort().join(' and ')+' share a neutral away from the panel');
 for(const [id,circuit] of Object.entries(circuits)){const set=owners.get(find(key(id,'N')));if(set?.size&&!set.has(circuit))out.push(id+' · neutral borrowed from '+[...set][0]+' on a '+circuit+' load')}
 return out
}
const CHAINS={'single-pole':['S1'],'three-way':['S1','S2'],'four-way':['S1','S2','S3']};
const chainType=(ids,i)=>ids.length===1?'switch':i&&i<ids.length-1?'switch4':'switch3';
function validate(b){
 let errors=new Set(),limits=new Set(),sw=b.parts.filter(isSwitch),loads=b.parts.filter(p=>['light','socket'].includes(p.type));
 if(['Practical exam','Guided practice','Troubleshooting'].includes(b.mode)){
   const chain=CHAINS[b.exercise],need=chain||['S1'];
   for(const [id,type] of [['P1','panel'],...need.map((id,i)=>[id,chainType(need,i)]),['L1','light']])if(!b.parts.some(p=>p.id===id&&p.type===type))errors.add('Assignment requires '+id+' · '+type);
   if(b.requirements.L1!==need.join('+'))errors.add('Assignment requires '+need.join(' and ')+' to control L1');
 }
 if(b.exercise==='junction-box'){
   const boxes=b.parts.filter(p=>p.type==='jbox');if(!boxes.length)errors.add('Assignment requires a junction box');
   for(const p of boxes)if(p.open)errors.add(p.id+' · close the lid');
   const bare=clone(b);for(const p of bare.parts)if(p.type==='jbox')p.splices.forEach(s=>s.tight=false);
   if(evaluate(bare,Object.fromEntries(sw.map(s=>[s.id,true])),true).loads.L1)errors.add('Feed L1 through the junction box')
 }
 if(!loads.length)errors.add('Place at least one load');
 if(sw.length>8)limits.add('Assignment testing supports up to eight switches');
 for(const p of loads)if(!controlIds(b,b.requirements[p.id]))errors.add(p.id+' · specify its required behavior');
 // Multi-location control has no fixed "on" position: every flip of any switch must change the light.
 const rest={},circuits={};
 for(let i=0;i<(sw.length>8?1:2**sw.length);i++){const states=Object.fromEntries(sw.map((s,j)=>[s.id,!!(i&(1<<j))])),r=evaluate(b,states,true);
 r.issues.forEach(x=>errors.add(x));Object.assign(circuits,r.circuits);r.unsupported.forEach(x=>limits.add(x));
 for(const p of loads){let req=b.requirements[p.id],ids=controlIds(b,req);if(!ids)continue;if(i===0)rest[p.id]=r.loads[p.id];
  const want=!ids.length||(ids.length===1&&partOf(b,ids[0]).type==='switch'?states[ids[0]]:ids.reduce((v,id)=>v!==states[id],rest[p.id]));if(r.loads[p.id]!==want)errors.add(p.id+' · fails required control ('+req+')')}}
 for(const p of loads){const want=b.circuits?.[p.id],have=circuits[p.id];if(!want||!have)continue;
  if(want==='own'){if(loads.some(q=>q!==p&&circuits[q.id]===have))errors.add(p.id+' · needs a circuit of its own')}
  else if(have!==want)errors.add(p.id+' · wire it to circuit '+want+', not '+have)}
 return {errors:[...errors],limits:[...limits],circuits,pass:!errors.size&&!limits.size}
}
// --- Board rules. These are planning assumptions, not a code check.
const loadVA=(b,p)=>rulesOf(b)[p.type==='light'?'lightVA':'socketVA'];
const circuitVA=b=>{const r=rulesOf(b);return r.amps*r.volts*r.percent/100};
// Space used in a box, in cubic inches: 2 for each insulated 14 AWG wire, for up to four grounds together
// (and a quarter of that for each extra one), and twice for a switch or receptacle.
const boxSpace=(p,wires,grounds)=>2*(wires+(grounds?1+Math.max(0,grounds-4)/4:0)+(isSwitch(p)||p.type==='socket'?2:0));
const boxLimit=(b,p)=>p.type==='panel'||p.type==='splice'?Infinity:rulesOf(b)[['light','jbox'].includes(p.type)?'octagonBox':'gangBox'];
function checkRules(b,circuits=validate(b).circuits){
 const r=rulesOf(b),out=[],most=circuitVA(b);
 if(r.amps>15)out.push('14/2 and 14/3 Romex need a breaker of 15 A or less');
 for(const c of CIRCUITS){const on=b.parts.filter(p=>circuits[p.id]===c),va=on.reduce((n,p)=>n+loadVA(b,p),0);
  if(va>most)out.push(c+' · '+va+' VA is over the '+most+' VA limit');
  if(r.outlets&&on.length>r.outlets)out.push(c+' · '+on.length+' lights and receptacles, limit '+r.outlets);
  if(r.separate&&new Set(on.map(p=>p.type)).size>1)out.push(c+' · lights and receptacles must be on separate circuits')}
 for(const p of b.parts){const ends=partEnds(b,p.id),green=ends.filter(e=>e.c.color==='Green').length,use=boxSpace(p,ends.length-green,green),max=boxLimit(b,p);if(ends.length&&use>max+1e-9)out.push(p.id+' · box is over full, '+use+' of '+max+' cubic inches')}
 return out
}

