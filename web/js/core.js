const $ = s => document.querySelector(s);
const DIAS = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const KINDS = {"":{label:"Tarea"}, examen:{label:"Examen"}, entrega:{label:"Entrega"}, clase:{label:"Clase"}, personal:{label:"Personal"}, estudio:{label:"Estudio"}};
let COLORS = {};   // asignatura -> color, desde los ajustes
const KCOLOR = {examen:"#f0695c", entrega:"#f39332", clase:"#4b97f5", personal:"#8d9ad0", estudio:"#9b7ff8", "":"#8d9ad0"};
let FOCUS_MIN = 45, BREAK_MIN = 10;

const ICON = {cal:"M5 6h14v14H5zM5 10.5h14M9 3.5V8M15 3.5V8M9 15h6", left:"M15 5l-7 7 7 7", right:"M9 5l7 7-7 7", x:"M6 6l12 12M18 6L6 18", check:"M5 12.5l4.5 4.5L19 7.5", play:"M8 5.5v13l10.5-6.5z",
  search:"M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20", note:"M6 3.5h8l4 4v13H6zM9 12h6M9 16h4", pdf:"M6 3.5h8l4 4v13H6zM14 3.5v4h4",
  sun:"M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4", moon:"M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z",
  auto:"M12 4a8 8 0 100 16zM12 4a8 8 0 010 16", help:"M9.3 9a2.8 2.8 0 115 1.8c-.8.9-2.2 1.3-2.2 2.8M12 17.2v.1", plus:"M12 5v14M5 12h14", tomorrow:"M4 12h13M12 6.5l5.500 5.500-5.500 5.500M20.500 5v14",
  down:"M12 4v11M7 10.500l5 5 5-5M5 20h14", task:"M5 5h14v14H5zM8.500 12.200l2.500 2.500 4.500-5", quiz:"M4 6h16v12H4zM8 10h8M8 14h5", view:"M4 6h16v14H4zM4 10.500h16M9 3.500v4M15 3.500v4",  repeat:"M5 12a7 7 0 0112-5l2 2M19 5v4h-4M19 12a7 7 0 01-12 5l-2-2M5 19v-4h4", sound:"M5 10v4h3l4 3.500v-11L8 10zM15.500 9.500a4 4 0 010 5M18 7a7.500 7.500 0 010 10", menu:"M5 7h14M5 12h14M5 17h14", rewind:"M11.500 6.500v11L4 12zM20 6.500v11L12.500 12z", gear:"M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z", copy:"M9 9h11v11H9zM5 15H4V4h11v1", trash:"M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13", edit:"M5 19l1-4L16 5l3 3L9 18z", phone:"M8 3h8v18H8zM11 18h2", bulb:"M9 17h6M10 20h4M8.500 14a5.500 5.500 0 117 0c-.6.600-1 1.500-1 3h-5c0-1.500-.4-2.400-1-3z", shuffle:"M4 7h4l8 10h4M17 14l3 3-3 3M4 17h4l2-2.500M14 9.500L16 7h4M17 4l3 3-3 3", star:"M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z", chart:"M5 20V10M12 20V4M19 20v-7", book:"M5 4.500h11a3 3 0 013 3v12H8a3 3 0 01-3-3z"};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const make = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

let DATA = {tasks:[], dailies:{}, vaultName:"", today:"", tests:[], decks:[], subjects:[], log:{tests:[],focus:[],mix:[]}, grades:[], transcript:{total:240, rows:[]}, review:{}, habits:{list:[],days:{}}, closings:{}, rewinds:{}, settings:{}, rev:""};
// Al abrir una ventana, el foco va a su primer campo; si solo hay botones, a la propia ventana y no al aspa
const showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function(){ showModal.call(this); if (document.activeElement?.matches(".x")) this.focus(); };
const store = { get(k,d){ try{ return localStorage.getItem(k) ?? d }catch{ return d } }, set(k,v){ try{ localStorage.setItem(k,v) }catch{} }, del(k){ try{ localStorage.removeItem(k) }catch{} } };
const VIEWS = [["hoy","Hoy","H"],["week","Semana","S"],["month","Mes","M"],["tasks","Tareas","L"],["exams","Exámenes","E"],["tests","Estudiar","X"],["progress","Progreso","P"]];
let view = "hoy"; try { view = sessionStorage.getItem("agenda.v") || "hoy"; } catch {}
let cursor = new Date(), dragTask = null, pendingRender = false;

