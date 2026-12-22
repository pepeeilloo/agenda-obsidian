/* ---------- semana ---------- */
const allEvents = () => DATA.tasks.filter(isEvent).sort((a,b) => a.start.localeCompare(b.start) || spanDays(b) - spanDays(a));
async function openNote(day){
  const f = DATA.dailies[day];
  if (f) { location.href = obsidianURL(f); return; }
  try { const r = await api("/api/daily", {date:day}); location.href = obsidianURL(r.file); load(); } catch(err){ toast(err.message,false); }
}
function noteBtn(day){
  const has = !!DATA.dailies[day], b = make(`<button class="nt${has?" has":""}" title="${has?"Abrir":"Crear"} la nota diaria en Obsidian" aria-label="Nota diaria">${icon("note")}</button>`);
  b.onclick = e => { e.stopPropagation(); openNote(day); }; return b;
}
function renderWeek(){
  const start = startOfWeek(cursor), end = addDays(start,6), t = todayISO(), ws = iso(start), we = iso(end);
  $("#calTitle").textContent = start.getMonth() === end.getMonth() ? `${start.getDate()} al ${end.getDate()} de ${MESES[end.getMonth()]}` : `${start.getDate()} ${MESES[start.getMonth()].slice(0,3)} al ${end.getDate()} ${MESES[end.getMonth()].slice(0,3)}`;
  $("#goToday").hidden = ws === iso(startOfWeek(new Date()));
  const f = document.createDocumentFragment(), by = tasksByDay(ws,we), evs = allEvents().filter(x => x.start <= we && x.due >= ws);
  if (evs.length){
    const lane = make(`<div class="lane"></div>`);
    evs.forEach(x => {
      const s = x.start < ws ? ws : x.start, e = x.due > we ? we : x.due;
      const b = make(`<div class="bar${x.start<ws?" cl":""}${x.due>we?" cr":""}" style="--c:${colorOf(x)};grid-column:${daysBetween(ws,s)+1} / span ${daysBetween(s,e)+1}" title="${esc(plain(x.text))}, ${rangeText(x)}">${esc(plain(x.text))}<span>${rangeText(x)}</span></div>`);
      b.onclick = () => openEditor({task:x}); draggable(b,x); lane.appendChild(b);
    });
    f.appendChild(lane);
  }
  const most = Math.max(0, ...Array.from({length:7}, (_,i) => (by[iso(addDays(start,i))]||[]).length)), W = make(`<div class="week${most<4?" roomy":""}"></div>`);
  const space = $("#view").clientHeight - 14 - 42 - 30 - evs.length*31;   // líneas por tarjeta según lo que cabe
  for (let i=0;i<7;i++){
    const d = addDays(start,i), k = iso(d), items = by[k]||[], n = items.length;
    const col = make(`<div class="col${k===t?" today":""}${k<t?" past":""}"><div class="ch"><b>${d.getDate()}</b><span>${DIAS[d.getDay()]}</span></div><div class="cards" style="--lines:${n ? Math.max(1, Math.min(6, Math.floor((space/n - 20)/17.5) - 1)) : 5}"></div></div>`);
    col.querySelector(".ch").appendChild(noteBtn(k));
    const box = col.querySelector(".cards"); let prev = null;
    items.forEach(x => {
      const p = parts(x), gap = prev && prev < "14:00" && (x.time||"99") >= "14:00"; prev = x.time || "99";
      const c = make(`<div class="card${isExam(x)?" big":""}${x.done?" done":""}${x.ghost?" ghost":""}${gap?" gap":""}" style="--c:${colorOf(x)}" title="${esc(oneLine(x))}">${x.time||p.name ? `<div class="h">${x.time?`<i>${x.time}</i>`:""}<em>${esc(p.name)}</em></div>`:""}<div class="d">${esc(p.rest)}</div>${x.subs?.length ? `<small class="st">${steps(x)}</small>` : ""}</div>`);
      c.onclick = e => { e.stopPropagation(); openEditor({task:x}); }; draggable(c,x); box.appendChild(c);
    });
    const add = make(`<button class="plus">Añadir</button>`); add.onclick = e => { e.stopPropagation(); openEditor({due:k}); }; box.appendChild(add);
    col.onclick = () => openEditor({due:k}); dropZone(col,k); W.appendChild(col);
  }
  f.appendChild(W); return f;
}

