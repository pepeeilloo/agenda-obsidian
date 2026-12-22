/* ---------- fila de tarea ---------- */
const steps = t => t.subs?.length ? `${t.subs.filter(x => x.done).length} de ${plural(t.subs.length,"paso","pasos")}` : "";
function row(t, {date=false, quick=false}={}){
  const p = parts(t), ev = isEvent(t), fixed = ev || isClass(t) || t.ghost, n = t.due ? daysFromToday(t.due) : null, td = todayISO();
  const when = !date ? "" : ev ? (t.start <= td ? "ahora" : friendlyDate(t.start)) : t.due ? (n < 0 ? (n === -1 ? "ayer" : `hace ${-n} d`) : friendlyDate(t.due)) : "sin fecha";
  const sub = ev ? (t.start <= td && td <= t.due ? (n ? `Hasta el ${shortDate(t.due)}, queda${n>1?"n":""} ${plural(n,"día","días")}` : "Termina hoy") : cap(rangeText(t))) : [p.name ? p.rest : (date && t.time ? `A las ${t.time}` : ""), steps(t), t.repeat && !isClass(t) ? repeatText(t.repeat).toLowerCase() : ""].filter(Boolean).join(", ");
  const el = make(`<div class="row toned${t.done?" done":""}" style="--c:${colorOf(t)}" tabindex="0" title="${esc(oneLine(t))}">
    ${fixed ? `<span class="fx">${icon(isClass(t) ? "book" : ev ? "view" : "repeat")}</span>` : `<button class="check" aria-label="${t.done?"Reabrir":"Marcar como hecha"}" title="${t.done?"Reabrir":"Marcar como hecha"}">${icon("check").replace('class="i"','')}</button>`}
    ${date ? `<span class="day${!ev && n !== null && n < 0 && !t.done ? " late":""}">${esc(when)}</span>` : t.time ? `<span class="hh">${t.time}</span>` : ""}
    <div class="tx"><div class="ttl"><b>${esc(p.name || p.rest)}</b></div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div><div class="quick"></div></div>`);
  if (el.querySelector(".check")){ const c = el.querySelector(".check"); c.querySelector("svg").setAttribute("fill","none"); c.onclick = e => { e.stopPropagation(); complete(t, e); }; }
  const Q = el.querySelector(".quick"), add = (ic, tt, fn) => { const b = make(`<button class="ib" title="${tt}" aria-label="${tt}">${icon(ic)}</button>`); b.onclick = e => { e.stopPropagation(); fn(e); }; Q.appendChild(b); };
  if (quick && !t.done && !fixed){
    testsIn(t).slice(0,1).forEach(q => add("quiz", "Hacer el test", () => openTest(q)));
    if (t.due === td) add("tomorrow", "Pasar a mañana", () => act("/api/update", {...ref(t.base||t), due: iso(addDays(new Date(),1))}, "Pasada a mañana"));
    else add("sun", "Pasar a hoy", () => act("/api/update", {...ref(t.base||t), due: td}, "Pasada a hoy"));
    add("play", `Empezar ${FOCUS_MIN} min`, () => startFocus(t));
  }
  el.onclick = () => openEditor({task:t});
  el.onkeydown = e => { if (e.target === el && e.key === "Enter"){ e.preventDefault(); openEditor({task:t}); } };
  draggable(el, t); return el;
}

