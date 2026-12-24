/* ---------- sonido de fondo, hecho aquí mismo ---------- */
const SOUNDS = {none:"Sin sonido", sea:"Mar", rain:"Lluvia", brown:"Ruido grave"};
const soundName = () => { const v = store.get("agenda.sound", DATA.settings.focus?.sound || "none"); return SOUNDS[v] ? v : "none"; };
let S = null;
function sound(kind){
  if ((S?.kind || "none") === kind) return;
  if (S){ const o = S; S = null; try { o.out.gain.linearRampToValueAtTime(0, o.A.currentTime + .6); } catch {} setTimeout(() => o.A.close(), 800); }
  if (kind === "none") return;
  try {
    const A = new AudioContext(), n = A.sampleRate*6, buf = A.createBuffer(2, n, A.sampleRate);
    for (let c = 0; c < 2; c++){ const d = buf.getChannelData(c); let last = 0; for (let i = 0; i < n; i++){ const w = Math.random()*2 - 1; if (kind === "rain") d[i] = w*.5; else { last = (last + .02*w)/1.02; d[i] = last*3.2; } } for (let i = 0; i < 4000; i++){ const k = i/4000; d[i] = d[i]*k + d[n-4000+i]*(1-k); } }
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(), out = A.createGain(); src.buffer = buf; src.loop = true; src.loopEnd = (n-4000)/A.sampleRate;
    f.type = kind === "rain" ? "highpass" : "lowpass"; f.frequency.value = {rain:1400, sea:620, brown:420}[kind]; g.gain.value = {rain:.16, sea:.5, brown:.5}[kind];
    if (kind === "sea") for (const [hz, amt] of [[.09,.3],[.053,.16]]){ const o = A.createOscillator(), a = A.createGain(); o.frequency.value = hz; a.gain.value = amt; o.connect(a).connect(g.gain); o.start(); }
    out.gain.setValueAtTime(0, A.currentTime); out.gain.linearRampToValueAtTime(1, A.currentTime + 1.5); src.connect(f).connect(g).connect(out).connect(A.destination); src.start(); S = {kind, A, out};
  } catch {}
}

