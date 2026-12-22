/* ---------- todas las tareas ---------- */
const B = {q:"", kind:"all", subject:"", done:false, picking:false, sel:new Set()};
const idOf = t => `${t.file}|${t.line}|${t.raw}`;
function boardTasks(){
  const w = flat(B.q).split(/\s+/).filter(Boolean);
  const td = todayISO(), far = iso(addDays(new Date(), 400));     // las clases, en su próximo día
  return DATA.tasks.map(t => isClass(t) && t.due && t.due < td ? {...t, due:occurrences(t, td, far)[0] || t.due, base:t} : t).filter(t => t.done === B.done && (B.kind === "all" || kindOf(t) === B.kind) && (!B.subject || (B.subject === "-" ? !t.subject : t.subject === B.subject)) && w.every(x => flat(t.text).includes(x)));
}
function renderBoard(){
  const td = todayISO(), wk = iso(addDays(new Date(),7)), all = boardTasks(), when = t => isEvent(t) && t.start <= td && t.due >= td ? td : isEvent(t) ? t.start : t.due;
  const V = make(`<div class="board"><div class="bar2"><input type="search" placeholder="Filtrar" aria-label="Filtrar tareas" value="${esc(B.q)}"><div class="seg k"></div><select aria-label="Asignatura"><option value="">Todas las asignaturas</option>${DATA.subjects.filter(s => DATA.tasks.some(t => t.subject === s.id)).map(s => `<option value="${s.id}"${B.subject === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}<option value="-"${B.subject === "-" ? " selected" : ""}>Sin asignatura</option></select><div class="sp"></div><button class="btn ghost dn" aria-pressed="${B.done}">${B.done ? "Ver pendientes" : "Ver hechas"}</button><button class="btn pk">${B.picking ? "Dejar de elegir" : "Elegir varias"}</button></div><div class="cols"></div></div>`);
  const I = V.querySelector("input"), K = V.querySelector(".k"), C = V.querySelector(".cols");
  I.oninput = () => { B.q = I.value; fill(); };
  for (const [k,l] of [["all","Todo"],["estudio","Estudio"],["examen","Exámenes"],["entrega","Entregas"],["clase","Clases"],["personal","Personal"],["","Otras"]]){
    const b = make(`<button aria-pressed="${B.kind === k}">${l}</button>`); b.onclick = () => { B.kind = k; render(); }; K.appendChild(b);
  }
  V.querySelector("select").onchange = e => { B.subject = e.target.value; render(); };
  V.querySelector(".dn").onclick = () => { B.done = !B.done; B.sel.clear(); render(); };
  V.querySelector(".pk").onclick = () => { B.picking = !B.picking; B.sel.clear(); render(); };
  function fill(){
    const list = boardTasks(), groups = B.done
      ? [["Esta semana", t => (t.doneDate||t.due||"") >= iso(startOfWeek(new Date()))], ["Este mes", t => (t.doneDate||t.due||"") >= td.slice(0,8)+"01"], ["Antes", () => true]]
      : [["Atrasadas", t => t.due && !isEvent(t) && !isClass(t) && t.due < td], ["Hoy", t => t.due && when(t) <= td && !isClass(t)], ["Próximos 7 días", t => t.due && when(t) <= wk || isClass(t)], ["Más adelante", t => t.due], ["Sin fecha", () => true]];
    const seen = new Set(); C.replaceChildren();
    groups.forEach(([name, test]) => {
      const g = list.filter(t => !seen.has(t) && test(t)); g.forEach(t => seen.add(t)); g.sort((a,b) => B.done ? (b.doneDate||"").localeCompare(a.doneDate||"") : byWhen(a,b));
      if (!g.length && !["Hoy","Sin fecha"].includes(name)) return;
      const s = make(`<section><div class="hd"><h3>${name}</h3><span>${g.length || ""}</span></div><div class="list"></div></section>`), L = s.lastElementChild;
      g.slice(0,150).forEach(t => {
        const r = row(t, {date:name !== "Hoy", quick:false}), id = idOf(t); if (B.sel.has(id)) r.classList.add("sel");
        const open = r.onclick; r.onclick = e => { if (!B.picking && !e.ctrlKey && !e.metaKey) return open(e); B.sel.has(id) ? B.sel.delete(id) : B.sel.add(id); r.classList.toggle("sel"); drawPick(); };
        L.appendChild(r);
      });
      if (!g.length) L.appendChild(make(`<div class="empty">${name === "Hoy" ? "Nada para hoy." : "Nada sin fecha."}</div>`));
      if (!B.done && (name === "Hoy" || name === "Sin fecha")) dropZone(s, name === "Hoy" ? td : null);
      C.appendChild(s);
    });
    if (!C.children.length) C.appendChild(make(`<div class="empty">No hay tareas con ese filtro.</div>`));
  }
  function drawPick(){
    V.querySelector(".picker")?.remove(); if (!B.sel.size && !B.picking) return;
    const items = () => DATA.tasks.filter(t => B.sel.has(idOf(t))).map(ref), n = B.sel.size;
    const P = make(`<div class="picker"><b>${n ? plural(n,"elegida","elegidas") : "Pulsa las tareas que quieras"}</b><div class="sp"></div></div>`), go = async (p, body, m) => { const it = items(); B.sel.clear(); B.picking = false; await act(p, {items:it, ...body}, m); };
    const add = (l, fn, c="") => { const b = make(`<button class="btn ${c}"${n ? "" : " disabled"}>${l}</button>`); b.onclick = fn; P.appendChild(b); };
    if (!B.done){
      add("Pasar a hoy", () => go("/api/move", {due:td}, "Pasadas a hoy")); add("A mañana", () => go("/api/move", {due:iso(addDays(new Date(),1))}, "Pasadas a mañana"));
      const d = make(`<label class="btn">Otro día <input type="date" aria-label="Otro día"${n ? "" : " disabled"}></label>`); d.lastElementChild.onchange = e => e.target.value && go("/api/move", {due:e.target.value}, `Movidas a ${friendlyDate(e.target.value)}`); P.appendChild(d);
    }
    add(B.done ? "Reabrir" : "Marcar hechas", () => go("/api/donemany", {}, B.done ? "Reabiertas" : "Hechas"), "primary"); add("Eliminar", () => go("/api/deletemany", {}, plural(n,"tarea eliminada","tareas eliminadas")), "danger");
    V.appendChild(P);
  }
  fill(); drawPick(); return V;
}
