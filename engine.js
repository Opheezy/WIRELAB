function evaluate(b,states={},energized=b.power&&!b.tripped&&!b.breakerOpen){
 const parent=new Map(),find=k=>{while(parent.has(k))k=parent.get(k);return k},join=(a,z)=>{a=find(a);z=find(z);if(a!==z)parent.set(z,a)};
 const issues=[],unsupported=[],loads={},sources=b.parts.filter(p=>p.type==='panel');
 for(const r of b.routes)for(const c of r.cores){if(!c.a||!c.z){issues.push(r.a+' → '+r.z+' · loose '+c.color.toLowerCase()+' conductor');continue}
 const ok=['a','z'].every(k=>TYPES[b.parts.find(p=>p.id===r[k])?.type]?.includes(c[k]));if(!ok){issues.push('Invalid terminal on '+r.a+' → '+r.z);continue}join(key(r.a,c.a),key(r.z,c.z))}
 for(const p of b.parts)if(p.type==='switch'&&(states[p.id]??p.on))join(key(p.id,'A'),key(p.id,'B'));
 if(sources.length!==1){unsupported.push('Exactly one breaker panel is required');return {issues,unsupported,loads,short:false}}
 const net=(p,t)=>find(key(p.id,t)),src=sources[0],l=net(src,'L'),n=net(src,'N'),g=net(src,'G'),short=l===n||l===g;
 if(short)issues.push(src.id+' · line short to '+(l===n?'neutral':'ground'));
 if(n===g)issues.push(src.id+' · neutral and equipment ground connected downstream');
 for(const r of b.routes)for(const c of r.cores){
   if(c.color==='Green'&&c.a&&c.z&&find(key(r.a,c.a))!==g)issues.push(r.a+' → '+r.z+' · grounding conductor outside ground net');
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
function validate(b){
 let errors=new Set(),limits=new Set(),sw=b.parts.filter(p=>p.type==='switch'),loads=b.parts.filter(p=>['light','socket'].includes(p.type));
 if(['Practical exam','Guided practice','Troubleshooting'].includes(b.mode)){
   for(const [id,type] of [['P1','panel'],['S1','switch'],['L1','light']])if(!b.parts.some(p=>p.id===id&&p.type===type))errors.add('Assignment requires '+id+' · '+type);
   if(b.requirements.L1!=='S1')errors.add('Assignment requires S1 to control L1');
 }
 if(!loads.length)errors.add('Place at least one load');
 if(sw.length>8)limits.add('Assignment testing supports up to eight switches');
 for(const p of loads)if(!['always',...sw.map(s=>s.id)].includes(b.requirements[p.id]))errors.add(p.id+' · specify its required behavior');
 for(let i=0;i<(sw.length>8?1:2**sw.length);i++){const states=Object.fromEntries(sw.map((s,j)=>[s.id,!!(i&(1<<j))])),r=evaluate(b,states,true);
 r.issues.forEach(x=>errors.add(x));r.unsupported.forEach(x=>limits.add(x));
 for(const p of loads){let req=b.requirements[p.id];if(req&&r.loads[p.id]!==!!(req==='always'||states[req]))errors.add(p.id+' · fails required control ('+req+')')}}
 return {errors:[...errors],limits:[...limits],pass:!errors.size&&!limits.size}
}

