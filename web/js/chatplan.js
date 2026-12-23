/* ---------- plan de estudio con un chat: las preguntas ---------- */
const CP_STEPS = [["De qué te examinas","¿De qué asignaturas te examinas?"],["Fechas","¿Cuándo es cada examen?"],["Contenidos","¿Qué entra en cada uno?"],["Horarios","¿Cuándo puedes estudiar?"],["A tu manera","¿Cómo lo quieres?"],["El texto","Cópialo y pégalo en tu chat"],["La respuesta","Trae aquí lo que te conteste"]];
let CP = null;
const cpSave = () => store.set("agenda.chatplan", JSON.stringify(CP));
function cpNew(){
  const r = DATA.settings.plan_rules, ex = exams(), items = ex.map(e => ({on:true, id:e.subject || "", name:e.name, date:e.due, time:e.tasks.find(t => t.time)?.time || "", topics:"", level:"mid"}));
  DATA.subjects.filter(s => !ex.some(e => e.subject === s.id)).forEach(s => items.push({on:!ex.length, id:s.id, name:s.name, date:"", time:"", topics:"", level:"mid"}));
  return {step:0, items, days:r.weekend === false ? [1,2,3,4,5] : [1,2,3,4,5,6,0], slots:[...new Set([...r.morning, ...r.afternoon])].sort(), max:r.max || 4, minutes:FOCUS_MIN, review:true, mock:true, calm:true, extra:"", answer:""};
}
function cpContext(){
  const c = planContext(), by = tasksByDay(c.today, iso(addDays(new Date(), 180))), busy = {}, planned = {};
  for (const k in by){ busy[k] = by[k].filter(t => !t.done && t.time).map(t => t.time); planned[k] = by[k].filter(t => isStudy(t) && !(t.done && k === c.today)).length; }
  return {...c, busy, planned};
}
const cpFree = () => chatPlan.free(CP, cpContext());
function openChatPlan(){
  try { CP = JSON.parse(store.get("agenda.chatplan","null")); } catch { CP = null; }
  if (!CP || !Array.isArray(CP.items) || !Array.isArray(CP.slots) || (chatPlan.last(CP) || "9999") < todayISO()) CP = cpNew();
  const D = openAny("Crear un plan de estudio", `<div class="set cpl"><nav></nav><div class="pane"></div></div><div class="foot"><button type="button" class="btn ghost zero">Empezar de cero</button><span class="note" role="status"></span><div class="sp"></div><button type="button" class="btn ghost back">Atrás</button><button type="button" class="btn primary next"></button></div>`, "wide");
  const Z = D.querySelector(".zero"); Z.onblur = () => { Z.textContent = "Empezar de cero"; };
  Z.onclick = () => { if (Z.textContent !== "¿Borrar lo escrito?"){ Z.textContent = "¿Borrar lo escrito?"; return; } Z.onblur(); CP = cpNew(); cpSave(); cpDraw(); };
  D.querySelector(".back").onclick = () => { CP.step--; cpSave(); cpDraw(); };
  cpDraw();
}
// Lo que falta para poder pasar de una pregunta a la siguiente
function cpMissing(i){
  const on = chatPlan.chosen(CP);
  if (i === 0) return on.length ? "" : "Elige al menos una asignatura";
  if (i === 1){ const x = on.find(x => !x.date || x.date <= todayISO()); return !x ? "" : x.date ? `El examen de ${x.name} tiene que ser a partir de mañana` : `Falta la fecha de ${x.name}`; }
  if (i === 3) return !CP.days.length ? "Elige algún día" : !CP.slots.length ? "Escribe alguna hora" : !cpFree().length ? "No queda ningún hueco libre antes de los exámenes" : "";
  return "";
}
const cpReach = () => { let i = 0; while (i < 6 && !cpMissing(i)) i++; return i; };
function cpDraw(){
  const D = $("#anyIn"), N = D.querySelector("nav"), P = D.querySelector(".pane"), next = D.querySelector(".next"), note = D.querySelector(".note"); CP.step = Math.min(CP.step, cpReach());
  const reach = cpReach(), i = CP.step; note.textContent = "";
  N.replaceChildren(...CP_STEPS.map(([l], k) => { const b = make(`<button type="button" aria-pressed="${k === i}"${k > reach ? " disabled" : ""}>${l}</button>`); b.onclick = () => { CP.step = k; cpSave(); cpDraw(); }; return b; }));
  D.querySelector(".back").hidden = !i; next.hidden = i === 6; next.textContent = i === 5 ? "Ya tengo la respuesta" : "Siguiente";
  next.onclick = () => { const m = cpMissing(i); if (m){ note.textContent = m; return; } CP.step++; cpSave(); cpDraw(); };
  P.replaceChildren(make(`<h3>${CP_STEPS[i][1]}</h3>`)); P.scrollTop = 0; [cpWhat, cpWhen, cpTopics, cpHours, cpStyle, cpText, cpAnswer][i](P);
}
function cpWhat(P){
  const V = make(`<div class="vl"></div>`), A = make(`<label class="fld"><span>¿Falta alguna?</span><input placeholder="Escríbela y pulsa Intro" autocomplete="off" maxlength="60"></label>`), I = A.querySelector("input");
  const draw = () => V.replaceChildren(...CP.items.map(x => { const b = make(`<button type="button" class="opt${x.on ? " on" : ""}" aria-pressed="${x.on}">${esc(x.name)}${x.date ? `, ${shortDate(x.date)}` : ""}</button>`); b.onclick = () => { x.on = !x.on; cpSave(); draw(); }; return b; }));
  const add = () => { const name = I.value.trim(); if (!name) return; const old = CP.items.find(x => chatPlan.flat(x.name) === chatPlan.flat(name)); old ? old.on = true : CP.items.push({on:true, id:"", name:cap(name), date:"", time:"", topics:"", level:"mid"}); I.value = ""; cpSave(); draw(); };
  I.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); add(); } }; I.onchange = add; draw(); P.append(V, A);
}
function cpWhen(P){
  P.append(make(`<p class="tip">La hora es opcional.</p>`), ...chatPlan.chosen(CP).map(x => {
    const r = make(`<div class="ln"><span>${esc(x.name)}</span><span class="cpd"><input type="date" min="${iso(addDays(new Date(),1))}" value="${x.date}" aria-label="Fecha del examen de ${esc(x.name)}"><input class="tm" value="${x.time}" placeholder="Hora" aria-label="Hora del examen de ${esc(x.name)}" autocomplete="off"></span></div>`), [d,t] = r.querySelectorAll("input");
    d.oninput = d.onchange = () => { x.date = /^\d{4}-\d\d-\d\d$/.test(d.value) ? d.value : ""; cpSave(); };
    t.onchange = () => { const v = parseTime(t.value.trim()); t.classList.toggle("bad", !!t.value.trim() && !v); x.time = v || ""; if (v) t.value = v; cpSave(); }; return r;
  }));
}
function cpTopics(P){
  P.append(make(`<p class="tip">Un tema por línea. Si lo dejas vacío, adjunta tus apuntes en el chat y los sacará de ahí.</p>`), ...chatPlan.chosen(CP).map(x => {
    const b = make(`<section class="cpt"><div class="ln"><b>${esc(x.name)}</b><span class="seg" role="group" aria-label="Cómo llevas ${esc(x.name)}"></span></div><textarea rows="4" aria-label="Qué entra en ${esc(x.name)}" placeholder="Tema 1, límites&#10;Tema 2, derivadas"></textarea></section>`), T = b.querySelector("textarea"), S = b.querySelector(".seg");
    T.value = x.topics; T.oninput = () => { x.topics = T.value; cpSave(); };
    const draw = () => S.replaceChildren(...[["low","Floja"],["mid","Normal"],["high","Bien"]].map(([k,l]) => { const o = make(`<button type="button" aria-pressed="${x.level === k}">${l}</button>`); o.onclick = () => { x.level = k; cpSave(); draw(); }; return o; })); draw();
    if (x.id){
      const g = make(`<button type="button" class="lk">Traer los temas de mis notas</button>`);
      g.onclick = async () => {
        try {
          const all = (await api("/api/subject?id=" + encodeURIComponent(x.id))).files.map(f => f.name.replace(/\.pdf$/i,"")), th = all.filter(n => /\b(tema|unidad|bloque|cap[ií]tulo|lecci[oó]n)\b|^\d+\D/i.test(n)), have = new Set(T.value.split("\n").map(chatPlan.flat)), add = [...new Set(th.length ? th : all)].filter(n => !have.has(chatPlan.flat(n))).slice(0,40);
          if (!add.length) return toast(all.length ? "Ya están todos" : "No he encontrado notas de esa asignatura", false);
          T.value = [T.value.trim(), ...add].filter(Boolean).join("\n"); T.oninput();
        } catch(e){ toast(e.message, false); }
      }; b.appendChild(g);
    }
    return b;
  }));
}
function cpHours(P){
  const W = make(`<div class="vl" role="group" aria-label="Días de la semana"></div>`), info = make(`<p class="tip" role="status"></p>`);
  const count = () => { const f = cpFree(), n = f.reduce((a,d) => a + d.cap, 0), end = chatPlan.last(CP), had = DATA.tasks.filter(t => isStudy(t) && !t.done && t.due >= todayISO() && t.due < end).length, now = had ? ` Ya tienes ${plural(had,"sesión puesta","sesiones puestas")}: el plan nuevo se añade a lo que hay.` : ""; info.textContent = n ? `Te caben hasta ${plural(n,"sesión","sesiones")} en ${plural(f.length,"día","días")}. Ya he quitado las horas que tienes ocupadas en la Agenda.${now}` : `Con esto no queda ningún hueco libre antes de los exámenes.${now}`; cpSave(); };
  const draw = () => W.replaceChildren(...[1,2,3,4,5,6,0].map(d => { const on = CP.days.includes(d), b = make(`<button type="button" class="opt${on ? " on" : ""}" aria-pressed="${on}">${cap(DIAS[d])}</button>`); b.onclick = () => { CP.days = on ? CP.days.filter(x => x !== d) : [...CP.days, d]; draw(); count(); }; return b; }));
  const H = make(`<label class="fld"><span>Horas a las que puedes empezar, separadas por comas</span><input autocomplete="off" value="${CP.slots.join(", ")}" placeholder="10:30, 17:00, 18:00"></label>`), hi = H.querySelector("input");
  hi.onchange = () => { const v = hi.value.split(/[,;]+/).map(s => s.trim()).filter(Boolean), ok = v.map(parseTime); hi.classList.toggle("bad", ok.includes(null)); CP.slots = [...new Set(ok.filter(Boolean))].sort(); if (!ok.includes(null)) hi.value = CP.slots.join(", "); count(); };
  const num = (l, k, a, b, u) => { const r = make(`<label class="ln"><span>${l}</span><span><input class="n" type="number" min="${a}" max="${b}" value="${CP[k]}"> ${u}</span></label>`), n = r.querySelector("input"); n.onchange = () => { n.value = CP[k] = Math.min(b, Math.max(a, Math.round(+n.value) || a)); count(); }; return r; };
  draw(); P.append(W, H, num("Cada sesión dura","minutes",15,180,"min"), num("Como mucho al día","max",1,12,"sesiones"), info); count();
}
function cpStyle(P){
  const ck = (l, k) => { const r = make(`<label class="ln"><span>${l}</span><input type="checkbox"${CP[k] ? " checked" : ""}></label>`); r.querySelector("input").onchange = e => { CP[k] = e.target.checked; cpSave(); }; return r; };
  const X = make(`<label class="fld"><span>¿Algo más que deba saber?</span><textarea rows="3" maxlength="1500" placeholder="Los miércoles prefiero algo ligero. En Física, más problemas que teoría."></textarea></label>`), T = X.querySelector("textarea"); T.value = CP.extra; T.oninput = () => { CP.extra = T.value; cpSave(); };
  P.append(ck("Repasar cada tema unos días después","review"), ck("Acabar con ejercicios y un simulacro","mock"), ck("El día antes, solo repaso","calm"), X);
}
function cpText(P){
  const text = chatPlan.prompt(CP, cpFree()), B = make(`<div class="cpx"><textarea readonly aria-label="Texto para el chat"></textarea><div class="vl"><button type="button" class="btn primary">${icon("copy")}Copiar el texto</button></div><p class="tip">Vale ChatGPT, Claude, Gemini o el que uses. Lleva tus asignaturas, fechas, temas y horas libres, pero no lo que tienes apuntado en la Agenda. Puedes cerrar esta ventana: tus respuestas se guardan.</p></div>`);
  B.querySelector("textarea").value = text; B.querySelector("button").onclick = async () => { await copyText(text); CP.step = 6; cpSave(); CP.step = 5; toast("Copiado. Pégalo en tu chat", false); }; P.append(B);
}
function cpAnswer(P){
  const B = make(`<div><p class="tip">Si te da un archivo, elígelo. Si te lo escribe, copia la respuesta entera y pégala.</p><textarea rows="4" aria-label="Respuesta del chat" placeholder="BEGIN:VCALENDAR…"></textarea><div class="vl"><label class="btn">Elegir el archivo .ics<input type="file" accept=".ics,.txt,text/calendar" hidden></label></div><div class="icl" role="status"></div></div>`), T = B.querySelector("textarea"), F = B.querySelector("[type=file]"), L = B.querySelector(".icl"); let turn = 0;
  const read = async () => {
    const me = ++turn, raw = T.value; if (!raw.trim()) return L.replaceChildren();
    const {ics, cut} = chatPlan.pick(raw); if (!ics) return L.replaceChildren(make(`<p>Aquí no hay ningún calendario. Pídele al chat: «Escríbeme el .ics entero en un bloque de código».</p>`));
    try {
      const got = (await api("/api/readics", {text:ics})).items; if (me !== turn || !L.isConnected) return;
      const have = new Set(DATA.tasks.map(t => t.text + t.due + (t.time || ""))), list = chatPlan.check(got, CP, cpFree(), todayISO()).filter(x => !have.has(x.text + x.due + (x.time || "")));
      if (!got.length || !list.length) return L.replaceChildren(make(`<p>${got.length ? "Todo esto ya está en tu Agenda." : "El calendario viene vacío. Pídele al chat que lo escriba entero."}</p>`));
      const known = exams(), miss = chatPlan.chosen(CP).filter(x => !known.some(e => e.due === x.date && (x.id ? e.subject === x.id : chatPlan.flat(e.name).includes(chatPlan.flat(x.name))))).map(x => ({text:`${x.name} · Examen`, start:null, due:x.date, time:x.time || null, repeat:null, kind:"examen", note:"examen", bad:false}));
      const all = [...miss, ...list], bad = all.filter(x => x.bad).length, without = chatPlan.chosen(CP).filter(x => !list.some(t => chatPlan.flat(t.text).includes(chatPlan.flat(x.name)))).map(x => x.name);
      const msg = [cut && "La respuesta parece cortada: pídele que siga o que lo repita entero.", without.length && `No trae nada de ${without.join(", ")}.`, bad && `He dejado sin marcar ${plural(bad,"sesión que no cuadra","sesiones que no cuadran")}.`].filter(Boolean).join(" ");
      const R = make(`<div>${msg ? `<p class="warn"></p>` : ""}<div class="scroll ics">${all.map((x,i) => `<label><input type="checkbox"${x.bad ? "" : " checked"} data-i="${i}"><span>${esc(x.text)}</span><small>${cap(friendlyDate(x.due))}${x.time ? ` ${x.time}` : ""}${x.note ? `, ${x.note}` : ""}</small></label>`).join("")}</div><div class="vl"><button type="button" class="btn primary"></button></div></div>`), ok = R.querySelector(".btn");
      if (msg) R.querySelector(".warn").textContent = msg;
      const picked = () => [...R.querySelectorAll("input:checked")].map(c => all[+c.dataset.i]), count = () => { const n = picked().length; ok.textContent = `Añadir ${plural(n,"evento","eventos")} a la Agenda`; ok.disabled = !n; };
      R.onchange = count; count(); L.replaceChildren(R);
      ok.onclick = async () => { const pick = picked().map(({note, bad, ...t}) => t); ok.disabled = true; if (await act("/api/addmany", {items:pick}, plural(pick.length,"evento añadido","eventos añadidos"))){ store.del("agenda.chatplan"); $("#any").close(); } else count(); };
    } catch(e){ if (me === turn) L.replaceChildren(make(`<p>${esc(e.message)}</p>`)); }
  };
  T.value = CP.answer || ""; T.oninput = () => { CP.answer = T.value; cpSave(); read(); };
  F.onchange = async () => { const f = F.files[0]; if (f){ T.value = await f.text(); T.oninput(); } F.value = ""; };
  P.append(B); read();
}
