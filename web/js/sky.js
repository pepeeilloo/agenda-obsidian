/* ---------- el cielo ---------- */
// Salida y puesta de sol en la ciudad de los ajustes (aproximación de pocos minutos)
function sunTimes(d){
  const city = DATA.settings.city || {lat:40.42, lon:-3.7};
  const n = Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate()) - new Date(d.getFullYear(),0,1))/864e5) + 1, rad = Math.PI/180;
  const B = 360/365*(n-81)*rad, eot = 9.87*Math.sin(2*B) - 7.53*Math.cos(B) - 1.5*Math.sin(B), dec = 23.45*Math.sin(B)*rad, lat = city.lat*rad;
  const half = Math.acos((Math.sin(-0.833*rad) - Math.sin(lat)*Math.sin(dec))/(Math.cos(lat)*Math.cos(dec)))/rad/15;
  const noon = 12 - city.lon/15 - eot/60 - d.getTimezoneOffset()/60;
  return [noon-half, noon+half];
}
const PAL = {night:["#060a24","#101a4a","#263372"], dawn:["#1f2a6b","#8a5a94","#f6a07c"], morn:["#1b52a3","#4f94d6","#f4d6ae"], noon:["#124fa6","#3a88d6","#9fd0f0"], aft:["#1d529e","#5f98cc","#f9cd8c"], set:["#28286b","#ab4f7d","#ff9a5a"], dusk:["#111a50","#3b3780","#8f5c93"]};
let NIGHT = null;   // los tres tonos de la noche dependen del fondo elegido
function nightPal(){
  if (!NIGHT){ const c = getComputedStyle(document.documentElement); NIGHT = ["--n1","--n2","--n3"].map((v,i) => c.getPropertyValue(v).trim() || PAL.night[i]); }
  return NIGHT;
}
const mixc = (a,b,k) => "#" + [1,3,5].map(i => Math.round(parseInt(a.substr(i,2),16)*(1-k) + parseInt(b.substr(i,2),16)*k).toString(16).padStart(2,"0")).join("");
function skyVars(h, sr, ss){
  const st = [[0,"night"],[sr-1.2,"night"],[sr-.1,"dawn"],[sr+1.2,"morn"],[(sr+ss)/2,"noon"],[ss-1.4,"aft"],[ss,"set"],[ss+.8,"dusk"],[ss+1.9,"night"],[24,"night"]];
  let i = 0; while (i < st.length-2 && h >= st[i+1][0]) i++;
  const [h0,a] = st[i], [h1,b] = st[i+1], k = Math.min(1, Math.max(0, (h-h0)/(h1-h0||1)));
  const N = nightPal(), P = {...PAL, night:N, dusk:PAL.dusk.map((c,j) => mixc(c, N[j], .45))};
  const night = h < sr ? Math.min(1,(sr-h)/1.2) : h > ss ? Math.min(1,(h-ss)/1.6) : 0;
  return `--s1:${mixc(P[a][0],P[b][0],k)};--s2:${mixc(P[a][1],P[b][1],k)};--s3:${mixc(P[a][2],P[b][2],k)};--night:${night.toFixed(2)}`;
}
const clockNow = () => { const d = new Date(); return d.getHours() + d.getMinutes()/60; };

