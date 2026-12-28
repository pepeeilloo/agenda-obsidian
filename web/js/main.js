/* ---------- pintar ---------- */
const PAGES = {hoy:renderHoy, week:renderWeek, month:renderMonth, tasks:renderBoard, progress:renderProgress, exams:renderExams, tests:renderTests};
// Si una vista falla, se dice qué ha pasado: nunca una pantalla vacía
function renderBroken(e){
  const V = make(`<div class="noaccess"><h2>Esta vista ha fallado</h2><p>Tus tareas están a salvo. Recarga la página y, si sigue igual, copia el error y cuéntalo en GitHub.</p><p class="path">${esc(`${e.name}: ${e.message}`)}</p><button class="btn primary">Recargar</button> <button class="btn">Copiar el error</button></div>`), [a,b] = V.querySelectorAll("button");
  a.onclick = () => location.reload(); b.onclick = () => copyText(`${view}: ${e.stack || e}\n${navigator.userAgent}`); return V;
}
// Sin permiso para leer las notas todo saldría vacío: mejor decir qué pasa y cómo se arregla
function renderBlocked(){
  const V = make(`<div class="noaccess"><h2>No puedo leer tus notas</h2><p>El ordenador no me deja entrar en esta carpeta, por eso no sale nada. Tus tareas no se han borrado.</p><p class="path">${esc(DATA.settings.vault)}</p>${IS_MAC
    ? `<ol><li>Abre <b>Ajustes del Sistema → Privacidad y seguridad → Archivos y carpetas</b>.</li><li>Busca <b>Agenda</b> (o <b>Terminal</b> y <b>Python</b>, si la usas desde el código) y activa la carpeta donde están tus notas.</li><li>Cierra esta ventana, espera unos segundos y vuelve a abrir la Agenda. Si usas la Terminal, ciérrala también con <b>⌘Q</b>.</li></ol><p class="tip">Si no sale en la lista, añádela en «Acceso total al disco», en esa misma pantalla.</p>`
    : `<p>Revisa los permisos de la carpeta y vuelve a probar.</p>`}<button class="btn primary">Volver a probar</button></div>`);
  V.querySelector("button").onclick = async () => { await load(); if (DATA.blocked) toast("Sigo sin poder leer la carpeta", false); };
  return V;
}
function render(){
  if (DATA.setup || !DATA.settings.focus) return;
  if (dragTask){ pendingRender = true; return; } pendingRender = false;
  const V = $("#view"), had = document.activeElement?.closest?.(".quickadd"), ys = [...V.querySelectorAll(".list")].map(x => x.scrollTop), typing = document.activeElement?.closest?.(".bar2 input[type=search]"), caret = typing?.selectionStart;
  $("#tabs").querySelectorAll("button").forEach(b => b.dataset.v === view ? b.setAttribute("aria-current","page") : b.removeAttribute("aria-current"));
  const shut = !!closedDay(); document.body.classList.toggle("closed", view === "hoy" && shut); $("#tabs button").classList.toggle("shut", shut);
  $("#nav").hidden = view !== "week" && view !== "month";
  if (DATA.blocked){ document.body.classList.remove("closed"); $("#nav").hidden = true; return V.replaceChildren(renderBlocked()); }
  let page; try { page = (PAGES[view] || renderHoy)(); } catch(e){ console.error(e); page = renderBroken(e); }
  V.replaceChildren(page);
  if (V.dataset.v === view) V.querySelectorAll(".list").forEach((x,i) => { if (ys[i]) x.scrollTop = ys[i]; }); V.dataset.v = view;
  if (had) $(".quickadd input")?.focus(); if (typing){ const i = $(".bar2 input"); i?.focus(); i?.setSelectionRange(caret, caret); }
  if ($("#dayDlg").open) renderDay(); if ($("#subj").open) renderSubject(); drawRun();
}
function setView(v){
  const go = () => { view = v; try { sessionStorage.setItem("agenda.v", v); } catch {} render(); };
  if (document.startViewTransition && !document.hidden && v !== view && !matchMedia("(prefers-reduced-motion:reduce)").matches){ const T = document.startViewTransition(go); T.ready.catch(() => {}); T.finished.catch(() => {}); } else go();
}
function shift(n){
  if (view === "week") cursor = addDays(cursor, 7*n); else if (view === "month") cursor = new Date(cursor.getFullYear(), cursor.getMonth()+n, 1); else return;
  const d = dragTask; dragTask = null; render(); dragTask = d;
}

