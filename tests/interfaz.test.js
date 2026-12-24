// Pruebas de lo que calcula la interfaz: el planificador, el lenguaje natural y las repeticiones.
// Se ejecutan con:  node --test tests/interfaz.test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const js = f => fs.readFileSync(path.join(__dirname, "..", "web", "js", f), "utf8");
const planner = require("../web/js/plan.js");

const RULES = {morning:["10:30","11:25"], afternoon:["17:00"], max:2, trip_max:1, weekend:true, days:{}};
const ctx = o => ({today:"2030-03-04", now:9*60, block:50, busy:{}, trips:[], exams:new Set(), blocked:new Set(), ...o});
const ses = (id, due, deadline, o={}) => ({id, due, time:"10:30", deadline, ...o});
const where = r => r.moves.map(m => `${m.id} ${m.to.due} ${m.to.time}`);

test("recoloca lo atrasado en el primer hueco razonable", () => {
  const r = planner.solve([ses("a","2030-03-01","2030-03-20")], [], RULES, ctx());
  assert.deepEqual(where(r), ["a 2030-03-04 10:30"]);
});
test("nunca pone una sesión el día del examen ni después", () => {
  const late = Array.from({length:12}, (_,i) => ses("s"+i, "2030-03-01", "2030-03-08")), r = planner.solve(late, [], RULES, ctx({exams:new Set(["2030-03-08"])}));
  assert.ok(r.moves.every(m => m.to.due < "2030-03-08"));
  assert.equal(r.moves.length, 8); assert.equal(r.left.length, 4);          // 4 días de 2 sesiones
});
test("respeta horas ocupadas, viajes y días bloqueados", () => {
  const r = planner.solve([ses("a","2030-03-01",null), ses("b","2030-03-01",null), ses("c","2030-03-01",null)], [], RULES,
    ctx({busy:{"2030-03-04":["10:00"]}, trips:[{start:"2030-03-05", due:"2030-03-06"}], blocked:new Set(["2030-03-07"])}));
  assert.ok(!r.moves.some(m => m.to.due === "2030-03-07"));
  assert.ok(!r.moves.some(m => m.to.due === "2030-03-04" && m.to.time === "10:30"));
  assert.ok(r.moves.filter(m => m.to.due === "2030-03-05").length <= 1);
});
test("no pisa dos sesiones a la misma hora", () => {
  const late = Array.from({length:10}, (_,i) => ses("s"+i, "2030-03-01", null)), rest = [ses("x","2030-03-05",null)], r = planner.solve(late, rest, RULES, ctx());
  const all = [...r.moves.map(m => m.to.due+m.to.time), "2030-03-0510:30"]; assert.equal(new Set(all).size, all.length);
});
test("si no cabe, reordena lo demás por fecha de examen", () => {
  const rest = [ses("r1","2030-03-04","2030-03-20",{time:"10:30"}), ses("r2","2030-03-04","2030-03-20",{time:"11:25"})];
  const r = planner.solve([ses("urge","2030-03-01","2030-03-05")], rest, RULES, ctx());
  assert.equal(r.left.length, 0); assert.equal(r.moves.find(m => m.id === "urge").to.due, "2030-03-04");
  assert.ok(r.moves.some(m => m.id === "r1" || m.id === "r2"));
});
test("lo fijado no se mueve", () => {
  const rest = [ses("f1","2030-03-04","2030-03-20",{pinned:true}), ses("f2","2030-03-04","2030-03-20",{time:"11:25", pinned:true})];
  const r = planner.solve([ses("urge","2030-03-01","2030-03-05")], rest, RULES, ctx());
  assert.equal(r.left.length, 1); assert.equal(r.moves.length, 0);
});
test("huecos que quedan y un hueco más al día", () => {
  assert.equal(planner.room("2030-03-07", RULES, ctx()), 6);
  assert.equal(planner.room("2030-03-07", RULES, ctx(), {"2030-03-05":4}), 8);
  const w = planner.wider(RULES, 50); assert.equal(w.max, 3); assert.deepEqual(w.afternoon, ["17:00","17:55"]);
});

