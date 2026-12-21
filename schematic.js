function schematic(b) {
  const blockWidth=100, spacing=188, columns=5;
  const row=Math.max(165,...b.parts.map(p=>105+16*terminalsOf(p).length));
  const nodes=new Map(b.parts.map((p,i)=>[p.id,{p,x:40+(i%columns)*spacing,y:45+Math.floor(i/columns)*row}]));
  const height=Math.max(b.height,Math.ceil(nodes.size/columns)*row+30);
  const terminalY=(node,t)=>node.y+33+terminalsOf(node.p).indexOf(t)*16;
  const color={Black:'#293332',White:'#747b82',Red:'#a73d30',Green:'#367552',Blue:'#2f6fc4',Armor:'#8b9796'};
  let lines='',devices='';
  b.routes.forEach((r,i)=>{
    const a=nodes.get(r.a),z=nodes.get(r.z);
    const armor=r.bx&&[r.a,r.z].every(id=>postsOf(partOf(b,id)).includes('G'))?[{color:'Armor',a:'G',z:'G'}]:[];
    [...r.cores,...armor].forEach((c,j)=>{
      if(!committed(b,r,c,'a')||!committed(b,r,c,'z'))return;
      const x=a.x+blockWidth,end=z.x,y=terminalY(a,c.a),ey=terminalY(z,c.z);
      const lane=15+((i*3+j)%9)*3,track=Math.max(a.y,z.y)+row-70+((i+j)%10)*4;
      lines+=`<path data-route="${esc(r.id)}" d="M${x} ${y}h${lane}V${track}H${end-lane}V${ey}H${end}" fill="none" stroke="${color[c.color]}" stroke-width="2"${c.color==='Armor'?' stroke-dasharray="6 4"':''} />`;
    });
  });
  for(const {p,x,y} of nodes.values()){
    const terms=terminalsOf(p);
    devices+=`<g data-part="${p.id}" transform="translate(${x},${y})"><rect width="100" height="${39+16*terms.length}" rx="4" fill="#f6f6eb" stroke="#4f5954"/><rect width="100" height="20" rx="3" fill="#36443f"/><text x="7" y="14" fill="#fff" font-size="12">${p.id} · ${({jbox:'box',switch3:'3-way',photocell:'photo',switch4:'4-way',gfci:'GFCI'})[p.type]||p.type}</text>`;
    terms.forEach((t,i)=>{const h=33+i*16;devices+=`<path d="M0 ${h}h8m84 0h8" stroke="#444"/><text x="12" y="${h+4}" font-size="11">${t}</text>${getSplice(b,p.id,t)?(getSplice(b,p.id,t).tight?'<text x="62" y="'+(h+4)+'" font-size="9">cap</text>':'<text x="38" y="'+(h+4)+'" font-size="9" fill="#a0521a">no cap</text>'):'<text x="79" y="'+(h+4)+'" font-size="11">'+t+'</text>'}`});
    devices+='</g>';
  }
  return `<svg width="${b.width}" height="${b.height}" viewBox="0 0 1000 ${height}"><rect width="100%" height="100%" fill="#e8ebe2"/>${lines}${devices}</svg>`;
}

