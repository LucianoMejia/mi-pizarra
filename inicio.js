/* =====================================================================
   Mi Pizarra — inicio: todas las pizarras de la cuenta, las compartidas
   y la de este dispositivo, con miniatura. Usa NUBE.api (nube.js).
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, ico, toast } = M, A = NUBE.api, { el, boton, campo } = A;
const $ = (s) => document.querySelector(s);
const ORDENES = [['mod', 'Recientes primero'], ['nombre', 'Por nombre'], ['creado', 'Por fecha de creación']];
const K_ORDEN = 'mi-pizarra-orden';
let orden = A.leer(K_ORDEN, 'mod'), filtro = '', renombrando = '', reloj = 0;

const lupa = campo({ type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar pizarras', oninput: () => { filtro = lupa.value; pintar(); } });
const buscador = el('label', { clase: 'in-buscar' }, el('span', { clase: 'i', icono: 'search' }), lupa);
const cuenta = el('div', { clase: 'in-cuenta' });
const cuerpo = el('main', { clase: 'in-cuerpo' });
const logo = el('div', { clase: 'in-logo' }, el('img', { src: $('link[rel=icon]').href, alt: '', width: 30, height: 30 }), el('span', {}, 'Mi Pizarra'));
const pantalla = el('div', { id: 'inicio', role: 'dialog', 'aria-label': 'Inicio', tabIndex: -1, hidden: true }, el('header', { clase: 'in-cab' }, logo, buscador, cuenta), cuerpo);
const menu = el('div', { id: 'inMenu', clase: 'pop' });
document.body.append(pantalla, menu);

/* ---------- Abrir y cerrar ---------- */
const DETRAS = ['inicio', 'inMenu', 'nubePanel', 'toast', 'modalBg', 'keysPanel', 'whatsNew'];
function abrirInicio() {
  if (NUBE.enInicio) { pintar(); A.cargarTodo(); return; }
  M.commitEditor(); M.closePops(); M.closeHelp(); M.closeGraphPanel(); A.cerrarPanel(); M.autosave();
  NUBE.enInicio = true; document.body.classList.add('en-inicio'); pantalla.hidden = false;
  for (const n of document.body.children) if (!DETRAS.includes(n.id) && !n.classList.contains('wn')) n.inert = true;
  filtro = lupa.value = ''; renombrando = ''; cuerpo.scrollTop = 0; A.ponerHash(); pantalla.focus({ preventScroll: true });
  pintar(); A.cargarTodo();
  clearInterval(reloj); reloj = setInterval(() => { if (document.visibilityState === 'visible' && !menu.classList.contains('show')) A.cargarTodo(); }, 30000);
}
// entra: se va a una pizarra. Queda un paso en el historial para que Atrás (del navegador o del celular) vuelva al inicio.
function cerrarInicio(entra) {
  if (!NUBE.enInicio) return;
  cerrarMenu(); A.cerrarPanel(); clearInterval(reloj); NUBE.enInicio = false; document.body.classList.remove('en-inicio'); pantalla.hidden = true;
  for (const n of document.body.children) n.inert = false;
  if (document.activeElement) document.activeElement.blur(); // las teclas vuelven a ser de la pizarra
  if (entra === true) history.pushState({ pizarra: true }, '', location.href);
  A.ponerHash(); M.repintar();
}
function salirAlInicio() { if (history.state && history.state.pizarra) history.back(); else abrirInicio(); }
addEventListener('popstate', () => {
  const dentro = history.state && history.state.pizarra;
  if (dentro && NUBE.enInicio && !location.hash) cerrarInicio(); else if (!dentro && !NUBE.enInicio && !location.hash) abrirInicio();
});
NUBE.abrirInicio = abrirInicio; NUBE.salirAlInicio = salirAlInicio; NUBE.cerrarInicio = cerrarInicio;
NUBE.alCambiar = () => { if (NUBE.enInicio) pintar(); };
for (const b of [$('#brand'), $('#btnInicio')]) { b.innerHTML = ico('home') + '<span>Inicio</span>'; b.onclick = salirAlInicio; }
document.addEventListener('visibilitychange', () => { if (NUBE.enInicio && document.visibilityState === 'visible') A.cargarTodo(); });
addEventListener('keydown', (e) => {
  if (!NUBE.enInicio || e.key !== 'Escape' || e.defaultPrevented) return;
  if (menu.classList.contains('show')) cerrarMenu(true); else if (!renombrando) cerrarInicio(true);
});

