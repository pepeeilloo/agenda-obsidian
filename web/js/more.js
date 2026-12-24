/* ---------- menús ---------- */
let menuEl = null;
function closeMenu(){ const m = menuEl; menuEl = null; if (m){ m.remove(); m.back?.focus?.(); } }
function openMenu(items, at){
  closeMenu(); const M = make(`<div class="menu" role="menu" tabindex="-1"></div>`); M.back = document.activeElement;
  items.filter(Boolean).forEach(x => {
    if (x === "-") return M.appendChild(make(`<hr>`));
    const b = make(`<button role="menuitem" class="${x.danger ? "danger" : ""}">${icon(x.ic)}<span>${esc(x.t)}</span>${x.k ? `<kbd>${esc(x.k)}</kbd>` : ""}</button>`);
    b.onclick = () => { closeMenu(); x.go(); }; M.appendChild(b);
  });
  (([...document.querySelectorAll("dialog[open]")].pop()) || document.body).appendChild(M); menuEl = M;
  const w = M.offsetWidth, h = M.offsetHeight; M.style.left = Math.max(8, Math.min(at.x, innerWidth - w - 8)) + "px"; M.style.top = Math.max(8, Math.min(at.y, innerHeight - h - 8)) + "px";
  M.focus();
  M.onkeydown = e => {
    const L = [...M.querySelectorAll("button")], i = L.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); L[(i + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length].focus(); }
    else if (e.key === "Escape" || e.key === "Tab"){ e.preventDefault(); closeMenu(); }
    e.stopPropagation();
  };
}
document.addEventListener("pointerdown", e => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);
function taskMenu(t, e){
  t = t.base || t; const td = todayISO(), to = (d, m) => () => act("/api/update", {...ref(t), ...moveTo(t, d)}, m), fixed = isEvent(t) || isClass(t), tom = iso(addDays(new Date(),1)), mon = whenOptions()[4][1];
  openMenu([
    !t.done && !fixed && !isExam(t) && {ic:"play", t:`Empezar ${FOCUS_MIN} min`, go:() => startFocus(t)},
    ...testsIn(t).slice(0,2).map(q => ({ic:"quiz", t:`Hacer «${q.name.replace(/^Test .+? - /,"")}»`, go:() => openTest(q)})),
    !isClass(t) && {ic:"check", t:t.done ? "Volver a abrir" : "Marcar como hecha", go:() => complete(t)}, "-",
    !t.done && !isClass(t) && t.due !== td && {ic:"sun", t:"Pasar a hoy", go:to(td,"Pasada a hoy")},
    !t.done && !isClass(t) && t.due !== tom && {ic:"tomorrow", t:"Pasar a mañana", go:to(tom,"Pasada a mañana")},
    !t.done && !isClass(t) && {ic:"view", t:"Pasar al próximo lunes", go:to(mon,"Pasada al lunes")}, !t.done && !isClass(t) && "-",
    {ic:"edit", t:"Editar", go:() => openEditor({task:t})}, {ic:"copy", t:"Duplicar", go:() => act("/api/duplicate", ref(t), "Duplicada")},
    t.subject && {ic:"book", t:`Ver ${subj(t.subject).name}`, go:() => openSubject(t.subject)},
    {ic:"note", t:"Abrir en Obsidian", go:() => { openURL(obsidianURL(t.file)); }}, "-",
    {ic:"trash", t:"Eliminar", danger:true, go:() => act("/api/delete", ref(t), "Tarea eliminada")},
  ], {x:e.clientX, y:e.clientY});
}
const moreItems = () => [
  {ic:"shuffle", t:"Reorganizar el estudio", k:"R", go:() => openPlan()}, {ic:"moon", t:"Cerrar el día", k:"C", go:openClose}, {ic:"rewind", t:"Rewind de la semana y del mes", k:"V", go:() => openRewind()}, {ic:"bulb", t:"Apuntar una idea", k:"I", go:openIdea}, "-",
  {ic:"quiz", t:"Crear un test", go:() => openNewTest()}, {ic:"cal", t:"Crear un plan de estudio", go:() => openChatPlan()}, {ic:"copy", t:"Copiar cómo voy", go:async () => { await copyText(progressText()); toast("Copiado. Pégalo donde quieras", false); }}, "-",
  {ic:"star", t:"Hábitos", go:openHabits}, {ic:"phone", t:"Calendario del móvil", go:openCalendar}, {ic:"gear", t:"Ajustes", k:",", go:() => openSettings()}, {ic:"help", t:"Ayuda", k:"?", go:openHelp}, {ic:"down", t:"Buscar actualizaciones", go:openUpdate},
];

