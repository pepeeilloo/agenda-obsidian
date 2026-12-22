/* ---------- buscador ---------- */
const flat = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
let P = {items:[], sel:0, n:0};
function openPal(){ if ($("#pal").open) return; $("#palQ").value = ""; $("#pal").showModal(); palette(); }
async function palette(){
  const q = $("#palQ").value.trim(), n = ++P.n, w = flat(q).split(/\s+/).filter(Boolean), hit = s => { const f = flat(s); return w.every(x => f.includes(x)); };
  const go = [...VIEWS.map(([v,l]) => ({ic:"view", t:`Ir a ${l}`, go:() => setView(v)})), {ic:"plus", t:"Nueva tarea", go:() => openEditor()}, {ic:"play", t:"Empezar un bloque de estudio", go:() => startFocus(nextUp(true))},
    {ic:"note", t:"Nota diaria de hoy", s:"Obsidian", go:() => openNote(todayISO())}, {ic:"sun", t:"Cambiar tema claro u oscuro", go:nextTheme}, ...moreItems().filter(x => x !== "-").map(x => ({ic:x.ic, t:x.t, go:x.go}))];
  const sj = DATA.subjects.map(s => ({ic:"book", t:s.name, s:"Asignatura", k:`${s.name} ${s.short}`, go:() => openSubject(s.id)}));
  let L;
  if (!w.length) L = go;
  else {
    const p = parseQuick(q), td = todayISO();
    const create = {ic:"plus", t:`Crear tarea: ${cap(p.text || q)}`, s:[p.start ? rangeText(p) : p.due ? friendlyDate(p.due) : "sin fecha", p.start ? "" : p.time||"", p.repeat ? repeatText(p.repeat).toLowerCase() : "", p.kind ? KINDS[p.kind].label.toLowerCase() : ""].filter(Boolean).join(", "), go:() => addQuick(p, p.due, q)};
    const ts = DATA.tasks.filter(t => !t.done && hit(oneLine(t))).sort((a,b) => (a.due||"9").localeCompare(b.due||"9")).slice(0,5).map(t => ({ic:"task", t:oneLine(t), s:t.due ? `${cap(friendlyDate(t.due))} ${t.time||""}` : "Sin fecha", go:() => openEditor({task:t})}));
    const tq = DATA.tests.filter(x => hit(x.name)).slice(0,4).map(x => ({ic:"quiz", t:x.name, s:`Hacer el test, ${x.n} preguntas`, go:() => openTest(x)}));
    const idea = {ic:"bulb", t:`Guardar como idea: ${cap(q.replace(/^idea:?\s*/i,"") || q)}`, go:() => act("/api/idea", {text:cap(q.replace(/^idea:?\s*/i,"") || q)}, "Idea guardada en Obsidian")};
    if (/^idea\b/i.test(q)) return drawPal([idea, create], 0);
    const head = [...sj.filter(x => hit(x.k)), ...go.filter(x => hit(x.t)), ...tq, ...ts], dated = p.due || p.time;
    L = dated ? [create, ...head] : [...head, create, idea]; drawPal(L, 0);
    await new Promise(r => setTimeout(r, 110)); if (n !== P.n) return;
    try { const r = await api("/api/search?q=" + encodeURIComponent(q)); if (n !== P.n) return;
      const fs = r.results.map(f => ({ic:f.kind === "pdf" ? "pdf" : "note", t:f.name, s:f.snippet || f.file.split("/").slice(0,-1).join(" / "), go:() => { location.href = fileURL(f); }}));
      L = dated ? [create, ...head, ...fs] : [...head, ...fs, create, idea]; } catch {}
  }
  drawPal(L, P.sel < L.length && w.length ? P.sel : 0);
}
function drawPal(L, sel){
  P.items = L; P.sel = sel; const R = $("#palRes"); R.innerHTML = "";
  L.forEach((x,i) => { const b = make(`<button class="pr${i===sel?" sel":""}" tabindex="-1">${icon(x.ic)}<div><span>${esc(x.t)}</span>${x.s ? `<small>${esc(x.s)}</small>` : ""}</div></button>`); b.onclick = () => runPal(i); b.onmousemove = () => { if (P.sel !== i) selPal(i); }; R.appendChild(b); });
}
function selPal(i){ const c = $("#palRes").children; if (!c.length) return; c[P.sel]?.classList.remove("sel"); P.sel = (i+c.length)%c.length; c[P.sel].classList.add("sel"); c[P.sel].scrollIntoView({block:"nearest"}); }
function runPal(i){ const x = P.items[i]; if (!x) return; P.n++; $("#pal").close(); x.go(); }
$("#palQ").oninput = () => { P.sel = 0; palette(); };
$("#palQ").onkeydown = e => { if (e.key === "ArrowDown"){ e.preventDefault(); selPal(P.sel+1); } else if (e.key === "ArrowUp"){ e.preventDefault(); selPal(P.sel-1); } else if (e.key === "Enter"){ e.preventDefault(); runPal(P.sel); } };