// Carga el resto en un navegador de mentira: solo interesan las funciones que calculan
const el = () => new Proxy(function(){}, {get:(t,k) => k === "length" ? 0 : k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function*(){} : el(), set:() => true, apply:() => el(), has:() => true});
const box = vm.createContext({document:el(), window:el(), localStorage:el(), HTMLDialogElement:{prototype:{}}, console, setTimeout, clearTimeout, navigator:{}, location:{}, matchMedia:() => ({matches:false})});
vm.runInContext(js("core.js") + js("editor.js") + ";globalThis.API = {parseQuick, parseTime, occurrences, iso, addDays, parseISO};", box);
const {parseQuick, parseTime, occurrences, iso, addDays} = box.API, today = new Date(), next = d => { const n = ((d - today.getDay()) + 7) % 7 || 7; return iso(addDays(today, n)); };

vm.runInContext(js("exams.js") + js("grades.js") + js("palette.js") + js("average.js") + ";Object.assign(globalThis.API, {mean, passed, restNeeded, finalFor, likely, studying, creditsOf, setData: d => Object.assign(DATA, d)});", box);
test("la nota media es la del expediente: por créditos y solo con aprobadas", () => {
  const {mean, passed, restNeeded, creditsOf} = box.API, R = [6.1,7.5,5,5.3,6.6,8,6.3,6.5,2.3,null].map(value => ({credits:6, value}));
  assert.equal(mean(R.filter(passed)).toFixed(4), "6.4125");
  assert.equal(mean([{credits:9,value:8},{credits:3,value:4}]), 7); assert.equal(mean([]), null);
  const n = restNeeded(R.filter(passed), 240, 7); assert.equal(creditsOf(R.filter(passed)), 48); assert.equal(n.left, 192); assert.equal(n.need.toFixed(3), "7.147");
  assert.ok(restNeeded(R.filter(passed), 240, 9.9).need > 10); assert.equal(restNeeded(R.filter(passed), 48, 7).left, 0);
});
test("qué hace falta en el final para acabar con una nota", () => {
  const {finalFor, likely, studying, setData} = box.API, g = {subject:"x", min:4, rows:[{weight:40, value:8, est:false, final:false}, {weight:60, value:null, est:false, final:true}]};
  assert.equal(finalFor(g, 5), 4); assert.equal(finalFor(g, 7), 6.4); assert.ok(finalFor(g, 9.5) > 10);
  setData({grades:[g], subjects:[{id:"x", name:"Física", color:"red"},{id:"y", name:"Lógica", color:"blue"}], transcript:{total:240, rows:[{name:"logica", credits:6, value:7},{name:"Física", credits:9, value:null},{name:"Inglés", credits:3, value:null}]}});
  assert.equal(likely({id:"x"}), 6.2); assert.equal(likely({id:"nada"}), 5);
  assert.deepEqual([...studying()].map(s => `${s.name} ${s.credits}`), ["Física 9", "Inglés 3"]);
});

test("entiende horas escritas de muchas maneras", () => {
  for (const [a,b] of [["1745","17:45"],["17:45","17:45"],["9","09:00"],["5 y media","17:30"],["6pm","18:00"]]) assert.equal(parseTime(a), b, a);
  assert.equal(parseTime("hola"), null);
});
test("entiende día, hora y tipo", () => {
  const p = parseQuick("entrega de física el viernes a las 17:30");
  assert.equal(p.due, next(5)); assert.equal(p.time, "17:30"); assert.equal(p.kind, "entrega"); assert.match(p.text, /física/); assert.doesNotMatch(p.text, /viernes|17/);
  assert.equal(parseQuick("llamar mañana").due, iso(addDays(today,1)));
});
test("entiende repeticiones", () => {
  const g = parseQuick("gimnasio cada martes a las 18:30"); assert.equal(g.repeat, "every week"); assert.equal(g.due, next(2)); assert.equal(g.time, "18:30"); assert.equal(g.text.trim().toLowerCase(), "gimnasio");
  assert.equal(parseQuick("leer todos los días").repeat, "every day");
  assert.equal(parseQuick("riego cada 2 semanas").repeat, "every 2 weeks");
  assert.equal(parseQuick("clase de lunes a viernes a las 9").repeat, "every weekday");
  assert.equal(parseQuick("cumpleaños de Ana el 3 de mayo").repeat, "every year");
  assert.equal(parseQuick("comprar pan").repeat, null);
});
test("calcula en qué días cae algo que se repite", () => {
  const t = (repeat, due) => ({repeat, due, done:false}), L = (...a) => [...occurrences(...a)];
  assert.deepEqual(L(t("every week","2030-03-04"), "2030-03-10", "2030-03-25"), ["2030-03-11","2030-03-18","2030-03-25"]);
  assert.deepEqual(L(t("every weekday","2030-03-08"), "2030-03-08", "2030-03-12"), ["2030-03-11","2030-03-12"]);
  assert.deepEqual(L(t("every month","2030-01-31"), "2030-02-01", "2030-03-31"), ["2030-02-28","2030-03-31"]);
  assert.deepEqual(L(t("every year","2028-02-29"), "2029-01-01", "2029-12-31"), ["2029-02-28"]);
  assert.deepEqual(L(t(null,"2030-03-04"), "2030-03-01", "2030-04-01"), []);
});

