/* ---------- ventanas de día, pronto y asignatura ---------- */
let dayOpen = null;
function openDay(k){ dayOpen = k; renderDay(); if (!$("#dayDlg").open) $("#dayDlg").showModal(); }
const openSoon = () => openDay("soon");
function renderDay(){
  const k = dayOpen; if (!k) return; const box = $("#dayList"); box.innerHTML = "";
  $("#dayFoot").hidden = k === "soon";
  if (k === "soon"){
    $("#dayTitle").textContent = "Todo lo pendiente"; const g = soonGroups();
    for (const [n,l] of [["Atrasadas",g.late],["Sesiones para recuperar",g.missed],["Ahora mismo",g.now],["Más adelante",g.next],["Sin fecha",g.undated]]) if (l.length){
      const h = make(`<h4>${n}</h4>`); box.appendChild(h); l.forEach(t => box.appendChild(row(t,{date:true,quick:true})));
      if (l === g.late || l === g.missed){ const b = make(`<button class="lk" style="margin-left:12px;font-family:var(--txt)">Pasar todas a hoy</button>`); b.onclick = () => act("/api/move", {items:l.map(ref), due:todayISO()}, "Pasadas a hoy"); h.appendChild(b); }
    }
    return;
  }
  const d = parseISO(k); $("#dayTitle").textContent = cap(longDate(d));
  const evs = allEvents().filter(x => x.start <= k && k <= x.due), items = dayTasks(k);
  evs.forEach(x => box.appendChild(row(x))); items.forEach(x => box.appendChild(row(x,{quick:true})));
  if (!evs.length && !items.length) box.innerHTML = `<div class="empty">No hay nada este día.</div>`;
  $("#dayNote").textContent = DATA.dailies[k] ? "Abrir nota diaria" : "Crear nota diaria";
}
$("#dayAdd").onclick = () => { const k = dayOpen; $("#dayDlg").close(); openEditor({due:k}); };
$("#dayWeek").onclick = () => { cursor = parseISO(dayOpen); $("#dayDlg").close(); setView("week"); };
$("#dayNote").onclick = () => openNote(dayOpen);
$("#dayDlg").addEventListener("close", () => { dayOpen = null; });

let subjOpen = null;
const fileLink = f => `<a class="fl" href="${fileURL(f)}" title="Abrir en Obsidian: ${esc(f.file)}">${icon(f.kind === "pdf" ? "pdf" : "note")}<span>${esc(f.name)}</span></a>`;
const fileURL = f => `obsidian://open?vault=${encodeURIComponent(DATA.vaultName)}&file=${encodeURIComponent(f.file.replace(/\.md$/,""))}`;
async function openSubject(id){
  subjOpen = {id, files:null}; renderSubject(); if (!$("#subj").open) $("#subj").showModal();
  try { const r = await api("/api/subject?id=" + id); if (subjOpen && subjOpen.id === id){ subjOpen.files = r; renderSubject(); } } catch(e){ toast(e.message,false); }
}
function renderSubject(){
  const s = subjOpen && subj(subjOpen.id); if (!s) return $("#subj").close();
  const e = exams().find(x => x.subject === s.id), td = todayISO(), fl = subjOpen.files, keep = $("#subjIn .list")?.scrollTop || 0;
  const ses = e ? e.ses : DATA.tasks.filter(t => isStudy(t) && t.subject === s.id && t.due >= td).sort(byWhen), qs = DATA.tests.filter(q => q.subject === s.id);
  const D = $("#subjIn"); D.innerHTML = `<h2 style="font-size:27px"><span>${esc(s.name)}</span><span style="font:400 14px var(--txt);color:var(--muted)">${e ? `${e.days ? `Quedan ${plural(e.days,"día","días")}` : "Es hoy"}, ${longDate(parseISO(e.due))}${e.tasks[0].time ? ` a las ${e.tasks.map(t=>t.time).filter(Boolean).join(" y ")}` : ""}` : ""}</span>${`<button class="btn ghost round x" aria-label="Cerrar">${icon("x")}</button>`}</h2><div class="sact"></div>
    <div class="two"><div><div class="hd"><h3>Sesiones</h3><span>${ses.length ? `${ses.filter(t=>t.done).length} de ${ses.length} hechas` : ""}</span></div><div class="list"></div></div>
    <div><div class="hd"><h3>Material</h3>${fl && fl.index ? `<a class="lk" style="margin-left:auto" href="${obsidianURL(fl.index)}">Abrir la nota de la asignatura</a>` : ""}</div><div class="list"></div></div></div>`;
  D.querySelector(".x").onclick = () => $("#subj").close();
  const X = D.querySelector(".sact"), g0 = DATA.grades.find(g => g.subject === s.id), gi = g0 && gradeInfo(g0, guess), rv = DATA.review[s.id];
  const act_ = (l, ic, fn) => { const b = make(`<button class="btn">${icon(ic)}${l}</button>`); b.onclick = fn; X.appendChild(b); };
  if (gi && gi.fin) X.appendChild(make(`<span class="need">${gi.out ? "No llega ni con un 10" : `En el final necesitas un <b>${num(gi.need)}</b>`}</span>`));
  act_(g0 ? "Notas" : "Poner notas", "chart", () => { $("#subj").close(); openGrades(s.id); });
  if (rv) act_(rv.due ? `Repasar ${Math.min(rv.due,20)}` : "Repasar 10", "quiz", () => openReview(s.id, rv.due ? Math.min(rv.due,20) : 10));
  act_("Copiar cómo voy", "copy", async () => { await copyText(subjectText(s.id, subjOpen.files)); toast("Copiado. Pégalo donde quieras", false); });
  const [L,M] = D.querySelectorAll(".list");
  [...ses].sort((a,b) => (a.done-b.done) || byWhen(a,b)).forEach(t => { const r = row({...t},{date:true,quick:true}), p = parts(t); r.querySelector(".tx").innerHTML = `<div class="ttl">${esc(p.rest)}</div>`; r.onclick = () => openEditor({task:t}); r.querySelector(".check").onclick = ev => { ev.stopPropagation(); complete(t,ev); }; L.appendChild(r); });
  if (!ses.length) L.innerHTML = `<div class="empty">No hay sesiones de estudio puestas.</div>`; L.scrollTop = keep;
  if (qs.length){ qs.sort((a,b) => testOrder(a)-testOrder(b)).forEach(q => M.appendChild(testRow(q))); }
  if (!fl) return;
  let g = null; fl.files.filter(f => !qs.some(q => q.file === f.file)).forEach(f => { if (f.folder !== g){ g = f.folder; if (g) M.appendChild(make(`<div style="color:var(--muted);font-size:13px;padding:9px 8px 2px">${esc(g)}</div>`)); } M.appendChild(make(fileLink(f))); });
  if (!fl.files.length) M.appendChild(make(`<div class="empty">La carpeta aún está vacía.</div>`));
}
$("#subj").addEventListener("close", () => { subjOpen = null; });