/* ---------- versión nueva ---------- */
async function openUpdate(){
  const D = openAny("Actualizar la Agenda", `<p class="up">Buscando…</p><div class="foot"><div class="sp"></div><button type="button" class="btn ghost no">Cerrar</button><button type="button" class="btn primary ok" hidden></button></div>`), T = D.querySelector(".up"), ok = D.querySelector(".ok"), no = D.querySelector(".no");
  no.onclick = () => $("#any").close();
  try {
    const r = await api("/api/version", {});
    if (r.store){ T.textContent = `Tienes la ${r.current}. Microsoft Store la actualiza sola. Para mirarlo ya, abre Microsoft Store y entra en Descargas.`; return; }
    if (!r.newer){ T.textContent = `Tienes la última versión, la ${r.current}.`; return; }
    ok.hidden = false;
    if (!r.auto){ T.textContent = `Hay una versión nueva, la ${r.latest}. Tienes la ${r.current}.`; ok.textContent = "Verla en GitHub"; ok.onclick = () => window.open(r.page, "_blank", "noopener"); return; }
    T.textContent = `Hay una versión nueva, la ${r.latest}. Tienes la ${r.current}. Tus tareas y ajustes se quedan como están.`; ok.textContent = "Actualizar";
    ok.onclick = async () => {
      ok.disabled = no.disabled = true; T.textContent = r.window ? "Descargando e instalando. Puede tardar unos minutos. La Agenda se cerrará y volverá a abrirse sola." : "Descargando e instalando. Puede tardar unos minutos; no cierres esta ventana.";
      try { await api("/api/install", {}); } catch(e){ T.textContent = e.message; ok.disabled = no.disabled = false; ok.textContent = "Descargarla de GitHub"; ok.onclick = () => window.open(r.page, "_blank", "noopener"); return; }
      T.textContent = "Abriendo la versión nueva…";
      for (let i = 0; i < 120; i++){ await new Promise(f => setTimeout(f, 1000)); try { if ((await api("/api/ping")).version !== r.current) return location.reload(); } catch {} }
      T.textContent = "Está instalada, pero no se ha abierto sola. Cierra esta ventana y abre la Agenda con su icono."; no.disabled = false;
    };
  } catch(e){ T.textContent = e.message; }
}

/* ---------- ventana para todo lo pequeño ---------- */
function openAny(title, html, cls=""){
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  const D = $("#anyIn"); D.className = "dlg " + cls; D.innerHTML = `<h2>${esc(title)}<button type="button" class="btn ghost round x" aria-label="Cerrar">${icon("x")}</button></h2>${html}`;
  D.querySelector(".x").onclick = () => $("#any").close(); $("#any").showModal(); return D;
}
const footer = (ok, extra="") => `<div class="foot">${extra}<div class="sp"></div><button type="button" class="btn ghost no">Cancelar</button><button type="button" class="btn primary ok">${ok}</button></div>`;

