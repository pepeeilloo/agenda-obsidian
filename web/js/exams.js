/* ---------- exámenes: la carrera hasta cada final ---------- */
let examTab = store.get("agenda.exams", "race");
const EXTABS = [["race","Cuánto queda"],["grades","Qué nota necesito"],["avg","Nota media carrera"]];
function renderExams(){
  const W = make(`<div class="exw"><div class="exh"><div class="seg" role="group"></div></div></div>`), S = W.querySelector(".seg");
  EXTABS.forEach(([k,l]) => { const b = make(`<button aria-pressed="${examTab === k}">${l}</button>`); b.onclick = () => { examTab = k; store.set("agenda.exams", k); render(); }; S.appendChild(b); });
  if (examTab !== "grades" && examTab !== "avg" && exams().length) W.firstElementChild.appendChild(make(`<div class="legend dl"><span><i class="dot done"></i>Hecha</span><span><i class="dot"></i>Por hacer</span><span class="tipx">Arrastra un punto para cambiarlo de día</span></div>`));
  W.appendChild(examTab === "grades" ? renderGrades() : examTab === "avg" ? renderAverage() : renderRace()); return W;
}
const PACE = {ok:"vas con margen", tight:"cabe justo", no:"no cabe todo"};
// Una columna por día, de hoy al último examen: cada sesión va dentro de su casilla
function renderRace(){
  const ex = exams(), td = todayISO();
  if (!ex.length) return make(`<div class="empty" style="margin:auto;font-size:16px">No tienes exámenes apuntados. Pulsa «Nueva tarea» y elige el tipo Examen.</div>`);
  const last = ex[ex.length-1].due, N = Math.max(7, daysBetween(td,last)) + 1, days = Array.from({length:N}, (_,i) => addDays(parseISO(td), i));
  const R = make(`<div class="race"><div class="trk" style="--n:${N}"><div class="axis"></div><div class="rows"><div class="dcols"></div></div></div></div>`), A = R.querySelector(".axis"), G = R.querySelector(".rows"), C = R.querySelector(".dcols");
  days.forEach((d,i) => {
    const k = iso(d), first = d.getDate() === 1, month = first || !i && (days[2]||d).getMonth() === d.getMonth(), cls = `${i ? "" : " t"}${d.getDay()%6 ? "" : " we"}${first ? " m1" : ""}`;
    const b = make(`<button class="dy${cls}" data-i="${i}" tabindex="-1" title="${cap(longDate(d))}">${month ? `<small>${MESES[d.getMonth()]}</small>` : ""}<i>${"DLMXJVS"[d.getDay()]}</i><b>${d.getDate()}</b></button>`);
    b.onclick = () => openDay(k); A.appendChild(b); C.appendChild(make(`<div class="${cls}" data-i="${i}" style="grid-column:${i+1}"></div>`));
  });
  allEvents().filter(x => !x.done && x.due >= td && x.start <= last).forEach(x => {
    const a = daysBetween(td, x.start < td ? td : x.start) + 1, b = daysBetween(td, x.due > last ? last : x.due) + 2;
    C.appendChild(make(`<div class="band" style="grid-column:${a}/${b}" title="${esc(plain(x.text))}, ${rangeText(x)}"><span>${esc(plain(x.text))}</span></div>`));
  });
  ex.forEach(e => {
    const left = e.ses.length - e.done, pc = left && e.subject ? pace(e) : null, names = DATA.tests.filter(x => x.subject === e.subject).map(x => x.name), lt = DATA.log.tests.filter(x => names.includes(x.name)).pop();
    const r = make(`<div class="rc" style="--c:${e.color}"><button class="rl" title="${esc(`${cap(longDate(parseISO(e.due)))}${lt ? `. Último test, ${lt.ok} de ${lt.n}` : ""}. Ver sesiones y material`)}"><span class="n">${e.days || "hoy"}</span><span class="tx"><span class="nm">${esc(e.name)}</span><small>${e.ses.length ? `${e.done} de ${e.ses.length}` : "Sin sesiones"}${pc ? `, <em class="${pc.state}" title="Hasta ese día tienes ${plural(pc.room,"hueco","huecos")} y ${plural(pc.need,"sesión pendiente","sesiones pendientes")}, contando los exámenes de antes">${PACE[pc.state]}</em>` : ""}</small></span></button><div class="tr" style="--e:${e.days+1}"></div></div>`);
    r.querySelector(".rl").onclick = () => e.subject ? openSubject(e.subject) : openEditor({task:e.tasks[0]});
    const T = r.querySelector(".tr"), per = {};
    e.ses.filter(t => t.due >= td).forEach(t => (per[t.due] ||= []).push(t));
    for (let i=0;i<=e.days;i++){
      const k = iso(days[i]), L = per[k] || [], cell = make(`<div class="dc" style="grid-column:${i+1}"></div>`);
      if (L.length){
        const S = make(`<div class="dts${L.length > 3 ? " dbl" : ""}" style="--r:${L.length > 3 ? Math.max(3, Math.ceil(L.length/2)) : L.length}"></div>`);
        L.forEach(t => {
          const b = make(`<button class="dot${t.done?" done":""}" title="${esc(`${cap(friendlyDate(k))} ${t.time||""}: ${parts(t).rest}`)}" aria-label="${esc(`${friendlyDate(k)}, ${oneLine(t)}`)}"></button>`);
          b.onclick = () => openEditor({task:t}); draggable(b, t); S.appendChild(b);
        });
        cell.appendChild(S);
      }
      if (i === e.days) cell.appendChild(make(`<div class="flag" title="${esc(e.tasks.map(t => `${t.time||""} ${parts(t).rest}`.trim()).join("\n"))}">${e.tasks[0].time||"Final"}</div>`));
      dropZone(cell, k, t => t.subject === e.subject); T.appendChild(cell);
    }
    G.appendChild(r);
  });
  let on = null;                                        // el día bajo el ratón se ilumina de arriba abajo
  const light = i => { if (i === on) return; on = i; for (const x of [...A.children, ...C.children]) x.classList.toggle("on", i !== undefined && x.dataset.i === i); };
  R.onpointermove = e => { const b = C.getBoundingClientRect(), i = Math.floor((e.clientX - b.left)/b.width*N); light(i >= 0 && i < N && !e.target.closest(".rl") ? String(i) : undefined); };
  R.onpointerleave = () => light(undefined);
  return R;
}
