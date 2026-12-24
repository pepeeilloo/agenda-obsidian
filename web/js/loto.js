/* ---------- el loto ---------- */
// Una flor que se abre de 0 a 1. La abertura va en --open, así que cambiarla la anima
const LOTO = [[-84,"o"],[84,"o"],[-60,"o"],[60,"o"],[-38,"m"],[38,"m"],[-18,"i"],[18,"i"],[0,"c"]];
const lotoSVG = (open, leaf=true) => `<svg class="loto" viewBox="-60 -56 120 76" aria-hidden="true" style="--open:${open.toFixed(3)}">${leaf ? `<path class="leaf" d="M-52 6C-52 -2 -26 -7 0 -7S52 -2 52 6 26 18 0 18 -52 14 -52 6Z"/>` : ""}${LOTO.map(([a,c]) => `<path class="pe ${c}" style="--a:${a}deg" d="M0 5C-13 -7 -14 -31 0 -47C14 -31 13 -7 0 5Z"/>`).join("")}</svg>`;
// Los lotos se abren al salir el sol y se cierran al ponerse
function lotoOpen(h, sr, ss){ return Math.max(0, Math.min(1, (h-sr+.4)/1.6, (ss+.4-h)/1.6)); }
const isOwl = (d=new Date()) => d.getHours() >= 2 && d.getHours() < 5;
function isBirthday(b, d=new Date()){
  const y = d.getFullYear(), leap = new Date(y,1,29).getMonth() === 1;
  return !!b && (b === "02-29" && !leap ? "02-28" : b) === iso(d).slice(5);
}
const bday = () => isBirthday(DATA.settings?.birthday);
const MUD = "Sin barro no hay loto.";

const FROG = `<svg class="frog" viewBox="-40 -40 80 56" aria-hidden="true"><path class="leaf" d="M-38 6C-38 0 -18 -4 0 -4S38 0 38 6 18 15 0 15 -38 12 -38 6Z"/><g class="fr"><path d="M-21 6C-27 0 -24 -9 -16 -9L-10 5ZM21 6C27 0 24 -9 16 -9L10 5Z" fill="#4f9a4a"/><path d="M-17 5C-20 -8 -15 -22 0 -22S20 -8 17 5Q0 11 -17 5Z" fill="#6dbb5c"/><path d="M-10 6C-11 -3 -6 -9 0 -9S11 -3 10 6Q0 9 -10 6Z" fill="#cfeaa8"/><circle cx="-9" cy="-22" r="6.5" fill="#6dbb5c"/><circle cx="9" cy="-22" r="6.5" fill="#6dbb5c"/><g class="eye"><circle cx="-9" cy="-22.5" r="3.2" fill="#16241a"/><circle cx="9" cy="-22.5" r="3.2" fill="#16241a"/></g><path d="M-8 -13Q0 -8 8 -13" fill="none" stroke="#2c5a30" stroke-width="1.6" stroke-linecap="round"/></g></svg>`;

