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
function tip(el){   // etiqueta al pasar el ratón por un gráfico; usa data-t
  const box = make(`<div class="tipbox" hidden></div>`); el.appendChild(box);
  const show = e => { const m = e.target.closest?.("[data-t]"); if (!m){ box.hidden = true; return; } box.textContent = m.dataset.t; box.hidden = false; const a = el.getBoundingClientRect(), b = m.getBoundingClientRect(), x = b.left + b.width/2 - a.left; box.style.left = Math.min(a.width - box.offsetWidth/2 - 6, Math.max(box.offsetWidth/2 + 6, x)) + "px"; box.style.top = (b.top - a.top > 40 ? b.top - a.top - 34 : b.bottom - a.top + 8) + "px"; };
  el.addEventListener("pointermove", show); el.addEventListener("focusin", show); el.addEventListener("pointerleave", () => box.hidden = true); return el;
}
function renderProgress(){
  const D = studyDays(), td = todayISO(), ws = iso(startOfWeek(new Date())), wp = iso(addDays(startOfWeek(new Date()), -7));
  const sum = (a,b) => Object.entries(D).filter(([k]) => k >= a && k < b).reduce((o,[,x]) => ({ses:o.ses+x.ses, min:o.min+x.min, days:o.days+(x.v > 0)}), {ses:0,min:0,days:0});
  const w = sum(ws, "9"), pw = sum(wp, iso(addDays(new Date(), -7 + 1))), runs = streaks(D);
  const V = make(`<div class="prog"><section class="night"></section><section class="nums"></section><section class="pbox subs2"></section><section class="pbox hours"></section><section class="pbox marks"></section></div>`), [N,S,A,H,M] = V.children;
  // cielo de estudio
  N.innerHTML = `<div class="hd"><h3>Tu cielo de estudio</h3><span>Cada estrella es un día. Brilla más cuanto más estudias, y los días seguidos se unen.</span><button class="lk rw">Rewind de la semana</button><button class="lk">Ver en tabla</button></div><div class="stage"></div>`;
  N.querySelector(".rw").onclick = () => openRewind(); N.querySelector("button:not(.rw)").onclick = () => progressTable(D);
  requestAnimationFrame(() => drawStars(N.querySelector(".stage"), D));
  // números
  const diff = w.ses - pw.ses;
  S.innerHTML = `<div><b>${w.ses}</b><span>${w.ses === 1 ? "sesión" : "sesiones"} esta semana</span><small>${pw.ses || w.ses ? (diff ? `${Math.abs(diff)} ${diff > 0 ? "más" : "menos"} que la pasada a estas alturas` : "igual que la pasada a estas alturas") : ""}</small></div>
    <div><b>${runs.now}</b><span>${runs.now === 1 ? "día seguido" : "días seguidos"} estudiando</span><small>${runs.best > 1 ? `Tu mejor racha: ${runs.best}` : ""}</small></div>
    <div><b>${w.min}</b><span>min con temporizador esta semana</span><small>${DATA.settings.focus.goal ? `Objetivo: ${DATA.settings.focus.goal} al día` : ""}</small></div>`;
  // por asignatura, últimos 30 días
  const from = iso(addDays(new Date(), -29)), per = {};
  DATA.tasks.filter(t => isStudy(t) && t.done && t.subject && (t.doneDate||t.due) >= from).forEach(t => (per[t.subject] ||= {s:0,m:0}).s++);
  DATA.log.focus.filter(f => f.subject && f.date >= from).forEach(f => (per[f.subject] ||= {s:0,m:0}).m += f.min);
  const rows = Object.entries(per).map(([k,x]) => ({k, v:Math.max(x.s, x.m/FOCUS_MIN), x})).sort((a,b) => b.v - a.v), top = Math.max(1, ...rows.map(r => r.v));
  A.innerHTML = `<div class="hd"><h3>Por asignatura</h3><span>últimos 30 días</span></div>${rows.length ? `<div class="hbars">${rows.slice(0,8).map(r => `<button data-id="${r.k}" data-t="${esc(subj(r.k).name)}: ${plural(r.x.s,"sesión hecha","sesiones hechas")}, ${r.x.m} min con temporizador"><span>${esc(subj(r.k).short)}</span><i style="width:${r.v/top*100}%;--c:${COLORS[r.k]}"></i><b>${Math.round(r.v)}</b></button>`).join("")}</div>` : `<div class="empty">Marca sesiones como hechas o usa el temporizador y aquí verás el reparto.</div>`}`;
  A.querySelectorAll("button[data-id]").forEach(b => b.onclick = () => openSubject(b.dataset.id)); tip(A);
  // a qué hora
  const hr = Array(24).fill(0); const timed = new Set(DATA.log.focus.map(f => f.date));   // el temporizador manda; los días sin él, la hora prevista de lo hecho
  DATA.log.focus.forEach(f => hr[+f.time.slice(0,2)] += f.min/FOCUS_MIN); DATA.tasks.filter(t => isStudy(t) && t.done && t.time && !timed.has(t.doneDate || t.due)).forEach(t => hr[+t.time.split(":")[0]]++);
  const used = hr.map((v,i) => v ? i : -1).filter(i => i >= 0), a = Math.min(9, ...used), z = Math.max(20, ...used), mx = Math.max(1, ...hr), best = hr.indexOf(Math.max(...hr));
  H.innerHTML = `<div class="hd"><h3>Cuándo estudias</h3><span>${used.length ? `sobre todo a las ${best}` : ""}</span></div>${used.length ? `<div class="vbars">${hr.slice(a,z+1).map((v,i) => `<div data-t="A las ${a+i}:00: ${plural(Math.round(v),"bloque","bloques")}" class="${a+i === best ? "best" : ""}"><i style="height:${v/mx*100}%"></i><span>${(a+i) % 3 === 0 ? a+i : ""}</span></div>`).join("")}</div>` : `<div class="empty">Aún no hay bloques apuntados.</div>`}`; tip(H);
  // notas de los test en el tiempo
  const T = {}; DATA.log.tests.forEach(l => { const q = DATA.tests.find(x => x.name === l.name), k = q?.subject; if (k) (T[k] ||= []).push(l); });
  M.innerHTML = `<div class="hd"><h3>Tus test</h3><span>nota sobre 10, del primero al último</span></div>${Object.keys(T).length ? `<div class="lines">${Object.keys(T).map(k => { const L = T[k].slice(-14), y = l => 34 - l.ok/l.n*28, X = i => L.length > 1 ? 6 + i/(L.length-1)*188 : 100, e = L[L.length-1]; return `<div style="--c:${COLORS[k]}"><span>${esc(subj(k).short)}</span><svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path class="mid" d="M0 20H200"/><path d="${L.map((l,i) => `${i?"L":"M"}${X(i).toFixed(1)} ${y(l).toFixed(1)}`).join("")}"/></svg><div class="pts">${L.map((l,i) => `<i data-t="${esc(l.name)}, ${friendlyDate(l.date)}: ${l.ok} de ${l.n}" style="left:${X(i)/2}%;top:${y(l)/40*100}%"></i>`).join("")}</div><b>${num(e.ok/e.n*10)}</b></div>`; }).join("")}</div>` : `<div class="empty">Haz algún test en Estudiar y aquí verás si mejoras.</div>`}`; tip(M);
  return V;
}
function streaks(D){
  const on = k => D[k]?.v > 0; let now = 0, d = new Date(); if (!on(iso(d))) d = addDays(d,-1); while (on(iso(d))){ now++; d = addDays(d,-1); }
  let best = 0, run = 0, prev = null; Object.keys(D).filter(on).sort().forEach(k => { run = prev && daysBetween(prev,k) === 1 ? run+1 : 1; best = Math.max(best, run); prev = k; });
  return {now, best};
}
function drawStars(box, D){
  const w = box.clientWidth, h = box.clientHeight; if (!w) return;
  const old = Object.keys(D).filter(k => D[k].v).sort()[0], since = old ? Math.ceil(daysBetween(old, todayISO())/7) + 2 : 0;
  const weeks = Math.max(8, Math.min(Math.floor(w/44), 52, Math.max(12, since))), first = addDays(startOfWeek(new Date()), -7*(weeks-1)), td = todayISO(), cw = (w-46)/weeks, rh = (h-24)/7, P = [];
  const rnd = k => { let x = 0; for (const c of k) x = (x*31 + c.charCodeAt(0)) % 9973; return x/9973; };
  for (let i = 0; i < weeks*7; i++){ const k = iso(addDays(first,i)); if (k > td) break; P.push({k, v:D[k]?.v || 0, x:40 + ((i/7|0)+.5+(rnd(k)-.5)*.45)*cw, y:4 + (i%7+.5+(rnd(k+"y")-.5)*.4)*rh}); }
  let lines = ""; P.forEach((p,i) => { const q = P[i-1]; if (q && q.v && p.v) lines += `<path d="M${q.x.toFixed(1)} ${q.y.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}"/>`; });
  let months = "", last = -1; for (let i = 0; i < weeks; i++){ const d = addDays(first,i*7+3); if (d.getMonth() !== last){ last = d.getMonth(); if (i < weeks-1) months += `<text x="${40+(i+.5)*cw}" y="${h-4}" text-anchor="middle">${MESES[last].slice(0,3)}</text>`; } }
  const R = [1.1,2.6,3.8,5.2,6.8];
  box.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Días estudiados en las últimas ${weeks} semanas"><g class="ln">${lines}</g>${["L","","X","","V","","D"].map((l,i) => l ? `<text x="10" y="${4+(i+.5)*rh+4}">${l}</text>` : "").join("")}${months}
    ${P.map(p => { const l = level(p.v), x = D[p.k] || {ses:0,min:0}; return `<g data-t="${esc(cap(longDate(parseISO(p.k))))}: ${p.v ? [x.ses ? plural(x.ses,"sesión","sesiones") : "", x.min ? `${x.min} min` : ""].filter(Boolean).join(", ") : "nada"}">${l > 1 ? `<circle cx="${p.x}" cy="${p.y}" r="${R[l]*2.3}" fill="#ffe2a0" opacity="${.05+l*.045}"/>` : ""}<circle cx="${p.x}" cy="${p.y}" r="${R[l]}" fill="${l ? ["","#b9a98c","#e6cc94","#ffdf9a","#fff3d2"][l] : "var(--dust)"}" opacity="${l ? 1 : .5}"/>${p.k === td ? `<circle cx="${p.x}" cy="${p.y}" r="11" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>` : ""}<circle cx="${p.x}" cy="${p.y}" r="${Math.min(cw,rh)/2}" fill="transparent"/></g>`; }).join("")}</svg>`;
  tip(box);
}
function progressTable(D){
  const rows = []; for (let i = 0; i < 26; i++){ const a = addDays(startOfWeek(new Date()), -7*i), b = iso(addDays(a,7)), k = Object.entries(D).filter(([k]) => k >= iso(a) && k < b); if (k.length) rows.push(`<tr><td>${a.getDate()} ${MESES[a.getMonth()].slice(0,3)}</td><td>${k.filter(([,x]) => x.v).length}</td><td>${k.reduce((s,[,x]) => s+x.ses,0)}</td><td>${k.reduce((s,[,x]) => s+x.min,0)}</td></tr>`); }
  openAny(`Estudio por semanas`, `<div class="scroll" style="margin:0"><table class="tb"><thead><tr><th>Semana del</th><th>Días</th><th>Sesiones</th><th>Minutos</th></tr></thead><tbody>${rows.join("") || `<tr><td colspan="4">Sin datos todavía</td></tr>`}</tbody></table></div>`);
}
