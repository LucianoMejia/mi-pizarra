/* =====================================================================
   Mi Pizarra — inicio: todas las pizarras de la cuenta, las compartidas
   y la de este dispositivo, con miniatura; además las carpetas, la
   papelera y las versiones anteriores. Usa NUBE.api (nube.js).
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, ico, toast } = M, A = NUBE.api, { el, boton, campo } = A;
const $ = (s) => document.querySelector(s);
const ORDENES = [['mod', 'Recientes primero'], ['nombre', 'Por nombre'], ['creado', 'Por fecha de creación']];
const K_ORDEN = 'mi-pizarra-orden';
let orden = A.leer(K_ORDEN, 'mod'), filtro = '', renombrando = '', reloj = 0;
// Qué parte del inicio se ve: {} (todas), { carpeta }, { papelera }, { versiones: id } o { guia }. Vive en el historial, así que Atrás vuelve un nivel.

const lupa = campo({ type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar pizarras', oninput: () => { filtro = lupa.value; pintar(); } });
const buscador = el('label', { clase: 'in-buscar' }, el('span', { clase: 'i', icono: 'search' }), lupa);
const cuenta = el('div', { clase: 'in-cuenta' });
const cuerpo = el('main', { clase: 'in-cuerpo' });
const logo = el('div', { clase: 'in-logo' }, el('img', { src: $('link[rel=icon]').href, alt: '', width: 30, height: 30 }), el('span', {}, 'Mi Pizarra'));
const pantalla = el('div', { id: 'inicio', role: 'dialog', 'aria-label': 'Inicio', tabIndex: -1, hidden: true }, el('header', { clase: 'in-cab' }, logo, buscador, cuenta), cuerpo);
const menu = el('div', { id: 'inMenu', clase: 'pop' });
document.body.append(pantalla, menu);

/* ---------- Abrir y cerrar ---------- */
const DETRAS = ['inicio', 'inMenu', 'nubePanel', 'toast', 'modalBg', 'keysPanel', 'whatsNew', 'plantillas', 'guiaVer'];
function abrirInicio() {
  if (NUBE.enInicio) { pintar(); A.cargarTodo(); return; }
  M.commitEditor(); M.closePops(); M.closeHelp(); M.closeGraphPanel(); A.cerrarPanel(); M.autosave();
  NUBE.enInicio = true; document.body.classList.add('en-inicio'); pantalla.hidden = false;
  for (const n of document.body.children) if (!DETRAS.includes(n.id) && !n.classList.contains('wn')) n.inert = true;
  filtro = lupa.value = ''; renombrando = ''; donde = enHistorial(); cuerpo.scrollTop = 0; A.ponerHash(); pantalla.focus({ preventScroll: true });
  traerParte(); pintar(); A.cargarTodo();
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
let donde = {};
const enHistorial = () => (history.state && history.state.en) || {};
function ir(a) { history.pushState({ en: a }, '', location.href); llegar(); }
function llegar() {
  donde = enHistorial(); filtro = lupa.value = ''; renombrando = ''; cerrarMenu(); traerParte(); pintar();
  cuerpo.scrollTop = 0; pantalla.focus({ preventScroll: true });
}
addEventListener('popstate', () => {
  if (location.hash) return;
  if (history.state && history.state.pizarra) { if (NUBE.enInicio) cerrarInicio(); return; }
  if (!NUBE.enInicio) abrirInicio(); else llegar();
});
NUBE.verVersiones = (id) => { abrirInicio(); ir({ versiones: id }); };
const verGuia = () => { if (donde.guia && NUBE.enInicio) return; if (!NUBE.enInicio) abrirInicio(); ir({ guia: true }); };
NUBE.verGuia = verGuia; NUBE.abrirInicio = abrirInicio; NUBE.salirAlInicio = salirAlInicio; NUBE.cerrarInicio = cerrarInicio;
NUBE.alCambiar = () => { if (NUBE.enInicio) pintar(); };
for (const b of [$('#brand'), $('#btnInicio')]) { b.innerHTML = ico('home') + '<span>Inicio</span>'; b.onclick = salirAlInicio; }
document.addEventListener('visibilitychange', () => { if (NUBE.enInicio && document.visibilityState === 'visible') A.cargarTodo(); });
addEventListener('keydown', (e) => {
  if (!NUBE.enInicio || e.key !== 'Escape' || e.defaultPrevented) return;
  if (menu.classList.contains('show')) cerrarMenu(true); else if (renombrando) return; else if (history.state && history.state.en) history.back(); else cerrarInicio(true);
});

/* ---------- Pizarra de este dispositivo ---------- */
function local() {
  if (!A.abierta) return M.doc.pages; if (A.abierta.limpiarLocal) return []; // es la misma, ya camino a la cuenta
  try { return JSON.parse(localStorage.getItem('mi-pizarra-autosave')).pages.map((p) => ({ ...M.mkPage(), bg: p.bg, board: M.BOARDS[p.board] ? p.board : 'white', items: Array.isArray(p.items) ? p.items : [], notas: M.leerNotas(p.notas) })); } catch (_) { return []; }
}

// Páginas de una pizarra guardada, sin entrar en ella, con sus imágenes incluidas.
async function traer(p, clave, cuantas = Infinity, version = 0) {
  const { paginas } = await A.pedir('GET', `/api/pizarras/${p.id}/${version ? 'versiones/' + version : 'doc'}`, null, { clave }), bajadas = new Map();
  const l = paginas.slice(0, cuantas).map((q) => ({ ...M.mkPage(), bg: M.BGS.some((b) => b[0] === q.bg) ? q.bg : 'grid', board: M.BOARDS[q.board] ? q.board : 'white', ...A.repartir(q.items.map((e) => { const d = A.limpio(e.d); return d && d.t === 'nota' ? { ...d, id: e.id } : d; })) }));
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
function ponerFoto(id, v, url) { const a = fotos.get(id); if (a) URL.revokeObjectURL(a.url); fotos.set(id, { v, url }); pintar(); const g = galeria.querySelector(`[data-foto="${id}"] .in-mini`); if (g) g.replaceChildren(el('img', { src: url, alt: '' })); }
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
// Miniatura de una versión anterior: se dibuja aquí, y solo cuando se llega a ver.
const mirar = new IntersectionObserver((l) => { for (const x of l) if (x.isIntersecting) { mirar.unobserve(x.target); fotoVersion(+x.target.dataset.t); } }, { root: cuerpo, rootMargin: '200px' });
async function fotoVersion(t) {
  const p = { id: donde.versiones }, k = p.id + '@' + t; if (!p.id || fotos.has(k) || pidiendo.has(k)) return;
  if (pidiendo.size >= 4) { setTimeout(() => { if (NUBE.enInicio && donde.versiones === p.id) fotoVersion(t); }, 250); return; }
  pidiendo.add(k);
  try {
    const [q] = await traer(p, '', 1, t); if (!q) return;
    M.miniatura(q); if (q.items.some((i) => i.t === 'image' || i.t === 'math')) await new Promise((r) => setTimeout(r, 900));
    const b = await new Promise((r) => M.miniatura(q).toBlob(r, 'image/jpeg', 0.85)); ponerFoto(k, 0, URL.createObjectURL(b));
  } catch (_) {} finally { pidiendo.delete(k); }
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
function tarjeta({ id, nombre, datos, marca, dibujo, abrir, opciones, on, mover }) {
  const n = renombrando === id
    ? campo({ clase: 'nv-in in-nombre', value: nombre, maxLength: 80, 'aria-label': 'Nombre de la pizarra', onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape') { e.preventDefault(); e.target.value = nombre; e.target.blur(); } }, onblur: (e) => guardarNombre(id, nombre, e.target.value.trim()) })
    : el('b', { title: nombre }, nombre);
  const arrastre = mover && n.tagName === 'B' ? { draggable: true, ondragstart: (e) => { e.dataTransfer.setData(ARRASTRE, id); e.dataTransfer.effectAllowed = 'move'; pantalla.classList.add('arrastrando'); }, ondragend: () => pantalla.classList.remove('arrastrando') } : {};
  return el('article', { clase: 'in-carta' + (on ? ' on' : ''), 'data-id': id, ...arrastre },
    el('button', { clase: 'in-mini', 'aria-label': (abrir ? 'Abrir ' : 'Opciones de ') + nombre, onclick: abrir || ((e) => abrirMenu(e.currentTarget, opciones)) }, dibujo || el('span', { clase: 'in-vacia', icono: 'pencil' }), marca ? el('span', { clase: 'in-marca' }, marca) : null),
    el('div', { clase: 'in-pie' }, el('div', { clase: 'tx' }, n, el('small', {}, datos)),
      el('button', { clase: 'ib', title: 'Opciones', 'aria-label': 'Opciones de ' + nombre, 'aria-haspopup': 'menu', icono: 'dots', onclick: (e) => abrirMenu(e.currentTarget, opciones) })));
}
async function guardarNombre(id, antes, v) {
  if (renombrando !== id) return; renombrando = '';
  if (v && v !== antes) try { await A.editarFicha(id, { nombre: v }); } catch (e) { A.fallo(e); }
  pintar();
}
const ARRASTRE = 'application/x-mi-pizarra';
const paginas = (n) => (n > 1 ? `${n} páginas` : '');
function deCuenta(p, mia) {
  const N = A.abierta, on = !!N && N.id === p.id, f = fotos.get(p.id);
  if (!on) pedirFoto(p, mia);
  return tarjeta({
    id: p.id, nombre: p.nombre, on, mover: mia && hayCarpetas(), datos: [mia ? '' : `de ${p.autor}`, filtro.trim() && p.carpeta, A.hace(p.mod), paginas(p.paginas)].filter(Boolean).join(' · '),
    marca: p.gente && !(on && p.gente === 1) ? `${p.gente} dentro` : mia && p.enlace ? 'Compartida' : p.plantilla ? 'Plantilla' : on ? 'Abierta' : '',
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
async function nuevaCon(b, nombre, hacer) { // hacer: devuelve las páginas con que empieza
  let pags; try { pags = await hacer(); } catch (e) { A.fallo(e); return false; }
  if (!NUBE.enInicio) { M.ponerPaginas(pags); return true; }
  if (NUBE.conCuenta()) { if (!(await NUBE.nueva(nombre, donde.carpeta))) return false; } else if (A.abierta || M.doc.pages.length > 1 || M.doc.pages[0].items.length) { M.newDoc(); if (M.doc.pages.length > 1 || M.doc.pages[0].items.length) return false; }
  cerrarInicio(true); M.ponerPaginas(pags); return true;
}
/* Plantillas: desde el inicio crean una pizarra; dentro de una, agregan la página. */
const galeria = el('div', { id: 'plantillas', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Plantillas', hidden: true, onpointerdown: (e) => { if (e.target === galeria) cerrarGaleria(); } });
document.body.append(galeria);
let volverA = null;
function cerrarGaleria() { if (galeria.hidden) return; galeria.hidden = true; galeria.replaceChildren(); if (volverA && volverA.isConnected) volverA.focus({ preventScroll: true }); volverA = null; }
addEventListener('keydown', (e) => { if (galeria.hidden) return; if (e.key === 'Escape') { e.preventDefault(); cerrarGaleria(); } e.stopPropagation(); }, true);
function abrirGaleria() {
  M.commitEditor(); M.closePops(); cerrarMenu(); A.cerrarPanel(); volverA = document.activeElement;
  const usar = (nombre, hacer) => (e) => A.ocupando(e.currentTarget, async () => { if (await nuevaCon(e.currentTarget, nombre, hacer)) { volverA = null; cerrarGaleria(); } });
  const carta = (nombre, dibujo, f) => el('button', { clase: 'in-plantilla', onclick: f }, el('span', { clase: 'in-mini' }, dibujo || el('span', { clase: 'in-vacia', icono: 'pencil' })), el('b', {}, nombre));
  const mias = NUBE.conCuenta() && A.lista ? A.lista.mias.filter((p) => p.plantilla) : [];
  galeria.replaceChildren(el('div', { clase: 'in-galeria' }, el('header', {}, el('h2', {}, NUBE.enInicio ? 'Nueva pizarra con plantilla' : 'Agregar una página con plantilla'), el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar', icono: 'x2', onclick: cerrarGaleria })),
    el('div', { clase: 'in-gcuerpo' }, mias.length ? [el('h3', {}, 'Mis plantillas'), el('div', { clase: 'in-reja' }, mias.map((p) => { 
        const N = A.abierta, abierta = N && N.id === p.id && N.listo; if (!abierta) pedirFoto(p, true); const f = fotos.get(p.id);
        const c = carta(p.nombre, abierta ? dibujar(M.doc.pages) : f && el('img', { src: f.url, alt: '' }), usar(p.nombre, () => traer(p, ''))); c.dataset.foto = p.id; return c;
      })), el('h3', {}, 'De Mi Pizarra')] : null,
      el('div', { clase: 'in-reja' }, NUBE.PLANTILLAS.map((t) => carta(t.nombre, M.miniatura(t.hacer()[0]), usar(t.nombre, async () => t.hacer())))),
      NUBE.conCuenta() && hayCarpetas() && !mias.length ? el('p', { clase: 'in-nota' }, 'Para tener las tuyas, en el inicio toca los tres puntos de una pizarra y elige «Usar como plantilla».') : null)));
  galeria.hidden = false; galeria.querySelector('.in-plantilla').focus({ preventScroll: true });
}
NUBE.plantillas = abrirGaleria;
async function nueva(e) {
  if (!NUBE.conCuenta()) {
    if (A.abierta || M.doc.pages.length > 1 || M.doc.pages[0].items.length) { M.newDoc(); if (M.doc.pages.length > 1 || M.doc.pages[0].items.length) return; }
    cerrarInicio(true); return;
  }
  const b = e.currentTarget, antes = A.abierta;
  await A.ocupando(b, () => NUBE.nueva(undefined, donde.carpeta)); if (A.abierta && A.abierta !== antes) cerrarInicio(true);
}

function pintar() {
  if (!NUBE.enInicio || renombrando && cuerpo.querySelector('.in-nombre')) return;
  const yo = A.yo, con = NUBE.conCuenta(), l = con ? A.lista : null, pags = local(), hayLocal = pags.some((p) => p.items.length);
  cuenta.replaceChildren(el('button', { clase: 'ib', title: 'Más opciones', 'aria-label': 'Más opciones', 'aria-haspopup': 'menu', icono: 'menu', onclick: (e) => abrirMenu(e.currentTarget, opcionesApp) }), con
    ? el('button', { clase: 'nv-av yo', title: 'Mi cuenta', 'aria-label': 'Mi cuenta', onclick: () => NUBE.abrirPanel('cuenta') }, A.inicial(yo ? yo.nombre : '·'))
    : boton('Entrar', () => NUBE.abrirPanel(), 'pri chico'));
  const total = l ? l.mias.length + l.compartidas.length : 0;
  if (donde.carpeta && l && !(l.carpetas || []).includes(donde.carpeta)) donde = {}; // la borraron o le cambiaron el nombre
  if (!con && (donde.carpeta || donde.papelera || donde.versiones)) donde = {};
  buscador.hidden = !total || !!(donde.papelera || donde.versiones || donde.guia);
  const act = document.activeElement, tenia = act && cuerpo.contains(act) ? (act.closest('[data-id]') || {}).dataset?.id : '', clase = tenia && act.classList[0], y = cuerpo.scrollTop;
  const sel = el('select', { clase: 'in-orden', 'aria-label': 'Ordenar', onchange: () => { orden = sel.value; A.poner(K_ORDEN, orden); pintar(); } }, ORDENES.map(([v, t]) => el('option', { value: v, selected: v === orden }, t)));
  const atras = () => el('button', { clase: 'ib in-atras', title: 'Volver', 'aria-label': 'Volver', icono: 'left', onclick: volver });
  const nuevo = donde.guia ? [el('div', { clase: 'in-titulo' }, atras(), el('h1', {}, 'Todo lo que puedes hacer')), NUBE.guiaPagina()] : donde.papelera ? verPapelera(atras()) : donde.versiones ? verVersiones(atras()) : [el('div', { clase: 'in-titulo' }, donde.carpeta ? atras() : null, el('h1', {}, donde.carpeta || 'Mis pizarras'),
    donde.carpeta ? el('button', { clase: 'ib', title: 'Opciones de la carpeta', 'aria-label': 'Opciones de la carpeta', 'aria-haspopup': 'menu', icono: 'dots', onclick: (e) => abrirMenu(e.currentTarget, opcionesCarpeta) }) : null, total > 1 ? sel : null, boton('Plantillas', abrirGaleria, '', 'tools'), boton('Nueva pizarra', nueva, 'pri', 'plus'))];
  if (donde.guia) { /* no depende de la cuenta */ }
  else if (!con) nuevo.push(el('section', { clase: 'in-aviso' }, el('div', {}, el('strong', {}, 'Guarda tus pizarras en tu cuenta'), el('p', {}, 'Las abres desde cualquier dispositivo, se guardan solas y puedes compartirlas para trabajar en vivo. Es gratis.')), boton('Entrar o crear cuenta', () => NUBE.abrirPanel(), 'pri')));
  else if (A.error) nuevo.push(el('section', { clase: 'in-aviso' }, el('p', {}, l ? 'Sin conexión: esta es la última lista conocida.' : A.error), boton('Reintentar', () => A.cargarTodo())));
  const busca = !!filtro.trim(), aparte = donde.papelera || donde.versiones || donde.guia;
  const mias = l ? ordenadas(l.mias).filter((p) => busca || (p.carpeta || '') === (donde.carpeta || '')) : [], otras = l && (busca || !donde.carpeta) ? ordenadas(l.compartidas) : [], reja = (h) => el('div', { clase: 'in-reja' }, h);
  if (aparte) { /* ya está armado */ }
  else if (con && !l) { if (!A.error) nuevo.push(reja([0, 1, 2, 3].map(() => el('div', { clase: 'in-carta espera' }, el('div', { clase: 'in-mini' }))))); }
  else {
    if (l && !busca && !donde.carpeta && hayCarpetas() && (l.carpetas.length || l.mias.length > 1)) nuevo.push(verCarpetas(l));
    const N = A.abierta, falta = N && !filtro && !donde.carpeta && !(l && [...l.mias, ...l.compartidas].some((p) => p.id === N.id));
    const cartas = [falta ? suelta(N) : null, hayLocal && !filtro && !donde.carpeta ? deAqui(pags) : null, ...mias.map((p) => deCuenta(p, true))].filter(Boolean);
    if (cartas.length) nuevo.push(reja(cartas));
    else if (filtro) { if (!otras.length) nuevo.push(el('p', { clase: 'in-nada' }, `Ninguna pizarra coincide con «${filtro.trim()}».`)); }
    else if (donde.carpeta) nuevo.push(el('div', { clase: 'in-nada' }, el('span', { clase: 'i', icono: 'open' }), el('p', {}, 'Esta carpeta está vacía. Crea aquí una pizarra o trae otra con «Mover a una carpeta…».')));
    else if (l && l.mias.length) nuevo.push(el('p', { clase: 'in-nada' }, 'Todas tus pizarras están en carpetas.'));
    else if (con || !hayLocal) nuevo.push(el('div', { clase: 'in-nada' }, el('span', { clase: 'i', icono: 'pencil' }), el('p', {}, 'Todavía no tienes pizarras. Crea la primera y se guardará sola.')));
    if (otras.length) nuevo.push(el('h2', {}, 'Compartidas conmigo'), reja(otras.map((p) => deCuenta(p, false))));
    if (l && l.papelera && !busca && !donde.carpeta) nuevo.push(el('button', { clase: 'nv-link in-aPapelera', onclick: () => ir({ papelera: true }) }, `Papelera (${l.papelera})`));
    if (!busca && !donde.carpeta) nuevo.push(NUBE.guiaPortada(verGuia));
    if (!aparte) nuevo.push(el('footer', { clase: 'in-info' }, A.aPagina('acerca.html', 'Qué es Mi Pizarra'), A.aPagina('privacidad.html', 'Privacidad'), A.aPagina('terminos.html', 'Términos')));
  }
  mirar.disconnect(); cuerpo.replaceChildren(...nuevo); cuerpo.scrollTop = y;
  if (donde.versiones) for (const n of cuerpo.querySelectorAll('[data-t]')) if (!fotos.has(donde.versiones + '@' + n.dataset.t)) mirar.observe(n);
  if (tenia) { const n = [...cuerpo.querySelectorAll('[data-id]')].find((c) => c.dataset.id === tenia), b = n && n.querySelector('.' + clase); if (b) b.focus({ preventScroll: true }); }
  if (renombrando) { const i = cuerpo.querySelector('.in-nombre'); if (i) { i.focus(); i.select(); } else renombrando = ''; }
}

/* ---------- Carpetas, papelera y versiones anteriores ---------- */
const hayCarpetas = () => !!(A.lista && A.lista.carpetas); // un servidor anterior no las tiene
const volver = () => { if (history.state && history.state.en) history.back(); else { donde = {}; pintar(); } };
const cuantas = (n) => (n === 1 ? '1 pizarra' : `${n || 'Sin'} pizarras`);
function verCarpetas(l) {
  return el('div', { clase: 'in-carpetas' }, [...l.carpetas].sort((a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' })).map((c) => {
    const n = el('button', { clase: 'in-carpeta', title: c, onclick: () => ir({ carpeta: c }) }, el('span', { clase: 'i', icono: 'open' }), el('span', { clase: 'tx' }, el('b', {}, c), el('small', {}, cuantas(l.mias.filter((p) => p.carpeta === c).length))));
    n.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes(ARRASTRE)) { e.preventDefault(); n.classList.add('sobre'); } });
    n.addEventListener('dragleave', () => n.classList.remove('sobre'));
    n.addEventListener('drop', (e) => { const id = e.dataTransfer.getData(ARRASTRE); if (!id) return; e.preventDefault(); e.stopPropagation(); mover(id, c); });
    return n;
  }), el('button', { clase: 'in-carpeta mas', onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); ancla = e.currentTarget; nuevaCarpeta(r); } }, el('span', { clase: 'i', icono: 'plus' }), el('span', { clase: 'tx' }, el('b', {}, 'Nueva carpeta'))));
}
const mover = (id, c) => intentar(() => A.editarFicha(id, { carpeta: c }), c ? `Movida a «${c}»` : 'Ya no está en una carpeta');
// Un nombre, en el mismo menú: para crear una carpeta o cambiarle el nombre.
function pedirNombre(r, titulo, valor, accion, f) {
  const i = campo({ value: valor, maxLength: 40, placeholder: 'Física, 10.º B, Planeación…', 'aria-label': titulo });
  menu.replaceChildren(el('form', { clase: 'in-compartir nv', onsubmit: (e) => { e.preventDefault(); const v = i.value.trim(); if (v) A.ocupando(menu.querySelector('[type=submit]'), async () => { await f(v); cerrarMenu(); }); } },
    el('h4', {}, titulo), i, el('button', { clase: 'nv-btn pri ancho', type: 'submit' }, el('span', {}, accion))));
  ubicar(r); menu.classList.add('show'); i.focus({ preventScroll: true }); i.select(); return 'sigue';
}
const nuevaCarpeta = (r, luego) => pedirNombre(r, 'Nueva carpeta', '', 'Crear', async (v) => {
  const { nombre } = await A.pedir('POST', '/api/carpetas', { nombre: v }); A.ponerLista({ ...A.lista, carpetas: [...A.lista.carpetas, nombre] }); // se ve de una vez
  if (luego) await luego(nombre); pintar(); A.cargarTodo();
});
const moverA = (p) => ['open', 'Mover a una carpeta…', (r) => {
  llenar([...A.lista.carpetas.filter((c) => c !== p.carpeta).map((c) => ['open', c, () => { mover(p.id, c); }]), ...(p.carpeta ? [['x2', `Sacar de «${p.carpeta}»`, () => { mover(p.id, ''); }]] : []),
    ['plus', 'Nueva carpeta…', (q) => nuevaCarpeta(q, (c) => mover(p.id, c))]], r); return 'sigue';
}];
const opcionesCarpeta = () => [
  ['pencil', 'Cambiar nombre', (r) => pedirNombre(r, 'Nombre de la carpeta', donde.carpeta, 'Guardar', async (v) => {
    const antes = donde.carpeta; if (v === antes) return;
    const { nombre } = await A.pedir('PATCH', '/api/carpetas', { antes, nombre: v }), L = A.lista;
    A.ponerLista({ ...L, carpetas: L.carpetas.map((c) => (c === antes ? nombre : c)), mias: L.mias.map((p) => (p.carpeta === antes ? { ...p, carpeta: nombre } : p)) });
    donde = { carpeta: nombre }; history.replaceState({ en: donde }, '', location.href); pintar();
  })],
  ['trash', 'Borrar carpeta', () => { const c = donde.carpeta; if (confirm(`¿Borrar la carpeta «${c}»? Sus pizarras no se borran: vuelven a «Mis pizarras».`)) { volver(); intentar(() => A.pedir('DELETE', '/api/carpetas?nombre=' + encodeURIComponent(c)), 'Carpeta borrada'); } }, true]
];

let parte = null; // lo que se está viendo en la papelera o en las versiones: { de, lista, error }
async function traerParte() {
  const d = donde; if (!d.papelera && !d.versiones) { parte = null; return; }
  const esta = (parte = parte && parte.de === (d.versiones || 'papelera') ? parte : { de: d.versiones || 'papelera', lista: null });
  try { const j = await A.pedir('GET', d.papelera ? '/api/papelera' : `/api/pizarras/${d.versiones}/versiones`); esta.lista = d.papelera ? j.pizarras : j.versiones; esta.error = ''; } catch (e) { esta.error = e.message || 'Algo salió mal'; }
  if (parte === esta) pintar();
}
const cargandoParte = () => (parte && parte.error ? el('section', { clase: 'in-aviso' }, el('p', {}, parte.error), boton('Reintentar', traerParte)) : el('div', { clase: 'in-reja' }, [0, 1, 2].map(() => el('div', { clase: 'in-carta espera' }, el('div', { clase: 'in-mini' })))));
function verPapelera(atras) {
  const l = parte && parte.lista, hacer = (f, msg) => { intentar(f, msg).then(traerParte); };
  const faltan = (p) => { const d = Math.ceil((p.hasta - Date.now()) / 864e5); return d > 1 ? `Se borra en ${d} días` : 'Se borra hoy'; };
  return [el('div', { clase: 'in-titulo' }, atras, el('h1', {}, 'Papelera'), l && l.length ? boton('Vaciar', () => { if (confirm(`¿Borrar para siempre ${l.length === 1 ? 'la pizarra' : `las ${l.length} pizarras`} de la papelera? Esto no se puede deshacer.`)) hacer(() => A.pedir('DELETE', '/api/papelera'), 'Papelera vacía'); }, 'peligro', 'trash') : null),
    el('p', { clase: 'in-nota' }, 'Lo que borras se queda aquí 30 días, por si lo necesitas de vuelta. Mientras tanto, nadie más puede abrirlo.'),
    !l ? cargandoParte() : !l.length ? el('div', { clase: 'in-nada' }, el('span', { clase: 'i', icono: 'trash' }), el('p', {}, 'La papelera está vacía.')) : el('div', { clase: 'in-reja apagada' }, l.map((p) => {
      if (p.mini) pedirFoto(p, true); const f = fotos.get(p.id);
      return tarjeta({ id: p.id, nombre: p.nombre, datos: [faltan(p), paginas(p.paginas)].filter(Boolean).join(' · '), dibujo: f ? el('img', { src: f.url, alt: '', draggable: false }) : null, opciones: () => [
        ['undo', 'Recuperar', () => { hacer(() => A.pedir('POST', `/api/papelera/${p.id}/recuperar`), 'Recuperada ✓'); }],
        ['trash', 'Borrar para siempre', () => { if (confirm(`¿Borrar «${p.nombre}» para siempre? Esto no se puede deshacer.`)) hacer(() => A.pedir('DELETE', '/api/papelera/' + p.id), 'Borrada para siempre'); }, true]
      ] });
    }))];
}
const cuando = (t) => {
  const d = new Date(t), h = d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }), dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return (dias === 0 ? 'Hoy' : dias === 1 ? 'Ayer' : d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' })) + ', ' + h;
};
function verVersiones(atras) {
  const p = A.lista && A.lista.mias.find((x) => x.id === donde.versiones), l = parte && parte.lista, nombre = p ? p.nombre : 'esta pizarra';
  return [el('div', { clase: 'in-titulo' }, atras, el('h1', {}, p ? `Versiones de «${p.nombre}»` : 'Versiones anteriores')),
    el('p', { clase: 'in-nota' }, 'Mientras escribes se guarda una copia cada 10 minutos, y también justo antes de un borrado grande. Se conservan hasta 60 días.'),
    !l ? cargandoParte() : !l.length ? el('div', { clase: 'in-nada' }, el('span', { clase: 'i', icono: 'historial' }), el('p', {}, 'Todavía no hay versiones anteriores. Aparecerán a medida que la cambies.')) : el('div', { clase: 'in-reja' }, l.map((v) => {
      const f = fotos.get(donde.versiones + '@' + v.t), id = donde.versiones;
      const c = tarjeta({ id: 'v' + v.t, nombre: cuando(v.t), datos: [paginas(v.paginas), v.elementos === 1 ? '1 elemento' : `${v.elementos} elementos`].filter(Boolean).join(' · '), dibujo: f ? el('img', { src: f.url, alt: '', draggable: false }) : null, opciones: () => [
        ['undo', 'Volver a esta versión', () => { volverAVersion(p || { id }, v); }],
        ['copy', 'Abrirla como una copia', () => { intentar(async () => { const n = await A.pedir('POST', `/api/pizarras/${id}/versiones/${v.t}/copiar`); entrar(n, true); }); }],
        exportarComo(nombre, () => traer({ id }, '', Infinity, v.t), v.paginas)
      ] });
      c.dataset.t = v.t; return c;
    }))];
}
async function volverAVersion(p, v) {
  if (p.gente > (A.abierta && A.abierta.id === p.id ? 1 : 0) && !confirm('Hay otras personas en esta pizarra: también verán el cambio. ¿Seguir?')) return;
  try {
    await A.pedir('POST', `/api/pizarras/${p.id}/versiones/${v.t}/restaurar`);
    toast('Listo. Lo que había quedó guardado como otra versión'); entrar(p, true); A.cargarTodo();
    const [q] = await traer(p, '', 1, v.t); if (q) { M.miniatura(q); setTimeout(() => A.mandarMini(p.id, '', q), 1200); }
  } catch (e) { A.fallo(e); }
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
async function borrar(p) {
  const papelera = hayCarpetas(), abierta = A.abierta && A.abierta.id === p.id;
  if (!papelera ? !confirm(`¿Borrar «${p.nombre}»? Se borra para todos y no se puede recuperar.`) : p.enlace && !confirm(`«${p.nombre}» está compartida: nadie más podrá abrirla. ¿Enviarla a la papelera?`)) return;
  if (abierta && A.soltar(true) === false) return;
  await intentar(() => A.pedir('DELETE', '/api/pizarras/' + p.id), papelera && (p.paginas || p.mini) ? 'Está en la papelera por 30 días' : 'Pizarra borrada');
}
const opcionesMia = (p) => [
  ['open', 'Abrir', () => entrar(p, true)],
  ['pencil', 'Cambiar nombre', () => { renombrando = p.id; cerrarMenu(); pintar(); }],
  ['users', 'Compartir…', (r) => { verCompartir(p, r); return 'sigue'; }],
  ['copy', 'Duplicar', () => { copiarPizarra(p, ''); }],
  exportarComo(p.nombre, paginasDe(p, ''), p.paginas),
  ...('plantilla' in p ? [['tools', p.plantilla ? 'Quitar de mis plantillas' : 'Usar como plantilla', () => { intentar(() => A.editarFicha(p.id, { plantilla: !p.plantilla }), p.plantilla ? 'Ya no es plantilla' : 'Lista: sale en «Plantillas»'); }]] : []),
  ...(hayCarpetas() ? [moverA(p), ['historial', 'Versiones anteriores', () => { ir({ versiones: p.id }); }]] : []),
  ['trash', 'Borrar', () => { borrar(p); }, true]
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
  ...(NUBE.conCuenta() && hayCarpetas() ? [['open', 'Nueva carpeta…', (r) => nuevaCarpeta(r)], ['trash', 'Papelera', () => { if (!donde.papelera) ir({ papelera: true }); }]] : []),
  ['help', 'Todo lo que puedes hacer', verGuia],
  ['sparkle', 'Novedades', () => { M.openHistory(); }],
  ['tools', 'Atajos de teclado', () => { M.showHelp(); }],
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
