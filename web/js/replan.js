/* ---------- reorganizar: la ventana ---------- */
function planContext(blocked=[]){
  const td = todayISO(), to = iso(addDays(new Date(), 90)), by = tasksByDay(td, to), busy = {};
  for (const k in by) busy[k] = by[k].filter(t => !isStudy(t) && !t.done && t.time).map(t => t.time);
  return {today:td, now:nowMin(), block:FOCUS_MIN + 5, busy, blocked:new Set(blocked),
    trips: DATA.tasks.filter(t => isEvent(t) && !t.done), exams: new Set(DATA.tasks.filter(t => isExam(t) && !t.done && t.due >= td).map(t => t.due))};
}
function studyPending(){
  const ex = exams(), end = {}; ex.forEach(e => { if (e.subject) end[e.subject] = end[e.subject] || e.due; });
  return DATA.tasks.filter(t => isStudy(t) && !t.done && t.due && !isEvent(t) && !t.repeat).map(t => ({t, id:keyOf(t)+t.line, due:t.due, time:t.time || "", deadline:end[t.subject] || null,
    pinned: /examen (hoy|mañana)/i.test(t.text) || t.due === end[t.subject]}));
}
// ¿Da tiempo? Compara lo que queda hasta cada examen con los huecos que hay
function pace(e){
  const ctx = planContext(), all = studyPending(), planned = {}; all.forEach(s => { planned[s.due] = (planned[s.due] || 0) + 1; });
  const need = all.filter(s => s.due < e.due && (!s.deadline || s.deadline <= e.due)).length, room = planner.room(e.due, DATA.settings.plan_rules, ctx, planned) - all.filter(s => s.due >= ctx.today && s.due < e.due && s.deadline > e.due).length;
  return {need, room, state: need > room ? "no" : need > room*.9 ? "tight" : "ok"};
}
let R = null;
function openPlan(mode){
  const td = todayISO(), all = studyPending(), late = all.filter(s => s.due < td), today = all.filter(s => s.due === td && !s.pinned);
  const nx = nextUp(true), first = today.find(s => nx && s.t.raw === nx.raw) || [...today].sort((a,b) => (a.deadline||"9").localeCompare(b.deadline||"9"))[0];
  R = {mode: mode || (late.length ? "late" : today.length ? "light" : "off"), keep: new Set(first ? [first.id] : []),
    from: td, to: iso(addDays(new Date(),1)), drop: new Set(), extra: false};
  document.querySelectorAll("dialog[open]").forEach(d => d.close()); renderPlan(); $("#plan").showModal();
}
function computePlan(){
  const td = todayISO(), all = studyPending(), off = []; let moving = [];
  if (R.mode === "off") for (let k = R.from; k <= R.to; k = iso(addDays(parseISO(k),1))) off.push(k);
  if (R.mode === "late") moving = all.filter(s => s.due < td);
  if (R.mode === "light") moving = all.filter(s => s.due === td && !s.pinned && !R.keep.has(s.id)).map(s => ({...s, after:true}));
  if (R.mode === "off") moving = all.filter(s => off.includes(s.due) && !s.pinned);
  const ids = new Set(moving.map(s => s.id)), rest = all.filter(s => !ids.has(s.id) && s.due >= td);
  const ctx = planContext(off), rules = DATA.settings.plan_rules;
  return {...planner.solve(moving, rest, R.extra ? planner.wider(rules, ctx.block) : rules, ctx), all, moving};
}
function renderPlan(){
  const D = $("#planIn"), td = todayISO(), all = studyPending(), late = all.filter(s => s.due < td).length, now = all.filter(s => s.due === td && !s.pinned);
  const res = computePlan(), to = new Map(res.moves.map(m => [m.id, m.to]));
  D.innerHTML = `<h2>Reorganizar<button type="button" class="btn ghost round x" aria-label="Cerrar">${icon("x")}</button></h2><div class="seg" role="group"></div><div class="ctl"></div><div class="load"></div><div class="moves"></div>
    <div class="foot"><span class="note"></span><div class="sp"></div><button type="button" class="btn ghost" id="plNo">Cancelar</button><button type="button" class="btn primary" id="plOk"></button></div>`;
  const S = D.querySelector(".seg"), C = D.querySelector(".ctl");
  for (const [m,l] of [["late", `Recuperar lo atrasado${late ? ` (${late})` : ""}`],["light","Hoy no puedo con todo"],["off","No puedo estos días"]]){
    const b = make(`<button type="button" aria-pressed="${R.mode === m}">${l}</button>`); b.onclick = () => { R.mode = m; R.drop.clear(); renderPlan(); }; S.appendChild(b);
  }
  if (R.mode === "light"){
    C.appendChild(make(`<p>${now.length ? "Elige lo que sí vas a hacer hoy. Lo demás pasa a otros días." : "Hoy no te quedan sesiones de estudio."}</p>`));
    now.forEach(s => C.appendChild(opt(oneLine(s.t), R.keep.has(s.id), () => { R.keep.has(s.id) ? R.keep.delete(s.id) : R.keep.add(s.id); renderPlan(); })));
  } else if (R.mode === "off"){
    const r = make(`<div class="range-row"><label>Desde <input type="date" min="${td}" value="${R.from}"></label><label>hasta <input type="date" min="${R.from}" value="${R.to}"></label></div>`), [a,b] = r.querySelectorAll("input");
    a.onchange = () => { if (a.value){ R.from = a.value; if (R.to < R.from) R.to = R.from; renderPlan(); } }; b.onchange = () => { if (b.value >= R.from){ R.to = b.value; renderPlan(); } }; C.appendChild(r);
  } else C.appendChild(make(`<p>${late ? "Busca hueco a lo que se quedó sin hacer, siempre antes de su examen." : "No tienes sesiones atrasadas."}</p>`));
  // dos semanas de un vistazo: cada cuadro es una sesión y las que cambian van con borde
  const L = D.querySelector(".load"), last = [...res.moves.map(m => m.to.due), iso(addDays(new Date(),13))].sort().pop(), days = Math.min(24, daysBetween(td, last) + 1), per = {};
  all.forEach(s => { const m = to.get(s.id), k = m ? m.due : s.due; if (!res.left.some(x => x.id === s.id)) (per[k] ||= []).push({s, moved:!!m, time: m ? m.time : s.time}); });
  for (let i = 0; i < days; i++){
    const d = addDays(new Date(), i), k = iso(d), list = (per[k] || []).sort((a,b) => a.time.localeCompare(b.time)), exam = exams().find(e => e.due === k);
    L.appendChild(make(`<div title="${esc(cap(longDate(d)))}: ${plural(list.length,"sesión","sesiones")}${exam ? `, examen de ${esc(exam.name)}` : ""}"><div class="sq">${list.map(x => `<i class="${x.moved ? "mv" : ""}" style="--c:${colorOf(x.s.t)}"></i>`).join("")}${exam ? `<b style="--c:${exam.color}">${esc(subj(exam.subject)?.short || "Examen")}</b>` : ""}</div><span>${DIAS[d.getDay()][0].toUpperCase()}<br>${d.getDate()}</span></div>`));
  }
  const M = D.querySelector(".moves");
  res.moves.sort((a,b) => (a.to.due + a.to.time).localeCompare(b.to.due + b.to.time)).forEach(m => {
    const p = parts(m.t); M.appendChild(make(`<div class="mv toned" style="--c:${colorOf(m.t)}"><div><b>${esc(p.name || p.rest)}</b><small>${p.name ? esc(p.rest) : ""}</small></div><span>${cap(friendlyDate(m.due))} ${m.time}</span>${icon("right")}<span class="to">${cap(friendlyDate(m.to.due))} ${m.to.time}</span></div>`));
  });
  res.left.forEach(m => {
    const p = parts(m.t), e = make(`<div class="mv toned out" style="--c:${colorOf(m.t)}"><div><b>${esc(p.name || p.rest)}</b><small>${esc(p.rest)}</small></div><span>No cabe antes del examen</span><label><input type="checkbox"${R.drop.has(m.id) ? " checked" : ""}> Quitarla del plan</label></div>`);
    e.querySelector("input").onchange = x => { x.target.checked ? R.drop.add(m.id) : R.drop.delete(m.id); renderPlan(); }; M.appendChild(e);
  });
  if (!res.moves.length && !res.left.length && res.moving.length === 0 && R.mode === "off") M.innerHTML = `<div class="empty">Esos días no tienes sesiones puestas.</div>`;
  const drops = res.left.filter(m => R.drop.has(m.id)), ok = $("#plOk");
  ok.textContent = res.moves.length ? `Mover ${plural(res.moves.length,"sesión","sesiones")}` : drops.length ? "Quitar del plan" : "Mover"; ok.disabled = !res.moves.length && !drops.length;
  D.querySelector(".note").textContent = res.left.length ? "Lo que no cabe se queda donde está." : res.moves.length ? `Se puede deshacer con ${IS_MAC ? "⌘Z" : "Ctrl+Z"}.` : "";
  if (res.left.length || R.extra){     // no cabe: se puede alargar un poco cada día
    const b = make(`<button type="button" class="lk" title="Cabe más, a cambio de días algo más largos">${R.extra ? "Volver al máximo de siempre" : "Permitir una sesión más al día"}</button>`);
    b.onclick = () => { R.extra = !R.extra; renderPlan(); }; D.querySelector(".note").after(b);
  }
  D.querySelector(".x").onclick = $("#plNo").onclick = () => $("#plan").close();
  ok.onclick = async () => {
    $("#plan").close();
    if (drops.length && !(await act("/api/deletemany", {items: drops.map(m => ref(m.t))}, "Quitadas del plan"))) return;
    if (!res.moves.length) return;
    const fresh = drops.length ? new Map(studyPending().map(s => [s.t.raw + s.t.file, s.t])) : null;     // las líneas cambian al borrar
    await act("/api/reschedule", {items: res.moves.map(m => ({...ref(fresh ? fresh.get(m.t.raw + m.t.file) || m.t : m.t), ...m.to}))}, `${plural(res.moves.length,"sesión movida","sesiones movidas")}`);
  };
}