/* ---------- fechas ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const parseISO = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const todayISO = () => iso(new Date());
const startOfWeek = d => addDays(new Date(d.getFullYear(),d.getMonth(),d.getDate()), -((d.getDay()+6)%7));
const daysFromToday = s => Math.round((parseISO(s) - parseISO(todayISO()))/864e5);
const cap = s => s ? s[0].toUpperCase()+s.slice(1) : s;
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

function friendlyDate(s){
  const n = daysFromToday(s), d = parseISO(s);
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  if (n === -1) return "ayer";
  if (n > 1 && n < 7) return DIAS[d.getDay()];
  return `${DIAS[d.getDay()].slice(0,3)} ${d.getDate()} ${MESES[d.getMonth()].slice(0,3)}`;
}
const IS_MAC = /Mac/.test(navigator.platform);
// Abre una nota o un PDF en Obsidian; si esta carpeta no es un vault de Obsidian, con el programa del sistema
function openURL(url){
  if (DATA.obsidian) { location.href = url; return; }
  const f = new URL(url).searchParams.get("file");
  api("/api/open", {file: /\.(pdf|md)$/i.test(f) ? f : f + ".md"}).catch(e => toast(e.message, false));
}
document.addEventListener("click", e => { const a = e.target.closest?.('a[href^="obsidian:"]'); if (a && !DATA.obsidian){ e.preventDefault(); openURL(a.href); } });
function obsidianURL(file){
  return `obsidian://open?vault=${encodeURIComponent(DATA.vaultName)}&file=${encodeURIComponent(file.replace(/\.md$/,""))}`;
}
// Texto bonito: [[enlace|alias]] → alias, quita #etiquetas
function plain(t){
  return t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g,"$2").replace(/\[\[([^\]]+)\]\]/g,"$1")
          .replace(/(^|\s)#[\wáéíóúñ\-\/]+/gi,"").replace(/`/g,"").trim() || "(sin título)";
}
const kindOf = t => t.kind || "";
const byWhen = (a,b) => (a.start||a.due||"9999").localeCompare(b.start||b.due||"9999") || (a.time||"99").localeCompare(b.time||"99");
// Evento de varios días: tiene inicio (🛫) y fin (📅)
const isEvent = t => !!(t.start && t.due);
const spanDays = t => Math.round((parseISO(t.due) - parseISO(t.start))/864e5);
const shortDate = s => { const d = parseISO(s); return `${DIAS[d.getDay()].slice(0,3)} ${d.getDate()}`; };
function rangeText(t){
  const a = parseISO(t.start), b = parseISO(t.due);
  return a.getMonth() === b.getMonth()
    ? `del ${a.getDate()} al ${b.getDate()} de ${MESES[b.getMonth()]}`
    : `del ${a.getDate()} de ${MESES[a.getMonth()]} al ${b.getDate()} de ${MESES[b.getMonth()]}`;
}
// Qué mandar al servidor para poner una tarea/evento en un día (los eventos conservan su duración)
function moveTo(t, day){
  if (!isEvent(t)) return {due: day};
  if (!day) return {start: "", due: ""};
  return {start: day, due: iso(addDays(parseISO(day), spanDays(t)))};
}
const daysBetween = (a,b) => Math.round((parseISO(b) - parseISO(a))/864e5);
const longDate = d => `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
const mins = hhmm => { const [h,m] = hhmm.split(":").map(Number); return h*60+m; };
const nowMin = () => { const d = new Date(); return d.getHours()*60 + d.getMinutes(); };
const span = m => m < 60 ? `${m} min` : `${Math.floor(m/60)} h${m%60 ? ` ${m%60} min` : ""}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ---------- repeticiones ---------- */
const RULE = /^every (?:(\d{1,2}) )?(day|weekday|week|month|year)s?$/i;
const REPEATS = [["","No se repite"],["every day","Cada día"],["every weekday","De lunes a viernes"],["every week","Cada semana"],["every 2 weeks","Cada 2 semanas"],["every month","Cada mes"],["every year","Cada año"]];
const repeatText = r => (REPEATS.find(x => x[0] === r) || ["", `Se repite: ${r}`])[1];
const isClass = t => t.kind === "clase" && !!t.repeat;      // horario: se ve cada semana y no hay que marcarlo
// Fechas en las que cae una tarea que se repite, sin contar la original
function occurrences(t, from, to){
  const m = (t.repeat || "").match(RULE), out = [];
  if (!m || !t.due || t.done || isEvent(t)) return out;
  const n = +(m[1] || 1), unit = m[2].toLowerCase(), first = parseISO(t.due);
  let k = 1;
  if (unit === "day" || unit === "week") k = Math.max(1, Math.floor(daysBetween(t.due, from) / (n*(unit === "week" ? 7 : 1))));
  for (let i = 0; i < 400; i++, k++){
    let d;
    if (unit === "month" || unit === "year"){
      const q = new Date(first.getFullYear(), first.getMonth() + n*k*(unit === "year" ? 12 : 1), 1), last = new Date(q.getFullYear(), q.getMonth()+1, 0).getDate();
      d = new Date(q.getFullYear(), q.getMonth(), Math.min(first.getDate(), last));
    } else d = addDays(first, n*k*(unit === "week" ? 7 : 1));
    const s = iso(d); if (s > to) break;
    if (s >= from && !(unit === "weekday" && [0,6].includes(d.getDay()))) out.push(s);
  }
  return out;
}
// Tareas de cada día entre dos fechas, con las repeticiones que aún no están escritas
function tasksByDay(from, to){
  const m = {}, put = (k,t) => { if (k >= from && k <= to) (m[k] ||= []).push(t); };
  for (const t of DATA.tasks){
    if (!t.due || isEvent(t)) continue;
    put(t.due, isClass(t) ? {...t, ghost:true, base:t} : t);
    if (t.repeat) occurrences(t, from, to).forEach(k => put(k, {...t, due:k, ghost:true, base:t}));
  }
  for (const k in m) m[k].sort((a,b) => (a.time||"99").localeCompare(b.time||"99"));
  return m;
}
const dayTasks = k => tasksByDay(k,k)[k] || [];

