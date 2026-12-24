/* ---------- cerrar el día ---------- */
// La noche llega hasta las 5: quien cierra a la una de la madrugada cierra el día anterior
const NIGHT_END = 5;
const isLate = () => new Date().getHours() < NIGHT_END;
const dayToClose = () => iso(addDays(new Date(), isLate() ? -1 : 0));
// El día que ya está cerrado y todavía se ve como cerrado, o null
function closedDay(){
  const k = [dayToClose(), todayISO()].find(d => DATA.closings[d]);
  return k && store.get("agenda.reopened","") !== k ? k : null;
}
const doneOn = k => DATA.tasks.filter(t => t.done && (t.doneDate || t.due) === k);
const phraseBox = v => `<label class="phrase"><span>¿Qué tal ha ido? Lo leerás en tu rewind</span><textarea rows="3" maxlength="600" placeholder="Lo que quieras recordar de hoy">${esc(v)}</textarea></label>`;

function openClose(){
  const k = dayToClose(), td = todayISO(), old = DATA.closings[k], did = doneOn(k), left = dayTasks(k).filter(t => !t.done && !t.ghost && !isClass(t)), foc = DATA.log.focus.filter(f => f.date === k).reduce((s,f) => s+f.min, 0);
  const next = iso(addDays(parseISO(k),1));
  const D = openAny(k === td ? "Cerrar el día" : `Cerrar el ${DIAS[parseISO(k).getDay()]}`, `${phraseBox(old?.text || "")}<div class="two clo"><div><div class="hd"><h3>Hecho</h3><span>${foc ? `${foc} min con temporizador` : ""}</span></div><div class="list">${did.map(t => `<p class="toned" style="--c:${colorOf(t)}">${icon("check")}<span>${esc(oneLine(t))}</span></p>`).join("") || `<div class="empty">No has marcado nada. Mañana será otro día.</div>`}</div></div>
    <div><div class="hd"><h3>Sin hacer</h3></div><div class="list lf"></div></div></div>${footer("Cerrar el día")}`, "wide"), L = D.querySelector(".lf"), T = D.querySelector("textarea"), dest = new Map();
  left.forEach(t => {
    const study = isStudy(t) && t.time, r = make(`<div class="lfr toned" style="--c:${colorOf(t)}"><span>${esc(oneLine(t))}</span><select aria-label="Qué hacer">${study ? `<option value="plan">Buscarle hueco</option>` : ""}<option value="tom">${k === td ? "Mañana" : "Pasar a hoy"}</option><option value="stay">Dejarla donde está</option></select></div>`); dest.set(t, study ? "plan" : "tom");
    r.querySelector("select").onchange = e => dest.set(t, e.target.value); L.appendChild(r);
  });
  if (!left.length) L.innerHTML = `<div class="empty">Nada. Lo has hecho todo.</div>`;
  D.querySelector(".no").onclick = () => $("#any").close();
  const go = D.querySelector(".ok").onclick = async () => {
    const all = studyPending(), ids = new Set([...dest].filter(([,v]) => v === "plan").map(([t]) => idOf(t)));
    const mv = all.filter(s => ids.has(idOf(s.t))).map(s => ({...s, after:k === td})), r = planner.solve(mv, all.filter(s => !ids.has(idOf(s.t)) && s.due >= td), DATA.settings.plan_rules, planContext());
    const items = [...r.moves.map(m => ({...ref(m.t), ...m.to})), ...[...dest].filter(([,v]) => v === "tom").map(([t]) => ({...ref(t), due:next, time:t.time}))];
    const names = did.map(oneLine), pend = [...new Set([...(old?.left || []), ...left.map(oneLine)])].filter(x => !names.includes(x));
    $("#any").close();
    try {
      if (items.length) await api("/api/reschedule", {items});
      await api("/api/close", {date:k, text:T.value, done:names, left:pend}); store.del("agenda.reopened"); view = "hoy"; await lightsOut();
      if (r.left.length) toast(`${plural(r.left.length,"sesión no cabe","sesiones no caben")} antes del examen`, false);
    } catch(e){ toast(e.message, false); load(); }
  };
  T.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); go(); } };
  T.focus(); T.setSelectionRange(T.value.length, T.value.length);
}
// El cielo de Hoy crece hasta ocupar toda la ventana
async function lightsOut(){
  if (!document.startViewTransition || document.hidden || matchMedia("(prefers-reduced-motion:reduce)").matches) return load();
  document.documentElement.classList.add("closing");
  const T = document.startViewTransition(load); T.ready.catch(() => {});
  await T.updateCallbackDone.catch(() => {}); T.finished.catch(() => {}).then(() => document.documentElement.classList.remove("closing"));
}
function openPhrase(k){
  const c = DATA.closings[k], D = openAny(c.text ? "Cambiar la frase" : "Añadir una frase", `${phraseBox(c.text)}${footer("Guardar")}`), T = D.querySelector("textarea");
  const go = async () => { if (await act("/api/close", {date:k, time:c.time, text:T.value, done:c.done, left:c.left}, "Frase guardada")) $("#any").close(); };
  D.querySelector(".ok").onclick = go; D.querySelector(".no").onclick = () => $("#any").close();
  T.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); go(); } }; T.focus(); T.setSelectionRange(T.value.length, T.value.length);
}

