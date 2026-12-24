// Prueba de principio a fin en un navegador de verdad: node tests/navegador.mjs chromium|firefox|webkit
// Necesita Playwright (npm i --no-save playwright). La Agenda en sí no depende de él.
import {spawn} from "node:child_process";
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert";
import * as playwright from "playwright";

const name = process.argv[2] || "chromium", root = join(import.meta.dirname, ".."), PORT = 8771, URL = `http://127.0.0.1:${PORT}/`;
const tmp = mkdtempSync(join(tmpdir(), "agenda-")), wait = ms => new Promise(r => setTimeout(r, ms));
const VIEWS = ["hoy","week","month","tasks","exams","tests","progress"];
async function server(home, port=PORT){
  mkdirSync(join(tmp, home)); writeFileSync(join(tmp, home, "config.json"), JSON.stringify({port}));
  const p = spawn(process.env.PYTHON || "python", ["server.py","--keep-alive"], {cwd:root, env:{...process.env, AGENDA_HOME:join(tmp, home)}, stdio:"inherit"});
  const t0 = Date.now();      // la primera vez, una máquina de pruebas de Windows puede tardar bastante
  while (Date.now() - t0 < 45000 && p.exitCode === null){
    try { if ((await fetch(`http://127.0.0.1:${port}/api/ping`, {signal:AbortSignal.timeout(2000)})).ok){ console.log(`  servidor listo en ${Date.now() - t0} ms`); return p; } } catch {}
    await wait(100);
  }
  throw new Error(p.exitCode === null ? "El servidor no responde en 45 segundos" : `El servidor se cerró con código ${p.exitCode}`);
}
const procs = [], browser = await playwright[name].launch();
let bad = 0;
async function step(what, fn){ try { await fn(); console.log("✔", what); } catch(e){ bad++; console.log("✖", what, "\n  ", e.stack); } }
function watch(page){ const errors = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text())); return errors; }
const closeAll = page => page.evaluate(() => document.querySelectorAll("dialog[open]").forEach(d => d.close()));
const go = async (page, v) => { await page.click(`#tabs [data-v=${v}]`); await page.waitForFunction(v => document.querySelector("#view").dataset.v === v, v); await wait(350); };