// La noche y el rewind, con un reloj que se puede mover
const at = when => { box.Date = class extends Date { constructor(...a){ a.length ? super(...a) : super(when); } static now(){ return new Date(when).getTime(); } }; };
vm.runInContext(js("loto.js") + js("progress.js") + js("night.js") + js("rewind.js") + ";Object.assign(globalThis.API, {lotoOpen, isOwl, isBirthday, bouquet, risen, tipTop, curve, closedDay, dayToClose, span7, recap, prose, moonPhase, freshRewind, store});", box);
const night = {time:"23:00", text:"Bien", done:[], left:[]};
test("de madrugada se cierra el día anterior, y a las cinco empieza el nuevo", () => {
  box.API.setData({closings:{"2030-03-04":night}});
  at("2030-03-04T23:30"); assert.equal(box.API.dayToClose(), "2030-03-04"); assert.equal(box.API.closedDay(), "2030-03-04");
  at("2030-03-05T01:30"); assert.equal(box.API.dayToClose(), "2030-03-04"); assert.equal(box.API.closedDay(), "2030-03-04");
  at("2030-03-05T05:00"); assert.equal(box.API.dayToClose(), "2030-03-05"); assert.equal(box.API.closedDay(), null);
});
test("el rewind junta frases, sesiones y test de cada periodo", () => {
  at("2030-03-10T20:00");
  assert.deepEqual([...box.API.span7("week","2030-03-10")], ["2030-03-04","2030-03-10"]); assert.deepEqual([...box.API.span7("month","2030-02-10")], ["2030-02-01","2030-02-28"]);
  const ses = (doneDate, subject) => ({done:true, doneDate, due:doneDate, subject, kind:"estudio", text:"Tema 1"});
  box.API.setData({closings:{"2030-03-04":night, "2030-03-11":night}, tasks:[ses("2030-03-04","fis"), ses("2030-03-04","fis"), ses("2030-03-06","mat"), ses("2030-03-12","mat")],
    log:{tests:[{date:"2030-03-05",ok:8,n:10,subject:"fis"},{date:"2030-03-20",ok:0,n:10,subject:"fis"}], mix:[], focus:[{date:"2030-03-06",min:45,subject:"mat"}]}});
  const r = box.API.recap("2030-03-04","2030-03-10");
  assert.deepEqual([r.ses, r.studied, r.min, r.phrases, r.tests.ok, r.tests.n, r.best.k, r.days.length], [3, 2, 45, 1, 8, 10, "2030-03-04", 7]);
  assert.deepEqual(r.subjects.map(s => s.k), ["fis","mat"]);
});
test("los lunes espera el rewind de la semana pasada, si hubo frases", () => {
  box.API.setData({closings:{"2030-03-06":night}});
  at("2030-03-10T20:00"); assert.equal(box.API.freshRewind(), null);
  at("2030-03-11T09:00"); assert.equal(box.API.freshRewind()?.day, "2030-03-10");
  at("2030-03-13T09:00"); assert.equal(box.API.freshRewind(), null);
  at("2030-03-18T09:00"); assert.equal(box.API.freshRewind(), null);
  at("2030-04-01T09:00"); assert.equal(box.API.freshRewind()?.kind, "month");
});
test("el texto del rewind no cuela etiquetas", () => {
  assert.equal(box.API.prose("Hola **tú** <b>x</b>\n\n- Uno\n- Dos"), "<p>Hola <b>tú</b> &lt;b&gt;x&lt;/b&gt;</p><ul><li>Uno</li><li>Dos</li></ul>");
});
test("la luna sale en su fase", () => {
  assert.ok(Math.abs(box.API.moonPhase(new Date("2026-12-24T01:28Z")) - .5) < .03);      // luna llena
  const nueva = box.API.moonPhase(new Date("2027-01-07T20:24Z")); assert.ok(Math.min(nueva, 1 - nueva) < .03);
});

