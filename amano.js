/* =====================================================================
   Mi Pizarra — fórmulas escritas a mano: de símbolos con su sitio a LaTeX.
   Entra una lista de { s: símbolo, b: [x1, y1, x2, y2] } y sale el texto.
   No sabe de trazos: quién es cada símbolo lo decide el reconocedor.
     s: '0'…'9', letras, + - = ( ) / . , < > y nombres: 'raiz' 'suma' 'integral'
        'pi' 'theta' 'infinito' 'por' 'entre' 'masmenos' 'menorigual' 'mayorigual' 'distinto' 'flecha'
   ===================================================================== */
((raiz) => {
'use strict';
const TEX = { por: '\\times', entre: '\\div', masmenos: '\\pm', menorigual: '\\leq', mayorigual: '\\geq', distinto: '\\neq', flecha: '\\to', pi: '\\pi', theta: '\\theta', alfa: '\\alpha', beta: '\\beta', delta: '\\Delta', infinito: '\\infty', suma: '\\sum', integral: '\\int', '·': '\\cdot' };
const OPERA = new Set(['+', '-', '=', '<', '>', 'por', 'entre', 'masmenos', 'menorigual', 'mayorigual', 'distinto', 'flecha', '·']);
const BAJAS = new Set([...'acemnorsuvwxz', 'alfa', 'pi']), COLGADAS = new Set([...'gjpqy']); // sin palo; con cola
const PARECE = { l: '1', o: '0', s: '5', g: '9' }; // en una función, «1n» es ln
const FUNCIONES = ['arcsin', 'arccos', 'arctan', 'sin', 'cos', 'tan', 'log', 'lim', 'ln', 'sen'];
const cx = (q) => (q.b[0] + q.b[2]) / 2, cy = (q) => (q.b[1] + q.b[3]) / 2, an = (q) => q.b[2] - q.b[0], al = (q) => q.b[3] - q.b[1];
const caja = (l) => l.reduce((c, q) => [Math.min(c[0], q.b[0]), Math.min(c[1], q.b[1]), Math.max(c[2], q.b[2]), Math.max(c[3], q.b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
const mediana = (l) => { const o = [...l].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; };

// Dónde se apoya un símbolo y qué tan alto es su cuerpo: una «x» y una «b» en la misma línea no miden lo mismo.
function linea(q) {
  const [, y1, , y2] = q.b, h = y2 - y1;
  if (q.tex) return { base: q.eje + q.cuerpo / 2, alto: q.cuerpo };
  if (BAJAS.has(q.s)) return { base: y2, alto: h * 1.55 };
  if (COLGADAS.has(q.s)) return { base: y2 - h * 0.35, alto: h * 1.1 };
  return { base: y2, alto: h };
}

// 1 = exponente, -1 = subíndice, 0 = en la misma línea
function posicion(ant, q, previo) { // previo: el último símbolo del exponente que se venía escribiendo
  if (OPERA.has(ant.s) || '(,.'.includes(ant.s) || ant.s === 'suma' || ant.s === 'integral') return 0;
  const a = linea(ant), medio = a.base - a.alto / 2, c = cy(q), chico = al(q) < a.alto * 0.95 || OPERA.has(q.s);
  if (!chico) return 0;
  if (OPERA.has(q.s)) return c < a.base - a.alto * 0.88 || (previo && c < previo.b[3] - al(previo) * 0.12) ? 1 : c > a.base + a.alto * 0.12 ? -1 : 0;
  const l = linea(q);
  if (l.base < medio + a.alto * 0.12) return 1;
  if (q.s !== ',' && q.s !== '.' && c > a.base - a.alto * 0.12 && l.base > a.base + a.alto * 0.1 && q.b[1] > a.base - a.alto * 0.42) return -1;
  return 0;
}

// Junta en un solo símbolo lo que tiene otros encima, debajo o dentro.
function agrupar(l) {
  // Fracciones: de la raya más ancha a la más corta, para que la de afuera se lleve a las de adentro.
  for (const r of l.filter((q) => q.s === '-').sort((a, b) => an(b) - an(a))) {
    if (!l.includes(r)) continue;
    const m = Math.min(an(r) * 0.08, mediana(l.filter((q) => !OPERA.has(q.s) && q.s !== 'raiz').map(al)) * 0.2), sobre = l.filter((q) => q !== r && cx(q) > r.b[0] - m && cx(q) < r.b[2] + m && an(q) < an(r) * 1.25), arriba = sobre.filter((q) => cy(q) < cy(r)), abajo = sobre.filter((q) => cy(q) > cy(r));
    if (!arriba.length || !abajo.length) continue;
    // Una raíz que envuelve a la fracción no es parte de ella.
    const n = leer(arriba), d = leer(abajo), hijos = [...arriba, ...abajo], b = caja([r, ...hijos]), h = mediana(hijos.map(al));
    l = l.filter((q) => q !== r && !hijos.includes(q)); l.push({ s: 'frac', b, tex: `\\frac{${n}}{${d}}`, eje: cy(r), cuerpo: Math.max(h, 1), alto: true });
  }
  return l;
}
function raices(l) {
  for (const r of l.filter((q) => q.s === 'raiz').sort((a, b) => an(a) - an(b))) {
    const dentro = l.filter((q) => q !== r && cx(q) > r.b[0] + an(r) * 0.12 && cx(q) < r.b[2] + an(r) * 0.05 && cy(q) > r.b[1] - al(r) * 0.22 && cy(q) < r.b[3] + al(r) * 0.15 && an(q) < an(r));
    const indice = l.filter((q) => q !== r && !dentro.includes(q) && /^[0-9n]$/.test(q.s) && al(q) < al(r) * 0.55 && cx(q) > r.b[0] - al(q) && cx(q) < r.b[0] + Math.min(an(r) * 0.3, al(r)) && cy(q) < r.b[1] + al(r) * 0.55);
    const tex = `\\sqrt${indice.length ? `[${leer(indice)}]` : ''}{${leer(dentro)}}`, todo = [r, ...dentro, ...indice];
    l = l.filter((q) => !todo.includes(q)); l.push({ s: 'raizhecha', b: caja([r, ...dentro]), tex, eje: cy(r), cuerpo: al(r) * 0.8 });
  }
  return l;
}
function limites(l) { // Σ y ∫ con lo que va encima y debajo
  for (const g of l.filter((q) => q.s === 'suma' || q.s === 'integral')) {
    const m = g.s === 'suma' ? an(g) * 0.45 : Math.max(an(g), al(g) * 0.25), cerca = l.filter((q) => q !== g && cx(q) > g.b[0] - m && cx(q) < g.b[2] + m && al(q) < al(g) * 0.6);
    const arriba = cerca.filter((q) => q.b[3] < g.b[1] + al(g) * (g.s === 'suma' ? 0.12 : 0.3)), abajo = cerca.filter((q) => q.b[1] > g.b[3] - al(g) * (g.s === 'suma' ? 0.12 : 0.3)), todo = [g, ...arriba, ...abajo];
    l = l.filter((q) => !todo.includes(q)); l.push({ s: g.s, b: g.b, tex: TEX[g.s] + (abajo.length ? `_{${leer(abajo)}}` : '') + (arriba.length ? `^{${leer(arriba)}}` : ''), eje: cy(g), cuerpo: al(g) });
  }
  return l;
}

function leer(simbolos) {
  // Lo que está dentro de una raíz se resuelve allí; las fracciones que quedan, después.
  let l = simbolos.slice();
  const anchaRaiz = Math.max(0, ...l.filter((q) => q.s === 'raiz').map(an)), anchaRaya = Math.max(0, ...l.filter((q) => q.s === '-').map(an));
  l = anchaRaiz >= anchaRaya ? agrupar(raices(l)) : raices(agrupar(l));
  l = limites(l).sort((a, b) => a.b[0] - b.b[0]);
  const fichas = [];
  for (let i = 0; i < l.length; i++) {
    const base = l[i], sube = [], baja = []; let j = i + 1, antes = null;
    for (; j < l.length; j++) {
      const p = posicion(base, l[j], antes); if (!p) break; antes = p > 0 ? l[j] : null; (p > 0 ? sube : baja).push(l[j]);
    }
    i = j - 1; fichas.push({ s: base.s, t: base.tex || TEX[base.s] || base.s, sup: sube.length ? leer(sube) : '', sub: baja.length ? leer(baja) : '' });
  }
  return escribir(fichas);
}
function escribir(f) {
  let t = '';
  for (let i = 0; i < f.length; i++) {
    // Letras seguidas que forman una función: s·i·n es sin
    const fn = FUNCIONES.find((n) => [...n].every((c, k) => f[i + k] && (f[i + k].s === c || PARECE[c] === f[i + k].s) && (k === n.length - 1 || (!f[i + k].sup && !f[i + k].sub))));
    let q = f[i], nombre = q.t;
    if (fn) { q = f[i + fn.length - 1]; nombre = fn === 'sen' ? '\\operatorname{sen}' : '\\' + fn; i += fn.length - 1; }
    if (/[a-zA-Z0-9]$/.test(nombre) && /\\[a-zA-Z]+$/.test(t)) t += ' ';
    t += nombre + (q.sub ? `_{${q.sub}}` : '') + (q.sup ? `^{${q.sup}}` : '');
  }
  return t;
}

/* ---------- Reconocedor: qué símbolo es un grupo de trazos ----------
   Se dibuja el grupo en una cuadrícula de G×G con cinco capas: cuánta tinta va en cada una de
   cuatro direcciones, y dónde empiezan y acaban los trazos. Eso entra a una red de una capa
   oculta (entrenamiento/amano.py). Un trazo es una lista de puntos [x, y]. */
const G = 10, ENTRA = G * G * 5 + 6;
const cajaDe = (ts) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const t of ts) for (const p of t) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
function rasgos(ts) {
  const f = new Float32Array(ENTRA), [x1, y1, x2, y2] = cajaDe(ts), w = Math.max(x2 - x1, 1e-6), h = Math.max(y2 - y1, 1e-6), L = Math.max(w, h);
  // Lo muy ancho o muy alto se encoge solo a medias: así un «1» no llena la cuadrícula y una raíz larga se sigue viendo.
  const ew = L * Math.sqrt(w / L), eh = L * Math.sqrt(h / L), kx = (G - 2) * ew / L / w, ky = (G - 2) * eh / L / h, ox = (G - 1 - (G - 2) * ew / L) / 2, oy = (G - 1 - (G - 2) * eh / L) / 2;
  const pon = (capa, x, y, v) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; for (const [p, q, k] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) if (p >= 0 && q >= 0 && p < G && q < G) f[capa * G * G + q * G + p] += v * k; };
  for (const t of ts) {
    const q = t.map((p) => [ox + (p[0] - x1) * kx, oy + (p[1] - y1) * ky]);
    for (let i = 1; i < q.length; i++) {
      const dx = q[i][0] - q[i - 1][0], dy = q[i][1] - q[i - 1][1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
      const ang = ((Math.atan2(dy, dx) / Math.PI * 4) + 8) % 4, c = Math.floor(ang) % 4, r = ang - Math.floor(ang), n = Math.max(1, Math.ceil(l / 0.3));
      for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, x = q[i - 1][0] + dx * u, y = q[i - 1][1] + dy * u; pon(c, x, y, (1 - r) * l / n); pon((c + 1) % 4, x, y, r * l / n); }
    }
    pon(4, q[0][0], q[0][1], 1); pon(4, q[q.length - 1][0], q[q.length - 1][1], 1);
  }
  for (let i = 0; i < G * G * 5; i++) f[i] = Math.sqrt(f[i]);
  const e = G * G * 5; f[e] = Math.max(-3, Math.min(3, Math.log(w / h))); f[e + Math.min(ts.length, 5)] = 1; return f;
}
let red = null; // { clases, oculta, a, ba, c, bc }
function cargar(m) {
  const b = (s) => { const t = atob(s), u = new Int8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); return u; };
  red = { clases: m.clases, oculta: m.oculta, a: b(m.a), ba: m.ba, c: b(m.c), bc: m.bc, ka: m.ka, kc: m.kc };
}
function clasificar(ts) { // probabilidades en el orden de red.clases
  const f = rasgos(ts), H = red.oculta, C = red.clases.length, h = Float32Array.from(red.ba);
  for (let i = 0; i < ENTRA; i++) if (f[i]) { const v = f[i], o = i * H; for (let j = 0; j < H; j++) h[j] += v * red.a[o + j] * red.ka[j]; }
  const s = Float32Array.from(red.bc); for (let j = 0; j < H; j++) if (h[j] > 0) { const v = h[j] * red.kc[j], o = j * C; for (let k = 0; k < C; k++) s[k] += v * red.c[o + k]; }
  let M = -Infinity, t = 0; for (const v of s) if (v > M) M = v; for (let k = 0; k < C; k++) t += (s[k] = Math.exp(s[k] - M)); for (let k = 0; k < C; k++) s[k] /= t; return s;
}

/* ---------- De trazos a símbolos ---------- */
const seCruzan = (a, b) => { const g = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) { const p = a[i - 1], q = a[i], r = b[j - 1], s = b[j]; if (g(p, q, r) * g(p, q, s) < 0 && g(r, s, p) * g(r, s, q) < 0) return true; } return false; };
const lejos = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const ancho = (t) => t.b[2] - t.b[0];
const tocan = (a, b, d) => lejos(a.b, b.b) <= d && (seCruzan(a.p, b.p) || a.p.some((p) => b.p.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= d)));
const igual = (a, b) => { const w = Math.min(ancho(a), ancho(b)), W = Math.max(ancho(a), ancho(b)), plano = (t) => t.b[3] - t.b[1] < ancho(t) * 0.35, s = Math.min(a.b[2], b.b[2]) - Math.max(a.b[0], b.b[0]), dy = Math.abs(cy(a) - cy(b)); return plano(a) && plano(b) && W < w * 1.7 && s > w * 0.6 && dy > w * 0.08 && dy < w * 0.9; };
const RARAS = new Set([...'cdefghijkmpqrstuvwz', 'alfa', '/', 'theta', '<', '>']); // solo si la forma lo deja claro
const SUMA_X = { x: 0.7, y: 0.2 };
const dieta = (t) => { if (t.length < 3) return t; const b = cajaDe([t]), d = Math.max(b[2] - b[0], b[3] - b[1]) / 40, o = [t[0]]; for (const p of t) { const q = o[o.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > d) o.push(p); } if (o.length < 2) o.push(t[t.length - 1]); return o; };
function separar(trazos) {
  let T = trazos.filter((t) => t.length).map((t, i) => { const p = dieta(t.length < 2 ? [t[0], t[0]] : t); return { i, p, b: cajaDe([p]) }; });
  if (!T.length) return [];
  const altos = T.map((t) => t.b[3] - t.b[1]), grandes = T.map((t) => Math.max(t.b[2] - t.b[0], t.b[3] - t.b[1])), tope = Math.max(...altos), ref = mediana(altos.filter((a) => a > tope * 0.2)) || Math.max(...grandes);
  // Lo que se retoca después (la raya de una t, un − que pasa a +) va junto a su trazo.
  for (let k = 2; k < T.length; k++) { if (T[k].b[2] - T[k].b[0] > ref * 1.6) continue; for (let j = k - 2; j >= 0; j--) if (T[j].b[2] - T[j].b[0] < ref * 1.6 && seCruzan(T[k].p, T[j].p) && !seCruzan(T[k].p, T[k - 1].p)) { const [t] = T.splice(k, 1); T.splice(j + 1, 0, t); break; } }
  // La i y la j: un palo con algo muy chico encima
  const conPunto = (a, b) => { if (a.b[1] < b.b[1]) [a, b] = [b, a]; const h = a.b[3] - a.b[1], m = Math.max(ancho(b), b.b[3] - b.b[1]); return h > ref * 0.25 && ancho(a) < h * 1.1 && m < h * 0.5 && m < ref * 0.35 && b.b[3] < a.b[1] + h * 0.1 && a.b[1] - b.b[3] < h * 1.3 && cx(b) > a.b[0] - h * 0.3 && cx(b) < a.b[2] + h * 0.45; };
  const n = T.length, mejor = [{ c: 0 }], punto = (t) => Math.max(t.b[2] - t.b[0], t.b[3] - t.b[1]) < ref * 0.16;
  for (let f = 1; f <= n; f++) {
    mejor[f] = { c: Infinity };
    for (let k = 1; k <= Math.min(4, f); k++) {
      const g = T.slice(f - k, f); let c = 0, op;
      if (k === 1 && punto(g[0])) { // punto decimal: abajo; si está arriba es de una i
        op = [['.', 1]]; const v = T[f - k - 1]; c = v && (g[0].b[1] + g[0].b[3]) / 2 < v.b[3] - (v.b[3] - v.b[1]) * 0.45 ? 5 : 1.2;
      } else if (k === 2 && igual(g[0], g[1])) { op = [['=', 1]]; c = 0; }
      else if (k === 2 && conPunto(g[0], g[1])) { const p = clasificar(g.map((t) => t.p)), v = (s) => p[red.clases.indexOf(s)]; op = [['i', v('i') + 0.02], ['j', v('j')]].sort((a, b) => b[1] - a[1]); c = 0; }
      else {
        if (k > 1 && g.some((t, i) => i && Math.min(...g.slice(0, i).map((u) => lejos(u.b, t.b))) > ref * 0.55)) continue;
        const p = clasificar(g.map((t) => t.p)), gb = caja(g), alta = gb[3] - gb[1]; op = [];
        for (let q = 0; q < p.length; q++) { const s = red.clases[q]; if (s === 'nada') continue; op.push([s, p[q] * (s === ',' && alta > ref * 0.5 ? 0.02 : '()'.includes(s) && alta < ref * 0.55 ? 0.05 : 1) * Math.exp((SUMA_X[s] || 0) - (RARAS.has(s) ? 0.7 : 0))]); }
        op.sort((a, b) => b[1] - a[1]); op = op.slice(0, 6); c = -Math.log(op[0][1] + 1e-6) + 0.35;
        const b = caja(g), h = b[3] - b[1], w = g.map(ancho), m = Math.max(...w), q = op[0][0];
        if (q === '-' && h > (b[2] - b[0]) * 0.6) c += 3;
        if (k > 1 && q !== 'raiz' && m > ref * 1.5 && w.filter((v) => v < m * 0.6).length) c += 4; // raya de fracción con algo pegado
        if (q === 'x' && k === 2 && !tocan(g[0], g[1], ref * (alta > ref * 0.9 && n > 2 ? 0.12 : 0.3))) c += 4; // «)(» no es una equis
        if (k === 2 && '()'.includes(q)) c += 2;
      }
      const sig = T[f]; if (sig && op[0][0] !== 'raiz') { const largo = (t) => t.b[2] - t.b[0] > ref * 2.2; if (!largo(sig) && !largo(g[k - 1]) && tocan(sig, g[k - 1], ref * 0.02)) c += 1.6; }
      if (mejor[f - k].c + c < mejor[f].c) mejor[f] = { c: mejor[f - k].c + c, de: f - k, op, g };
    }
  }
  const l = []; for (let f = n; f > 0; f = mejor[f].de) { const { g, op } = mejor[f]; l.unshift({ s: op[0][0], b: cajaDe(g.map((t) => t.p)), op: op.map((o) => o[0]), p: op.map((o) => o[1]), trazos: g.map((t) => t.i) }); }
  return contexto(l);
}
// Lo parecido se decide por los vecinos: entre números, una «z» es un 2.
const NOMBRES = ['sin', 'cos', 'tan', 'log', 'lim', 'ln'];
const PAREJAS = { z: '2', s: '5', q: '9', g: '9', b: '6', t: '+', i: '1', '/': '1', ')': '1', '(': '1' };
function contexto(l) {
  const o = [...l].sort((a, b) => a.b[0] - b.b[0]); let abiertos = 0;
  // Tres letras seguidas que podrían ser «sin», lo son.
  for (let i = 0; i < o.length; i++) for (const n of NOMBRES) {
    const g = o.slice(i, i + n.length); if (g.length < n.length || g.some((q, k) => k && (q.b[0] - g[k - 1].b[2] > al(g[0]) * 1.2 || Math.abs(cy(q) - cy(g[k - 1])) > al(q)))) continue;
    const v = g.map((q, k) => Math.max(...[n[k], PARECE[n[k]]].map((c) => { const z = q.op.indexOf(c); return z < 0 ? 0 : q.p[z] / q.p[0]; }))); if (v.every((x) => x > 0) && v.reduce((a, b) => a * b, 1) > 0.002) { g.forEach((q, k) => { q.s = n[k]; q.fijo = true; }); break; }
  }
  o.forEach((q, i) => {
    const d = PAREJAS[q.s], k = d ? q.op.indexOf(d) : -1, a = o[i - 1], z = o[i + 1], num = (x) => x && /^[0-9.]$/.test(x.s) && Math.abs(cy(x) - cy(q)) < al(q) * 0.4;
    if (q.fijo) return;
    if ('()'.includes(q.s) && (q.s === ')' ? !abiertos : !o.slice(i + 1).some((x) => x.s === ')' || x.op.slice(0, 3).includes(')')))) q.s = q.op.find((c) => c === '1' || (c === 'c' && q.s === '(')) || q.s;
    else if (k > 0 && '29516'.includes(d) && !'()'.includes(q.s) && (num(a) || num(z)) && q.p[k] > q.p[0] * 0.06) q.s = d;
    else if (q.s === 't' && k > 0 && a && z && q.p[k] > q.p[0] * 0.05) q.s = '+';
    if (q.s === '(') abiertos++; else if (q.s === ')') abiertos--;
  });
  return l;
}
const reconocer = (trazos) => { const simbolos = separar(trazos); return { simbolos, tex: simbolos.length ? leer(simbolos) : '' }; };
const api = { leer, rasgos, cargar, clasificar, separar, reconocer, ENTRA, get listo() { return !!red; }, get clases() { return red ? red.clases : []; } };
if (typeof module === 'object' && module.exports) module.exports = api; else raiz.AMano = api;
})(typeof window === 'undefined' ? globalThis : window);
