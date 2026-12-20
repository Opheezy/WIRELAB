const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defs=`<defs><linearGradient id="metal"><stop stop-color="#636d70"/><stop offset=".46" stop-color="#aab0ae"/><stop offset="1" stop-color="#616a69"/></linearGradient><linearGradient id="ivory" x2=".3" y2="1"><stop stop-color="#fff9e8"/><stop offset=".7" stop-color="#d7cfba"/><stop offset="1" stop-color="#a7a191"/></linearGradient><radialGradient id="bulb" cx=".35" cy=".28" r=".8"><stop stop-color="white"/><stop offset=".58" stop-color="#f2eddc"/><stop offset=".87" stop-color="#cec9b6"/><stop offset="1" stop-color="#aaa89c"/></radialGradient><pattern id="grain" width="881" height="141" patternUnits="userSpaceOnUse"><filter id="fiber"><feTurbulence type="fractalNoise" baseFrequency=".004 .2" numOctaves="3"/></filter><rect width="881" height="141" filter="url(#fiber)" opacity=".24"/></pattern><filter id="shadow" x="-50%" y="-50%" width="210%" height="220%"><feDropShadow dx="2" dy="5" stdDeviation="3" flood-opacity=".44"/></filter></defs>`;
const screw=(x,y)=>`<circle cx="${x}" cy="${y}" r="2.8" fill="#a09c8f"/><path d="M${x-1.6} ${y+1}l3.2 -2" stroke="#555951"/></path>`.replace('</path>','');
const capInk={orange:'#e8873a',yellow:'#f0c83c',red:'#c8402f'};
const OCTAGON=s=>[[-.414,-1],[.414,-1],[1,-.414],[1,.414],[.414,1],[-.414,1],[-1,.414],[-1,-.414]].map(([x,y])=>(x*s).toFixed(1)+','+(y*s).toFixed(1)).join(' ');
// The box a device is mounted in, with its knockouts around the rim.
function enclosureArt(t){
 const kind=enclosureOf(t),e=ENCLOSURES[kind];if(kind==='connector')return '';
 const holes=[...e.tb.flatMap(x=>[[x,7-e.h],[x,e.h-7]]),...e.lr.flatMap(y=>[[7-e.w,y],[e.w-7,y]])].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.6" fill="#8d9695" stroke="#434c4e" stroke-width="1.3"/>`).join('');
 return (kind==='octagon'?`<polygon points="${OCTAGON(44)}" fill="url(#metal)" stroke="#434c4e" stroke-width="1.5" stroke-linejoin="round"/>`
  :kind==='gang'?`<path d="M-9 -56h18v112h-18z" fill="#7d8685" stroke="#434c4e"/><rect x="-34" y="-50" width="68" height="100" rx="3" fill="url(#metal)" stroke="#434c4e" stroke-width="1.5"/>`
  :'<rect x="-46" y="-72" width="92" height="144" rx="3" fill="url(#metal)" stroke="#434c4e" stroke-width="1.5"/>')+holes
}
const enclosureInside=t=>enclosureArt(t)+(enclosureOf(t)==='octagon'?`<polygon points="${OCTAGON(31)}" fill="#39434a"/>`:t==='panel'?'<rect x="-31" y="-57" width="62" height="114" rx="3" fill="#39434a"/>':t==='splice'?art(t):'<rect x="-21" y="-36" width="42" height="72" rx="3" fill="#39434a"/>');
function boxArt(p){
 const s=p?.splices||[];
 return enclosureArt('jbox')+(p?.open
 ?`<polygon points="${OCTAGON(31)}" fill="#252c2e"/>${s.slice(0,9).map((s,i)=>`<circle cx="${-15+i%3*15}" cy="${-14+Math.floor(i/3)*14}" r="5.5" fill="${s.tight?capInk[s.cap]:'none'}" stroke="${s.tight?'#fff6':'#f0bb62'}" stroke-dasharray="${s.tight?'0':'3 2'}"/>`).join('')}<g transform="translate(50,-46) rotate(16)"><polygon points="${OCTAGON(27)}" fill="url(#metal)" stroke="#555"/>${screw(-16,0)+screw(16,0)}</g>`
 :`<polygon points="${OCTAGON(31)}" fill="#a9b0ae" stroke="#4b5355"/>${screw(-21,0)+screw(21,0)}<circle r="7" fill="none" stroke="#6a7372" stroke-width="1.5"/>`)}
