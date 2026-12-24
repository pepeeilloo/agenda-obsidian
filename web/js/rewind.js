/* ---------- rewind: la semana o el mes, con tus frases ---------- */
const monthKey = d => iso(d).slice(0,7);
// Primer y último día de la semana o el mes que contiene un día
function span7(kind, day){
  const d = parseISO(day);
  if (kind === "month") return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(new Date(d.getFullYear(), d.getMonth()+1, 0))];
  const a = startOfWeek(d); return [iso(a), iso(addDays(a,6))];
}
// Todo lo que pasó entre dos días, los dos incluidos
function recap(a, b){
  const S = studyDays(), within = k => k >= a && k <= b, days = [], per = {}, tests = {ok:0, n:0};
  for (let d = parseISO(a); iso(d) <= b; d = addDays(d,1)){
    const k = iso(d), did = doneOn(k), sub = [...new Set(did.filter(t => isStudy(t) && t.subject).map(t => t.subject))];
    days.push({k, v:S[k]?.v || 0, ses:S[k]?.ses || 0, min:S[k]?.min || 0, sub, other:did.filter(t => !isStudy(t)).length, text:DATA.closings[k]?.text || "", closed:!!DATA.closings[k]});
    did.filter(t => isStudy(t) && t.subject).forEach(t => (per[t.subject] ||= {s:0,m:0}).s++);
  }
  DATA.log.focus.filter(f => f.subject && within(f.date)).forEach(f => (per[f.subject] ||= {s:0,m:0}).m += f.min);
  [...DATA.log.tests, ...DATA.log.mix].filter(t => within(t.date)).forEach(t => { tests.ok += t.ok; tests.n += t.n; });
  const add = f => days.reduce((s,x) => s + x[f], 0), on = days.filter(x => x.v > 0);
  return {days, tests, ses:add("ses"), min:add("min"), studied:on.length, phrases:days.filter(x => x.text).length, best:on.sort((x,y) => y.v - x.v)[0] || null,
    subjects:Object.entries(per).map(([k,x]) => ({k, ...x, v:Math.max(x.s, x.m/FOCUS_MIN)})).sort((x,y) => y.v - x.v)};
}
// Texto de la nota de resúmenes: párrafos, listas y negritas
const prose = t => t.split(/\n\s*\n/).map(p => { const L = p.split("\n").filter(l => l.trim()), f = s => esc(plain(s)).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>"); return !L.length ? "" : L.every(l => /^[-*] /.test(l)) ? `<ul>${L.map(l => `<li>${f(l.slice(2))}</li>`).join("")}</ul>` : /^#+ /.test(L[0]) ? `<h4>${f(L.join(" ").replace(/^#+ /,""))}</h4>` : `<p>${f(L.join(" "))}</p>`; }).join("");

let RW = {kind:"week", day:null};
function openRewind(kind="week", day){
  document.querySelectorAll("dialog[open]").forEach(d => d.close()); RW = {kind, day:day || todayISO()}; drawRewind(true); $("#rewind").showModal();
}
function drawRewind(play=false){
  const {kind, day} = RW, [a,b] = span7(kind, day), td = todayISO(), R = recap(a,b), week = kind === "week", A = parseISO(a), B = parseISO(b), key = week ? a : a.slice(0,7);
  const prevDay = iso(addDays(A,-1)), P = recap(...span7(kind, prevDay)), going = td >= a && td <= b;
  const mark = week ? "agenda.rww" : "agenda.rwm"; if (b < td && key > store.get(mark,"")) store.set(mark, key);   // visto, si ya había acabado
  const title = week ? (A.getMonth() === B.getMonth() ? `Del ${A.getDate()} al ${B.getDate()} de ${MESES[B.getMonth()]}` : `Del ${A.getDate()} de ${MESES[A.getMonth()]} al ${B.getDate()} de ${MESES[B.getMonth()]}`) : `${cap(MESES[A.getMonth()])} de ${A.getFullYear()}`;
  const X = $("#rwIn"), story = DATA.rewinds[key];
  X.className = `rwd ${week ? "wk7" : "mo"}${play ? " play" : ""}`;
  X.innerHTML = `<header><div class="seg"><button type="button" aria-pressed="${week}">Semana</button><button type="button" aria-pressed="${!week}">Mes</button></div><button type="button" class="ib pv" aria-label="Anterior" title="Anterior (←)">${icon("left")}</button><button type="button" class="ib nxt" aria-label="Siguiente" title="Siguiente (→)">${icon("right")}</button><h2>${title}</h2><div class="sp"></div><button type="button" class="btn ghost out">Salir</button></header>
    <div class="days"></div><aside></aside>`;
  const [w,m] = X.querySelectorAll(".seg button"); w.onclick = () => { RW.kind = "week"; drawRewind(true); }; m.onclick = () => { RW.kind = "month"; drawRewind(true); };
  const nx = X.querySelector(".nxt"); nx.disabled = b >= td; nx.onclick = () => stepRewind(1); X.querySelector(".pv").onclick = () => stepRewind(-1); X.querySelector(".out").onclick = () => $("#rewind").close();
  // los días, con su estrella y su frase
  const L = X.querySelector(".days"), show = week ? R.days : R.days.filter(x => x.text || x.v || x.other);
  show.forEach((x,i) => {
    const d = parseISO(x.k), near = n => { const y = show[i+n]; return x.v && y?.v && y.k === iso(addDays(d,n)); }, meta = [x.ses ? `${plural(x.ses,"sesión","sesiones")}${x.sub.length ? `: ${x.sub.map(s => subj(s)?.short || s).join(", ")}` : ""}` : "", x.min ? `${x.min} min` : "", x.other ? plural(x.other,"cosa hecha","cosas hechas") : ""].filter(Boolean).join(". ");
    const r = make(`<div class="rd${x.k === td ? " tdy" : ""}${x.k > td ? " fut" : ""}${near(1) ? " dwn" : ""}${near(-1) ? " upp" : ""}" data-k="${x.k}" style="--i:${show.length-i}"><div class="dn"><b>${d.getDate()}</b><span>${DIAS[d.getDay()]}</span></div><div class="st">${starSVG(STAR_R[level(x.v)], x.v > 0)}</div><div class="tx">${x.text ? `<q>${esc(x.text)}</q>` : ""}${meta ? `<small>${esc(meta)}</small>` : !x.text && x.k <= td ? `<small>Nada apuntado</small>` : ""}</div></div>`);
    L.appendChild(r);
  });
  if (!show.length) L.innerHTML = `<p class="none">${td < a ? "Todavía no ha llegado." : "Este mes no tiene nada apuntado. Al cerrar el día, tu frase aparecerá aquí."}</p>`;
  if (!week && show.length) L.insertAdjacentHTML("beforeend", bouquet(R.days, MESES[A.getMonth()], going));
  // el resumen
  const cmp = (x, y, u) => !y ? "" : x === y ? `igual que ${u}` : `${Math.abs(x-y)} ${x > y ? "más" : "menos"} que ${u}`, u = week ? "la anterior" : "el mes anterior", top = Math.max(1, ...R.subjects.map(s => s.v)), S = X.querySelector("aside");
  S.innerHTML = `${story ? `<div class="story">${prose(story)}</div>` : ""}
    <div class="figs"><div><b>${R.ses}</b><span>${R.ses === 1 ? "sesión" : "sesiones"} de estudio</span><small>${going ? "" : cmp(R.ses, P.ses, u)}</small></div><div><b>${R.studied}</b><span>${R.studied === 1 ? "día" : "días"} con estudio</span><small>${R.best && R.studied > 1 ? `El mejor, ${week ? DIAS[parseISO(R.best.k).getDay()] : `el ${parseISO(R.best.k).getDate()}`}` : ""}</small></div>
      <div><b>${R.min}</b><span>min con temporizador</span><small>${going ? "" : cmp(R.min, P.min, u)}</small></div><div><b>${R.tests.n ? `${Math.round(100*R.tests.ok/R.tests.n)} %` : "–"}</b><span>de acierto en los test</span><small>${R.tests.n ? `${R.tests.ok} de ${R.tests.n} preguntas` : "Ninguno hecho"}</small></div></div>
    ${week ? "" : `<div class="mini">${"LMXJVSD".split("").map(l => `<i>${l}</i>`).join("")}${"<span></span>".repeat((A.getDay()+6)%7)}${R.days.map(x => `<button type="button" data-k="${x.k}" ${x.k > td ? "disabled" : ""} title="${esc(cap(longDate(parseISO(x.k))))}${x.text ? `: ${esc(x.text)}` : ""}">${starSVG(STAR_R[level(x.v)], x.v > 0)}</button>`).join("")}</div>`}
    ${R.subjects.length ? `<div class="hbars">${R.subjects.slice(0, week ? 7 : 5).map(s => `<button type="button" data-id="${s.k}"><span>${esc(subj(s.k)?.short || s.k)}</span><i style="width:${s.v/top*100}%;--c:${COLORS[s.k]}"></i><b>${Math.max(1,Math.round(s.v))}</b></button>`).join("")}</div>` : ""}`;
  S.querySelectorAll("[data-id]").forEach(x => x.onclick = () => openSubject(x.dataset.id));
  S.querySelectorAll("[data-k]").forEach(x => x.onclick = () => { const r = L.querySelector(`[data-k="${x.dataset.k}"]`); L.querySelectorAll(".hit").forEach(y => y.classList.remove("hit")); if (r){ r.classList.add("hit"); r.scrollIntoView({block:"center", behavior:"smooth"}); } });
}
function stepRewind(n){
  const [a,b] = span7(RW.kind, RW.day), d = iso(addDays(parseISO(n > 0 ? b : a), n)); if (n > 0 && d > todayISO()) return;
  RW.day = d; drawRewind(true);
}
$("#rewind").addEventListener("keydown", e => { if (e.key === "ArrowLeft") stepRewind(-1); else if (e.key === "ArrowRight") stepRewind(1); });
// Los lunes y martes, y al empezar el mes, el último rewind espera en Hoy hasta que lo ves
function freshRewind(){
  const d = new Date(), n = (d.getDay()+6)%7;
  const has = (kind, day) => { const R = recap(...span7(kind, day)); return R.phrases > 0; };
  const m = iso(new Date(d.getFullYear(), d.getMonth(), 0)), w = iso(addDays(startOfWeek(d), -1));
  if (d.getDate() <= 3 && store.get("agenda.rwm","") < m.slice(0,7) && has("month", m)) return {kind:"month", day:m, label:`Rewind de ${MESES[parseISO(m).getMonth()]}`};
  if (n <= 1 && store.get("agenda.rww","") < span7("week", w)[0] && has("week", w)) return {kind:"week", day:w, label:"Rewind de la semana"};
  return null;
}