try {
  // 1. Alguien que empieza de cero, con una carpeta vacía y nombres con tildes
  procs.push(await server("home"));
  const notes = join(tmp, "Mis notas"); mkdirSync(join(notes, "Química Analítica"), {recursive:true});
  writeFileSync(join(notes, "Química Analítica", "Química Analítica.md"), "# Química Analítica\n"); writeFileSync(join(notes, "Química Analítica", "Tema 1.pdf"), "%PDF-1.4");
  const page = await browser.newPage({locale:"es-ES", viewport:{width:1280, height:760}}), errors = watch(page), Y = new Date().getFullYear() + 1;
  await step("primer arranque", async () => {
    await page.goto(URL); await page.waitForSelector("#any .pick"); const I = page.locator("#any input"); await I.nth(0).fill(notes); await I.nth(1).fill("Química Analítica, Física");
    await page.click("#any .ok"); await page.waitForFunction(() => DATA.subjects?.length === 2); await wait(400); await closeAll(page);
  });
  const add = async (text, date, kind) => {
    await page.click("#newBtn"); await page.fill("#edText", text); if (kind) await page.click(`#edKinds >> text="${kind}"`);
    await page.locator("#edWhen input[type=date]").fill(date); await page.click("#edSave");
    try { await page.waitForFunction(t => DATA.tasks.some(x => x.text === t), text, {timeout:10000}); }
    catch(e){ console.log("   al guardar:", await page.evaluate(() => { const i = document.querySelector("#edWhen input[type=date]"); return JSON.stringify({abierto:document.querySelector("#editor").open, aviso:document.querySelector("#toast").innerText, tipo:i?.type, valor:i?.value, mal:i?.validity.badInput, ed, tareas:DATA.tasks.map(t => t.raw)}); }), errors); throw e; }
  };
  await step("una tarea con fecha sale en su día", async () => {
    await add("Analítica final", `${Y}-01-15`, "Examen");
    assert.match(readFileSync(join(notes, "Tareas.md"), "utf8"), new RegExp(`Analítica final #examen 📅 ${Y}-01-15`));
    await go(page, "month"); await page.evaluate(y => { cursor = new Date(y, 0, 15); render(); }, Y); assert.match(await page.innerText("#view"), /Analítica|Quími/);
    await go(page, "exams"); assert.match(await page.innerText("#view"), /Analítica/);
  });
  if (name === "chromium") await step("fecha tecleada cifra a cifra", async () => {
    await page.click("#newBtn"); await page.fill("#edText", "Tecleada"); await page.locator("#edWhen input[type=date]").focus();
    await page.keyboard.type("0303" + Y, {delay:30}); await page.click("#edSave"); await page.waitForFunction(() => DATA.tasks.some(x => x.text === "Tecleada"));
    assert.equal(await page.evaluate(() => DATA.tasks.find(x => x.text === "Tecleada").due), `${Y}-03-03`);
  });
  await closeAll(page);
  await step("marcar, deshacer y buscar", async () => {
    await page.evaluate(() => addQuick({text:"Comprar pan"}, todayISO(), "Comprar pan")); await go(page, "hoy"); await page.waitForSelector("text=Comprar pan");
    await page.locator(".under .row", {hasText:"Comprar pan"}).first().locator(".check").click(); await page.waitForFunction(() => DATA.tasks.find(t => t.text === "Comprar pan")?.done);
    await page.evaluate(() => doUndo()); await page.waitForFunction(() => DATA.tasks.find(t => t.text === "Comprar pan")?.done === false);
    await page.keyboard.press("ControlOrMeta+k"); await page.fill("#palQ", "tema"); await page.waitForSelector("#pal >> text=Tema 1"); await closeAll(page);
  });
  await step("lo que se escribe fuera de la Agenda aparece solo", async () => {
    writeFileSync(join(notes, "Plan.md"), `- [ ] Física · Tema 2 #estudio 📅 ${Y}-01-10 ⏰ 10:30\n`); await page.waitForFunction(() => DATA.tasks.some(t => t.text.includes("Tema 2")), null, {timeout:8000});
  });
  await step("si una vista falla, lo dice", async () => {
    await page.evaluate(() => { window._p = PAGES.week; PAGES.week = () => { throw new Error("de prueba"); }; }); await go(page, "week"); assert.match(await page.innerText("#view"), /ha fallado/);
    await page.evaluate(() => { PAGES.week = window._p; }); errors.length = 0;
  });
  await step("sin errores en la consola", async () => assert.deepEqual(errors, []));
  await page.close();

  // 2. El vault de ejemplo, con todo lleno: cada vista en claro, en oscuro y en pantalla pequeña
  procs.push(await server("demo", PORT + 1)); const demo = `http://127.0.0.1:${PORT+1}/`;
  await fetch(demo + "api/setup", {method:"POST", headers:{"Content-Type":"application/json"}, body:'{"demo":true}'});
  const day = n => { const d = new Date(Date.now() + n*864e5); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
  await fetch(demo + "api/add", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({text:"Viaje a Oporto", start:day(0), due:day(2)})});
  for (const [colorScheme, width, height] of [["light",1440,900],["dark",1280,640],["light",900,700]]) await step(`todas las vistas, ${colorScheme} ${width}×${height}`, async () => {
    const p = await browser.newPage({locale:"es-ES", colorScheme, viewport:{width, height}}), errs = watch(p);
    await p.route("**/api/version", r => r.fulfill({json:{current:"1.0.0", latest:"2.0.0", newer:true, auto:true, page:""}}));      // sin salir a internet
    await p.goto(demo); await p.waitForFunction(() => DATA.tasks.length > 5); await wait(400); await closeAll(p);
    for (const v of VIEWS){
      await go(p, v); const s = await p.evaluate(() => { const V = document.querySelector("#view"), w = Math.max(...[...V.children].map(x => x.getBoundingClientRect().width)); return {trip:document.querySelector(".lane")?.innerText.includes("Oporto") && document.querySelector(".lane").getBoundingClientRect().height > 15, text:V.innerText.length, w, h:V.getBoundingClientRect().height, over:document.documentElement.scrollWidth - innerWidth, bad:!!V.querySelector(".noaccess")}; });
      assert.ok(s.text > 40 && s.w > 200 && (v !== "week" || s.trip) && s.h > 200 && s.over <= 0 && !s.bad, `${v}: ${JSON.stringify(s)}`);
      if (process.env.SHOTS) await p.screenshot({path:join(process.env.SHOTS, `${name}-${colorScheme}-${width}-${v}.png`)});
    }
    for (const open of ["openEditor()","openPlan()","openPal()","openHelp()","openSettings()","openUpdate()","openCalendar()","openHabits()","openIdea()","openNewTest()","openChatPlan()","openRewind('week')","openRewind('month')","openSubject(DATA.subjects[0].id)","openDay(todayISO())","openTest(DATA.tests[0])","startFocus()"]){
      await p.evaluate(open); await wait(250); assert.ok(await p.evaluate(() => { const d = document.querySelector("dialog[open]"); return d && d.getBoundingClientRect().height > 80 && d.innerText.length > 5; }), open); await closeAll(p);
    }
    assert.deepEqual(errs, []); await p.close();
  });
  await step("plan de estudio con un chat, de las preguntas al calendario", async () => {
    const p = await browser.newPage({locale:"es-ES"}), errs = watch(p); await p.goto(demo); await p.waitForFunction(() => DATA.tasks.length > 5); await wait(400); await closeAll(p);
    await p.evaluate(() => openChatPlan()); const next = p.locator("#anyIn .next");
    await p.fill("#anyIn .fld input", "Latín"); await p.keyboard.press("Enter"); await next.click(); await next.click(); assert.match(await p.innerText("#anyIn .note"), /Falta la fecha de Latín/);
    await p.locator("#anyIn .ln", {hasText:"Latín"}).locator("[type=date]").fill(day(20)); await next.click(); await p.locator("#anyIn .cpt", {hasText:"Latín"}).locator("textarea").fill("Declinaciones"); await next.click(); await next.click(); await next.click();
    const text = await p.inputValue("#anyIn .cpx textarea"); assert.match(text, /### Latín[^#]+  - Declinaciones/); await next.click();
    const f = await p.evaluate(() => cpFree()[0]), at = f.day.replace(/-/g,"") + "T" + f.slots[0].replace(":","") + "00";
    await p.fill("#anyIn .pane textarea", "Aquí va:\n```\nBEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:" + at + "\nSUMMARY:Latín · Declinaciones\nEND:VEVENT\nEND:VCALENDAR\n```");
    await p.click("#anyIn .icl .btn"); await p.waitForFunction(() => DATA.tasks.some(t => t.text === "Latín · Declinaciones" && t.kind === "estudio") && DATA.tasks.some(t => t.text === "Latín · Examen" && t.kind === "examen"));
    assert.deepEqual(errs, []); await p.close();
  });
  await step("progreso: los tres detalles, con sus etiquetas dentro de la pantalla", async () => {
    const p = await browser.newPage({locale:"es-ES", viewport:{width:1280, height:720}}), errs = watch(p); await p.goto(demo); await p.waitForFunction(() => DATA.tasks.length > 5); await wait(400); await closeAll(p); await go(p, "progress");
    for (const k of ["hours","marks","subjects"]){
      await p.click(`.prog nav [data-k=${k}]`); await wait(300);
      const out = await p.evaluate(() => [".pond",".look"].map(s => { const el = document.querySelector(s), M = [...el.querySelectorAll("[data-t]")]; return [M.length, M.filter(m => { m.dispatchEvent(new PointerEvent("pointermove", {bubbles:true})); const r = el.querySelector(".tipbox").getBoundingClientRect(); return !r.width || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth; }).length]; }));
      assert.ok(out.every(([n, bad]) => n && !bad), `${k}: ${JSON.stringify(out)}`);
    }
    assert.deepEqual(errs, []); await p.close();
  });
  await step("cerrar el día apaga Hoy", async () => {
    const p = await browser.newPage({locale:"es-ES"}), errs = watch(p); await p.goto(demo); await p.waitForFunction(() => DATA.tasks.length > 5);
    await p.evaluate(async () => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); await api("/api/close", {date:dayToClose(), time:"22:00", text:"Bien", done:[], left:[]}); view = "hoy"; await load(); });
    await wait(400); assert.match(await p.innerText("#view"), /Hoy se acabó/); assert.deepEqual(errs, []); await p.close();
  });
} finally { await browser.close(); procs.forEach(p => p.kill()); }
console.log(bad ? `${bad} fallos en ${name}` : `Todo bien en ${name}`); process.exit(bad ? 1 : 0);
