/* ---------- qué nota necesito ---------- */
const PASS = 5;
const num = (v, d=1) => v.toFixed(d).replace(".", ",").replace(/,0+$/, "");
// got: puntos seguros; sup: supuestos con «~»; pend: peso sin nota; fin: peso del final
function gradeInfo(g, guess){
  let got = 0, sup = 0, pend = 0, fin = 0;
  for (const r of g.rows){
    if (r.value !== null) r.est ? sup += r.value*r.weight/100 : got += r.value*r.weight/100;
    else if (r.final) fin += r.weight; else pend += r.weight;
  }
  const may = guess*pend/100, raw = fin ? (PASS - got - sup - may)/(fin/100) : 0, need = Math.max(raw, g.min, 0);
  return {got, sup, may, pend, fin, need: Math.ceil(need*10 - 1e-9)/10, onlyMin: raw <= g.min, out: need > 10, max: got + sup + may + fin/10};
}
let guess = 5;
function renderGrades(){
  const order = exams().map(e => e.subject), G = [...DATA.grades].sort((a,b) => (order.indexOf(a.subject)+99)%99 - (order.indexOf(b.subject)+99)%99), missing = DATA.subjects.filter(s => !G.some(g => g.subject === s.id));
  const V = make(`<div class="grades"><div class="gh"><label>Si en lo que falta por saber saco un <b>${num(guess)}</b><input type="range" min="0" max="10" step="0.5" value="${guess}" aria-label="Nota supuesta en lo pendiente"></label><div class="legend"><span><i class="a"></i>Seguro</span><span><i class="b"></i>Supuesto</span><span><i class="c"></i>Lo que pones en el final</span></div><div class="sp"></div></div><div class="gl"></div></div>`), L = V.querySelector(".gl");
  if (missing.length){ const s = make(`<select aria-label="Añadir asignatura"><option value="">Añadir una asignatura</option>${missing.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>`); s.onchange = () => s.value && openGrades(s.value); V.querySelector(".gh").appendChild(s); }
  const draw = () => {
    V.querySelector("label b").textContent = num(guess);
    L.replaceChildren(...G.map(g => {
      const s = subj(g.subject), x = gradeInfo(g, guess), e = exams().find(e => e.subject === g.subject), use = x.out ? x.fin/10 : x.need*x.fin/100;
      const say = !x.fin ? `Acabas con un ${num(x.got + x.sup + x.may, 2)}` : x.out ? "No llega ni con un 10" : x.onlyMin ? (g.min ? "Basta el mínimo del final" : "Ya está aprobada") : "En el final, para aprobar";
      const b = make(`<button class="gr toned" style="--c:${s.color}" title="Ver y cambiar las notas de ${esc(s.name)}"><span class="nm"><b>${esc(s.name)}</b><small>${e ? (e.days ? `quedan ${plural(e.days,"día","días")}` : "es hoy") : "sin examen puesto"}${x.pend ? `, falta por saber un ${num(x.pend)} %` : ""}</small></span>
        <span class="gb" role="img" aria-label="Llevas ${num(x.got,2)} puntos seguros y ${num(x.sup + x.may,2)} supuestos; el final vale ${num(x.fin/10,1)}"><i class="a" style="width:${x.got*10}%"></i><i class="b" style="width:${(x.sup+x.may)*10}%"></i><i class="c" style="width:${use*10}%"></i><u title="Aprobado"></u></span>
        <span class="sf">${num(x.got + x.sup + x.may, 2)} puntos</span><span class="nd${x.out ? " no" : ""}"><b>${!x.fin ? num(x.got + x.sup + x.may) : x.out ? "+10" : num(x.need)}</b><small>${say}</small></span></button>`);
      b.onclick = () => openGrades(g.subject); return b;
    }));
    if (!G.length) L.appendChild(make(`<div class="empty" style="font-size:16px">Apunta lo que vale cada parte y lo que llevas, y te digo qué necesitas en cada final. Empieza con «Añadir una asignatura».</div>`));
  };
  V.querySelector("input").oninput = e => { guess = +e.target.value; draw(); }; draw(); return V;
}
// Aprobada con todas las notas puestas, aunque alguna parte saliera mal
function risen(g){ const x = gradeInfo({rows:g.rows, min:g.min || 0}, 0), all = g.rows.length && g.rows.every(r => r.value !== null && !r.est); return !!all && x.got >= PASS && g.rows.every(r => !r.final || r.value >= (g.min || 0)) && g.rows.some(r => r.value < PASS); }
let GE = null;
function openGrades(id){
  const g = DATA.grades.find(x => x.subject === id);
  GE = {id, min: g ? g.min : 0, what: 5, rows: g ? g.rows.map(r => ({...r})) : [{part:"Examen final", weight:60, value:null, est:false, final:true}, {part:"", weight:40, value:null, est:false, final:false}]};
  renderGE(); if (!$("#gradesDlg").open) $("#gradesDlg").showModal();
}
const readNum = v => { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? null : n; };
function renderGE(){
  const D = $("#gradesIn"), s = subj(GE.id);
  D.innerHTML = `<h2>Notas de ${esc(s.name)}<button type="button" class="btn ghost round x" aria-label="Cerrar">${icon("x")}</button></h2>
    <table class="gt"><thead><tr><th>Parte</th><th>Vale</th><th>Nota</th><th>Supuesta</th><th>Es el final</th><th></th></tr></thead><tbody></tbody></table>
    <div class="ga"><button type="button" class="lk" id="gAdd">Añadir otra parte</button><div class="sp"></div><label>Mínimo en el final <input class="n" id="gMin" inputmode="decimal" value="${GE.min ? num(GE.min,2) : ""}" placeholder="no hay"></label></div>
    <div class="sim"><label>Si saco un <b></b> en el final<input type="range" min="0" max="10" step="0.1" value="${GE.what}" aria-label="Nota supuesta en el final"></label><p></p></div>
    <div class="foot"><span class="note"></span><div class="sp"></div><button type="button" class="btn ghost" id="gNo">Cancelar</button><button type="button" class="btn primary" id="gOk">Guardar</button></div>`;
  const T = D.querySelector("tbody"), calc = () => {
    const sum = GE.rows.reduce((a,r) => a + (r.weight || 0), 0), x = gradeInfo({rows:GE.rows, min:GE.min || 0}, guess), end = x.got + x.sup + x.may + GE.what*x.fin/100, low = x.fin && GE.what < (GE.min || 0);
    D.querySelector(".sim b").textContent = num(GE.what); D.querySelector(".sim").hidden = !x.fin;
    D.querySelector(".sim p").innerHTML = `Acabas con un <b>${num(end,2)}</b>. ${low ? "Pero no llegas al mínimo del final." : end >= PASS ? "Aprobada." : "No llega."}${x.pend ? ` Cuento un ${num(guess)} en lo que falta por saber.` : ""}`;
    D.querySelector(".note").textContent = Math.abs(sum - 100) > .5 ? `Los pesos suman ${num(sum,2)} y tienen que sumar 100.` : ""; $("#gOk").disabled = Math.abs(sum - 100) > .5;
  };
  GE.rows.forEach((r,i) => {
    const t = make(`<table><tbody><tr><td><input value="${esc(r.part)}" placeholder="Parcial, prácticas…" aria-label="Parte"></td><td><input class="n" inputmode="decimal" value="${r.weight ? num(r.weight,2) : ""}" aria-label="Peso en %"> %</td><td><input class="n" inputmode="decimal" value="${r.value === null ? "" : num(r.value,3)}" placeholder="pend." aria-label="Nota sobre 10"></td><td><input type="checkbox"${r.est ? " checked" : ""} aria-label="Es una suposición"></td><td><input type="checkbox"${r.final ? " checked" : ""} aria-label="Es el examen final"></td><td><button type="button" class="ib" aria-label="Quitar">${icon("x")}</button></td></tr></tbody></table>`).querySelector("tr"), [a,b,c,d,e] = t.querySelectorAll("input");
    a.oninput = () => r.part = a.value; b.oninput = () => { r.weight = readNum(b.value) || 0; calc(); }; c.oninput = () => { r.value = readNum(c.value); calc(); }; d.onchange = () => { r.est = d.checked; calc(); }; e.onchange = () => { r.final = e.checked; calc(); };
    t.querySelector("button").onclick = () => { GE.rows.splice(i,1); renderGE(); }; T.appendChild(t);
  });
  $("#gAdd").onclick = () => { GE.rows.push({part:"", weight:0, value:null, est:false, final:false}); renderGE(); T.closest("table").querySelector("tr:last-child input"); };
  $("#gMin").oninput = e => { GE.min = readNum(e.target.value) || 0; calc(); };
  D.querySelector(".sim input").oninput = e => { GE.what = +e.target.value; calc(); };
  D.querySelector(".x").onclick = $("#gNo").onclick = () => $("#gradesDlg").close();
  $("#gOk").onclick = async () => { const old = DATA.grades.find(x => x.subject === GE.id), mud = risen(GE) && !(old && risen(old)); if (await act("/api/grades", {subject:GE.id, min:GE.min || 0, rows:GE.rows}, mud ? `Asignatura aprobada. ${MUD}` : "Notas guardadas")) $("#gradesDlg").close(); };
  calc();
}