/* ---------- la luna de esa noche ---------- */
// Fase de 0 a 1: 0 es luna nueva y 0,5 luna llena
const moonPhase = d => { const p = ((d - Date.UTC(2000,0,6,18,14))/864e5/29.530588853) % 1; return p < 0 ? p+1 : p; };
function moonPath(r, phase){
  const p = phase > .5 ? 1-phase : phase, rx = (r*Math.abs(Math.cos(2*Math.PI*p))).toFixed(2);
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx} ${r} 0 0 ${p > .25 ? 1 : 0} 0 ${-r}z`;
}
function moonG(r, date=new Date()){
  const f = moonPhase(date), south = (DATA.settings.city?.lat ?? 40) < 0, flip = (f > .5) !== south;
  return `<g${flip ? ` transform="scale(-1 1)"` : ""}><circle r="${r}" fill="#fff" opacity=".1"/><path d="${moonPath(r, f)}" fill="#f5f1e4"/></g>`;
}
const starSVG = (r, on=true) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${on && r > 3 ? `<circle r="${Math.min(12, r*1.9)}" fill="#ffe2a0" opacity=".16"/>` : ""}<circle r="${r}" fill="${on ? "#ffe6ad" : "#fff"}" opacity="${on ? 1 : .32}"/></svg>`;
const STAR_R = [1.6,3,4.2,5.4,6.8];

/* ---------- Hoy, cuando ya se acabó ---------- */
function renderNight(k){
  const c = DATA.closings[k], d = parseISO(k), did = doneOn(k), S = studyDays(), mon = startOfWeek(d), foc = DATA.log.focus.filter(f => f.date === k).reduce((s,f) => s+f.min, 0);
  const names = new Set(did.map(oneLine)), list = [...did.map(t => ({n:oneLine(t), c:colorOf(t)})), ...c.done.filter(x => !names.has(x)).map(n => ({n, c:"#fff"}))];
  const later = DATA.tasks.filter(t => t.due > k && !t.done && !isEvent(t) && !isClass(t)).sort(byWhen), nx = later[0], more = nx ? later.filter(t => t.due === nx.due).length - 1 : 0;
  const ends = d.getDay() === 0, last = addDays(d,1).getDate() === 1;
  const el = make(`<section class="nf"><div class="scene"><div class="stars"></div><svg class="moonlight" viewBox="0 0 400 400" aria-hidden="true"><defs><radialGradient id="mg"><stop offset="0" stop-color="#fff6dc" stop-opacity=".24"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient></defs><circle cx="200" cy="200" r="200" fill="url(#mg)"/><g transform="translate(200 200)">${moonG(74, d)}</g></svg><div class="sea"><i></i></div><div class="sleepy">${lotoSVG(document.documentElement.classList.contains("closing") ? 1 : 0)}</div></div>
    <div class="nf-a"><p class="when">${cap(longDate(d))}${c.time ? `, cerrado a las ${c.time}` : ""}</p><h2>Hoy se acabó</h2>${c.text ? `<blockquote class="${c.text.length > 150 ? "long" : ""}">${esc(c.text)}</blockquote>` : ""}
      ${list.length ? `<ul>${list.slice(0,5).map(x => `<li class="toned" style="--c:${x.c}">${icon("star")}<span>${esc(x.n)}</span></li>`).join("")}${list.length > 5 ? `<li><span>y ${plural(list.length-5,"cosa más","cosas más")}</span></li>` : ""}</ul>` : ""}
      <p class="nf-n">${[foc ? `${foc} min con temporizador` : "", c.left.length ? `${plural(c.left.length,"cosa","cosas")} para otro día` : ""].filter(Boolean).join(". ")}</p></div>
    <div class="nf-b"><div class="nx">${nx ? `<span>${cap(friendlyDate(nx.due))}${nx.time ? ` a las ${nx.time}` : ""}</span><b>${esc(oneLine(nx))}</b>${more > 0 ? `<small>y ${plural(more,"cosa más","cosas más")} ese día</small>` : ""}` : `<span>Mañana</span><b>No tienes nada pendiente</b>`}</div>
      <div class="wk"><button class="lk rw">${last ? "Se acaba el mes: ver su rewind" : ends ? "Se acaba la semana: ver su rewind" : "Tu semana hasta hoy"}</button><div></div></div>
      <div class="ac"><button class="lk ph">${c.text ? "Cambiar la frase" : "Añadir una frase"}</button><button class="lk op">Volver a abrir el día</button></div></div></section>`);
  if (document.documentElement.classList.contains("closing")) setTimeout(() => el.querySelector(".loto").style.setProperty("--open", 0), 900);      // recoge los pétalos y se duerme
  const W = el.querySelector(".wk div");
  for (let i = 0; i < 7; i++){
    const x = iso(addDays(mon,i)), cl = DATA.closings[x], b = make(`<button class="${x === k ? "tdy" : x > k ? "fut" : ""}" title="${esc(cap(friendlyDate(x)))}${cl?.text ? `: ${esc(cl.text)}` : ""}">${starSVG(STAR_R[level(S[x]?.v || 0)], (S[x]?.v || 0) > 0)}<span>${"LMXJVSD"[i]}</span></button>`);
    b.onclick = () => openRewind("week", x); W.appendChild(b);
  }
  el.querySelector(".rw").onclick = () => openRewind(last ? "month" : "week", k);
  el.querySelector(".ph").onclick = () => openPhrase(k);
  el.querySelector(".op").onclick = () => { store.set("agenda.reopened", k); setView("hoy"); render(); };
  return el;
}
