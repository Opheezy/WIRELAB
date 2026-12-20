function evaluate(b,states={},energized=b.power&&!b.tripped&&!b.breakerOpen){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,z)=>{a=find(a);z=find(z);if(a!==z)parent.set(z,a)};
 const issues=[],unsupported=[],loads={},sources=b.parts.filter(p=>p.type==='panel');
 for(const r of b.routes)for(const c of r.cores){let open=false;
 for(const k of ['a','z']){const p=partOf(b,r[k]);if(!p||committed(b,r,c,k)||(!c[k]&&p.type!=='jbox'))continue;open=true;issues.push(p.id+' · '+c.color.toLowerCase()+' conductor from '+r[k==='a'?'z':'a']+(c[k]?' is in '+c[k]+', which has no seated cap':' is loose'))}
 if(['a','z'].some(k=>!c[k]&&partOf(b,r[k])?.type!=='jbox')){issues.push(r.a+' → '+r.z+' · loose '+c.color.toLowerCase()+' conductor');open=true}
 if(open)continue;
 const ok=['a','z'].every(k=>{const p=partOf(b,r[k]);return p&&terminalsOf(p).includes(c[k])});if(!ok){issues.push('Invalid terminal on '+r.a+' → '+r.z);continue}join(committed(b,r,c,'a'),committed(b,r,c,'z'))}
 for(const p of b.parts)for(const s of splicesOf(p))if(s.tight&&!s.spare&&partEnds(b,p.id).filter(e=>e.c[e.k]===s.id).length<2)issues.push(p.id+' · '+s.id+' holds only one conductor');
 for(const p of b.parts)for(const [a,z] of contacts(p,states[p.id]??p.on))join(key(p.id,a),key(p.id,z));
 if(sources.length!==1){unsupported.push('Exactly one breaker panel is required');return {issues,unsupported,loads,short:false}}
 const net=(p,t)=>find(key(p.id,t)),src=sources[0],l=net(src,'L'),n=net(src,'N'),g=net(src,'G'),short=l===n||l===g;
 if(short)issues.push(src.id+' · line short to '+(l===n?'neutral':'ground'));
 if(n===g)issues.push(src.id+' · neutral and equipment ground connected downstream');
 for(const r of b.routes)for(const c of r.cores){
   const a=committed(b,r,c,'a'),z=committed(b,r,c,'z');if(c.color==='Green'&&a&&z&&find(a)!==g)issues.push(r.a+' → '+r.z+' · grounding conductor outside ground net');
 }
 for(const p of b.parts){if(TYPES[p.type].includes('G')&&net(p,'G')!==g)issues.push(p.id+' · open equipment ground');
 if(!['light','socket'].includes(p.type))continue;
 const a=net(p,'L'),z=net(p,'N'),reverse=a===n&&z===l;
 if(reverse)issues.push(p.id+' · reversed polarity');
 if(z!==n&&!reverse)issues.push(p.id+' · missing neutral return');
 if(![l,n,g].includes(a)&&![l,n,g].includes(z)&&a!==z)unsupported.push(p.id+' · floating load network');
 loads[p.id]=!!(energized&&!short&&((a===l&&z===n)||reverse))}
 return {issues,unsupported,loads,short}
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
 const rest={};
 for(let i=0;i<(sw.length>8?1:2**sw.length);i++){const states=Object.fromEntries(sw.map((s,j)=>[s.id,!!(i&(1<<j))])),r=evaluate(b,states,true);
 r.issues.forEach(x=>errors.add(x));r.unsupported.forEach(x=>limits.add(x));
 for(const p of loads){let req=b.requirements[p.id],ids=controlIds(b,req);if(!ids)continue;if(i===0)rest[p.id]=r.loads[p.id];
  const want=!ids.length||(ids.length===1&&partOf(b,ids[0]).type==='switch'?states[ids[0]]:ids.reduce((v,id)=>v!==states[id],rest[p.id]));if(r.loads[p.id]!==want)errors.add(p.id+' · fails required control ('+req+')')}}
 return {errors:[...errors],limits:[...limits],pass:!errors.size&&!limits.size}
}