function openIdea(){
  const D = openAny("Apuntar una idea", `<input class="big-input" placeholder="Lo que sea. Ya lo ordenarás" aria-label="Idea" autocomplete="off"><p class="tip">Se guarda en ${esc(DATA.settings.ideas_file.replace(/\.md$/,""))}.</p>${footer("Guardar")}`), I = D.querySelector("input");
  const go = async () => { if (!I.value.trim()) return I.focus(); if (await act("/api/idea", {text:cap(I.value.trim())}, "Idea guardada en Obsidian")) $("#any").close(); };
  I.onkeydown = e => { if (e.key === "Enter") go(); }; D.querySelector(".ok").onclick = go; D.querySelector(".no").onclick = () => $("#any").close(); I.focus();
}

/* ---------- hábitos ---------- */
function openHabits(){
  const list = [...DATA.habits.list], D = openAny("Hábitos", `<p class="tip">Cosas pequeñas de casi cada día: dormir bien, moverte, leer. Se marcan en Hoy con un toque. Mejor dos o tres que ocho.</p><div class="hl"></div><div class="quickadd"><input placeholder="Añadir un hábito" aria-label="Añadir un hábito" maxlength="40" autocomplete="off"><button type="button" class="btn">Añadir</button></div><div class="hg"></div>${footer("Guardar")}`), I = D.querySelector(".quickadd input"), H = D.querySelector(".hl");
  const draw = () => { H.replaceChildren(...list.map((h,i) => { const r = make(`<div class="step"><span>${esc(h)}</span><button type="button" class="ib" aria-label="Quitar ${esc(h)}">${icon("x")}</button></div>`); r.lastElementChild.onclick = () => { list.splice(i,1); draw(); }; return r; })); };
  const add = () => { const v = cap(I.value.replace(/,/g," ").trim()); if (v && !list.includes(v) && list.length < 8) list.push(v); I.value = ""; draw(); I.focus(); }; draw();
  D.querySelector(".quickadd button").onclick = add; I.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); add(); } };
  if (DATA.habits.list.length) D.querySelector(".hg").innerHTML = `<table class="tb hbt"><tbody>${DATA.habits.list.map(h => `<tr><td>${esc(h)}</td><td>${Array.from({length:28}, (_,i) => { const k = iso(addDays(new Date(), i-27)); return `<i class="${(DATA.habits.days[k]||[]).includes(h) ? "y" : ""}" title="${esc(cap(friendlyDate(k)))}"></i>`; }).join("")}</td></tr>`).join("")}</tbody></table>`;
  D.querySelector(".no").onclick = () => $("#any").close();
  D.querySelector(".ok").onclick = async () => { if (I.value.trim()) add(); if (await act("/api/habits", {list}, "Hábitos guardados")) $("#any").close(); }; I.focus();
}

/* ---------- calendario .ics ---------- */
function openCalendar(){
  const D = openAny("Calendario del móvil", `<div class="split"><section><h3>Llevar la Agenda al móvil</h3><p class="tip">Descarga el archivo y envíatelo (correo, WhatsApp, Drive). Al abrirlo, el móvil te ofrece añadirlo al calendario. Es una copia de hoy: si cambias mucho el plan, vuelve a descargarlo.</p><a class="btn primary" href="/api/calendar.ics" download="agenda.ics">Descargar agenda.ics</a></section>
    <section><h3>Traer otro calendario</h3><p class="tip">Vale el .ics que exportan Moodle, Google Calendar, Outlook o tu universidad.</p><label class="btn">Elegir archivo<input type="file" accept=".ics,text/calendar" hidden></label></section></div><div class="icl"></div>`, "wide"), F = D.querySelector("input[type=file]"), L = D.querySelector(".icl");
  F.onchange = async () => {
    const f = F.files[0]; if (!f) return;
    try {
      const have = new Set(DATA.tasks.map(t => t.text + t.due)), items = (await api("/api/readics", {text:await f.text()})).items.filter(x => !have.has(x.text + x.due)), old = items.filter(x => x.past && !x.repeat).length, list = items.filter(x => !x.past || x.repeat);
      if (!list.length){ L.innerHTML = `<p>${old ? "Ese calendario solo tiene cosas pasadas o que ya están." : "No hay nada nuevo en ese archivo."}</p>`; return; }
      L.innerHTML = `<div class="scroll ics">${list.map((x,i) => `<label><input type="checkbox" checked data-i="${i}"><span>${esc(x.text)}</span><small>${x.start ? rangeText(x) : cap(friendlyDate(x.due))} ${x.time||""}${x.repeat ? `, ${repeatText(x.repeat).toLowerCase()}` : ""}</small></label>`).join("")}</div><div class="foot"><span class="note">${old ? `He dejado fuera ${plural(old,"evento pasado","eventos pasados")}.` : ""}</span><div class="sp"></div><button type="button" class="btn primary">Añadir lo marcado</button></div>`;
      L.querySelector("button").onclick = async () => { const pick = [...L.querySelectorAll("input:checked")].map(c => list[+c.dataset.i]); if (await act("/api/addmany", {items:pick}, `${plural(pick.length,"evento añadido","eventos añadidos")}`)) $("#any").close(); };
    } catch(e){ toast(e.message, false); }
  };
}

