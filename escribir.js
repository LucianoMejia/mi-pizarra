/* =====================================================================
   Mi Pizarra — fórmulas a mano: la pantalla. Quien lee los trazos es amano.js.
     · En «Fórmula»: escribir con el lápiz y ver el resultado al lado.
     · Con trazos ya hechos en la pizarra: seleccionarlos y «Convertir en fórmula».
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, mx, ico, toast, S } = M, { el } = NUBE.api, L = window.AMano, $ = (s) => document.querySelector(s);
const pop = $('#mathPop'), entrada = $('#mxInput'), CLAVE = 'mi-pizarra-formula-mano';
const VER = { raiz: '√', suma: 'Σ', integral: '∫', pi: 'π', theta: 'θ', alfa: 'α', infinito: '∞', por: '×', entre: '÷', masmenos: '±', menorigual: '≤', mayorigual: '≥', flecha: '→', '-': '−' };
let carga = null;
const cargar = () => (carga ||= fetch('modelo/amano.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((m) => L.cargar(m)).catch((e) => { carga = null; throw e; }));

/* ---------- Escribir en «Fórmula» ---------- */
let trazos = [], fijos = new Map(), vivo = null, reloj = 0, mano = false, simbolos = [], elegido = null; // fijos: lo que la persona corrigió, por trazos
const lienzo = el('canvas', { clase: 'am-lienzo', role: 'img', 'aria-label': 'Escribe aquí la fórmula' }), x2 = lienzo.getContext('2d');
const pista = el('span', { clase: 'am-pista' }, 'Escribe aquí con el lápiz, el dedo o el mouse'), fila = el('div', { clase: 'am-fila', hidden: true });
const bAtras = el('button', { clase: 'ib', title: 'Quitar el último trazo', 'aria-label': 'Quitar el último trazo', icono: 'undo', onclick: () => { trazos.pop(); leer(); } }), bLimpiar = el('button', { clase: 'ib', title: 'Empezar de nuevo', 'aria-label': 'Empezar de nuevo', icono: 'trash', onclick: () => { trazos = []; fijos.clear(); leer(); } });
const zona = el('div', { clase: 'am-zona', hidden: true }, el('div', { clase: 'am-hoja' }, lienzo, pista, el('div', { clase: 'am-botones' }, bAtras, bLimpiar)), fila);
const modos = el('div', { clase: 'seg am-modos', role: 'group', 'aria-label': 'Cómo escribirla' }, ...[['mano', 'A mano'], ['', 'LaTeX']].map(([v, t]) => el('button', { onclick: () => poner(v === 'mano', true) }, t)));
$('.mx-hint').after(modos); $('#mxPreview').before(zona);

function poner(m, recordar) {
  mano = m; pop.classList.toggle('mano', m); zona.hidden = !m; [...modos.children].forEach((b, i) => { const si = (i === 0) === m; b.classList.toggle('on', si); b.setAttribute('aria-pressed', String(si)); });
  if (recordar) try { localStorage.setItem(CLAVE, m ? '1' : '0'); } catch (_) {}
  if (m) { cargar().then(leer).catch(() => { toast('No se pudo cargar el lector de escritura'); poner(false); }); medir(); } else if (recordar) entrada.focus();
}
mx.alAbrir = (o) => { // la llama script.js al abrir «Fórmula»
  trazos = []; fijos.clear(); simbolos = []; elegido = null; pintarFila(); let g = null; try { g = localStorage.getItem(CLAVE); } catch (_) {}
  poner(!o.item && (g === null ? matchMedia('(pointer:coarse)').matches : g === '1'));
};
NUBE.formulaAMano = () => { try { localStorage.setItem(CLAVE, '1'); } catch (_) {} M.setTool('math'); toast('Toca el lugar donde va la fórmula'); };
function medir() { const r = lienzo.getBoundingClientRect(), d = devicePixelRatio || 1; if (!r.width) return; lienzo.width = Math.round(lienzo.clientWidth * d); lienzo.height = Math.round(lienzo.clientHeight * d); pintar(); }
addEventListener('resize', () => { if (mano && mx.st) medir(); });
function pintar() {
  const d = devicePixelRatio || 1, e = getComputedStyle(pop); x2.setTransform(d, 0, 0, d, 0, 0); x2.clearRect(0, 0, lienzo.width, lienzo.height); x2.lineCap = x2.lineJoin = 'round'; x2.lineWidth = 3;
  const de = elegido === null ? null : new Set((simbolos[elegido] || { trazos: [] }).trazos);
  trazos.concat(vivo ? [vivo] : []).forEach((t, i) => { x2.strokeStyle = e.getPropertyValue(de && de.has(i) ? '--accent' : '--ink'); x2.beginPath(); x2.moveTo(t[0][0], t[0][1]); if (t.length < 2) x2.lineTo(t[0][0] + 0.1, t[0][1]); for (let k = 1; k < t.length; k++) { const p = t[k - 1], q = t[k]; x2.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } const f = t[t.length - 1]; x2.lineTo(f[0], f[1]); x2.stroke(); });
  pista.hidden = !!(trazos.length || vivo); bAtras.disabled = bLimpiar.disabled = !trazos.length;
}
const donde = (e) => { const r = lienzo.getBoundingClientRect(), k = lienzo.clientWidth / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
let dedo = null;
lienzo.addEventListener('pointerdown', (e) => { if (e.button || dedo !== null) return; e.preventDefault(); dedo = e.pointerId; try { lienzo.setPointerCapture(dedo); } catch (_) {} clearTimeout(reloj); elegido = null; vivo = [donde(e)]; pintar(); });
lienzo.addEventListener('pointermove', (e) => { if (e.pointerId !== dedo || !vivo) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) vivo.push(donde(q)); pintar(); });
const soltar = (e) => { if (e.pointerId !== dedo) return; dedo = null; if (vivo) { trazos.push(vivo); vivo = null; } pintar(); clearTimeout(reloj); reloj = setTimeout(leer, 350); };
lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);

