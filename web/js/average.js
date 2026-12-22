/* ---------- nota media de la carrera ---------- */
// Como en el expediente (R.D. 1125/2003): media ponderada por créditos, solo con las aprobadas
const passed = r => r.value !== null && r.value >= PASS;
const creditsOf = L => L.reduce((a,r) => a + r.credits, 0);
const mean = L => { const c = creditsOf(L); return c ? L.reduce((a,r) => a + r.credits*r.value, 0)/c : null; };
// Media que hace falta en lo que queda para acabar la carrera con un `goal`
function restNeeded(L, total, goal){
  const c = creditsOf(L), left = total - c, sum = L.reduce((a,r) => a + r.credits*r.value, 0);
  return left > 0 ? {left, need: (goal*total - sum)/left, max: (sum + 10*left)/total, min: (sum + PASS*left)/total} : {left:0};
}
const wordFor = v => v < 5 ? "Suspenso" : v < 7 ? "Aprobado" : v < 9 ? "Notable" : "Sobresaliente";
const schoolYear = (d = new Date()) => { const y = d.getFullYear() - (d.getMonth() < 8 ? 1 : 0); return `${y}/${String(y+1).slice(2)}`; };
const sameName = (a,b) => flat(a).trim() === flat(b).trim();
// Lo que cursas ahora: tus asignaturas de la Agenda sin aprobar y las del expediente que siguen sin nota
function studying(){
  const R = DATA.transcript.rows, open = R.filter(r => r.value === null);
  return [...DATA.subjects.filter(s => !R.some(r => passed(r) && sameName(r.name, s.name))).map(s => ({id:s.id, name:s.name, color:s.color, credits: open.find(r => sameName(r.name, s.name))?.credits || 6})),
    ...open.filter(r => !DATA.subjects.some(s => sameName(r.name, s.name))).map(r => ({id:"", name:r.name, color:"var(--muted)", credits:r.credits}))];
}
// Con qué nota acabaría: lo que ya tiene y un 5 en todo lo que falta
function likely(s){
  const g = DATA.grades.find(x => x.subject === s.id); if (!g) return PASS;
  const x = gradeInfo(g, PASS); return Math.max(PASS, Math.floor((x.got + x.sup + x.may + PASS*x.fin/100)*10 + 1e-9)/10);
}
// Qué hay que sacar en el final para acabar con un `end`
function finalFor(g, end){
  const x = gradeInfo(g, guess); if (!x.fin) return null;
  return Math.ceil(Math.max((end - x.got - x.sup - x.may)/(x.fin/100), g.min, 0)*10 - 1e-9)/10;
}
let IFS = {}; try { IFS = JSON.parse(store.get("agenda.ifs", "{}")) || {}; } catch {}
let goal = +store.get("agenda.goal", 7) || 7;
function renderAverage(){
  const {rows, total} = DATA.transcript, ok = rows.filter(passed), m = mean(ok), now = studying(), order = exams().map(e => e.subject);
  now.sort((a,b) => (order.indexOf(a.id)+99)%99 - (order.indexOf(b.id)+99)%99);
  if (!rows.length){
    const E = make(`<div class="empty" style="margin:auto;font-size:16px;text-align:center"><p>Añade las asignaturas que ya tienes aprobadas y te calculo la media, como en tu expediente.</p><button class="btn primary">Añadir mis notas</button></div>`);
    E.querySelector("button").onclick = () => openTranscript(); return E;
  }
  const V = make(`<div class="avg"><section class="avl"><div class="avh"><b class="bigm" title="${m === null ? "" : num(m,4)}">${m === null ? "–" : m.toFixed(2).replace(".",",")}</b><div><h3>Nota media</h3><span>${plural(ok.length,"asignatura aprobada","asignaturas aprobadas")}</span></div><div class="sp"></div><button class="btn">${icon("edit")}Cambiar notas</button></div>
      <div class="avt"></div></section>
    <section class="avr"><div class="avh"><b class="bigm alt"></b><div><h3>Si acabo así las de ahora</h3><span class="dif"></span></div><div class="sp"></div><button class="lk" title="Volver a lo que ya llevas y un 5 en lo que falta">Quitar mis cambios</button></div>
      <div class="avt avs"></div>
      <div class="goal"><label>Para acabar la carrera con un <b></b><input type="range" min="5" max="10" step="0.1" aria-label="Media que quiero al acabar la carrera"></label><p></p></div></section>
    <div class="crd"><div class="crb" role="img"><i class="a"></i><i class="b"></i></div><span></span></div></div>`);
  V.querySelector(".avh .btn").onclick = () => openTranscript();
  const L = V.querySelector(".avt");
  [...rows].filter(r => r.value !== null).sort((a,b) => passed(b)-passed(a) || b.value-a.value).forEach(r => L.appendChild(make(`<div class="ar${passed(r) ? "" : " off"}" title="${esc(`${r.name}: ${num(r.value,2)}, ${num(r.credits)} créditos${r.year ? `, ${r.year}` : ""}`)}"><span class="nm">${esc(r.name)}</span><span class="ab"><i style="width:${r.value*10}%"></i>${m === null ? "" : `<u style="left:${m*10}%"></u>`}</span><b>${num(r.value)}</b><small>${passed(r) ? wordFor(r.value) : "No cuenta"}</small></div>`)));
  const S = V.querySelector(".avs"), valueOf = s => IFS[s.id || s.name] ?? likely(s);
  const say = (s,v) => {
    const g = DATA.grades.find(x => x.subject === s.id); if (v < PASS) return "Suspensa, no cuenta"; if (!g) return `${num(s.credits)} créditos`;
    const f = finalFor(g, v); if (f === null) return "Ya tienes todas las partes";
    return f > 10 ? `<em>Ni con un 10 en el final</em>` : `En el final, un <b>${num(f)}</b>`;
  };
  const draw = () => {
    const sim = [...ok, ...now.map(s => ({credits:s.credits, value:valueOf(s)})).filter(passed)], k = mean(sim), d = k !== null && m !== null ? Math.round(k*100)/100 - Math.round(m*100)/100 : 0;
    V.querySelector(".avr .lk").hidden = !now.some(s => (s.id || s.name) in IFS);
    V.querySelector(".alt").textContent = k === null ? "–" : k.toFixed(2).replace(".",",");
    V.querySelector(".dif").textContent = Math.abs(d) < .005 ? "Se queda igual" : `${d > 0 ? "Sube" : "Baja"} ${Math.abs(d).toFixed(2).replace(".",",")}`;
    const c0 = creditsOf(ok), c1 = creditsOf(sim) - c0, B = V.querySelector(".crb");
    B.children[0].style.width = c0/total*100 + "%"; B.children[1].style.width = c1/total*100 + "%"; B.setAttribute("aria-label", `${num(c0)} créditos aprobados de ${num(total)}`);
    V.querySelector(".crd span").innerHTML = `<b>${num(c0)}</b> de ${num(total)} créditos aprobados${c1 ? `, y <b>${num(c0+c1)}</b> si acabas así las de ahora` : ""}`;
    const n = restNeeded(ok, total, goal), P = V.querySelector(".goal p"); V.querySelector(".goal label b").textContent = num(goal);
    P.innerHTML = !n.left ? "Ya tienes todos los créditos." : n.need > 10 ? `Ya no se puede: como mucho, un ${num(n.max,2)}.` : n.need <= PASS ? `Te llega con aprobar lo que queda: ya saldría un ${num(n.min,2)}.` : `Necesitas un <b>${num(n.need,2)}</b> de media en los ${num(n.left)} créditos que te quedan.`;
  };
  now.forEach(s => {
    const v = valueOf(s), r = make(`<div class="ar" style="--c:${s.color}"><span class="nm">${esc(s.name)}</span><input type="range" min="0" max="10" step="0.1" value="${v}" aria-label="Nota con la que acabo ${esc(s.name)}"><b>${num(v)}</b><small>${say(s,v)}</small><button class="ib" title="Ya tengo la nota: pasarla al expediente" aria-label="Pasar ${esc(s.name)} al expediente">${icon("check")}</button></div>`);
    r.querySelector("input").oninput = e => { const x = +e.target.value; IFS[s.id || s.name] = x; store.set("agenda.ifs", JSON.stringify(IFS)); r.children[2].textContent = num(x); r.querySelector("small").innerHTML = say(s,x); draw(); };
    r.querySelector("button").onclick = () => openTranscript(s); S.appendChild(r);
  });
  if (!now.length) S.appendChild(make(`<div class="empty">No tienes asignaturas en marcha.</div>`));
  V.querySelector(".avr .lk").onclick = () => { IFS = {}; store.del("agenda.ifs"); render(); };
  const I = V.querySelector(".goal input"); I.value = goal; I.oninput = () => { goal = +I.value; store.set("agenda.goal", goal); draw(); };
  draw(); return V;
}
// Editar el expediente. Con una asignatura, añade o completa su fila
function openTranscript(s){
  const X = {total: DATA.transcript.total, rows: DATA.transcript.rows.map(r => ({...r}))}, blank = () => ({name:"", year:schoolYear(), credits:6, value:null});
  let at = -1;
  if (s){ at = X.rows.findIndex(r => r.value === null && sameName(r.name, s.name)); if (at < 0) at = X.rows.push({...blank(), name:s.name, credits:s.credits}) - 1; }
  else if (!X.rows.length) X.rows.push(blank());
  const D = openAny("Mis notas de la carrera", `<div class="tscr"><table class="gt"><thead><tr><th>Asignatura</th><th>Curso</th><th>Créditos</th><th>Nota</th><th></th></tr></thead><tbody></tbody></table></div>
    <div class="ga"><button type="button" class="lk add">Añadir otra asignatura</button><div class="sp"></div><label>Créditos de la carrera <input class="n" inputmode="decimal" value="${num(X.total)}"></label></div>
    <p class="tip">Las suspensas y las que dejes sin nota no cuentan en la media.</p>${footer("Guardar", `<span class="note"></span>`)}`, "wide"), T = D.querySelector("tbody");
  const check = () => { const n = X.rows.filter(r => r.name.trim()), bad = n.find(r => !(r.credits > 0) || r.value !== null && !(r.value >= 0 && r.value <= 10)), m = mean(n.filter(passed)); D.querySelector(".note").textContent = bad ? `Revisa ${bad.name}: la nota va de 0 a 10 y los créditos, más de 0.` : m === null ? "" : `Media: ${num(m,4)}`; D.querySelector(".ok").disabled = !!bad || !(X.total > 0); };
  const draw = () => { T.replaceChildren(...X.rows.map((r,i) => {
    const t = make(`<table><tbody><tr><td><input value="${esc(r.name)}" aria-label="Asignatura"></td><td><input class="n" value="${esc(r.year)}" placeholder="2025/26" aria-label="Curso"></td><td><input class="n" inputmode="decimal" value="${String(r.credits).replace(".",",")}" aria-label="Créditos"></td><td><input class="n" inputmode="decimal" value="${r.value === null ? "" : String(r.value).replace(".",",")}" placeholder="falta" aria-label="Nota sobre 10"></td><td><button type="button" class="ib" aria-label="Quitar">${icon("x")}</button></td></tr></tbody></table>`).querySelector("tr"), [a,b,c,d] = t.querySelectorAll("input");
    a.oninput = () => { r.name = a.value; check(); }; b.oninput = () => r.year = b.value; c.oninput = () => { r.credits = readNum(c.value) || 0; check(); }; d.oninput = () => { r.value = readNum(d.value); check(); };
    t.querySelector("button").onclick = () => { X.rows.splice(i,1); draw(); }; return t;
  })); check(); };
  draw(); if (at >= 0){ const n = T.rows[at].querySelectorAll("input")[3]; n.scrollIntoView({block:"nearest"}); n.focus(); }
  D.querySelector(".add").onclick = () => { X.rows.push(blank()); draw(); const n = T.rows[T.rows.length-1].querySelector("input"); n.scrollIntoView({block:"nearest"}); n.focus(); };
  D.querySelector(".ga .n").oninput = e => { X.total = readNum(e.target.value) || 0; check(); };
  D.querySelector(".no").onclick = () => $("#any").close();
  D.querySelector(".ok").onclick = async () => { if (await act("/api/transcript", X, "Notas guardadas")) $("#any").close(); };
}