/* ---------- asignaturas ---------- */
const subj = id => DATA.subjects.find(s => s.id === id);
const colorOf = t => (t.subject && COLORS[t.subject]) || KCOLOR[kindOf(t)] || KCOLOR[""];
const isStudy = t => kindOf(t) === "estudio";
const isExam = t => kindOf(t) === "examen";
// «Física · Tema 5…» → {name:"Física", rest:"Tema 5…"}; «FÍSICA EXAMEN FINAL» → {name:"Física", rest:"Examen final"}
function parts(t){
  const full = plain(t.text), i = full.indexOf(" · "), s = subj(t.subject);
  if (i > 0 && i < 40) return {name: full.slice(0,i), rest: cap(full.slice(i+3)), short: s ? s.short : full.slice(0,i)};
  if (s && isExam(t) && full === full.toUpperCase()){
    const f = full.toLowerCase(), k = f.includes("teóric") ? " teórico" : f.includes("práctic") ? " práctico" : "";
    return {name: s.name, rest: `Examen ${f.includes("final") ? "final" : ""}${k}`.replace(/\s+/g," ").trim(), short: s.short};
  }
  return {name:"", rest: full, short: s ? s.short : ""};
}
const oneLine = t => { const p = parts(t); return p.name ? `${p.name}: ${p.rest}` : p.rest; };
const testsIn = t => { const q = DATA.tests.filter(x => t.text.includes(`«${x.name}»`)); return q.length ? q : DATA.tests.filter(x => t.text.endsWith(x.name)); };
// Exámenes que quedan, uno por asignatura y día, con las sesiones que los preparan
function exams(){
  const td = todayISO(), map = new Map();
  DATA.tasks.filter(t => isExam(t) && !t.done && t.due >= td && !isEvent(t)).sort(byWhen).forEach(t => {
    const k = (t.subject || t.text) + t.due;
    map.has(k) ? map.get(k).tasks.push(t) : map.set(k, {subject:t.subject, due:t.due, tasks:[t]});
  });
  return [...map.values()].map(e => {
    const last = DATA.tasks.filter(t => isExam(t) && t.done && t.subject === e.subject && t.due && t.due < e.due).map(t => t.due).sort().pop() || "";
    const from = [last, iso(addDays(parseISO(e.due), -35))].sort().pop();
    const ses = e.subject ? DATA.tasks.filter(t => isStudy(t) && t.subject === e.subject && t.due > from && t.due <= e.due).sort(byWhen) : [];
    const s = subj(e.subject);
    return {...e, name: s ? s.name : plain(e.tasks[0].text), color: colorOf(e.tasks[0]), ses, done: ses.filter(t => t.done).length, days: daysFromToday(e.due)};
  });
}
const lastTest = name => DATA.log.tests.filter(x => x.name === name).pop();

