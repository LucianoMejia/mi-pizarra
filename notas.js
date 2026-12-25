/* =====================================================================
   Mi Pizarra — comentarios sobre un punto de la pizarra.
   Viven en p.notas, aparte de lo dibujado: no se borran con el borrador, no
   salen al exportar y Deshacer no los toca. Cada respuesta es otra nota con
   «de» (la primera), así dos personas pueden responder a la vez.
     { t:'nota', id, x, y, s: texto, n: autor, h: hora, de?, ok? }
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, toast, clamp } = M, A = NUBE.api, { el, boton } = A;
const MAX = 2000, COLORES = ['#1971c2', '#2f9e44', '#9c36b5', '#c2255c', '#0c8599', '#e8590c', '#5f3dc4', '#846358'];
let abierta = '', nueva = null, poniendo = false, resueltas = false; // abierta: id del hilo a la vista
const nid = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9)))).replace(/\+/g, '-').replace(/\//g, '_');
const color = (n) => COLORES[[...String(n)].reduce((s, c) => (s * 31 + c.codePointAt(0)) >>> 0, 7) % COLORES.length];
const quien = () => (A.yo && A.yo.nombre) || A.leer('mi-pizarra-invitado', '') || (A.abierta ? 'Invitado' : 'Yo');
const de = (p) => (p.notas ||= []);
const raices = (p) => de(p).filter((n) => !n.de);
const hilo = (p, id) => de(p).filter((n) => n.id === id || n.de === id).sort((a, b) => (a.de ? 1 : 0) - (b.de ? 1 : 0) || a.h - b.h);
const puedo = () => { if (NUBE.soloVer) { toast('Solo puedes ver esta pizarra'); return false; } if (A.abierta && A.abierta.listo && A.abierta.sinNotas) { toast('El servicio se está actualizando. Prueba en unos minutos.'); return false; } return true; };

const capa = el('div', { id: 'notas' }), poner = el('div', { id: 'notaPoner', hidden: true }, el('p', {}, 'Toca donde quieras dejar el comentario')), tarjeta = el('div', { id: 'nota', clase: 'sheet nv', role: 'dialog', 'aria-label': 'Comentario' }), lista = el('aside', { id: 'notasLista', clase: 'sheet', 'aria-label': 'Comentarios' });
document.body.append(capa, poner, tarjeta, lista);

/* ---------- Marcas sobre la pizarra ---------- */
const marcas = new Map(); let firma = '';
function ubicar() { // en cada repintado: van pegadas a su punto
  const p = M.P(), l = raices(p).filter((n) => !n.ok || resueltas || n.id === abierta), f = p.id + l.map((n) => [n.id, n.ok, n.n, hilo(p, n.id).length]).join(';') + abierta;
  if (f !== firma) {
    firma = f; marcas.clear(); pintarCuenta();
    capa.replaceChildren(...l.map((n) => {
      const c = hilo(p, n.id).length, b = el('button', { clase: 'nt-marca' + (n.ok ? ' ok' : '') + (n.id === abierta ? ' on' : ''), title: `${n.n}: ${n.s.slice(0, 80)}`, 'aria-label': `Comentario de ${n.n}`, onclick: () => abrir(n.id) }, n.ok ? '✓' : A.inicial(n.n), c > 1 ? el('i', {}, String(c)) : null);
      b.style.setProperty('--c', color(n.n)); marcas.set(n.id, b); return b;
    }));
  }
  const W = M.W(), H = M.H();
  for (const n of l) { const b = marcas.get(n.id), [x, y] = M.toScreen(n.x, n.y); b.hidden = x < -40 || y < -40 || x > W + 40 || y > H + 40; b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 34)}px)`; }
  if (abierta) acomodar();
}
NUBE.ubicarNotas = ubicar;
function cambio() { M.cambioNotas(); avisar(); }
function avisar() { if (nueva && nueva.p !== M.P() && !(nueva.pid && nueva.pid === M.P().id)) { nueva = null; abierta = ''; tarjeta.classList.remove('show'); tarjeta.replaceChildren(); } firma = ''; ubicar(); pintarCuenta(); if (abierta) pintarHilo(); if (lista.classList.contains('show')) pintarLista(); }
NUBE.alCambiarNotas = avisar; // llegó algo de otra persona, o se abrió otra pizarra

/* ---------- Poner una nueva ---------- */
function empezar() {
  if (!puedo()) return; cerrar(); lista.classList.remove('show'); M.commitEditor(); M.closePops(); A.cerrarPanel();
  poniendo = true; poner.hidden = false;
}
function parar() { poniendo = false; poner.hidden = true; }
poner.addEventListener('pointerup', (e) => {
  parar(); const [x, y] = M.toWorld(e.clientX, e.clientY).map((n) => Math.round(n * 10) / 10);
  nueva = { x, y, p: M.P(), pid: M.P().id }; abierta = 'nueva'; pintarHilo();
});
NUBE.comentar = empezar;

/* ---------- Hilo ---------- */
function abrir(id) { if (abierta === id) { cerrar(); return; } if (!cerrar()) return; abierta = id; firma = ''; pintarHilo(); ubicar(); }
function cerrar() { if (!abierta) return true; const t = tarjeta.querySelector('textarea'); if (t && t.value.trim().length > 3 && !confirm('¿Descartar lo que escribiste?')) return false; abierta = ''; nueva = null; firma = ''; tarjeta.classList.remove('show'); tarjeta.replaceChildren(); ubicar(); return true; }
function acomodar() {
  const n = nueva || de(M.P()).find((q) => q.id === abierta); if (!n || innerWidth <= 760) { tarjeta.style.left = tarjeta.style.top = ''; return; }
  const [x, y] = M.toScreen(n.x, n.y), w = tarjeta.offsetWidth, h = tarjeta.offsetHeight, izq = x + 44 + w > innerWidth - 12;
  tarjeta.style.left = clamp(izq ? x - w - 12 : x + 44, 12, Math.max(12, innerWidth - w - 12)) + 'px'; tarjeta.style.top = clamp(y - 36, 70, Math.max(70, innerHeight - h - 80)) + 'px';
}
function pintarHilo() {
  const p = M.P(), l = nueva ? [] : hilo(p, abierta), raiz = l.find((n) => !n.de);
  if (!nueva && !raiz) { abierta = ''; tarjeta.classList.remove('show'); return; } // la borró otra persona, o se cambió de página
  const antes = tarjeta.querySelector('textarea'), borrador = antes ? antes.value : '', tenia = antes && document.activeElement === antes;
  const t = el('textarea', { clase: 'nv-in', rows: 2, maxLength: MAX, placeholder: nueva ? 'Escribe el comentario' : 'Responder', 'aria-label': nueva ? 'Comentario' : 'Responder', value: borrador, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); enviar(); } } });
  const enviar = () => {
    const s = t.value.trim(); if (!s) { t.focus(); return; } if (!puedo()) return;
    const n = { t: 'nota', id: nid(), s, n: quien(), h: Date.now() }; t.value = '';
    if (nueva) { n.x = nueva.x; n.y = nueva.y; nueva = null; abierta = n.id; } else { n.x = raiz.x; n.y = raiz.y; n.de = raiz.id; }
    de(p).push(n); cambio(); if (!n.de) cerrar(); // la primera ya quedó: se sigue trabajando
  };
  const cambiar = (c) => { if (!puedo()) return; const i = de(p).indexOf(raiz); if (i < 0) return; const n = { ...raiz, ...c }; if (!n.ok) delete n.ok; p.notas[i] = n; };
  tarjeta.replaceChildren(...[
    raiz ? el('header', {}, NUBE.soloVer ? null : boton(raiz.ok ? 'Reabrir' : 'Resuelto', () => { cambiar({ ok: !raiz.ok }); if (!raiz.ok) { t.value = ''; cerrar(); toast('Resuelto ✓'); } cambio(); }, 'chico', raiz.ok ? 'undo' : 'listo'), el('span', { clase: 'nt-aire' }),
      NUBE.soloVer ? null : el('button', { clase: 'ib', title: 'Borrar comentario', 'aria-label': 'Borrar comentario', icono: 'trash', onclick: () => { if (!puedo() || (l.length > 1 && !confirm('¿Borrar el comentario con sus respuestas?'))) return; p.notas = de(p).filter((n) => n.id !== raiz.id && n.de !== raiz.id); t.value = ''; cerrar(); cambio(); } }),
      el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar', icono: 'x2', onclick: cerrar })) : null,
    l.length ? el('div', { clase: 'nt-hilo' }, l.map((n) => { const a = el('span', { clase: 'nv-av' }, A.inicial(n.n)); a.style.background = color(n.n); return el('article', {}, a, el('div', {}, el('b', {}, n.n), el('small', {}, A.hace(n.h)), el('p', {}, n.s))); })) : null,
    NUBE.soloVer ? null : el('div', { clase: 'nt-escribir' }, t, el('div', { clase: 'nv-dos' }, nueva ? boton('Cancelar', () => { t.value = ''; cerrar(); }) : null, boton(nueva ? 'Comentar' : 'Responder', enviar, 'pri')))
  ].filter(Boolean));
  tarjeta.classList.add('show'); acomodar(); const h = tarjeta.querySelector('.nt-hilo'); if (h) h.scrollTop = h.scrollHeight;
  if (nueva || tenia) t.focus({ preventScroll: true });
}

/* ---------- Lista ---------- */
const todas = () => M.doc.pages.flatMap((p, i) => raices(p).map((n) => ({ p, i, n })));
function pintarLista() {
  const l = todas(), ver = l.filter((q) => !q.n.ok || resueltas), hechas = l.filter((q) => q.n.ok).length;
  lista.replaceChildren(el('header', {}, el('h3', {}, 'Comentarios'), el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar', icono: 'x2', onclick: () => lista.classList.remove('show') })),
    el('div', { clase: 'gp-body nv' }, NUBE.soloVer ? null : boton('Comentar un punto', empezar, 'pri ancho', 'nota'),
      ver.length ? ver.map(({ p, i, n }) => { const a = el('span', { clase: 'nv-av' }, n.ok ? '✓' : A.inicial(n.n)), r = hilo(p, n.id).length - 1; a.style.background = n.ok ? 'var(--ink-faint)' : color(n.n); return el('button', { clase: 'nv-fila', onclick: () => irA(i, n) }, a, el('span', { clase: 'tx' }, el('b', {}, n.s), el('small', {}, [n.n, `página ${i + 1}`, A.hace(n.h), r ? (r === 1 ? '1 respuesta' : `${r} respuestas`) : ''].filter(Boolean).join(' · ')))); }) : el('p', { clase: 'note' }, hechas ? 'No queda nada pendiente.' : 'Todavía no hay comentarios. Sirven para corregir o preguntar sin rayar la pizarra.'),
      hechas ? el('button', { clase: 'nv-link', onclick: () => { resueltas = !resueltas; avisar(); } }, resueltas ? 'Ocultar los resueltos' : `Ver los resueltos (${hechas})`) : null));
}
function irA(i, n) {
  if (!cerrar()) return; if (innerWidth <= 760) lista.classList.remove('show');
  if (i !== M.cur) M.goPage(i);
  const [x, y] = M.toScreen(n.x, n.y), W = M.W(), H = M.H(), v = M.P().view; if (x < 60 || y < 110 || x > W - 400 || y > H - 160) { v.x += W * 0.35 - x; v.y += H * 0.4 - y; }
  abierta = n.id; M.repintar(); firma = ''; pintarHilo(); ubicar();
}
function verLista() { if (lista.classList.contains('show')) { lista.classList.remove('show'); return; } M.closePops(); A.cerrarPanel(); lista.classList.add('show'); pintarLista(); }
NUBE.verNotas = verLista;
const cuenta = el('b', { clase: 'nt-n', hidden: true });
NUBE.botonNotas = () => { const b = el('button', { clase: 'nv-comp nt-boton', title: 'Comentarios', 'aria-label': 'Comentarios', onclick: verLista }, el('span', { clase: 'i', icono: 'nota' }), cuenta); pintarCuenta(); return b; };
function pintarCuenta() { const n = todas().filter((q) => !q.n.ok).length; cuenta.textContent = n; cuenta.hidden = !n; }

tarjeta.addEventListener('keydown', (e) => e.stopPropagation()); // las letras no son atajos aquí
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !NUBE.enInicio) { if (poniendo) parar(); else if (abierta) cerrar(); else if (lista.classList.contains('show') && !document.querySelector('.pop.show')) lista.classList.remove('show'); else return; e.preventDefault(); e.stopPropagation(); return; }
}, true);
document.querySelector('#ov').addEventListener('pointerdown', () => { const t = tarjeta.querySelector('textarea'); if (abierta && !(t && t.value.trim())) cerrar(); }, true);
avisar();
})();
