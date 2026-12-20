function terminalInspector(id,terminal) {
  const p=b.parts.find(q=>q.id===id);
  dialog(id+' · terminal '+terminal);
  el('p','Tap a conductor end to attach it to this terminal or disconnect it.');
  let count=0;
  for(const r of b.routes){
    const end=r.a===id?'a':r.z===id?'z':null;
    if(!end)continue;
    const other=end==='a'?'z':'a';
    for(const c of r.cores){
      count++;
      const attached=c[end]===terminal;
      btn((attached?'Disconnect':'Attach')+' '+c.color.toLowerCase()+' · '+id+' → '+r[other]+' · '+(c[end]||'open'),()=>{
        const ref=r.id+':'+c.id+':'+end;edit(()=>attached?releaseEnd(b,id,ref):attachEnd(b,id,ref,terminal));
        terminalInspector(id,terminal);
      });
    }
  }
  if(!count)el('p','Route a cable to this component first.');
  btn('Back to '+names[p.type],()=>inspect(id));
}