// Lo que toca ahora. Una clase solo cuenta mientras no ha acabado
function nextUp(studyOnly=false){
  const n = nowMin(), open = dayTasks(todayISO()).filter(t => !t.done && !(isClass(t) && (studyOnly || !t.time || mins(t.time) + 50 < n)) && !(studyOnly && isExam(t)));
  return open.find(t => t.time && mins(t.time) + FOCUS_MIN > n) || open.find(t => t.time) || open[0] || null;
}
function heroText(){
  const td = todayISO(), n = nowMin(), t = nextUp();
  if (t){
    const p = parts(t), m = t.time ? mins(t.time) : null;
    const when = m === null ? "Hoy, cuando puedas" : m > n ? `A las ${t.time}, dentro de ${span(m-n)}` : n - m < FOCUS_MIN ? `Toca ahora, desde las ${t.time}` : `Era a las ${t.time}. Aún puedes hacerlo hoy`;
    return {t, when: isExam(t) && m > n ? `Hoy tienes examen, dentro de ${span(m-n)}` : when, title: p.name || p.rest, sub: isExam(t) ? `${p.rest === p.name ? "Examen" : p.rest} a las ${t.time || "(sin hora)"}. Repasa ligero, come algo y sal con tiempo.` : p.name ? p.rest : ""};
  }
  const did = DATA.tasks.some(x => x.due === td && x.done), nx = DATA.tasks.filter(x => x.due > td && !x.done && !isEvent(x)).sort(byWhen)[0];
  return {t:null, when: cap(longDate(new Date())), title: did ? "Has acabado lo de hoy" : "Hoy no tienes nada", sub: nx ? `Lo siguiente, ${friendlyDate(nx.due)}${nx.time ? ` a las ${nx.time}` : ""}: ${oneLine(nx)}` : ""};
}
function renderSky(){
  const h = clockNow(), [sr,ss] = sunTimes(new Date()), T = heroText(), td = todayISO();
  const lit = Math.max(DATA.tasks.filter(t => t.done && isStudy(t) && (t.doneDate || t.due) === td).length, DATA.log.focus.filter(f => f.date === td && f.min >= FOCUS_MIN*.8).length);   // una estrella por sesión
  const el = make(`<section class="sky" style="${skyVars(h,sr,ss)}"><div class="stars"></div><div class="sea"></div><div class="day-arc"></div><div class="scrim" style="pointer-events:none"></div>
    <div class="now"><div class="when">${esc(T.when)}${lit ? `<span class="lit" title="${plural(lit,"sesión hecha hoy","sesiones hechas hoy")}" role="img" aria-label="${plural(lit,"sesión hecha hoy","sesiones hechas hoy")}">${icon("star").repeat(Math.min(lit,8))}</span>` : ""}</div><h2>${esc(T.title)}</h2>${T.sub ? `<p title="${esc(T.sub)}">${esc(T.sub)}</p>` : ""}<div class="acts"></div></div></section>`);
  const A = el.querySelector(".acts");
  const add = (html, fn, cls="") => { const b = make(`<button class="btn ${cls}">${html}</button>`); b.onclick = fn; A.appendChild(b); };
  const again = t => DATA.review[t.subject] && add(`${icon("quiz")}Repasar 10`, () => openReview(t.subject));
  if (T.t && isExam(T.t)){
    again(T.t); if (T.t.subject) add(`${icon("book")}Material`, () => openSubject(T.t.subject), DATA.review[T.t.subject] ? "" : "primary");
    if (T.t.time && mins(T.t.time) + 30 < nowMin()) add(`${icon("check")}Ya lo he hecho`, e => complete(T.t, e));
  } else if (T.t && isClass(T.t)){
    if (T.t.subject) add(`${icon("book")}Material`, () => openSubject(T.t.subject), "primary");
  } else if (T.t){
    const work = isStudy(T.t) || T.t.subject || kindOf(T.t) === "entrega";
    if (work) add(`${icon("play")}Empezar ${FOCUS_MIN} min`, () => startFocus(T.t), "primary");
    const q = testsIn(T.t); q.slice(0,2).forEach(x => add(`${icon("quiz")}${q.length > 1 ? esc(x.name.replace(/^Test .+? - /,"Test ")) : "Hacer el test"}`, () => openTest(x)));
    add(`${icon("check")}Ya está hecha`, e => complete(T.t, e), work ? "" : "primary");
    if (new Date().getHours() >= 20 || DATA.closings[td]) add(`${icon("moon")}Cerrar el día`, openClose);
  } else {
    if (!isLate() && (doneOn(td).length || DATA.closings[td])) add(`${icon("moon")}Cerrar el día`, openClose, "primary");
    const best = Object.keys(DATA.review).sort((a,b) => DATA.review[b].due - DATA.review[a].due)[0];
    if (best) add(`${icon("quiz")}Repasar 10 de ${esc(subj(best).short)}`, () => openReview(best));
  }
  if (isLate() && (doneOn(dayToClose()).length || DATA.closings[dayToClose()])) add(`${icon("moon")}Cerrar el ${DIAS[parseISO(dayToClose()).getDay()]}`, openClose, T.t ? "" : "primary");
  const fr = freshRewind(); if (fr) add(`${icon("rewind")}${fr.label}`, () => openRewind(fr.kind, fr.day));
  // arco del sol y sesiones del día
  const items = dayTasks(td).filter(t => t.time).sort(byWhen);
  const hs = items.map(t => mins(t.time)/60), h0 = Math.floor(Math.min(9, ...hs)), h1 = Math.ceil(Math.max(21, ...hs.map(x => x+.5)));
  requestAnimationFrame(() => {
    const box = el.querySelector(".day-arc"), w = box.clientWidth, H = el.clientHeight; if (!w) return;
    const hor = H - 66, amp = hor - 44, X = v => (v-h0)/(h1-h0)*w;
    const up = v => { const u = (v-sr)/(ss-sr); return hor - amp*4*u*(1-u); };
    let d = ""; for (let i=0;i<=40;i++){ const v = sr + (ss-sr)*i/40; d += `${i?"L":"M"}${X(v).toFixed(1)} ${up(v).toFixed(1)}`; }
    const day = h > sr && h < ss, sx = Math.min(w-20, Math.max(8, X(h))), sy = day ? up(h) : 58;
    let ticks = ""; for (let v = Math.ceil(h0/3)*3; v <= h1; v += 3) ticks += `<text x="${X(v)}" y="${H-10}" text-anchor="middle" opacity=".8">${v}:00</text>`;
    const lab = `${String(new Date().getHours()).padStart(2,"0")}:${String(new Date().getMinutes()).padStart(2,"0")}`, right = sx < w-80;
    box.innerHTML = `<svg aria-hidden="true"><defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2a0" stop-opacity="${day?.65:.28}"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/></linearGradient></defs>
      <path d="${d}" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round"/>
      <path d="M${sx-9} ${hor}h18l16 66h-50z" fill="url(#gl)"/>${ticks}
      ${day ? `<circle cx="${sx}" cy="${sy}" r="34" fill="#ffe7ad" opacity=".28"/><circle cx="${sx}" cy="${sy}" r="19" fill="#ffd469"/>` : `<circle cx="${sx}" cy="${sy}" r="30" fill="#fff" opacity=".09"/><g transform="translate(${sx} ${sy})">${moonG(16)}</g>`}
      <text x="${sx+(right?40:-40)}" y="${sy+6}" text-anchor="${right?"start":"end"}" style="font-size:19px;font-weight:600">${lab}</text></svg>`;
    let px = -99, lift = false;
    items.forEach(t => {
      const p = parts(t), x = X(mins(t.time)/60); const w0 = Math.max(32, (p.short || cap(p.rest).slice(0,5)).length*8+14); lift = x - w0/2 < px && !lift; px = Math.max(px, x + w0/2 + 3);
      const b = make(`<button class="mark${t.done?" done":""}${T.t && t.raw===T.t.raw && t.time===T.t.time?" next":""}" style="--c:${colorOf(t)};left:${x}px;top:${hor + (lift ? -20 : 12)}px" title="${esc(t.time+" "+oneLine(t))}">${esc(p.short || cap(p.rest).slice(0,5))}</button>`);
      b.onclick = () => openEditor({task:t}); draggable(b, t); box.appendChild(b);
    });
  });
  return el;
}
