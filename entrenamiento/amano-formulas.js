// Mide el reconocedor con fórmulas completas armadas con letra de una misma persona (que no se usó al entrenar).
//   node entrenamiento/amano-formulas.js ujipenchars2.txt [veces] [entrena|prueba]
const M = require('./amano.js'), A = require('../amano.js'), { caja, ent, uno, gauss, azar } = M;
A.cargar(require('../modelo/amano.json'));
const uji = M.leerUji(process.argv[2]), VECES = +process.argv[3] || 40, PRU = process.argv[4] !== 'entrena';
const personas = [...new Set(uji.a.filter((s) => M.PRUEBA(s) === PRU).map((s) => s.set + s.w))], CON_COLA = 'gjpqy', BAJAS = 'acemnrsuvwxz';
let P; const de = (c) => uno(uji[c].filter((s) => s.set + s.w === P)).t, inv = M.inventar(() => de('-'));
// Una caja con trazos (en orden) y su eje: y = 0 es el renglón, h = 100 es un número.
const mueve = (q, x, y, k = 1) => ({ t: q.t.map((t) => t.map((p) => [x + p[0] * k, y + p[1] * k])), w: q.w * k, a: q.a * k, b: q.b * k });
function sim(c) {
  const t = uji[c] ? de(c) : inv[c](), b = caja(t), W = b[2] - b[0], H = b[3] - b[1]; let y1 = -100, h = 100;
  if (BAJAS.includes(c) || c === 'pi' || c === 'alfa') { h = 62; y1 = -62; } else if (CON_COLA.includes(c)) { h = 100; y1 = -62; } else if ('()'.includes(c)) { h = 130; y1 = -112; } else if ('+<>'.includes(c)) { h = 58; y1 = -72; } else if (c === 'masmenos') { h = 75; y1 = -85; } else if (c === 'menorigual' || c === 'mayorigual') { h = 70; y1 = -80; } else if (c === 'infinito') { h = 45; y1 = -60; } else if (c === 'flecha') { h = 35; y1 = -60; }
  let k = h / Math.max(H, 1); if (c === '-') { k = 60 / Math.max(W, 1); y1 = -45; h = H * k; } else if (c === '=') { k = 60 / W; h = H * k; y1 = -42 - h / 2; } else if (c === 'suma') { h = 150; y1 = -125; k = h / H; } else if (c === 'integral') { h = 190; y1 = -145; k = h / H; }
  k *= Math.exp(gauss() * 0.08); y1 += gauss() * 5; return { t: t.map((s) => s.map((p) => [(p[0] - b[0]) * k, y1 + (p[1] - b[1]) * k])), w: W * k, a: y1, b: y1 + H * k };
}
const fila = (l) => { let x = 0, a = Infinity, b = -Infinity; const t = []; for (const q of l) { const m = mueve(q, x, gauss() * 3); t.push(...m.t); x += q.w + ent(14, 34); a = Math.min(a, m.a); b = Math.max(b, m.b); } return { t, w: x - 24, a, b }; };
const S = (...cs) => fila(cs.map((c) => (typeof c === 'string' ? sim(c) : c)));
const T = (s) => S(...s);
const sup = (b, e) => { const m = mueve(e, b.w + ent(4, 14), Math.min(b.a, -62) + ent(6, 20) - e.b * 0.55, 0.55); return { t: [...b.t, ...m.t], w: b.w + 10 + m.w, a: m.a, b: b.b }; };
const sub = (b, e) => { const m = mueve(e, b.w + ent(2, 10), ent(28, 40), 0.5); return { t: [...b.t, ...m.t], w: b.w + 6 + m.w, a: b.a, b: m.b }; };
const frac = (n, d) => { const W = Math.max(n.w, d.w) + ent(20, 50), y = -45 + gauss() * 4, r = M.poner(de('-'), 0, y - 2, W, ent(1, 6)), N = mueve(n, (W - n.w) / 2, y - ent(16, 34) - n.b), D = mueve(d, (W - d.w) / 2, y + ent(18, 36) - d.a); return { t: [...N.t, ...r, ...D.t], w: W, a: N.a, b: D.b }; };
const raiz = (q) => { const g = ent(40, 65), a = q.a - ent(12, 28), b = q.b + ent(-6, 8), w = q.w + ent(8, 25), r = [[0, (a + b) / 2 + 10], [g * 0.3, (a + b) / 2], [g * 0.55, b], [g * 0.95, a], [g + w, a + gauss() * 4]], t = []; for (let i = 1; i < r.length; i++) for (let k = 0; k < 9; k++) t.push([r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / 9, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / 9]); t.push(r[4]); const m = mueve(q, g + 6, 0); return { t: [t, ...m.t], w: g + w, a, b }; };
const lim = (g, ab, ar) => { const G = sim(g), B = mueve(ab, 0, 0, 0.5), H = mueve(ar, 0, 0, 0.5), c = G.w / 2, b = mueve(B, c - B.w / 2 + 20, G.b + ent(14, 28) - B.a), h = mueve(H, c - H.w / 2 + 20, G.a - ent(14, 28) - H.b), G2 = mueve(G, 20, 0); return { t: [...G2.t, ...b.t, ...h.t], w: Math.max(G.w + 20, b.w + 10), a: h.a, b: b.b }; };
const F = {
  'x^{2}+3x-4=0': () => S(sup(sim('x'), sim('2')), '+', '3', 'x', '-', '4', '=', '0'),
  'y=2x+1': () => T('y=2x+1'), '25+17=42': () => T('25+17=42'), 'f(x)=3x-5': () => T('f(x)=3x-5'),
  '\\frac{x+1}{2}': () => frac(T('x+1'), T('2')), '\\frac{3}{4}+\\frac{1}{2}': () => S(frac(T('3'), T('4')), '+', frac(T('1'), T('2'))),
  '\\sqrt{x+1}': () => raiz(T('x+1')), 'a^{2}+b^{2}=c^{2}': () => S(sup(sim('a'), sim('2')), '+', sup(sim('b'), sim('2')), '=', sup(sim('c'), sim('2'))),
  'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}': () => S('x', '=', frac(S('-', 'b', 'masmenos', raiz(S(sup(sim('b'), sim('2')), '-', '4', 'a', 'c'))), T('2a'))),
  '\\sum_{i=1}^{n}i': () => S(lim('suma', T('i=1'), T('n')), 'i'), '\\int_{0}^{1}xdx': () => S(lim('integral', T('0'), T('1')), 'x', 'd', 'x'),
  '\\sin x': () => T('sinx'), '\\pi r^{2}': () => S('pi', sup(sim('r'), sim('2'))), 'x_{1}+x_{2}': () => S(sub(sim('x'), sim('1')), '+', sub(sim('x'), sim('2'))),
  'e^{x+1}': () => sup(sim('e'), T('x+1')), 'x\\geq2': () => S('x', 'mayorigual', '2'), '(x-2)(x+3)': () => T('(x-2)(x+3)')
};
let bien = 0, todas = 0, ms = 0; const verbo = process.argv[5];
for (const [tex, f] of Object.entries(F)) { if (!f) continue; let ok = 0; const mal = {};
  for (let i = 0; i < VECES; i++) { P = personas[i % personas.length]; const q = f(), t0 = process.hrtime.bigint(), r = A.reconocer(q.t).tex; ms += Number(process.hrtime.bigint() - t0) / 1e6; const n = (s) => s.replace(/ /g, ''); if (n(r) === n(tex)) ok++; else mal[r] = (mal[r] || 0) + 1; }
  bien += ok; todas += VECES; console.log(`${String(Math.round(ok / VECES * 100)).padStart(3)} %  ${tex}   ${Object.entries(mal).sort((a, b) => b[1] - a[1]).slice(0, verbo ? 8 : 3).map(([s]) => s).join('   ')}`); }
console.log(`fórmulas perfectas: ${(bien / todas * 100).toFixed(1)} %   (${personas.length} personas, ${(ms / todas).toFixed(1)} ms cada una)`);