const clave = (q) => [...q.trazos].sort((a, b) => a - b).join();
function leer() {
  clearTimeout(reloj); pintar(); if (!L.listo) return;
  simbolos = trazos.length ? L.separar(trazos) : []; for (const q of simbolos) if (fijos.has(clave(q))) q.s = fijos.get(clave(q));
  escribir();
}
function escribir() { entrada.value = simbolos.length ? L.leer(simbolos) : ''; entrada.dispatchEvent(new Event('input')); pintarFila(); pintar(); }
function pintarFila() { // cada símbolo leído; al tocarlo, lo demás que podría ser
  fila.hidden = !simbolos.length; if (!simbolos.length) { fila.replaceChildren(); return; }
  if (elegido === null) { fila.replaceChildren(el('small', {}, '¿Leyó algo mal? Tócalo:'), ...simbolos.map((q, i) => [q, i]).sort((a, b) => a[0].b[0] - b[0].b[0]).map(([q, i]) => el('button', { 'aria-label': `Corregir ${VER[q.s] || q.s}`, onclick: () => { elegido = i; pintarFila(); pintar(); } }, VER[q.s] || q.s))); return; }
  const q = simbolos[elegido], op = [...new Set([q.s, ...q.op])].slice(0, 7), otro = el('input', { type: 'text', maxLength: 1, placeholder: 'otro', 'aria-label': 'Otro símbolo', autocapitalize: 'off', oninput: () => { if (/\S/.test(otro.value) && !/[\\{}$%&#~^_]/.test(otro.value)) cambiar(otro.value); } });
  fila.replaceChildren(el('small', {}, 'Es:'), ...op.map((s) => el('button', { clase: s === q.s ? 'on' : '', onclick: () => cambiar(s) }, VER[s] || s)), otro, el('button', { clase: 'am-ya', 'aria-label': 'Volver', onclick: () => { elegido = null; pintarFila(); pintar(); } }, '✕'));
}
function cambiar(s) { const q = simbolos[elegido]; if (!q) return; q.s = s; fijos.set(clave(q), s); elegido = null; escribir(); }
bAtras.addEventListener('click', () => { for (const k of [...fijos.keys()]) if (k.split(',').some((i) => +i >= trazos.length)) fijos.delete(k); });

/* ---------- Trazos de la pizarra a fórmula ---------- */
const boton = $('#sbMath'); boton.innerHTML = ico('math');
const sirve = () => S.sel.length > 0 && S.sel.length <= 120 && S.sel.every((i) => (i.t === 'stroke' && !i.hl) || i.t === 'line') && !S.sel.some((i) => i.locked);
mx.verBoton = () => { boton.hidden = !sirve(); };
boton.onclick = async () => {
  const sel = S.sel.slice(), p = M.P(); if (!sirve()) return;
  try { await Promise.all([cargar(), M.cargarFormulas()]); } catch (_) { toast('No se pudo cargar el lector de escritura'); return; }
  if (p !== M.P() || sel.some((i) => !p.items.includes(i))) return; // cambió mientras cargaba
  const orden = sel.slice().sort((a, b) => p.items.indexOf(a) - p.items.indexOf(b)), tex = L.reconocer(orden.map((i) => (i.t === 'line' ? [[i.x1, i.y1], [i.x2, i.y2]] : i.pts.map((q) => [q[0], q[1]])))).tex;
  if (!tex) { toast('No pude leer una fórmula ahí'); return; }
  M.trazosAFormula(sel, tex); toast('Convertido. Doble clic para corregirlo, Ctrl+Z para volver a tus trazos');
};
})();