/* ---------- Pizarra de este dispositivo ---------- */
function local() {
  if (!A.abierta) return M.doc.pages; if (A.abierta.limpiarLocal) return []; // es la misma, ya camino a la cuenta
  try { return JSON.parse(localStorage.getItem('mi-pizarra-autosave')).pages.map((p) => ({ ...M.mkPage(), bg: p.bg, board: M.BOARDS[p.board] ? p.board : 'white', items: Array.isArray(p.items) ? p.items : [] })); } catch (_) { return []; }
}

// Páginas de una pizarra guardada, sin entrar en ella, con sus imágenes incluidas.
async function traer(p, clave, cuantas = Infinity) {
  const { paginas } = await A.pedir('GET', `/api/pizarras/${p.id}/doc`, null, { clave }), bajadas = new Map();
  const l = paginas.slice(0, cuantas).map((q) => ({ ...M.mkPage(), bg: M.BGS.some((b) => b[0] === q.bg) ? q.bg : 'grid', board: M.BOARDS[q.board] ? q.board : 'white', items: q.items.map((e) => A.limpio(e.d)).filter(Boolean) }));
  for (const q of l) for (const it of q.items) if (it.t === 'image') {
    if (!bajadas.has(it.src)) {
      const b = await A.pedir('GET', `/api/pizarras/${p.id}/archivos/${it.src.slice(2)}`, null, { clave, blob: true });
      bajadas.set(it.src, await new Promise((ok, mal) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = mal; f.readAsDataURL(b); }));
    }
    it.src = bajadas.get(it.src);
  }
  return l;
}
async function exportar(tipo, nombre, paginas) {
  toast('Preparando «' + nombre + '»…');
  try { const l = await paginas(); if (!l.length) { toast('Esta pizarra está vacía'); return; } await M.exportarOtra(tipo, l, nombre); } catch (e) { A.fallo(e); }
}
// Segundo paso del menú de una pizarra: en qué formato.
const exportarComo = (nombre, paginas, n) => ['pdf', 'Exportar…', (r) => {
  llenar([['pdf', n > 1 ? `PDF con las ${n} páginas` : 'PDF', () => { exportar('pdf', nombre, paginas); }], ['image', n > 1 ? 'Imagen PNG de la primera página' : 'Imagen PNG', () => { exportar('png', nombre, paginas); }], ['save', 'Archivo .pizarra, para abrirlo después', () => { exportar('pizarra', nombre, paginas); }]], r); return 'sigue';
}];
const paginasDe = (p, clave) => async () => (A.abierta && A.abierta.id === p.id && A.abierta.listo ? M.doc.pages : traer(p, clave));

