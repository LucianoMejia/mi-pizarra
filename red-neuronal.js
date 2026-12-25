/* Mi Pizarra — red neuronal del Asistente (guía: RED-NEURONAL.md).

   1. La red (modelo/intenciones.json, entrenada con entrenamiento/entrenar.py) decide qué pide
      el usuario: grafica, describe, agregar, plano, formula, texto, figura, charla, o un ejercicio
      (resolver, derivar, integrar, limite, tangente, algebra, calcular, tabla, analizar, cruces, geometria) o editar.
   2. Según eso se sacan los datos del mensaje. Lo de «describe» («parábola con raíces en -1 y 1
      y un hueco en 3») se convierte en funciones en la parte de Descripciones. Los ejercicios los hace ejercicios.js.
   Si el modelo no carga (por ejemplo, abriendo index.html con doble clic) se decide con reglas. */
(() => {
  'use strict';

  /* ---------- Texto -> rasgos (lo mismo que hace entrenar.py) ---------- */
  const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const normalizar = (s) => sinTildes(String(s).toLowerCase()).replace(/[0-9]/g, '0').replace(/\s+/g, ' ').trim();
  function fnv(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; }
  function rasgos(texto, dim) {
    const t = Array.from(' ' + normalizar(texto) + ' '), on = new Set();
    for (const n of [2, 3, 4]) for (let i = 0; i + n <= t.length; i++) on.add(fnv(t.slice(i, i + n).join('')) % dim);
    for (const p of t.join('').split(' ')) if (p) on.add(fnv('#' + p) % dim);
    return on;
  }

  /* ---------- La red: entrada -> oculta (relu) -> softmax ---------- */
  let modelo = null;
  function predecir(m, texto) {
    const on = rasgos(texto, m.dim), k = 1 / Math.sqrt(on.size), H = m.oculta, K = m.etiquetas.length;
    const h = Float64Array.from(m.b1), z = Float64Array.from(m.b2);
    for (const i of on) for (let j = 0; j < H; j++) h[j] += m.w1[i * H + j] * k;
    for (let j = 0; j < H; j++) if (h[j] > 0) for (let c = 0; c < K; c++) z[c] += h[j] * m.w2[j * K + c];
    const mx = Math.max(...z), e = z.map((v) => Math.exp(v - mx)), suma = e.reduce((a, b) => a + b, 0);
    const probs = {}; m.etiquetas.forEach((et, c) => { probs[et] = e[c] / suma; });
    const intencion = m.etiquetas.reduce((a, b) => (probs[b] > probs[a] ? b : a));
    return { intencion, confianza: probs[intencion], probs };
  }

  // Palabras que no dejan duda. Va antes que la red.
  function ejercicio(t) {
    const suma = /\b(agreg|anad|ponle|sumale|metele)/.test(t);
    if (/^(?:deshaz|deshacer|rehaz|rehacer|borra|elimina|quita|limpia|vacia)\w*\b/.test(t) || /\b(?:pagina (?:nueva|siguiente|anterior|0+)|(?:nueva|siguiente|otra) pagina)\b/.test(t)) return 'editar';
    if (/\b(?:pinta|colorea)|\bcambi\w* (?:el |la |los |las )?(?:color|fondo|tablero|pizarra)|\bmas (?:grande|pequen)|^(?:agranda|achica)/.test(t) && !/\bcirculo|\bcuadrado|\btriangulo|\brectangulo|\bflecha|\belipse/.test(t)) return 'editar';
    if (/\btangente (?:a|de|en)\b/.test(t) && /\brecta|\ben /.test(t)) return 'tangente';
    if (/\bcruzan|\bintersecc?ion|\bse cortan|\bintersecan/.test(t)) return 'cruces';
    if (!suma && /\bderiv(?:a|ar|ada|ala|alo|ame|e)s?\b/.test(t)) return 'derivar';
    if (/\bintegr(?:a|al|ar|ala|ame|e)\b|\bantiderivada|\barea bajo\b|\barea entre\b/.test(t)) return 'integrar';
    if (/\blimite\b.*(?:tiende|en|->|→)|^lim\b/.test(t)) return 'limite';
    if (/\bfactor(?:iza|izar|izala|izame|ice)\b|\bsimplifi(?:ca|car|cala|came)\b|\bdesarroll(?:a|ar|ala|ame)\b|\bexpand(?:e|ir|elo)\b/.test(t)) return 'algebra';
    if (/\b(?:hipotenusa|catetos?)\b.*0/.test(t) || (/\b(?:area|perimetro|volumen|longitud)\b.*\b(?:circul|circunf|cuadrad|rectang|triang|esfera|cilindr|cubo|cono|trapeci)/.test(t) && /0/.test(t))) return 'geometria';
    if (/\btabla\b/.test(t)) return 'tabla';
    if (/\bres(?:u?e?|o)l[vb]|\bdespej|\bsolucion(?:a|ar|es)?\b|\bsistema de\b/.test(t)) return 'resolver';
    if (/\banaliz|\bestudia (?:la|esta)|\b(?:dominio|rango|asintotas?|raices|ceros|vertice|maximos?|minimos?|extremos|puntos criticos|inflexion|cortes) (?:y [a-z ]+ )?(?:de|del)\b|\bmarca\w* (?:las|los|el|la|sus?)\b|\bcual(?:es)? (?:es|son) (?:el|la|los|las|sus?) (?:dominio|rango|raices|vertice|ceros|asintota|maximo|minimo)|^(?:sus? |el |la |los |las )?(?:raices|dominio|rango|vertice|ceros|asintotas|maximos y minimos|maximos|minimos|puntos criticos)$/.test(t)) return 'analizar';
    if (/^(?:cuanto (?:es|da|vale)|calcula|calculame|evalua)\b|\d\s*%\s*de\b/.test(t)) return 'calcular';
    return null;
  }
  // Un mensaje que es solo matemáticas: «2x + 1 = 5» se resuelve, «3/4 + 2» se calcula y lo demás se grafica.
  function soloMate(mensaje) {
    const E = window.Ejercicios, ex = E.extraer(mensaje), w = ex.palabras; if (!ex.length || ex.reduce((s, q) => s + q.j - q.i + 1, 0) < w.length - ex.length + 1) return null;
    if (/^\s*(?:[a-z]\s*\(\s*x\s*\)|y)\s*[=<>]/i.test(mensaje) && !/=.*=/.test(mensaje)) return null;
    const v = (q) => window.Algebra.variables(q.e || window.Algebra.S(q.l, q.r)), q = ex[0];
    if (q.op) { const vs = [...v(q)]; return ex.length > 1 || (vs.length === 1 && !(q.op === '=' && window.Algebra.texto(window.Algebra.simp(q.l)) === 'x' && !window.Algebra.variables(q.r).size) && vs[0] !== 'y') ? 'resolver' : null; }
    return ex.length === 1 && !v(q).size && /[+\-*/^(]|sqrt/.test(q.s) ? 'calcular' : null;
  }

  // Sin modelo (o si la red duda mucho) se decide con palabras clave.
  function adivinar(mensaje) {
    const t = normalizar(mensaje);
    const ej = ejercicio(t); if (ej) return ej;
    if (/^(hola|gracias|buen[oa]s|ok|vale|chao|adios|ayuda|que puedes|quien eres)\b/.test(t)) return 'charla';
    if (/\b(agrega|agregale|anade|anadele|ponle|sumale|metele|tambien)\b/.test(t)) return 'agregar';
    if (/\b(formula|ecuacion|latex)\b/.test(t)) return 'formula';
    if (/\b(escribe|anota|titulo)\b/.test(t)) return 'texto';
    if (/\b(raic|raiz|ceros?|cortes?|corta|vertice|pendiente|hueco|asintota|parabola|cuadratica|cubica|recta|lineal|exponencial|logaritm|seno|coseno|amplitud|minimo|maximo|pasa por|grado)/.test(t)) return 'describe';
    if (/\b(plano|ejes)\b/.test(t) && !/x/.test(t)) return 'plano';
    if (/\b(circulo|circunferencia|cuadrado|flecha|triangulo|rectangulo|elipse|ovalo|segmento|linea)\b/.test(t)) return 'figura';
    if (/x|0/.test(t)) return 'grafica';
    return 'charla';
  }

  /* ---------- Números ---------- */
  const NUM = String.raw`-?\s*(?:\d+(?:[.,]\d+)?(?:\s*pi)?|pi)(?:\s*\/\s*\d+(?:[.,]\d+)?)?`;
  const PT = String.raw`\(\s*${NUM}\s*[,;]\s*${NUM}\s*\)`;
  const LISTA = String.raw`(?:x\s*=\s*)?${NUM}(?:\s*(?:,|y|e|o)\s*(?:x\s*=\s*)?${NUM})*`;
  function num(s) {
    const [a, b] = s.replace(/\s+/g, '').replace(/,/g, '.').split('/');
    const k = a.replace('pi', ''), c = k === '' ? 1 : k === '-' ? -1 : parseFloat(k);
    return (a.includes('pi') ? c * Math.PI : c) / (b ? parseFloat(b) : 1);
  }
  const numsEn = (s) => (s.match(new RegExp(NUM, 'g')) || []).map(num);
  const PAR = new RegExp(String.raw`^\(\s*(${NUM})\s*[,;]\s*(${NUM})\s*\)$`);
  const par = (p) => { const m = PAR.exec(p.trim()); return [num(m[1]), num(m[2])]; };
  const puntosEn = (s) => (s.match(new RegExp(PT, 'g')) || []).map(par);

  const casi = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const nulo = (v) => Math.abs(v) < 1e-12;

  // 0.75 -> "3/4", 1.5707… -> "pi/2", 0.3333… -> "1/3"
  function fnum(v) {
    if (Math.abs(v) < 1e-9) return '0';
    const sg = v < 0 ? '-' : '', a = Math.abs(v);
    for (let q = 1; q <= 12; q++) { const p = Math.round(a * q); if (Math.abs(a * q - p) < 1e-7) return sg + p + (q > 1 ? '/' + q : ''); }
    for (let q = 1; q <= 12; q++) { const p = Math.round((a * q) / Math.PI); if (p && Math.abs((a * q) / Math.PI - p) < 1e-7) return sg + (p > 1 ? p : '') + 'pi' + (q > 1 ? '/' + q : ''); }
    return sg + String(+a.toFixed(3));
  }
  const bonito = (v) => fnum(v).replace(/pi/g, 'π').replace(/-/g, '−');
  const punto = (x, y) => `(${bonito(x)}, ${bonito(y)})`;
  const lista = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]);

  /* ---------- Armar expresiones que entiende el motor de gráficas ---------- */
  const menos = (c) => (nulo(c) ? 'x' : c > 0 ? 'x - ' + fnum(c) : 'x + ' + fnum(-c));
  const factor = (c, m = 1) => (nulo(c) ? 'x' : '(' + menos(c) + ')') + (m > 1 ? '^' + m : '');
  const mas = (s, k) => (nulo(k) ? s : !s ? fnum(k) : s + (k > 0 ? ' + ' : ' - ') + fnum(Math.abs(k)));
  function por(c, cuerpo) {
    if (typeof c === 'string') return c + (/^[(x]/.test(cuerpo) ? '' : '·') + cuerpo; // deslizador: a(x - 1), ax^2, a·sin(x)
    if (casi(c, 1)) return cuerpo;
    if (casi(c, -1)) return '-' + cuerpo;
    const k = fnum(c);
    return (k.includes('/') ? '(' + k + ')' : k) + (/^[0-9.]/.test(cuerpo) ? '·' : '') + cuerpo;
  }
  function producto(raices) {
    const cuenta = new Map(); for (const r of raices) cuenta.set(r, (cuenta.get(r) || 0) + 1);
    return [...cuenta].sort((a, b) => (nulo(a[0]) ? -1 : nulo(b[0]) ? 1 : a[0] - b[0])).map(([r, m]) => factor(r, m)).join('');
  }
  const evalProd = (raices, x) => raices.reduce((p, r) => p * (x - r), 1);
  function polinomio(cs) { // cs[i] = coeficiente de x^i
    let s = '';
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i]; if (Math.abs(c) < 1e-9) continue;
      const t = i === 0 ? fnum(Math.abs(c)) : por(Math.abs(c), i === 1 ? 'x' : 'x^' + i);
      s += s ? (c < 0 ? ' - ' : ' + ') + t : (c < 0 ? '-' : '') + t;
    }
    return s || '0';
  }
  const evalPol = (cs, x) => cs.reduceRight((acc, c) => acc * x + c, 0);
  function interpolar(pts) { // coeficientes del polinomio de grado n-1 que pasa por n puntos
    const n = pts.length, M = pts.map(([x, y]) => [...Array.from({ length: n }, (_, j) => x ** j), y]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let i = 0; i < n; i++) if (i !== c) { const k = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= k * M[c][j]; }
    }
    return M.map((f, i) => f[n] / f[i]);
  }
  // ¿Hay una suma o resta afuera de los paréntesis? Entonces hay que encerrarla antes de multiplicar.
  function sumaAfuera(s) {
    let p = 0;
    for (let i = 1; i < s.length; i++) { const c = s[i]; if (c === '(') p++; else if (c === ')') p--; else if (!p && (c === '+' || c === '-') && s[i - 1] === ' ') return true; }
    return false;
  }

  /* ---------- Descripciones: texto -> datos ---------- */
  const PALABRAS = { cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
  const limpiar = (s) => ' ' + sinTildes(String(s).toLowerCase()).replace(/π/g, 'pi').replace(/[−–—]/g, '-')
    .replace(/\bmenos\s+/g, '-').replace(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/g, (w) => PALABRAS[w])
    .replace(/\s+/g, ' ') + ' ';

  const TIPOS = [
    [String.raw`\b(?:raiz cuadrada|radical)\b`, 'raiz'], [String.raw`\b(?:recta|lineal|linea|primer grado)\b`, 1],
    [String.raw`\b(?:cuadratica|parabola|segundo grado)\b`, 2], [String.raw`\b(?:cubica|tercer grado)\b`, 3],
    [String.raw`\b(?:cuartica|cuarto grado)\b`, 4], [String.raw`\bquinto grado\b`, 5],
    [String.raw`\bexponencial\b`, 'exp'], [String.raw`\blogaritm\w*`, 'log'], [String.raw`\b(?:seno|senoidal|sinusoidal)\b`, 'sen'],
    [String.raw`\bcoseno\b`, 'cos'], [String.raw`\btangente\b`, 'tan'], [String.raw`\b(?:valor absoluto|absoluta)\b`, 'abs'],
    [String.raw`\b(?:racional|hiperbola|reciproca)\b`, 'rac'], [String.raw`\b(?:polinomio|polinomica)\b`, null]
  ];
  const NOMBRES = { 1: 'Recta', 2: 'Parábola', 3: 'Cúbica', raiz: 'Raíz cuadrada', exp: 'Exponencial', log: 'Logaritmo', sen: 'Seno', cos: 'Coseno', tan: 'Tangente', abs: 'Valor absoluto', rac: 'Función racional', const: 'Función constante' };

  function leerDescripcion(mensaje) {
    let t = limpiar(mensaje), algo = false;
    const d = { raices: [], puntos: [], huecos: [], av: [], dx: 0, dy: 0, signo: 0 };
    const sacar = (patron, fn) => { t = t.replace(new RegExp(patron, 'g'), (...m) => { algo = true; fn(...m.slice(1)); return ' ; '; }); };

    sacar(String.raw`(?:funcion\s+)?constante(?:\s+(?:igual a|de|en|=|y\s*=))?\s*(${NUM})?`, (n) => { d.tipo = 'const'; if (n) d.cy = num(n); });
    sacar(String.raw`(?:de\s+)?grado\s+(\d)`, (n) => { d.tipo = +n; });
    for (const [patron, tipo] of TIPOS) if (d.tipo === undefined && new RegExp(patron).test(t)) { sacar(patron, () => {}); if (tipo !== null) d.tipo = tipo; }

    sacar(String.raw`(?:huecos?|agujeros?|discontinuidad(?:es)?(?:\s+(?:removibles?|evitables?))?|puntos?\s+(?:vacios?|abiertos?))(?:\s+(?:en|cuando|donde))?(?:\s+(?:el|los)\s+puntos?)?\s*(${PT}|${LISTA})`,
      (g) => { if (g.trim().startsWith('(')) d.huecos.push(par(g)[0]); else d.huecos.push(...numsEn(g)); });
    if (/\b(huecos?|agujeros?)\b/.test(t)) { d.huecoSinLugar = true; t = t.replace(/\b(huecos?|agujeros?)\b/g, ' ; '); algo = true; }

    // «asíntota vertical en 1 y horizontal en 2», «asíntotas en x = 0 y y = 1»
    t = t.replace(/asintotas?\b(.*?)(?=;|\bcon\b|\bque\b|\bpasa|\bhueco|\brai[cz]|\bcort|\bvertice|$)/g, (_, seg) => {
      algo = true; let eje = 'x';
      for (const m of seg.matchAll(new RegExp(String.raw`(vertical|horizontal)|([xy])\s*=\s*(${NUM})|(${NUM})`, 'g'))) {
        if (m[1]) eje = m[1] === 'horizontal' ? 'y' : 'x';
        else if (m[2]) { if (m[2] === 'x') d.av.push(num(m[3])); else d.ah = num(m[3]); }
        else if (eje === 'x') d.av.push(num(m[4])); else d.ah = num(m[4]);
      }
      return ' ; ';
    });

    sacar(String.raw`(vertice|minimo|maximo)(?:\s+(?:en|es|esta en|:|=))?(?:\s+el\s+punto)?\s*(${PT})`, (k, p) => {
      const [x, y] = par(p); d.vertice = { x, y }; if (k !== 'vertice') d.ext = k === 'minimo' ? 'min' : 'max';
    });
    sacar(String.raw`(?:empie[cz]|inici|comien[cz]|arranc|nac)\w*(?:\s+(?:en|de|desde))?(?:\s+el\s+punto)?\s*(${PT})`, (p) => { const [x, y] = par(p); d.inicio = { x, y }; });

    sacar(String.raw`(?:corta|corte|cortes|intercepto|interseccion|interseca|cruza)(?:\s+(?:con|al|a|el|en))*(?:\s+eje)?\s+y(?:\s*=|\s+(?:en|es)|\s*:)?\s*(${PT}|${NUM})`,
      (g) => { d.cy = g.trim().startsWith('(') ? par(g)[1] : num(g); });
    sacar(String.raw`ordenada\s+al\s+origen(?:\s+(?:en|es|=|de))?\s*:?\s*(${NUM})`, (g) => { d.cy = num(g); });

    sacar(String.raw`(?:\d+\s+)?(?:puntos?\s+de\s+)?(raices|raiz|ceros|soluciones|cortes?|corta|interseca|cruza|toca)(\s+doble|\s+triple)?(?:\s+(?:con|al|a|el|los|las|de|en))*(?:\s+eje)?(?:\s+(?:de\s+las\s+)?x(?![\w^(]))?(\s+doble|\s+triple)?(?:\s+que\s+(?:sean|son|esten|estan|queden))?(?:\s+(?:en|son|es|=))?\s*:?\s*(${LISTA})`,
      (k, d1, d2, g) => {
        const m = /triple/.test(`${d1}${d2}`) ? 3 : /doble/.test(`${d1}${d2}`) || k === 'toca' ? 2 : 1;
        for (const x of numsEn(g)) d.raices.push({ x, m });
      });

    sacar(String.raw`pas(?:a|e|ando|ar|ara)(?:\s+tambien)?\s+por(?:\s+(?:el|los|la|las))?(?:\s+puntos?)?\s*(${PT}(?:\s*(?:,|y|e)\s*${PT})*)`, (g) => d.puntos.push(...puntosEn(g)));
    sacar(String.raw`pas(?:a|e|ando|ar|ara)\s+por\s+el\s+origen`, () => d.puntos.push([0, 0]));
    sacar(String.raw`\bpor(?:\s+(?:el|los))?(?:\s+puntos?)?\s*(${PT}(?:\s*(?:,|y|e)\s*${PT})*)`, (g) => d.puntos.push(...puntosEn(g)));

    sacar(String.raw`pendiente(?:\s+(?:de|es|igual a|=|:))?\s*(${NUM})`, (g) => { d.pendiente = num(g); });
    sacar(String.raw`(?:^|\s)m\s*=\s*(${NUM})`, (g) => { d.pendiente = num(g); });
    sacar(String.raw`amplitud(?:\s+(?:de|es|=|igual a))?\s*:?\s*(${NUM})`, (g) => { d.amplitud = Math.abs(num(g)); });
    sacar(String.raw`periodo(?:\s+(?:de|es|=|igual a))?\s*:?\s*(${NUM})`, (g) => { d.periodo = Math.abs(num(g)); });
    sacar(String.raw`base(?:\s+(?:de|es|=|igual a))?\s*:?\s*(${NUM}|e\b)`, (g) => { d.base = g.trim() === 'e' ? Math.E : num(g); });
    sacar(String.raw`\b(?:natural|neperian[oa])\b`, () => { d.base = Math.E; });
    sacar(String.raw`\bdecimal\b`, () => { d.base = 10; });

    sacar(String.raw`(?:(?:desplazad|trasladad|corrid|movid|subid|bajad|muev|corr|sub|baj)\w*\s+)?(${NUM})\s*(?:unidad(?:es)?|cuadros?|posicion(?:es)?|espacios?)?\s*(?:hacia\s+)?(?:(?:a|para)\s+la\s+)?(arriba|abajo|derecha|izquierda)`,
      (g, dir) => { const v = num(g); if (dir === 'derecha') d.dx += v; else if (dir === 'izquierda') d.dx -= v; else if (dir === 'arriba') d.dy += v; else d.dy -= v; });

    sacar(String.raw`(?:que\s+)?(?:(?:se\s+)?abr[ae]n?|abierta|concava|mire|apunte)?\s*(?:hacia\s+)?abajo|boca\s+abajo|negativa|decreciente|que\s+baje|invertida|al\s+reves`, () => { d.signo = -1; });
    sacar(String.raw`(?:que\s+)?(?:(?:se\s+)?abr[ae]n?|abierta|concava|mire|apunte)?\s*(?:hacia\s+)?arriba|boca\s+arriba|creciente|positiva|que\s+suba`, () => { if (!d.signo) d.signo = 1; });

    d.sobra = t.split(';').map((s) => s.trim()).filter((s) => /\d/.test(s));
    return algo ? d : null;
  }

  function tipoDe(d) {
    if (d.tipo !== undefined) return d.tipo;
    if (d.av.length || d.ah !== undefined) return 'rac';
    if (d.amplitud !== undefined || d.periodo !== undefined) return 'sen';
    if (d.base !== undefined) return 'exp';
    if (d.inicio) return 'raiz';
    if (d.vertice) return 2;
    if (d.pendiente !== undefined) return 1;
    const R = d.raices.reduce((s, r) => s + r.m, 0), P = d.puntos.length + (d.cy !== undefined ? 1 : 0);
    if (R >= 2) return R;
    if (!R && P >= 3) return 2;
    return 1;
  }

  /* ---------- Descripciones: datos -> función ---------- */
  const DESLIZA = (n, para) => `doble clic en la gráfica y mueve ${n} para ${para}.`;
  // Cada constructor devuelve { cuerpo, f(x, deslizadores), deslizadores?, nota?, conK? } o { error }.
  const puntosDe = (d) => [...(d.cy !== undefined ? [[0, d.cy]] : []), ...d.puntos];
  const noPasa = (pts, f) => pts.filter(([x, y]) => !casi(f(x), y)).map(([x, y]) => punto(x, y));

  function recta(d) {
    const pts = [...puntosDe(d), ...d.raices.map((r) => [r.x, 0])];
    let m = d.pendiente;
    if (m === undefined && pts.length >= 2) {
      const [[x1, y1], [x2, y2]] = pts;
      if (casi(x1, x2)) return { vertical: x1 };
      m = (y2 - y1) / (x2 - x1);
    }
    if (m !== undefined && pts.length) {
      const b = pts[0][1] - m * pts[0][0], f = (x) => m * x + b, fuera = noPasa(pts, f);
      return { cuerpo: nulo(m) ? fnum(b) : mas(por(m, 'x'), b), f, nota: fuera.length ? `Ojo: ${lista(fuera)} no ${fuera.length > 1 ? 'quedan' : 'queda'} sobre esa recta.` : '' };
    }
    if (m !== undefined) return { cuerpo: (nulo(m) ? '' : por(m, 'x') + ' + ') + 'b', f: (x, s) => m * x + s.b, deslizadores: { b: 0 }, nota: 'No dijiste dónde corta el eje y: ' + DESLIZA('b', 'subirla o bajarla') };
    const m0 = d.signo || 1;
    if (pts.length) {
      const [x0, y0] = pts[0];
      return { cuerpo: mas(por('m', factor(x0)), y0), f: (x, s) => s.m * (x - x0) + y0, deslizadores: { m: m0 }, nota: 'Por un punto pasan infinitas rectas: ' + DESLIZA('m', 'cambiar la pendiente') };
    }
    return { cuerpo: 'mx + b', f: (x, s) => s.m * x + s.b, deslizadores: { m: m0, b: 0 }, nota: DESLIZA('m y b', 'cambiar la pendiente y el corte con y') };
  }

  function parabola(d, raices, pts) {
    const v = d.vertice || { x: d.dx, y: d.dy }, h = v.x, k = v.y;
    const otros = [...pts, ...raices.map((r) => [r, 0])].filter(([x]) => !casi(x, h));
    if (raices.some((r) => casi(r, h)) && !nulo(k)) return { error: `Si el vértice está en ${punto(h, k)}, la parábola no puede tener raíz en x = ${bonito(h)}.` };
    const ancho = d.ext === 'max' ? -1 : d.ext === 'min' ? 1 : d.signo || 1;
    if (!otros.length) {
      return { cuerpo: mas(por('a', factor(h, 2)), k), f: (x, s) => s.a * (x - h) ** 2 + k, deslizadores: { a: ancho }, conK: true,
        nota: 'Hay infinitas con ese vértice: ' + DESLIZA('a', 'abrirla o voltearla') };
    }
    const [x0, y0] = otros[0], a = (y0 - k) / (x0 - h) ** 2;
    if (nulo(a)) return { error: `Con vértice en ${punto(h, k)} y pasando por ${punto(x0, y0)} saldría una recta horizontal, no una parábola.` };
    if (d.ext === 'min' && a < 0) return { error: `Con mínimo en ${punto(h, k)} no puede pasar por ${punto(x0, y0)}: tendría que abrir hacia abajo.` };
    if (d.ext === 'max' && a > 0) return { error: `Con máximo en ${punto(h, k)} no puede pasar por ${punto(x0, y0)}: tendría que abrir hacia arriba.` };
    const f = (x) => a * (x - h) ** 2 + k;
    if (raices.length === 2 && !casi((raices[0] + raices[1]) / 2, h)) return { error: `Con raíces en ${bonito(raices[0])} y ${bonito(raices[1])}, el vértice tiene que estar en x = ${bonito((raices[0] + raices[1]) / 2)} (justo en la mitad).` };
    const fuera = noPasa(otros, f);
    return { cuerpo: mas(por(a, factor(h, 2)), k), f, conK: true, nota: fuera.length ? `Ojo: no pasa por ${lista(fuera)}.` : '' };
  }

  function poli(n, d) {
    const raices = d.raices.flatMap((r) => Array(r.m).fill(r.x + d.dx)), pts = puntosDe(d);
    if (raices.length > n) return { error: `Una función de grado ${n} tiene a lo más ${n} raíces, y ahí hay ${raices.length}.` };
    if (n === 2 && (d.vertice || (!raices.length && !pts.length))) return parabola(d, raices, pts);
    if (!raices.length && !pts.length) {
      const h = d.dx, k = d.dy;
      return { cuerpo: mas(por('a', factor(h, n)), k), f: (x, s) => s.a * (x - h) ** n + k, deslizadores: { a: d.signo || 1 }, conK: true, nota: DESLIZA('a', 'cambiar su forma') };
    }
    const P = (x) => evalProd(raices, x), falta = n - raices.length;

    if (!raices.length) {
      if (pts.length >= n + 1) {
        const cs = interpolar(pts.slice(0, n + 1));
        if (!cs) return { error: 'Hay dos puntos con la misma x: así no sale una función.' };
        const f = (x) => evalPol(cs, x), fuera = noPasa(pts, f);
        const grado = cs.reduce((g, c, i) => (Math.abs(c) > 1e-9 ? i : g), 0);
        return { cuerpo: polinomio(cs), f, nota: (grado < n ? `Con esos puntos sale de grado ${grado}, no ${n}. ` : '') + (fuera.length ? `Ojo: no pasa por ${lista(fuera)}.` : '') };
      }
      // Pocos puntos: la que pasa por ellos + a·(x - x1)(x - x2)… también pasa por ellos.
      const L = interpolar(pts); if (!L) return { error: 'Hay dos puntos con la misma x: así no sale una función.' };
      const xs = pts.map(([x]) => x); while (xs.length < n) xs.push(pts[0][0]);
      const base = polinomio(L), extra = por('a', producto(xs));
      return { cuerpo: base === '0' ? extra : base + ' + ' + extra, f: (x, s) => evalPol(L, x) + s.a * evalProd(xs, x), deslizadores: { a: d.signo || 1 },
        nota: 'Por esos puntos pasan infinitas: ' + DESLIZA('a', 'ver otras') };
    }

    if (!falta) {
      const malos = pts.filter(([x, y]) => nulo(P(x)) && !nulo(y));
      if (malos.length) return { error: `${punto(...malos[0])} no puede estar en la gráfica: ahí hay una raíz, así que la función vale 0.` };
      const util = pts.find(([x]) => !nulo(P(x)));
      if (util) {
        const a = util[1] / P(util[0]);
        if (nulo(a)) return { error: `Si pasa por ${punto(...util)} la función sería 0 en todas partes.` };
        const f = (x) => a * P(x), fuera = noPasa(pts, f);
        const avisos = [];
        if (d.signo && Math.sign(a) !== d.signo) avisos.push('Ojo: con ese punto queda abriendo hacia el otro lado.');
        if (fuera.length) avisos.push(`Ojo: no pasa por ${lista(fuera)}.`);
        return { cuerpo: por(a, producto(raices)), f, nota: avisos.join(' ') };
      }
      return { cuerpo: por('a', producto(raices)), f: (x, s) => s.a * P(x), deslizadores: { a: d.signo || 1 },
        nota: 'Hay infinitas con esas raíces: ' + DESLIZA('a', n === 2 ? 'abrirla o voltearla' : 'estirarla o voltearla') };
    }

    // Faltan raíces. Con suficientes puntos se encuentra el resto; si no, quedan como deslizadores.
    const utiles = pts.filter(([x]) => !nulo(P(x)));
    if (utiles.length >= falta + 1) {
      const Q = interpolar(utiles.slice(0, falta + 1).map(([x, y]) => [x, y / P(x)]));
      if (Q) {
        const f = (x) => P(x) * evalPol(Q, x), q = polinomio(Q), fuera = noPasa(pts, f);
        const cuerpo = Q.slice(1).every((c) => Math.abs(c) < 1e-9) ? por(Q[0], producto(raices)) : producto(raices) + '(' + q + ')';
        return { cuerpo, f, nota: fuera.length ? `Ojo: no pasa por ${lista(fuera)}.` : '' };
      }
    }
    const libres = ['r', 's', 't', 'u'].slice(0, falta), ini = {};
    libres.forEach((l, i) => { let v = i + 1; while (raices.some((r) => casi(r, v))) v++; ini[l] = v; });
    const cuerpo = por('a', producto(raices) + libres.map((l) => `(x - ${l})`).join(''));
    return { cuerpo, f: (x, s) => s.a * P(x) * libres.reduce((p, l) => p * (x - s[l]), 1), deslizadores: { a: d.signo || 1, ...ini },
      nota: `Para grado ${n} ${falta === 1 ? 'falta una raíz' : `faltan ${falta} raíces`}: ${falta === 1 ? 'quedó' : 'quedaron'} como deslizador${falta > 1 ? 'es' : ''} ${lista(libres)}.` };
  }

  function racional(d) {
    const raices = d.raices.flatMap((r) => Array(r.m).fill(r.x + d.dx));
    const av = d.av.length ? d.av.map((c) => c + d.dx) : [d.dx];
    const choque = raices.find((r) => av.some((c) => casi(c, r)));
    if (choque !== undefined) return { error: `Una raíz y una asíntota en el mismo x = ${bonito(choque)} se cancelan (eso es un hueco, no una asíntota).` };
    const g = (x) => evalProd(raices, x) / evalProd(av, x), den = av.length === 1 ? factor(av[0]) : '(' + producto(av) + ')';
    let k = (d.ah || 0) + d.dy, A, nota = '';
    if (raices.length) {
      if (raices.length === av.length && d.ah !== undefined) { A = d.ah; k = d.dy; }
      else if (d.ah !== undefined && !nulo(d.ah)) { nota = raices.length < av.length ? 'Con esas raíces la asíntota horizontal queda en y = 0. ' : 'Con esas raíces no tiene asíntota horizontal. '; k = d.dy; }
      else k = d.dy;
    }
    const pt = puntosDe(d).find(([x]) => isFinite(g(x)) && !nulo(g(x)));
    if (A === undefined && pt) A = (pt[1] - k) / g(pt[0]);
    if (A !== undefined && nulo(A)) return { error: 'Con esos datos la función sería constante.' };
    const arriba = raices.length ? por(A === undefined ? 'a' : A, producto(raices)) : A === undefined ? 'a' : (fnum(A).includes('/') ? '(' + fnum(A) + ')' : fnum(A));
    return { cuerpo: mas(arriba + '/' + den, k), f: (x, s) => (A === undefined ? s.a : A) * g(x) + k, conK: true, deslizadores: A === undefined ? { a: d.signo || 1 } : undefined,
      nota: nota + (A === undefined ? 'Hay infinitas así: ' + DESLIZA('a', 'estirarla o voltearla') : '') };
  }

  function exponencial(d) {
    const b = d.base !== undefined ? d.base : d.signo < 0 ? 0.5 : 2;
    if (!(b > 0) || casi(b, 1)) return { error: 'La base de una exponencial tiene que ser positiva y distinta de 1.' };
    const h = d.dx, k = (d.ah || 0) + d.dy, bs = casi(b, Math.E) ? 'e' : fnum(b).includes('/') ? '(' + fnum(b) + ')' : fnum(b);
    const pot = bs + '^' + (nulo(h) ? 'x' : '(' + menos(h) + ')'), pts = puntosDe(d), r = d.raices[0];
    let A = 1;
    if (pts.length) A = (pts[0][1] - k) / b ** (pts[0][0] - h);
    else if (r) {
      if (nulo(k)) return { error: 'Una exponencial sin desplazar nunca toca el eje x. Dale una asíntota horizontal (por ejemplo y = -2) para que tenga raíz.' };
      A = -k / b ** (r.x - h);
    }
    if (nulo(A)) return { error: 'Con esos datos la exponencial sería una recta horizontal.' };
    const f = (x) => A * b ** (x - h) + k, fuera = noPasa(pts, f);
    return { cuerpo: mas(por(A, pot), k), f, conK: true, nota: fuera.length ? `Ojo: no pasa por ${lista(fuera)}.` : '' };
  }

  function logaritmo(d) {
    const b = d.base !== undefined ? d.base : Math.E;
    if (!(b > 0) || casi(b, 1)) return { error: 'La base del logaritmo tiene que ser positiva y distinta de 1.' };
    const c = (d.av[0] || 0) + d.dx, L = (x) => Math.log(x - c) / Math.log(b), adentro = menos(c);
    const ls = casi(b, Math.E) ? `ln(${adentro})` : casi(b, 10) ? `log(${adentro})` : `ln(${adentro})/ln(${fnum(b)})`;
    const pts = puntosDe(d), r = d.raices[0];
    const fuera = [...pts, ...(r ? [[r.x, 0]] : [])].filter(([x]) => x <= c);
    if (fuera.length) return { error: `El logaritmo solo existe a la derecha de su asíntota (x > ${bonito(c)}).` };
    let A = d.signo < 0 ? -1 : 1, k = d.dy;
    if (pts.length && r) { A = pts[0][1] / (L(pts[0][0]) - L(r.x)); k = -A * L(r.x); }
    else if (pts.length) A = (pts[0][1] - k) / L(pts[0][0]);
    else if (r) k = -A * L(r.x);
    if (!isFinite(A) || nulo(A)) return { error: 'Con esos datos no sale un logaritmo.' };
    return { cuerpo: mas(por(A, ls), k), f: (x) => A * L(x) + k, conK: true };
  }

  function trigonometrica(tipo, d) {
    const fn = { sen: 'sin', cos: 'cos', tan: 'tan' }[tipo], F = Math[fn], base = tipo === 'tan' ? Math.PI : 2 * Math.PI;
    const T = d.periodo !== undefined ? d.periodo : base;
    if (!(T > 0)) return { error: 'El periodo tiene que ser mayor que 0.' };
    const B = base / T, h = d.dx, A = (d.amplitud !== undefined ? d.amplitud : 1) * (d.signo < 0 ? -1 : 1);
    let k = d.dy;
    const pts = puntosDe(d);
    if (pts.length && !d.dy) k = pts[0][1] - A * F(B * (pts[0][0] - h));
    const arg = nulo(h) ? por(B, 'x') : casi(B, 1) ? menos(h) : por(B, '(' + menos(h) + ')');
    return { cuerpo: mas(por(A, `${fn}(${arg})`), k), f: (x) => A * F(B * (x - h)) + k, conK: true };
  }

  function conVertice(tipo, d) { // valor absoluto y raíz cuadrada
    const v = d.vertice || d.inicio || { x: d.dx, y: d.dy }, h = v.x, k = v.y;
    const G = tipo === 'abs' ? (x) => Math.abs(x - h) : (x) => Math.sqrt(x - h);
    const pts = puntosDe(d).filter(([x]) => !casi(x, h)), r = d.raices.find((q) => !casi(q.x, h));
    if (tipo === 'raiz' && [...pts, ...(r ? [[r.x]] : [])].some(([x]) => x < h)) return { error: `La raíz cuadrada empieza en x = ${bonito(h)} y no existe a la izquierda.` };
    let A = d.signo < 0 ? -1 : 1;
    if (pts.length) A = (pts[0][1] - k) / G(pts[0][0]);
    else if (r) A = -k / G(r.x);
    if (nulo(A)) return { error: 'Con esos datos saldría una recta horizontal.' };
    return { cuerpo: mas(por(A, `${tipo === 'abs' ? 'abs' : 'sqrt'}(${menos(h)})`), k), f: (x) => A * G(x) + k, conK: true };
  }

  function constante(d) {
    const pts = puntosDe(d), v = pts.length ? pts[0][1] : d.sobra.length ? numsEn(d.sobra[0])[0] || 0 : 0;
    return { cuerpo: fnum(v), f: () => v };
  }

  function construir(d) {
    const tipo = tipoDe(d);
    if (tipo === 1) return recta(d);
    if (typeof tipo === 'number') return poli(Math.max(2, tipo), d);
    return { rac: racional, exp: exponencial, log: logaritmo, abs: (q) => conVertice('abs', q), raiz: (q) => conVertice('raiz', q), const: constante }[tipo]?.(d)
      || trigonometrica(tipo, d);
  }

  // Lo que entendió, en palabras, para la respuesta del chat.
  function resumen(tipo, d) {
    const partes = [];
    if (d.raices.length) {
      const xs = d.raices.map((r) => bonito(r.x) + (r.m === 2 ? ' (doble)' : r.m === 3 ? ' (triple)' : ''));
      partes.push(`${d.raices.length > 1 ? 'raíces' : 'raíz'} en ${lista(xs)}`);
    }
    if (d.vertice) partes.push(`${d.ext === 'min' ? 'mínimo' : d.ext === 'max' ? 'máximo' : 'vértice'} en ${punto(d.vertice.x, d.vertice.y)}`);
    if (d.inicio) partes.push(`inicio en ${punto(d.inicio.x, d.inicio.y)}`);
    if (d.pendiente !== undefined) partes.push(`pendiente ${bonito(d.pendiente)}`);
    if (d.av.length) partes.push(`asíntota vertical en x = ${lista(d.av.map(bonito))}`);
    if (d.ah !== undefined) partes.push(`asíntota horizontal en y = ${bonito(d.ah)}`);
    if (d.amplitud !== undefined) partes.push(`amplitud ${bonito(d.amplitud)}`);
    if (d.periodo !== undefined) partes.push(`periodo ${bonito(d.periodo)}`);
    if (d.huecos.length) partes.push(`${d.huecos.length > 1 ? 'huecos' : 'un hueco'} en x = ${lista(d.huecos.map(bonito))}`);
    const mover = [];
    if (d.dx) mover.push(`${bonito(Math.abs(d.dx))} a la ${d.dx > 0 ? 'derecha' : 'izquierda'}`);
    if (d.dy) mover.push(`${bonito(Math.abs(d.dy))} hacia ${d.dy > 0 ? 'arriba' : 'abajo'}`);
    const que = [];
    if (d.cy !== undefined && tipo !== 'const') que.push(`corta el eje y en ${bonito(d.cy)}`);
    if (d.puntos.length) que.push(`pasa por ${lista(d.puntos.map(([x, y]) => punto(x, y)))}`);
    const nombre = NOMBRES[tipo] || `Polinomio de grado ${tipo}`;
    return nombre + (partes.length ? ' con ' + lista(partes) : '') + (que.length ? ' que ' + lista(que) : '') +
      (mover.length ? (partes.length || que.length ? ', ' : ' ') + 'desplazada ' + lista(mover) : '') + '.';
  }

  // Devuelve { funciones, texto } listo para la acción «grafica», { error } o null si no es una descripción.
  function describir(mensaje, nombre = 'f') {
    const d = leerDescripcion(mensaje); if (!d) return null;
    const tipo = tipoDe(d), r = construir(d);
    if (r.error) return { error: r.error };
    if (r.vertical !== undefined) return { funciones: ['x = ' + fnum(r.vertical)], texto: `Esos puntos están uno encima del otro: es la recta vertical x = ${bonito(r.vertical)}.` };

    let { cuerpo, f } = r; const s = r.deslizadores || {}, avisos = [];
    if (!nulo(d.dy) && !r.conK) { const f0 = f; cuerpo = mas(cuerpo, d.dy); f = (x, p) => f0(x, p) + d.dy; }

    if (d.huecoSinLugar && !d.huecos.length) {
      const c = [2, 3, -2, 1, -1, 4].find((x) => isFinite(f(x, s)) && !d.raices.some((q) => casi(q.x, x)));
      d.huecos.push(c);
      avisos.push(`Como no dijiste dónde va el hueco, lo puse en x = ${c}.`);
    }
    const huecos = [];
    for (const c of d.huecos) {
      if (!isFinite(f(c, s))) return { error: `En x = ${bonito(c)} la función no existe (hay una asíntota o se sale del dominio), así que ahí no puede ir un hueco.` };
      huecos.push(`(${fnum(c)}, ${alturaHueco(cuerpo, f, s, c)})`);
    }
    if (d.huecos.length) {
      cuerpo = sumaAfuera(cuerpo) ? '(' + cuerpo + ')' : cuerpo;
      for (const c of d.huecos) { const fc = factor(c); cuerpo += (/[0-9a-z]$/.test(cuerpo) && !fc.startsWith('(') ? '·' : '') + fc + '/' + fc; }
      avisos.push(d.huecos.length > 1 ? 'Los puntos marcan los huecos.' : 'El punto marca el hueco.');
    }
    if (d.sobra.length) avisos.push(`No entendí esta parte: «${d.sobra.join(' … ')}».`);

    const funciones = [(nombre ? nombre + '(x) = ' : '') + cuerpo, ...Object.entries(s).map(([k, v]) => `${k} = ${+v.toFixed(3)}`), ...huecos];
    return { funciones, texto: [resumen(tipo, d), r.nota, ...avisos].filter(Boolean).join(' ') };
  }

  // La altura del hueco: un número, o en función del deslizador si la gráfica depende de él.
  function alturaHueco(cuerpo, f, s, c) {
    const claves = Object.keys(s);
    if (!claves.length) return fnum(f(c, s));
    if (claves.length === 1) {
      const k = claves[0], y1 = f(c, { [k]: 1 }), y2 = f(c, { [k]: 2 }), y0 = f(c, { [k]: 0 });
      if (nulo(y0) && casi(y2, 2 * y1)) return nulo(y1) ? '0' : por(y1, k);
    }
    return cuerpo.replace(/(?<![a-z])x(?![a-z])/g, '(' + fnum(c) + ')');
  }

  /* ---------- Expresiones escritas directamente: «grafica x^2 - 3 y 2x» ---------- */
  const FUNCIONES = /^(?:sqrt|raiz|sin|sen|cos|tan|tg|ln|log|exp|abs|asin|acos|atan|arcsin|arccos|arctan|sinh|cosh|tanh|floor|ceil|round|sign|cbrt|sec|csc|cot|pi)$/;
  function partir(s) {
    const out = []; let p = 0, ini = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i]; let n = 0;
      if (c === '(' || c === '{') p++; else if (c === ')' || c === '}') p--;
      else if (!p) {
        if (c === ';' || (c === ',' && /\s/.test(s[i + 1] || ' '))) n = 1;
        else { const m = /^\s+(?:y|e)\s+(?!=)/i.exec(s.slice(i)); if (m) n = m[0].length; }
      }
      if (n) { out.push(s.slice(ini, i)); ini = i + n; i += n - 1; }
    }
    out.push(s.slice(ini));
    return out.map((x) => x.trim()).filter(Boolean);
  }
  const pareceExpresion = (s) => /[x\d]/.test(s) && !/[a-zñáéíóú]{3,}/i.test(s.replace(/[a-z]{2,}(?=\s*\()/gi, '').replace(/\b(?:sqrt|raiz|sin|sen|cos|tan|ln|log|exp|abs|pi)\b/gi, ''));
  function expresiones(mensaje) {
    const s = String(mensaje).trim()
      .replace(/\s*(?:por\s+favor|porfa(?:vor)?|plis|pls|gracias|en\s+(?:la|el|un|una)\s+(?:pizarra|tablero|plano(?:\s+cartesiano)?|gr[aá]fica))\s*[.!?]*$/i, '');
    const palabras = s.split(/\s+/);
    let i = 0;
    while (i < palabras.length && /^[a-záéíóúñü¿¡:,]{2,}$/i.test(palabras[i]) && !FUNCIONES.test(sinTildes(palabras[i].toLowerCase().replace(/[:,¿¡]/g, '')))) i++;
    return partir(palabras.slice(i).join(' ').replace(/[.¿?¡!]+$/, '')).filter(pareceExpresion);
  }

  /* ---------- Fórmulas, textos y figuras ---------- */
  const FORMULAS = [
    [/general|cuadratica|bhaskara|chicharronera/, 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'],
    [/pitagoras/, 'a^2 + b^2 = c^2'],
    [/pendiente/, 'm = \\frac{y_2 - y_1}{x_2 - x_1}'],
    [/distancia/, 'd = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}'],
    [/punto medio/, 'M = \\left(\\frac{x_1 + x_2}{2}, \\frac{y_1 + y_2}{2}\\right)'],
    [/area del circulo/, 'A = \\pi r^2'],
    [/perimetro del circulo|longitud de la circunferencia/, 'P = 2\\pi r'],
    [/area del triangulo/, 'A = \\frac{b \\cdot h}{2}'],
    [/(ecuacion|formula) de la recta/, 'y = mx + b'],
    [/einstein|mc\^?2/, 'E = mc^2']
  ];
  const entreComillas = (s) => { const m = s.match(/["“«']([^"”»']+)["”»']/); return m ? m[1].trim() : null; };

  function formula(mensaje) {
    const t = normalizar(mensaje), m = mensaje.match(/(?:f[oó]rmula|ecuaci[oó]n|latex)\s*:?\s*(.+)/i);
    const explicita = entreComillas(mensaje) || (m && /[=^\\+]|\d/.test(m[1]) ? m[1].trim() : null);
    const conocida = !explicita && FORMULAS.find(([re]) => re.test(t));
    const latex = explicita || (conocida && conocida[1]) || (m && m[1].trim());
    if (!latex) return { texto: 'Dime qué fórmula escribo, por ejemplo «fórmula a^2 + b^2 = c^2» o «la fórmula general».', acciones: [] };
    return { texto: 'Escribí la fórmula.', acciones: [{ tipo: 'formula', latex }] };
  }

  function texto(mensaje) {
    const m = mensaje.match(/(?:escribe|anota|pon(?:\s+el\s+t[ií]tulo|\s+un\s+texto\s+que\s+diga)?)\s*:?\s*(.+)/i);
    const s = entreComillas(mensaje) || (m && m[1].replace(/^que\s+/i, '').trim());
    if (!s) return { texto: '¿Qué escribo? Ponlo entre comillas, por ejemplo: escribe "Tarea 3".', acciones: [] };
    return { texto: 'Escribí el texto en la pizarra.', acciones: [{ tipo: 'texto', texto: s }] };
  }

  const FORMAS = [[/circulo|circunferencia/, 'ellipse', 4, 4], [/elipse|ovalo/, 'ellipse', 6, 4], [/cuadrado/, 'rect', 4, 4], [/rectangulo/, 'rect', 6, 4],
    [/triangulo/, 'triangle', 5, 4], [/flecha/, 'arrow', 6], [/linea|recta|segmento/, 'line', 6]];
  function figura(mensaje) {
    const t = normalizar(mensaje), acciones = [], crudo = limpiar(mensaje);
    const med = crudo.match(/(\d+(?:[.,]\d+)?)\s*(?:x|por)\s*(\d+(?:[.,]\d+)?)/), rad = crudo.match(/radio\s+(?:de\s+)?(\d+(?:[.,]\d+)?)/), lado = crudo.match(/lado\s+(?:de\s+)?(\d+(?:[.,]\d+)?)/);
    const n = (s) => parseFloat(s.replace(',', '.')), k = /grande/.test(t) ? 1.6 : /pequen|chiquit|peque/.test(t) ? 0.6 : 1;
    // Cada figura con su cantidad y su color: «dos círculos rojos y una flecha azul»
    for (const parte of crudo.split(/\s(?:y|e)\s|,/)) {
      const f = FORMAS.find(([re]) => re.test(parte)); if (!f) continue;
      const cuantas = Math.min(12, Math.max(1, +(parte.match(/(?:^|\s)(\d+)\s+(?=[a-z]*\s*(?:circul|circunf|elips|oval|cuadr|rect|triang|flech|line|segm))/) || [])[1] || 1));
      const a = { tipo: 'figura', forma: f[1], ancho: Math.round(f[2] * k), alto: Math.round((f[3] || 0) * k) || undefined };
      if (rad) a.ancho = a.alto = 2 * n(rad[1]); else if (lado) a.ancho = a.alto = n(lado[1]); else if (med) { a.ancho = n(med[1]); a.alto = n(med[2]); }
      const c = colorEn(parte); if (c) a.color = c;
      for (let i = 0; i < cuantas; i++) acciones.push({ ...a });
    }
    return acciones.length ? { texto: acciones.length > 1 ? `Listo, ${acciones.length} figuras.` : 'Listo, ya está la figura.', acciones } : null;
  }

  /* ---------- Cambiar la pizarra ---------- */
  function editar(mensaje) {
    const t = normalizar(mensaje), crudo = limpiar(mensaje), hacer = (texto, ...acciones) => ({ texto, acciones });
    const clase = (/grafic|planos?\b/.test(t) && 'graficas') || (/texto|titulo/.test(t) && 'textos') || (/formula|ecuacion/.test(t) && 'formulas') || (/figura|forma/.test(t) && 'figuras') || (/imagen|foto/.test(t) && 'imagenes') || (/trazo|dibujo|rayon/.test(t) && 'trazos');
    if (/^rehaz|rehacer/.test(t)) return hacer('Lo rehíce.', { tipo: 'rehacer' });
    if (/^deshaz|deshacer/.test(t)) return hacer('Lo deshice.', { tipo: 'deshacer' });
    if (/pagina/.test(t)) {
      const n = crudo.match(/pagina\s+(\d+)/);
      if (!/borra|elimina|quita|limpia|vacia/.test(t)) return hacer('Listo.', { tipo: 'pagina', a: n ? +n[1] : /siguiente/.test(t) ? 'siguiente' : /anterior/.test(t) ? 'anterior' : 'nueva' });
    }
    if (/fondo|tablero|cuadricula|renglon|\bpizarra (?:negra|verde|blanca|oscura|crema)/.test(t)) {
      const fondo = (/cuadricul|cuadros/.test(t) && 'grid') || (/renglon|lineas/.test(t) && 'lines') || (/puntos/.test(t) && 'dots') || (/liso|vacio|sin nada/.test(t) && 'blank') || (/plano|ejes/.test(t) && 'plane') || undefined;
      const tablero = (/negr|oscur/.test(t) && 'dark') || (/verde/.test(t) && 'chalk') || (/crema/.test(t) && 'cream') || (/blanc|clar/.test(t) && 'white') || undefined;
      return fondo || tablero ? hacer('Cambié el fondo.', { tipo: 'fondo', fondo, tablero }) : hacer('¿Qué fondo? Puede ser liso, cuadrícula, renglones, puntos o plano, y la pizarra blanca, crema, verde u oscura.');
    }
    if (/mas grande|agranda|aumenta/.test(t)) return hacer('Listo, más grande.', { tipo: 'escalar', factor: 1.4, que: clase || undefined });
    if (/mas (?:pequen|chic)|achica|reduce/.test(t)) return hacer('Listo, más pequeño.', { tipo: 'escalar', factor: 0.7, que: clase || undefined });
    if (/borra|elimina|quita|limpia|vacia/.test(t)) {
      if (/funcion|derivada/.test(t)) return hacer('Quité la última función de la gráfica.', { tipo: 'quitar_funcion' });
      const que = /\btodo\b|pizarra|pagina|limpia|vacia/.test(t) && !clase ? 'todo' : clase || (/ultim/.test(t) ? 'ultimo' : 'seleccion');
      return hacer(que === 'todo' ? 'Dejé la página limpia. Con Ctrl+Z vuelve todo.' : 'Listo, lo borré.', { tipo: 'borrar', que });
    }
    const color = colorEn(t);
    return color ? hacer('Cambié el color.', { tipo: 'color', color, que: clase || undefined }) : hacer('¿De qué color? Rojo, azul, verde, naranja, morado, amarillo, negro o blanco.');
  }

  /* ---------- Respuestas ---------- */
  const AYUDA = 'Puedo:\n• Resolver con procedimiento: «resuelve x^2 - 5x + 6 = 0», «x + y = 5 y x - y = 1», «x^2 - 4 > 0».\n• Derivar, integrar y sacar límites: «deriva x^2 sen(x)», «integra x^2 de 0 a 3».\n' +
    '• Analizar una función: «analiza x^3 - 3x», «vértice de x^2 - 4x», «tabla de valores de 2x + 1».\n• Factorizar, simplificar y calcular: «factoriza x^3 - x», «cuánto es 2/3 + 1/4», «área de un círculo de radio 3».\n' +
    '• Graficar lo que escribas o describas: «parábola con raíces en -1 y 1», «grafica x^2 y su derivada».\n• Escribir fórmulas, textos y figuras, y cambiar la pizarra: «tres círculos rojos», «bórralo», «página nueva».';
  const EJEMPLOS = ['Resuelve x^2 - 5x + 6 = 0', 'Analiza x^3 - 3x', 'Deriva x^2 sen(x)'];
  const HEX = [[/roj[oa]/, '#e03131'], [/azul/, '#1971c2'], [/verde/, '#2f9e44'], [/naranja|anaranjad/, '#f08c00'], [/morad[oa]|violeta|purpura/, '#9c36b5'], [/amarill[oa]/, '#fcc419'], [/negr[oa]/, '#1d1d1f'], [/blanc[oa]/, '#ffffff']];
  const colorEn = (t) => (HEX.find(([re]) => re.test(t)) || [])[1];

  function graficar(mensaje, primero) {
    const porDescripcion = () => {
      const r = describir(mensaje);
      if (!r) return null;
      return r.error ? { texto: r.error, acciones: [] } : { texto: r.texto, acciones: [{ tipo: 'grafica', funciones: r.funciones }] };
    };
    const porExpresion = () => {
      const fns = expresiones(mensaje);
      return fns.length ? { texto: fns.length > 1 ? `Grafiqué ${fns.length} funciones.` : 'Aquí está la gráfica.', acciones: [{ tipo: 'grafica', funciones: fns }] } : null;
    };
    const porPalabras = () => { // «equis al cuadrado menos tres»
      const f = window.Ejercicios.extraer(mensaje).map((q) => q.e || (q.op === '=' && q.r)).filter((e) => e && window.Algebra.variables(e).has('x')).map((e) => window.Algebra.texto(window.Algebra.simp(e)));
      return f.length ? { texto: 'Aquí está la gráfica.', acciones: [{ tipo: 'grafica', funciones: f }] } : null;
    };
    const orden = primero === 'describe' ? [porDescripcion, porExpresion] : [porExpresion, porDescripcion];
    return orden[0]() || orden[1]() || porPalabras() || { texto: 'No entendí qué graficar. Escribe la función («grafica x^2 - 3») o descríbela («parábola con raíces en -1 y 1»).', acciones: [] };
  }

  function nombreDe(funciones) { // el nombre que el motor le pone a la primera función (f, g, h…)
    const filas = funciones.filter((e) => !/^\s*[a-df-wz]\s*=\s*-?\d/i.test(e) && !/^\s*([A-Z]\w*\s*=\s*)?\(/.test(e) && !/^\s*x\s*=/i.test(e) && !/^\s*y\s*[<>]/i.test(e));
    const usados = new Set(filas.map((e) => (e.match(/^\s*([a-df-wz])\s*\(\s*x\s*\)\s*=/i) || [])[1]).filter(Boolean).map((n) => n.toLowerCase()));
    if (!filas.length) return null;
    const propio = filas[0].match(/^\s*([a-df-wz])\s*\(\s*x\s*\)\s*=/i);
    return propio ? propio[1].toLowerCase() : 'fghpqrstuvw'.split('').find((n) => !usados.has(n));
  }

  function agregar(mensaje, ctx) {
    const t = normalizar(mensaje);
    if (/derivad/.test(t)) {
      const g = (ctx.graficas || []).find((q) => q.seleccionada) || (ctx.graficas || []).slice(-1)[0], n = g && nombreDe(g.funciones);
      if (!n) return { texto: 'Primero necesito una gráfica con una función para sacarle la derivada.', acciones: [] };
      const orden = /segunda/.test(t) ? 2 : /tercera/.test(t) ? 3 : 1;
      return { texto: `Agregué la ${['', '', 'segunda ', 'tercera '][orden]}derivada de ${n}.`, acciones: [{ tipo: 'agregar_funcion', funcion: n + "'".repeat(orden) + '(x)' }] };
    }
    const r = describir(mensaje, null);
    if (r && r.error) return { texto: r.error, acciones: [] };
    if (r) return { texto: r.texto, acciones: r.funciones.map((funcion) => ({ tipo: 'agregar_funcion', funcion })) };
    const fns = expresiones(mensaje);
    if (fns.length) return { texto: fns.length > 1 ? 'Agregué las funciones a la gráfica.' : 'Agregué la función a la gráfica.', acciones: fns.map((funcion) => ({ tipo: 'agregar_funcion', funcion })) };
    return { texto: 'No vi qué agregar. Prueba con «agrégale 2x + 1» o «agrégale la derivada».', acciones: [] };
  }

  function charla(mensaje) {
    const t = normalizar(mensaje);
    if (/gracias/.test(t)) return { texto: '¡Con gusto!', acciones: [] };
    if (/^(hola|buen[oa]s|que mas|quiubo)/.test(t)) return { texto: '¡Hola! ¿Qué hacemos? Escribe un ejercicio o pide una gráfica.', acciones: [], sugerencias: EJEMPLOS };
    if (/^(ok|vale|listo|dale|perfecto|genial|excelente|muy bien|bien|jaja)/.test(t)) return { texto: '¡Listo! ¿Qué más hacemos?', acciones: [] };
    if (/ayuda|que (?:mas )?(?:puedes|sabes|haces)|como funcionas|no entiendo/.test(t)) return { texto: AYUDA, acciones: [], sugerencias: EJEMPLOS };
    if (/quien eres|que eres|inteligencia|robot/.test(t)) return { texto: 'Soy el asistente de Mi Pizarra: una red neuronal pequeña que funciona en tu dispositivo, sin internet. Sé de matemáticas y de dibujar en la pizarra.', acciones: [], sugerencias: EJEMPLOS };
    return { texto: 'Eso no lo sé hacer. Lo mío son las matemáticas y la pizarra; escribe «ayuda» y te muestro todo.', acciones: [], sugerencias: EJEMPLOS };
  }

  function atender(intencion, mensaje, ctx) {
    switch (intencion) {
      case 'grafica': case 'describe': {
        const u = window.Ejercicios.ultima();
        if (u && /^\s*(?:y\s+)?(?:ahora\s+)?(?:graf[ií]c|dib[uú]j|mu[eé]str|traz)\w*l[ao]\b/i.test(mensaje) && !expresiones(mensaje.replace(/^\s*\S+/, '')).length) return conSugerencias({ texto: 'Aquí está la gráfica.', acciones: [{ tipo: 'grafica', funciones: [u] }] });
        return conSugerencias(graficar(mensaje, intencion));
      }
      case 'editar': return editar(mensaje);
      case 'agregar': return agregar(mensaje, ctx);
      case 'plano': return { texto: 'Listo, aquí tienes un plano cartesiano. Doble clic encima para agregarle funciones.', acciones: [{ tipo: 'grafica', funciones: [] }] };
      case 'formula': return formula(mensaje);
      case 'texto': return texto(mensaje);
      case 'figura': return figura(mensaje) || graficar(mensaje, 'describe');
      case 'charla': return charla(mensaje);
      default: return window.Ejercicios.atender(intencion, mensaje, ctx) || charla(mensaje);
    }
  }
  function conSugerencias(r) {
    const f = r.acciones.length && r.acciones[0].funciones; if (!f || !f.length) return r;
    window.Ejercicios.recordar(f[0]); return { ...r, sugerencias: ['Marca sus raíces y vértice', 'Agrégale la derivada', 'Tabla de valores'] };
  }

  // «grafica x^2, agrégale la derivada y escribe "Clase 1"» → tres pedidos
  const VERBO = 'agr[eé]g|a[ñn][aá]d|ponle|s[uú]male|escrib|anota|deriv[ae]|integr[ae]|factoriz|simplific|desarroll|grafi[ck]|graf[ií]c|dib[uú]j|traz[ae]|marc[aá]|m[aá]rca|borr[ae]|b[oó]rra|elimin|quit[ae]|haz|hazme|analiz|resu[eé]lv|calcul|c[aá]lcul|encuentr|hall[ae]|mu[eé]str|pint[ae]|p[ií]nta|c[aá]mbi|crea';
  function separar(mensaje) {
    if (/["“«]/.test(mensaje) && /^\s*(?:escribe|anota)/i.test(mensaje)) return [mensaje];
    const comillas = [], s = mensaje.replace(/["“«][^"”»]*["”»]/g, (q) => '§' + (comillas.push(q) - 1) + '§');
    const re = new RegExp(String.raw`\s*[,;.]?\s+(?:y\s+)?(?:(?:luego|despu[eé]s|adem[aá]s|tambi[eé]n)\s+)(?=(?:${VERBO}))|\s*[,;.]\s+(?=(?:${VERBO}))|\s+y\s+(?=(?:${VERBO}))|\s*,?\s+(?:y\s+)?(?=(?:con\s+)?sus?\s+(?:primera\s+|segunda\s+)?(?:derivada|ra[ií]ces|v[eé]rtice|ceros|as[ií]ntotas|m[aá]ximos|m[ií]nimos|tabla|recta\s+tangente|integral))`, 'gi');
    const l = s.split(re).filter((x) => x && x.trim()).map((x) => x.replace(/§(\d+)§/g, (_, i) => comillas[i]).trim());
    for (let i = 0; i < l.length - 1; i++) if (/^(?:y\s+)?(?:m[aá]rca\w*|hall\w+|encuentr\w+|dime|dame|mu[eé]str\w+|calcul\w*|cu[aá]l(?:es)?\s+(?:es|son)|quiero(?:\s+ver)?|con|de)$/i.test(l[i])) l.splice(i, 2, l[i] + ' ' + l[i + 1]);
    return l;
  }
  // El contexto como quedaría después de esas acciones, para el siguiente pedido.
  function avanzar(ctx, acciones) {
    let gs = (ctx.graficas || []).map((g) => ({ ...g }));
    for (const a of acciones) {
      if (a.tipo === 'grafica') { gs.forEach((g) => { g.seleccionada = false; }); gs.push({ funciones: a.funciones.slice(), seleccionada: true }); }
      if (a.tipo === 'agregar_funcion') { const g = gs.find((q) => q.seleccionada) || gs[gs.length - 1]; if (g) g.funciones = [...g.funciones, a.funcion]; else gs.push({ funciones: [a.funcion], seleccionada: true }); }
      if (a.tipo === 'borrar' && (a.que === 'todo' || a.que === 'graficas') || a.tipo === 'pagina') gs = [];
    }
    return { ...ctx, graficas: gs };
  }

  window.RedNeuronal = {
    nombre: 'Red neuronal',
    estado: 'sin-conectar',

    async cargar() {
      this.estado = 'cargando';
      try {
        const r = await fetch('modelo/intenciones.json');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        modelo = await r.json();
        this.estado = 'lista';
      } catch (e) {
        // El chat sigue funcionando con reglas; solo se avisa.
        console.warn('[RedNeuronal] no cargó el modelo, uso reglas:', e);
        this.estado = 'error';
      }
    },

    async responder(mensaje, contexto) {
      let ctx = contexto || {}; const partes = separar(mensaje), out = { texto: '', acciones: [], sugerencias: [] }, textos = [];
      partes.forEach((p, i) => {
        if (i && /^(?:con\s+)?su\s+(?:primera\s+|segunda\s+)?derivada\s*[.!]*$/i.test(p) && out.acciones.some((a) => a.tipo === 'grafica')) p = 'agrégale la ' + p.replace(/^.*?su\s+/i, '');
        const r = atender(this.intencion(p, ctx), p, ctx); textos.push(r.texto); out.acciones.push(...r.acciones); out.sugerencias = r.sugerencias || []; ctx = avanzar(ctx, r.acciones);
      });
      return { ...out, texto: textos.join('\n\n') };
    },

    intencion(mensaje, ctx = {}) {
      const t = normalizar(mensaje), agrega = /^\s*(?:y\s+)?(?:tambi[eé]n\s+)?(agr[eé]g|a[ñn][aá]d|p[oó]nle|s[uú]male|m[eé]tele)/i.test(mensaje);
      if ((/^(?:escribe|anota)\b/.test(t) && entreComillas(mensaje)) || /^(?:pon|escribe|agrega)\w* (?:de |el |un )*(?:titulo|texto)\b/.test(t)) return 'texto';
      if (/^x\s*=\s*-?[0-9.,/]+$/.test(t)) return 'grafica'; // recta vertical
      const c = this.clasificar(mensaje), clara = agrega ? null : ejercicio(t) || soloMate(mensaje);
      if (clara && !(clara === 'analizar' && c.intencion === 'describe' && c.confianza > 0.8 && /\ben\b.*0|\bpor \(/.test(t))) return clara;
      const i = c.confianza < 0.5 ? adivinar(mensaje) : c.intencion;
      if (i === 'grafica' && !/x|y\s*=|=|\b(?:graf|dibuj|traz)|f\(/.test(t)) return 'charla';
      return agrega && ['grafica', 'describe', 'derivar'].includes(i) && ((ctx.graficas || []).length || i === 'derivar') ? 'agregar' : i;
    },

    // Para probar desde la consola: RedNeuronal.clasificar('parábola con vértice en (1, 2)')
    clasificar(mensaje) { return modelo ? predecir(modelo, mensaje) : { intencion: adivinar(mensaje), confianza: 1, probs: null }; },
    // RedNeuronal.interpretar('cúbica con raíces en -2, 0 y 3') -> { funciones, texto }
    interpretar: (mensaje) => describir(mensaje)
  };
})();
