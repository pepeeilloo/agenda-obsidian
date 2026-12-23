/* ---------- plan de estudio con un chat: el cálculo (sin tocar la pantalla) ---------- */
const chatPlan = (() => {
  const calc = typeof planner !== "undefined" ? planner : require("./plan.js");
  const WD = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"], LEVEL = {low:"floja, dedícale más sesiones", mid:"normal", high:"bien, con menos sesiones basta"};
  const flat = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(), min = t => { const [h,m] = t.split(":").map(Number); return h*60 + m; };
  const chosen = s => s.items.filter(x => x.on), last = s => chosen(s).map(x => x.date).filter(Boolean).sort().pop() || "";
  // Días y horas libres desde hoy hasta el último examen. ctx es el de planner, con las sesiones ya puestas dentro de busy, y en planned cuántas hay cada día
  function free(s, ctx){
    const slots = []; [...s.slots].sort().forEach(t => { if (!slots.length || min(t) - min(slots.at(-1)) >= s.minutes) slots.push(t); });
    const rules = {morning:slots, afternoon:[], max:s.max, trip_max:Math.min(1, s.max), days:{}}, out = [], end = last(s), off = new Set([...ctx.exams, ...chosen(s).map(x => x.date)]);
    for (let i = 0; i < 180; i++){
      const k = calc.plus(ctx.today, i); if (k >= end) break;
      const wd = new Date(k + "T12:00Z").getUTCDay(); if (!s.days.includes(wd)) continue;
      const d = calc.day(k, rules, {...ctx, exams:off, block:s.minutes}); const cap = Math.min(d.cap - (ctx.planned?.[k] || 0), d.slots.length); if (cap > 0) out.push({day:k, wd, slots:d.slots, cap});
    }
    return out;
  }
  function prompt(s, days){
    const how = [s.review && "Repasa cada tema unos días después de estudiarlo, no solo la primera vez.", s.mock && "Reserva las últimas sesiones de cada asignatura para ejercicios y un simulacro de examen.", s.calm && "El día antes de un examen, solo repaso de esa asignatura."].filter(Boolean);
    const ex = days[0] || {day:"2030-01-07", slots:["17:00"]}, stamp = m => { const t = min(ex.slots[0]) + m; return ex.day.replace(/-/g,"") + "T" + String(Math.floor(t/60)).padStart(2,"0") + String(t%60).padStart(2,"0") + "00"; };
    return `Hazme un calendario de estudio y dámelo como archivo .ics.

## Mis exámenes
${chosen(s).sort((a,b) => a.date.localeCompare(b.date)).map(x => `
### ${x.name}
- Examen: ${WD[new Date(x.date + "T12:00Z").getUTCDay()]} ${x.date}${x.time ? ` a las ${x.time}` : ""}
- Cómo la llevo: ${LEVEL[x.level]}
- Qué entra:${x.topics.trim() ? "\n" + x.topics.trim().split(/\n+/).map(t => `  - ${t.replace(/^\s*[-*•]\s*/,"").trim()}`).join("\n") : " mira los apuntes que te adjunto. Si no hay ninguno, reparte sesiones generales de teoría y ejercicios."}`).join("\n")}

## Mis huecos
Cada sesión dura ${s.minutes} minutos. Usa solo estos días y estas horas de inicio. No hace falta llenarlos todos.
${days.map(d => `- ${d.day} (${WD[d.wd]}): ${d.slots.join(", ")}${d.cap < d.slots.length ? `, máximo ${d.cap === 1 ? "1 sesión" : `${d.cap} sesiones`}` : ""}`).join("\n")}

## Cómo repartirlo
- Todas las sesiones de una asignatura van antes de su examen.
- Cubre todo lo que entra. Si no cabe, da prioridad a lo más importante y dime qué has dejado fuera.
- Mezcla asignaturas a lo largo de la semana y no pongas dos sesiones a la misma hora.
${how.map(h => `- ${h}\n`).join("")}${s.extra.trim() ? `- Además: ${s.extra.trim()}\n` : ""}
## Cómo tiene que ser el archivo
- Un evento por sesión, sin repeticiones (RRULE). No incluyas los exámenes: ya los tengo.
- El título (SUMMARY) es el nombre exacto de la asignatura, « · » y lo que hay que hacer.
- Las horas son locales: sin Z al final y sin TZID.
- Si no puedes crear archivos, escribe el .ics entero en un bloque de código, sin cortarlo ni resumirlo.
- No me preguntes nada antes. Si te falta algo, decide tú y cuéntamelo después del calendario.

Ejemplo del formato:

BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Plan de estudio//ES
BEGIN:VEVENT
UID:1@plan
DTSTAMP:${stamp(0)}
DTSTART:${stamp(0)}
DTEND:${stamp(s.minutes)}
SUMMARY:${`${chosen(s)[0].name} · ${chosen(s)[0].topics.trim().split("\n")[0].replace(/^\s*[-*•]\s*/,"") || "Tema 1"}`.replace(/([,;])/g,"\\$1")}
END:VEVENT
END:VCALENDAR
`;
  }
  // Saca el calendario de una respuesta de chat: puede venir con texto alrededor, sangrado o cortado
  function pick(raw){
    const text = String(raw).replace(/\r\n?/g,"\n").replace(/\u00a0/g," "), parts = text.match(/^[ \t>]*BEGIN:VCALENDAR[\s\S]*?(?:END:VCALENDAR|$(?![\s\S]))/gm) || [];
    const ics = parts.map(p => { const pad = p.match(/^[ \t>]*/)[0]; return p.split("\n").map(l => (pad && l.startsWith(pad) ? l.slice(pad.length) : l).trimEnd()).join("\n"); }).join("\n");
    return {ics, cut: parts.some(p => !/END:VCALENDAR$/.test(p))};
  }
  // Revisa lo que ha propuesto el chat. bad: sale sin marcar
  function check(items, s, days, today){
    const slots = new Map(days.map(d => [d.day, new Set(d.slots)])), names = [...chosen(s)].sort((a,b) => b.name.length - a.name.length), used = new Set();
    return items.map(x => {
      const e = names.find(n => flat(x.text).startsWith(flat(n.name))) || names.find(n => flat(x.text).includes(flat(n.name))), at = x.due + (x.time || ""), twice = !!x.time && used.has(at); used.add(at);
      const [note, bad] = x.due < today ? ["ya ha pasado", true] : e && x.due >= e.date ? ["no es antes del examen", true] : twice ? ["a la misma hora que otra", true] : !slots.get(x.due)?.has(x.time) ? ["fuera de tus huecos", false] : ["", false];
      return {text:x.text, start:null, due:x.due, time:x.time, repeat:null, kind:"estudio", note, bad};
    });
  }
  return {free, prompt, pick, check, chosen, last, flat};
})();
if (typeof module !== "undefined") module.exports = chatPlan;