/* ---------- Miniaturas ---------- */
const fotos = new Map(), pidiendo = new Set(), sinDoc = new Set(); // id → { v, url }
function ponerFoto(id, v, url) { const a = fotos.get(id); if (a) URL.revokeObjectURL(a.url); fotos.set(id, { v, url }); pintar(); }
function pedirFoto(p, mia) {
  const f = fotos.get(p.id);
  if (pidiendo.has(p.id) || pidiendo.size >= 4 || (f && f.v === (p.mini || 0)) || (!p.mini && (f || sinDoc.has(p.id)))) return;
  pidiendo.add(p.id); const clave = mia ? '' : p.clave;
  (async () => {
    try {
      if (p.mini) { const b = await A.pedir('GET', `/api/pizarras/${p.id}/mini?v=${p.mini}`, null, { clave, blob: true }); ponerFoto(p.id, p.mini, URL.createObjectURL(b)); return; }
      // Todavía no tiene: se hace aquí con lo guardado y, si se puede, se deja lista para la próxima vez.
      sinDoc.add(p.id);
      const [q] = await traer(p, clave, 1); if (!q || !q.items.length) return;
      M.miniatura(q); if (q.items.some((i) => i.t === 'image' || i.t === 'math')) await new Promise((r) => setTimeout(r, 1500)); // que carguen imágenes y fórmulas
      const c = M.miniatura(q), b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); ponerFoto(p.id, 0, URL.createObjectURL(b));
      if (mia || p.enlace === 'editar') A.mandarMini(p.id, clave, q);
    } catch (_) {} finally { pidiendo.delete(p.id); if (NUBE.enInicio) setTimeout(pintar, 50); }
  })();
}
// Las que están en este dispositivo se dibujan directamente, siempre al día.
let tRe = 0;
function dibujar(paginas) {
  const p = paginas[0], c = M.miniatura(p);
  if (p.items.some((i) => i.t === 'image' || i.t === 'math') && !tRe) tRe = setTimeout(() => { if (NUBE.enInicio) pintar(); setTimeout(() => { tRe = 0; }, 3000); }, 900);
  return c;
}