/* ---------- ajustes ---------- */
const ACCENTS = [["#ffb52e","Sol"],["#ff8f70","Coral"],["#f48fb8","Rosa"],["#b7a2ff","Lila"],["#6fc3ff","Cielo"],["#5fdcb5","Mar"]];
const CITIES = [["Madrid",40.42,-3.70],["A Coruña",43.36,-8.41],["Barcelona",41.39,2.17],["Sevilla",37.39,-5.98],["Valencia",39.47,-0.38],["Bilbao",43.26,-2.93],["Las Palmas",28.12,-15.43],["Ciudad de México",19.43,-99.13],["Buenos Aires",-34.60,-58.38],["Bogotá",4.71,-74.07]];
function applyAccent(c){ if (c) document.documentElement.style.setProperty("--sun", c); }
const TONES = [["grafito","Grafito","#1a1a1c"],["cafe","Café","#1c1814"],["loto","Loto","#1f1318"],["bosque","Bosque","#121a17"],["pizarra","Pizarra","#191e24"],["noche","Noche","#10142d"]];
function applyTone(k){
  const R = document.documentElement; if (!TONES.some(t => t[0] === k)) return;
  if (R.dataset.tone !== k){ R.dataset.tone = k; NIGHT = null; } store.set("agenda.tone", k);
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(document.body).backgroundColor;
}
applyTone(store.get("agenda.tone","grafito"));   // antes de que lleguen los datos, para que no parpadee
let setTab = "look";
function openSettings(tab){
  if (tab) setTab = tab; const S = DATA.settings, X = {accent:S.accent, tone:S.tone, focus:{...S.focus}, city:{...S.city}, birthday:S.birthday || "", plan_rules:structuredClone(S.plan_rules), subjects:DATA.subjects.map(s => ({...s})), vault:S.vault};
  const D = openAny("Ajustes", `<div class="set"><nav></nav><div class="pane"></div></div>${footer("Guardar", `<span class="note"></span>`)}`, "wide"), N = D.querySelector("nav"), P = D.querySelector(".pane"), tabs = [["look","Aspecto"],["study","Estudio"],["subj","Asignaturas"],["files","Carpeta y copias"]];
  $("#any").addEventListener("close", () => { applyAccent(DATA.settings.accent); applyTone(DATA.settings.tone); if (view === "hoy") render(); theme(store.get("agenda.theme","auto")); }, {once:true});
  const nm = (l, v, set, min, max, u="") => { const e = make(`<label class="ln"><span>${l}</span><span><input class="n" type="number" min="${min}" max="${max}" value="${v}"> ${u}</span></label>`); e.querySelector("input").oninput = x => set(+x.target.value); return e; };
  function draw(){
    N.replaceChildren(...tabs.map(([k,l]) => { const b = make(`<button type="button" aria-pressed="${k === setTab}">${l}</button>`); b.onclick = () => { setTab = k; draw(); }; return b; })); P.replaceChildren(); P.scrollTop = 0;
    if (setTab === "look"){
      const cur = store.get("agenda.theme","auto"), t = make(`<div class="ln"><span>Tema</span><div class="seg">${[["auto","Como el sistema"],["light","Claro"],["dark","Oscuro"]].map(([k,l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join("")}</div></div>`);
      t.querySelectorAll("button").forEach(b => b.onclick = () => { theme(b.dataset.k); draw(); });
      const a = make(`<div class="ln"><span>Color</span><div class="sw">${ACCENTS.map(([c,l]) => `<button type="button" title="${l}" aria-label="${l}" aria-pressed="${c === X.accent}" style="--c:${c}" data-c="${c}"></button>`).join("")}</div></div>`);
      a.querySelectorAll("button").forEach(b => b.onclick = () => { X.accent = b.dataset.c; applyAccent(X.accent); draw(); });
      const z = make(`<div class="ln tall"><span>Fondo</span><div class="tones">${TONES.map(([k,l]) => `<button type="button" data-tone="${k}" data-k="${k}" aria-pressed="${k === X.tone}"><i><u></u><u></u></i><span>${l}</span></button>`).join("")}</div></div>`);
      z.querySelectorAll("button").forEach(b => b.onclick = () => { X.tone = b.dataset.k; applyTone(X.tone); if (view === "hoy") render(); draw(); });
      const known = CITIES.some(c => c[0] === X.city.name), c = make(`<div><label class="ln"><span>Ciudad, para el sol</span><select>${CITIES.map(([n]) => `<option${n === X.city.name ? " selected" : ""}>${n}</option>`).join("")}<option value="-"${known ? "" : " selected"}>Otra</option></select></label>${known ? "" : `<div class="ln"><span>Latitud y longitud</span><span><input class="n" step="0.01" type="number" value="${X.city.lat}" aria-label="Latitud"> <input class="n" step="0.01" type="number" value="${X.city.lon}" aria-label="Longitud"></span></div>`}</div>`);
      c.querySelector("select").onchange = e => { const f = CITIES.find(x => x[0] === e.target.value); X.city = f ? {name:f[0], lat:f[1], lon:f[2]} : {...X.city, name:"Otra"}; draw(); };
      const [la,lo] = c.querySelectorAll("input"); if (la){ la.oninput = () => X.city.lat = +la.value; lo.oninput = () => X.city.lon = +lo.value; }
      const p = "Notification" in window ? Notification.permission : "denied", n = make(`<div class="ln"><span>Avisos</span><span>${p === "granted" ? "Activados, con la Agenda abierta" : p === "denied" ? "Bloqueados en el ordenador o el navegador" : `<button type="button" class="btn">Activar avisos</button>`}</span></div>`);
      if (n.querySelector("button")) n.querySelector("button").onclick = async () => { await Notification.requestPermission(); draw(); };       const [bm,bd] = X.birthday.split("-").map(Number), g = make(`<div class="ln"><span>Tu cumpleaños</span><span class="bd"><select aria-label="Día"><option value="0">–</option>${Array.from({length:31}, (_,i) => `<option value="${i+1}"${i+1 === bd ? " selected" : ""}>${i+1}</option>`).join("")}</select> <select aria-label="Mes"><option value="0">–</option>${MESES.map((m,i) => `<option value="${i+1}"${i+1 === bm ? " selected" : ""}>${m}</option>`).join("")}</select></span></div>`), [gd,gm] = g.querySelectorAll("select");
      gd.onchange = gm.onchange = () => { const d = Math.min(+gd.value, [31,29,31,30,31,30,31,31,30,31,30,31][gm.value-1] || 31); if (d && +gd.value !== d) gd.value = d; X.birthday = d && +gm.value ? `${gm.value.padStart(2,"0")}-${String(d).padStart(2,"0")}` : ""; };
      P.append(t, z, a, c, g, n);
    } else if (setTab === "study"){
      const R = X.plan_rules, hours = (l, k) => { const e = make(`<label class="ln"><span>${l}</span><input value="${R[k].join(", ")}" placeholder="10:30, 11:25"></label>`); e.querySelector("input").oninput = x => { const v = x.target.value.split(/[,\s]+/).filter(Boolean).map(parseTime); x.target.classList.toggle("bad", v.includes(null)); if (!v.includes(null)) R[k] = v; }; return e; };
      const w = make(`<label class="ln"><span>Estudiar en fin de semana</span><input type="checkbox"${R.weekend !== false ? " checked" : ""}></label>`); w.querySelector("input").onchange = e => R.weekend = e.target.checked;
      P.append(nm("Bloque de estudio", X.focus.min, v => X.focus.min = v, 5, 180, "min"), nm("Descanso", X.focus.break, v => X.focus.break = v, 1, 60, "min"), nm("Objetivo con temporizador", X.focus.goal, v => X.focus.goal = v, 0, 900, "min al día"),
        make(`<h3>Huecos para «Reorganizar»</h3>`), hours("Mañana","morning"), hours("Tarde","afternoon"), nm("Máximo al día", R.max, v => R.max = v, 1, 12, "bloques"), nm("Máximo estando de viaje", R.trip_max, v => R.trip_max = v, 0, 6, "bloques"), w);
      const ex = Object.entries(R.days || {}).filter(([k]) => k >= todayISO()).sort(), box = make(`<div class="ln tall"><span>Días especiales</span><div class="exd"></div></div>`), E = box.querySelector(".exd");
      ex.forEach(([k,v]) => { const r = make(`<div><span>${cap(friendlyDate(k))}</span><small>${[v.max !== undefined ? (v.max ? `máximo ${v.max}` : "libre") : "", v.slots ? `solo ${v.slots.join(", ")}` : ""].filter(Boolean).join(", ")}</small><button type="button" class="ib" aria-label="Quitar">${icon("x")}</button></div>`); r.lastElementChild.onclick = () => { delete R.days[k]; draw(); }; E.appendChild(r); });
      const add = make(`<div><input type="date" min="${todayISO()}" aria-label="Día"><select aria-label="Cuánto"><option value="0">Día libre</option><option value="1">Máximo 1</option><option value="2">Máximo 2</option><option value="3">Máximo 3</option></select></div>`); add.firstElementChild.onchange = e => { if (e.target.value){ (R.days ||= {})[e.target.value] = {max:+add.lastElementChild.value}; draw(); } }; E.appendChild(add); P.append(box);
    } else if (setTab === "subj"){
      P.append(make(`<p class="tip">Una tarea es de una asignatura si lleva su nombre o su abreviatura. Si varias encajan, gana la que esté más arriba.</p>`));
      X.subjects.forEach((s,i) => { const r = make(`<div class="sj"><input type="color" value="${s.color}" aria-label="Color"><input value="${esc(s.name)}" placeholder="Nombre" aria-label="Nombre"><input class="n" value="${esc(s.short)}" placeholder="Abrev." maxlength="8" aria-label="Abreviatura"><button type="button" class="ib" aria-label="Quitar">${icon("x")}</button></div>`), [c,a,b] = r.querySelectorAll("input"); c.oninput = () => s.color = c.value; a.oninput = () => s.name = a.value; b.oninput = () => s.short = b.value; r.lastElementChild.onclick = () => { X.subjects.splice(i,1); draw(); }; P.appendChild(r); });
      const b = make(`<button type="button" class="btn">${icon("plus")}Añadir asignatura</button>`); b.onclick = () => { X.subjects.push({name:"", short:"", color:["#4b97f5","#16b3a0","#f39332","#e867ae","#9b7ff8","#93b52a","#f0695c","#3fb8d8"][X.subjects.length % 8]}); draw(); [...P.querySelectorAll(".sj")].pop().children[1].focus(); }; P.appendChild(b);
    } else {
      const v = make(`<label class="fld">Carpeta de tus notas<input value="${esc(X.vault)}"></label>`); v.lastElementChild.oninput = e => X.vault = e.target.value;
      const k = make(`<div><h3>Copias de seguridad</h3><p class="tip">Antes del primer cambio del día en una nota se guarda cómo estaba. Se conservan 14 días.</p><div class="bk">Buscando…</div></div>`); P.append(v, k);
      api("/api/backups").then(r => { const K = k.querySelector(".bk"); K.replaceChildren(...r.days.flatMap(d => [make(`<h4>${cap(friendlyDate(d.day))}</h4>`), ...d.files.map(f => { const e = make(`<div><span title="${esc(f)}">${esc(f.replace(/\.md$/,"").split("/").pop())}</span><button type="button" class="lk">Recuperar</button></div>`); e.lastElementChild.onclick = () => act("/api/restore", {day:d.day, file:f}, "Nota recuperada"); return e; })])); if (!r.days.length) K.textContent = "Todavía no hay ninguna."; }).catch(() => {});
    }
  }
  draw(); D.querySelector(".no").onclick = () => $("#any").close();
  D.querySelector(".ok").onclick = async () => { const body = {...X}; if (X.vault === S.vault) delete body.vault; if (await act("/api/settings", body, "Ajustes guardados", false)) $("#any").close(); };
}

