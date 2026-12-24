/* ---------- el paisaje de Hoy ---------- */
// Un cielo con nubes y cordilleras que se aclaran con la distancia, como en las estampas japonesas de lagos.
// Siempre son los mismos montes; lo que cambia es la luz, que sale de los colores del cielo y de dónde está el sol
const paintScene = (() => {
  const rnd = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0)/4294967296; };
  const soft = t => t*t*(3-2*t), clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v)), step = (a, b, v) => soft(clamp((v-a)/(b-a)));
  function noise(x, y){
    const i = Math.floor(x), j = Math.floor(y), u = soft(x-i), v = soft(y-j);
    return (rnd(i,j)*(1-u) + rnd(i+1,j)*u)*(1-v) + (rnd(i,j+1)*(1-u) + rnd(i+1,j+1)*u)*v;
  }
  const fbm = (x, y, n) => { let s = 0, a = .5, t = 0; for (let k=0;k<n;k++){ s += a*noise(x, y+k*17); t += a; a *= .5; x *= 2.03; y *= 2.03; } return s/t; };
  // perfil de una sierra: crestas afiladas y cada vez más finas
  const sierra = (q, seed, n) => { let s = 0, a = .56, t = 0, f = 1; for (let k=0;k<n;k++){ const r = 1 - Math.abs(noise(q*f, seed+k*31)*2-1); s += a*r*r; t += a; a *= .46; f *= 2.13; } return s/t; };
  const rgb = c => [1,3,5].map(i => parseInt(c.substr(i,2),16)), rgba = (c, a) => `rgba(${rgb(c)},${a})`;
  const sheet = (w, h) => Object.assign(document.createElement("canvas"), {width:Math.max(1, Math.round(w)), height:Math.max(1, Math.round(h))});
  // alto y base (en alturas de cielo), escala, semilla, detalle, dónde está el macizo y su ancho, distancia (0 lejos, 1 cerca)
  const RANGES = [{amp:.50, base:.06, f:1.05, seed:3, n:6, at:.25, wide:1.5, near:.20}, {amp:.36, base:.05, f:1.35, seed:58, n:6, at:-1.75, wide:1.25, near:.38}, {amp:.27, base:.04, f:1.7, seed:91, n:5, at:1.55, wide:1.1, near:.56}, {amp:.13, base:.035, f:1.5, seed:140, n:4, at:-.5, wide:2.6, near:.76}];

  let last = {key:"", back:null, glass:null};
  function draw(w, H, hor, C, sun, night, dpr){
    const back = sheet(w*dpr, H*dpr), g = back.getContext("2d"); g.scale(dpr, dpr);
    const [s1,s2,s3] = C, haze = mixc(s3, s2, .22), deep = mixc(mixc(s1, "#0b1f24", .55), "#000000", night*.25), warm = night > .5 ? "#cfd6ea" : mixc(s3, "#fff1cf", .55);
    // cielo: el color del horizonte llega hasta los montes
    const sky = g.createLinearGradient(0, 0, 0, hor); [[0,s1],[.34,mixc(s1,s2,.72)],[.62,mixc(s2,s3,.30)],[.86,mixc(s2,s3,.82)],[1,s3]].forEach(([k,c]) => sky.addColorStop(k, c)); g.fillStyle = sky; g.fillRect(0, 0, w, H);
    const glow = (r, a, c) => { const k = g.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, r); [[0,a],[.18,a*.62],[.45,a*.22],[1,0]].forEach(([o,v]) => k.addColorStop(o, rgba(c, v))); g.fillStyle = k; g.fillRect(0, 0, w, hor); };
    if (night > 0) for (let i=0;i<150;i++){ const x = rnd(i,7)*w, y = rnd(i,8)**1.3*hor*.8, b = rnd(i,9)**5; g.globalAlpha = night*(.22+b*.7)*(1-y/hor*.7); g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, .45+b*.85, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (sun.day){ glow(hor*2.4, .42, warm); glow(hor*.62, .62, "#fff3d2"); } else { glow(hor*1.5, .24*Math.max(.4, night), "#dfe6ff"); glow(hor*.34, .34, "#eef1ff"); };
    // nubes altas, finas y tumbadas, más claras hacia el sol
    const cw = Math.ceil(w/3), ch = Math.ceil(hor/3), cl = sheet(cw, ch), cg = cl.getContext("2d"), cd = cg.createImageData(cw, ch), lit = rgb(mixc(warm, "#ffffff", .45)), dim = rgb(mixc(s2, s3, .55));
    for (let y=0;y<ch;y++) for (let x=0;x<cw;x++){
      const q = (x*3-w*.7)/hor, v = y*3/hor, bend = fbm(q*1.1, v*3+40, 2)-.5, d = fbm(q*.95+bend*.9, v*5.5+bend*1.6+(q*.35), 5);
      const a = step(.50, .76, d)*step(.02, .22, v)*(1-step(.62, .95, v)), l = clamp(1 - Math.hypot(x*3-sun.x, (y*3-sun.y)*1.5)/(hor*2.4)), o = (y*cw+x)*4;
      for (let k=0;k<3;k++) cd.data[o+k] = dim[k] + (lit[k]-dim[k])*(.25+.75*l); cd.data[o+3] = a*(night > .5 ? 46 : 150);
    }
    cg.putImageData(cd, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(cl, 0, 0, cw*3, ch*3);
    if (sun.day){ const r = 15; glow(r*3.4, .55, "#fff6dc"); g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(sun.x, sun.y, r, 0, 7); g.fill(); }
    // cordilleras, de la más lejana a la más cercana
    RANGES.forEach((R, i) => {
      const crest = new Float32Array(Math.ceil(w)+3), form = new Float32Array(crest.length);
      for (let x=0;x<crest.length;x++){
        const q = (x-w*.7)/hor, e = .30 + .70*Math.exp(-(((q-R.at)/R.wide)**2)), up = n => hor*(R.base + R.amp*e*sierra(q*R.f+R.seed, R.seed, n));
        crest[x] = hor - up(R.n); form[x] = up(3);
      }
      const top = Math.min(...crest), L = sheet(w*dpr, (hor-top+2)*dpr), l = L.getContext("2d"), c = mixc(haze, deep, R.near); l.scale(dpr, dpr); l.translate(0, -top);
      l.beginPath(); l.moveTo(0, hor+2); for (let x=0;x<crest.length;x++) l.lineTo(x, crest[x]); l.lineTo(crest.length, hor+2); l.closePath();
      const body = l.createLinearGradient(0, top, 0, hor); body.addColorStop(0, c); body.addColorStop(.45, mixc(c, haze, .16)); body.addColorStop(1, mixc(c, haze, .72)); l.fillStyle = body; l.fill();
      // laderas: una al sol y otra en sombra, partidas por aristas irregulares
      const fw = Math.ceil(w/2), fh = Math.ceil((hor-top)/2), F = sheet(fw, fh), f = F.getContext("2d"), fd = f.createImageData(fw, fh), hi = rgb(mixc(warm, haze, .25)), lo = rgb(mixc(deep, s1, .35)), force = (night > .5 ? .34 : .62)*(1-i*.13);
      for (let y=0;y<fh;y++) for (let x=0;x<fw;x++){
        const py = top+y*2, d = (py-crest[x*2])/hor; if (d < -.02) continue;
        const q = (x*2-w*.7)/hor, j = (fbm(q*9, d*14+R.seed, 3)-.5)*hor*.30*(.25+d*3), a = clamp(Math.round(x*2+j), 5, w-6), slope = (form[a+5]-form[a-5])/10, side = Math.sign(sun.x-x*2)*Math.min(1, Math.abs(sun.x-x*2)/60);
        const k = clamp(-slope*side*1.9 + (fbm(q*22, d*30+R.seed, 2)-.5)*.7, -1, 1), v = force*Math.abs(k)*(1-step(.05, .34, d)), o = (y*fw+x)*4, p = k > 0 ? hi : lo;
        fd.data[o] = p[0]; fd.data[o+1] = p[1]; fd.data[o+2] = p[2]; fd.data[o+3] = v*255;
      }
      f.putImageData(fd, 0, 0); l.globalCompositeOperation = "source-atop"; l.imageSmoothingQuality = "high"; l.drawImage(F, 0, top, fw*2, fh*2);
      if (sun.day){ const k = l.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, hor*1.5); k.addColorStop(0, rgba(warm, .5*(1-R.near*.6))); k.addColorStop(1, rgba(warm, 0)); l.fillStyle = k; l.fillRect(0, top, w, hor-top+2); }
      g.drawImage(L, 0, top, w, hor-top+2);
      // niebla en el valle, a jirones
      const mw = Math.ceil(w/4), mh = Math.ceil(hor*.26/4), M = sheet(mw, mh), m = M.getContext("2d"), md = m.createImageData(mw, mh), mc = rgb(mixc(haze, "#ffffff", .12*(1-night)));
      for (let y=0;y<mh;y++) for (let x=0;x<mw;x++){ const v = y/mh, o = (y*mw+x)*4; for (let k=0;k<3;k++) md.data[o+k] = mc[k]; md.data[o+3] = 255*(.52-i*.09)*step(0, .75, v)*step(.28, .72, fbm((x*4-w*.7)/hor*1.3+i*9, v*1.6+i*5, 3)); }
      m.putImageData(md, 0, 0); g.drawImage(M, 0, hor*.74, mw*4, hor*.26);
    });
    // la orilla, con su arboleda
    const bank = mixc(deep, s1, .22); g.fillStyle = bank; g.beginPath(); g.moveTo(0, hor+1); for (let x=0;x<=w+4;x+=4) g.lineTo(x, hor-2.5-5*fbm((x-w*.7)/hor*2.2, 9, 3)); g.lineTo(w+4, hor+1); g.closePath(); g.fill();
    for (let x=-4, i=0; x<w+6; i++){
      const q = (x-w*.7)/hor, wood = step(.40, .66, fbm(q*1.15+4, 21, 3)), t = hor*(.028+.085*wood*(.55+.65*rnd(i,3))), r = t*(.17+.10*rnd(i,4)), b = hor-1.5;
      if (wood > .06){ g.beginPath(); g.moveTo(x, b-t); for (let k=1;k<=4;k++){ g.lineTo(x+r*k/4*1.05, b-t*(1-k/4.2)); g.lineTo(x+r*k/4*.62, b-t*(1-k/4.2)-t*.015); } g.lineTo(x, b); for (let k=4;k>=1;k--){ g.lineTo(x-r*k/4*.62, b-t*(1-k/4.2)-t*.015); g.lineTo(x-r*k/4*1.05, b-t*(1-k/4.2)); } g.closePath(); g.fill(); }
      x += 2.2 + 5*rnd(i,5) + (1-wood)*5;
    }
    // el reflejo: lo mismo del revés, con el temblor del agua
    const deepW = H-hor, G = sheet(w*dpr, deepW*dpr), r = G.getContext("2d");
    for (let y=0;y<G.height;y++){ const p = y/dpr, src = Math.round((hor-1-p*1.15)*dpr); if (src < 0) break; r.drawImage(back, 0, src, back.width, 1, Math.sin(p*.9+Math.sin(p*.23)*3)*p*.045*dpr, y, back.width, 1); }
    r.globalCompositeOperation = "destination-in"; const fade = r.createLinearGradient(0, 0, 0, G.height); fade.addColorStop(0, "rgba(0,0,0,.62)"); fade.addColorStop(.5, "rgba(0,0,0,.34)"); fade.addColorStop(1, "rgba(0,0,0,0)"); r.fillStyle = fade; r.fillRect(0, 0, G.width, G.height);
    return {back, glass:G};
  }
  // Solo se vuelve a dibujar si cambia la luz o el tamaño
  return (el, sun) => {
    const w = el.clientWidth, H = el.clientHeight, sea = el.querySelector(".sea"), hor = H - sea.clientHeight, st = el.style, C = ["--s1","--s2","--s3"].map(v => st.getPropertyValue(v).trim()), night = +st.getPropertyValue("--night"), dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = [w,H,hor,C,night,dpr,Math.round(sun.x),Math.round(sun.y),sun.day].join(); if (key !== last.key) last = {key, ...draw(w, H, hor, C, sun, night, dpr)};
    last.back.className = "vista"; last.glass.className = "glass"; el.prepend(last.back); sea.replaceChildren(last.glass);
  };
})();