function art(t,on=false,p){if(t==='jbox')return boxArt(p);
if(t==='light')return (on?'<circle r="56" fill="#ffdb53" opacity=".45"/>':'')+enclosureArt(t)+`<g transform="scale(.82)"><ellipse cy="4" rx="35" ry="31" fill="#a7a698"/><ellipse rx="35" ry="31" fill="url(#ivory)" stroke="#99978b"/><ellipse rx="25" ry="22" fill="#c6c3b6"/>${screw(-28,0)+screw(28,0)}<circle cy="-4" r="21" fill="${on?'#ffe58c':'url(#bulb)'}" stroke="#b0ad9d"/></g>`;
if(t==='splice')return '<rect x="-21" y="-13" width="42" height="26" rx="5" fill="#d8cfc0"/><path d="M-13 -10v18m13 -18v18m13 -18v18" stroke="#e89128" stroke-width="8"/>';
if(t==='panel')return enclosureArt(t)+`<rect x="-32" y="-58" width="64" height="101" rx="2" fill="#394047"/><rect x="-25" y="-51" width="50" height="16" fill="#edb955"/><text y="-40" text-anchor="middle" font-size="8" font-weight="bold">⚡ MAIN</text>${[-22,-3,16].map(y=>`<rect x="-22" y="${y}" width="44" height="14" rx="2" fill="#181e21"/><path d="M-6 ${y+4}h13" stroke="#898f8d" stroke-width="4"/>`).join('')}</text>`.replace('</text></text>','</text>').replace(/<\/text>$/,'');
let plate=enclosureArt(t)+`<rect x="-22" y="-36" width="45" height="74" rx="4" fill="#908e80"/><rect x="-23" y="-38" width="45" height="74" rx="4" fill="url(#ivory)" stroke="#989383"/>`;
return plate+(t.startsWith('switch')?`${screw(0,-29)+screw(0,27)}<rect x="-10" y="-16" width="20" height="32" rx="2" fill="#928d80"/><path d="${on?'M-8 -15h16v22l-16 6z':'M-8 -10l16 -4v27h-16z'}" fill="url(#ivory)" stroke="#8f8b7e"/>${t==='switch'?'':'<rect x="-14" y="18.5" width="27" height="11" rx="2.5" fill="#3a4143"/><text y="27" x="-.5" text-anchor="middle" font-size="8" font-weight="bold" fill="#ffd894">'+(t==='switch3'?'3':'4')+'-WAY</text>'}`:`${screw(0,0)}${[-18,18].map(y=>`<g transform="translate(0,${y})"><rect x="-15" y="-14" width="30" height="28" rx="9" fill="#ddd6c2" stroke="#aca797"/><path d="M-6 -7v8m11 -7v7" stroke="#4c4b44" stroke-width="3"/><path d="M-3 8q0 -7 6 -2v3h-6" fill="#54534c"/></g>`).join('')}`)}
const mini=(t,p)=>`<svg viewBox="-54 -80 108 160" aria-hidden="true">${art(t,false,p)}</svg>`;
const partEntries=(b,p)=>b.routes.flatMap(r=>['a','z'].filter(k=>r[k]===p.id).map(k=>({r,k,entry:cableEntry(b,r,k)})));
// 14/3 carries a red stripe so it stands apart from 14/2 at a glance.
const JACKET={'14/2':'#f3efe0','14/3':'#f3efe0'},WIRE={Black:'#303637',White:'#fff6e8',Green:'#327454',Red:'#b8452f'};
function cableArt(d,r){
 const kind=cableKind(r),one=r.cores.length===1,line=(c,w)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
 return line('#8a6a45',13)+(one?line('#2c3233',5.5)+line(WIRE[r.cores[0].color],3.5):line('#3d4243',9)+line(JACKET[kind]||'#c9c7ba',6.5)+(kind==='14/3'?line('#c8402f',1.8):''))
}
// The label goes on the longest straight stretch, where no other cable crosses under it.
function cableTag(points,r,others){
 let best=null;for(let i=1;i<points.length;i++){const [a,z]=[points[i-1],points[i]],l=Math.abs(a[0]-z[0])+Math.abs(a[1]-z[1]);const up=a[0]===z[0];if(l<62)continue;
  for(const f of [.5,.35,.65,.22,.78]){if(l*Math.min(f,1-f)<24)continue;const x=a[0]+(z[0]-a[0])*f,y=a[1]+(z[1]-a[1])*f,w=up?14:22,h=up?22:14;
   const clear=!others.some(o=>o.some((q,n)=>n&&Math.min(q[0],o[n-1][0])<x+w&&Math.max(q[0],o[n-1][0])>x-w&&Math.min(q[1],o[n-1][1])<y+h&&Math.max(q[1],o[n-1][1])>y-h)),score=l+(clear?1e4:0)-Math.abs(f-.5);if(!best||score>best.score)best={score,x,y,up}}}
 const t=cableKind(r);return best&&CABLES[t]?`<g transform="translate(${best.x},${best.y})${best.up?' rotate(-90)':''}"><rect x="-15" y="-7" width="30" height="14" rx="4" fill="${t==='14/3'?'#9d3325':'#2c3539'}"/><text y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${t}</text></g>`:''
}
function renderWall(b,view,selected){if(view==='Schematic')return schematic(b);let state=evaluate(b);
const M=4000;let base=`<rect x="${-M}" y="${-M}" width="${b.width+2*M}" height="${b.height+2*M}" fill="#cfaa7e"/><rect x="-900" y="-900" width="${b.width+1800}" height="${b.height+1800}" fill="url(#grain)"/>`;
if(b.grid)base+=`<defs><pattern id="dots" width="${b.grid}" height="${b.grid}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".95" fill="#51483a" opacity=".48"/></pattern></defs><rect width="${b.width}" height="${b.height}" fill="url(#dots)"/>`;base+=`<rect width="${b.width}" height="${b.height}" rx="10" fill="none" stroke="#6d5233" stroke-opacity=".45" stroke-width="2"/>`;
const runs=cableRuns(b),inner=view==='Connections';
let wires=b.routes.map(r=>{const d=runPath(runs.get(r.id).points);return `<g data-route="${esc(r.id)}" fill="none"><path d="${d}" stroke="transparent" stroke-width="20"/>${inner?`<path d="${d}" stroke="#cfaa7e" stroke-width="${r.cores.length*3.4+7}"/>`+r.cores.map((c,i)=>{const o=(i-(r.cores.length-1)/2)*3.4;return `<path transform="translate(${o},${o})" d="${d}" stroke="${WIRE[c.color]}" stroke-width="2.8" ${!committed(b,r,c,'a')||!committed(b,r,c,'z')?'stroke-dasharray="5 4"':''}/>`}).join(''):cableArt(d,r)}</g>`}).join('');
if(!inner)wires+='<g pointer-events="none">'+b.routes.map(r=>cableTag(runs.get(r.id).points,r,b.routes.filter(q=>q!==r).map(q=>runs.get(q.id).points))).join('')+'</g>';
return defs+base+wires+b.parts.map(p=>{
  const {x,y}=p,o=outline(p),t=tagSpot(b,p);
  const drawing=view==='Cable routing'?enclosureInside(p.type):art(p.type,state.loads[p.id]||p.on,p);
  const clamps=p.type!=='splice'?partEntries(b,p).map(({entry:e})=>{const flat=['left','right'].includes(e.side);return `<rect x="${e.x-x-(flat?5:8)}" y="${e.y-y-(flat?8:5)}" width="${flat?10:16}" height="${flat?16:10}" rx="2" fill="#c9cdc8" stroke="#4d5557"/>`}).join(''):'';
  return `<g data-part="${p.id}" transform="translate(${x},${y})" role="button" aria-label="${names[p.type]} ${p.id}${p.type==='jbox'?(p.open?', lid off':', lid on'):''}">${selected===p.id?'<rect x="${-o.w-7}" y="${-o.h-7}" width="${2*o.w+14}" height="${2*o.h+14}" rx="8" fill="none" stroke="#1d5f96" stroke-width="2.500" stroke-dasharray="5 4"/>':''}<g transform="rotate(${p.angle})" filter="url(#shadow)">${drawing}</g>${clamps}<g transform="translate(${t.x},${t.y})"><rect x="-19" y="-10" width="38" height="18" rx="3" fill="#514a3e"/><text text-anchor="middle" y="3" fill="#fff4db" font-family="monospace" font-size="12">${p.id}</text></g></g>`;
}).join('')}