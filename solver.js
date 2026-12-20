function solve(original){
 const b=clone(original),panels=b.parts.filter(p=>p.type==='panel');if(panels.length!==1)throw Error('Place exactly one breaker panel.');
 if(b.parts.some(p=>p.type==='splice'))throw Error('Automatic routing supports boards without custom splices.');
 const src=panels[0].id;b.routes=[];b.power=false;b.tripped=false;b.breakerOpen=false;
 function link(a,z,pairs){let r=cable(b,a,z,[],pairs.map(p=>p[2]));r.cores.forEach((c,i)=>Object.assign(c,{a:pairs[i][0],z:pairs[i][1]}))}
 for(const s of b.parts.filter(p=>p.type==='switch'))link(src,s.id,[['L','A','Black'],['G','G','Green']]);
 for(const p of b.parts.filter(p=>['socket','light'].includes(p.type))){let req=b.requirements[p.id];if(req!=='always'&&!b.parts.some(s=>s.type==='switch'&&s.id===req))throw Error('Choose a control for '+p.id+'.');
 let pairs=[['N','N','White'],['G','G','Green']];if(req==='always')pairs.unshift(['L','L','Black']);else link(req,p.id,[['B','L','Red']]);link(src,p.id,pairs)}
 const test=validate(b);if(!test.pass)throw Error([...test.errors,...test.limits].join('\n'));b.id=uid();b.name+=' · solution';return b
}
function assignment(mode){let b=board(mode,false);add(b,'panel',180,270);let l=add(b,'light',690,180),s=add(b,'switch',445,365);b.requirements[l.id]=s.id;b.mode=mode;if(mode==='Troubleshooting'){let solved=solve(b);solved.name=mode;solved.routes.at(-1).cores[0].z='';return solved}return b}

