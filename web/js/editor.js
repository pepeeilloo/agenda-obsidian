/* ---------- lenguaje natural ---------- */
function parseQuick(input){
  let s = " " + input + " ";
  let due = null, time = null, kind = null, start = null, repeat = null;
  const base = new Date(); base.setHours(0,0,0,0);
  const take = re => { const m = s.match(re); if (m) s = s.replace(m[0]," "); return m; };
  let m;
  // Repeticiones: «cada lunes», «todos los días», «cada 2 semanas», «cada año»
  const DOW = "(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)s?";
  if (take(/\s(de lunes a viernes|entre semana)\s/i)) repeat = "every weekday";
  else if ((m = take(new RegExp(`\\s(?:cada|todos los)\\s+${DOW}\\s`, "i")))) { repeat = "every week"; s += m[1] + " "; }
  else if ((m = take(/\s(?:cada|todos los|todas las)\s+(\d{1,2})?\s*(d[ií]as?|semanas?|mes(?:es)?|años?)\s/i))) {
    const u = {d:"day", s:"week", m:"month", a:"year"}[m[2][0].toLowerCase()];
    repeat = m[1] && +m[1] > 1 ? `every ${+m[1]} ${u}s` : `every ${u}`;
  }
  // Rangos: «del 19 al 28», «del 28 de noviembre al 3 de diciembre», «del 19/11 al 28/11»
  const MES = "(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)";
  const mi = x => MESES.indexOf(x.toLowerCase());
  if ((m = take(new RegExp(`\\s(?:del|desde el)\\s+(\\d{1,2})(?:\\s+de\\s+${MES})?\\s+(?:al|hasta el)\\s+(\\d{1,2})(?:\\s+de\\s+${MES})?\\s`, "i")))) {
    const m2 = m[4] ? mi(m[4]) : m[2] ? mi(m[2]) : base.getMonth();
    const m1 = m[2] ? mi(m[2]) : m2;
    start = new Date(base.getFullYear(), m1, +m[1]); due = new Date(base.getFullYear(), m2, +m[3]);
    if (!m[2] && !m[4] && start < base){ start.setMonth(start.getMonth()+1); due.setMonth(due.getMonth()+1); }
    else if (start < base && due < base){ start.setFullYear(start.getFullYear()+1); due.setFullYear(due.getFullYear()+1); }
    if (due < start) due.setMonth(due.getMonth()+1);
  }
  else if ((m = take(/\s(?:del|desde el)\s+(\d{1,2})[\/\-](\d{1,2})\s+(?:al|hasta el)\s+(\d{1,2})[\/\-](\d{1,2})\s/i))) {
    start = new Date(base.getFullYear(), +m[2]-1, +m[1]); due = new Date(base.getFullYear(), +m[4]-1, +m[3]);
    if (due < start) due.setFullYear(due.getFullYear()+1);
  }
  if ((m = take(/\s(?:a las\s+)?(\d{1,2})[:h.](\d{2})\s/i)) || (m = take(/\sa las (\d{1,2})\s/i))) {
    if (+m[1] < 24) time = `${String(m[1]).padStart(2,"0")}:${m[2]||"00"}`;
  }
  if (start) { /* ya tiene fechas */ }
  else if (take(/\spasado mañana\s/i)) due = addDays(base,2);
  else if (take(/\s(para\s+)?mañana\s/i)) due = addDays(base,1);
  else if (take(/\s(para\s+)?hoy\s/i)) due = base;
  else if ((m = take(/\s(?:el\s+)?(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\s/))) {
    let y = m[3] ? +m[3] : base.getFullYear(); if (y < 100) y += 2000;
    due = new Date(y, +m[2]-1, +m[1]);
    if (!m[3] && due < base) due.setFullYear(y+1);
  }
  else if ((m = take(/\s(?:el\s+)?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s/i))) {
    due = new Date(base.getFullYear(), MESES.indexOf(m[2].toLowerCase()), +m[1]);
    if (due < base) due.setFullYear(due.getFullYear()+1);
  }
  else if ((m = take(/\s(?:el\s+|este\s+|el próximo\s+|próximo\s+)?(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)\s/i))) {
    const name = m[1].toLowerCase().replace("miercoles","miércoles").replace("sabado","sábado");
    let diff = (DIAS.indexOf(name) - base.getDay() + 7) % 7; if (diff === 0) diff = 7;
    due = addDays(base, diff);
  }
  else if ((m = take(/\sen (\d+) días?\s/i))) due = addDays(base, +m[1]);
  else if (take(/\s(la semana que viene|la próxima semana)\s/i)) due = addDays(base, 7);

  if ((m = take(/\s#(examen|entrega|clase|personal|estudio)\b/i))) kind = m[1].toLowerCase();
  else if (/\b(examen|parcial|control|prueba)\b/i.test(s)) kind = "examen";
  else if (/\b(entrega|entregar|práctica|practica|memoria|trabajo)\b/i.test(s)) kind = "entrega";
  else if (/\b(estudiar|repasar|estudio|repaso)\b/i.test(s)) kind = "estudio";
  else if (/\b(clase|tutoría|tutoria|seminario|laboratorio)\b/i.test(s)) kind = "clase";
  else if (/(viaje|vacaciones|me voy|excursión|excursion|puente|escapada|fiesta|boda|cumple|dentista|médico|medico|gimnasio|gym|entreno|cena|comida|quedar)/i.test(s)) kind = "personal";

  if (/cumple/i.test(s) && due && !repeat) repeat = "every year";
  if (repeat && !due && !start) due = base;
  if (repeat === "every weekday" && due && [0,6].includes(due.getDay())) due = addDays(due, due.getDay() ? 2 : 1);
  if (start) repeat = null;
  return {text: s.replace(/\s+/g," ").trim(), due: due ? iso(due) : null, start: start ? iso(start) : null, time, kind, repeat};
}

// Entiende la hora escrita de muchas formas. Devuelve "HH:MM" o null.
function parseTime(raw){
  if (!raw) return null;
  let s = raw.toLowerCase().replace(/\s+/g," ").replace(/^a las /,"").replace(/ ?(horas|hrs|hr|h)$/,"").trim();
  let pm = /(pm|p\.m\.|de la tarde|de la noche)$/.test(s), am = /(am|a\.m\.|de la mañana)$/.test(s);
  s = s.replace(/ ?(pm|p\.m\.|am|a\.m\.|de la tarde|de la noche|de la mañana)$/,"").trim();
  let h, m = 0, x;
  if ((x = s.match(/^(\d{1,2}) y media$/))) { h = +x[1]; m = 30; }
  else if ((x = s.match(/^(\d{1,2}) y cuarto$/))) { h = +x[1]; m = 15; }
  else if ((x = s.match(/^(\d{1,2}) menos cuarto$/))) { h = +x[1] - 1; m = 45; }
  else if ((x = s.match(/^(\d{1,2})[:.,h' ](\d{1,2})$/))) { h = +x[1]; m = +x[2]; if (x[2].length === 1) m *= 10; }
  else if ((x = s.match(/^(\d{3,4})$/))) { h = +x[1].slice(0, -2); m = +x[1].slice(-2); }
  else if ((x = s.match(/^(\d{1,2})$/))) { h = +x[1]; }
  else return null;
  // «a las 5» casi siempre es por la tarde: de 1 a 7 sin cero delante → 13:00–19:00
  const hourTxt = (x[1] || "").length >= 3 ? x[1].slice(0, -2) : x[1];
  if (!pm && !am && hourTxt.length === 1 && h >= 1 && h <= 7) h += 12;
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  if (h < 0 || h > 23 || m > 59) return null;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
}

/* ---------- editor ---------- */
// Al teclear una fecha, el navegador avisa antes de tiempo (año 0002, día a medias). Se espera a que esté entera.
const halfDate = i => i.value ? !/^[2-9]\d{3}-\d\d-\d\d$/.test(i.value) : i.validity.badInput;
for (const ev of ["input","change"]) document.addEventListener(ev, e => { if (e.target.getAttribute("type") === "date" && halfDate(e.target)) e.stopPropagation(); }, true);

const ed = {task:null, kind:"", start:null, due:null, time:null, repeat:"", subs:[], notes:"", moreTimes:false, touched:{}};
// Horas rápidas: las de siempre delante, el resto en «Más horas»
const MAIN_TIMES = ["15:30","16:30","17:30"];
const MORE_TIMES = ["08:00","09:00","10:30","11:25","12:20","13:00","14:00","18:30","19:30","20:30","21:30","23:59"];

function opt(label, on, fn, cls=""){
  const b = make(`<button type="button" class="opt ${cls}${on ? " on" : ""}" aria-pressed="${!!on}">${esc(label)}</button>`);
  b.onclick = fn; return b;
}
const pickEd = (field, v) => () => { ed[field] = v; ed.touched[field] = true; renderEditorOpts(); };

function whenOptions(){
  const base = parseISO(todayISO()), sat = addDays(base, (6 - base.getDay() + 7) % 7), mon = addDays(base, ((8 - base.getDay()) % 7) || 7);
  return [["Sin fecha",null], ["Hoy",iso(base)], ["Mañana",iso(addDays(base,1))], ["Este finde",iso(sat)], ["Próx. lunes",iso(mon)]];
}
function renderEditorOpts(){
  $("#edKinds").replaceChildren(...Object.entries(KINDS).map(([k,v]) => opt(v.label, ed.kind === k, pickEd("kind", k))));
  const W = $("#edWhen"), multi = !!ed.start;
  $("#edTimeBox").hidden = multi; $("#edRepeatBox").hidden = multi || !ed.due;
  if (multi){
    const n = daysBetween(ed.start, ed.due) + 1;
    const row = make(`<div class="range-row"><label>Desde <input type="date" id="edFrom" min="2000-01-01" value="${ed.start}"></label><label>hasta <input type="date" id="edTo" value="${ed.due}" min="${ed.start}"></label><span class="hint" style="margin:0">${n > 0 ? plural(n,"día","días") : ""}</span></div>`);
    // Las casillas no se redibujan mientras se teclea: perderían el cursor
    const [from,to] = row.querySelectorAll("input"), count = () => { const k = daysBetween(ed.start, ed.due) + 1; row.querySelector(".hint").textContent = k > 0 ? plural(k,"día","días") : ""; };
    from.onchange = () => { const v = from.value; if (!v) return; const len = daysBetween(ed.start, ed.due); ed.start = to.min = v; ed.due = to.value = iso(addDays(parseISO(v), Math.max(len,0))); ed.touched.due = true; count(); };
    to.onchange = () => { ed.due = to.value || ed.start; ed.touched.due = true; count(); };
    W.replaceChildren(opt("Un solo día", false, () => { ed.start = null; ed.touched.due = true; renderEditorOpts(); }), opt("Varios días", true, () => {}), row);
    return;
  }
  const opts = whenOptions(), known = opts.some(([,v]) => v === (ed.due || null));
  const pick = make(`<label class="opt${!known ? " on" : ""}"><input type="date" min="2000-01-01" aria-label="Otra fecha" value="${ed.due || ""}"></label>`);
  // También con input: si se esperase a salir de la casilla, «Se repite» aparecería justo al pulsar Añadir y movería el botón
  pick.firstElementChild.oninput = pick.firstElementChild.onchange = e => {      // sin redibujar la casilla: perdería el cursor a mitad de teclear
    ed.due = e.target.value || null; ed.touched.due = true;
    const at = opts.findIndex(([,v]) => v === ed.due), on = at < 0 ? pick : W.children[at];
    [...W.children].forEach(b => { b.classList.toggle("on", b === on); if (b.matches("button")) b.setAttribute("aria-pressed", b === on); });
    $("#edRepeatBox").hidden = !ed.due;
  };
  const range = opt("Varios días", false, () => { ed.start = ed.due || todayISO(); ed.due = iso(addDays(parseISO(ed.start), 2)); ed.time = null; ed.repeat = ""; ed.touched.due = true; renderEditorOpts(); });
  range.title = "Para viajes, vacaciones o cualquier cosa que dure varios días";
  W.replaceChildren(...opts.map(([l,v]) => opt(l, (ed.due || null) === v, pickEd("due", v))), pick, range);

  const T = $("#edTime"), none = opt("Sin hora", !ed.time, pickEd("time", null));
  const chip = (h, cls="") => { const b = opt(h, ed.time === h, pickEd("time", h), cls); b.dataset.time = h; return b; };
  if (ed.time && MORE_TIMES.includes(ed.time)) ed.moreTimes = true;
  // Hora escrita a mano: «1745», «17:45», «9», «5 y media», «6pm»…
  const custom = ed.time && !MAIN_TIMES.includes(ed.time) && !(ed.moreTimes && MORE_TIMES.includes(ed.time));
  const box = make(`<label class="opt time-type${custom ? " on" : ""}"><input aria-label="Otra hora" inputmode="numeric" placeholder="otra hora" value="${custom ? ed.time : ""}" autocomplete="off"></label>`), inp = box.firstElementChild;
  inp.oninput = () => {
    const v = inp.value.trim(), p = parseTime(v);
    box.classList.toggle("bad", !!v && !p); box.classList.toggle("on", !!p);
    ed.time = p || (v ? ed.time : null); ed.touched.time = true;
    box.title = p ? `Se guardará a las ${p}` : v ? "Escribe algo como 17:45 o 1745" : "";
    T.querySelectorAll("[data-time]").forEach(b => b.classList.toggle("on", b.dataset.time === ed.time)); none.classList.toggle("on", !ed.time);
  };
  inp.onblur = () => { const p = parseTime(inp.value.trim()); if (p) inp.value = p; };
  inp.onkeydown = e => { if (e.key === "Enter" && inp.value && !parseTime(inp.value.trim())) e.preventDefault(); };
  const more = opt(ed.moreTimes ? "Menos" : "Más horas", false, () => { ed.moreTimes = !ed.moreTimes; renderEditorOpts(); }, "more-btn");
  T.replaceChildren(none, ...MAIN_TIMES.map(h => chip(h,"main")), box, more, ...(ed.moreTimes ? [make(`<span class="break"></span>`), ...MORE_TIMES.map(h => chip(h))] : []));

  const R = $("#edRepeat"), list = REPEATS.some(x => x[0] === ed.repeat) ? REPEATS : [...REPEATS, [ed.repeat, repeatText(ed.repeat)]];
  R.innerHTML = list.map(([v,l]) => `<option value="${esc(v)}"${v === ed.repeat ? " selected" : ""}>${esc(l)}</option>`).join("");
  $("#edRepeatHint").textContent = ed.repeat && ed.kind === "clase" ? "Sale en tu horario cada vez. No hay que marcarla." : ed.repeat ? "Al marcarla como hecha aparece la siguiente." : "";
}
$("#edRepeat").onchange = e => { ed.repeat = e.target.value; ed.touched.repeat = true; renderEditorOpts(); };

// Pasos de la tarea
function renderSteps(focusAt=null){
  const L = $("#edSteps"), locked = ed.task && ed.task.simple === false;
  $("#edStepsBox").hidden = locked; $("#edLocked").hidden = !locked;
  L.replaceChildren(...ed.subs.map((x,i) => {
    const el = make(`<div class="step${x.done ? " done" : ""}"><button type="button" class="check" aria-label="${x.done ? "Reabrir" : "Hecho"}">${icon("check").replace('class="i"','fill="none"')}</button><input value="${esc(x.text)}" aria-label="Paso ${i+1}"><button type="button" class="ib" title="Quitar" aria-label="Quitar">${icon("x")}</button></div>`), [c,inp,del] = el.children;
    c.onclick = () => { x.done = !x.done; renderSteps(); };
    inp.oninput = () => x.text = inp.value;
    inp.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); $("#edStep").focus(); } else if (e.key === "Backspace" && !inp.value){ e.preventDefault(); ed.subs.splice(i,1); renderSteps(); $("#edStep").focus(); } };
    del.onclick = () => { ed.subs.splice(i,1); renderSteps(); };
    return el;
  }));
  L.scrollTop = 1e6;
}
function addStep(){ const v = $("#edStep").value.trim(); if (!v) return false; v.split(/\s*;\s*/).filter(Boolean).forEach(t => ed.subs.push({text:cap(t), done:false})); $("#edStep").value = ""; renderSteps(); return true; }
$("#edStep").onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); if (!addStep()) $("#form").requestSubmit(); } };

const ED_HINT = "Escribe como hablas: «examen de física el viernes a las 9», «gimnasio cada martes a las 18:30»";
function openEditor({task=null, due=null, text="", kind=""}={}){
  if (task) task = task.base || task;
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  Object.assign(ed, {task, kind: task ? kindOf(task) : kind, due: task ? task.due : due, start: task && isEvent(task) ? task.start : null, time: task ? task.time : null,
    repeat: task?.repeat || "", subs: (task?.subs || []).map(x => ({...x})), notes: (task?.notes || []).join("\n"), moreTimes:false,
    touched: task ? {kind:1,due:1,time:1,repeat:1} : {due: due ? 1 : 0, kind: kind ? 1 : 0}});
  $("#edTitle").textContent = task ? (isEvent(task) ? "Editar evento" : "Editar tarea") : due ? `Nueva tarea para ${friendlyDate(due)}` : "Nueva tarea";
  $("#edText").value = task ? task.text : text; $("#edHint").textContent = task ? "" : ED_HINT;
  $("#edDelete").hidden = !task; $("#edFocus").hidden = !task || task.done || isEvent(task) || isClass(task); $("#edFocus").textContent = `Empezar ${FOCUS_MIN} min`;
  $("#edSave").textContent = task ? "Guardar cambios" : "Añadir"; $("#edNotes").value = ed.notes; $("#edStep").value = "";
  $("#edSrc").innerHTML = task ? `Guardada en <a href="${obsidianURL(task.file)}">${esc(task.file.replace(/\.md$/,""))}</a>` : "";
  renderEditorOpts(); renderSteps(); $("#editor").showModal();
  const i = $("#edText"); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  if (text) i.dispatchEvent(new Event("input"));
}
$("#edText").addEventListener("input", () => {
  if (ed.task) return;
  const p = parseQuick($("#edText").value), found = [];
  if (!ed.touched.due){
    if (p.start){ ed.start = p.start; ed.due = p.due; found.push(rangeText(p)); }
    else { ed.start = null; ed.due = p.due; if (p.due) found.push(friendlyDate(p.due)); }
  }
  if (p.time && !ed.touched.time){ ed.time = p.time; found.push(p.time); }
  if (p.kind && !ed.touched.kind){ ed.kind = p.kind; found.push(KINDS[p.kind].label.toLowerCase()); }
  if (!ed.touched.repeat){ ed.repeat = p.repeat || ""; if (p.repeat) found.push(repeatText(p.repeat).toLowerCase()); }
  $("#edHint").innerHTML = found.length ? `He entendido: <b>${esc(found.join(", "))}</b>` : esc(ED_HINT);
  renderEditorOpts();
});
$("#form").addEventListener("submit", async e => {
  e.preventDefault(); addStep();
  let text = $("#edText").value.trim(); if (!text){ $("#edText").focus(); return; }
  if (!ed.task){
    const p = parseQuick(text);
    if ((p.start && ed.start === p.start) || (p.due && ed.due === p.due) || (p.time && ed.time === p.time) || /#(examen|entrega|clase|personal|estudio)\b/i.test(text)) text = p.text || text;
    text = cap(text);
  }
  if (ed.start && ed.due < ed.start) return toast("La fecha de fin es anterior a la de inicio", false);
  const body = {text, kind: ed.kind || null, start: ed.start || null, due: ed.due || null, time: ed.start ? null : ed.time || null, repeat: ed.start || !ed.due ? null : ed.repeat || null};
  const locked = ed.task && ed.task.simple === false;
  if (!locked) Object.assign(body, {subs: ed.subs, notes: $("#edNotes").value.split("\n").filter(x => x.trim())});
  $("#editor").close();
  const ok = ed.task ? await act("/api/update", {...ref(ed.task), ...body, block: ed.task.block || ""}, "Cambios guardados")
    : await act("/api/add", body, ed.start ? `Añadido: ${rangeText(body)}` : ed.due ? `Añadida para ${friendlyDate(ed.due)}` : "Añadida sin fecha");
  if (!ok) $("#editor").showModal();          // no se pierde lo escrito
});
$("#edDelete").onclick = async () => { const t = ed.task; $("#editor").close(); await act("/api/delete", ref(t), "Tarea eliminada"); };
$("#edCancel").onclick = $("#edClose").onclick = () => $("#editor").close();
$("#edFocus").onclick = () => { const t = ed.task; $("#editor").close(); startFocus(t); };
