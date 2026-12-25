/* Mi Pizarra — ejercicios del Asistente (window.Ejercicios).
   Saca la expresión del mensaje, la resuelve con window.Algebra (matematicas.js) y devuelve
   { texto, acciones, sugerencias } con el procedimiento listo para la pizarra. */
(() => {
  'use strict';
  const A = window.Algebra, { S, M, PW, N, simp, menos } = A;
  const tex = A.latex, bon = (e) => A.texto(e, true), motor = (e) => A.texto(e, false);
  const sinTildes = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lista = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]);
  const pasos = (l) => ({ tipo: 'formula', latex: l.length > 1 ? `\\begin{aligned} ${l.join(' \\\\[6pt] ')} \\end{aligned}` : l[0].replace(/&/g, '') });
  const di = (texto, acciones = [], sugerencias = []) => ({ texto, acciones, sugerencias });
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /* ---------- Encontrar las expresiones dentro del mensaje ---------- */
  const NUMEROS = { cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
  // Matemáticas dichas con palabras: «equis al cuadrado más tres» → x^2 + 3
  function hablar(s) {
    return ' ' + sinTildes(String(s).toLowerCase()).replace(/[−–—]/g, '-').replace(/π/g, 'pi').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/=</g, '<=').replace(/=>/g, '>=')
      .replace(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b(?!\s+(?:ecuaciones|puntos|funciones))/g, (w) => NUMEROS[w])
      .replace(/\bequis\b/g, 'x').replace(/\binfinito\b/g, '∞')
      .replace(/\s+(?:elevado\s+)?al\s+cuadrado\b/g, '^2').replace(/\s+(?:elevado\s+)?al\s+cubo\b/g, '^3').replace(/\s+elevad[oa]\s+a(?:\s+la)?\s+/g, '^').replace(/\s+a\s+la\s+(\d+|x|n)\b/g, '^$1')
      .replace(/\b(?:la\s+)?raiz\s+cubica\s+de\s+/g, 'cbrt ').replace(/\b(?:la\s+)?raiz\s+(?:cuadrada\s+)?de\s+(?=[\d(]|x\b)/g, 'sqrt ')
      .replace(/\b(seno|coseno|tangente)\s+(?:de\s+)?(?=[\d(a-z])/g, (_, f) => ({ seno: 'sin ', coseno: 'cos ', tangente: 'tan ' })[f]).replace(/\blogaritmo\s+natural\s+de\s+/g, 'ln ')
      .replace(/(?<=[\w)]\s+)mas(?=\s+[\w(])/g, '+').replace(/(?<=[\w)]\s+)menos(?=\s+[\w(])/g, '-').replace(/(?<=[\w)]\s+)por(?=\s+[\d(x])/g, '*').replace(/(?<=[\w)]\s+)(?:dividido\s+)?(?:entre|sobre)(?=\s+[\d(x])(?!\s+\d+\s+y\s)/g, '/')
      .replace(/\bmenos\s+(?=\d|x\b)/g, '-').replace(/\s+(?:es\s+)?igual\s+a\s+/g, ' = ').replace(/\s+es\s+mayor\s+que\s+/g, ' > ').replace(/\s+es\s+menor\s+que\s+/g, ' < ').replace(/\s+mayor\s+o\s+igual\s+(?:a|que)\s+/g, ' >= ').replace(/\s+menor\s+o\s+igual\s+(?:a|que)\s+/g, ' <= ').replace(/\s+mayor\s+que\s+/g, ' > ').replace(/\s+menor\s+que\s+/g, ' < ')
      .replace(/[¿?¡!"“”«»]/g, ' ').replace(/[.,:;](?=\s|$)/g, ' $& ').replace(/\s+/g, ' ') + ' ';
  }
  const FUNS = /arcsen|arcsin|arccos|arctan|sinh|cosh|tanh|sqrt|cbrt|raiz|asin|acos|atan|asen|sin|sen|cos|tan|tg|sec|csc|cot|abs|exp|log|ln|pi/g;
  const JUNTAS = /^(?:[a-z]|[2-9]?xy|ab|bc|ac|[mkabcn]x|xe|vt|at|pir)$/;
  const trozoOk = (w) => (w.match(/[a-z]+/g) || []).every((l) => l.replace(FUNS, ' ').split(' ').every((r) => !r || JUNTAS.test(r))) && !/[^\w+\-*/^()|.,=<>'·√²³⁴⁵\[\]]/.test(w);
  const REL = /(<=|>=|<|>|=)/;
  function leerRel(s) { // expresión o relación con un solo signo
    const p = s.split(REL); if (p.length === 1) { const e = A.leer(s); return e && { e, s }; }
    if (p.length !== 3) return null;
    const l = A.leer(p[0]), r = A.leer(p[2]); return l && r && { l, op: p[1], r, s };
  }
  const SOLAS = new Set(['a', 'y', 'e', 'o', 'u']), esOp = (w) => !!w && /^[+\-*/^=<>]+$|[+\-*/^=<>(]$|^[+\-*/^=<>)]/.test(w);
  function extraer(mensaje) {
    const w = hablar(mensaje).replace(/\b([a-z])'*\s*\(\s*x\s*\)\s*=\s*/g, ' ').replace(/\s*(<=|>=|=|<|>)\s*/g, ' $1 ').trim().split(/\s+/), out = [];
    const ok = w.map((x, i) => (SOLAS.has(x) ? (/^[+\-*/^=<>]+$/.test(w[i - 1] || '') && !/^(?:de|hasta|a)$/.test(w[i + 1] || '')) || /^[+\-*/^=<>]+$/.test(w[i + 1] || '') : trozoOk(x)));
    for (let i = 0; i < w.length; i++) {
      if (!ok[i]) continue;
      let fin = i; while (fin + 1 < w.length && ok[fin + 1]) fin++;
      for (let j = fin; j >= i; j--) {
        const r = leerRel(w.slice(i, j + 1).join(' ')); if (!r) continue;
        // «3 x^2» es un producto, pero «2 5» son dos números
        if (/\d\s+\d/.test(r.s)) continue;
        out.push({ ...r, i, j, antes: w.slice(Math.max(0, i - 3), i).join(' ') }); i = j; break;
      }
    }
    out.palabras = w; return out;
  }
  const conVar = (e) => A.variables(e).size > 0;
  // La función de la que se habla: la escrita, o la de la gráfica elegida, o la última que salió en el chat.
  let ultima = null;
  function deGrafica(ctx) {
    const gs = ctx.graficas || [], g = gs.find((q) => q.seleccionada) || gs[gs.length - 1]; if (!g) return null;
    const vals = { ...(g.parametros || {}) }; let f = null;
    for (const e of g.funciones) {
      const s = sinTildes(e.toLowerCase()); let m = /^\s*([a-df-wz])\s*=\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(s); if (m) { if (!(m[1] in vals)) vals[m[1]] = +m[2].replace(',', '.'); continue; }
      if (/^\s*(?:x\s*=|y\s*[<>]|(?:[a-z]\w*\s*=\s*)?\(.*[,;].*\)\s*$)/.test(s) || /[{}']/.test(s) || /\b[f-h]\s*\(/.test(s.replace(/^\s*[a-z]\s*\(\s*x\s*\)\s*=/, ''))) continue;
      const x = A.leer(s.replace(/^\s*(?:[a-z]\s*\(\s*x\s*\)|y)\s*=\s*/, '')); if (x) f = x;
    }
    if (!f) return null;
    for (const v of A.variables(f)) if (v !== 'x') { const q = vals[v] ?? 1; f = A.cambiar(simp(f), v, A.reconocer(+q) || N(+q)); }
    return simp(f);
  }
  function funcion(ex, ctx) { // { f, v, nueva }
    const l = ex.filter((q) => (q.e ? conVar(q.e) : q.op === '=' && (bon(simp(q.l)) === 'y') && conVar(q.r))), q = l[0];
    if (q) { const f = q.e || q.r, vs = A.variables(f), v = vs.has('x') ? 'x' : [...vs][0]; ultima = { f: simp(f), v }; return { f, v, nueva: true, q }; }
    const g = deGrafica(ctx), elegida = (ctx.graficas || []).some((k) => k.seleccionada);
    return g && (elegida || !ultima) ? { f: g, v: 'x', deGrafica: true } : ultima ? { ...ultima } : null;
  }
  const FALTA = (que, ej) => di(`¿De qué función? Escríbela, por ejemplo: «${que} ${ej}».`);
  const valor = (e) => { const s = bon(e), v = A.ev(e); return /[√πe^/]|ln/.test(s) && !/^-?\d+$/.test(s) ? `${s} ${Math.abs(v - +v.toFixed(4)) < 1e-12 ? '=' : '≈'} ${+v.toFixed(4)}` : s; };
  const numTex = (r) => (r.aprox ? String(+r.v.toFixed(4)) : tex(r.e)), numBon = (r) => (r.aprox ? String(+r.v.toFixed(4)) : bon(r.e));
  const igual = (r) => (r.aprox ? '\\approx' : '=');
  const num = (e) => (e ? A.ev(simp(e)) : NaN);
  // «de 0 a 2», «entre 0 y 2», «desde -1 hasta 3», «en [0, 2]»
  function rango(m) {
    const n = String.raw`(-?\s*(?:∞|\d*\.?\d*\s*pi(?:\/\d+)?|\d+(?:\.\d+)?(?:\/\d+)?|e\b))`, t = hablar(m);
    const r = new RegExp(String.raw`(?:\b(?:de|desde|entre|x\s*=)\s*${n}\s+(?:a|hasta|y)\s+(?:x\s*=\s*)?${n}(?=\s|$))|\[\s*${n}\s*[,;]\s*${n}\s*\]`).exec(t); if (!r) return null;
    const p = (s) => { s = s.replace(/\s/g, ''); return s.includes('∞') ? null : A.leer(s); }, a = p(r[1] || r[3]), b = p(r[2] || r[4]);
    return a && b ? { a: simp(a), b: simp(b), quita: r[0] } : null;
  }

  /* ---------- Resolver ---------- */
  function partirEcs(m) {
    const t = hablar(m).replace(/\s*(<=|>=|=|<|>)\s*/g, ' $1 ');
    if ((t.match(REL_G) || []).length < 2) return null;
    const p = t.split(/\s[,;]\s|\n|(?<=[\w)])\s+y\s+(?=[\w(]|-\S)/).map((s) => extraer(s).find((q) => q.op)).filter(Boolean);
    return p.length > 1 ? p : null;
  }
  const REL_G = /<=|>=|=|<|>/g;
  function resolver(m, ctx) {
    const ecs = partirEcs(m); if (ecs && ecs.every((q) => q.op === '=')) { const r = sistema(ecs); if (r) return r; }
    const ex = extraer(m), des = /despej\w*\s+(?:la\s+|a\s+)?([a-z])\b/.exec(sinTildes(m.toLowerCase()));
    let q = ex.find((o) => o.op);
    if (!q) { // «resuelve x^2 - 4» = 0
      const f = funcion(ex, ctx); if (!f) return di('¿Qué ecuación resuelvo? Por ejemplo: «resuelve x^2 - 5x + 6 = 0».');
      q = { l: f.f, op: '=', r: A.CERO };
    }
    const e = simp(S(q.l, menos(q.r))), vs = [...A.variables(e)];
    if (des || vs.length > 1) return despejar(q, e, des ? des[1] : vs.includes('y') ? 'y' : vs.includes('x') ? 'x' : vs[0], !des, m);
    if (!vs.length && (conVar(q.l) || conVar(q.r))) return A.esN(e, 0) ? di('Se cumple para cualquier valor: tiene infinitas soluciones.', [pasos([`${tex(q.l)} &= ${tex(q.r)}`, '0 &= 0'])]) : di('No tiene solución: al simplificar queda una igualdad falsa.', [pasos([`${tex(q.l)} &= ${tex(q.r)}`, `${tex(e)} &= 0 \\quad \\text{(falso)}`])]);
    if (!vs.length) return di(Math.abs(num(e)) < 1e-12 === (q.op === '=') ? 'Eso es cierto: los dos lados cumplen.' : 'Eso no se cumple.');
    const v = vs[0];
    if (q.op !== '=') return inecuacion(q, e, v);
    const orig = `${tex(q.l)} &= ${tex(q.r)}`, p = A.pol(e, v), sug = ['Grafícala'];
    ultima = { f: e, v };
    const R = A.raices(e, v), l = [orig];
    R.r = R.r.filter((r) => { const a = A.ev(q.l, r.v, v), b = A.ev(q.r, r.v, v); return isFinite(a) && isFinite(b) && Math.abs(a - b) < 1e-5 * Math.max(1, Math.abs(a)); });
    if (R.todo) return di('Se cumple para cualquier valor: tiene infinitas soluciones.', [pasos([orig, `0 &= 0`])]);
    if (p && p.length === 1) return di('No tiene solución: al simplificar queda una igualdad falsa.', [pasos([orig, `${tex(p[0])} &= 0 \\quad \\text{(falso)}`])]);
    const otra = (s) => { if (!l.includes(s)) l.push(s); };
    if (p && p.length === 2) {
      const [b, a] = p; otra(`${tex(M(a, A.X(v)))} &= ${tex(A.neg(b))}`);
      if (!A.esN(a, 1)) otra(`${v} &= \\frac{${tex(A.neg(b))}}{${tex(a)}}`); otra(`${v} &= ${tex(R.r[0].e)}`);
      return di(`${v} = ${valor(R.r[0].e)}`, [pasos(l)], sug);
    }
    if (p && p.length === 3) {
      const [c, b, a] = p, C = A.cuadratica(p), F = A.factores(p); otra(`${tex(A.pE(p, v))} &= 0`);
      if (F.f.every(([g]) => g.length === 2)) otra(`${tex(A.factorizar(e, v))} &= 0`);
      const u = (n) => (n.p < 0 || n.q > 1 ? `\\left(${tex(n)}\\right)` : tex(n));
      if (b.p !== 0) { l.push(`${v} &= \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} = \\frac{${tex(A.neg(b))} \\pm \\sqrt{${u(b)}^2 - 4 \\cdot ${u(a)} \\cdot ${u(c)}}}{2 \\cdot ${u(a)}}`); l.push(`${v} &= \\frac{${tex(A.neg(b))} \\pm \\sqrt{${tex(C.D)}}}{${tex(A.mult(N(2), a))}}`); } else if (c.p !== 0) otra(`${v}^{2} &= ${tex(A.neg(A.mult(c, A.inv(a))))}`);
      if (C.compleja) {
        const [re, im] = C.compleja; l.push(`${v} &= ${A.esN(re, 0) ? '' : tex(re)} \\pm ${A.esN(im, 1) ? '' : tex(im) + '\\,'}i \\quad \\text{(no son reales)}`);
        return di(`No tiene soluciones reales: el discriminante es ${bon(C.D)}, menor que 0. En los complejos: ${v} = ${A.esN(re, 0) ? '' : bon(re)} ± ${A.esN(im, 1) ? '' : bon(im) + '·'}i.`, [pasos(l)], sug);
      }
    } else if (p) {
      otra(`${tex(A.pE(p, v))} &= 0`); const F = A.factorizar(e, v); if (F) otra(`${tex(F)} &= 0`);
    }
    const quit = (R.quitadas || []).length ? ` Ojo: ${lista(R.quitadas.map((r) => `${v} = ${numBon(r)}`))} no sirve porque anula un denominador.` : '';
    if (!R.r.length) return di((R.num ? 'No encontré soluciones reales.' : 'No tiene soluciones reales.') + quit, [pasos(l)], sug);
    if (R.r.length <= 4) R.r.forEach((r, i) => l.push(`${v}${R.r.length > 1 ? '_' + (i + 1) : ''} &${igual(r)} ${numTex(r)}`)); else l.push(`${v} &\\in \\left\\{${R.r.map(numTex).join(',\\; ')}\\right\\}`);
    return di(`${R.r.length > 1 ? 'Soluciones' : 'Solución'}: ${lista(R.r.map((r) => `${v} ${r.aprox ? '≈' : '='} ${r.aprox ? +r.v.toFixed(4) : valor(r.e)}${r.m > 1 ? ' (doble)'.replace('doble', r.m === 2 ? 'doble' : `multiplicidad ${r.m}`) : ''}`))}.${R.trig ? ' Estas son las de [0, 2π); se repiten en cada vuelta.' : ''}${quit}`, [pasos(l)], sug);
  }
  function inecuacion(q, e, v) {
    const r = A.inecuacion(e, q.op, v); if (!r) return di('Todavía solo resuelvo desigualdades con polinomios y fracciones, como «x^2 - 4 > 0».');
    const sg = { '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' }[q.op], l = [`${tex(q.l)} &${sg} ${tex(q.r)}`], F = A.factorizar(e, v);
    if (F && `${tex(F)} &${sg} 0` !== l[0]) l.push(`${tex(F)} &${sg} 0`);
    l.push(`${v} &\\in ${A.intervalos(r)}`); if (v === 'x') ultima = { f: e, v };
    return di(`Solución: ${A.intervalos(r, bon)}.`, [pasos(l)], ['Grafícala']);
  }
  function sistema(ecs) {
    const E = ecs.map((q) => simp(S(q.l, menos(q.r)))), vs = [...new Set(E.flatMap((e) => [...A.variables(e)]))].sort();
    if (!vs.length || vs.length > 4) return null;
    const cab = `\\left\\{\\begin{aligned} ${ecs.map((q) => `${tex(q.l)} &= ${tex(q.r)}`).join(' \\\\ ')} \\end{aligned}\\right.`;
    const R = A.sistema(E, vs), graf = [];
    if (vs.length === 2 && vs[0] === 'x' && vs[1] === 'y') for (const e of E) { const y = aislar(e, 'y'); if (y) graf.push(...y.map(motor)); }
    const dib = (pt) => (graf.length ? [{ tipo: 'grafica', funciones: pt ? [...graf, pt] : graf }] : []);
    if (R === 'ninguna') return di('El sistema no tiene solución' + (vs.length === 2 ? ': las rectas son paralelas.' : '.'), [{ tipo: 'formula', latex: cab }, ...dib()]);
    if (R === 'infinitas') return di('El sistema tiene infinitas soluciones: las ecuaciones dicen lo mismo o faltan datos.', [{ tipo: 'formula', latex: cab }]);
    if (R) {
      const l = [], [a, b] = vs;
      if (vs.length === 2 && E.length === 2) { // sustitución
        const i = E.findIndex((e) => A.tiene(e, b)), y = i >= 0 && aislar(E[i], b);
        if (y) { const o = E[1 - i]; l.push(`${b} &= ${tex(y[0])}`); if (A.tiene(o, b)) l.push(`${tex(A.cambiar(o, b, y[0]))} &= 0`); }
      }
      vs.forEach((v) => l.push(`${v} &= ${tex(R[v])}`)); void a;
      return di(`Solución: ${lista(vs.map((v) => `${v} = ${bon(R[v])}`))}.`, [pasosCon(cab, l), ...dib(vs.length === 2 ? `(${motor(R[vs[0]])}, ${motor(R[vs[1]])})` : null)]);
    }
    if (vs.length === 2 && E.length === 2) { // uno de los dos no es lineal: se despeja y se sustituye
      for (const b of [vs[1], vs[0]]) for (const i of [0, 1]) {
        const a = vs.find((v) => v !== b), y = aislar(E[i], b); if (!y || y.length > 1) continue;
        const u = A.cambiar(E[1 - i], b, y[0]), r = A.raices(u, a).r; if (!r.length) return di('No encontré soluciones reales: las curvas no se cruzan.', [{ tipo: 'formula', latex: cab }, ...dib()]);
        const pts = r.map((k) => { const yy = A.ev(y[0], k.v, a), o = A.reconocer(yy); return { [a]: numTex(k), [b]: o ? tex(o) : String(+yy.toFixed(4)), t: [k.aprox ? +k.v.toFixed(4) : bon(k.e), o ? bon(o) : +yy.toFixed(4)], n: a === 'x' ? [k.v, yy] : [yy, k.v] }; });
        return di(`${pts.length > 1 ? 'Soluciones' : 'Solución'}: ${lista(pts.map((p) => `(${(a === vs[0] ? p.t : [...p.t].reverse()).join(', ')})`))}.`,
          [pasosCon(cab, [`${b} &= ${tex(y[0])}`, `${tex(u)} &= 0`, ...pts.map((p) => `(${vs[0]}, ${vs[1]}) &= \\left(${p[vs[0]]}, ${p[vs[1]]}\\right)`)]), ...(graf.length > 1 ? [{ tipo: 'grafica', funciones: [...graf, ...pts.map((p) => `(${+p.n[0].toFixed(6)}, ${+p.n[1].toFixed(6)})`)] }] : [])]);
      }
    }
    return di('Ese sistema todavía no lo sé resolver. Puedo con los lineales y con los que dejan despejar una variable.');
  }
  const pasosCon = (cab, l) => ({ tipo: 'formula', latex: `\\begin{gathered} ${cab} \\\\[10pt] \\begin{aligned} ${l.join(' \\\\[6pt] ')} \\end{aligned} \\end{gathered}` });
  function aislar(e, v) { // despeja v en e = 0; lista de soluciones o null
    e = A.simplificar(e, v); const d = A.simplificar(A.derivar(e, v), v);
    if (A.esN(d, 0)) return null;
    if (!A.tiene(d, v)) return [A.simplificar(A.div(menos(A.cambiar(e, v, A.CERO)), d))];
    // k·v^n + resto = 0
    const t = e.t === '+' ? e.a : [e], con = t.filter((x) => A.tiene(x, v)); if (con.length !== 1) return null;
    const x = con[0].t === '*' ? con[0].a : [con[0]], g = x.filter((y) => A.tiene(y, v)); if (g.length !== 1) return null;
    const resto = S(A.CERO, ...t.filter((y) => y !== con[0])), k = M(...x.filter((y) => y !== g[0]), A.UNO), val = A.simplificar(A.div(menos(resto), k));
    if (g[0].t === 'v') return [val];
    if (g[0].t === '^' && g[0].b.t === 'v' && g[0].e.t === 'n') { const r = PW(val, A.inv(g[0].e)); return g[0].e.q === 1 && g[0].e.p % 2 === 0 ? [r, menos(r)] : [r]; }
    return null;
  }
  // «A = πr²»: las letras se leen en minúscula, pero se muestran como las escribió.
  const mayus = (e, m) => [...new Set(m.match(/(?<![A-Za-zÁ-ú])[A-Z](?![A-Za-zÁ-ú])/g) || [])].reduce((x, L) => (new RegExp(`(?<![A-Za-z])${L.toLowerCase()}(?![A-Za-z])`).test(m) ? x : A.cambiar(simp(x), L.toLowerCase(), A.X(L))), e);
  function despejar(q, e, v, adivinada, m) {
    if (!A.tiene(e, v)) return di(`En esa ecuación no aparece ${v}.`);
    const r = aislar(mayus(e, m), v); if (!r) return di(`No pude despejar ${v} en esa ecuación.`);
    const l = [`${tex(mayus(q.l, m))} &= ${tex(mayus(q.r, m))}`, r.length > 1 ? `${v} &= \\pm ${tex(r[0])}` : `${v} &= ${tex(r[0])}`];
    return di((adivinada ? 'Tiene varias variables, así que despejé ' + v + ': ' : '') + `${v} = ${r.length > 1 ? '±' : ''}${bon(r[0])}`, [pasos(l)], r.length === 1 && v === 'y' && [...A.variables(r[0])].join() === 'x' ? [`Grafica ${motor(r[0])}`] : []);
  }

  /* ---------- Cálculo ---------- */
  const REGLAS = { potencia: 'de la potencia', producto: 'del producto', cociente: 'del cociente', cadena: 'de la cadena' };
  const enPunto = (m) => { const r = /\b(?:en|cuando|si|para)\s+(?:el\s+punto\s+)?(?:x\s*=\s*)?(-?\s*(?:\d+(?:[.,]\d+)?(?:\/\d+)?|\d*\s*pi(?:\/\d+)?))(?=\s|$)/.exec(hablar(m)); return r ? simp(A.leer(r[1])) : null; };
  const quitaPunto = (m) => hablar(m).replace(/\b(?:en|cuando|si|para)\s+(?:el\s+punto\s+)?(?:x\s*=\s*)?-?\s*(?:\d+(?:[.,]\d+)?(?:\/\d+)?|\d*\s*pi(?:\/\d+)?)(?=\s|$)/g, ' ').replace(/\b(?:con\s+respecto\s+a|respecto\s+(?:a|de))\s+[a-z]\b/g, ' ');
  function derivar(m, ctx) {
    const t = sinTildes(m.toLowerCase()), o = funcion(extraer(quitaPunto(m)), ctx); if (!o) return FALTA('deriva', 'x^3 - 2x');
    const orden = /segunda|\bdos veces\b/.test(t) ? 2 : /tercera/.test(t) ? 3 : 1, rv = /respecto\s+(?:a|de)\s+([a-z])\b/.exec(t), v = rv ? rv[1] : o.v, us = new Set();
    const l = [`f(${v}) &= ${tex(o.f)}`]; let d = simp(o.f);
    for (let i = 1; i <= orden; i++) { const cr = A.derivar(d, v, us); d = A.simplificar(cr, v); const a = `f${"'".repeat(i)}(${v})`; l.push(`${a} &= ${tex(cr)}`); if (tex(cr) !== tex(d)) l.push(`&= ${tex(d)}`); }
    const x0 = enPunto(m); let txt = `f${"'".repeat(orden)}(${v}) = ${bon(d)}`;
    if (x0) { const y = A.cambiar(d, v, x0); l.push(`f${"'".repeat(orden)}\\left(${tex(x0)}\\right) &= ${tex(y)}`); txt += `\nEn ${v} = ${bon(x0)} vale ${valor(y)}.`; }
    const rs = [...us].filter((r) => r !== 'potencia' || us.size === 1).map((r) => REGLAS[r]); if (rs.length) txt += `\nUsé la regla ${lista(rs)}.`;
    if (!o.deGrafica) ultima = { f: simp(o.f), v };
    return di(txt, [pasos(l)], [v === 'x' ? `Grafica ${motor(simp(o.f))} y ${motor(d)}` : null, 'Máximos y mínimos'].filter(Boolean));
  }
  function integrar(m, ctx) {
    const r = rango(m), limpio = (r ? hablar(m).replace(r.quita, ' ') : hablar(m)).replace(/\bd\s?[xt]\b/g, ' '), o = funcion(extraer(limpio), ctx); if (!o) return FALTA('integra', 'x^2 + 1');
    const v = o.v, f = simp(o.f), I = A.primitiva(f, v), F = I && A.simplificar(I, v);
    ultima = { f, v };
    if (!r) {
      if (!F) return di('No encontré una antiderivada sencilla para esa función (puede que no exista). Si me das los límites, la calculo con números: «integra ' + motor(f) + ' de 0 a 1».');
      return di(`∫ ${bon(f)} d${v} = ${bon(F)} + C`, [pasos([`\\int ${f.t === '+' ? `\\left(${tex(f)}\\right)` : tex(f)} \\, d${v} &= ${tex(F)} + C`])], [`Integra ${motor(f)} de 0 a 1`]);
    }
    const a = num(r.a), b = num(r.b), n = A.area((x) => A.ev(f, x, v), a, b);
    if (!isFinite(n)) return di(`No pude calcularla: la función se va a infinito o no existe en algún punto entre ${bon(r.a)} y ${bon(r.b)}.`);
    let ex = F && simp(S(A.cambiar(F, v, r.b), menos(A.cambiar(F, v, r.a)))); if (ex && Math.abs(num(ex) - n) > 1e-5 * Math.max(1, Math.abs(n))) ex = null; ex = ex && A.simplificar(ex); if (!ex) ex = A.reconocer(+n.toFixed(10));
    const cab = `\\int_{${tex(r.a)}}^{${tex(r.b)}} ${f.t === '+' ? `\\left(${tex(f)}\\right)` : tex(f)} \\, d${v}`, l = [];
    if (F && ex) l.push(`${cab} &= \\left[ ${tex(F)} \\right]_{${tex(r.a)}}^{${tex(r.b)}}`, `&= ${tex(ex)}`); else l.push(`${cab} &${ex ? '=' : '\\approx'} ${ex ? tex(ex) : +n.toFixed(5)}`);
    const cruza = /\barea\b/.test(sinTildes(m.toLowerCase())) && A.ceros((x) => A.ev(f, x, v), a + 1e-6, b - 1e-6, 1500).length ? ' Ojo: la función cruza el eje x en ese tramo, así que la integral resta lo que queda por debajo.' : '';
    return di(`La integral vale ${ex ? valor(ex) : '≈ ' + +n.toFixed(5)}.${cruza}`, [pasos(l)], ['Grafícala']);
  }
  function limite(m, ctx) {
    const t = hablar(m), r = /(?:cuando\s+)?\b([a-z])\s*(?:tiende|->|→|va|se acerca)\s*(?:a(?:l)?\s+)?(\+|-|menos\s+|mas\s+)?\s*(∞|\S+?)(\+|-)?(?=\s|$)(?:\s+por\s+(?:la\s+)?(izquierda|derecha))?/.exec(t) || /\b(?:en|hacia)()\s+(?:x\s*=\s*)?(\+|-)?\s*(∞|-?\d+(?:[.,]\d+)?)(\+|-)?(?=\s|$)(?:\s+por\s+(?:la\s+)?(izquierda|derecha))?/.exec(t);
    if (!r) return di('¿A qué valor tiende x? Por ejemplo: «límite de sen(x)/x cuando x tiende a 0».');
    const o = funcion(extraer(t.replace(r[0], ' ').replace(/\blim(?:ite)?\b/g, ' ')), ctx); if (!o) return FALTA('límite de', '(x^2 - 4)/(x - 2) cuando x tiende a 2');
    const inf = r[3] === '∞', ng = /-|menos/.test(r[2] || ''), a0 = inf ? null : A.leer((ng ? '-' : '') + r[3]); if (!inf && !a0) return di('No entendí a qué valor tiende.');
    const a = inf ? (ng ? -Infinity : Infinity) : num(a0), lado = r[5] ? (r[5] === 'derecha' ? 1 : -1) : r[4] === '+' ? 1 : r[4] === '-' ? -1 : 0, v = o.v, f = simp(o.f), L = A.limite(f, a, lado, v);
    ultima = { f, v };
    const w = (x, T) => (x === null ? 'no existe' : typeof x === 'number' ? (x > 0 ? (T === tex ? '\\infty' : '∞') : T === tex ? '-\\infty' : '-∞') : T(x)), as = inf ? (ng ? '-\\infty' : '\\infty') : tex(simp(a0)), ini = `\\lim_{${v} \\to ${as}${lado ? (lado > 0 ? '^{+}' : '^{-}') : ''}} ${o.f.t === '+' ? `\\left(${tex(f)}\\right)` : tex(f)}`;
    if (L.valor === null) return di('El límite no existe.' + (L.izq !== undefined && (L.izq !== null && L.der !== null) ? ` Por la izquierda da ${w(L.izq, bon)} y por la derecha ${w(L.der, bon)}.` : ' La función no se acerca a un solo valor.'), [pasos([`${ini} \\quad \\text{no existe}`])], ['Grafícala']);
    const l = [`${ini} &= ${w(L.valor, tex)}`], s = A.simplificar(f, v); if (!inf && !L.directo && tex(s) !== tex(f) && A.frac(f, v)) l.unshift(`${ini} &= \\lim_{${v} \\to ${as}} ${s.t === '+' ? `\\left(${tex(s)}\\right)` : tex(s)}`), (l[1] = `&= ${w(L.valor, tex)}`);
    return di(`El límite es ${typeof L.valor === 'number' ? w(L.valor, bon) : valor(L.valor)}.`, [pasos(l)], ['Grafícala']);
  }
  function tangente(m, ctx) {
    const o = funcion(extraer(quitaPunto(m)), ctx), x0 = enPunto(m); if (!o) return FALTA('recta tangente a', 'x^2 en x = 1'); if (!x0) return di('¿En qué punto? Por ejemplo: «recta tangente a x^2 en x = 1».');
    const f = simp(o.f), k = A.simplificar(A.cambiar(A.derivar(f), 'x', x0)), y0 = A.simplificar(A.cambiar(f, 'x', x0)); if (!isFinite(num(k)) || !isFinite(num(y0))) return di(`En x = ${bon(x0)} la función no tiene recta tangente.`);
    const g = A.expandir(S(M(k, S(A.X(), menos(x0))), y0)); ultima = { f, v: 'x' };
    const rec = motor(g), pt = `(${motor(x0)}, ${motor(y0)})`;
    return di(`La recta tangente es y = ${bon(g)}. Su pendiente es f'(${bon(x0)}) = ${bon(k)}.`, [
      ...(o.deGrafica ? [{ tipo: 'agregar_funcion', funcion: rec }, { tipo: 'agregar_funcion', funcion: pt }] : [{ tipo: 'grafica', funciones: [motor(f), rec, pt] }]),
      pasos([`f(x) &= ${tex(f)}`, `f'(x) &= ${tex(A.simplificar(A.derivar(f)))}`, `m = f'\\left(${tex(x0)}\\right) &= ${tex(k)}`, `y &= ${tex(g)}`])]);
  }

  /* ---------- Álgebra ---------- */
  function algebra(m, ctx) {
    const t = sinTildes(m.toLowerCase()), ex = extraer(m), o = funcion(ex, ctx) || (ex[0] && ex[0].e ? { f: ex[0].e, v: 'x', nueva: true } : null); if (!o) return FALTA(/factor/.test(t) ? 'factoriza' : /simplif/.test(t) ? 'simplifica' : 'desarrolla', 'x^2 - 5x + 6');
    const vs = A.variables(o.f), f = simp(o.f); if (!vs.size) return calcular(m, ctx);
    ultima = { f, v: o.v };
    let r, dijo;
    if (/factor/.test(t)) {
      if (vs.size > 1) return di('Por ahora factorizo expresiones con una sola variable.');
      r = A.factorizar(f, o.v); if (!r) return di('Eso no es un polinomio, así que no lo puedo factorizar.');
      if (A.clave(simp(r)) === A.clave(f) && r.t !== '*' && r.t !== '^') { const C = A.pol(f, o.v).length === 3 && A.cuadratica(A.pol(f, o.v)); return di(C && C.reales.length ? `No se factoriza con números enteros. Sus raíces son ${lista(C.reales.map(bon))}.` : `${bon(f)} no se puede factorizar con números reales sencillos.`); }
      dijo = 'Factorizado';
    } else if (/simplif|reduc/.test(t)) { r = A.simplificar(f, o.v); dijo = 'Simplificado'; } else { r = A.expandir(o.f.t === '+' || o.f.t === '*' || o.f.t === '^' ? f : f, o.v); dijo = 'Desarrollado'; }
    const quita = A.frac(f, o.v) && /simplif/.test(t) ? A.raicesPol(A.frac(f, o.v).d).filter((q) => isFinite(A.ev(r, q.v, o.v))) : [];
    return di(`${dijo}: ${bon(r)}${quita.length ? ` (con ${o.v} ≠ ${lista(quita.map(numBon))})` : ''}`, [pasos([`${tex(o.f)} &= ${tex(r)}`])], ['Grafícala']);
  }
  function calcular(m, ctx) {
    const t = hablar(m); let r = /(\d+(?:[.,]\d+)?)\s*(?:%|por\s?ciento)\s+(?:de|del)\s+(\d+(?:[.,]\d+)?)/.exec(t);
    if (r) { const a = A.leer(r[1]), b = A.leer(r[2]), c = simp(M(a, b, N(1, 100))); return di(`El ${bon(a)} % de ${bon(b)} es ${A.ev(c)}.`, [pasos([`\\frac{${tex(a)}}{100} \\cdot ${tex(b)} &= ${+A.ev(c).toFixed(6)}`])]); }
    // «f(3)», «evalúa x^2 + 1 en x = 2»
    const fx = /\b[f-h]\s*\(\s*(-?\d+(?:[.,/]\d+)?|-?\d*pi(?:\/\d+)?)\s*\)/.exec(t), x0 = fx ? simp(A.leer(fx[1])) : enPunto(m);
    if (x0) {
      const o = funcion(extraer(fx ? t.replace(fx[0], ' ') : quitaPunto(m)), ctx); if (!o) return FALTA('evalúa', 'x^2 + 1 en x = 2');
      const y = A.cambiar(simp(o.f), o.v, x0), v = num(y); if (!isFinite(v)) return di(`La función no existe en ${o.v} = ${bon(x0)}.`);
      const s = Number.isNaN(v) ? y : A.simplificar(y); ultima = { f: simp(o.f), v: o.v };
      return di(`f(${bon(x0)}) = ${valor(s)}`, [pasos([`f(${o.v}) &= ${tex(o.f)}`, `f\\left(${tex(x0)}\\right) &= ${tex(s)}`])]);
    }
    const ex = extraer(m).filter((q) => q.e).sort((a, b) => b.s.length - a.s.length)[0]; if (!ex) return null;
    if (conVar(ex.e)) return algebra('simplifica ' + ex.s, ctx);
    const s = A.simplificar(simp(ex.e)), v = num(s); if (!isFinite(v)) return di('Esa cuenta no da un número real (¿división por cero o raíz de un negativo?).');
    const exacto = tex(s), d = +v.toFixed(6), txt = bon(s), entero = /^-?\d+$/.test(txt);
    return di(`${bon(ex.e)} = ${entero ? txt : `${txt} ≈ ${d}`}`.replace(/^(.+) = \1( ≈|$)/, '$1$2').replace(/ ≈ (\S+)$/, (_, n) => (Math.abs(v - +n) < 1e-12 ? ' = ' : ' ≈ ') + n), [pasos([`${tex(ex.e)} &= ${exacto}${entero || /^-?[\d.]+$/.test(exacto) ? '' : ` \\approx ${+v.toFixed(4)}`}`])]);
  }
  function tabla(m, ctx) {
    const r = rango(m), o = funcion(extraer(r ? hablar(m).replace(r.quita, ' ') : m), ctx); if (!o) return FALTA('tabla de valores de', 'x^2 de -3 a 3');
    const a = r ? num(r.a) : -3, b = r ? num(r.b) : 3, n = b - a, paso = n <= 12 && Number.isInteger(n) ? 1 : n / 10; if (!(n > 0)) return di('El primer número del rango tiene que ser menor que el segundo.');
    const f = simp(o.f), filas = []; ultima = { f, v: o.v };
    for (let i = 0; i <= Math.round(n / paso); i++) { const x = +(a + i * paso).toFixed(6), y = A.ev(f, x, o.v), c = isFinite(y) ? A.reconocer(y) : null; filas.push(`${x} & ${isFinite(y) ? (c && tex(c).length < 14 ? tex(c) : +y.toFixed(2)) : '\\text{no existe}'}`); }
    return di(`Tabla de ${bon(f)} de ${+a.toFixed(3)} a ${+b.toFixed(3)}.`, [{ tipo: 'formula', latex: `\\begin{array}{c|c} ${o.v} & f(${o.v}) = ${tex(f)} \\\\ \\hline ${filas.join(' \\\\ ')} \\end{array}` }], ['Grafícala']);
  }

  /* ---------- Analizar una función ---------- */
  function condiciones(e, l = []) { // dónde existe: [{ e, op }]
    if (e.a) e.a.forEach((x) => condiciones(x, l));
    else if (e.t === '^') { condiciones(e.b, l); condiciones(e.e, l); if (e.e.t === 'n' && A.tiene(e.b)) { const par = e.e.q % 2 === 0; if (par) l.push({ e: e.b, op: e.e.p < 0 ? '>' : '>=' }); else if (e.e.p < 0) l.push({ e: e.b, op: '!=' }); } } else if (e.t === 'f') { condiciones(e.x, l); if (e.f === 'ln' || e.f === 'log') l.push({ e: e.x, op: '>' }); if (e.f === 'tan') l.push({ e: A.simp({ t: 'f', f: 'cos', x: e.x }), op: '!=' }); if (e.f === 'asin' || e.f === 'acos') l.push({ e: S(A.UNO, menos(PW(e.x, N(2)))), op: '>=' }); }
    return l;
  }
  const cumple = (y, op) => (op === '>' ? y > 1e-12 : op === '>=' ? y >= -1e-12 : Math.abs(y) > 1e-9);
  function dominio(f) { // { l: intervalos } o { texto }
    const c = condiciones(f); if (!c.length) return { l: [{ a: null, b: null }], pts: [] };
    if (c.some((q) => A.conTrig(q.e))) { const q = c.filter((k) => A.conTrig(k.e)); return { texto: `todos los reales donde ${lista([...new Set(q.map((k) => `${bon(k.e)} ${{ '!=': '≠', '>': '>', '>=': '≥' }[k.op]} 0`))])}`, tex: `\\{x \\in \\mathbb{R} : ${q.map((k) => `${tex(k.e)} ${{ '!=': '\\neq', '>': '>', '>=': '\\ge' }[k.op]} 0`).join(', ')}\\}` }; }
    const pts = []; for (const q of c) for (const r of [...A.raices(q.e).r, ...(A.raices(q.e).quitadas || [])]) if (!pts.some((p) => Math.abs(p.v - r.v) < 1e-8)) pts.push(r);
    pts.sort((a, b) => a.v - b.v); const ok = (x) => c.every((q) => cumple(A.ev(q.e, x), q.op)), l = [];
    for (let i = 0; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i], x = !a && !b ? 0.37 : !a ? b.v - 1 : !b ? a.v + 1 : (a.v + b.v) / 2, ca = !!a && ok(a.v), cb = !!b && ok(b.v), u = l[l.length - 1]; if (ok(x)) { if (u && u.b === a && u.cb && ca) { u.b = b || null; u.cb = cb; } else l.push({ a: a || null, b: b || null, ca, cb }); } else if (ca && !(u && u.b === a)) l.push({ a, b: a, ca: true, cb: true }); }
    return { l, pts };
  }
  function analizar(m, ctx) {
    const t = sinTildes(m.toLowerCase()), o = funcion(extraer(m), ctx); if (!o) return FALTA('analiza', 'x^3 - 3x');
    if (o.v !== 'x') return di('Para analizarla escríbela con x, por ejemplo «analiza x^3 - 3x».');
    const f = simp(o.f), g = (x) => A.ev(f, x), pide = { dom: /domin/.test(t), ran: /\brango\b|recorrido/.test(t), raiz: /rai[cz]|ceros?\b|cort|interce|solucion/.test(t), ext: /maxim|minim|extrem|critic|vertice|crece|decrec|monoton/.test(t), inf: /inflex|concav/.test(t), asi: /asintot|hueco/.test(t) };
    const todo = !Object.values(pide).some(Boolean); for (const k in pide) pide[k] ||= todo; if (todo) pide.ran = false;
    const out = [], pts = [], lin = [], T = []; const D = dominio(f), trig = A.conTrig(f), dentro = (r) => isFinite(g(r.v));
    const P = (r) => { const y = g(r.v), c = A.simplificar(A.cambiar(f, 'x', r.e)), ex = !r.aprox && A.texto(c).length < 16 && Math.abs(num(c) - y) < 1e-7; return { x: r.v, y, t: `(${numBon(r)}, ${ex ? bon(c) : +y.toFixed(3)})`, l: `\\left(${numTex(r)}, ${ex ? tex(c) : +y.toFixed(3)}\\right)`, m: `(${r.aprox ? +r.v.toFixed(6) : motor(r.e)}, ${ex ? motor(c) : +y.toFixed(6)})` }; };
    const vuelta = trig ? ' (en [0, 2π))' : '';
    if (pide.dom) { out.push('Dominio: ' + (D.texto || A.intervalos(D.l, bon)) + '.'); T.push(`\\text{Dominio: } & ${D.tex || A.intervalos(D.l)}`); }
    if (pide.raiz) {
      const R = A.raices(f), r = R.r.filter(dentro);
      out.push(r.length ? `Corta el eje x en ${lista(r.map((q) => `x ${q.aprox ? '≈' : '='} ${numBon(q)}${q.m > 1 ? ' (lo toca sin cruzar)'.slice(0, q.m % 2 ? 0 : undefined) : ''}`))}${vuelta}.` : R.todo ? 'Vale 0 en todas partes.' : 'No corta el eje x.');
      if (r.length) T.push(`\\text{Raíces: } & ${r.map((q) => `x ${igual(q)} ${numTex(q)}`).join(',\\; ')}`); r.forEach((q) => pts.push(`(${q.aprox ? +q.v.toFixed(6) : motor(q.e)}, 0)`));
      const y0 = g(0); if (isFinite(y0)) { const c = A.simplificar(A.cambiar(f, 'x', A.CERO)); out.push(`Corta el eje y en y = ${bon(c)}.`); T.push(`\\text{Corte con } y\\text{: } & \\left(0, ${tex(c)}\\right)`); pts.push(`(0, ${motor(c)})`); }
    }
    let ex = null; const d1 = A.simplificar(A.derivar(f)), h = 1e-4, d1v = (x) => A.ev(d1, x);
    if (pide.ext || pide.ran) {
      const cr = [...A.raices(d1).r, ...(/\|/.test(bon(f)) ? A.raices(menos(f)).r : [])].filter(dentro).filter((r, i, l) => l.findIndex((q) => Math.abs(q.v - r.v) < 1e-7) === i);
      ex = cr.map((r) => { const a = d1v(r.v - h), b = d1v(r.v + h); return { r, k: a > 0 && b < 0 ? 'max' : a < 0 && b > 0 ? 'min' : '' }; }).filter((q) => q.k);
      if (pide.ext) {
        const nombre = A.pol(f) && A.pol(f).length === 3 ? 'Vértice (@)' : '';
        for (const k of ['max', 'min']) { const l = ex.filter((q) => q.k === k).map((q) => P(q.r)); if (!l.length) continue; const n = k === 'max' ? 'máximo' : 'mínimo'; out.push(`${nombre ? nombre.replace('@', n) : cap(n) + (l.length > 1 ? 's' : '')} en ${lista(l.map((p) => p.t))}${vuelta}.`); T.push(`\\text{${cap(n)}${l.length > 1 ? 's' : ''}: } & ${l.map((p) => p.l).join(',\\; ')}`); l.forEach((p) => pts.push(p.m)); }
        if (!ex.length) out.push('No tiene máximos ni mínimos.');
        const cr2 = crece(f, D, ex, d1v, trig); if (cr2) out.push(cr2);
      }
    }
    if (pide.inf) {
      const d2 = A.simplificar(A.derivar(d1)), l = A.raices(d2).r.filter((r) => dentro(r) && A.ev(d2, r.v - h) * A.ev(d2, r.v + h) < 0).map(P);
      if (l.length) { out.push(`${l.length > 1 ? 'Puntos' : 'Punto'} de inflexión en ${lista(l.map((p) => p.t))}${vuelta}.`); T.push(`\\text{Inflexión: } & ${l.map((p) => p.l).join(',\\; ')}`); l.forEach((p) => pts.push(p.m)); } else if (!todo) out.push('No tiene puntos de inflexión.');
    }
    if (pide.asi && !trig) {
      const v = [], hu = []; for (const p of D.pts || []) { const q = [A.limite(f, p.v, 1).valor, A.limite(f, p.v, -1).valor]; if (q.some((x) => typeof x === 'number')) v.push(p); else if (!isFinite(g(p.v)) && q[0] && q[1]) hu.push([p, q[0]]); }
      const hz = [], ob = []; for (const s of [Infinity, -Infinity]) { if (D.l && !(s > 0 ? D.l.some((q) => !q.b) : D.l.some((q) => !q.a))) continue; const L = A.limite(f, s).valor; if (L && typeof L !== 'number' && !hz.some((x) => Math.abs(num(x) - num(L)) < 1e-6) && A.tiene(f)) hz.push(L); }
      const F = A.frac(f); if (F && !hz.length) { const G = A.simplificar(f), q = A.frac(G); if (q && q.n.length === q.d.length + 1 && q.d.length > 1) { const [a, b] = [A.limite(A.div(f, A.X()), Infinity).valor, null]; void b; if (a && typeof a !== 'number') { const c = A.limite(S(f, menos(M(a, A.X()))), Infinity).valor; if (c && typeof c !== 'number') ob.push(S(M(a, A.X()), c)); } } }
      if (v.length) { out.push(`Asíntota vertical en ${lista(v.map((p) => `x = ${numBon(p)}`))}.`); T.push(`\\text{Asíntota vertical: } & ${v.map((p) => `x = ${numTex(p)}`).join(',\\; ')}`); v.forEach((p) => lin.push(`x = ${p.aprox ? +p.v.toFixed(6) : motor(p.e)}`)); }
      if (hz.length) { out.push(`Asíntota horizontal en ${lista(hz.map((e) => `y = ${bon(e)}`))}.`); T.push(`\\text{Asíntota horizontal: } & ${hz.map((e) => `y = ${tex(e)}`).join(',\\; ')}`); hz.forEach((e) => lin.push(`y = ${motor(e)}`)); }
      if (ob.length) { out.push(`Asíntota oblicua: y = ${bon(ob[0])}.`); T.push(`\\text{Asíntota oblicua: } & y = ${tex(ob[0])}`); lin.push(`y = ${motor(ob[0])}`); }
      if (hu.length) { out.push(`Tiene un hueco en ${lista(hu.map(([p, y]) => `(${numBon(p)}, ${typeof y === 'number' ? '∞' : bon(y)})`))}.`); hu.forEach(([p, y]) => pts.push(`(${motor(p.e)}, ${motor(y)})`)); }
      if (!v.length && !hz.length && !ob.length && !hu.length && !todo) out.push('No tiene asíntotas.');
    }
    if (pide.ran) { const r = rangoDe(f, ex, D); out.push(r ? `Rango: ${r}.` : 'No pude encontrar el rango exacto; mira la gráfica para estimarlo.'); }
    if (todo && !A.esN(A.derivar(f), 0)) { const s = [0.37, 1.21, 2.6].filter((x) => isFinite(g(x)) || isFinite(g(-x))); if (s.length) { if (s.every((x) => Math.abs(g(x) - g(-x)) < 1e-9)) out.push('Es par: simétrica respecto al eje y.'); else if (s.every((x) => Math.abs(g(x) + g(-x)) < 1e-9)) out.push('Es impar: simétrica respecto al origen.'); } }
    ultima = { f, v: 'x' };
    const extra = [...lin, ...new Set(pts)], ya = new Set(((ctx.graficas || []).find((q) => q.seleccionada) || (ctx.graficas || []).slice(-1)[0] || { funciones: [] }).funciones.map((s) => s.replace(/\s/g, '')));
    const ac = o.deGrafica ? extra.filter((e) => !ya.has(e.replace(/\s/g, ''))).map((funcion) => ({ tipo: 'agregar_funcion', funcion })) : [{ tipo: 'grafica', funciones: [motor(f), ...extra] }];
    if (todo && T.length) ac.push({ tipo: 'formula', latex: `\\begin{aligned} & f(x) = ${tex(f)} \\\\[6pt] ${T.map((s) => s.replace(' & ', ' ').replace(/^/, '& ')).join(' \\\\[4pt] ')} \\end{aligned}` });
    return di(out.join('\n'), ac, todo ? ['Derívala', 'Tabla de valores'] : ['Analízala completa', 'Derívala']);
  }
  function crece(f, D, ex, d, trig) {
    if (trig || !D.l) return null; const c = [...ex.map((q) => q.r), ...(D.pts || [])].filter((p, i, l) => l.findIndex((q) => Math.abs(q.v - p.v) < 1e-8) === i).sort((a, b) => a.v - b.v), up = [], dn = [];
    for (let i = 0; i <= c.length; i++) { const a = c[i - 1], b = c[i], x = !a && !b ? 0.37 : !a ? b.v - 1 : !b ? a.v + 1 : (a.v + b.v) / 2, y = d(x); if (!isFinite(y) || !isFinite(A.ev(f, x)) || Math.abs(y) < 1e-12) continue; (y > 0 ? up : dn).push({ a: a || null, b: b || null }); }
    const s = []; if (up.length) s.push('crece en ' + A.intervalos(up, bon)); if (dn.length) s.push('decrece en ' + A.intervalos(dn, bon)); return s.length ? cap(s.join(' y ')) + '.' : null;
  }
  function rangoDe(f, ex, D) { // solo cuando sale de los extremos y los límites en los bordes
    if (A.conTrig(f)) { const [, r] = A.partes(f); if (f.t === 'f' || r.t === 'f' && ['sin', 'cos'].includes(r.f)) { const k = Math.abs(A.val(A.partes(f)[0])); if (r.f !== 'tan') return `[-${k}, ${k}]`; } return null; }
    if (!D.l || D.l.length !== 1) return null; const q = D.l[0], vals = [], b = [];
    for (const [p, s, c] of [[q.a, 1, q.ca], [q.b, -1, q.cb]]) { const L = p ? (c ? A.simplificar(A.cambiar(f, 'x', p.e)) : A.limite(f, p.v, s).valor) : A.limite(f, s > 0 ? -Infinity : Infinity).valor; if (L === null) return null; b.push({ v: typeof L === 'number' ? L : num(L), e: typeof L === 'number' ? null : L, c: !!(p && c) }); }
    ex.forEach((r) => { const e = A.simplificar(A.cambiar(f, 'x', r.r.e)); vals.push({ v: num(e), e, c: true }); });
    const l = [...b, ...vals].filter((x) => !Number.isNaN(x.v)); const mn = l.reduce((a, x) => (x.v < a.v || (x.v === a.v && x.c) ? x : a)), mx = l.reduce((a, x) => (x.v > a.v || (x.v === a.v && x.c) ? x : a));
    return A.intervalos([{ a: isFinite(mn.v) ? { e: mn.e } : null, b: isFinite(mx.v) ? { e: mx.e } : null, ca: mn.c, cb: mx.c }], bon);
  }
  function cruces(m, ctx) { // dónde se cruzan dos funciones
    const l = extraer(m).filter((q) => (q.e ? conVar(q.e) : q.op === '=' && A.tiene(q.r))).map((q) => simp(q.e || q.r));
    let dos = l; if (l.length < 2) { const g = (ctx.graficas || []).find((q) => q.seleccionada) || (ctx.graficas || []).slice(-1)[0]; dos = g ? g.funciones.map((s) => deGrafica({ graficas: [{ ...g, funciones: [...g.funciones.filter((x) => /^\s*[a-z]\s*=\s*-?\d/i.test(x)), s] }] })).filter(Boolean) : []; }
    if (dos.length < 2) return di('Necesito dos funciones, por ejemplo: «dónde se cruzan x^2 y x + 2».');
    const [f, g] = dos, d = S(f, menos(g)), R = A.raices(d), r = R.r.filter((q) => isFinite(A.ev(f, q.v))), pts = r.map((q) => { const y = A.ev(f, q.v), c = A.reconocer(y); return { t: `(${numBon(q)}, ${c ? bon(c) : +y.toFixed(3)})`, m: `(${q.aprox ? +q.v.toFixed(6) : motor(q.e)}, ${c ? motor(c) : +y.toFixed(6)})`, l: `\\left(${numTex(q)}, ${c ? tex(c) : +y.toFixed(3)}\\right)` }; });
    if (R.todo) return di('Son la misma función.');
    const ac = l.length < 2 ? pts.map((p) => ({ tipo: 'agregar_funcion', funcion: p.m })) : [{ tipo: 'grafica', funciones: [motor(f), motor(g), ...pts.map((p) => p.m)] }];
    if (!pts.length) return di('No se cruzan.', ac); ac.push(pasos([`${tex(f)} &= ${tex(g)}`, `${tex(A.simplificar(d))} &= 0`, ...r.map((q, i) => `x_${i + 1} &${igual(q)} ${numTex(q)}`)]));
    return di(`Se cruzan en ${lista(pts.map((p) => p.t))}${R.trig ? ' (en [0, 2π))' : ''}.`, ac);
  }

  /* ---------- Geometría con datos ---------- */
  function geometria(m) {
    const t = hablar(m), n = (re) => { const r = new RegExp(String.raw`(?:${re})\s*(?:(?:de|es|=|mide|miden|igual a|:)\s*)*(\d+(?:[.,]\d+)?(?:/\d+)?)`).exec(t); return r ? simp(A.leer(r[1])) : null; };
    const nums = (t.match(/\d+(?:[.,]\d+)?(?:\/\d+)?/g) || []).map((x) => simp(A.leer(x))), pi = { t: 'c', c: 'pi' };
    const da = (que, sim, form, cuenta, r) => { const v = A.simplificar(r); return di(`${cap(que)}: ${valor(v)}`, [pasos([`${sim} &= ${form}`, `&= ${cuenta}`, `&= ${tex(v)}${/pi|sqrt/.test(tex(v)) ? ` \\approx ${+num(v).toFixed(4)}` : ''}`])]); };
    const q = (e, p) => `${A.esN(e) && e.q === 1 ? tex(e) : `\\left(${tex(e)}\\right)`}^{${p}}`;
    if (/hipotenusa|cateto/.test(t)) {
      const h = n('hipotenusa'), c = nums.filter((x) => !h || A.val(x) !== A.val(h));
      if (h && c.length) { const d = S(PW(h, 2), menos(PW(c[0], 2))); return A.val(d) > 0 ? da('el otro cateto', 'b', '\\sqrt{c^2 - a^2}', `\\sqrt{${q(h, 2)} - ${q(c[0], 2)}}`, PW(d, A.N(1, 2))) : di('La hipotenusa tiene que ser el lado más largo.'); }
      return c.length > 1 ? da('la hipotenusa', 'c', '\\sqrt{a^2 + b^2}', `\\sqrt{${q(c[0], 2)} + ${q(c[1], 2)}}`, PW(S(PW(c[0], 2), PW(c[1], 2)), A.N(1, 2))) : di('Necesito dos lados, por ejemplo: «hipotenusa con catetos 3 y 4».');
    }
    const area = /\barea\b/.test(t), vol = /volumen/.test(t), R = n('radio') || (n('diametro') && M(n('diametro'), A.N(1, 2))) || nums[0], b = n('base') || nums[0], h = n('altura|alto') || nums.find((x) => x !== b && (!n('base') || A.val(x) !== A.val(b))) || nums[1];
    if (/circul|circunf/.test(t)) return area ? da('el área', 'A', '\\pi r^2', `\\pi \\cdot ${q(R, 2)}`, M(pi, PW(R, 2))) : da('el perímetro', 'P', '2 \\pi r', `2 \\pi \\cdot ${tex(R)}`, M(A.N(2), pi, R));
    if (/esfera/.test(t)) return vol ? da('el volumen', 'V', '\\frac{4}{3} \\pi r^3', `\\frac{4}{3} \\pi \\cdot ${q(R, 3)}`, M(A.N(4, 3), pi, PW(R, 3))) : da('el área', 'A', '4 \\pi r^2', `4 \\pi \\cdot ${q(R, 2)}`, M(A.N(4), pi, PW(R, 2)));
    if (/cubo/.test(t)) return vol ? da('el volumen', 'V', 'l^3', q(nums[0], 3), PW(nums[0], 3)) : da('el área', 'A', '6 l^2', `6 \\cdot ${q(nums[0], 2)}`, M(A.N(6), PW(nums[0], 2)));
    if (/cuadrado/.test(t)) return area ? da('el área', 'A', 'l^2', q(nums[0], 2), PW(nums[0], 2)) : da('el perímetro', 'P', '4 l', `4 \\cdot ${tex(nums[0])}`, M(A.N(4), nums[0]));
    if (!h) return di('Me falta un dato. Por ejemplo: «área de un triángulo de base 6 y altura 4».');
    if (/cilindr|cono/.test(t)) { if (!vol) return di('De cilindros y conos por ahora calculo el volumen.'); const k = /cono/.test(t), H = n('altura|alto') || nums.find((x) => A.val(x) !== A.val(R)) || nums[1]; return da('el volumen', 'V', `${k ? '\\frac{1}{3} ' : ''}\\pi r^2 h`, `${k ? '\\frac{1}{3} ' : ''}\\pi \\cdot ${q(R, 2)} \\cdot ${tex(H)}`, M(A.N(1, k ? 3 : 1), pi, PW(R, 2), H)); }
    if (/rectang/.test(t) && !/triang/.test(t)) return area ? da('el área', 'A', 'b \\cdot h', `${tex(b)} \\cdot ${tex(h)}`, M(b, h)) : da('el perímetro', 'P', '2(b + h)', `2(${tex(b)} + ${tex(h)})`, M(A.N(2), S(b, h)));
    if (/triang/.test(t)) return area ? da('el área', 'A', '\\frac{b \\cdot h}{2}', `\\frac{${tex(b)} \\cdot ${tex(h)}}{2}`, M(A.N(1, 2), b, h)) : nums.length > 2 ? da('el perímetro', 'P', 'a + b + c', nums.slice(0, 3).map(tex).join(' + '), S(...nums.slice(0, 3))) : di('Para el perímetro necesito los tres lados.');
    if (/trapeci/.test(t) && nums.length > 2) return da('el área', 'A', '\\frac{(B + b) h}{2}', `\\frac{(${tex(nums[0])} + ${tex(nums[1])}) \\cdot ${tex(nums[2])}}{2}`, M(A.N(1, 2), S(nums[0], nums[1]), nums[2]));
    return di('Esa figura todavía no la sé calcular.');
  }

  /* ---------- Entrada ---------- */
  const HACE = { geometria, resolver, derivar, integrar, limite, tangente, algebra, calcular, tabla, analizar, cruces };
  window.Ejercicios = {
    atender(que, mensaje, ctx = {}) { return HACE[que](mensaje, ctx); },
    // Para «grafícala»: la última función de la que se habló.
    ultima: () => (ultima ? motor(ultima.f).replace(new RegExp(`\\b${ultima.v}\\b`, 'g'), 'x') : null),
    recordar(e) { const f = A.leer(String(e).replace(/^\s*(?:[a-z]\s*\(\s*x\s*\)|y)\s*=\s*/i, '')); if (f && A.variables(f).has('x') && A.variables(f).size === 1) ultima = { f: simp(f), v: 'x' }; },
    olvidar() { ultima = null; }, extraer, hablar
  };
})();
