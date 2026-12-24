/* ---------- tests ---------- */
function testRow(q){
  const l = lastTest(q.name), el = make(`<div class="tst toned" style="--c:${COLORS[q.subject]||KCOLOR.estudio}"><div><div style="font-weight:600">${esc(q.name.replace(/^Test .+? - /,""))}</div><small>${q.n} preguntas${l ? `, ${friendlyDate(l.date)} fallaste ${l.n-l.ok}` : ", sin hacer"}</small></div><span class="sc">${l ? `${(l.ok/l.n*10).toFixed(1).replace(".",",")}` : ""}</span><div style="display:flex;gap:6px"></div></div>`), B = el.lastElementChild;
  if (l && l.failed.length){ const b = make(`<button class="btn ghost">Repasar ${plural(l.failed.length,"fallo","fallos")}</button>`); b.onclick = () => openTest(q, l.failed); B.appendChild(b); }
  const b = make(`<button class="btn">${l ? "Repetir" : "Empezar"}</button>`); b.onclick = () => openTest(q); B.appendChild(b);
  return el;
}
const testOrder = q => (/simulacro/i.test(q.name) ? 100 : 0) + (+(q.name.match(/\d+/)||[50])[0]) + (q.name.includes(",") ? .5 : 0);
function renderTests(){
  const by = {}, ord = exams().map(e => e.subject), rank = k => (ord.indexOf(k)+99)%99; DATA.tests.forEach(q => (by[q.subject||""] ||= []).push(q));
  const T = make(`<div class="study"><section class="daily"><div class="hd"><h3>Repaso de hoy</h3></div><div class="list"></div></section><div class="tcols"></div></div>`), L = T.querySelector(".daily .list"), C = T.querySelector(".tcols");
  const keys = Object.keys(DATA.review).filter(k => DATA.review[k].total).sort((a,b) => rank(a) - rank(b));
  keys.forEach(k => {
    const v = DATA.review[k], s = subj(k), done = v.seen >= v.total && !v.due;
    const b = make(`<div class="rv toned" style="--c:${s.color}"><div class="rt"><b>${esc(s.name)}</b><button class="btn${v.due ? " primary" : ""}">${v.due ? `Repasar ${Math.min(v.due,20)}` : done ? "Repasada" : `Ver ${Math.min(10, v.total - v.seen)} nuevas`}</button></div><div class="mast" role="img" aria-label="${v.known} dominadas, ${v.seen - v.known} vistas, ${v.total - v.seen} sin ver"><i style="width:${v.known/v.total*100}%"></i><i class="s" style="width:${(v.seen-v.known)/v.total*100}%"></i></div><small>${v.known} dominadas, ${v.seen - v.known} aprendiendo, ${v.total - v.seen} sin ver</small></div>`);
    const go = b.querySelector("button"); go.disabled = done; go.onclick = () => openReview(k, v.due ? Math.min(v.due, 20) : 10); L.appendChild(b);
  });
  L.appendChild(make(keys.length ? `<p class="tip">Cada pregunta vuelve justo cuando empiezas a olvidarla: si la aciertas, tarda más; si la fallas, mañana. Con 10 al día basta.</p>` : `<p class="tip">Aquí saldrán tus preguntas de repaso cuando tengas algún test o tarjetas en Obsidian. Una tarjeta es una línea así: <b>pregunta :: respuesta</b></p>`));
  const n = make(`<button class="btn">${icon("plus")}Crear un test</button>`); n.onclick = () => openNewTest(); T.querySelector(".daily").appendChild(n);
  Object.keys(by).sort((a,b) => rank(a) - rank(b)).forEach(k => {
    const list = by[k], did = list.filter(q => lastTest(q.name)).length, s = make(`<section><div class="hd"><h3>${esc(subj(k)?.name || "Otros")}</h3><span>${did} de ${list.length} hechos, ${list.reduce((a,q)=>a+q.n,0)} preguntas</span></div><div class="list"></div></section>`);
    list.sort((a,b) => testOrder(a)-testOrder(b)).forEach(q => s.lastElementChild.appendChild(testRow(q))); C.appendChild(s);
  });
  if (!DATA.tests.length) C.appendChild(make(`<div class="empty" style="font-size:16px;max-width:52ch">Todavía no hay tests. Pulsa «Crear un test»: copias el formato, preparas las preguntas con tus apuntes y las pegas ahí.</div>`));
  return T;
}
let Q = null;   // test en marcha
async function openTest(q, only=null){
  try {
    const t = await api("/api/test?file=" + encodeURIComponent(q.file));
    const qs = (only ? t.questions.filter(x => only.includes(x.n)) : t.questions).map(x => ({...x, id:x.n}));
    if (!qs.length) throw new Error("Este test no tiene preguntas que pueda leer");
    document.querySelectorAll("dialog[open]").forEach(d => d.close());
    Q = {file:q.file, name:q.name, qs, all:t.questions.length, partial:!!only, exam:t.exam && !only, i:0, ans:{}, end:t.exam && !only ? Date.now()+40*6e4 : null, over:false};
    $("#quiz").showModal(); renderQuiz();
  } catch(e){ toast(e.message, false); }
}
async function openReview(subject, n=10){
  try {
    const r = await api(`/api/review?subject=${encodeURIComponent(subject)}&n=${n}`);
    if (!r.questions.length) throw new Error("Hoy no te toca repasar nada de esta asignatura");
    startMix(subject, r.questions);
  } catch(e){ toast(e.message, false); }
}
function startMix(subject, questions, again=false){
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  Q = {mix:true, subject, name:`Repaso de ${subj(subject).name}`, qs:questions.map((x,i) => ({...x, id:"r"+i, ok:x.card ? "yes" : x.ok})), partial:again, i:0, ans:{}, over:false};
  $("#quiz").showModal(); renderQuiz();
}
function renderQuiz(){
  if (!Q) return;
  const Z = $("#qz"), q = Q.qs[Q.i], a = Q.ans[q.id], n = Q.qs.length;
  if (Q.over) return renderScore();
  if (q.card) return renderCard(q, a, n);
  const shown = a && !Q.exam;
  Z.innerHTML = `<div class="qtop"><b>${Q.i+1} de ${n}</b><div class="meter"><i style="width:${Object.keys(Q.ans).length/n*100}%"></i></div>${Q.exam ? `<b id="qClock"></b>` : ""}<button class="btn ghost" id="qOut">Salir</button></div>
    <div class="qbody"><h2>${md(q.q)}</h2>${q.extra ? `<p style="white-space:pre-wrap;margin:0 0 14px">${esc(q.extra)}</p>` : ""}${q.options.map(o => `<button class="ans${shown ? (o.k===q.ok?" good":o.k===a?" bad":"") : o.k===a?" pick":""}" data-k="${o.k}"><i>${o.k}</i><span>${md(o.t)}</span>${shown && o.k===q.ok ? "<em>Correcta</em>" : shown && o.k===a ? "<em>Tu respuesta</em>" : ""}</button>`).join("")}${Q.exam ? "" : `<div class="why">${shown ? md(q.why) : ""}</div>`}</div>
    <div class="foot" style="margin:0"><button class="btn ghost" id="qPrev" ${Q.i ? "" : "hidden"}>Anterior</button><span style="color:var(--muted);font-size:13px">${esc(Q.name)}${Q.partial ? ", solo tus fallos" : ""}${q.test ? `, de «${esc(q.test)}»` : ""}</span><div class="sp"></div>${Q.exam && Q.i<n-1 ? `<button class="btn ghost" id="qEnd">Terminar ya</button>` : ""}<button class="btn primary" id="qNext" ${!a && !Q.exam ? "hidden" : ""}>${Q.i<n-1 ? (Q.exam && !a ? "Dejar en blanco" : "Siguiente") : "Ver la nota"}</button></div>`;
  Z.querySelectorAll(".ans").forEach(b => b.onclick = () => answer(b.dataset.k));
  $("#qOut").onclick = quitQuiz; $("#qNext").onclick = nextQ; $("#qPrev").onclick = () => { Q.i--; renderQuiz(); }; if ($("#qEnd")) $("#qEnd").onclick = finishQuiz;
  tickQuiz(); if (!$("#qNext").hidden && shown) $("#qNext").focus();
}
function renderCard(q, a, n){
  const Z = $("#qz"), open = q.open || a;
  Z.innerHTML = `<div class="qtop"><b>${Q.i+1} de ${n}</b><div class="meter"><i style="width:${Object.keys(Q.ans).length/n*100}%"></i></div><button class="btn ghost" id="qOut">Salir</button></div>
    <div class="qbody"><h2>${md(q.q)}</h2><div class="fcard${open ? " open" : ""}">${open ? md(q.a) : "Piénsala antes de mirar"}</div></div>
    <div class="foot" style="margin:0"><button class="btn ghost" id="qPrev" ${Q.i ? "" : "hidden"}>Anterior</button><span style="color:var(--muted);font-size:13px">${esc(q.test)}</span><div class="sp"></div>${open ? [["no","No la sabía"],["half","A medias"],["yes","La sabía"]].map(([k,l],i) => `<button class="btn${k === "yes" ? " primary" : ""}" data-r="${k}" title="Tecla ${i+1}">${l}</button>`).join("") : `<button class="btn primary" id="qOpen">Ver la respuesta</button>`}</div>`;
  $("#qOut").onclick = quitQuiz; $("#qPrev").onclick = () => { Q.i--; renderQuiz(); };
  if ($("#qOpen")){ $("#qOpen").onclick = () => { q.open = true; renderQuiz(); }; $("#qOpen").focus(); }
  Z.querySelectorAll("[data-r]").forEach(b => b.onclick = () => rate(b.dataset.r));
}
function rate(k){ const q = Q.qs[Q.i]; if (!q.card || !(q.open || Q.ans[q.id])) return; Q.ans[q.id] = k; if (Q.i < Q.qs.length-1){ Q.i++; renderQuiz(); } else finishQuiz(); }
// Negrita, cursiva y código de Obsidian, dentro de las preguntas
const md = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<i class=\"em\">$2</i>");
function answer(k){ const q = Q.qs[Q.i]; if (Q.over || q.card || (Q.ans[q.id] && !Q.exam) || !q.options.some(o => o.k === k)) return; Q.ans[q.id] = k; renderQuiz(); }
function nextQ(){ if (!Q || Q.over || (!Q.ans[Q.qs[Q.i].id] && !Q.exam)) return; if (Q.i < Q.qs.length-1){ Q.i++; renderQuiz(); } else finishQuiz(); }
function quitQuiz(){
  if (Q && !Q.over && Object.keys(Q.ans).length && !(quitQuiz.at > Date.now()-3000)){ quitQuiz.at = Date.now(); toast("Pulsa salir otra vez para dejar el test sin guardar", false); return; }
  Q = null; $("#quiz").close();
}
function tickQuiz(){
  if (!Q || !Q.end || Q.over) return;
  const s = Math.max(0, Math.round((Q.end-Date.now())/1000)), c = $("#qClock"); if (c) c.textContent = `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
  if (!s) finishQuiz();
}
async function finishQuiz(){
  if (!Q || Q.over) return; Q.over = true;
  Q.bad = Q.qs.filter(q => Q.ans[q.id] !== q.ok); renderScore();
  if (!Object.keys(Q.ans).length) return;
  const was = !Q.mix && !Q.partial && DATA.log.tests.filter(l => l.name === Q.name).pop(); Q.mud = !!was && was.ok/was.n < .5 && Q.bad.length <= Q.qs.length/2;      // aprobado, después de un suspenso
  const x = Q, id = x.mix ? x.subject : DATA.tests.find(t => t.name === x.name)?.subject, ok = x.qs.length - x.bad.length;
  try {
    await api("/api/cards", {before: exams().find(e => e.subject === id)?.due, results: x.qs.filter(q => x.ans[q.id]).map(q => ({name:q.test || x.name, n:q.n, ok:x.ans[q.id] === q.ok || x.ans[q.id] === "half", half:x.ans[q.id] === "half"}))});
    if (!x.partial){ await api("/api/log", x.mix ? {type:"mix", subject:x.subject, ok, n:x.qs.length} : {type:"test", file:x.file, ok, n:x.qs.length, failed:x.bad.map(q => q.n)}); x.saved = true; }
  } catch(e){ toast("No pude guardar la nota: "+e.message, false); }
  await load(); if (Q === x) renderScore();
}
function renderScore(){
  const n = Q.qs.length, ok = n - Q.bad.length, m = ok/n*10, t = DATA.tasks.find(t => !t.done && t.due <= todayISO() && testsIn(t).some(x => x.name === Q.name));
  $("#qz").innerHTML = `<div class="qtop"><b>${esc(Q.name)}</b><div class="sp"></div><button class="btn ghost" id="qOut">Cerrar</button></div>
    <div class="qbody" style="justify-content:flex-start"><div style="display:flex;align-items:flex-end;gap:20px;margin:6px 0 14px"><div class="score">${m.toFixed(1).replace(".",",")}</div><div style="padding-bottom:9px;font-size:16px">${ok} de ${n} bien${Q.mix ? ". Las falladas vuelven mañana" : ", sin contar si los fallos restan"}${Q.mud ? `<br>${MUD}` : ""}${Q.saved ? "<br>Guardado en tu Registro de Obsidian" : ""}</div></div>
    ${Q.bad.length ? Q.bad.map(q => `<div class="rev"><b>${Q.mix ? "" : `${q.n}. `}${md(q.q)}</b>${q.card ? `<p style="color:var(--green)">${md(q.a)}</p>` : `<p>${Q.ans[q.id] ? `Pusiste: ${md(q.options.find(o=>o.k===Q.ans[q.id]).t)}` : "En blanco"}</p><p style="color:var(--green)">Correcta: ${md(q.options.find(o=>o.k===q.ok).t)}</p>`}${q.why ? `<p>${md(q.why)}</p>` : ""}</div>`).join("") : `<p style="font-size:17px">Ni un fallo. Este tema lo tienes.</p>`}</div>
    <div class="foot" style="margin:0"><div class="sp"></div>${t ? `<button class="btn" id="qDone">Marcar la sesión como hecha</button>` : ""}${Q.bad.length ? `<button class="btn primary" id="qBad">Repetir ${plural(Q.bad.length,"el fallo","fallos").replace("1 el","el")}</button>` : ""}</div>`;
  $("#qOut").onclick = quitQuiz; if ($("#qBad")) $("#qBad").onclick = () => Q.mix ? startMix(Q.subject, Q.bad.map(q => ({...q, open:false})), true) : openTest({file:Q.file,name:Q.name}, Q.bad.map(q=>q.n));
  if (t) $("#qDone").onclick = async e => { await complete(t, e); if (Q) renderScore(); };
}

/* ---------- crear un test ---------- */
const testPrompt = (s, topic, n) => `Quiero un test de práctica de ${s}${topic ? `, sobre: ${topic}` : ""}. Usa solo los apuntes que te paso; si algo no está en ellos, no lo preguntes.

Hazme ${n} preguntas con 4 opciones y una sola correcta. Que las opciones falsas sean creíbles, que tengan un largo parecido y que la correcta no caiga siempre en la misma letra.

Responde solo con las preguntas, en Markdown y con este formato exacto, porque lo lee un programa:

**1. ¿Texto de la pregunta?**
- a) Primera opción
- b) Segunda opción
- c) Tercera opción
- d) Cuarta opción

