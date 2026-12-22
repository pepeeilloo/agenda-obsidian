/* ---------- reorganizar: el cálculo (sin tocar la pantalla) ---------- */
const planner = (() => {
  const toMin = t => { const [h,m] = t.split(":").map(Number); return h*60 + m; };
  const plus = (k, n) => { const [y,m,d] = k.split("-").map(Number), x = new Date(Date.UTC(y, m-1, d+n)); return x.toISOString().slice(0,10); };
  const weekday = k => { const [y,m,d] = k.split("-").map(Number); return new Date(Date.UTC(y, m-1, d)).getUTCDay(); };

  // Huecos y máximo de un día según las reglas. ctx: {today, now, block, busy:{día:[horas]}, trips:[{start,due}], exams:Set, blocked:Set}
  function day(k, rules, ctx){
    const ex = (rules.days || {})[k] || {}, trip = ctx.trips.some(t => t.start <= k && k <= t.due), weekend = [0,6].includes(weekday(k));
    if (ctx.exams.has(k) || ctx.blocked.has(k)) return {slots:[], cap:0};
    const slots = ex.slots || (trip ? rules.morning : [...rules.morning, ...rules.afternoon]);
    const cap = ex.max ?? (trip ? rules.trip_max : weekend && rules.weekend === false ? 0 : rules.max);
    const busy = (ctx.busy[k] || []).map(toMin);
    return {cap, slots: slots.filter(s => (k > ctx.today || toMin(s) > ctx.now) && busy.every(b => Math.abs(b - toMin(s)) >= ctx.block))};
  }
  // Coloca sesiones en huecos libres, siempre antes de su examen. used: {día:[horas]} de las que no se mueven
  function put(items, rules, ctx, used, soonest){
    const taken = {}, moves = [], left = [];
    for (const k in used) taken[k] = [...used[k]];
    for (const it of [...items].sort((a,b) => (a.deadline||"9999").localeCompare(b.deadline||"9999") || (a.due + a.time).localeCompare(b.due + b.time))){
      let best = null;
      for (let n = it.after ? 1 : 0; n < 90; n++){
        const k = plus(ctx.today, n); if (it.deadline ? k >= it.deadline : n > 21) break;
        const d = day(k, rules, ctx), have = taken[k] || [], slot = d.slots.find(s => have.every(h => Math.abs(toMin(h) - toMin(s)) >= ctx.block));
        if (!slot || have.length >= d.cap) continue;
        const cost = soonest ? n : n + have.length*1.6;
        if (!best || cost < best.cost) best = {cost, k, slot};
        if (soonest) break;
      }
      if (best){ (taken[best.k] ||= []).push(best.slot); moves.push({...it, to:{due:best.k, time:best.slot}}); } else left.push(it);
    }
    return {moves, left};
  }
  // moving: las que hay que recolocar. rest: las demás sesiones pendientes. Si no caben, reordena también las demás.
  function solve(moving, rest, rules, ctx){
    const used = {}; rest.forEach(t => (used[t.due] ||= []).push(t.time || "00:00"));
    let r = put(moving, rules, ctx, used, false);
    if (r.left.length){ const q = put(moving, rules, ctx, used, true); if (q.left.length < r.left.length) r = q; }
    if (r.left.length){
      const fixed = {}, loose = [];
      rest.forEach(t => t.pinned || !t.time ? (fixed[t.due] ||= []).push(t.time || "00:00") : loose.push(t));
      const q = put([...moving, ...loose], rules, ctx, fixed, true);
      if (q.left.length < r.left.length) r = {moves: q.moves.filter(m => m.to.due !== m.due || m.to.time !== m.time), left: q.left};
    }
    return r;
  }
  // Huecos que quedan antes de una fecha. planned: {día: sesiones ya puestas}, que cuentan aunque se pasen del máximo
  function room(until, rules, ctx, planned={}){
    let n = 0; for (let i = 0; i < 120; i++){ const k = plus(ctx.today, i); if (k >= until) break; const d = day(k, rules, ctx); n += Math.max(Math.min(d.cap, d.slots.length), planned[k] || 0); }
    return n;
  }
  // Las mismas reglas con un hueco más al día, después del último de la tarde
  function wider(rules, block){
    const last = [...rules.afternoon, ...rules.morning].sort().pop(), end = toMin(last || "17:00") + block + 5, slot = `${String(Math.floor(end/60)).padStart(2,"0")}:${String(end%60).padStart(2,"0")}`;
    return {...rules, afternoon: end < 22*60 ? [...rules.afternoon, slot] : rules.afternoon, max: rules.max + 1, trip_max: rules.trip_max + 1};
  }
  return {solve, room, day, plus, wider};
})();
if (typeof module !== "undefined") module.exports = planner;
