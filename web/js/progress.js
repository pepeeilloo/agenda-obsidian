/* ---------- progreso ---------- */
// Cuánto se estudió cada día: sesiones hechas o bloques de temporizador, lo que sea más
function studyDays(){
  const m = {}, at = k => m[k] ||= {ses:0, min:0};
  DATA.tasks.filter(t => isStudy(t) && t.done && (t.doneDate || t.due)).forEach(t => at(t.doneDate || t.due).ses++);
  DATA.log.focus.forEach(f => at(f.date).min += f.min);
  for (const k in m) m[k].v = Math.max(m[k].ses, m[k].min / FOCUS_MIN);
  return m;
}
const level = v => !v ? 0 : v < 1.5 ? 1 : v < 2.5 ? 2 : v < 3.5 ? 3 : 4;
// Encima si cabe, si no debajo, y si tampoco, sobre el propio dibujo: nunca fuera de la caja
const tipTop = (top, bottom, h, max) => top - h - 6 >= 0 ? top - h - 6 : bottom + 8 + h <= max ? bottom + 8 : 4;
function tip(el){   // etiqueta al pasar el ratón por un gráfico; usa data-t
  const box = make(`<div class="tipbox" hidden></div>`); el.appendChild(box);
  const show = e => { const m = e.target.closest?.("[data-t]"); if (!m){ box.hidden = true; return; } box.textContent = m.dataset.t; box.hidden = false; const a = el.getBoundingClientRect(), b = (m.querySelector("[data-at]") || m).getBoundingClientRect(), x = b.left + b.width/2 - a.left;
    box.style.left = Math.min(a.width - box.offsetWidth/2 - 6, Math.max(box.offsetWidth/2 + 6, x)) + "px"; box.style.top = tipTop(b.top - a.top, b.bottom - a.top, box.offsetHeight, a.height) + "px"; };
  el.addEventListener("pointermove", show); el.addEventListener("focusin", show); el.addEventListener("pointerleave", () => box.hidden = true); return el;
}
let PROG_TAB = "subjects", PROG_DRAWN = false;
function renderProgress(){
  const D = studyDays(), mon = startOfWeek(new Date()), sum = (a,b) => Object.entries(D).filter(([k]) => k >= a && k < b).reduce((o,[,x]) => ({ses:o.ses+x.ses, min:o.min+x.min}), {ses:0,min:0});
  const w = sum(iso(mon), "9"), pw = sum(iso(addDays(mon,-7)), iso(addDays(new Date(),-6))), runs = streaks(D), diff = w.ses - pw.ses;
  const did = [w.ses ? plural(w.ses,"sesión","sesiones") : "", w.min ? `${w.min} minutos con temporizador` : ""].filter(Boolean).join(" y ");
  const more = [w.ses || pw.ses ? (diff ? `${Math.abs(diff) === 1 ? "Es una" : `Son ${Math.abs(diff)}`} ${diff > 0 ? "más" : "menos"} que la semana pasada a estas alturas.` : "Igual que la semana pasada a estas alturas.") : "",
    runs.now > 1 ? `Vas por ${runs.now} días seguidos${runs.now >= runs.best ? ", tu mejor racha." : `; tu mejor racha fue de ${runs.best}.`}` : runs.best > 1 ? `Tu mejor racha fue de ${runs.best} días.` : "", did ? "" : "Marca una sesión como hecha y crecerá una flor en el día de hoy."].filter(Boolean).join(" ");
  const V = make(`<div class="prog"><header><div><h2>${did ? `Esta semana llevas ${did}.` : "Esta semana aún no has estudiado."}</h2><p>${more}</p></div><button class="lk">Ver el rewind</button><button class="lk">Ver en tabla</button></header>
    <section class="pond"></section>
    <nav role="group" aria-label="Qué ver">${[["subjects","Asignaturas"],["hours","Horas"],["marks","Test"]].map(([k,n]) => `<button data-k="${k}">${n}</button>`).join("")}<span></span></nav><section class="look"></section></div>`);
  const [rw,tb] = V.querySelectorAll("header button"), pond = V.querySelector(".pond"), look = V.querySelector(".look"), says = V.querySelector("nav span"); rw.onclick = () => openRewind(); tb.onclick = () => progressTable(D);
  const show = () => { V.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === PROG_TAB)); look.className = "look " + PROG_TAB; look.innerHTML = ""; says.textContent = {subjects:progSubjects, hours:progHours, marks:progMarks}[PROG_TAB](look); tip(look); };
  V.querySelectorAll("nav button").forEach(b => b.onclick = () => { PROG_TAB = b.dataset.k; show(); look.animate?.([{opacity:0},{opacity:1}], {duration:matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220, easing:"ease-out"}); });
  requestAnimationFrame(() => { drawPond(pond, D); show(); });
  return V;
}
// Los tres detalles: cada uno se dibuja en la caja y devuelve la frase que lo acompaña
function progSubjects(box){
  const from = iso(addDays(new Date(), -29)), per = {};
  DATA.tasks.filter(t => isStudy(t) && t.done && t.subject && (t.doneDate||t.due) >= from).forEach(t => (per[t.subject] ||= {s:0,m:0}).s++);
  DATA.log.focus.filter(f => f.subject && f.date >= from).forEach(f => (per[f.subject] ||= {s:0,m:0}).m += f.min);
  const rows = Object.entries(per).map(([k,x]) => ({k, v:Math.max(x.s, x.m/FOCUS_MIN), x})).filter(r => r.v > 0).sort((a,b) => b.v - a.v).slice(0,8), top = Math.max(1, ...rows.map(r => r.v));
  if (!rows.length){ box.innerHTML = `<div class="empty">Marca sesiones como hechas o usa el temporizador y aquí verás el reparto.</div>`; return ""; }
  box.innerHTML = rows.map(r => `<button data-id="${r.k}" data-t="${esc([r.x.s ? plural(r.x.s,"sesión hecha","sesiones hechas") : "", r.x.m ? `${r.x.m} min con temporizador` : ""].filter(Boolean).join(", "))}"><span>${esc(subj(r.k).name)}</span><p><i data-at style="width:${r.v/top*100}%;--c:${COLORS[r.k]}"></i></p><b>${plural(Math.max(1, Math.round(r.v)),"bloque","bloques")}</b></button>`).join("");
  box.querySelectorAll("button").forEach(b => b.onclick = () => openSubject(b.dataset.id));
  return "Los últimos 30 días";
}
function progHours(box){
  const hr = Array(24).fill(0), timed = new Set(DATA.log.focus.map(f => f.date));   // el temporizador manda; los días sin él, la hora prevista de lo hecho
  DATA.log.focus.forEach(f => hr[+f.time.slice(0,2)] += f.min/FOCUS_MIN); DATA.tasks.filter(t => isStudy(t) && t.done && t.time && !timed.has(t.doneDate || t.due)).forEach(t => hr[+t.time.split(":")[0]]++);
  const used = hr.map((v,i) => v ? i : -1).filter(i => i >= 0), W = box.clientWidth, H = box.clientHeight;
  if (!used.length || !W){ box.innerHTML = `<div class="empty">Usa el temporizador o marca sesiones con hora y aquí verás cuándo estudias.</div>`; return ""; }
  const a = Math.min(8, ...used), z = Math.max(21, ...used), mx = Math.max(...hr), best = hr.indexOf(mx), cw = W/(z-a+1), P = hr.slice(a,z+1).map((v,i) => ({h:a+i, v, x:(i+.5)*cw, y:H-30 - v/mx*(H-46)}));
  box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Bloques de estudio a cada hora"><path class="ln" d="${curve(P)}"/>${P.map(p => `<g data-t="De ${p.h}:00 a ${p.h+1}:00, ${p.v ? plural(Math.max(1, Math.round(p.v)),"bloque","bloques") : "nada"}"><rect x="${p.x-cw/2}" width="${cw}" height="${H}" fill="transparent"/><circle data-at cx="${p.x}" cy="${p.y}" r="${p.h === best ? 6 : p.v ? 3.5 : 1.5}" class="${p.v ? "on" : ""}"/>${p.h % 2 ? "" : `<text x="${p.x}" y="${H-6}" text-anchor="middle">${p.h}:00</text>`}</g>`).join("")}</svg>`;
  return `Sobre todo a las ${best}:00`;
}
function progMarks(box){
  const T = {}; DATA.log.tests.forEach(l => { const k = DATA.tests.find(x => x.name === l.name)?.subject; if (k) (T[k] ||= []).push(l); });
  if (!Object.keys(T).length){ box.innerHTML = `<div class="empty">Haz algún test en Estudiar y aquí verás si mejoras.</div>`; return ""; }
  box.innerHTML = `<div class="lines">${Object.keys(T).map(k => { const L = T[k].slice(-14), y = l => 34 - l.ok/l.n*28, X = i => L.length > 1 ? 2 + i/(L.length-1)*196 : 100, e = L[L.length-1]; return `<div style="--c:${COLORS[k]}"><span>${esc(subj(k).name)}</span><svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d="${L.map((l,i) => `${i?"L":"M"}${X(i).toFixed(1)} ${y(l).toFixed(1)}`).join("")}"/></svg><div class="pts">${L.map((l,i) => `<i data-t="${esc(l.name)}, ${friendlyDate(l.date)}: ${l.ok} de ${l.n}" style="left:${X(i)/2}%;top:${y(l)/40*100}%"></i>`).join("")}</div><b>${num(e.ok/e.n*10)}</b></div>`; }).join("")}</div>`;
  return "Tu última nota sobre 10, y el camino hasta ella";
}
// Une puntos ordenados por x con una curva suave que no se pasa por encima ni por debajo de ellos
function curve(P){
  const n = P.length, f = v => v.toFixed(1); if (n < 2) return n ? `M${f(P[0].x)} ${f(P[0].y)}` : "";
  const s = P.slice(1).map((p,i) => (p.y-P[i].y)/(p.x-P[i].x)), m = P.map((_,i) => !i ? s[0] : i === n-1 ? s[n-2] : s[i-1]*s[i] <= 0 ? 0 : 2*s[i-1]*s[i]/(s[i-1]+s[i]));
  return `M${f(P[0].x)} ${f(P[0].y)}` + P.slice(1).map((p,i) => { const q = P[i], d = (p.x-q.x)/3; return `C${f(q.x+d)} ${f(q.y+m[i]*d)} ${f(p.x-d)} ${f(p.y-m[i+1]*d)} ${f(p.x)} ${f(p.y)}`; }).join("");
}
function streaks(D){
  const on = k => D[k]?.v > 0; let now = 0, d = new Date(); if (!on(iso(d))) d = addDays(d,-1); while (on(iso(d))){ now++; d = addDays(d,-1); }
  let best = 0, run = 0, prev = null; Object.keys(D).filter(on).sort().forEach(k => { run = prev && daysBetween(prev,k) === 1 ? run+1 : 1; best = Math.max(best, run); prev = k; });
  return {now, best};
}
// El estanque: cada día estudiado es un loto que sale del agua, más alto y más abierto cuanto más se estudió
const PETALS = [null, [-9,9], [-30,30,0], [-56,56,-28,28,0], [-78,78,-52,52,-26,26,0]];
function lotus(l, s){ const r = [0,8,10,12,14][l]*s, a = r*.3; return PETALS[l].map(g => `<path d="M0 0C${-a*1.5} ${-r*.35} ${-a} ${-r*.8} 0 ${-r}C${a} ${-r*.8} ${a*1.5} ${-r*.35} 0 0Z" transform="rotate(${g})"/>`).join(""); }
function drawPond(box, D){
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  const td = todayISO(), old = Object.keys(D).filter(k => D[k].v && k <= td).sort()[0], n = Math.max(35, Math.min(w/13|0, old ? daysBetween(old, td) + 5 : 0)), cw = (w-28)/(n-1), water = h-32, size = Math.min(2.1, Math.max(1.15, cw/10));
  const P = Array.from({length:n}, (_,i) => { const d = addDays(new Date(), i-n+1), k = iso(d); return {d, k, v:D[k]?.v || 0, x:14+i*cw}; }), top = Math.max(3, ...P.map(p => p.v));
  const text = p => { const x = D[p.k]; return `${cap(longDate(p.d))}: ${p.v ? [x.ses ? plural(x.ses,"sesión","sesiones") : "", x.min ? `${x.min} min` : ""].filter(Boolean).join(", ") : "nada"}`; };
  box.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Tus últimos ${n} días. Cada flor es un día con estudio, más alta cuanto más estudiaste"><path class="water" d="M14 ${water}H${w-14}"/>${P.map((p,i) => {
    const up = p.v ? 14 + p.v/top*(water-20-14*size) : 0, lean = p.v ? ((i*37)%11 - 5)*.7 : 0;
    return `<g data-t="${esc(text(p))}"><rect x="${p.x-cw/2}" width="${cw}" height="${h}" fill="transparent"/>${p.v ? `<g class="grow" style="--i:${i/n};transform-origin:0 ${water}px"><path class="stem" d="M${p.x} ${water}q${lean} ${-up*.5} 0 ${-up}"/><g class="flower" data-at transform="translate(${p.x} ${(water-up).toFixed(1)})">${lotus(level(p.v), size)}</g></g>` : `<circle data-at cx="${p.x}" cy="${water}" r="1.5"/>`}${p.k === td ? `<text class="now2" x="${p.x}" y="${h-8}" text-anchor="end">Hoy</text>` : p.d.getDate() === 1 && i < n-6 || !i && p.d.getDate() < 24 ? `<text x="${i ? p.x : 14}" y="${h-8}" text-anchor="${i ? "middle" : "start"}">${cap(MESES[p.d.getMonth()])}</text>` : ""}</g>`; }).join("")}</svg>`;
  if (!PROG_DRAWN){ PROG_DRAWN = true; box.classList.add("draw"); }
  tip(box);
}
function progressTable(D){
  const rows = []; for (let i = 0; i < 26; i++){ const a = addDays(startOfWeek(new Date()), -7*i), b = iso(addDays(a,7)), k = Object.entries(D).filter(([k]) => k >= iso(a) && k < b); if (k.length) rows.push(`<tr><td>${a.getDate()} ${MESES[a.getMonth()].slice(0,3)}</td><td>${k.filter(([,x]) => x.v).length}</td><td>${k.reduce((s,[,x]) => s+x.ses,0)}</td><td>${k.reduce((s,[,x]) => s+x.min,0)}</td></tr>`); }
  openAny(`Estudio por semanas`, `<div class="scroll" style="margin:0"><table class="tb"><thead><tr><th>Semana del</th><th>Días</th><th>Sesiones</th><th>Minutos</th></tr></thead><tbody>${rows.join("") || `<tr><td colspan="4">Sin datos todavía</td></tr>`}</tbody></table></div>`);
}