/* ---------- botones y atajos ---------- */
if (IS_MAC){ document.querySelectorAll("kbd").forEach(x => x.textContent = x.textContent.replace("Ctrl", "⌘")); $("#findBtn").title = "Buscar en todo (⌘K)"; }
VIEWS.forEach(([v,l,k]) => { const b = make(`<button data-v="${v}" title="${l} (${k})">${l}</button>`); b.onclick = () => setView(v); $("#tabs").appendChild(b); });
$("#prev").innerHTML = icon("left"); $("#next").innerHTML = icon("right"); $("#moreBtn").innerHTML = icon("menu"); $("#findBtn").prepend(make(icon("search"))); $("#newBtn").prepend(make(icon("plus")));
["#edClose","#dayClose","#helpClose"].forEach(s => $(s).innerHTML = icon("x"));
$("#dayClose").onclick = () => $("#dayDlg").close(); $("#helpClose").onclick = () => $("#help").close();
["#dayDlg","#subj","#pal","#plan","#help"].forEach(s => $(s).addEventListener("click", e => { if (e.target === $(s)) $(s).close(); }));
$("#newBtn").onclick = () => openEditor(); $("#findBtn").onclick = openPal;
$("#prev").onclick = () => shift(-1); $("#next").onclick = () => shift(1);
$("#goToday").onclick = () => { cursor = new Date(); render(); };
function theme(v){ store.set("agenda.theme", v); v === "auto" ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = v; }
theme(store.get("agenda.theme","auto"));
function nextTheme(){ const o = ["auto","light","dark"], v = o[(o.indexOf(store.get("agenda.theme","auto"))+1)%3]; theme(v); toast({auto:"Tema: como el sistema", light:"Tema: claro", dark:"Tema: oscuro"}[v], false); }
$("#moreBtn").onclick = () => { const b = $("#moreBtn").getBoundingClientRect(); openMenu(moreItems(), {x:b.right - 280, y:b.bottom + 6}); };
function openHelp(){
  const p = "Notification" in window ? Notification.permission : "denied";
  $("#notifTxt").textContent = p === "granted" ? "Activados: te aviso a la hora de cada tarea y al acabar un bloque, con la Agenda abierta." : p === "denied" ? "Bloqueados en el ordenador o el navegador. Verás los avisos dentro de la Agenda." : "Para avisarte a la hora de cada tarea y al acabar un bloque, con la Agenda abierta.";
  $("#notifBtn").hidden = p !== "default"; document.querySelectorAll("dialog[open]").forEach(d => d.close()); $("#help").showModal();
}
$("#notifBtn").onclick = async () => { await Notification.requestPermission(); $("#help").close(); openHelp(); };
$("#quiz").addEventListener("cancel", e => { e.preventDefault(); quitQuiz(); });
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "k"){ e.preventDefault(); if (!document.querySelector("dialog.full[open]")){ document.querySelectorAll("dialog[open]:not(#pal)").forEach(d => d.close()); openPal(); } return; }
  if ($("#quiz").open && Q && !mod){ const q = Q.qs[Q.i]; if (!Q.over && q.card){ if (/^[1-3]$/.test(k)) rate(["no","half","yes"][k-1]); return; } if (/^[a-e]$/.test(k)) answer(k); else if (/^[1-5]$/.test(k)) answer("abcde"[k-1]); else if ((e.key === "Enter" || e.key === "ArrowRight") && document.activeElement.tagName !== "BUTTON"){ e.preventDefault(); nextQ(); } return; }
  const on = document.activeElement;                // justo al cerrar una ventana, el foco aún puede estar en un campo suyo
  if (DATA.setup || menuEl || document.querySelector("dialog[open]") || /INPUT|TEXTAREA|SELECT/.test(on.tagName) && !on.closest("dialog")) return;
  if (mod && k === "z"){ e.preventDefault(); doUndo(); return; }
  if (mod || e.altKey) return;
  if (/^[ncri,]$/.test(k)) e.preventDefault();      // la letra no debe caer en la ventana que se abre
  if (k === "n") openEditor(); else if (k === "t") $("#goToday").click(); else if (k === "f") startFocus(nextUp(true));
  else if (k === "h") setView("hoy"); else if (k === "s" || k === "w") setView("week"); else if (k === "m") setView("month"); else if (k === "e") setView("exams"); else if (k === "x") setView("tests"); else if (k === "l") setView("tasks"); else if (k === "p") setView("progress");
  else if (k === "r") openPlan(); else if (k === "c") openClose(); else if (k === "i") openIdea(); else if (k === "v") openRewind(); else if (k === ",") openSettings();
  else if (/^[1-7]$/.test(k)) setView(VIEWS[k-1][0]); else if (e.key === "ArrowLeft") shift(-1); else if (e.key === "ArrowRight") shift(1);
  else if (e.key === "?") openHelp(); else if (k === "/"){ e.preventDefault(); openPal(); }
});

/* ---------- arranque ---------- */
if (!window.CSS?.supports?.("color","light-dark(#fff,#000)"))document.body.prepend(make(`<div class="offline">Tu navegador es antiguo y la Agenda se verá mal. Actualízalo o usa otro.</div>`));
// La app descargable tiene ventana propia: la primera vez, trae lo que la Agenda guardaba en el navegador
async function moveIn(){
  if (!/Win|Mac/.test(navigator.platform)) return;
  if (!window.chrome?.webview && !window.agendaMac){
    const keep = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith("agenda.") && k !== "agenda.focus") keep[k] = localStorage[k]; } catch {}
    api("/api/prefs", {keep}).catch(() => {}); return;
  }
  if (store.get("agenda.moved")) return;
  try {
    const old = Object.entries((await api("/api/prefs", {})).prefs); store.set("agenda.moved", "1");
    if (old.length){ old.forEach(([k, v]) => store.set(k, v)); location.reload(); return new Promise(() => {}); }
  } catch {}
}
moveIn().then(load).then(() => { listen(); if (DATA.setup || !DATA.settings) return; hello(); remind(); if (F) tickFocus(); if (!store.get("agenda.welcomed3")){ store.set("agenda.welcomed3","1"); openHelp(); } });
let minute = nowMin();
setInterval(() => { if (F) tickFocus(); tickQuiz(); if (minute !== nowMin()){ minute = nowMin(); if (DATA.setup) return; store.set("agenda.seen", todayISO()); remind(); if (view === "hoy" && !menuEl && !document.querySelector("dialog[open]")) render(); } }, 500);
window.addEventListener("focus", load);
let resizeT; window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(render, 120); });
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });      // Safari, al volver atrás, enseña la página congelada
window.addEventListener("pagehide", () => navigator.sendBeacon("/api/bye", "bye"));   // al cerrar la ventana, el servidor se apaga