/* ---------- temporizador ---------- */
let F = null; try { F = JSON.parse(store.get("agenda.focus","null")); } catch {}
const saveF = () => F ? store.set("agenda.focus", JSON.stringify(F)) : store.del("agenda.focus");
const leftF = () => F.endAt ? Math.max(0, F.endAt-Date.now()) : F.left;
function startFocus(t){
  t = t?.base || t;
  if (F && F.phase === "focus" && !F.finished){ $("#focus").showModal(); drawFocus(); toast("Ya tienes un bloque en marcha", false); return; }
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  const p = t ? parts(t) : {name:"Estudio", rest:""};
  F = {title:p.name||p.rest, sub:p.name?p.rest:"", log:t?plain(t.text):"Estudio", key:t?keyOf(t):null, total:FOCUS_MIN*6e4, endAt:Date.now()+FOCUS_MIN*6e4, left:0, phase:"focus", finished:false};
  saveF(); $("#focus").showModal(); drawFocus();
  try { if (Notification.permission === "default") Notification.requestPermission(); } catch {}
}
const fTask = () => F && F.key ? DATA.tasks.find(t => !t.done && keyOf(t) === F.key) : null;
async function endFocus(){
  const m = Math.round((F.total-leftF())/6e4), wasFocus = F.phase === "focus" && !F.finished;
  F.finished = true; F.left = 0; F.endAt = null; saveF();
  if (wasFocus && m >= 5){ const text = F.log; try { await api("/api/log", {type:"focus", min:m, text}); } catch(e){ toast("No pude apuntarlo: "+e.message, false); } F && (F.did = m); }
  drawFocus();
}
function closeFocus(){ F = null; sound("none"); saveF(); $("#focus").close(); drawRun(); document.title = "Agenda"; }
function drawFocus(){
  drawRun(); if (!F || !$("#focus").open) return;
  const [sr,ss] = sunTimes(new Date()); $("#focus").style.cssText = skyVars(clockNow(),sr,ss);
  if (!$("#fLoto").firstChild) $("#fLoto").innerHTML = lotoSVG(0);
  const rest = F.phase === "break", t = fTask();
  $("#fTitle").textContent = F.finished ? (rest ? "Se acabó el descanso" : F.did ? `${F.did} minutos hechos` : "Bloque terminado") : rest ? "Descanso" : F.title;
  sound(!F.finished && F.phase === "focus" && F.endAt ? soundName() : "none");
  $("#fSub").textContent = F.finished ? (rest ? "" : F.title + (F.sub ? ": " + F.sub : "")) : rest ? "Levántate, bebe agua y deja el móvil lejos." : F.sub;
  const A = $("#fActs"); A.innerHTML = ""; const add = (l, fn, c="") => { const b = make(`<button class="btn ${c}">${l}</button>`); b.onclick = fn; A.appendChild(b); };
  if (F.finished){
    if (t && !rest) add(`${icon("check")}Marcar como hecha`, async () => { await complete(t); drawFocus(); }, "primary");
    if (!rest) add(`Descansar ${BREAK_MIN} min`, () => { F = {...F, phase:"break", finished:false, did:0, total:BREAK_MIN*6e4, endAt:Date.now()+BREAK_MIN*6e4}; saveF(); drawFocus(); });
    const nx = nextUp(true); if (nx && (!t || nx !== t)) add(`Seguir con ${esc(parts(nx).name || parts(nx).rest)}`, () => { F = null; startFocus(nx); });
    add("Cerrar", closeFocus);
  } else {
    add(F.endAt ? "Pausar" : "Seguir", () => { if (F.endAt){ F.left = leftF(); F.endAt = null; } else F.endAt = Date.now()+F.left; saveF(); drawFocus(); }, "primary");
    add("5 min más", () => { F.total += 3e5; if (F.endAt) F.endAt += 3e5; else F.left += 3e5; saveF(); tickFocus(); });
    if (t) testsIn(t).slice(0,1).forEach(q => add("Hacer el test", () => openTest(q)));
    if (!rest){
      const s = make(`<label class="btn snd" title="Sonido de fondo">${icon("sound")}<select aria-label="Sonido de fondo">${Object.entries(SOUNDS).map(([k,l]) => `<option value="${k}"${k === soundName() ? " selected" : ""}>${l}</option>`).join("")}</select></label>`);
      s.lastElementChild.onchange = e => { store.set("agenda.sound", e.target.value); sound(F.endAt ? e.target.value : "none"); }; A.appendChild(s);
      if (t?.subject) add("Material", () => openSubject(t.subject));
    }
    add(rest ? "Saltar" : "Terminar", rest ? closeFocus : endFocus);
    add("Minimizar", () => $("#focus").close());
  }
  tickFocus();
}
const mmss = ms => { const s = Math.ceil(ms/1000); return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`; };
function drawRun(){ const b = $("#runBtn"); b.hidden = !F; if (F) b.innerHTML = F.finished ? "Bloque terminado" : `${icon("play")}${mmss(leftF())}`; }
function tickFocus(){
  if (!F) return; const l = leftF(); drawRun();
  document.title = F.finished ? "Agenda" : `${mmss(l)} ${F.phase === "break" ? "descanso" : F.title}`;
  if ($("#focus").open){ $("#clock").textContent = F.finished ? "" : mmss(l); $("#clock").style.display = F.finished ? "none" : ""; $("#ball").style.transform = `translateY(${F.finished ? 85 : 85 - innerHeight*.6*Math.min(1, l/F.total)}px)`; $("#fActs").style.marginTop = F.finished ? "auto" : "";
    $("#fLoto").firstChild?.style.setProperty("--open", F.finished || F.phase === "break" ? 1 : (1 - Math.min(1, l/F.total)).toFixed(3));      // se abre según avanza el bloque
    $("#focus").classList.toggle("owl", isOwl()); $("#fOwl").hidden = !isOwl(); }
  if (F.endAt && !l){ const was = F.phase; sound("none"); chime(); notify(was === "break" ? "Se acabó el descanso" : "Bloque terminado", F.title); if (!$("#focus").open && !document.querySelector("dialog[open]")) $("#focus").showModal(); endFocus(); }
}
$("#runBtn").onclick = () => { $("#focus").showModal(); drawFocus(); };