/* ---------- mes ---------- */
function renderMonth(){
  const y = cursor.getFullYear(), mo = cursor.getMonth(), t = todayISO(), now = new Date();
  $("#calTitle").textContent = `${cap(MESES[mo])} ${y}`; $("#goToday").hidden = y === now.getFullYear() && mo === now.getMonth();
  const first = new Date(y,mo,1), start = startOfWeek(first), weeks = Math.ceil((((first.getDay()+6)%7) + new Date(y,mo+1,0).getDate())/7);
  const by = tasksByDay(iso(start), iso(addDays(start,weeks*7))), f = document.createDocumentFragment();
  f.appendChild(make(`<div class="dows">${["lunes","martes","miércoles","jueves","viernes","sábado","domingo"].map(x=>`<div>${x}</div>`).join("")}</div>`));
  const G = make(`<div class="month" style="grid-template-rows:repeat(${weeks},minmax(0,1fr))"></div>`);
  const rowH = ($("#view").clientHeight - 14 - 24 - 5*(weeks-1))/weeks, room = Math.max(2, Math.floor((rowH - 30)/20));
  for (let i=0;i<weeks*7;i++){
    const d = addDays(start,i), k = iso(d), items = by[k]||[];
    const cell = make(`<div class="cell${d.getMonth()!==mo?" other":""}${k===t?" today":""}" title="Ver todo lo de este día"><div class="n">${d.getDate()}</div><div class="chips"></div></div>`), box = cell.querySelector(".chips");
    cell.querySelector(".n").appendChild(noteBtn(k));
    const evs = allEvents().filter(x => x.start <= k && k <= x.due);
    evs.forEach(x => {
      const c = make(`<div class="chip rg${k===x.start?" a":""}${k===x.due?" z":""}" style="--c:${colorOf(x)}" title="${esc(plain(x.text))}, ${rangeText(x)}">${k===x.start||i%7===0||d.getDate()===1 ? esc(plain(x.text)) : ""}</div>`);
      c.onclick = e => { e.stopPropagation(); openEditor({task:x}); }; draggable(c,x); box.appendChild(c);
    });
    const main = items.filter(x => !isStudy(x)).sort((a,b) => isExam(b)-isExam(a)), study = items.filter(isStudy);
    const lines = room - evs.length - (study.length ? (study.length > 4 ? 2 : 1) : 0), show = main.length > lines ? main.slice(0, Math.max(0,lines-1)) : main;
    show.forEach(x => {
      const p = parts(x), c = make(`<div class="chip${isExam(x)?" big":""}${x.done?" done":""}" style="--c:${colorOf(x)}" title="${esc((x.time||"")+" "+oneLine(x))}">${esc(isExam(x) && p.name ? `${x.time||""} ${p.short}${/(teór|práct)/i.test(p.rest) ? " "+p.rest.split(" ").pop() : " examen"}` : `${x.time||""} ${oneLine(x)}`)}</div>`);
      c.onclick = e => { e.stopPropagation(); openEditor({task:x}); }; draggable(c,x); box.appendChild(c);
    });
    if (main.length > show.length) box.appendChild(make(`<div class="lk" style="font-size:12px;line-height:18px">y ${main.length-show.length} más</div>`));
    if (study.length){
      const S = make(`<div class="subs"></div>`);
      study.forEach(x => { const s = make(`<i class="${x.done?"done":""}" style="--c:${colorOf(x)}" title="${esc((x.time||"")+" "+oneLine(x))}">${esc(parts(x).short || "Estudio")}</i>`); draggable(s,x); S.appendChild(s); });
      box.appendChild(S);
    }
    cell.onclick = () => openDay(k); dropZone(cell,k); G.appendChild(cell);
  }
  f.appendChild(G); return f;
}
