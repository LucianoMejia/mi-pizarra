/* Mi Pizarra — álgebra y cálculo del Asistente (window.Algebra). Sin librerías; funciona sin internet.

   Una expresión es un árbol:
     { t:'n', p, q }   número p/q (exacto; si p no es entero, es un decimal aproximado)
     { t:'v', v }      variable        { t:'c', c }  constante: 'pi' o 'e'
     { t:'+', a:[…] }  suma            { t:'*', a:[…] }  producto
     { t:'^', b, e }   potencia        { t:'f', f, x }   función: sin, ln, abs…
   `simp` siempre deja la misma forma para expresiones iguales, así se pueden comparar con `clave`. */
(() => {
  'use strict';

  /* ---------- Números exactos ---------- */
  const mcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  function N(p, q = 1) {
    if (!Number.isSafeInteger(p) || !Number.isSafeInteger(q)) return { t: 'n', p: p / q, q: 1 };
    if (q < 0) { p = -p; q = -q; }
    const g = mcd(p, q); return { t: 'n', p: p / g + 0, q: q / g };
  }
  const val = (n) => n.p / n.q;
  const suma = (a, b) => N(a.p * b.q + b.p * a.q, a.q * b.q), mult = (a, b) => N(a.p * b.p, a.q * b.q);
  const neg = (a) => N(-a.p, a.q), inv = (a) => N(a.q, a.p);
  const CERO = N(0), UNO = N(1), MENOS = N(-1), MEDIO = N(1, 2);
  const esN = (e, v) => e.t === 'n' && (v === undefined || val(e) === v);
  const entero = (e) => e.t === 'n' && e.q === 1 && Number.isInteger(e.p);

  /* ---------- Leer ---------- */
  const FUN = { raiz: 'sqrt', sqrt: 'sqrt', cbrt: 'cbrt', sen: 'sin', sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', ln: 'ln', log: 'log', exp: 'exp', abs: 'abs',
    asin: 'asin', acos: 'acos', atan: 'atan', arcsen: 'asin', arcsin: 'asin', arccos: 'acos', arctan: 'atan', asen: 'asin', sec: 'sec', csc: 'csc', cot: 'cot', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh' };
  const LARGAS = Object.keys(FUN).concat('pi').sort((a, b) => b.length - a.length);
  const SUPER = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
  function fichas(s) {
    s = String(s).toLowerCase().replace(/[−–—]/g, '-').replace(/[·×]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\*\*/g, '^')
      .replace(/ra[ií]z\s+(?:cuadrada\s+)?(?:de\s+)?(?=[\d(a-z])/g, 'sqrt ').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + [...m].map((c) => SUPER[c]).join(''));
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const n = /^(\d+(?:[.,]\d+)?|\.\d+)/.exec(s.slice(i));
      if (n) { const [a, b = ''] = n[0].replace(',', '.').split('.'); out.push({ k: 'n', v: b ? { ...N(+((a || '0') + b), 10 ** b.length), d: (a || '0') + '.' + b } : N(+a) }); i += n[0].length; continue; }
      if (/[a-z]/.test(c)) {
        const w = LARGAS.find((l) => s.startsWith(l, i));
        if (w) { out.push(w === 'pi' ? { k: 'c', v: 'pi' } : { k: 'f', v: FUN[w] }); i += w.length; } else { out.push(c === 'e' ? { k: 'c', v: 'e' } : { k: 'v', v: c }); i++; }
        continue;
      }
      if ('+-*/^()|[]'.includes(c)) { out.push({ k: c === '[' ? '(' : c === ']' ? ')' : c }); i++; continue; }
      throw new Error('símbolo ' + c);
    }
    return out;
  }
  function leer(s) { // devuelve el árbol tal como se escribió (sin simplificar) o null
    let T; try { T = fichas(s); } catch (_) { return null; }
    if (!T.length) return null;
    let i = 0, enAbs = 0;
    const ve = () => (T[i] ? T[i].k : null), falla = () => { throw 0; };
    const sumas = () => {
      const a = [termino()];
      while (ve() === '+' || ve() === '-') { const m = T[i++].k === '-', b = termino(); a.push(m ? { t: '*', a: [MENOS, b] } : b); }
      return a.length > 1 ? { t: '+', a } : a[0];
    };
    const sigue = () => ['n', 'v', 'c', 'f', '('].includes(ve()) || (ve() === '|' && !enAbs);
    const termino = () => {
      const a = [signo()];
      for (;;) {
        if (ve() === '*') { i++; a.push(signo()); } else if (ve() === '/') { i++; a.push({ t: '^', b: signo(), e: MENOS }); } else if (sigue()) a.push(potencia()); else break;
      }
      return a.length > 1 ? { t: '*', a } : a[0];
    };
    const signo = () => { if (ve() === '-') { i++; return { t: '*', a: [MENOS, signo()] }; } if (ve() === '+') { i++; return signo(); } return potencia(); };
    const potencia = () => { const b = atomo(); if (ve() === '^') { i++; return { t: '^', b, e: signo() }; } return b; };
    const atomo = () => {
      const f = T[i++]; if (!f) falla();
      if (f.k === 'n') return f.v;
      if (f.k === 'v') return { t: 'v', v: f.v };
      if (f.k === 'c') return { t: 'c', c: f.v };
      if (f.k === '(') { const g = enAbs; enAbs = 0; const e = sumas(); if (ve() !== ')') falla(); i++; enAbs = g; return e; }
      if (f.k === '|') { enAbs++; const e = sumas(); if (ve() !== '|') falla(); i++; enAbs--; return { t: 'f', f: 'abs', x: e }; }
      if (f.k === 'f') {
        let ex = null; if (ve() === '^') { i++; ex = signo(); }
        let x; // sin 2x = sin(2x), pero sin(x)cos(x) es un producto
        if (ve() === '(' || ve() === '|') x = atomo(); else { const a = [potencia()]; while (['n', 'v', 'c'].includes(ve())) a.push(potencia()); x = a.length > 1 ? { t: '*', a } : a[0]; }
        const e = { t: 'f', f: f.v, x }; return ex ? { t: '^', b: e, e: ex } : e;
      }
      return falla();
    };
    try { const e = sumas(); return i === T.length ? e : null; } catch (_) { return null; }
  }

  /* ---------- Simplificar ---------- */
  const clave = (e) => (e.t === 'n' ? e.p + '/' + e.q : e.t === 'v' ? e.v : e.t === 'c' ? '#' + e.c : e.t === '^' ? '(' + clave(e.b) + ')^(' + clave(e.e) + ')' : e.t === 'f' ? e.f + '(' + clave(e.x) + ')' : '[' + e.t + e.a.map(clave).join(';') + ']');
  const S = (...a) => simp({ t: '+', a }), M = (...a) => simp({ t: '*', a }), PW = (b, e) => simp({ t: '^', b, e: typeof e === 'number' ? N(e) : e }), F = (f, x) => simp({ t: 'f', f, x });
  const X = (v = 'x') => ({ t: 'v', v }), menos = (e) => M(MENOS, e), div = (a, b) => M(a, PW(b, -1));
  const partes = (e) => { // coeficiente numérico y el resto
    if (e.t === 'n') return [e, UNO];
    if (e.t === '*' && e.a[0].t === 'n') return [e.a[0], e.a.length === 2 ? e.a[1] : { t: '*', a: e.a.slice(1) }];
    return [UNO, e];
  };
  function gradoAprox(e) { // solo para ordenar los términos
    if (e.t === 'v') return 1;
    if (e.t === '^') return e.e.t === 'n' ? gradoAprox(e.b) * val(e.e) : 0.001;
    if (e.t === '*') return e.a.reduce((s, x) => s + gradoAprox(x), 0);
    if (e.t === '+') return Math.max(...e.a.map(gradoAprox));
    return e.t === 'f' ? 0.0005 : 0;
  }
  const RANGO = { n: 0, c: 1, v: 3, '^': 4, '+': 5, f: 6, '*': 7 };
  const rango = (e) => (e.t === '^' ? (e.b.t === 'n' || e.b.t === 'c' ? (e.e.t === 'n' ? 2 : 5.5) : e.b.t === 'v' ? 3 : e.b.t === 'f' ? 6 : RANGO[e.b.t]) : RANGO[e.t]);
  const memo = new WeakMap();
  function simp(e) {
    if (e.d) return N(e.p, e.q); // al operar, 0.5 pasa a 1/2
    if (e.t === 'n' || e.t === 'v' || e.t === 'c') return e;
    let r = memo.get(e); if (r) return r;
    r = simp0(e); memo.set(e, r); memo.set(r, r); return r;
  }
  function raizEntera(n, k) { const r = Math.round(Math.pow(Math.abs(n), 1 / k)); return r ** k === Math.abs(n) ? r : null; }
  function simp0(e) {
    if (e.t === '+') {
      const m = new Map();
      const mete = (x) => { if (x.t === '+') return x.a.forEach(mete); const [c, r] = partes(x), k = clave(r), v = m.get(k); m.set(k, [v ? suma(v[0], c) : c, r]); };
      e.a.map(simp).forEach(mete);
      const a = [...m.values()].filter(([c]) => c.p !== 0).map(([c, r]) => (esN(r, 1) ? c : esN(c, 1) ? r : r.t === '*' ? { t: '*', a: [c, ...r.a] } : { t: '*', a: [c, r] }));
      if (!a.length) return CERO;
      if (a.length === 1) return simp(a[0]);
      return { t: '+', a: a.map((x) => [gradoAprox(x), x]).sort((p, q) => q[0] - p[0] || (q[1].t === 'n') - (p[1].t === 'n') || (clave(p[1]) < clave(q[1]) ? -1 : 1)).map((p) => p[1]) };
    }
    if (e.t === '*') {
      let c = UNO; const m = new Map();
      const mete = (x) => {
        if (x.t === '*') return x.a.forEach(mete);
        if (x.t === 'n') { c = mult(c, x); return; }
        const [b, ex] = x.t === '^' ? [x.b, x.e] : [x, UNO], k = clave(b), v = m.get(k); m.set(k, [b, v ? S(v[1], ex) : ex]);
      };
      e.a.map(simp).forEach(mete);
      if (c.p === 0) return CERO;
      const a = [];
      for (const [b, ex] of m.values()) { const x = PW(b, ex); if (x.t === 'n') c = mult(c, x); else if (x.t === '*') for (const y of x.a) { if (y.t === 'n') c = mult(c, y); else a.push(y); } else a.push(x); }
      if (!a.length) return c;
      a.sort((p, q) => rango(p) - rango(q) || (clave(p) < clave(q) ? -1 : 1));
      if (esN(c, 1)) return a.length === 1 ? a[0] : { t: '*', a };
      if (a.length === 1 && a[0].t === '+') return S(...a[0].a.map((x) => M(c, x))); // 2(x + 1) = 2x + 2
      return { t: '*', a: [c, ...a] };
    }
    if (e.t === '^') {
      const b = simp(e.b), x = simp(e.e);
      if (esN(x, 0)) return UNO; if (esN(x, 1)) return b; if (esN(b, 1)) return UNO;
      if (esN(b, 0)) return x.t === 'n' && x.p > 0 ? CERO : { t: '^', b, e: x };
      if (b.t === 'n' && x.t === 'n') {
        if (entero(x) && Math.abs(x.p) <= 64) { const k = Math.abs(x.p), r = N(b.p ** k, b.q ** k); return x.p < 0 ? inv(r) : r; }
        if (!Number.isInteger(b.p)) return b.p > 0 ? N(b.p ** val(x)) : { t: '^', b, e: x };
        if (x.q > 1 && Number.isInteger(x.p) && (b.p > 0 || x.q % 2)) { // saca de la raíz lo que se pueda: √8 = 2√2
          const base = N(b.p * b.q ** (x.q - 1)), k = x.q; let fuera = 1, d = Math.abs(base.p);
          if (d < 1e9) for (let i = 2; i ** k <= d; i++) while (d % i ** k === 0) { d /= i ** k; fuera *= i; }
          const c = PW(N((b.p < 0 ? -1 : 1) * fuera, b.q), N(x.p));
          if (d === 1) return c;
          const n = Math.floor(x.p / x.q) , resto = N(x.p - n * x.q, x.q);
          const r = { t: '^', b: N(d), e: resto }, ext = N(d ** Math.abs(n)), cc = mult(c, n < 0 ? inv(ext) : ext);
          return esN(cc, 1) ? r : { t: '*', a: [cc, r] };
        }
      }
      if (b.t === '^' && (entero(x) || (x.t === 'n' && b.e.t === 'n' && b.e.q % 2 === 0))) return PW(b.b, M(b.e, x));
      if (b.t === '^' && b.b.t === 'c' && x.t === 'n') return PW(b.b, M(b.e, x));
      if (b.t === '*' && entero(x)) return M(...b.a.map((y) => PW(y, x)));
      if (b.t === '*' && x.t === 'n' && b.a[0].t === 'n' && b.a[0].p > 0) return M(PW(b.a[0], x), { t: '^', b: M(...b.a.slice(1)), e: x });
      if (b.t === 'c' && b.c === 'e' && x.t === 'f' && x.f === 'ln') return x.x;
      if (b.t === 'c' && b.c === 'e' && x.t === '*' && x.a.length === 2 && x.a[0].t === 'n' && x.a[1].t === 'f' && x.a[1].f === 'ln') return PW(x.a[1].x, x.a[0]);
      return { t: '^', b, e: x };
    }
    // funciones
    const x = simp(e.x), f = e.f;
    if (f === 'sqrt') return PW(x, MEDIO); if (f === 'exp') return PW({ t: 'c', c: 'e' }, x);
    if (f === 'cbrt') return PW(x, N(1, 3));
    if (f === 'sec') return PW(F('cos', x), -1); if (f === 'csc') return PW(F('sin', x), -1); if (f === 'cot') return M(F('cos', x), PW(F('sin', x), -1));
    if (x.t === 'n') {
      if (f === 'abs') return N(Math.abs(x.p), x.q);
      if (x.p === 0 && ['sin', 'tan', 'asin', 'atan', 'sinh', 'tanh'].includes(f)) return CERO;
      if (x.p === 0 && ['cos', 'cosh'].includes(f)) return UNO;
      if (val(x) === 1 && (f === 'ln' || f === 'log')) return CERO;
      if (f === 'log' && x.p > 0) { const k = Math.round(Math.log10(val(x))); if (Math.abs(k) < 15 && Math.abs(val(x) / 10 ** k - 1) < 1e-15) return N(k); }
    }
    if (f === 'ln' && x.t === 'c' && x.c === 'e') return UNO;
    if (f === 'ln' && x.t === '^' && x.b.t === 'c' && x.b.c === 'e') return x.e;
    if (['sin', 'cos', 'tan'].includes(f)) {
      const k = multPi(x);
      if (k) { const r = exactoTrig(f, k); if (r) return r; }
      const [c, r] = partes(x); if (c.p < 0) { const y = F(f, M(neg(c), r)); return f === 'cos' ? y : menos(y); }
    }
    if (f === 'abs' && partes(x)[0].p < 0) return F('abs', menos(x));
    return { t: 'f', f, x };
  }
  const multPi = (x) => { const [c, r] = partes(x); return r.t === 'c' && r.c === 'pi' ? c : null; };
  function exactoTrig(f, k) { // k·π con denominador 1, 2, 3, 4 o 6
    if (!Number.isInteger(k.p) || ![1, 2, 3, 4, 6].includes(k.q)) return null;
    const seno = (n) => { n = ((n % 24) + 24) % 24; const s = n >= 12 ? -1 : 1; n %= 12; if (n > 6) n = 12 - n; const v = { 0: CERO, 2: MEDIO, 3: { t: '*', a: [MEDIO, { t: '^', b: N(2), e: MEDIO }] }, 4: { t: '*', a: [MEDIO, { t: '^', b: N(3), e: MEDIO }] }, 6: UNO }[n]; return v && (s < 0 ? simp({ t: '*', a: [MENOS, v] }) : v); };
    const n = (k.p * 12) / k.q, s = seno(n), c = seno(n + 6);
    if (f === 'sin') return s; if (f === 'cos') return c;
    return esN(c, 0) ? null : div(s, c);
  }

  /* ---------- Evaluar ---------- */
  const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, abs: Math.abs, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sqrt: Math.sqrt, cbrt: Math.cbrt, exp: Math.exp, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x) };
  function ev(e, x, v = 'x') {
    switch (e.t) {
      case 'n': return val(e);
      case 'c': return e.c === 'pi' ? Math.PI : Math.E;
      case 'v': return e.v === v ? x : NaN;
      case '+': return e.a.reduce((s, y) => s + ev(y, x, v), 0);
      case '*': return e.a.reduce((s, y) => s * ev(y, x, v), 1);
      case '^': { const b = ev(e.b, x, v); if (b < 0 && e.e.t === 'n' && e.e.q % 2 && e.e.q > 1) return (e.e.p % 2 ? -1 : 1) * Math.pow(-b, val(e.e)); return Math.pow(b, ev(e.e, x, v)); }
      default: return FN[e.f](ev(e.x, x, v));
    }
  }
  function variables(e, s = new Set()) { if (e.t === 'v') s.add(e.v); else if (e.a) e.a.forEach((x) => variables(x, s)); else if (e.t === '^') { variables(e.b, s); variables(e.e, s); } else if (e.t === 'f') variables(e.x, s); return s; }
  const tiene = (e, v = 'x') => variables(e).has(v);
  function cambiar(e, k, por) { // cambia la subexpresión de clave k (en una expresión simplificada)
    if (clave(e) === k) return por;
    if (e.a) return simp({ t: e.t, a: e.a.map((x) => cambiar(x, k, por)) });
    if (e.t === '^') return PW(cambiar(e.b, k, por), cambiar(e.e, k, por));
    if (e.t === 'f') return F(e.f, cambiar(e.x, k, por));
    return e;
  }

  /* ---------- Escribir: LaTeX, texto para el motor de gráficas y texto bonito ---------- */
  const dec = (v) => String(+v.toFixed(4));
  const sep = (e) => { // numerador y denominador de un producto
    const a = e.t === '*' ? e.a : [e], n = [], d = [];
    for (const x of a) {
      if (x.d) n.push(x); else if (x.t === 'n') { if (x.p !== 1 || a.length === 1) n.push(N(x.p)); if (x.q !== 1) d.push(N(x.q)); } else if (x.t === '^' && partes(x.e)[0].p < 0) d.push(simp({ t: '^', b: x.b, e: menos(x.e) })); else n.push(x);
    }
    return [n, d];
  };
  const LTX = { sin: '\\operatorname{sen}', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', log: '\\log', ln: '\\ln', cos: '\\cos', tan: '\\tan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', sec: '\\sec', csc: '\\csc', cot: '\\cot' };
  function latex(e) {
    if (e.d) return e.d;
    if (e.t === 'n') return e.q === 1 ? (Number.isInteger(e.p) ? String(e.p) : dec(e.p)) : (e.p < 0 ? '-' : '') + `\\frac{${Math.abs(e.p)}}{${e.q}}`;
    if (e.t === 'v') return e.v; if (e.t === 'c') return e.c === 'pi' ? '\\pi' : 'e';
    if (e.t === '+') return e.a.map((x, i) => { const s = latex(x); return i && s[0] !== '-' ? ' + ' + s : i ? ' - ' + s.slice(1) : s; }).join('');
    if (e.t === '^') {
      if (e.e.t === 'n' && e.e.q > 1 && e.e.p > 0 && Number.isInteger(e.e.p)) { const r = `\\sqrt${e.e.q > 2 ? `[${e.e.q}]` : ''}{${latex(e.b)}}`; return e.e.p === 1 ? r : e.e.q === 2 && e.e.p > 2 ? `${r}^{${e.e.p}}` : `\\sqrt${e.e.q > 2 ? `[${e.e.q}]` : ''}{${latex({ t: '^', b: e.b, e: N(e.e.p) })}}`; }
      if (partes(e.e)[0].p < 0) return `\\frac{1}{${latex(simp({ t: '^', b: e.b, e: menos(e.e) }))}}`;
      if (e.b.t === 'f' && LTX[e.b.f] && e.e.t === 'n') return `${LTX[e.b.f]}^{${latex(e.e)}}\\left(${latex(e.b.x)}\\right)`;
      const suelta = e.b.t === 'v' || e.b.t === 'c' || (e.b.t === 'n' && e.b.q === 1 && e.b.p >= 0) || (e.b.t === 'f' && e.b.f === 'abs');
      return (suelta ? latex(e.b) : `\\left(${latex(e.b)}\\right)`) + `^{${latex(e.e)}}`;
    }
    if (e.t === 'f') return e.f === 'abs' ? `\\left|${latex(e.x)}\\right|` : e.f === 'sqrt' ? `\\sqrt{${latex(e.x)}}` : `${LTX[e.f] || '\\operatorname{' + e.f + '}'}\\left(${latex(e.x)}\\right)`;
    const [n, d] = sep(e), sg = n[0] && n[0].t === 'n' && n[0].p < 0 ? '-' : '';
    if (sg) { n[0] = neg(n[0]); if (esN(n[0], 1) && n.length > 1) n.shift(); }
    const junta = (l) => (l.length ? l.map((x, i) => {
      const s = x.t === '+' && l.length > 1 ? `\\left(${latex(x)}\\right)` : latex(x);
      return i && (/^[\d]/.test(s) || (/^\\frac/.test(s) && l[i - 1].t === 'n')) ? ' \\cdot ' + s : i ? ' ' + s : s;
    }).join('') : '1');
    return sg + (d.length ? `\\frac{${junta(n)}}{${junta(d)}}` : junta(n));
  }
  // bonito = true: para leer en el chat (x², √, π, sen); false: para el motor de gráficas.
  function texto(e, bonito = false) {
    const T = (x) => texto(x, bonito), par = (x) => '(' + T(x) + ')', raya = (s) => s;
    const chico = (x) => (x.t === '+' || (x.t === '*' && sep(x)[1].length) || (x.t === 'n' && ((x.q > 1 && !x.d) || x.p < 0)) ? par(x) : T(x));
    if (e.d) return e.d;
    if (e.t === 'n') return raya(e.q === 1 ? (Number.isInteger(e.p) ? String(e.p) : dec(e.p)) : e.p + '/' + e.q);
    if (e.t === 'v') return e.v; if (e.t === 'c') return e.c === 'pi' ? (bonito ? 'π' : 'pi') : 'e';
    if (e.t === '+') return e.a.map((x, i) => { const s = T(x); return i && s[0] !== '-' ? ' + ' + s : i ? ' - ' + s.slice(1) : s; }).join('');
    if (e.t === '^') {
      if (esN(e.e, 0.5)) return bonito && (e.b.t === 'n' && e.b.q === 1 || e.b.t === 'v' || e.b.t === 'c') ? '√' + T(e.b) : (bonito ? '√' : 'sqrt') + par(e.b);
      if (!bonito && esN(e.e, 1 / 3)) return 'cbrt' + par(e.b);
      if (partes(e.e)[0].p < 0) { const d = simp({ t: '^', b: e.b, e: menos(e.e) }); return '1/' + (d.t === '^' || d.t === 'v' || d.t === 'f' || d.t === 'c' ? T(d) : par(d)); }
      const b = e.b.t === 'v' || e.b.t === 'c' || e.b.t === 'f' || (e.b.t === 'n' && e.b.q === 1 && e.b.p >= 0) ? T(e.b) : par(e.b);
      if (bonito && entero(e.e) && e.e.p > 1 && e.e.p < 10) return b + '⁰¹²³⁴⁵⁶⁷⁸⁹'[e.e.p];
      return b + '^' + (e.e.t === 'v' || e.e.t === 'c' || (entero(e.e) && e.e.p >= 0) ? T(e.e) : par(e.e));
    }
    if (e.t === 'f' && e.f === 'abs' && bonito) return '|' + T(e.x) + '|';
    if (e.t === 'f' && e.f === 'sqrt' && bonito) return '√' + (e.x.t === 'n' && e.x.q === 1 || e.x.t === 'v' ? T(e.x) : par(e.x));
    if (e.t === 'f') return (bonito ? { sin: 'sen', asin: 'arcsen', acos: 'arccos', atan: 'arctan' }[e.f] || e.f : e.f) + par(e.x);
    const [n, d] = sep(e), sg = n[0] && n[0].t === 'n' && n[0].p < 0 ? '-' : '';
    if (sg) { n[0] = neg(n[0]); if (esN(n[0], 1) && n.length > 1) n.shift(); }
    const junta = (l) => (l.length ? l.map((x, i) => {
      const s = l.length > 1 ? chico(x) : T(x), a = l[i - 1];
      if (!i) return s;
      return (a.t === 'n' && !/^\d/.test(s)) || s[0] === '(' && a.t !== 'v' ? s : '·' + s;
    }).join('') : '1');
    if (!d.length) return sg + junta(n);
    const arriba = junta(n), abajo = junta(d);
    return sg + (n.length === 1 && n[0].t === '+' ? '(' + arriba + ')' : arriba) + '/' + (d.length > 1 || d[0].t === '+' || (d[0].t === '*') ? '(' + abajo + ')' : abajo);
  }

  /* ---------- Derivar ---------- */
  function derivar(e, v = 'x', usadas = new Set()) {
    if (!tiene(e, v)) return CERO;
    const D = (x) => derivar(x, v, usadas);
    if (e.t === 'v') return UNO;
    if (e.t === '+') return S(...e.a.map(D));
    if (e.t === '*') {
      const con = e.a.filter((x) => tiene(x, v)); if (con.length > 1) usadas.add(con.some((x) => x.t === '^' && x.e.t === 'n' && x.e.p < 0) ? 'cociente' : 'producto');
      return S(...e.a.map((x, i) => M(D(x), ...e.a.filter((_, j) => j !== i))));
    }
    if (e.t === '^') {
      if (!tiene(e.e, v)) { usadas.add('potencia'); if (e.b.t !== 'v') usadas.add('cadena'); return M(e.e, PW(e.b, S(e.e, MENOS)), D(e.b)); }
      if (e.e.t !== 'v') usadas.add('cadena');
      if (!tiene(e.b, v)) return M(e, F('ln', e.b), D(e.e));
      return M(e, S(M(D(e.e), F('ln', e.b)), M(e.e, D(e.b), PW(e.b, -1))));
    }
    const u = e.x, c = F('cos', u), s = F('sin', u);
    if (u.t !== 'v') usadas.add('cadena');
    const f = { sin: () => c, cos: () => menos(s), tan: () => PW(c, -2), ln: () => PW(u, -1), log: () => PW(M(u, F('ln', N(10))), -1), abs: () => M(u, PW(e, -1)),
      asin: () => PW(S(UNO, menos(PW(u, 2))), N(-1, 2)), acos: () => menos(PW(S(UNO, menos(PW(u, 2))), N(-1, 2))), atan: () => PW(S(PW(u, 2), UNO), -1),
      sinh: () => F('cosh', u), cosh: () => F('sinh', u), tanh: () => PW(F('cosh', u), -2) }[e.f]();
    return M(f, D(u));
  }

  /* ---------- Polinomios (coeficientes exactos, de menor a mayor grado) ---------- */
  const rec = (p) => { p = p.slice(); while (p.length && Math.abs(val(p[p.length - 1])) < 1e-13) p.pop(); return p; };
  const pS = (a, b) => rec(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => suma(a[i] || CERO, b[i] || CERO)));
  const pM = (a, b) => { if (!a.length || !b.length) return []; const r = Array(a.length + b.length - 1).fill(CERO); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = suma(r[i + j], mult(x, y)); })); return rec(r); };
  const pK = (a, k) => rec(a.map((x) => mult(x, k)));
  function pD(a, b) { // cociente y resto
    let r = rec(a); const q = [], n = b.length;
    while (r.length >= n) { const k = mult(r[r.length - 1], inv(b[n - 1])), i = r.length - n; q[i] = k; const m = r.length; r = pS(r, pK([...Array(i).fill(CERO), ...b], neg(k))); if (r.length >= m) r = rec(r.slice(0, m - 1)); }
    return [rec(Array.from(q, (x) => x || CERO)), r];
  }
  const pG = (a, b) => { while (b.length) [a, b] = [b, pD(a, b)[1]]; return a.length ? pK(a, inv(a[a.length - 1])) : a; };
  const pE = (p, v = 'x') => S(CERO, ...p.map((c, i) => M(c, PW(X(v), i))));
  const pV = (p, x) => p.reduceRight((s, c) => s * x + val(c), 0);
  const exacto = (p) => p.every((c) => Number.isInteger(c.p));
  function pol(e, v = 'x') {
    if (e.t === 'n') return e.p ? [e] : [];
    if (e.t === 'v') return e.v === v ? [CERO, UNO] : null;
    if (e.t === '+' || e.t === '*') { let r = e.t === '+' ? [] : [UNO]; for (const x of e.a) { const p = pol(x, v); if (!p) return null; r = e.t === '+' ? pS(r, p) : pM(r, p); if (r.length > 41) return null; } return r; }
    if (e.t === '^' && entero(e.e) && e.e.p >= 0 && e.e.p <= 20) { const b = pol(e.b, v); if (!b) return null; let r = [UNO]; for (let i = 0; i < e.e.p; i++) r = pM(r, b); return r.length > 41 ? null : r; }
    return null;
  }
  function frac(e, v = 'x') { // como cociente de polinomios, sin cancelar
    const p = pol(e, v); if (p) return { n: p, d: [UNO] };
    if (e.t === '+') { let r = { n: [], d: [UNO] }; for (const x of e.a) { const f = frac(x, v); if (!f) return null; const g = pG(r.d, f.d), a = pD(f.d, g)[0], b = pD(r.d, g)[0]; r = { n: pS(pM(r.n, a), pM(f.n, b)), d: pM(r.d, a) }; } return r; }
    if (e.t === '*') { let r = { n: [UNO], d: [UNO] }; for (const x of e.a) { const f = frac(x, v); if (!f) return null; r = { n: pM(r.n, f.n), d: pM(r.d, f.d) }; } return r; }
    if (e.t === '^' && entero(e.e) && Math.abs(e.e.p) <= 12) { const f = frac(e.b, v); if (!f || !f.n.length) return null; let r = { n: [UNO], d: [UNO] }; const [a, b] = e.e.p < 0 ? [f.d, f.n] : [f.n, f.d]; for (let i = 0; i < Math.abs(e.e.p); i++) r = { n: pM(r.n, a), d: pM(r.d, b) }; return r; }
    return null;
  }
  function entera(p) { // p = k · (polinomio de enteros sin factor común, con el primero positivo)
    if (!p.length || !exacto(p)) return [UNO, p];
    const m = p.reduce((a, c) => (a * c.q) / mcd(a, c.q), 1), e = p.map((c) => (c.p * m) / c.q), g = e.reduce((a, c) => mcd(a, c), 0) * (e[e.length - 1] < 0 ? -1 : 1);
    return [N(g, m), e.map((c) => N(c / g))];
  }
  function divisores(n) { n = Math.abs(n); const d = []; for (let i = 1; i * i <= n && i < 20000; i++) if (n % i === 0) { d.push(i); if (i * i !== n) d.push(n / i); } return d.sort((a, b) => a - b); }
  function factores(p) { // { k, f: [[polinomio, multiplicidad]] }: lineales racionales, cuadráticos y lo que sobre
    let [k, r] = entera(p); const f = [];
    const mete = (q) => { const s = clave(pE(q)), v = f.find((x) => clave(pE(x[0])) === s); if (v) v[1]++; else f.push([q, 1]); };
    while (r.length > 1 && r[0].p === 0) { mete([CERO, UNO]); r = r.slice(1); }
    if (exacto(r)) {
      let sigue = true;
      while (sigue && r.length > 2) {
        sigue = false;
        busca: for (const q of divisores(r[r.length - 1].p)) for (const a of divisores(r[0].p)) for (const s of [1, -1]) if (mcd(a, q) === 1 && Math.abs(pV(r, (s * a) / q)) < 1e-6 * Math.max(1, ...r.map((c) => Math.abs(c.p)))) {
          const l = [N(-s * a), N(q)], [c, resto] = pD(r, l); if (resto.length) continue; mete(l); r = entera(c)[1]; k = mult(k, entera(c)[0]); sigue = true; break busca;
        }
      }
      if (r.length === 5) { const c = cuadraticos(r); if (c) { mete(c[0]); r = c[1]; } }
    }
    if (r.length > 1) mete(r); else if (r.length) k = mult(k, r[0]);
    f.sort((a, b) => a[0].length - b[0].length || Math.abs(val(a[0][0])) - Math.abs(val(b[0][0])));
    return { k, f };
  }
  function cuadraticos(r) { // grado 4 sin raíces racionales = (ax²+bx+c)(dx²+ex+f) con enteros
    const [E, D, C, B, A] = r.map((c) => c.p);
    for (const a of divisores(A)) for (const c0 of divisores(E)) for (const s of [1, -1]) {
      const d = A / a, c = s * c0, f = E / c;
      for (let b = -60; b <= 60; b++) { const e = (B - b * d) / a; if (Number.isInteger(e) && a * f + b * e + c * d === C && b * f + c * e === D) return [[N(c), N(b), N(a)], [N(f), N(e), N(d)]]; }
    }
    return null;
  }
  const armarFactores = ({ k, f }, v = 'x') => { // no usa M: el 2 de 2(x + 1) debe quedar afuera
    const a = f.map(([q, m]) => (m > 1 ? { t: '^', b: pE(q, v), e: N(m) } : pE(q, v)));
    if (!esN(k, 1) || !a.length) a.unshift(k);
    return a.length === 1 ? a[0] : { t: '*', a };
  };
  function factorizar(e, v = 'x') { const p = pol(e, v); return p && p.length > 1 ? armarFactores(factores(p), v) : null; }
  function expandir(e, v = 'x') {
    const p = pol(e, v); if (p) return pE(p, v);
    const por = (a, b) => S(...(a.t === '+' ? a.a : [a]).flatMap((x) => (b.t === '+' ? b.a : [b]).map((y) => M(x, y))));
    if (e.t === '+') return S(...e.a.map((x) => expandir(x, v)));
    if (e.t === '*') return e.a.map((x) => expandir(x, v)).reduce(por);
    if (e.t === '^' && entero(e.e) && e.e.p > 1 && e.e.p <= 10 && e.b.t === '+') { const b = expandir(e.b, v); let r = b; for (let i = 1; i < e.e.p; i++) r = por(r, b); return r; }
    return e;
  }
  function simplificar(e, v = 'x') { // el resultado más corto entre las formas posibles
    const s = simp(e), ops = [s], f = frac(s, v);
    if (f && f.d.length) {
      if (!f.n.length) return CERO;
      const g = pG(f.n, f.d); let n = pD(f.n, g)[0], d = pD(f.d, g)[0]; const [kn, n1] = entera(n), [kd, d1] = entera(d), k = mult(kn, inv(kd));
      if (d1.length === 1) ops.unshift(pE(pK(n1, k), v)); else ops.push(simp({ t: '*', a: [pE(pK(n1, N(k.p)), v), PW(pE(pK(d1, N(k.q)), v), -1)] }));
      if (d1.length > 2 && exacto(d1)) { const q = factores(d1); if (q.f.some(([, m]) => m > 1)) ops.push(simp({ t: '*', a: [pE(pK(n1, k), v), ...q.f.map(([y, m]) => ({ t: '^', b: pE(y, v), e: N(-m) }))] })); }
    } else {
      const t = trigUno(s); if (t) ops.push(t);
      if (s.t === '*') { const x = expandir(s, v); ops.push(x); }
      // Saca factor común: e^x·x + e^x = e^x(x + 1)
      if (s.t === '+') { const c = comun(s); if (c) ops.push(c); }
    }
    return ops.reduce((a, b) => (texto(b).length < texto(a).length ? b : a));
  }
  function trigUno(e) { // sen²u + cos²u = 1
    if (e.t !== '+') return null;
    for (const x of e.a) { const [c, r] = partes(x); if (r.t === '^' && esN(r.e, 2) && r.b.t === 'f' && r.b.f === 'sin') { const o = PW(F('cos', r.b.x), 2), y = e.a.find((q) => { const [c2, r2] = partes(q); return val(c2) === val(c) && clave(r2) === clave(o); }); if (y) return S(c, ...e.a.filter((q) => q !== x && q !== y)); } }
    return null;
  }
  function comun(e) {
    const fs = e.a.map((x) => new Map((x.t === '*' ? x.a : [x]).filter((y) => y.t !== 'n').map((y) => (y.t === '^' && y.e.t === 'n' ? [clave(y.b), [y.b, y.e]] : [clave(y), [y, UNO]]))));
    const c = [];
    for (const [k, [b, ex]] of fs[0]) { let m = ex; if (fs.every((f) => { const v = f.get(k); if (v && val(v[1]) < val(m)) m = v[1]; return v; })) c.push(PW(b, m)); }
    if (!c.length) return null;
    const g = M(...c), r = S(...e.a.map((x) => div(x, g)));
    return r.t === '+' ? simp({ t: '*', a: [g, r] }) : M(g, r);
  }

  /* ---------- Integrar ---------- */
  const lineal = (u, v) => { const a = derivar(u, v); return tiene(a, v) ? null : a; };
  function integrar(e, v = 'x', prof = 0) { // devuelve la antiderivada o null si no la encuentra
    e = simp(e);
    if (!tiene(e, v)) return M(e, X(v));
    if (e.t === '+') { const p = e.a.map((x) => integrar(x, v, prof)); return p.every(Boolean) ? S(...p) : null; }
    if (e.t === '*') {
      const c = e.a.filter((x) => !tiene(x, v)); if (c.length) { const r = integrar(M(...e.a.filter((x) => tiene(x, v))), v, prof); return r && M(...c, r); }
    }
    const r = tablaInt(e, v); if (r) return r;
    if (prof > 5) return null;
    const p = pol(e, v); if (p) return S(...p.map((c, i) => M(c, N(1, i + 1), PW(X(v), i + 1))));
    if (e.t === '*') { const q = porPartes(e, v, prof); if (q) return q; }
    // Fracciones: división y factores lineales distintos o x² + bx + c
    const f = frac(e, v); if (f && f.d.length > 1 && exacto(f.n) && exacto(f.d)) { const q = racional(f, v, prof); if (q) return q; }
    // Sustitución u = g(x)
    const cand = []; (function mira(x) { if (tiene(x, v) && x.t !== 'v') { if (x !== e) cand.push(x); if (x.a) x.a.forEach(mira); else if (x.t === '^') { mira(x.b); mira(x.e); } else mira(x.x); } })(e);
    for (const g of cand) {
      const d = derivar(g, v); if (esN(d, 0)) continue;
      const q = simplificarProd(M(e, PW(d, -1)));
      const h = pol(g, v)?.length === 2 ? cambiar(cambiar(q, clave(g), X('µ')), v, div(S(X('µ'), menos(pol(g, v)[0])), d)) : cambiar(q, clave(g), X('µ'));
      if (!tiene(h, v)) { const I = integrar(h, 'µ', prof + 1); if (I) return cambiar(I, 'µ', g); }
    }
    const x2 = e.t === '^' && esN(e.e, 2) || e.t === '*' ? expandir(e, v) : e;
    if (clave(x2) !== clave(e) && x2.t === '+') return integrar(x2, v, prof + 1);
    if (e.t === '*') { const i = e.a.findIndex((y) => y.t === '+'); if (i >= 0) return integrar(S(...e.a[i].a.map((y) => M(y, ...e.a.filter((_, j) => j !== i)))), v, prof + 1); }
    return null;
  }
  function simplificarProd(e) { // cancela polinomios iguales salvo un factor: (2x + 2)/(x + 1) = 2
    if (e.t !== '*') return e;
    let k = UNO; const a = e.a.map((x) => { const [b, ex] = x.t === '^' && entero(x.e) ? [x.b, x.e] : [x, UNO]; if (b.t !== '+') return x; const p = [...variables(b)].length === 1 && pol(b, [...variables(b)][0]); if (!p || !exacto(p)) return x; const [c, q] = entera(p); k = M(k, PW(c, ex)); return PW(pE(q, [...variables(b)][0]), ex); });
    return M(k, ...a);
  }
  function tablaInt(e, v) {
    if (e.t === 'v') return M(MEDIO, PW(e, 2));
    const lnAbs = (u) => F('ln', F('abs', u));
    if (e.t === '^') {
      const a = tiene(e.e, v) ? null : lineal(e.b, v);
      if (a) return esN(e.e, -1) ? div(lnAbs(e.b), a) : M(PW(e.b, S(e.e, UNO)), PW(M(a, S(e.e, UNO)), -1));
      const b = tiene(e.b, v) ? null : lineal(e.e, v);
      if (b) return M(e, PW(M(b, F('ln', e.b)), -1));
      if (e.b.t === 'f' && e.e.t === 'n') {
        const u = e.b.x, k = lineal(u, v); if (!k) return null; const s2 = F('sin', M(N(2), u));
        if (esN(e.e, 2) && e.b.f === 'sin') return S(M(MEDIO, X(v)), menos(M(N(1, 4), s2, PW(k, -1))));
        if (esN(e.e, 2) && e.b.f === 'cos') return S(M(MEDIO, X(v)), M(N(1, 4), s2, PW(k, -1)));
        if (esN(e.e, 3) && e.b.f === 'sin') return div(S(menos(F('cos', u)), M(N(1, 3), PW(F('cos', u), 3))), k);
        if (esN(e.e, 3) && e.b.f === 'cos') return div(S(F('sin', u), M(N(-1, 3), PW(F('sin', u), 3))), k);
        if (esN(e.e, -2) && e.b.f === 'cos') return div(F('tan', u), k);
        if (esN(e.e, -2) && e.b.f === 'sin') return menos(div(M(F('cos', u), PW(F('sin', u), -1)), k));
        if (esN(e.e, 2) && e.b.f === 'tan') return S(div(F('tan', u), k), menos(X(v)));
      }
      const p = pol(e.b, v);
      if (p && p.length === 3 && p[1].p === 0 && val(p[0]) > 0) {
        const c = PW(p[0], MEDIO);
        if (esN(e.e, -1) && val(p[2]) > 0) { const w = PW(M(p[0], p[2]), MEDIO); return div(F('atan', M(X(v), PW(div(p[2], p[0]), MEDIO))), w); }
        if (esN(e.e, -0.5) && val(p[2]) < 0) return div(F('asin', M(X(v), PW(p[2] && neg(p[2]), MEDIO), PW(c, -1))), PW(neg(p[2]), MEDIO));
      }
      return null;
    }
    if (e.t === 'f') {
      const u = e.x, k = lineal(u, v); if (!k) return null;
      const r = { sin: () => menos(F('cos', u)), cos: () => F('sin', u), tan: () => menos(lnAbs(F('cos', u))), ln: () => S(M(u, F('ln', u)), menos(u)), sinh: () => F('cosh', u), cosh: () => F('sinh', u),
        atan: () => S(M(u, F('atan', u)), M(N(-1, 2), F('ln', S(PW(u, 2), UNO)))), asin: () => S(M(u, F('asin', u)), PW(S(UNO, menos(PW(u, 2))), MEDIO)) }[e.f];
      return r ? div(r(), k) : null;
    }
    return null;
  }
  function porPartes(e, v, prof) {
    const pi = e.a.findIndex((x) => pol(x, v)), resto = (i) => M(...e.a.filter((_, j) => j !== i));
    if (pi >= 0) {
      const g = resto(pi), P = e.a.filter((x) => pol(x, v)), otro = M(...e.a.filter((x) => !pol(x, v)));
      if (otro.t === 'f' && ['ln', 'atan'].includes(otro.f)) { const u = otro, dv = M(...P), V = integrar(dv, v, prof + 1); if (V) { const r = integrar(simplificar(M(V, derivar(u, v)), v), v, prof + 1); return r && S(M(u, V), menos(r)); } }
      const ok = (otro.t === 'f' && ['sin', 'cos'].includes(otro.f) && lineal(otro.x, v)) || (otro.t === '^' && !tiene(otro.b, v) && lineal(otro.e, v));
      if (ok) { let u = M(...P), dv = otro, sg = UNO; const t = []; for (let i = 0; i < 12 && !esN(u, 0); i++) { dv = tablaInt(dv, v) || integrar(dv, v, prof + 1); if (!dv) return null; t.push(M(sg, u, dv)); u = derivar(u, v); sg = neg(sg); } return S(...t); }
      void g;
    }
    // e^(ax)·sen(bx) y e^(ax)·cos(bx)
    if (e.a.length === 2) { const ex = e.a.find((x) => x.t === '^' && x.b.t === 'c' && x.b.c === 'e' && lineal(x.e, v)), tr = e.a.find((x) => x.t === 'f' && ['sin', 'cos'].includes(x.f) && lineal(x.x, v)); if (ex && tr) { const a = lineal(ex.e, v), b = lineal(tr.x, v), D = PW(S(PW(a, 2), PW(b, 2)), -1), s = F('sin', tr.x), c = F('cos', tr.x); return M(D, ex, tr.f === 'sin' ? S(M(a, s), menos(M(b, c))) : S(M(a, c), M(b, s))); } }
    return null;
  }
  function racional({ n, d }, v, prof) {
    const g = pG(n, d); n = pD(n, g)[0]; d = pD(d, g)[0];
    const [q, r] = pD(n, d); const out = q.length ? [S(...q.map((c, i) => M(c, N(1, i + 1), PW(X(v), i + 1))))] : [];
    if (!r.length) return S(...out);
    const { k, f } = factores(d), lin = f.filter(([p]) => p.length === 2), cua = f.filter(([p]) => p.length === 3);
    if (lin.length + cua.length !== f.length || f.some(([, m]) => m > 1) || cua.length > 1) return null;
    if (!lin.length && cua.length === 1) { // (Ax + B)/(ax² + bx + c)
      const [c, b, a] = pK(cua[0][0], k), B = r[0] || CERO, A = r[1] || CERO, disc = suma(mult(N(4), mult(a, c)), neg(mult(b, b)));
      const den = pE([c, b, a], v); if (val(disc) <= 0) return null;
      const m = mult(A, inv(mult(N(2), a))), h = suma(B, neg(mult(m, b))), w = PW(disc, MEDIO);
      return S(...out, M(m, F('ln', den)), M(N(2), h, PW(w, -1), F('atan', M(S(M(N(2), a, X(v)), b), PW(w, -1)))));
    }
    let resto = { n: r, d };
    for (const [l] of lin) {
      const x0 = mult(neg(l[0]), inv(l[1])), otro = pD(d, l)[0], ev1 = (p) => p.reduceRight((s, c) => suma(mult(s, x0), c), CERO), A = mult(ev1(r), inv(ev1(otro)));
      out.push(M(A, inv(l[1]), F('ln', F('abs', pE(l, v))))); if (cua.length) resto = { n: pS(resto.n, pK(otro, neg(A))), d };
    }
    if (cua.length) { const L = lin.reduce((p, [l]) => pM(p, l), [k]), num = pD(resto.n, L)[0]; if (!num.length) return S(...out); const y = racional({ n: num, d: cua[0][0] }, v, prof); if (!y) return null; out.push(y); }
    return S(...out);
  }
  function comprobar(I, e, v = 'x') { // la derivada de la respuesta tiene que dar la función
    const d = derivar(I, v); let bien = 0;
    for (const x of [0.31, 0.77, 1.43, 2.19, 3.61, -0.53, -1.87]) { const a = ev(d, x, v), b = ev(e, x, v); if (!isFinite(a) || !isFinite(b)) continue; if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(b))) return false; bien++; }
    return bien > 1;
  }
  function primitiva(e, v = 'x') { try { const I = integrar(e, v); return I && comprobar(I, simp(e), v) ? I : null; } catch (_) { return null; } }
  function area(f, a, b) { // integral definida numérica (Simpson adaptativo); NaN si se va a infinito
    let n = 0; const S3 = (x, y, fx, fm, fy) => ((y - x) / 6) * (fx + 4 * fm + fy);
    const rec1 = (x, y, fx, fm, fy, s, eps, p) => { const m = (x + y) / 2, l = f((x + m) / 2), r = f((m + y) / 2); if (!isFinite(l) || !isFinite(r) || ++n > 60000) return NaN; const i = S3(x, m, fx, l, fm), d = S3(m, y, fm, r, fy), t = i + d - s; if (p <= 0) return Math.abs(t) > 1e-5 ? NaN : i + d; return Math.abs(t) < 15 * eps ? i + d + t / 15 : rec1(x, m, fx, l, fm, i, eps / 2, p - 1) + rec1(m, y, fm, r, fy, d, eps / 2, p - 1); };
    let tot = 0; const K = 16; for (let i = 0; i < K; i++) { const x = a + ((b - a) * i) / K, y = a + ((b - a) * (i + 1)) / K, m = (x + y) / 2, fx = f(x), fy = f(y), fm = f(m); if (![fx, fy, fm].every(isFinite)) return NaN; tot += rec1(x, y, fx, fm, fy, S3(x, y, fx, fm, fy), 1e-10, 40); }
    return tot;
  }

  /* ---------- Reconocer un decimal: 0.7071… = √2/2 ---------- */
  function reconocer(x) {
    if (!isFinite(x)) return null;
    if (Math.abs(x) < 1e-10) return CERO;
    const cerca = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
    const enFrac = (y, Q) => { for (let q = 1; q <= Q; q++) { const p = Math.round(y * q); if (cerca(y * q, p) && Math.abs(p) < 1e5 && p) return N(p, q); } return null; };
    let r = enFrac(x, 24); if (r) return r;
    r = enFrac(x / Math.PI, 12); if (r) return M(r, { t: 'c', c: 'pi' });
    const c = enFrac(x * x, 16); if (c && c.p < 1000) return M(N(Math.sign(x)), PW(c, MEDIO));
    for (const [y, f] of [[Math.log(Math.abs(x)), (k) => M(N(Math.sign(x)), PW({ t: 'c', c: 'e' }, k))], [Math.exp(x), (k) => F('ln', k)]]) { const k = isFinite(y) && enFrac(y, 4); if (k && Math.abs(k.p) < 60) return f(k); }
    return null;
  }

  /* ---------- Resolver ---------- */
  function cuadratica(p) { // raíces exactas de ax² + bx + c; { reales, D, complejas }
    const [c, b, a] = p, D = suma(mult(b, b), neg(mult(N(4), mult(a, c)))), i2a = inv(mult(N(2), a)), mb = mult(neg(b), i2a);
    if (val(D) < 0) return { D, reales: [], compleja: [mb, simp({ t: 'f', f: 'abs', x: M(PW(neg(D), MEDIO), i2a) })] };
    if (val(D) === 0) return { D, reales: [mb] };
    const s = M(PW(D, MEDIO), i2a), r = [S(mb, menos(s)), S(mb, s)];
    return { D, reales: r.sort((x, y) => ev(x) - ev(y)) };
  }
  function raicesPol(p) { // todas las reales de un polinomio: [{ e, v, m }]
    p = rec(p); if (p.length < 2) return [];
    const out = [];
    for (const [q, m] of factores(p).f) {
      if (q.length === 2) out.push({ e: mult(neg(q[0]), inv(q[1])), m }); else if (q.length === 3) cuadratica(q).reales.forEach((e) => out.push({ e, m })); else numericas(q).forEach((x) => out.push({ e: reconocer(x) || N(x), m, aprox: !reconocer(x) }));
    }
    return out.map((r) => ({ ...r, v: ev(r.e) })).sort((a, b) => a.v - b.v);
  }
  function numericas(p) { // raíces reales aisladas con los puntos críticos
    if (p.length === 2) return [-val(p[0]) / val(p[1])];
    const d = rec(p.slice(1).map((c, i) => mult(c, N(i + 1)))), R = 1 + Math.max(...p.slice(0, -1).map((c) => Math.abs(val(c) / val(p[p.length - 1])))), cr = [-R, ...numericas(d), R], out = [];
    const esc = Math.max(...p.map((c) => Math.abs(val(c))));
    for (let i = 0; i < cr.length - 1; i++) { const a = cr[i], b = cr[i + 1], fa = pV(p, a), fb = pV(p, b); if (Math.abs(fa) < 1e-11 * esc) out.push(a); if (fa * fb < 0) out.push(biseccion((x) => pV(p, x), a, b)); }
    return out.sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 1e-7);
  }
  function biseccion(f, a, b) { let fa = f(a); for (let i = 0; i < 200; i++) { const m = (a + b) / 2, fm = f(m); if (fm === 0 || m === a || m === b) return m; if (fa * fm < 0) b = m; else { a = m; fa = fm; } } return (a + b) / 2; }
  function ceros(f, a, b, n = 4000) { // ceros numéricos de una función cualquiera
    const out = [], h = (b - a) / n; let x0 = a, f0 = f(a);
    const mete = (x) => { if (Math.abs(f(x)) < 1e-7 && !out.some((y) => Math.abs(x - y) < 1e-6)) out.push(Math.abs(x) < 1e-10 ? 0 : x); };
    if (f0 === 0 && Math.abs(f(a + h)) > 1e-200) mete(a);
    let fp = NaN;
    for (let i = 1; i <= n; i++) {
      const x = a + i * h, y = f(x);
      if (y === 0) { if (Math.abs(f0) > 1e-200 && Math.abs(f(x + h)) > 1e-200) mete(x); } else if (isFinite(f0) && isFinite(y) && f0 * y < 0) { const r = biseccion(f, x0, x); if (Math.abs(f(r)) < 1e-6 * Math.max(1, Math.abs(f0), Math.abs(y))) mete(r); }
      // toca el eje sin cruzarlo
      if (isFinite(fp) && isFinite(f0) && isFinite(y) && f0 !== 0 && Math.abs(f0) <= Math.abs(fp) && Math.abs(f0) <= Math.abs(y) && fp * f0 > 0 && f0 * y > 0) { let l = x0 - h, r = x; for (let k = 0; k < 90; k++) { const m1 = l + (r - l) / 3, m2 = r - (r - l) / 3; if (Math.abs(f(m1)) < Math.abs(f(m2))) r = m2; else l = m1; } const m = (l + r) / 2; if (Math.abs(fp) < 1e-9 && Math.abs(y) < 1e-9) { fp = f0; f0 = y; x0 = x; continue; } const red = Math.abs(f(Math.round(m * 1e6) / 1e6)) <= 1e-12 ? Math.round(m * 1e6) / 1e6 : m; if (Math.abs(f(red)) < 1e-10) mete(red); }
      fp = f0; f0 = y; x0 = x;
    }
    return out.sort((p, q) => p - q);
  }
  const conTrig = (e) => (e.t === 'f' && ['sin', 'cos', 'tan'].includes(e.f) && variables(e.x).size > 0) || (e.a ? e.a.some(conTrig) : e.t === '^' ? conTrig(e.b) || conTrig(e.e) : e.t === 'f' ? conTrig(e.x) : false);
  // Raíces de e = 0. { r: [{e, v, m}], todo?, trig? }
  function raices(e, v = 'x') {
    e = simp(e);
    if (esN(e, 0)) return { r: [], todo: true };
    const f = frac(e, v);
    if (f) { if (!f.n.length) return { r: [], todo: true }; return { r: raicesPol(f.n).filter((x) => Math.abs(pV(f.d, x.v)) > 1e-9), quitadas: raicesPol(f.n).filter((x) => Math.abs(pV(f.d, x.v)) <= 1e-9), frac: f }; }
    const g = (x) => ev(e, x, v), trig = conTrig(e), l = trig ? ceros(g, 0, 2 * Math.PI - 1e-9) : [...ceros(g, -20, 20, 8000), ...ceros(g, 20, 1000, 4000), ...ceros(g, -1000, -20, 4000)].sort((a, b) => a - b);
    return { r: l.filter((x, i) => !i || x - l[i - 1] > 1e-6).slice(0, 12).map((x) => { const c = reconocer(x); return { e: c || N(x), v: x, m: 1, aprox: !c }; }), trig, num: true };
  }
  const OPS = { '<': (a) => a < 0, '>': (a) => a > 0, '<=': (a) => a <= 0, '>=': (a) => a >= 0 };
  // e op 0 → lista de intervalos [{ a, b, ca, cb }] (null = infinito)
  function inecuacion(e, op, v = 'x') {
    e = simp(e); const f = frac(e, v), g = (x) => ev(e, x, v), pts = [];
    const cerrado = op.includes('=');
    if (f) { for (const r of raicesPol(f.d)) pts.push({ ...r, c: false }); for (const r of raicesPol(f.n)) if (!pts.some((p) => Math.abs(p.v - r.v) < 1e-9)) pts.push({ ...r, c: cerrado }); } else return null;
    pts.sort((a, b) => a.v - b.v);
    const out = [], prueba = (i) => { const a = pts[i - 1], b = pts[i], x = !a && !b ? 0.123 : !a ? b.v - 1 : !b ? a.v + 1 : (a.v + b.v) / 2; return OPS[op](g(x)); };
    for (let i = 0; i <= pts.length; i++) {
      const a = pts[i - 1] || null, b = pts[i] || null;
      if (prueba(i)) { const u = out[out.length - 1]; if (u && u.b && a && u.b.v === a.v && u.cb) { u.b = b; u.cb = !!b && b.c; } else out.push({ a, b, ca: !!a && a.c, cb: !!b && b.c }); } else if (a && a.c && !(out.length && out[out.length - 1].b === a)) { if (!prueba(i)) out.push({ a, b: a, ca: true, cb: true }); }
    }
    return out.filter((q, i, l) => !(q.a && q.a === q.b && l.some((o) => o !== q && ((o.a === q.a && o.ca) || (o.b === q.a && o.cb)))));
  }
  function intervalos(l, F = latex) {
    const inf = F === latex ? '\\infty' : '∞', U = F === latex ? ' \\cup ' : ' ∪ ';
    if (!l.length) return F === latex ? '\\varnothing' : 'ningún número';
    if (l.length === 1 && !l[0].a && !l[0].b) return F === latex ? '\\mathbb{R}' : 'todos los reales';
    return l.map((q) => (q.a && q.a === q.b ? (F === latex ? `\\{${F(q.a.e)}\\}` : `{${F(q.a.e)}}`) : `${q.ca ? '[' : '('}${q.a ? F(q.a.e) : '-' + inf}, ${q.b ? F(q.b.e) : inf}${q.cb ? ']' : ')'}`)).join(U);
  }
  function sistema(ecs, vs) { // ecuaciones lineales (iguales a 0) → { v: valor } | 'ninguna' | 'infinitas' | null
    const A = [];
    for (const e of ecs) { const f = [], c0 = vs.reduce((x, v) => cambiar(x, v, CERO), simp(e)); for (const v of vs) { const d = simplificar(derivar(simp(e), v), v); if (d.t !== 'n') return null; f.push(d); } if (c0.t !== 'n') return null; A.push([...f, neg(c0)]); }
    const n = vs.length; let fila = 0; const pivotes = [];
    for (let c = 0; c < n && fila < A.length; c++) { const p = A.findIndex((f, i) => i >= fila && f[c].p !== 0); if (p < 0) continue; [A[fila], A[p]] = [A[p], A[fila]]; const k = inv(A[fila][c]); A[fila] = A[fila].map((x) => mult(x, k)); A.forEach((f, i) => { if (i !== fila && f[c].p !== 0) { const q = neg(f[c]); A[i] = f.map((x, j) => suma(x, mult(q, A[fila][j]))); } }); pivotes.push(c); fila++; }
    if (A.some((f) => f.slice(0, n).every((x) => x.p === 0) && f[n].p !== 0)) return 'ninguna';
    if (pivotes.length < n) return 'infinitas';
    return Object.fromEntries(vs.map((v, i) => [v, A[i][n]]));
  }

  /* ---------- Límites ---------- */
  // a: número, Infinity o -Infinity; lado: 0, 1 (derecha) o -1. Devuelve { valor: árbol|±Infinity|null, izq, der }
  function limite(e, a, lado = 0, v = 'x') {
    e = simp(e); const f0 = frac(e, v);
    if (f0 && f0.d.length) { const g = pG(f0.n, f0.d); if (g.length > 1) e = simp({ t: '*', a: [pE(pD(f0.n, g)[0], v), PW(pE(pD(f0.d, g)[0], v), -1)] }); }
    const f = (x) => ev(e, x, v);
    if (!isFinite(a)) {
      if (f0) { let { n, d } = f0; const s = Math.sign(val(n[n.length - 1] || UNO) / val(d[d.length - 1])) * (a < 0 && (n.length - d.length) % 2 ? -1 : 1); return { valor: !n.length || n.length < d.length ? CERO : n.length === d.length ? mult(n[n.length - 1], inv(d[d.length - 1])) : s * Infinity }; }
      const s = Math.sign(a), l = [10, 30, 100, 300, 600, 1e3, 3e3, 1e4, 1e5, 1e6].map((x) => f(s * x)); return { valor: tendencia(l) };
    }
    const directo = f(a); if (isFinite(directo) && lado === 0 && Math.abs(f(a + 1e-7) - directo) < 1e-3 * Math.max(1, Math.abs(directo)) && Math.abs(f(a - 1e-7) - directo) < 1e-3 * Math.max(1, Math.abs(directo))) return { valor: reconocer(directo) || N(directo), directo: true };
    const de = (s) => { const h = [0.02, 0.01, 0.005, 0.0025, 0.00125], y = h.map((k) => f(a + s * k)); if (y.every(isFinite)) { const T = [y]; for (let j = 1; j < 5; j++) T.push(T[j - 1].slice(1).map((q, i) => q + (q - T[j - 1][i]) / (2 ** j - 1))); const r = T[4][0]; if (Math.abs(r - T[3][1]) < 1e-6 * Math.max(1, Math.abs(r))) return reconocer(Math.round(r * 1e8) / 1e8 === Math.round(r * 1e6) / 1e6 ? Math.round(r * 1e6) / 1e6 : r) || N(+r.toFixed(6)); } return tendencia([1e-1, 1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7].map((k) => f(a + s * k))); };
    if (lado) return { valor: de(lado) };
    const izq = de(-1), der = de(1), igual = izq !== null && der !== null && (typeof izq === 'number' || typeof der === 'number' ? izq === der : Math.abs(ev(izq) - ev(der)) < 1e-5);
    return { valor: igual ? der : null, izq, der };
  }
  function tendencia(l) {
    const b = l.filter((x) => !Number.isNaN(x)); if (b.length < 5) return null;
    const u = b[b.length - 1], p = b[b.length - 2], q = b[b.length - 3];
    if (!isFinite(u)) return u;
    if (Math.abs(u) > 12 && Math.sign(u) === Math.sign(p) && Math.abs(u) > Math.abs(p) * 1.05 && Math.abs(p) > Math.abs(q) * 1.02) return u > 0 ? Infinity : -Infinity;
    if (Math.abs(u - p) < 1e-3 * Math.max(1, Math.abs(u)) && Math.abs(p - q) < 2e-2 * Math.max(1, Math.abs(u))) { for (const k of [{ t: 'c', c: 'e' }, PW({ t: 'c', c: 'e' }, -1), M(MEDIO, { t: 'c', c: 'pi' }), M(N(-1, 2), { t: 'c', c: 'pi' })]) if (Math.abs(u - ev(k)) < 1e-5) return k; const c = Math.abs(u) < 1e-4 ? 0 : Math.round(u * 1e4) / 1e4; return reconocer(c) || reconocer(u) || N(c); }
    return null;
  }

  window.Algebra = { N, X, CERO, UNO, val, neg, inv, mult, suma, leer, simp, S, M, PW, F, menos, div, clave, latex, texto, ev, variables, tiene, cambiar, derivar, pol, pE, pV, frac, factores, factorizar, expandir, simplificar,
    primitiva, area, reconocer, cuadratica, raicesPol, raices, ceros, conTrig, inecuacion, intervalos, sistema, limite, esN, partes, sep };
})();