// Plan de estudio con un chat
const chatPlan = require("../web/js/studyplan.js");
const plan = o => ({items:[{on:true, name:"Física", date:"2030-03-08", time:"09:00", topics:"- Tema 1, ondas\nTema 2", level:"low"}, {on:true, name:"Física II", date:"2030-03-12", time:"", topics:"", level:"mid"}, {on:false, name:"Química", date:"2030-04-01", time:"", topics:"", level:"mid"}],
  days:[1,2,3,4,5], slots:["17:00","10:30","11:00"], max:2, minutes:45, review:true, mock:false, calm:true, extra:"", ...o});
test("los huecos del plan respetan días, horas ocupadas y exámenes", () => {
  const f = chatPlan.free(plan(), ctx({busy:{"2030-03-05":["10:15"]}}));
  assert.deepEqual(f.map(d => d.day), ["2030-03-04","2030-03-05","2030-03-06","2030-03-07","2030-03-11"]);      // ni finde, ni el día del examen
  assert.deepEqual(f[0].slots, ["10:30","17:00"]); assert.deepEqual(f[1].slots, ["17:00"]);
  const g = chatPlan.free(plan(), ctx({planned:{"2030-03-04":1, "2030-03-05":2}})); assert.equal(g[0].cap, 1); assert.equal(g[1].day, "2030-03-06");      // lo ya puesto cuenta
});
test("el texto para el chat lleva solo lo elegido", () => {
  const s = plan(), t = chatPlan.prompt(s, chatPlan.free(s, ctx()));
  assert.match(t, /viernes 2030-03-08 a las 09:00/); assert.match(t, /  - Tema 1, ondas\n  - Tema 2/); assert.match(t, /2030-03-04 \(lunes\): 10:30, 17:00/); assert.match(t, /floja/); assert.match(t, /SUMMARY:Física · Tema 1\\, ondas/); assert.match(t, /DTEND:20300304T111500/);
  assert.ok(!/Química|simulacro|undefined|null/.test(t));
});
test("saca el calendario de la respuesta de un chat", () => {
  const cal = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:A\nEND:VEVENT\nEND:VCALENDAR";
  assert.deepEqual(chatPlan.pick("Claro:\n```ics\n" + cal + "\n```\nHe dejado fuera…"), {ics:cal, cut:false});
  assert.deepEqual(chatPlan.pick(cal.replace(/^/gm, "    ").replace(/\n/g, " \r\n")), {ics:cal, cut:false});
  assert.equal(chatPlan.pick(cal.slice(0,-14)).cut, true); assert.equal(chatPlan.pick("no puedo crear archivos").ics, "");
});
test("avisa de las sesiones que no cuadran", () => {
  const s = plan(), x = (text, due, time) => ({text, due, time}), r = chatPlan.check([x("Física · Tema 1","2030-03-05","10:30"), x("Física · Tema 2","2030-03-05","10:30"), x("fisica · Tema 3","2030-03-08","10:30"), x("Física II · Repaso examen","2030-03-11","10:30"), x("Física II · Tema 1","2030-03-01","10:30"), x("Física II · Tema 1","2030-03-06","20:00")], s, chatPlan.free(s, ctx()), "2030-03-04");
  assert.deepEqual(r.map(e => [e.bad, e.note]), [[false,""],[true,"a la misma hora que otra"],[true,"no es antes del examen"],[false,""],[true,"ya ha pasado"],[false,"fuera de tus huecos"]]); assert.ok(r.every(e => e.kind === "estudio"));
});