const REEDS = `<svg class="reeds" viewBox="0 0 90 130" aria-hidden="true"><path d="M58 132C57 96 50 70 30 46C46 70 52 98 53 132ZM66 132C66 88 62 48 52 14C58 50 61 90 61 132ZM74 132C75 84 80 44 92 12C76 46 70 86 69 132ZM82 132C84 104 90 84 104 66C86 82 79 104 77 132ZM50 132C48 112 42 98 26 84C39 99 44 114 45 132Z"/><path d="M71 130Q73 70 68 2" class="st"/><path d="M69.5 34L68.3 12" class="tip"/></svg>`;
// Lo que flota en el agua: el loto grande, abierto según la hora, y los días sin nada, más lotos y una rana
let taps = [];
function pondLife(el, h, sr, ss, calm){
  const o = lotoOpen(h, sr, ss), b = make(`<button class="lotus" tabindex="-1" aria-label="Loto">${lotoSVG(o)}</button>`), now = el.querySelector(".now");
  b.onclick = () => {
    const n = Date.now(); taps = [...taps.filter(t => n - t < 4000), n];
    if (taps.length >= 7){ taps = []; petals(); } else b.firstElementChild.animate?.([{rotate:"0deg"},{rotate:"-5deg"},{rotate:"4deg"},{rotate:"0deg"}], {duration:500, easing:"ease-out"});
  };
  // [izquierda %, abajo px, ancho px]; los de más atrás, más pequeños
  const far = calm ? [[51,70,40],[69,64,50],[77,34,76],[84,72,36],[91,46,62]] : [[50.5,72,34]];
  far.forEach(([x,y,w]) => now.before(make(`<div class="drift" style="left:${x}%;bottom:${y}px;width:${w}px">${lotoSVG(o)}</div>`)));
  now.before(b); if (calm) now.before(make(`<div class="froggy" title="Croac">${FROG}</div>`));
}
function petals(n=46){
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const box = make(`<div class="petals" aria-hidden="true">${Array.from({length:n}, () => { const r = Math.random; return `<i style="left:${(r()*100).toFixed(1)}%;--s:${(.6+r()*.8).toFixed(2)};--t:${(4+r()*4).toFixed(2)}s;--w:${(r()*2.5).toFixed(2)}s;--dx:${(r()*24-12).toFixed(1)}vw;--r:${(r()*720-360).toFixed(0)}deg"></i>`; }).join("")}</div>`);
  document.querySelector(".petals")?.remove(); document.body.appendChild(box); setTimeout(() => box.remove(), 10800);
}
// Al abrir la Agenda: cuántos días hacía que no entrabas, y si es tu cumpleaños
function hello(){
  const td = todayISO(), last = store.get("agenda.seen",""), gap = last ? daysBetween(last, td) : 0; store.set("agenda.seen", td);
  if (bday() && store.get("agenda.bday","") !== td){ store.set("agenda.bday", td); petals(); toast("Feliz cumpleaños. Hoy el estanque amanece en rosa.", false); }
  else if (gap >= 4) toast(`Una semilla de loto puede brotar siglos después. Tú, tras ${gap} días. Qué bien verte.`, false);
}
// El ramo con el que termina un mes: una flor por cada día estudiado, del color de lo que más tocó
function bouquet(days, name, going){
  const F = days.filter(x => x.v > 0); if (!F.length) return "";
  const n = F.length, R = F.map((x,i) => { const a = (n > 1 ? i/(n-1)*2-1 : 0)*Math.min(62, 12+n*4)*Math.PI/180, r = [178,140,104][i%3] + level(x.v)*4; return {x, a, px:Math.sin(a)*r, py:-Math.cos(a)*r}; });
  return `<figure class="bouquet"><svg viewBox="-200 -215 400 262" role="img" aria-label="Ramo con ${plural(n,"flor","flores")}">${R.map(q => `<path class="bs" d="M${(-q.px*.16).toFixed(1)} 40Q0 -10 ${q.px.toFixed(1)} ${q.py.toFixed(1)}"/>`).join("")}<path class="bow" d="M-15 -2Q0 5 15 -2L14 9Q0 16 -14 9Z"/>
    ${R.map(q => `<g transform="translate(${q.px.toFixed(1)} ${q.py.toFixed(1)}) rotate(${(q.a*57.3).toFixed(1)})" style="--c:${COLORS[q.x.sub[0] || DATA.log?.focus.find(f => f.date === q.x.k && f.subject)?.subject] || "#ffdf9a"}"><title>${esc(cap(longDate(parseISO(q.x.k))))}</title>${lotus(level(q.x.v), 2.1)}</g>`).join("")}</svg>
    <figcaption>${going ? `El ramo de ${name}, de momento: ` : `Tu ramo de ${name}: `}${plural(n,"flor","flores")}, una por cada día de estudio.</figcaption></figure>`;
}