/* ---------- primer arranque ---------- */
function openSetup(){
  document.body.classList.add("setup"); if ($("#any").open) return;
  const D = openAny("Bienvenida a tu Agenda", `<p>La Agenda guarda todo en notas de texto, en una carpeta tuya o en tu vault de Obsidian. Nada sale de tu ordenador.</p>${DATA.lost ? `<p><b>No encuentro la carpeta de antes.</b> Si la has movido, pon su sitio nuevo. Si está en un disco externo, conéctalo y recarga.</p>` : ""}<h3>¿Dónde están tus notas?</h3><div class="vl">${DATA.vaults.map(v => `<button type="button" class="opt" data-v="${esc(v)}">${esc(v.split(/[\\/]/).pop())}</button>`).join("")}<button type="button" class="opt pick">Elegir carpeta…</button></div><input class="big-input" placeholder="Déjalo vacío y te creo una carpeta" aria-label="Ruta de la carpeta" value="${esc(DATA.lost || DATA.vaults[0] || "")}"><p class="tip">Si no tienes notas todavía, déjalo vacío: crearé la carpeta «Agenda» en tu carpeta personal.</p>
    <h3>¿Qué asignaturas tienes?</h3><input class="big-input" placeholder="Cálculo, Física, Programación" aria-label="Asignaturas, separadas por comas" value="${esc((DATA.names || []).join(", "))}"><p class="tip">Separadas por comas. Luego puedes cambiarlas en Ajustes.</p><div class="foot"><button type="button" class="btn ghost demo">Probar con datos de ejemplo</button><div class="sp"></div><button type="button" class="btn primary ok">Empezar</button></div>`), [p,s] = D.querySelectorAll("input");
  D.querySelector(".x").hidden = true;
  D.querySelectorAll("[data-v]").forEach(b => b.onclick = () => p.value = b.dataset.v);
  const pick = D.querySelector(".pick"); pick.onclick = async () => { pick.disabled = true; try { const r = await api("/api/pickfolder", {}); if (r.path) p.value = r.path; } catch(e){ toast(e.message, false); } pick.disabled = false; };
  const go = async body => { try { await api("/api/setup", body); $("#any").close(); document.body.classList.remove("setup"); await load(); openHelp(); } catch(e){ toast(e.message, false); } };
  D.querySelector(".ok").onclick = () => go({vault:p.value, subjects:s.value.split(",").map(x => ({name:x.trim()})).filter(x => x.name)});
  D.querySelector(".demo").onclick = () => go({demo:true});
}
