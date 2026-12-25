// Pruebas de las fórmulas a mano: símbolos puestos en su sitio, con desorden de escritura.   node tests/amano.test.js
const { leer } = require('../amano.js');
let semilla = 7; const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647, d = (k) => (azar() - 0.5) * 2 * k;
const BAJAS = 'acemnorsuvwxz', COLA = 'gjpqy';
// Una línea de texto: letra a letra desde x, apoyada en y, con cuerpo h. '-' '+' '=' van al medio.
function linea(txt, x, y, h, r) {
  const l = []; for (const c of Array.isArray(txt) ? txt : [...txt]) {
    let w = h * 0.6, a = y - h, b = y;
    if (BAJAS.includes(c) || c === 'pi') a = y - h * 0.62; else if (COLA.includes(c)) { a = y - h * 0.62; b = y + h * 0.35; } else if (c === '-') { a = y - h * 0.42; b = y - h * 0.38; } else if ('+='.includes(c) || c === 'masmenos') { a = y - h * 0.68; b = y - h * 0.16; } else if ('()'.includes(c)) { a = y - h * 1.1; b = y + h * 0.12; w = h * 0.25; } else if (c === ',') { a = y - h * 0.1; b = y + h * 0.15; w = h * 0.1; }
    const q = h * r; l.push({ s: c, b: [x + d(q), a + d(q), x + w + d(q), b + d(q)] }); x += w + h * 0.18;
  } l.x = x; return l;
}
const raya = (x1, x2, y) => ({ s: '-', b: [x1, y - 1, x2, y + 1] });
const CASOS = {
  'x^{2}+3x-4=0': (r) => { const a = linea('x', 0, 100, 50, r), b = linea('2', a.x, 62, 28, r); return [...a, ...b, ...linea('+3x-4=0', b.x + 5, 100, 50, r)]; },
  '\\frac{x+1}{2}': (r) => [...linea('x+1', 10, 90, 50, r), raya(0, 130, 105), ...linea('2', 50, 170, 50, r)],
  'y=\\frac{a}{b}+c': (r) => { const a = linea('y=', 0, 125, 50, r); return [...a, ...linea('a', a.x + 10, 90, 50, r), raya(a.x, a.x + 55, 105), ...linea('b', a.x + 10, 170, 50, r), ...linea('+c', a.x + 75, 125, 50, r)]; },
  '\\sqrt{x+1}': (r) => [{ s: 'raiz', b: [0, 30, 170, 105] }, ...linea('x+1', 40, 100, 50, r)],
  '\\sqrt[3]{x}': (r) => [{ s: 'raiz', b: [0, 30, 90, 105] }, ...linea('3', 0, 55, 22, r), ...linea('x', 45, 100, 50, r)],
  'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}': (r) => { const a = linea('x=', 0, 170, 50, r), n = linea(['-', 'b', 'masmenos'], a.x + 10, 130, 50, r), c = linea('b', n.x + 40, 130, 50, r), e = linea('2', c.x, 92, 25, r), f = linea('-4ac', e.x + 4, 130, 50, r); return [...a, ...n, { s: 'raiz', b: [n.x, 58, f.x, 136] }, ...c, ...e, ...f, raya(a.x, f.x + 10, 150), ...linea('2a', a.x + 120, 215, 50, r)]; },
  '\\sin x+\\cos x': (r) => linea('sinx+cosx', 0, 100, 50, r),
  '\\sum_{i=1}^{n}i': (r) => [{ s: 'suma', b: [10, 40, 80, 120] }, ...linea('n', 32, 32, 28, r), ...linea('i=1', 8, 152, 26, r), ...linea('i', 100, 102, 50, r)],
  'x_{1}+x_{2}': (r) => { const a = linea('x', 0, 100, 50, r), b = linea('1', a.x, 118, 26, r), c = linea('+x', b.x + 4, 100, 50, r); return [...a, ...b, ...c, ...linea('2', c.x, 118, 26, r)]; },
  'e^{x+1}': (r) => { const a = linea('e', 0, 100, 50, r); return [...a, ...linea('x+1', a.x, 60, 28, r)]; },
  '\\frac{1}{\\frac{a}{b}}': (r) => [...linea('1', 50, 60, 50, r), raya(0, 130, 75), ...linea('a', 50, 125, 45, r), raya(35, 95, 138), ...linea('b', 50, 195, 45, r)],
  'f(x)=2x': (r) => linea('f(x)=2x', 0, 100, 50, r),
};
let mal = 0, n = 0; const VUELTAS = 60;
for (const r of [0, 0.05]) for (const [tex, f] of Object.entries(CASOS)) { let ok = 0, otro = ''; for (let i = 0; i < VUELTAS; i++) { const s = leer(f(r)); if (s === tex) ok++; else otro = s; } n++; if (ok < VUELTAS * (r ? 0.95 : 1)) { mal++; console.log(`✗ ${tex}  desorden ${r}: ${ok}/${VUELTAS}  p. ej. ${otro}`); } }
console.log(mal ? `${mal} de ${n} fallan` : `✓ ${n} pruebas de fórmulas a mano`); process.exit(mal ? 1 : 0);