// Todos los ficheros comparten un mismo espacio de nombres: ninguno puede faltar en index.html ni repetir un nombre de otro
test("index.html carga todos los ficheros y ningún nombre choca", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "web", "index.html"), "utf8"), order = [...html.matchAll(/src="\/js\/([\w-]+\.js)"/g)].map(m => m[1]);
  assert.deepEqual([...order].sort(), fs.readdirSync(path.join(__dirname, "..", "web", "js")).sort());
  const all = order.map(js); assert.doesNotThrow(() => new vm.Script(all.join("\n;\n")));
  const fns = all.flatMap(s => [...s.matchAll(/^(?:async )?function\*? (\w+)/gm)].map(m => m[1])); assert.equal(new Set(fns).size, fns.length);
});

test("la etiqueta de un gráfico nunca se sale de su caja", () => {
  for (const [top, bottom] of [[36,280],[0,300],[120,280],[4,20],[270,300]]){ const y = box.API.tipTop(top, bottom, 28, 300); assert.ok(y >= 0 && y + 28 <= 300, `${top}-${bottom}: ${y}`); }
});

test("la curva de Progreso pasa por todos los días y no baja de cero", () => {
  const P = [0,0,3,1,1,5,0,0,2].map((v,i) => ({x:i*10, y:100-v*10})), d = box.API.curve(P), C = d.match(/-?[\d.]+/g).map(Number);
  assert.strictEqual((d.match(/C/g) || []).length, P.length-1);
  for (let i = 1; i < P.length; i++){ const [,y1,,y2,x,y] = C.slice(2+(i-1)*6, 2+i*6), lo = Math.min(P[i-1].y, P[i].y), hi = Math.max(P[i-1].y, P[i].y);
    assert.deepEqual([x,y], [P[i].x, P[i].y]); for (const c of [y1,y2]) assert.ok(c >= lo-.1 && c <= hi+.1, `tramo ${i}: ${c}`); }
  assert.strictEqual(box.API.curve([]), "");
});

test("el loto se abre de día y se cierra de noche", () => {
  const f = h => box.API.lotoOpen(h, 8, 18);
  assert.deepEqual([f(3), f(13), f(23)], [0,1,0]); assert.ok(f(8.5) > 0 && f(8.5) < 1 && f(17.5) > 0 && f(17.5) < 1);
  assert.deepEqual([1,2,4,5].map(h => box.API.isOwl(new Date(2030,2,4,h,30))), [false,true,true,false]);
});

test("el cumpleaños sale su día, también si es el 29 de febrero", () => {
  const b = (v, ...d) => box.API.isBirthday(v, new Date(...d));
  assert.ok(b("03-04",2030,2,4)); assert.ok(!b("03-04",2030,2,5)); assert.ok(!b("",2030,2,4)); assert.ok(!b(undefined,2030,2,4));
  assert.ok(b("02-29",2028,1,29)); assert.ok(!b("02-29",2028,1,28)); assert.ok(b("02-29",2030,1,28));
});

test("solo hay loto si hubo barro: aprobar con alguna parte suspensa", () => {
  const g = (a, b, o={}) => ({min:4, rows:[{value:a, weight:40, est:false, final:false}, {value:b, weight:60, est:false, final:true, ...o}]}), r = (...x) => box.API.risen(g(...x));
  assert.ok(r(3,8)); assert.ok(!r(6,8)); assert.ok(!r(3,5)); assert.ok(!r(10,3)); assert.ok(!r(3,null)); assert.ok(!r(3,8,{est:true}));
});

test("el ramo del mes lleva una flor por día estudiado", () => {
  const day = (k, v) => ({k, v, sub:[]}), n = t => (t.match(/<title>/g) || []).length;
  assert.strictEqual(box.API.bouquet([day("2030-03-01",0)], "marzo", false), "");
  for (const c of [1,2,31]){ const h = box.API.bouquet(Array.from({length:c}, (_,i) => day(`2030-03-${String(i+1).padStart(2,"0")}`, i%5+.5)), "marzo", false); assert.strictEqual(n(h), c); assert.doesNotMatch(h, /NaN|undefined/); }
});