> [!success]- Solución
> **b)** Segunda opción
> Una frase que explique por qué.

**2. ¿Siguiente pregunta?**
…`;
function openNewTest(id=""){
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  const D = $("#anyIn"), first = id || exams().find(e => e.subject)?.subject || DATA.subjects[0]?.id || "";
  D.className = "dlg wide"; D.innerHTML = `<h2>Crear un test<button type="button" class="btn ghost round x" aria-label="Cerrar">${icon("x")}</button></h2>
    <div class="split"><section><h3>De qué trata</h3><label>Asignatura<select id="ntS">${DATA.subjects.map(s => `<option value="${s.id}"${s.id === first ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label><label>Tema<input id="ntT" placeholder="Tema 5, trabajo y energía" autocomplete="off"></label><label>Preguntas<input id="ntN" type="number" min="3" max="60" value="15"></label><button type="button" class="btn" id="ntC">Copiar instrucciones</button><p class="tip">Llevan el formato de las preguntas. Pégalas junto con tus apuntes en el chat que uses.</p></section>
    <section><h3>Pega aquí las preguntas</h3><textarea id="ntX" placeholder="**1. ¿…?**" aria-label="Preguntas"></textarea><p class="tip" id="ntI"></p></section></div>
    <div class="foot"><div class="sp"></div><button type="button" class="btn ghost" id="ntNo">Cancelar</button><button type="button" class="btn primary" id="ntOk">Guardar test</button></div>`;
  const count = () => { const n = ($("#ntX").value.match(/^\*\*\d+\. .+\*\*\s*$/gm) || []).length; $("#ntI").textContent = n ? `Veo ${plural(n,"pregunta","preguntas")}.` : $("#ntX").value.trim() ? "No veo preguntas con ese formato." : ""; $("#ntOk").disabled = !n; };
  $("#ntX").oninput = count; count();
  $("#ntC").onclick = async () => { await copyText(testPrompt(subj($("#ntS").value)?.name || "mi asignatura", $("#ntT").value.trim(), $("#ntN").value || 15)); toast("Instrucciones copiadas", false); };
  D.querySelector(".x").onclick = $("#ntNo").onclick = () => $("#any").close();
  $("#ntOk").onclick = async () => {
    const name = $("#ntT").value.trim(); if (!name){ $("#ntT").focus(); return toast("Ponle el tema, para darle nombre", false); }
    try { const x = await api("/api/newtest", {subject:$("#ntS").value, name, text:$("#ntX").value}); $("#any").close(); await load(); setView("tests"); toast(`Guardado en Obsidian: ${x.name}, ${x.n} preguntas`, true); } catch(e){ toast(e.message, false); }
  };
  $("#any").showModal(); $("#ntT").focus();
}
async function copyText(t){
  try { await navigator.clipboard.writeText(t); }
  catch { const x = make(`<textarea style="position:fixed;opacity:0"></textarea>`); x.value = t; (document.querySelector("dialog[open]") || document.body).appendChild(x); x.select(); document.execCommand("copy"); x.remove(); }
}