/* ---------- servidor ---------- */
async function api(path, body){
  const r = await fetch(path, body ? {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)} : {});
  const j = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(j.error || "Algo falló");
  return j;
}
let loadN = 0, uiVersion = null;
async function load(){
  const n = ++loadN;
  try {
    const d = await api("/api/data");
    if (n !== loadN) return;
    DATA = d; $("#offline").hidden = true;
    if (d.setup){ $("#view .wait")?.remove(); uiVersion = d.ui; return openSetup(); }
    document.documentElement.classList.toggle("bday", isBirthday(d.settings.birthday));
    COLORS = Object.fromEntries(d.subjects.map(s => [s.id, s.color]));
    FOCUS_MIN = d.settings.focus.min; BREAK_MIN = d.settings.focus.break; applyAccent(d.settings.accent); applyTone(d.settings.tone);
    if (uiVersion && d.ui !== uiVersion && !document.querySelector("dialog[open]")) return location.reload();
    uiVersion = d.ui;
  } catch { if (n === loadN){ $("#offline").hidden = false; $("#view .wait")?.remove(); } return; }
  render();
}
const ref = t => ({file:t.file, line:t.line, raw:t.raw});
const keyOf = t => `${t.file}|${t.text}|${t.due||""}`;
async function act(path, body, msg, undoable=true){
  let ok = true;
  try { await api(path, body); if (msg) toast(msg, undoable); }
  catch(e){ ok = false; toast(e.message, false); }
  await load(); return ok;
}
function listen(){
  const es = new EventSource("/api/events");
  es.onmessage = e => { if (e.data !== DATA.rev) load(); };
  es.onerror = () => { if (es.readyState === 2) setTimeout(listen, 4000); api("/api/ping").then(() => $("#offline").hidden = true, () => $("#offline").hidden = false); };
}