/* ---------- Hoy ---------- */
function soonGroups(){
  const td = todayISO(), T = DATA.tasks.filter(t => !t.done && !isClass(t));
  const ex = new Set(exams().flatMap(e => e.tasks));
  const late = T.filter(t => !isEvent(t) && t.due && t.due < td).sort(byWhen);
  return {late: late.filter(t => !isStudy(t)), missed: late.filter(isStudy),
    now: T.filter(t => isEvent(t) && t.due >= td && t.start <= td).sort(byWhen),
    next: T.filter(t => !isStudy(t) && !ex.has(t) && (isEvent(t) ? t.start > td : t.due > td)).sort(byWhen),
    undated: T.filter(t => !t.due)};
}
function streak(){
  const days = new Set(DATA.tasks.filter(t => t.done && t.doneDate).map(t => t.doneDate)); let d = new Date(), n = 0;
  if (!days.has(iso(d))) d = addDays(d,-1);
  while (days.has(iso(d))){ n++; d = addDays(d,-1); }
  return n;
}
let quickDraft = "";
function renderHoy(){
  const shut = closedDay(); if (shut) return renderNight(shut);
  const f = document.createDocumentFragment(), td = todayISO();
  f.appendChild(renderSky());
  const U = make(`<div class="under"><section><div class="hd"><h3>Hoy</h3><span></span></div><div class="list"></div><form class="quickadd"><input placeholder="Añadir algo para hoy, o «dentista el jueves a las 17:30»" aria-label="Añadir tarea" autocomplete="off"></form></section>
    <section class="soon"><div class="hd"><h3>Pronto</h3><span></span></div><div class="list"></div></section>
    <section><div class="hd"><h3>Exámenes</h3><span></span></div><div class="list"></div></section></div>`);
  const [A,B,C] = U.children;
  const today = dayTasks(td).sort((a,b) => (a.done-b.done) || byWhen(a,b)), todo = today.filter(t => !t.ghost && !isClass(t));
  const dn = todo.filter(t => t.done).length, st = streak(), goal = DATA.settings.focus.goal, foc = DATA.log.focus.filter(x => x.date === td).reduce((s,x) => s+x.min, 0);
  A.querySelector(".hd span").textContent = [todo.length ? `${dn} de ${todo.length} hechas` : "", foc ? (goal ? `${foc} de ${goal} min` : span(foc)) : "", st > 1 ? `${st} días seguidos` : ""].filter(Boolean).join(", ");
  const link = (l, fn, tt) => { const b = make(`<button class="lk" title="${tt}">${l}</button>`); b.onclick = fn; A.querySelector(".hd").appendChild(b); };
  if (DATA.tasks.some(t => isStudy(t) && !t.done)) link("Reorganizar", () => openPlan(), "Recoloca lo que no has hecho o aligera el día (R)");
  const LA = A.querySelector(".list"); today.forEach(t => LA.appendChild(row(t,{quick:true})));
  if (!today.length) LA.appendChild(make(`<div class="empty">Día libre. Si quieres adelantar, arrastra algo desde la semana.</div>`));
  A.insertBefore(habitBar(), A.querySelector("form"));
  const F = A.querySelector("form"), I = F.firstElementChild; I.value = quickDraft; I.oninput = () => quickDraft = I.value;
  F.onsubmit = async e => { e.preventDefault(); const v = I.value.trim(); if (!v) return; quickDraft = ""; I.value = ""; const idea = v.match(/^idea:?\s+(.+)/i); if (idea) await act("/api/idea", {text:cap(idea[1])}, "Idea guardada en Obsidian"); else { const p = parseQuick(v); await addQuick(p, p.due || td, v); } $(".quickadd input")?.focus(); };
  const g = soonGroups(), all = [...g.late, ...g.missed, ...g.now, ...g.next, ...g.undated], LB = B.querySelector(".list");
  if (g.late.length + g.missed.length) B.querySelector(".hd span").textContent = `${plural(g.late.length + g.missed.length, "atrasada", "atrasadas")}`;
  if (!all.length) LB.appendChild(make(`<div class="empty">Nada a la vista.</div>`));
  const ex = exams(), LC = C.querySelector(".list");
  ex.forEach(e => {
    const b = make(`<button class="ex" style="--c:${e.color}" title="Ver ${esc(e.name)}"><span class="n">${e.days || "hoy"}</span><span style="min-width:0"><span class="nm" style="display:block">${esc(e.name)}</span><span class="meter" style="display:block"><i style="width:${e.ses.length ? 100*e.done/e.ses.length : 0}%"></i></span></span><span class="dt">${shortDate(e.due)} ${MESES[parseISO(e.due).getMonth()].slice(0,3)}</span></button>`);
    b.onclick = () => e.subject ? openSubject(e.subject) : openEditor({task:e.tasks[0]}); LC.appendChild(b);
  });
  C.querySelector(".hd span").textContent = ex.length ? "días que quedan" : "";
  if (!ex.length) LC.appendChild(make(`<div class="empty">No hay exámenes a la vista.</div>`));
  f.appendChild(U);
  requestAnimationFrame(() => {   // enseña lo que cabe; el resto, en «Ver todo»
    const fit = Math.max(1, Math.floor(LB.clientHeight / 46));
    all.slice(0, fit).forEach(t => LB.appendChild(row(t,{date:true, quick:true})));
    if (all.length > fit){ const b = make(`<button class="lk">Ver las ${all.length}</button>`); b.onclick = openSoon; B.querySelector(".hd").appendChild(b); }
  });
  return f;
}
async function addQuick(p, due, raw){
  const text = cap(p.text || raw);
  return act("/api/add", {text, kind:p.kind, start:p.start, due, time:p.start ? null : p.time, repeat:p.repeat}, p.start ? `Añadido: ${rangeText({start:p.start,due})}` : due ? `Añadida para ${friendlyDate(due)}` : "Añadida sin fecha");
}

/* ---------- hábitos ---------- */
function habitBar(){
  const H = DATA.habits, td = todayISO(), bar = make(`<div class="habits"${H.list.length ? "" : " hidden"}></div>`);
  H.list.forEach(h => {
    const on = (H.days[td] || []).includes(h), week = Array.from({length:7}, (_,i) => (H.days[iso(addDays(new Date(), i-6))] || []).includes(h));
    const b = make(`<button class="habit${on ? " on" : ""}" aria-pressed="${on}" title="${esc(h)}: ${week.filter(Boolean).length} de los últimos 7 días"><span>${esc(h)}</span><i>${week.map(x => `<u class="${x ? "y" : ""}"></u>`).join("")}</i></button>`);
    b.onclick = e => { if (!on) confetti(e.clientX, e.clientY); act("/api/habit", {name:h, date:td}); }; bar.appendChild(b);
  });
  return bar;
}