/* ---------- cómo voy, en texto para copiar ---------- */
function subjectText(id, fl){
  const s = subj(id), e = exams().find(x => x.subject === id), g = DATA.grades.find(x => x.subject === id), x = g && gradeInfo(g, guess), td = todayISO(), out = [`# ${s.name}: cómo voy (${longDate(new Date())})`, ""];
  if (e) out.push(`Examen: ${longDate(parseISO(e.due))}${e.tasks[0].time ? `, ${e.tasks.map(t => t.time).filter(Boolean).join(" y ")}` : ""}. ${e.days ? `Quedan ${plural(e.days,"día","días")}` : "Es hoy"}.`, "");
  if (g){
    out.push("## Notas", ...g.rows.map(r => `- ${r.part} (${num(r.weight,2)} %): ${r.value === null ? "pendiente" : num(r.value,3) + (r.est ? " (supuesta)" : "")}`));
    if (g.min) out.push(`- Mínimo en el final: ${num(g.min)}`);
    if (x.fin) out.push(`- Necesito ${x.out ? "más de un 10" : `un ${num(x.need)}`} en el final${x.pend ? `, contando un ${num(guess)} en lo pendiente` : ""}.`); out.push("");
  }
  const ses = DATA.tasks.filter(t => isStudy(t) && t.subject === id && !t.done).sort(byWhen), did = DATA.tasks.filter(t => isStudy(t) && t.subject === id && t.done).sort(byWhen);
  if (ses.length) out.push(`## Me queda por estudiar (sesiones de ${FOCUS_MIN} min)`, ...ses.map(t => `- ${shortDate(t.due)} ${MESES[parseISO(t.due).getMonth()].slice(0,3)} ${t.time || ""}: ${parts(t).rest}${t.due < td ? " (atrasada)" : ""}`), "");
  if (did.length) out.push("## Ya he estudiado", ...did.slice(-15).map(t => `- ${parts(t).rest}`), "");
  const ts = DATA.tests.filter(q => q.subject === id).map(q => lastTest(q.name)).filter(Boolean);
  if (ts.length) out.push("## Mis últimos test", ...ts.map(l => `- ${l.name}: ${l.ok}/${l.n}${l.failed.length ? `, fallé las preguntas ${l.failed.join(", ")}` : ""}`), "");
  if (fl?.files?.length) out.push("## Material que tengo en Obsidian", ...fl.files.slice(0,60).map(f => `- ${f.folder ? f.folder + "/" : ""}${f.name}`), "");
  out.push("Ayúdame con esto teniendo en cuenta lo que me queda, lo que fallo y el tiempo que hay. No me metas temas que no entren.");
  return out.join("\n");
}
function progressText(){
  const td = todayISO(), wk = iso(addDays(new Date(), -7)), late = DATA.tasks.filter(t => isStudy(t) && !t.done && t.due < td).length, did = DATA.tasks.filter(t => isStudy(t) && t.done && (t.doneDate||"") > wk).length;
  return [`# Cómo voy (${longDate(new Date())})`, "", `En los últimos 7 días he hecho ${plural(did,"sesión","sesiones")} de estudio. ${late ? `Tengo ${plural(late,"atrasada","atrasadas")}.` : "No tengo atrasos."}`, "", "## Exámenes",
    ...exams().map(e => { const g = DATA.grades.find(x => x.subject === e.subject), x = g && gradeInfo(g, guess), p = e.subject && e.ses.length > e.done ? PACE[pace(e).state] : ""; return `- ${e.name}: ${longDate(parseISO(e.due))}, quedan ${plural(e.days,"día","días")}. ${e.done} de ${e.ses.length} sesiones hechas${p ? `, ${p}` : ""}.${x?.fin ? ` Necesito ${x.out ? "más de un 10" : `un ${num(x.need)}`}.` : ""}`; }),
    ...(mean(DATA.transcript.rows.filter(passed)) === null ? [] : ["", `Mi nota media de la carrera es un ${num(mean(DATA.transcript.rows.filter(passed)),2)}, con ${num(creditsOf(DATA.transcript.rows.filter(passed)))} de ${num(DATA.transcript.total)} créditos.`]),
    "", "## Esta semana", ...DATA.tasks.filter(t => !t.done && t.due >= td && t.due <= iso(addDays(new Date(),6)) && !isEvent(t)).sort(byWhen).map(t => `- ${shortDate(t.due)} ${t.time || ""}: ${oneLine(t)}`),
    "", "Dime en qué me centro hoy y qué dejarías fuera si no me da tiempo a todo."].join("\n");
}