/* ---------- avisos ---------- */
function toast(msg, undoable){
  const T = $("#toast");
  $("#toastMsg").textContent = msg; $("#toastUndo").hidden = !undoable;
  try { if (T.matches(":popover-open")) T.hidePopover(); T.showPopover(); } catch {}
  clearTimeout(toast.h); toast.h = setTimeout(() => { try { T.hidePopover(); } catch {} }, 5500);
}
async function doUndo(){
  try { await api("/api/undo", {}); toast("Deshecho", false); } catch(e){ toast(e.message, false); }
  load();
}
$("#toastUndo").onclick = doUndo;
function confetti(x, y){
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const colors = Object.values(COLORS).concat(DATA.settings.accent || "#ffb52e");
  for (let i=0;i<16;i++){
    const c = document.createElement("span"), a = Math.random()*Math.PI*2, r = 30+Math.random()*50;
    c.className = "confetti";
    c.style.cssText = `left:${x}px;top:${y}px;background:${colors[i%colors.length]};--dx:${Math.cos(a)*r}px;--dy:${Math.sin(a)*r-20}px;--r:${Math.random()*360}deg`;
    document.body.appendChild(c); setTimeout(() => c.remove(), 850);
  }
}
async function complete(t, ev){
  if (!t.done && ev && ev.clientX) confetti(ev.clientX, ev.clientY);
  const left = DATA.tasks.filter(x => x.due === todayISO() && !x.done && !isEvent(x) && !isClass(x) && x !== t).length;
  await act("/api/toggle", ref(t), t.done ? "Tarea reabierta" : t.due === todayISO() ? (left ? `Hecha. Hoy te queda${left>1?"n":""} ${left}` : "Hecha. Has acabado lo de hoy") : "Hecha");
}
function notify(title, body){ try { if (Notification.permission === "granted") new Notification(title, {body, icon:"/icon.png"}); } catch {} }
function chime(){
  try {
    const A = new AudioContext(); 
    [523.25, 659.25, 783.99].forEach((f,i) => { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime + i*.22;
      o.frequency.value = f; o.connect(g).connect(A.destination); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.18,t+.03); g.gain.exponentialRampToValueAtTime(.001,t+1.1); o.start(t); o.stop(t+1.2); });
    setTimeout(() => A.close(), 2500);
  } catch {}
}
function remind(){   // a la hora de cada tarea de hoy
  const td = todayISO(), n = nowMin();
  dayTasks(td).filter(t => t.time && !t.done).forEach(t => {
    const d = n - mins(t.time), k = "agenda.av." + td;
    if (d < 0 || d > 2) return;
    const seen = store.get(k,""), id = t.time + t.text.slice(0,20);
    if (seen.includes(id)) return;
    store.set(k, seen + "|" + id);
    toast(`Son las ${t.time}: ${oneLine(t)}`, false); notify(`${t.time} ${parts(t).name || "Agenda"}`, parts(t).rest);
  });
}

/* ---------- arrastrar ---------- */
function draggable(el, t){
  el.draggable = true;
  el.addEventListener("dragstart", e => { dragTask = t; el.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", plain(t.text)); e.stopPropagation(); });
  el.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); taskMenu(t, e); });
  if (t.ghost){ el.draggable = false; return; }
  el.addEventListener("dragend", () => { el.classList.remove("dragging"); dragTask = null; if (pendingRender) render(); });
}
function dropZone(el, due, ok = () => true){
  el.addEventListener("dragover", e => { if (dragTask && ok(dragTask)){ e.preventDefault(); el.classList.add("drop"); } });
  el.addEventListener("dragleave", e => { if (!el.contains(e.relatedTarget)) el.classList.remove("drop"); });
  el.addEventListener("drop", e => {
    e.preventDefault(); el.classList.remove("drop");
    const t = dragTask; dragTask = null;
    if (!t || ((isEvent(t) ? t.start : t.due)||"") === (due||"")) return;
    act("/api/update", {...ref(t), ...moveTo(t, due)}, `Movida a ${friendlyDate(due)}`);
  });
}
for (const [id, n] of [["#prev",-1],["#next",1]]){   // pasar de semana mientras arrastras
  let h; const b = $(id);
  b.addEventListener("dragover", e => { if (!dragTask) return; e.preventDefault(); b.classList.add("drop"); h ||= setTimeout(() => { h = null; shift(n); }, 650); });
  b.addEventListener("dragleave", () => { b.classList.remove("drop"); clearTimeout(h); h = null; });
  b.addEventListener("drop", e => { e.preventDefault(); b.classList.remove("drop"); clearTimeout(h); h = null; });
}