/* ---------- Pantalla ---------- */
const sinTildes = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function ordenadas(l) {
  const f = sinTildes(filtro.trim());
  return l.filter((p) => !f || sinTildes(p.nombre + ' ' + (p.autor || '')).includes(f))
    .sort((a, b) => (orden === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }) : (b[orden] || 0) - (a[orden] || 0)));
}
function tarjeta({ id, nombre, datos, marca, dibujo, abrir, opciones, on }) {
  const n = renombrando === id
    ? campo({ clase: 'nv-in in-nombre', value: nombre, maxLength: 80, 'aria-label': 'Nombre de la pizarra', onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape') { e.preventDefault(); e.target.value = nombre; e.target.blur(); } }, onblur: (e) => guardarNombre(id, nombre, e.target.value.trim()) })
    : el('b', { title: nombre }, nombre);
  return el('article', { clase: 'in-carta' + (on ? ' on' : ''), 'data-id': id },
    el('button', { clase: 'in-mini', 'aria-label': 'Abrir ' + nombre, onclick: abrir }, dibujo || el('span', { clase: 'in-vacia', icono: 'pencil' }), marca ? el('span', { clase: 'in-marca' }, marca) : null),
    el('div', { clase: 'in-pie' }, el('div', { clase: 'tx' }, n, el('small', {}, datos)),
      el('button', { clase: 'ib', title: 'Opciones', 'aria-label': 'Opciones de ' + nombre, 'aria-haspopup': 'menu', icono: 'dots', onclick: (e) => abrirMenu(e.currentTarget, opciones) })));
}
async function guardarNombre(id, antes, v) {
  if (renombrando !== id) return; renombrando = '';
  if (v && v !== antes) try { await A.editarFicha(id, { nombre: v }); } catch (e) { A.fallo(e); }
  pintar();
}
const paginas = (n) => (n > 1 ? `${n} páginas` : '');
function deCuenta(p, mia) {
  const N = A.abierta, on = !!N && N.id === p.id, f = fotos.get(p.id);
  if (!on) pedirFoto(p, mia);
  return tarjeta({
    id: p.id, nombre: p.nombre, on, datos: [mia ? '' : `de ${p.autor}`, A.hace(p.mod), paginas(p.paginas)].filter(Boolean).join(' · '),
    marca: p.gente && !(on && p.gente === 1) ? `${p.gente} dentro` : mia && p.enlace ? 'Compartida' : on ? 'Abierta' : '',
    dibujo: on && N.listo ? dibujar(M.doc.pages) : f ? el('img', { src: f.url, alt: '', draggable: false }) : null,
    abrir: () => entrar(p, mia), opciones: () => (mia ? opcionesMia(p) : opcionesAjena(p))
  });
}
function entrar(p, mia) {
  A.abrir(p.id, mia ? '' : p.clave);
  if (A.abierta && A.abierta.id === p.id) { if (mia) A.abierta.rol = 'dueno'; cerrarInicio(true); }
}
function deAqui(pags) {
  return tarjeta({
    id: 'aqui', nombre: 'Pizarra de este dispositivo', datos: [NUBE.conCuenta() ? 'Ábrela para guardarla en tu cuenta' : 'Guardada solo aquí', paginas(pags.length)].filter(Boolean).join(' · '), marca: '', dibujo: dibujar(pags),
    abrir: () => { if (A.abierta && A.soltar(true) === false) return; cerrarInicio(true); },
    opciones: () => [exportarComo('Mi Pizarra', async () => pags, pags.length), ['save', 'Guardar en mi cuenta', async () => { if (A.abierta && A.soltar(true) === false) return; cerrarInicio(true); await NUBE.guardarEnCuenta(false); }]]
  });
}
function suelta(N) { // la que está abierta por un enlace y no aparece en la lista
  return tarjeta({ id: N.id, nombre: N.nombre || 'Pizarra compartida', datos: 'Abierta con un enlace', on: true, marca: 'Abierta', dibujo: N.listo ? dibujar(M.doc.pages) : null, abrir: () => cerrarInicio(true), opciones: () => [['open', 'Abrir', () => { cerrarInicio(true); }], ['share', 'Copiar enlace', () => { A.copiar(N); }], exportarComo(N.nombre || 'Pizarra compartida', async () => M.doc.pages, M.doc.pages.length)] });
}
async function nueva(e) {
  if (!NUBE.conCuenta()) {
    if (A.abierta || M.doc.pages.length > 1 || M.doc.pages[0].items.length) { M.newDoc(); if (M.doc.pages.length > 1 || M.doc.pages[0].items.length) return; }
    cerrarInicio(true); return;
  }
  const b = e.currentTarget, antes = A.abierta;
  await A.ocupando(b, () => NUBE.nueva()); if (A.abierta && A.abierta !== antes) cerrarInicio(true);
}

function pintar() {
  if (!NUBE.enInicio || renombrando && cuerpo.querySelector('.in-nombre')) return;
  const yo = A.yo, con = NUBE.conCuenta(), l = con ? A.lista : null, pags = local(), hayLocal = pags.some((p) => p.items.length);
  cuenta.replaceChildren(el('button', { clase: 'ib', title: 'Más opciones', 'aria-label': 'Más opciones', 'aria-haspopup': 'menu', icono: 'menu', onclick: (e) => abrirMenu(e.currentTarget, opcionesApp) }), con
    ? el('button', { clase: 'nv-av yo', title: 'Mi cuenta', 'aria-label': 'Mi cuenta', onclick: () => NUBE.abrirPanel('cuenta') }, A.inicial(yo ? yo.nombre : '·'))
    : boton('Entrar', () => NUBE.abrirPanel(), 'pri chico'));
  const total = l ? l.mias.length + l.compartidas.length : 0;
  buscador.hidden = !total;
  const act = document.activeElement, tenia = act && cuerpo.contains(act) ? (act.closest('[data-id]') || {}).dataset?.id : '', clase = tenia && act.classList[0], y = cuerpo.scrollTop;
  const sel = el('select', { clase: 'in-orden', 'aria-label': 'Ordenar', onchange: () => { orden = sel.value; A.poner(K_ORDEN, orden); pintar(); } }, ORDENES.map(([v, t]) => el('option', { value: v, selected: v === orden }, t)));
  const nuevo = [el('div', { clase: 'in-titulo' }, el('h1', {}, 'Mis pizarras'), total > 1 ? sel : null, boton('Nueva pizarra', nueva, 'pri', 'plus'))];
  if (!con) nuevo.push(el('section', { clase: 'in-aviso' }, el('div', {}, el('strong', {}, 'Guarda tus pizarras en tu cuenta'), el('p', {}, 'Las abres desde cualquier dispositivo, se guardan solas y puedes compartirlas para trabajar en vivo. Es gratis.')), boton('Entrar o crear cuenta', () => NUBE.abrirPanel(), 'pri')));
  else if (A.error) nuevo.push(el('section', { clase: 'in-aviso' }, el('p', {}, l ? 'Sin conexión: esta es la última lista conocida.' : A.error), boton('Reintentar', () => A.cargarTodo())));
  const mias = l ? ordenadas(l.mias) : [], otras = l ? ordenadas(l.compartidas) : [], reja = (h) => el('div', { clase: 'in-reja' }, h);
  if (con && !l) { if (!A.error) nuevo.push(reja([0, 1, 2, 3].map(() => el('div', { clase: 'in-carta espera' }, el('div', { clase: 'in-mini' }))))); }
  else {
    const N = A.abierta, falta = N && !filtro && !(l && [...l.mias, ...l.compartidas].some((p) => p.id === N.id));
    const cartas = [falta ? suelta(N) : null, hayLocal && !filtro ? deAqui(pags) : null, ...mias.map((p) => deCuenta(p, true))].filter(Boolean);
    if (cartas.length) nuevo.push(reja(cartas));
    else if (filtro) { if (!otras.length) nuevo.push(el('p', { clase: 'in-nada' }, `Ninguna pizarra coincide con «${filtro.trim()}».`)); }
    else if (con || !hayLocal) nuevo.push(el('div', { clase: 'in-nada' }, el('span', { clase: 'i', icono: 'pencil' }), el('p', {}, 'Todavía no tienes pizarras. Crea la primera y se guardará sola.')));
    if (otras.length) nuevo.push(el('h2', {}, 'Compartidas conmigo'), reja(otras.map((p) => deCuenta(p, false))));
  }
  cuerpo.replaceChildren(...nuevo); cuerpo.scrollTop = y;
  if (tenia) { const n = [...cuerpo.querySelectorAll('[data-id]')].find((c) => c.dataset.id === tenia), b = n && n.querySelector('.' + clase); if (b) b.focus({ preventScroll: true }); }
  if (renombrando) { const i = cuerpo.querySelector('.in-nombre'); if (i) { i.focus(); i.select(); } else renombrando = ''; }
}

/* ---------- Opciones de cada pizarra ---------- */
let ancla = null;
function cerrarMenu(volver) { menu.classList.remove('show'); if (volver && ancla && ancla.isConnected) ancla.focus(); ancla = null; }
function ubicar(r) {
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
  menu.style.top = Math.max(8, r.bottom + 6 + h > innerHeight - 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
}
function abrirMenu(b, opciones) {
  if (ancla === b && menu.classList.contains('show')) { cerrarMenu(true); return; }
  const r = b.getBoundingClientRect(); ancla = b;
  llenar(opciones(), r);
}
function llenar(lista, r) {
  menu.replaceChildren(...lista.map((o) => { const x = el('button', { clase: 'item' + (o[3] ? ' danger' : ''), onclick: () => { if (o[2](r) !== 'sigue') cerrarMenu(); } }, el('span', {}, o[1])); x.insertAdjacentHTML('afterbegin', ico(o[0])); return x; }));
  ubicar(r); menu.classList.add('show'); menu.querySelector('button').focus({ preventScroll: true });
}
addEventListener('pointerdown', (e) => { if (menu.classList.contains('show') && !menu.contains(e.target) && !(ancla && ancla.contains(e.target))) cerrarMenu(); }, true);
cuerpo.addEventListener('scroll', () => cerrarMenu(), { passive: true }); addEventListener('resize', () => cerrarMenu());

const intentar = async (f, msg) => { try { await f(); if (msg) toast(msg); } catch (e) { A.fallo(e); } A.cargarTodo(); };
const copiarPizarra = (p, clave) => intentar(() => A.pedir('POST', `/api/pizarras/${p.id}/copiar`, null, { clave }), 'Copia lista ✓');
const opcionesMia = (p) => [
  ['open', 'Abrir', () => entrar(p, true)],
  ['pencil', 'Cambiar nombre', () => { renombrando = p.id; cerrarMenu(); pintar(); }],
  ['users', 'Compartir…', (r) => { verCompartir(p, r); return 'sigue'; }],
  ['copy', 'Duplicar', () => { copiarPizarra(p, ''); }],
  exportarComo(p.nombre, paginasDe(p, ''), p.paginas),
  ['trash', 'Borrar', () => { if (confirm(`¿Borrar «${p.nombre}»? Se borra para todos y no se puede recuperar.`)) { if (A.abierta && A.abierta.id === p.id) A.soltar(true, true); intentar(() => A.pedir('DELETE', '/api/pizarras/' + p.id), 'Pizarra borrada'); } }, true]
];
const opcionesAjena = (p) => [
  ['open', 'Abrir', () => entrar(p, false)],
  ['copy', 'Guardar una copia', () => { copiarPizarra(p, p.clave); }],
  ['share', 'Copiar enlace', () => { A.copiar(p); }],
  exportarComo(p.nombre, paginasDe(p, p.clave), p.paginas),
  ['x2', 'Quitar de mi lista', () => { intentar(() => A.pedir('DELETE', '/api/compartidas/' + p.id)); }, true]
];
const opcionesApp = () => [
  ['open', 'Abrir archivo .pizarra…', () => { M.openFile(); }],
  ['pdf', 'Abrir PDF como pizarra nueva…', () => { M.abrirPDF(); }],
  ['sparkle', 'Novedades', () => { M.openHistory(); }],
  ['help', 'Atajos de teclado', () => { M.showHelp(); }],
  ['share', 'Recomendar Mi Pizarra', () => { M.shareApp(); }],
  ...(M.isStandalone() ? [] : [['install', 'Instalar Mi Pizarra como app', () => { M.installApp(); }]]),
  ['user', NUBE.conCuenta() ? 'Mi cuenta' : 'Entrar o crear cuenta', () => { NUBE.abrirPanel(NUBE.conCuenta() ? 'cuenta' : 'inicio'); }],
  ['info', 'Acerca de Mi Pizarra', () => { M.openAbout(); }]
];
function verCompartir(p, r) {
  const seg = el('div', { clase: 'seg nv-seg', role: 'group', 'aria-label': 'Quién puede entrar' });
  for (const [v, t] of [['', 'Solo yo'], ['ver', 'Pueden ver'], ['editar', 'Pueden escribir']]) seg.append(el('button', { clase: (p.enlace || '') === v ? 'on' : '', 'aria-pressed': String((p.enlace || '') === v), onclick: async () => {
    if ((p.enlace || '') === v) return;
    try { const f = await A.editarFicha(p.id, { enlace: v }); pintar(); if (menu.classList.contains('show')) verCompartir({ ...p, ...f }, r); } catch (e) { A.fallo(e); }
  } }, t));
  menu.replaceChildren(el('div', { clase: 'in-compartir nv' }, el('h4', {}, 'Quién puede entrar'), seg,
    el('p', { clase: 'note' }, !p.enlace ? 'Nadie más puede abrirla.' : p.enlace === 'ver' ? 'Quien tenga el enlace la ve en vivo, sin necesidad de cuenta.' : 'Quien tenga el enlace puede escribir contigo en vivo, sin necesidad de cuenta.'),
    p.enlace ? boton('Copiar enlace', () => A.copiar(p), 'pri', 'copy') : null));
  ubicar(r); menu.querySelector('.seg .on').focus({ preventScroll: true });
}

NUBE.arrancar();
})();
