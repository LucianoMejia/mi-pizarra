// Prepara las muestras para entrenar el reconocedor de fórmulas a mano (después: python amano.py).
//   node entrenamiento/amano.js ujipenchars2.txt carpeta-de-salida
// Letras y números: UJI Pen Characters (Version 2), UCI, CC BY 4.0 — https://archive.ics.uci.edu/dataset/177
// Lo que ahí no está (√ Σ ∫ π ∞ …) se dibuja con plantillas deformadas; + = ± ≤ se arman con rayas reales.
const fs = require('fs'), path = require('path'), { rasgos, ENTRA } = require('../amano.js');
let sem = 12345; const azar = () => (sem = (sem * 16807) % 2147483647) / 2147483647, ent = (a, b) => a + (b - a) * azar(), uno = (l) => l[Math.floor(azar() * l.length)];
const gauss = () => Math.sqrt(-2 * Math.log(azar() + 1e-9)) * Math.cos(2 * Math.PI * azar());
const LETRAS = [...'0123456789abcdefghijkmnpqrstuvwxyz-()<>,'];
function leerUji(archivo) {
  const l = fs.readFileSync(archivo, 'latin1').split(/\r?\n/), m = {}; let s = null;
  for (const r of l) { const w = r.match(/^WORD (\S+) \w+_W(\d+)-/); if (w) { s = { w: +w[2], set: r.split(' ')[2].slice(0, 7), t: [] }; (m[w[1]] ||= []).push(s); continue; } const p = r.match(/^\s+POINTS \d+ # (.*)/); if (p) { const v = p[1].trim().split(/\s+/).map(Number), t = []; for (let i = 0; i < v.length; i += 2) t.push([v[i], v[i + 1]]); s.t.push(t); } }
  return m;
}
const caja = (ts) => { const x = ts.flat().map((p) => p[0]), y = ts.flat().map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const poner = (ts, x, y, w, h) => { const b = caja(ts), kx = w / Math.max(b[2] - b[0], 1), ky = h / Math.max(b[3] - b[1], 1); return ts.map((t) => t.map((p) => [x + (p[0] - b[0]) * kx, y + (p[1] - b[1]) * ky])); };
const escalar = (ts, h, x, y) => { const b = caja(ts), k = h / Math.max(b[3] - b[1], (b[2] - b[0]) * 0.3, 1); return ts.map((t) => t.map((p) => [x + (p[0] - b[0]) * k, y + (p[1] - b[1]) * k])); };
const girar = (ts, a) => ts.map((t) => t.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]));
// Curva suave por puntos de control, cada uno movido un poco.
function curva(c, d = 0.05) { const p = c.map(([x, y]) => [x + gauss() * d, y + gauss() * d]), o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], e = p[i + 1], f = p[i + 2] || e; for (let k = 0; k < 8; k++) { const t = k / 8, g = (j) => 0.5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - f[j]) * t * t + (3 * b[j] - a[j] - 3 * e[j] + f[j]) * t * t * t); o.push([g(0) * 100, g(1) * 100]); } } o.push([p[p.length - 1][0] * 100, p[p.length - 1][1] * 100]); return o; }
const recta = (c, d = 0.04) => { const p = c.map(([x, y]) => [(x + gauss() * d) * 100, (y + gauss() * d) * 100]), o = []; for (let i = 1; i < p.length; i++) for (let k = 0; k < 8; k++) o.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / 8, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / 8]); o.push(p[p.length - 1]); return o; };
function inventar(raya) { // raya(): un guion real
  const barra = (x, y, w) => poner(raya(), x, y, w, w * ent(0, 0.12)), palo = (x, y, h) => { const t = girar(raya(), Math.PI / 2 + gauss() * 0.08); return poner(t, x, y, Math.max(1, h * ent(0, 0.12)), h); };
  const mas = (x, y, l) => { const v = palo(x + l * ent(0.38, 0.6), y, l * ent(0.8, 1.25)), h = barra(x, y + l * ent(0.36, 0.62), l); return azar() < 0.5 ? [...h, ...v] : [...v, ...h]; };
  const angulo = (s) => (azar() < 0.8 ? curva([[s > 0 ? 0 : 1, 0], [s > 0 ? 1 : 0, 0.45], [s > 0 ? 0 : 1, 0.9]], 0.03) : recta([[s > 0 ? 0 : 1, 0], [s > 0 ? 1 : 0, 0.45], [s > 0 ? 0 : 1, 0.9]], 0.03));
  return {
    '+': () => mas(0, 0, 100), '=': () => [...barra(0, 0, 100), ...barra(ent(-12, 12), ent(20, 60), 100 * ent(0.8, 1.2))],
    masmenos: () => [...mas(0, 0, 100), ...barra(ent(-12, 12), ent(112, 145), 100 * ent(0.8, 1.15))],
    menorigual: () => [angulo(-1), ...barra(ent(-8, 12), ent(100, 130), 100 * ent(0.8, 1.15))], mayorigual: () => [angulo(1), ...barra(ent(-8, 12), ent(100, 130), 100 * ent(0.8, 1.15))],
    raiz: () => { const W = Math.exp(ent(Math.log(0.9), Math.log(8))), g = ent(0.15, 0.35), c = [[0, ent(0.45, 0.7)], [g * 0.5, ent(0.4, 0.6)], [g, 1], [g * 2 + ent(-0.05, 0.1), 0], [g * 2 + W, ent(-0.06, 0.06)]]; if (azar() < 0.35) c.shift(); if (azar() < 0.2) c.push([g * 2 + W, ent(0.08, 0.2)]); return azar() < 0.88 ? [recta(c, 0.025)] : [recta(c.slice(0, -1), 0.025), recta([[g * 2, 0], [g * 2 + W, 0]], 0.025)]; },
    suma: () => { const c = [[0.8, 0.1], [0.75, 0], [0, 0], [0.45, 0.5], [0, 1], [0.8, 1], [0.85, 0.88]]; const k = c.slice(azar() < 0.5 ? 1 : 0, azar() < 0.5 ? 6 : 7); return azar() < 0.75 ? [recta(k, 0.04)] : [recta([[0.8, 0], [0, 0]]), recta([[0, 0], [0.45, 0.5], [0, 1], [0.8, 1]])]; },
    integral: () => [curva([[0.55, 0.12], [0.45, 0], [0.33, 0.12], [0.28, 0.5], [0.22, 0.88], [0.1, 1], [0, 0.88]].map(([x, y]) => [x * ent(0.8, 1.2), y * 1.3]), 0.025)],
    pi: () => { const a = curva([[0.28, 0.05], [0.25, 0.5], [ent(0.1, 0.24), 0.95]], 0.03), b = curva([[0.68, 0.05], [0.66, 0.6], [0.72, 0.92], [ent(0.75, 0.9), 0.88]], 0.03), t = azar() < 0.6 ? recta([[0, 0.05], [0.95, 0]], 0.04) : curva([[0, 0.18], [0.12, 0.02], [0.5, 0.04], [0.95, 0]], 0.03); return azar() < 0.5 ? [a, b, t] : [t, a, b]; },
    theta: () => { const w = ent(0.5, 0.8), e = [], a0 = ent(-2.2, -1); for (let k = 0; k <= 9; k++) e.push([w / 2 + w / 2 * Math.cos(a0 - k * 2 * Math.PI / 9), 0.5 + 0.5 * Math.sin(a0 - k * 2 * Math.PI / 9)]); return [curva(e, 0.025), recta([[0.05, 0.5], [w - 0.05, 0.5]], 0.035)]; },
    infinito: () => { const e = [], s = azar() < 0.5 ? 1 : -1, f = ent(0, 6.28), h = ent(0.32, 0.6); for (let k = 0; k <= 16; k++) { const t = f + s * k * 2 * Math.PI / 16; e.push([Math.sin(t), h * Math.sin(2 * t) * 0.8]); } return [curva(e, 0.03)]; },
    alfa: () => [curva([[1, 0.05], [0.72, 0.6], [0.35, 1], [0, 0.55], [0.32, 0.02], [0.68, 0.5], [1, 1]], 0.035)],
    '/': () => [recta([[ent(0.35, 0.8), 0], [0, 1]], 0.03)], entre: () => [...barra(0, 45, 100), ...[[45, 5], [45, 85]].map(([x, y]) => curva([[x / 100, y / 100], [x / 100 + 0.04, y / 100 + 0.04]], 0.02))],
    flecha: () => (azar() < 0.6 ? [recta([[0, 0.3], [1.2, 0.3]], 0.03), recta([[0.9, 0.05], [1.22, 0.3], [0.9, 0.55]], 0.03)] : [recta([[0, 0.3], [1.2, 0.3], [0.9, 0.05]], 0.03), recta([[1.2, 0.3], [0.9, 0.55]], 0.03)])
  };
}
function deformar(ts, k = 1) {
  const a = gauss() * 0.09 * k, sh = gauss() * 0.14 * k, ex = Math.exp(gauss() * 0.14 * k), b = caja(ts), L = Math.max(b[2] - b[0], b[3] - b[1], 1), f = ent(0, 6.28), g = ent(0, 6.28), m = L * 0.02 * k;
  return ts.map((t) => t.map(([x, y]) => { x = (x - b[0]) * ex + sh * (y - b[1]) + m * Math.sin(f + (y - b[1]) / L * 5); y = y - b[1] + m * Math.sin(g + (x) / L * 5); return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; }));
}
const PRUEBA = (s) => s.w % 5 === 0; // una de cada cinco personas queda fuera del entrenamiento
module.exports = { leerUji, inventar, deformar, LETRAS, PRUEBA, caja, poner, escalar, azar, ent, uno, gauss };
if (require.main === module) {
  const [, , entrada, salida] = process.argv, uji = leerUji(entrada), fuera = { ent: [], pru: [] };
  const clases = [...LETRAS, ...Object.keys(inventar(() => [])), 'nada'];
  for (const parte of ['ent', 'pru']) {
    const de = (c) => uji[c].filter((s) => PRUEBA(s) === (parte === 'pru')).map((s) => s.t), guion = de('-'), inv = inventar(() => uno(guion)), n = parte === 'ent' ? 14 : 1, mete = (c, ts) => fuera[parte].push([clases.indexOf(c), rasgos(ts)]);
    for (const c of LETRAS) for (const t of de(c)) { if (!t.length || !t[0].length) continue; mete(c, t); for (let i = 1; i < n; i++) mete(c, deformar(t)); }
    for (const c in inv) for (let i = 0; i < (parte === 'ent' ? 1300 : 40); i++) mete(c, deformar(inv[c](), 0.7));
    // «nada»: dos símbolos vecinos tomados por uno, para aprender a separarlos
    const banco = [...LETRAS.filter((c) => c !== ',').flatMap((c) => de(c).filter((t) => t.length && t[0].length)), ...guion, ...guion];
    // y una fracción chica entera, que se parece a ±
    const cifras = [...'0123456789abcnxy'].flatMap((c) => de(c).filter((t) => t.length && t[0].length));
    for (let i = 0; i < (parte === 'ent' ? 5000 : 150); i++) { const a = escalar(uno(cifras), 100, 0, 0), b = escalar(uno(cifras), 100, ent(-15, 15), ent(135, 180)), W = Math.max(caja(a)[2], caja(b)[2]), ts = [...a, ...poner(uno(guion), ent(-30, -5), ent(112, 125), W * ent(1.1, 1.6) + 20, ent(0, 8)), ...(azar() < 0.75 ? b : [])]; if (ts.length <= 4) mete('nada', deformar(ts, 0.6)); }
    for (let i = 0; i < (parte === 'ent' ? 9000 : 300); i++) {
      const a = escalar(uno(banco), 100, 0, 0), b0 = uno(banco), ba = caja(a), t = azar(); let ts;
      if (t < 0.55) ts = [...a, ...escalar(b0, 100 * ent(0.7, 1.2), ba[2] + ent(5, 45), ent(-15, 25))]; else if (t < 0.75) ts = [...a, ...escalar(b0, 100 * ent(0.4, 0.65), ba[2] + ent(0, 25), azar() < 0.6 ? ent(-45, -5) : ent(65, 95))]; else ts = [...a, ...poner(uno(guion), ent(-60, 0), azar() < 0.5 ? ent(112, 140) : ent(-40, -12), ent(110, 260), ent(0, 8))];
      if (ts.length > 4 || a.length + 0 === ts.length) continue; const ja = caja(a); if ((ja[3] - ja[1]) < 25) continue; mete('nada', deformar(ts, 0.6));
    }
  }
  fs.mkdirSync(salida, { recursive: true });
  for (const k in fuera) { const l = fuera[k], x = new Float32Array(l.length * ENTRA), y = new Uint8Array(l.length); l.forEach(([c, f], i) => { y[i] = c; x.set(f, i * ENTRA); }); fs.writeFileSync(path.join(salida, k + '.x'), Buffer.from(x.buffer)); fs.writeFileSync(path.join(salida, k + '.y'), y); console.log(k, l.length); }
  fs.writeFileSync(path.join(salida, 'clases.json'), JSON.stringify(clases));
}
