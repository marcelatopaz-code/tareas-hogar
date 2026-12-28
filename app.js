const $=s=>document.querySelector(s), COL=['#ff4fd8','#22e4ff','#8dff6a','#ffd166','#b48cff','#ff8a5c'];
const DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const NUBE=!!CONFIG.key;
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const mas=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const esc=t=>String(t).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
function leer(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
function guardar(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
let codigo=new URLSearchParams(location.hash.slice(1)).get('casa')||leer('casa-codigo')||crypto.getRandomValues(new Uint32Array(3)).join('-');
guardar('casa-codigo',codigo);
let offset=0, acum={}, personas=['Marcela','Lucho'], cards=[], arrastre=null;
const lunes=()=>{const h=new Date();h.setHours(12,0,0,0);return mas(h,-((h.getDay()+6)%7)+7*offset)};
const futuro=d=>iso(mas(lunes(),d))>iso(new Date());
const base=()=>PLANTILLA.flatMap((t,i)=>t.d.map((p,d)=>p===null?null:{id:`${iso(lunes())}_${String(i).padStart(2,'0')}_${d}`,dia:d,persona:p,nombre:t.t,puntos:t.pts}).filter(Boolean));
async function rpc(fn,body){
  const r=await fetch(`${CONFIG.url}/rest/v1/rpc/${fn}`,{method:'POST',headers:{apikey:CONFIG.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error(r.status);const t=await r.text();return t?JSON.parse(t):null;
}
const aviso=t=>$('#estado').textContent=t;
let turno=0;
async function cargar(){
  const n=++turno, sem=iso(lunes());
  if(!NUBE){
    personas=leer('casa-personas')||personas; cards=leer('casa-'+sem)||base();
    aviso('Modo de prueba: los cambios quedan solo en este dispositivo.');acum=sumaLocal();return pintar();
  }
  try{
    const r=await rpc('casa_abrir',{p_codigo:codigo,p_semana:sem,p_tarjetas:base(),p_personas:personas});
    if(n!==turno||arrastre)return;
    personas=r.personas;cards=r.tarjetas||[];acum=r.acumulado||{};aviso('');pintar();
  }catch{aviso('Sin conexión con la nube: no se puede sincronizar.')}
}
async function mover(movs){
  movs=movs.filter(m=>{const c=cards.find(c=>c.id===m.id);return c});
  if(!movs.length)return;
  turno++;
  for(const m of movs)Object.assign(cards.find(c=>c.id===m.id),m);
  pintar();
  if(!NUBE)return guardar('casa-'+iso(lunes()),cards);
  try{await rpc('casa_mover',{p_codigo:codigo,p_movs:movs})}catch{aviso('El cambio no se guardó. Revisa la conexión.')}
  cargar();
}
function sumaLocal(){
  const a={};
  for(const k of Object.keys(localStorage))if(/^casa-\d{4}-/.test(k))for(const c of leer(k)||[])if(c.hecha)a[c.persona]=(a[c.persona]||0)+c.puntos;
  return a;
}
async function marcar(c){
  turno++;c.hecha=!c.hecha;
  acum[c.persona]=(acum[c.persona]||0)+(c.hecha?c.puntos:-c.puntos);
  pintar();
  if(!NUBE)return guardar('casa-'+iso(lunes()),cards);
  try{await rpc('casa_marcar',{p_codigo:codigo,p_id:c.id,p_hecha:c.hecha})}catch{aviso('No se guardó. Revisa la conexión.')}
  cargar();
}
function diferencia(){
  const t=personas.map((p,i)=>({p,v:acum[i]||0})).sort((a,b)=>b.v-a.v);
  const tot=t.map(x=>`${esc(x.p)} ${x.v}`).join(' · ');
  const dif=t.length<2||t[0].v===t[1].v?'Van empatados en el primer lugar':t.slice(1).map(x=>`${esc(t[0].p)} lleva ${t[0].v-x.v} ${t[0].v-x.v===1?'punto':'puntos'} más que ${esc(x.p)}`).join('<br>');
  return `<strong>Acumulado</strong><br>${tot}<br>${dif}`;
}
function pintar(){
  const L=lunes(),f=d=>d.toLocaleDateString('es-CL',{day:'numeric',month:'short'});
  $('#sem').textContent=`${f(L)} – ${f(mas(L,6))}`;
  const suma=l=>l.reduce((a,c)=>a+c.puntos,0), asig=personas.map((_,i)=>suma(cards.filter(c=>c.persona===i)));
  const pts=personas.map((_,i)=>suma(cards.filter(c=>c.persona===i&&c.hecha)));
  $('#acum').innerHTML=diferencia();
  $('#score').innerHTML=personas.map((p,i)=>`<div style="--c:${COL[i%6]}">${esc(p)}<b>${pts[i]}</b>hechos de ${asig[i]}</div>`).join('');
  $('#balanza').innerHTML=pts.map((v,i)=>`<i style="--c:${COL[i%6]};flex:${v} 0 0"></i>`).join('');
  const abiertos=new Set([...document.querySelectorAll('details[open]')].map(e=>e.dataset.k));
  $('#dias').innerHTML=DIAS.map((n,d)=>{
    const hoy=iso(mas(L,d))===iso(new Date()), fut=hoy||futuro(d), cuerpo=`<div class="lanes">${personas.map((p,i)=>`<div class="lane" data-d="${d}" data-p="${i}" style="--c:${COL[i%6]}"><h3>${esc(p)} · ${cards.filter(c=>c.dia===d&&c.persona===i).reduce((a,c)=>a+c.puntos,0)}</h3>${cards.filter(c=>c.dia===d&&c.persona===i).map(c=>`<div class="card ${c.hecha?'hecha':''}" data-id="${c.id}"><span class="g">⠿</span><span class="n">${esc(c.nombre)}</span><small>${c.puntos}</small><button class="ok" aria-pressed="${!!c.hecha}" aria-label="Hecha">✓</button></div>`).join('')}</div>`).join('')}</div>`;
    const t=`${hoy?'Hoy · ':''}${n} ${f(mas(L,d))}`, k=iso(mas(L,d));
    return fut?`<h2>${t}</h2>${cuerpo}`:`<details data-k="${k}" ${abiertos.has(k)?'open':''}><summary><h2 style="display:inline-block">${t}</h2></summary>${cuerpo}</details>`;
  }).join('');
}
function chispas(x,y){for(let i=0;i<18;i++){const e=document.createElement('i');e.className='chispa';e.style.cssText=`left:${x}px;top:${y}px;background:${COL[i%6]}`;document.body.append(e);requestAnimationFrame(()=>requestAnimationFrame(()=>{e.style.transform=`translate(${Math.cos(i/18*6.28)*80}px,${Math.sin(i/18*6.28)*80}px)`;e.style.opacity=0}));setTimeout(()=>e.remove(),800)}}
// arrastrar (mouse y dedo)
const dias=$('#dias');
const lane=(x,y)=>{const l=document.elementFromPoint(x,y)?.closest('.lane');return l||null};
dias.addEventListener('pointerdown',e=>{
  const g=e.target.closest('.g');if(!g||arrastre)return;const c=g.parentElement;
  e.preventDefault();const ghost=c.cloneNode(true);ghost.classList.add('ghost');document.body.append(ghost);
  arrastre={id:c.dataset.id,ghost,x:e.clientX,y:e.clientY};sigue();
  const tic=setInterval(()=>{if(!arrastre)return clearInterval(tic);if(arrastre.y<80)scrollBy(0,-14);else if(arrastre.y>innerHeight-80)scrollBy(0,14);sigue()},30);
});
function sigue(){const a=arrastre;a.ghost.style.left=a.x-20+'px';a.ghost.style.top=a.y-25+'px';document.querySelectorAll('.over').forEach(l=>l.classList.remove('over'));lane(a.x,a.y)?.classList.add('over')}
addEventListener('pointermove',e=>{if(arrastre){arrastre.x=e.clientX;arrastre.y=e.clientY;sigue()}});
function soltar(e){
  if(!arrastre)return;const a=arrastre;arrastre=null;a.ghost.remove();
  const l=e.type==='pointerup'&&lane(e.clientX,e.clientY);document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));
  if(l){mover([{id:a.id,dia:+l.dataset.d,persona:+l.dataset.p}]);chispas(e.clientX,e.clientY)}
}
addEventListener('pointerup',soltar);addEventListener('pointercancel',soltar);
// alternativa sin arrastrar: tocar el nombre
dias.addEventListener('click',e=>{
  const ok=e.target.closest('.ok');
  if(ok){const c=cards.find(c=>c.id===ok.parentElement.dataset.id);if(!c.hecha)chispas(e.clientX,e.clientY);return marcar(c)}
  const n=e.target.closest('.n');if(!n)return;
  const c=cards.find(c=>c.id===n.parentElement.dataset.id),d=$('#dlg');
  d.innerHTML=`<strong>${esc(c.nombre)}</strong>`+DIAS.map((x,i)=>personas.map((p,j)=>`<button data-d="${i}" data-p="${j}">${x} · ${esc(p)}</button>`).join('')).join('')+'<button>Cancelar</button>';
  d.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;d.close();if(b.dataset.d)mover([{id:c.id,dia:+b.dataset.d,persona:+b.dataset.p}])};
  d.showModal();
});
$('#sortear').onclick=()=>{
  const libres=cards.filter(c=>!c.hecha);
  if(!libres.length)return;
  if(!confirm('Se repartirán al azar las tareas pendientes de la semana, equilibrando puntos. ¿Seguimos?'))return;
  const tot=personas.map((_,i)=>cards.filter(c=>c.persona===i&&c.hecha).reduce((a,c)=>a+c.puntos,0));
  mover(libres.map(c=>({c,r:Math.random()})).sort((a,b)=>b.c.puntos-a.c.puntos||a.r-b.r).map(({c})=>{
    const min=Math.min(...tot),op=tot.map((v,i)=>v===min?i:-1).filter(i=>i>=0),p=op[Math.random()*op.length|0];
    tot[p]+=c.puntos;return{id:c.id,dia:c.dia,persona:p}}));
  chispas(innerWidth/2,innerHeight/2);
};
$('#mas').onclick=async()=>{
  const n=prompt('Nombre de la nueva persona');if(!n?.trim()||personas.length>=6)return;
  personas=[...personas,n.trim().slice(0,20)];
  if(!NUBE)guardar('casa-personas',personas);else try{await rpc('casa_personas',{p_codigo:codigo,p_personas:personas})}catch{aviso('No se pudo guardar la persona.')}
  pintar();
};
$('#inv').onclick=async()=>{
  if(!NUBE)return alert('Primero hay que activar la sincronización en la nube.');
  const url=`${location.origin}${location.pathname}#casa=${codigo}`;
  try{if(navigator.share)await navigator.share({title:'Casa 2.0',url});else{await navigator.clipboard.writeText(url);alert('Enlace copiado')}}catch{}
};
$('#ant').onclick=()=>{offset--;cargar()};$('#sig').onclick=()=>{offset++;cargar()};
cargar();
if(NUBE)setInterval(()=>{if(!document.hidden&&!arrastre&&!$('#dlg').open)cargar()},5000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
