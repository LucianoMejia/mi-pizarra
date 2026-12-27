/* =====================================================================
   Mi Pizarra — cuentas, pizarras guardadas, enlaces y trabajo en vivo.
   Habla con el servicio «pizarra» de Mis servicios (carpeta servidor/).

   Cómo se sincroniza: cada página y cada elemento tienen id y orden (z).
   Se compara la pizarra con la última versión enviada («sombra») y solo viaja
   lo que cambió. El servidor ordena los cambios; en el mismo elemento gana el
   último. Lo que no se alcanzó a enviar queda en la cola y sale al reconectar.
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, ico, toast, clamp, RELOJ } = M;
const $ = (s) => document.querySelector(s);
const APP = 'https://lucianomejia.github.io/mi-pizarra/';
// La dirección del túnel de Mis servicios puede cambiar; las páginas de las otras apps siempre publican la vigente.
const DONDE = ['https://lucianomejia.github.io/mis-pendientes/config.json', 'https://lucianomejia.github.io/mis-cuentas/config.json'];

const leer = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
const poner = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
const K_SESION = 'mi-pizarra-sesion', K_NUBE = 'mi-pizarra-nube', K_NOMBRE = 'mi-pizarra-invitado', K_IDA = 'mi-pizarra-entrar', K_LISTA = 'mi-pizarra-lista', K_QUIEN = 'mi-pizarra-quien';
const azar = (n) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const nid = () => azar(9);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Enlaces a las páginas de información; se abren aparte para no salir de la pizarra.
const aPagina = (u, txt) => el('a', { href: u, target: '_blank', rel: 'noopener' }, txt);

/* ---------- Servicio ---------- */
let base = '', cfg = null, buscando = null;
let token = leer(K_SESION), yo = null;

function buscarBase(otraVez) {
  if (base && !otraVez) return Promise.resolve(base);
  return (buscando ||= (async () => {
    for (const u of DONDE) {
      try {
        const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' });
        const api = new URL((await r.json()).api);
        if (api.protocol === 'https:' || api.hostname === 'localhost') return (base = api.origin + '/pizarra');
      } catch (_) {}
    }
    throw new Error('sin-servicio');
  })().finally(() => { buscando = null; }));
}

class ErrorApi extends Error { constructor(m, s) { super(m); this.status = s; } }
const SIN_RED = 'No hay conexión con el servicio. Revisa tu internet e inténtalo otra vez.';
async function pedir(met, ruta, cuerpo, op = {}) {
  const h = {};
  if (token && !op.sinSesion) h.Authorization = 'Bearer ' + token;
  if (op.clave) h['X-Clave'] = op.clave;
  if (cuerpo && !(cuerpo instanceof Blob)) { h['Content-Type'] = 'application/json'; cuerpo = JSON.stringify(cuerpo); }
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch((await buscarBase(i > 0)) + ruta, { method: met, headers: h, body: cuerpo }); break; }
    catch (_) { if (i) throw new ErrorApi(SIN_RED, 0); }
  }
  if (op.blob && r.ok) return r.blob();
  let j = null; try { j = await r.json(); } catch (_) {}
  if (!r.ok) {
    if (r.status === 401 && token && !op.sinSesion) cerrarSesionLocal();
    throw new ErrorApi((j && j.error) || (r.status >= 500 ? 'El servicio se está reiniciando. Inténtalo en unos segundos.' : 'No se pudo completar.'), r.status);
  }
  return j;
}
const fallo = (e) => toast(e instanceof ErrorApi ? e.message : 'Algo salió mal');

/* ---------- Sesión ---------- */
function abrirSesion(r) {
  if (r.token) { token = r.token; poner(K_SESION, token); }
  yo = r.yo; pintarBarra();
}
function cerrarSesionLocal() { token = null; yo = null; ponerLista(null); poner(K_SESION, null); pintarBarra(); }
async function cargarYo() {
  if (!token) return null;
  yo = await pedir('GET', '/api/yo'); pintarBarra(); return yo;
}

// «Entrar con…»: se va al proveedor y vuelve a esta misma página, que le pasa la respuesta al servicio.
async function irA(p, vincular) {
  if (location.origin + location.pathname !== cfg.retorno) { toast('Para entrar con ' + p.nombre + ' abre ' + cfg.retorno.replace('https://', '')); return; }
  const ida = { state: azar(18), nonce: azar(18), verifier: azar(36), p: p.id, vincular: !!vincular, hash: location.hash, tras: tras ? tras.id : null };
  const q = { client_id: p.cliente, redirect_uri: cfg.retorno, response_type: p.modo, scope: p.scope, state: ida.state };
  if (p.id === 'google' || p.id === 'microsoft') { q.nonce = ida.nonce; q.prompt = 'select_account'; }
  if (p.id === 'microsoft' || p.id === 'github') {
    q.code_challenge_method = 'S256';
    q.code_challenge = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ida.verifier))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } else ida.verifier = '';
  sessionStorage.setItem(K_IDA, JSON.stringify(ida));
  M.autosave();
  location.assign(p.url + '?' + new URLSearchParams(q));
}
// Devuelve true si la página se abrió volviendo de un proveedor.
async function volverDeProveedor() {
  const h = new URLSearchParams(location.hash.slice(1)), s = new URLSearchParams(location.search);
  const q = h.has('state') ? h : s;
  if (!q.has('state') || !(q.has('id_token') || q.has('code') || q.has('error'))) return false;
  let ida = null; try { ida = JSON.parse(sessionStorage.getItem(K_IDA)); } catch (_) {}
  sessionStorage.removeItem(K_IDA);
  history.replaceState(null, '', location.pathname + (ida ? ida.hash : ''));
  if (!ida || ida.state !== q.get('state')) { toast('No se pudo confirmar el inicio de sesión. Inténtalo otra vez.'); return true; }
  if (q.has('error')) { toast('Se canceló el inicio de sesión'); return true; }
  try {
    abrirSesion(await pedir('POST', '/api/auth/externo', { proveedor: ida.p, redirect: APP_AQUI(), id_token: q.get('id_token') || '', code: q.get('code') || '', nonce: ida.nonce, verifier: ida.verifier }, { sinSesion: !ida.vincular }));
    toast(ida.vincular ? 'Cuenta conectada ✓' : `Hola, ${yo.nombre}`);
    if (ida.tras && ACCIONES[ida.tras]) tras = ACCIONES[ida.tras];
    setTimeout(trasEntrar, 0);
  } catch (e) { fallo(e); }
  return true;
}
const APP_AQUI = () => location.origin + location.pathname;

/* ---------- Pizarra en la nube ---------- */
let N = null; // la pizarra abierta: { id, clave, nombre, rol, enlace, … }
let ws = null, vivo = false, reintento = 0, tReintento = 0, sucio = false, miK = 0;
let sombra = new Map(), cola = [], sig = 1, pend = new Map(), espera = [];
const refs = new Map(), subiendo = new Set(), bajando = new Set(), imagenes = new Map(); // dataURL → 'a:hash' | false
const gente = new Map(), vivas = new Map();
const clavePend = (o) => (o.o === 'i' || o.o === 'x' ? o.p + '/' + o.i : 'p:' + o.p);
const editable = () => N && N.rol !== 'ver';
const COLORES = ['#e03131', '#2f9e44', '#9c36b5', '#f08c00', '#0c8599', '#c2255c', '#5f3dc4', '#846358'];
const colorDe = (k) => COLORES[(k - 1) % COLORES.length];

/* Lo que llega de otras personas se revisa antes de usarlo. */
const TIPOS = { stroke: 0, poly: 0, line: 1, arrow: 1, rect: 1, ellipse: 1, triangle: 1, plane: 1, image: 1, text: 2, math: 2, nota: 3 };
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\)|[a-z]{3,20})$/i;
const NUMS = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'w', 'size', 'o', 'u', 'kx', 'ky', 'ox', 'oy', 'a'];
const num = (n) => typeof n === 'number' && isFinite(n);
function limpio(d) {
  if (!d || typeof d !== 'object' || !(d.t in TIPOS)) return null;
  const it = { ...d };
  for (const k of NUMS) if (k in it && !num(it[k])) delete it[k];
  if ('c' in it && !COLOR.test(it.c)) it.c = '#1d1d1f';
  const cual = TIPOS[it.t];
  if (cual === 0) { if (!Array.isArray(it.pts) || !it.pts.length || !it.pts.every((p) => Array.isArray(p) && num(p[0]) && num(p[1]))) return null; }
  else if (cual === 1) { if (!['x1', 'y1', 'x2', 'y2'].every((k) => num(it[k]))) return null; }
  else if (cual === 3) { // comentario (notas.js)
    if (!num(it.x) || !num(it.y)) return null;
    const n = { t: 'nota', x: it.x, y: it.y, s: String(it.s ?? '').slice(0, 2000), n: String(it.n ?? '').slice(0, 40), h: num(it.h) ? it.h : 0 }; if (typeof it.de === 'string') n.de = it.de; if (it.ok === true) n.ok = true; return n;
  }
  else if (!num(it.x) || !num(it.y) || !num(it.size)) return null;
  if (it.t === 'stroke' && !num(it.w)) return null;
  if (it.t === 'text') it.s = String(it.s ?? '');
  if (it.t === 'math') it.tex = String(it.tex ?? '').replace(/\\(href|class|cssId|style|data|require)\b/g, '');
  if (it.t === 'image' && !/^a:[0-9a-f]{64}$/.test(it.src)) return null;
  for (const k of ['ex', 'fx']) if (k in it) {
    if (!Array.isArray(it[k])) return null;
    it[k] = it[k].filter((r) => r && typeof r === 'object').map((r) => ({ ...r, e: String(r.e ?? ''), ...('c' in r ? { c: COLOR.test(r.c) ? r.c : '#1971c2' } : {}) }));
  }
  return it;
}

// Los comentarios viajan como un elemento más, pero en la página van aparte de lo dibujado.
const notasDe = (p) => (p.notas ||= []);
const todoDe = (p) => (notasDe(p).length ? [...p.items, ...p.notas] : p.items);
const repartir = (l) => ({ items: l.filter((i) => i && i.t !== 'nota'), notas: l.filter((i) => i && i.t === 'nota') });

/* Imágenes: viajan aparte, una sola vez, con su huella como nombre. */
async function aBlob(dataURL) { return (await fetch(dataURL)).blob(); }
function subirImagen(src) {
  if (subiendo.has(src) || subiendo.size >= 3 || !vivo) return;
  subiendo.add(src); const esta = N;
  (async () => {
    try {
      const b = await aBlob(src), h = hex(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()));
      await pedir('PUT', `/api/pizarras/${esta.id}/archivos/${h}`, b, { clave: esta.clave });
      if (N === esta) { refs.set(src, 'a:' + h); imagenes.set('a:' + h, src); }
    } catch (e) { if (e.status >= 400 && e.status < 500 || e.status === 507) { if (N === esta) refs.set(src, false); toast(e.status === 507 ? e.message : 'Una imagen no se pudo guardar en tu cuenta'); } else await new Promise((r) => setTimeout(r, 3000)); }
    finally { subiendo.delete(src); if (N === esta) sucio = true; }
  })();
}
function resolverImagenes() {
  if (!N) return;
  for (const p of M.doc.pages) for (const it of p.items) {
    if (it.t !== 'image' || !String(it.src).startsWith('a:')) continue;
    const ya = imagenes.get(it.src);
    if (ya) { it.src = ya; M.repintar(); continue; }
    if (bajando.has(it.src) || !vivo) continue;
    const ref = it.src, esta = N; bajando.add(ref);
    pedir('GET', `/api/pizarras/${esta.id}/archivos/${ref.slice(2)}`, null, { clave: esta.clave, blob: true })
      .then((b) => new Promise((ok, mal) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = mal; f.readAsDataURL(b); }))
      .then((src) => { if (N === esta) { imagenes.set(ref, src); refs.set(src, ref); } })
      .catch(() => new Promise((r) => setTimeout(r, 5000)))
      .finally(() => { bajando.delete(ref); if (N === esta) resolverImagenes(); });
  }
}
// Forma en que viaja un elemento (sin id ni orden). null = todavía no se puede enviar.
function cable(it) {
  const { id, z, ...d } = it;
  if (d.t === 'image' && !String(d.src).startsWith('a:')) {
    const r = refs.get(d.src);
    if (!r) { if (r === undefined) subirImagen(d.src); return null; }
    d.src = r;
  }
  return d;
}

// Orden y contenido tal como viajan: con esto se sabe si un elemento cambió. Sale de su ficha, así que revisar miles es rápido.
function sello(it) {
  if (it.t === 'image') { const d = cable(it); return d && JSON.stringify([it.z, d]); }
  const f = M.ficha(it); return (f.sello ||= `[${it.z},${f.datos}]`);
}

/* Orden: z crece a lo largo de la lista. Solo se renumera lo que se movió. */
const antes = (a, b) => a.z < b.z || (a.z === b.z && a.id < b.id);
function ordenar(l) {
  const vistos = new Set(); let bien = true;
  for (let i = 0; i < l.length; i++) {
    const e = l[i];
    if (!e.id || vistos.has(e.id)) e.id = nid();
    vistos.add(e.id);
    if (!num(e.z) || (i && !antes(l[i - 1], e))) bien = false;
  }
  if (bien) return;
  // Subsecuencia creciente más larga: esos conservan su z.
  const colas = [], prev = new Array(l.length).fill(-1);
  l.forEach((e, i) => {
    if (!num(e.z)) return;
    let a = 0, b = colas.length;
    while (a < b) { const m = (a + b) >> 1; if (antes(l[colas[m]], e)) a = m + 1; else b = m; }
    prev[i] = a ? colas[a - 1] : -1; colas[a] = i;
  });
  const fijos = new Set(); for (let i = colas.length ? colas[colas.length - 1] : -1; i >= 0; i = prev[i]) fijos.add(i);
  for (let i = 0; i < l.length;) {
    if (fijos.has(i)) { i++; continue; }
    let j = i; while (j < l.length && !fijos.has(j)) j++;
    const lo = i ? l[i - 1].z : null, hi = j < l.length ? l[j].z : null, n = j - i;
    for (let k = 0; k < n; k++) l[i + k].z = lo === null ? (hi === null ? k + 1 : hi - (n - k)) : hi === null ? Math.floor(lo) + 1 + k : lo + ((hi - lo) * (k + 1)) / (n + 1);
    i = j;
  }
  for (let i = 1; i < l.length; i++) if (!antes(l[i - 1], l[i])) { l.forEach((e, k) => { e.z = k + 1; }); return; } // sin espacio entre dos: se renumera todo
}

const firmaPag = (p) => JSON.stringify([p.bg, p.board, p.z]);
function comparar() {
  sucio = false;
  if (!editable() || M.edState) { if (M.edState) sucio = true; return; }
  const ops = [], fin = [], doc = M.doc;
  ordenar(doc.pages);
  const hay = new Set();
  for (const p of doc.pages) {
    hay.add(p.id); let s = sombra.get(p.id);
    if (!s) sombra.set(p.id, (s = { f: '', m: new Map() }));
    const f = firmaPag(p);
    if (s.f !== f) { s.f = f; ops.push({ o: 'p', p: p.id, z: p.z, bg: p.bg, board: p.board }); }
    ordenar(p.items); ordenar(notasDe(p));
    const vistos = new Set();
    for (const it of todoDe(p)) {
      vistos.add(it.id);
      const j = sello(it); if (!j) continue;
      if (s.m.get(it.id) !== j) { s.m.set(it.id, j); ops.push({ o: 'i', p: p.id, i: it.id, z: it.z, d: cable(it) }); }
    }
    for (const id of s.m.keys()) if (!vistos.has(id)) { s.m.delete(id); ops.push({ o: 'x', p: p.id, i: id, z: 0 }); }
  }
  for (const id of sombra.keys()) if (!hay.has(id)) { sombra.delete(id); fin.push({ o: 'q', p: id, z: 0 }); }
  ops.push(...fin);
  if (!ops.length) return;
  // Lo que esperaba turno en esos mismos elementos ya perdió: mi cambio es posterior.
  const mios = new Set(ops.map(clavePend)); espera = espera.filter((o) => !mios.has(clavePend(o)));
  let lote = [], peso = 0;
  const cerrar = () => { if (lote.length) encolar(lote); lote = []; peso = 0; };
  // La copia fija evita que un cambio posterior altere lo que está en la cola.
  for (const o of ops) { const t = JSON.stringify(o); if (peso + t.length > 400000 || lote.length > 400) cerrar(); lote.push(JSON.parse(t)); peso += t.length; }
  cerrar();
}
function encolar(ops) {
  const b = { n: sig++, ops }; cola.push(b);
  for (const o of ops) { const k = clavePend(o); pend.set(k, (pend.get(k) || 0) + 1); }
  if (vivo) enviar({ t: 'ops', ...b });
  pintarEstado();
}
function enviar(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

/* ---------- Recibir ---------- */
const MUTAN = ['move', 'resize', 'erase', 'gpan'];
function ocupado(o) {
  if (o.o === 'p') return false;
  if (M.act && MUTAN.includes(M.act.type)) return true;
  const mano = [M.edState && M.edState.id, M.gp.it && M.gp.it.id, M.mx.st && M.mx.st.item && M.mx.st.item.id];
  return o.o !== 'q' && !!o.i && mano.includes(o.i);
}
function recibir(ops) {
  if (sucio) comparar();
  vaciarEspera();
  for (const o of ops) {
    if (pend.has(clavePend(o)) && o.o !== 'q') continue; // el mío llega después al servidor y gana
    if (ocupado(o)) espera.push(o); else aplicar(o);
  }
  M.repintar(); M.updateHistoryUI(); resolverImagenes();
}
function vaciarEspera() {
  if (!espera.length) return;
  const l = espera; espera = [];
  for (const o of l) { if (pend.has(clavePend(o))) continue; if (ocupado(o)) espera.push(o); else aplicar(o); }
  M.repintar(); resolverImagenes();
}
// Cambios de otras personas, para que Deshacer no los toque (ver volverA en script.js).
function anotarAjeno(p, i, it) {
  (p.remotos ||= []).push({ t: ++RELOJ.t, i, j: it ? JSON.stringify(it) : '' });
  if (p.remotos.length > 4000) p.remotos.splice(0, 1000);
}
const fondo = (v) => (M.BGS.some((b) => b[0] === v) ? v : 'grid'), tablero = (v) => (M.BOARDS[v] ? v : 'white');
function aplicar(o, ajeno = true) {
  const doc = M.doc; let p = doc.pages.find((q) => q.id === o.p);
  if (o.o === 'p') {
    const aqui = M.P();
    if (!p) { p = M.mkPage(); p.id = o.p; doc.pages.push(p); }
    p.bg = fondo(o.bg); p.board = tablero(o.board); p.z = o.z;
    let s = sombra.get(p.id); if (!s) sombra.set(p.id, (s = { f: '', m: new Map() })); s.f = firmaPag(p);
    doc.pages.sort((a, b) => (antes(a, b) ? -1 : 1));
    M.cur = doc.pages.indexOf(aqui);
    if (p === aqui) { M.syncColorToBoard(); M.updateBgPop(); }
    M.updatePageUI(); return;
  }
  if (!p) return;
  if (o.o === 'q') {
    const i = doc.pages.indexOf(p), aqui = M.P(); sombra.delete(p.id);
    if (p === aqui) M.commitEditor();
    doc.pages.splice(i, 1);
    if (!doc.pages.length) doc.pages.push(M.mkPage());
    if (p === aqui) { M.cur = Math.min(i, doc.pages.length - 1); M.afterPageChange(); toast('Alguien quitó esta página'); }
    else { M.cur = doc.pages.indexOf(aqui); M.updatePageUI(); }
    return;
  }
  const s = sombra.get(p.id), nuevo = o.o === 'i' ? limpio(o.d) : null, nota = nuevo ? nuevo.t === 'nota' : notasDe(p).some((n) => n.id === o.i), l = nota ? notasDe(p) : p.items; let i = l.length - 1; while (i >= 0 && l[i].id !== o.i) i--;
  const viejo = l[i];
  if (viejo) l.splice(i, 1);
  if (nuevo) {
    nuevo.id = o.i; nuevo.z = o.z;
    let k = l.length; while (k && antes(nuevo, l[k - 1])) k--;
    l.splice(k, 0, nuevo);
    s.m.set(o.i, sello(nuevo));
  } else s.m.delete(o.i);
  if (nota) { NUBE.alCambiarNotas(); return; }
  if (viejo && M.S.sel.includes(viejo)) M.S.sel = nuevo ? M.S.sel.map((x) => (x === viejo ? nuevo : x)) : M.S.sel.filter((x) => x !== viejo);
  if (ajeno) anotarAjeno(p, o.i, nuevo);
}

function construir(paginas) { // documento desde lo que manda el servidor (o la copia de este dispositivo)
  sombra = new Map();
  return paginas.map((q) => {
    const p = M.mkPage(); p.id = q.id; p.z = q.z; p.bg = fondo(q.bg); p.board = tablero(q.board);
    const s = { f: firmaPag(p), m: new Map() }; sombra.set(p.id, s);
    for (const e of q.items) {
      const it = limpio(e.d);
      // Lo que no se entienda no se muestra, pero tampoco se borra del servidor.
      if (!it) { continue; }
      it.id = e.id; it.z = e.z; (it.t === 'nota' ? p.notas : p.items).push(it); s.m.set(e.id, sello(it));
    }
    return p;
  });
}
function ponerEstado(m) {
  const primera = !N.listo; miK = m.k; N.rol = m.rol; N.sinNotas = !m.notas;
  if (!primera && sucio) comparar();
  gente.clear(); for (const q of m.gente) gente.set(q.k, q);
  if (m.clase) ponerClase(m.clase);
  ultCur = ''; if (seguido && !gente.has(seguido)) dejarDeSeguir();
  vivas.clear(); espera = [];
  if (!m.paginas.length && N.rol !== 'ver') { // recién creada: sube lo que hay en pantalla
    sombra = new Map(); cola = []; pend.clear(); sucio = true; N.listo = true;
  } else {
    const viejo = M.doc, aqui = M.P(), porId = new Map(viejo.pages.map((p) => [p.id, p]));
    M.commitEditor(); if (M.gp.it && M.gp.page === aqui) M.closeGraphPanel(); if (!primera && sucio) comparar();
    const sombra0 = sombra, paginas = m.paginas.length ? construir(m.paginas) : [M.mkPage()];
    for (const p of paginas) {
      const v = porId.get(p.id); if (!v) continue;
      p.view = v.view; p.undo = v.undo; p.redo = v.redo; p.remotos = v.remotos || [];
      const a = sombra0.get(p.id), b = sombra.get(p.id); // lo que cambiaron otros mientras no había conexión
      if (a) {
        for (const it of p.items) if (a.m.get(it.id) !== b.m.get(it.id) && !pend.has(p.id + '/' + it.id)) anotarAjeno(p, it.id, it);
        for (const id of a.m.keys()) if (!b.m.has(id) && !pend.has(p.id + '/' + id)) anotarAjeno(p, id, null);
      }
      for (const it of v.items) if (it.t === 'image' && !String(it.src).startsWith('a:') && !refs.get(it.src)) p.items.push(it); // imagen que aún no sube
    }
    M.doc = { pages: paginas };
    const i = paginas.findIndex((p) => p.id === (primera && N.pagina || aqui.id)); M.cur = Math.max(0, i);
    for (const b of cola) for (const o of b.ops) aplicar(o, false); // lo mío que no alcanzó a llegar
    if (primera) for (const p of M.doc.pages) if (!p.view) encajar(p);
    N.listo = true; M.afterPageChange();
  }
  vivo = true; reintento = 0;
  for (const b of cola) enviar({ t: 'ops', ...b });
  aplicarRol(); resolverImagenes(); M.repintar(); pintarBarra(); pintarPanel();
  if (guiaba && NUBE.dirijo() && clase.guia !== miK) dirigir({ guiar: true }); // se cortó mientras dirigía
}
// Primera vez que se abre: que lo dibujado se vea completo en esta pantalla.
function encajar(p) {
  const l = p.items.filter((i) => i.t !== 'math'); if (!l.length) return;
  const b = M.unionBox(l); if (!b) return;
  const W = M.W(), H = M.H(), s = clamp(Math.min((W - 60) / Math.max(1, b[2] - b[0]), (H - 190) / Math.max(1, b[3] - b[1])), 0.15, 1);
  p.view = { x: Math.round(W / 2 - ((b[0] + b[2]) / 2) * s), y: Math.round(H / 2 - ((b[1] + b[3]) / 2) * s), s };
}
function aplicarRol() {
  const antesVer = NUBE.soloVer; NUBE.soloVer = !!N && N.rol === 'ver';
  document.body.classList.toggle('solo-ver', NUBE.soloVer);
  if (NUBE.soloVer) { M.commitEditor(); M.closeGraphPanel(); M.closePops(); M.setTool('hand'); } else if (antesVer) M.setTool('pen');
}

/* ---------- Conexión ---------- */
// Para que el dueño no tenga que volver a dar permiso si a un invitado se le corta la conexión.
function quienSoy() { let q = leer(K_QUIEN); if (!q) poner(K_QUIEN, (q = nid())); return q; }
async function conectar() {
  clearTimeout(tReintento); if (!N) return;
  const esta = N; pintarEstado();
  if (ws) { const w = ws; ws = null; w.onclose = null; w.close(); }
  let w;
  try { w = new WebSocket((await buscarBase(reintento > 1)).replace(/^http/, 'ws') + '/ws/' + esta.id); }
  catch (_) { if (N === esta) reintentar(); return; }
  if (N !== esta) { w.close(); return; }
  ws = w;
  w.onopen = () => w.send(JSON.stringify({ t: 'hola', token: token || '', clave: esta.clave || '', nombre: leer(K_NOMBRE, ''), quien: quienSoy() }));
  w.onmessage = (e) => { if (ws !== w || N !== esta) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; } const f = LLEGA[m.t]; if (f) f(m); };
  w.onclose = () => { if (ws !== w) return; ws = null; vivo = false; gente.clear(); vivas.clear(); NUBE.vivas = 0; M.repintar(); pintarBarra(); reintentar(); };
}
function reintentar() {
  if (!N) return;
  clearTimeout(tReintento); reintento++;
  tReintento = setTimeout(conectar, Math.min(30000, 500 * 1.7 ** Math.min(reintento, 8)) * (0.7 + Math.random() * 0.6));
  pintarEstado();
}
const yaMismo = () => { if (N && !vivo && document.visibilityState === 'visible') { reintento = Math.min(reintento, 2); conectar(); } };
addEventListener('online', yaMismo); document.addEventListener('visibilitychange', yaMismo);

let avisoLleno = false;
const LLEGA = {
  ficha(m) { N.nombre = m.nombre; N.enlace = m.enlace; if (m.clave) N.clave = m.clave; M.nombre(N.nombre); ponerHash(); },
  estado: ponerEstado,
  ops(m) { vivas.delete(m.k); contarVivas(); recibir(m.ops); },
  ok(m) {
    const i = cola.findIndex((b) => b.n === m.n);
    if (i >= 0) for (const o of cola.splice(i, 1)[0].ops) { const k = clavePend(o), n = pend.get(k) - 1; if (n > 0) pend.set(k, n); else pend.delete(k); }
    if (m.lleno && !avisoLleno) { avisoLleno = true; toast('Esta pizarra está casi llena: sigue en una nueva'); }
    if (N.limpiarLocal && !cola.length && !sucio && !subiendo.size) { N.limpiarLocal = false; poner('mi-pizarra-autosave', null); } // ya vive en la cuenta
    pintarEstado(); tGuardar(); programarMini();
  },
  entra(m) { gente.set(m.quien.k, m.quien); ultCur = ''; /* que quien llega sepa dónde estoy */ toast(`${m.quien.nombre} entró`); pintarBarra(); pintarPanel(true); },
  quien(m) {
    const q = gente.get(m.quien.k); if (!q) return;
    if (m.quien.mano && !q.mano && NUBE.dirijo()) toast(`✋ ${q.nombre} quiere escribir`);
    Object.assign(q, m.quien); pintarBarra(); if (NUBE.dirijo()) pintarPanel(); else pintarPanel(true);
  },
  clase(m) { ponerClase(m.clase); pintarBarra(); pintarPanel(); },
  sale(m) { if (seguido === m.k) dejarDeSeguir(); gente.delete(m.k); vivas.delete(m.k); contarVivas(); M.repintar(); pintarBarra(); pintarPanel(true); },
  rol(m) {
    const cambio = N.rol !== m.rol; N.rol = m.rol; if (m.rol !== 'ver') pedi = false; N.nombre = m.nombre; M.nombre(N.nombre);
    if (cambio) { aplicarRol(); toast(m.rol === 'ver' ? 'Ahora solo puedes ver esta pizarra' : 'Ahora puedes escribir en esta pizarra'); }
    pintarBarra(); pintarPanel();
  },
  cur(m) { const q = gente.get(m.k); if (!q || !num(m.x) || !num(m.y)) return; q.quieto = !!m.quieto; // aún no ha señalado nada: se sabe qué mira, pero no hay cursor que mostrar
    if (Array.isArray(m.v) && m.v.length === 4 && m.v.every(num) && m.v[2] > 0 && m.v[3] > 0) q.v = m.v; if (seguido === m.k) { if (m.sigue === miK) dejarDeSeguir(); else setTimeout(irConQuienSigo); } const nueva = q.p !== m.p; q.p = m.p; q.tx = m.x; q.ty = m.y; if (nueva || q.x === undefined) { q.x = m.x; q.y = m.y; } q.t = performance.now(); animar(); },
  viva(m) {
    if (!gente.has(m.k)) return;
    if (m.fin) { vivas.delete(m.k); contarVivas(); M.repintar(); return; }
    if (!m.d || typeof m.d !== 'object') return;
    let v = vivas.get(m.k);
    if (Array.isArray(m.pts)) {
      const pts = m.pts.filter((p) => Array.isArray(p) && num(p[0]) && num(p[1]));
      if (!v || v.n !== m.n || m.i === 0) v = { n: m.n, pts: [] };
      if (m.i > v.pts.length) return;
      v.pts.length = m.i; v.pts.push(...pts); v.d = limpio({ ...m.d, pts: v.pts });
    } else v = { n: m.n, d: limpio(m.d) };
    if (!v.d || v.d.t === 'image') return;
    v.p = m.p; v.t = performance.now(); vivas.set(m.k, v); contarVivas(); M.req();
  },
  fuera() { if (!token && !N.clave) LLEGA.sesion(); else irse('Esta pizarra ya no está compartida contigo'); },
  borrada() { irse(N.rol === 'dueno' ? 'Esta pizarra está en la papelera' : 'El dueño borró esta pizarra'); },
  llena() { irse('Hay demasiadas personas en esta pizarra. Inténtalo más tarde.'); },
  error() { toast('No se pudo abrir la pizarra. Reintentando…'); },
  sesion() { cerrarSesionLocal(); if (N.clave) conectar(); else { const { id, clave } = N; soltar(true, true); tras = { id: 'abrir', f: () => abrir(id, clave) }; toast('Entra a tu cuenta para abrir esta pizarra'); abrirPanel(); } }
};
function irse(msg) { soltar(true, true); toast(msg); }
const contarVivas = () => { NUBE.vivas = vivas.size; };

/* ---------- Cada instante: enviar cambios, cursor y trazo en curso ---------- */
let ultCur = '', apunto = null, vivaMia = null, nViva = 0;
const red = (n) => Math.round(n * 10) / 10;
setInterval(() => {
  if (!N || !N.listo) return;
  if (editable() && (sucio || (gente.size && M.act && MUTAN.includes(M.act.type))) && !(M.act && cola.length > 4)) comparar(); // si la red va atrasada, el gesto en curso se junta en menos envíos
  if (espera.length) vaciarEspera();
  if (!vivo || !gente.size) return;
  const p = M.P();
  // Dónde apunto y qué parte de la pizarra veo (v: esquina, ancho y alto), en medidas de la pizarra: así no depende del zoom ni de la pantalla.
  const [vx, vy] = M.toWorld(0, 0), [vx2, vy2] = M.toWorld(M.W(), M.H()), v = [vx, vy, vx2 - vx, vy2 - vy].map(red), guia = gente.get(seguido);
  if (M.hover) apunto = { p: p.id, xy: M.toWorld(...M.hover).map(red) };
  const [x, y] = apunto && apunto.p === p.id ? apunto.xy : [red(vx + v[2] / 2), red(vy + v[3] / 2)], c = [p.id, x, y, ...v, seguido].join();
  if (c !== ultCur) { ultCur = c; enviar({ t: 'cur', p: p.id, x, y, v: (guia && guia.v) || v, sigue: seguido, quieto: !apunto }); }
  if (!editable()) return;
  const l = M.act ? M.live : null;
  if (l && l.t !== 'image') {
    if (!vivaMia || vivaMia.l !== l) vivaMia = { l, n: ++nViva, i: 0 };
    if (l.pts) {
      if (l.pts.length < vivaMia.i) vivaMia.i = 0;
      const { pts, ...d } = l, i = vivaMia.i; if (pts.length > i) { enviar({ t: 'viva', p: p.id, n: vivaMia.n, i, d, pts: pts.slice(i, i + 1500) }); vivaMia.i = Math.min(pts.length, i + 1500); }
    } else enviar({ t: 'viva', p: p.id, n: vivaMia.n, d: l });
  } else if (vivaMia) { vivaMia = null; enviar({ t: 'viva', p: p.id, n: nViva, fin: true }); }
  const viejas = performance.now() - 8000; for (const [k, v] of vivas) if (v.t < viejas) { vivas.delete(k); contarVivas(); M.repintar(); }
}, 80);

/* ---------- Ver a los demás ---------- */
NUBE.dibujar = (ctx) => { const id = M.P().id; for (const v of vivas.values()) if (v.p === id) M.drawSafe(ctx, v.d); };
let anim = 0;
function animar() {
  if (anim) return;
  anim = requestAnimationFrame(() => {
    anim = 0; let sigue = false;
    for (const q of gente.values()) { if (q.x === undefined) continue; const dx = q.tx - q.x, dy = q.ty - q.y; if (Math.abs(dx) + Math.abs(dy) > 0.3) { q.x += dx * 0.35; q.y += dy * 0.35; sigue = true; } else { q.x = q.tx; q.y = q.ty; } }
    M.drawOverlay(); if (sigue) animar();
  });
}
NUBE.encima = (ctx) => {
  if (!gente.size) return;
  const id = M.P().id, W = M.W(), H = M.H();
  ctx.save(); const d = M.dpr(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.font = '600 12px -apple-system,"Segoe UI",system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (const q of gente.values()) {
    if (q.p !== id || q.x === undefined || q.quieto) continue;
    const [x, y] = M.toScreen(q.x, q.y);
    const c = colorDe(q.k), n = q.nombre.length > 18 ? q.nombre.slice(0, 17) + '…' : q.nombre;
    ctx.fillStyle = c; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    if (x < 0 || y < 0 || x > W || y > H) { // está en una parte que no se ve aquí: una flecha en el borde dice hacia dónde
      const w = ctx.measureText(n).width + 32, bx = clamp(x, 14 + w / 2, W - (W <= 760 ? 64 : 14) - w / 2), by = clamp(y, 80, H - 92);
      ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 13, w, 26, 13); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(n, bx - w / 2 + 24, by + 0.5);
      ctx.save(); ctx.translate(bx - w / 2 + 13, by); ctx.rotate(Math.atan2(y - by, x - bx)); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.restore();
      continue;
    }
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4.5, y + 16); ctx.lineTo(x + 8, y + 9.5); ctx.lineTo(x + 15, y + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    const w = ctx.measureText(n).width + 16; ctx.beginPath(); ctx.roundRect(x + 12, y + 16, w, 22, 11); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(n, x + 20, y + 27.5);
  }
  ctx.restore();
};
// Seguir a alguien: mi pantalla muestra la misma parte de la pizarra que la suya, hasta que yo me mueva o escriba.
let seguido = 0;
// Modo clase (servidor/clase.go): a quién ven todos, si solo escribe el dueño y el temporizador.
let clase = null, guiaba = false, pedi = false;
const esGuia = () => !!clase && clase.guia !== 0 && clase.guia !== miK && gente.has(clase.guia);
NUBE.enClase = () => !!N && !!clase; NUBE.dirijo = () => !!N && vivo && !!clase && N.rol === 'dueno';
function dirigir(c) { if ('guiar' in c) guiaba = c.guiar; enviar({ t: 'clase', ...c }); }
NUBE.dirigir = dirigir;
function ponerClase(c) {
  const antes = clase; clase = c;
  if (NUBE.reloj && (antes ? antes.fin : 0) !== c.fin) NUBE.reloj(c.fin && Date.now() + c.fin - c.ahora);
  if (c.guia !== (antes ? antes.guia : 0)) {
    if (antes && seguido && seguido === antes.guia) dejarDeSeguir();
    if (esGuia()) empezarASeguir(gente.get(c.guia));
  }
  pintarPildora();
}
function pintarPildora() {
  const g = esGuia() ? gente.get(clase.guia) : null, q = gente.get(seguido) || g; pildora.hidden = !q; if (!q) return;
  pildora.style.background = colorDe(q.k);
  pildora.textContent = !seguido ? `Volver con ${q.nombre}` : q === g ? `${q.nombre} dirige la clase` : `Siguiendo a ${q.nombre} · Dejar de seguir`;
}
const pildora = document.createElement('button'); pildora.id = 'nvSigo'; pildora.hidden = true; pildora.onclick = () => { if (seguido) dejarDeSeguir(); else if (esGuia()) empezarASeguir(gente.get(clase.guia)); }; document.body.append(pildora);
function dejarDeSeguir() { if (!seguido) return; seguido = 0; pintarPildora(); pintarBarra(); }
function seguir(q) {
  if (seguido === q.k) { dejarDeSeguir(); return; }
  if (!q.p || q.x === undefined) { toast(`${q.nombre} todavía no se ha movido`); return; }
  empezarASeguir(q);
}
function empezarASeguir(q) { M.commitEditor(); seguido = q.k; pintarPildora(); irConQuienSigo(); pintarBarra(); }
function irConQuienSigo() {
  const q = gente.get(seguido), i = q ? M.doc.pages.findIndex((p) => p.id === q.p) : -1; if (i < 0 || M.act || q.x === undefined) return;
  if (i !== M.cur) { M.commitEditor(); M.cur = i; M.afterPageChange(); }
  const p = M.P(), W = M.W(), H = M.H(), [x, y, w, h] = q.v || [q.tx - W / 2, q.ty - H / 2, W, H], s = clamp(Math.min(W / w, H / h), 0.15, 8);
  p.view = { s, x: W / 2 - (x + w / 2) * s, y: H / 2 - (y + h / 2) * s }; M.repintar(); M.updateZoomUI();
}
for (const t of ['pointerdown', 'wheel']) $('#ov').addEventListener(t, dejarDeSeguir, { capture: true, passive: true });

/* ---------- Abrir, guardar y soltar ---------- */
function reiniciar() { sombra = new Map(); cola = []; pend = new Map(); espera = []; sucio = false; refs.clear(); imagenes.clear(); gente.clear(); vivas.clear(); NUBE.vivas = 0; vivo = false; reintento = 0; avisoLleno = false; vivaMia = null; ultCur = ''; faltaMini = false; apunto = null; seguido = 0; pildora.hidden = true; if (clase && clase.fin && NUBE.reloj) NUBE.reloj(0); clase = null; guiaba = pedi = false; }
function ponerHash() { const h = N && !NUBE.enInicio ? '#p=' + N.id + (N.rol !== 'dueno' && N.clave ? '.' + N.clave : '') : ''; if (location.hash !== h) history.replaceState(history.state, '', location.pathname + location.search + h); }
// La copia de este dispositivo: con mucho dibujado cuesta más, así que se hace menos seguido (y siempre al salir).
let tG = 0, costoCopia = 0;
const tGuardar = () => { if (!tG) tG = setTimeout(() => { if (NUBE.activa && M.act) { tG = 0; tGuardar(); return; } tG = 0; if (NUBE.activa) NUBE.guardar(); }, clamp(costoCopia * (vivo ? 150 : 30), 1200, vivo ? 20000 : 5000)); };
NUBE.guardarLuego = tGuardar;

// Miniatura para el inicio: se rehace un rato después de escribir, o al salir de la pizarra.
let tMini = 0, faltaMini = false;
function programarMini() { faltaMini = true; clearTimeout(tMini); tMini = setTimeout(subirMini, 5000); }
function subirMini() {
  clearTimeout(tMini); if (!faltaMini || !N || !N.listo || !editable()) return;
  const p = M.doc.pages[0]; if (p.items.some((i) => String(i.src || '').startsWith('a:'))) return;
  faltaMini = false; mandarMini(N.id, N.clave, p);
}
async function mandarMini(id, clave, pagina) {
  try {
    const c = M.miniatura(pagina), b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)), { mini } = await pedir('PUT', `/api/pizarras/${id}/mini`, b, { clave });
    const p = lista && [...lista.mias, ...lista.compartidas].find((x) => x.id === id); if (p) p.mini = mini;
    NUBE.alCambiar();
  } catch (_) {} // sin miniatura no se pierde nada
}

function abrir(id, clave = '', { subir = false, nombre = '' } = {}) {
  if (N && N.id === id) { if (clave && clave !== N.clave) { N.clave = clave; conectar(); } return; }
  if (N && soltar(false) === false) return;
  if (!subir) { M.commitEditor(); M.closeGraphPanel(); M.autosave(); if (M.sinRespaldo && !confirm('La pizarra de este dispositivo es muy grande y no quedó respaldada. Si sigues, se perderá. ¿Abrir la otra de todos modos?')) return; }
  reiniciar();
  N = { id, clave, nombre, rol: subir ? 'dueno' : 'ver', listo: false };
  NUBE.activa = true;
  if (!subir) {
    const g = leer(K_NUBE);
    if (g && g.id === id && Array.isArray(g.paginas) && g.paginas.length) { // copia de este dispositivo, mientras conecta
      N.rol = g.rol; N.nombre = g.nombre; N.clave = clave || g.clave; N.pagina = g.pagina; cola = g.cola || []; sig = g.sig || 1;
      for (const b of cola) for (const o of b.ops) { const k = clavePend(o); pend.set(k, (pend.get(k) || 0) + 1); }
      M.doc = { pages: construir(g.paginas) }; for (const p of M.doc.pages) if (g.vistas && g.vistas[p.id]) p.view = g.vistas[p.id];
      M.cur = Math.max(0, M.doc.pages.findIndex((p) => p.id === g.pagina));
      for (const p of M.doc.pages) if (!p.view) encajar(p);
      N.listo = true; // se puede escribir sin conexión: sale al reconectar
    } else M.doc = { pages: [M.mkPage()] }, M.cur = 0;
    M.FP.items = []; M.FP.undo = []; M.FP.redo = [];
    M.afterPageChange();
  }
  M.nombre(N.nombre); aplicarRol(); if (!N.listo && !subir) document.body.classList.add('solo-ver');
  ponerHash(); pintarBarra(); pintarPanel(); conectar();
}
// Vuelve a la pizarra de este dispositivo. Devuelve false si la persona prefiere quedarse.
function soltar(volver = true, forzado = false) {
  if (!N) return true;
  if (!forzado) {
    M.commitEditor(); if (N.listo) comparar();
    if (cola.length && !vivo && !confirm('Hay cambios que todavía no se han guardado porque no hay conexión. Si sales ahora se perderán. ¿Salir?')) return false;
  }
  subirMini(); const w = ws, quedan = cola.length; ws = null; clearTimeout(tReintento); clearTimeout(tG); tG = 0;
  if (w) { w.onclose = null; w.onmessage = null; if (quedan && w.readyState === 1) setTimeout(() => w.close(), 4000); else w.close(); }
  N = null; NUBE.activa = false; reiniciar(); aplicarRol(); poner(K_NUBE, null); ponerHash();
  M.doc = { pages: [M.mkPage()] }; M.cur = 0; M.nombre(''); M.FP.items = [];
  if (volver) { const t = localStorage.getItem('mi-pizarra-autosave'); if (!t || !M.loadText(t, localStorage.getItem('mi-pizarra-name') || null, true)) M.afterPageChange(); } else M.afterPageChange();
  pintarBarra(); pintarPanel(); return true;
}
NUBE.soltar = soltar;
NUBE.cambio = () => { if (N && N.listo) { if (!editable()) return; sucio = true; pintarEstado(); if (String(M.P().items.length) && M.P().items.some((i) => i.t === 'image' && String(i.src).startsWith('a:'))) resolverImagenes(); } };
NUBE.guardar = () => {
  if (!N || !N.listo) return;
  if (sucio) comparar();
  const vistas = {}; for (const p of M.doc.pages) if (p.view) vistas[p.id] = p.view;
  const t = performance.now(), datos = { id: N.id, clave: N.clave, nombre: N.nombre, rol: N.rol, pagina: M.P().id, sig };
  const deItem = (it) => { const d = it.t === 'image' ? (cable(it) && JSON.stringify(cable(it))) : M.ficha(it).datos; return d && `{"id":${JSON.stringify(it.id)},"z":${it.z},"d":${d}}`; };
  const paginas = M.doc.pages.map((p) => JSON.stringify({ id: p.id, z: p.z, bg: p.bg, board: p.board }).slice(0, -1) + ',"items":[' + todoDe(p).map(deItem).filter(Boolean).join() + ']}');
  const texto = JSON.stringify({ ...datos, cola, vistas }).slice(0, -1) + ',"paginas":[' + paginas.join() + ']}';
  let cupo = texto.length < 5.2e6; if (cupo) try { localStorage.setItem(K_NUBE, texto); } catch (_) { cupo = false; }
  costoCopia = performance.now() - t;
  if (!cupo) {
    poner(K_NUBE, datos); // no cabe la copia: al menos recuerda cuál era
  }
};
addEventListener('pagehide', () => NUBE.guardar());
addEventListener('beforeunload', (e) => { if (N && (cola.length || subiendo.size) && !vivo) { NUBE.guardar(); e.preventDefault(); } });

const SIN_NOMBRE = 'Pizarra sin título';
const nombreDeArchivo = () => { const n = document.title.replace(/^• /, '').replace(/ ?— ?Mi Pizarra$/, ''); return n === 'Mi Pizarra' ? '' : n; };
async function crear(nombre) {
  const estaba = N, paginas = M.doc.pages;
  M.commitEditor(); M.closeGraphPanel();
  if (estaba) for (const p of paginas) if (p.items.some((i) => String(i.src || '').startsWith('a:'))) { toast('Espera a que carguen las imágenes'); return; }
  const f = await pedir('POST', '/api/pizarras', { nombre });
  if (estaba) { // copia de una pizarra compartida
    const copia = JSON.parse(JSON.stringify(paginas.map((p) => ({ bg: p.bg, board: p.board, view: p.view, items: p.items, notas: notasDe(p) }))));
    if (soltar(false) === false) return;
    M.doc = { pages: copia.map((p) => ({ ...M.mkPage(), ...p })) }; M.cur = 0; M.afterPageChange();
  }
  abrir(f.id, '', { subir: true, nombre: f.nombre }); N.enlace = f.enlace; N.clave = f.clave; N.limpiarLocal = !estaba;
  return f;
}
// Con cuenta todo se guarda solo: si hay algo en pantalla que todavía no está en la cuenta (hecho antes de entrar,
// un archivo abierto…), se guarda en cuanto la persona hace una pausa. Sin conexión, se reintenta.
let arrancado = false, guardando = false, esperaAuto = 0, avisoTope = false;
async function guardarSola() {
  if (guardando || N || !token || !arrancado || Date.now() < esperaAuto) return;
  const doc = M.doc; if (!doc.pages.some((p) => p.items.length) || M.act || M.edState || M.gp.it || M.mx.st || subiendo.size) return;
  guardando = true;
  try {
    const f = await pedir('POST', '/api/pizarras', { nombre: nombreDeArchivo() || SIN_NOMBRE });
    if (N || M.doc !== doc || !token) { if (token) pedir('DELETE', '/api/pizarras/' + f.id).catch(() => {}); return; } // mientras tanto abrió otra
    abrir(f.id, '', { subir: true, nombre: f.nombre }); N.enlace = f.enlace; N.clave = f.clave; N.limpiarLocal = true;
    if (lista) ponerLista({ ...lista, mias: [f, ...lista.mias] });
    toast('Se guarda sola en tu cuenta ✓'); NUBE.alCambiar();
  } catch (e) {
    esperaAuto = Date.now() + (e.status === 409 ? 600000 : 15000);
    if (e.status === 409 && !avisoTope) { avisoTope = true; fallo(e); }
  } finally { guardando = false; }
}
setInterval(guardarSola, 1200);

async function nuevaEnCuenta(nombre, carpeta) {
  try {
    const f = await pedir('POST', '/api/pizarras', { nombre: typeof nombre === 'string' ? nombre : SIN_NOMBRE, ...(carpeta ? { carpeta } : {}) });
    abrir(f.id); if (N && N.id === f.id) { N.rol = 'dueno'; cerrarPanel(); toast('Pizarra nueva: se guarda sola'); }
    if (typeof nombre === 'string') for (let i = 0; i < 80 && N && N.id === f.id && !N.listo; i++) await new Promise((r) => setTimeout(r, 100)); // lista para recibir páginas
    return !!N && N.id === f.id && N.listo;
  } catch (e) { fallo(e); return false; }
}

/* ---------- Interfaz ---------- */
// Todo se arma con textContent: los nombres de otras personas nunca se interpretan como HTML.
function el(tag, at = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'clase') e.className = v; else if (k === 'icono') e.innerHTML = ico(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'color') e.style.background = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false)); return e;
}
const inicial = (n) => ([...String(n || '?').trim()][0] || '?').toUpperCase();
const LOGOS = {
  google: '<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.6-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/></svg>',
  microsoft: '<svg viewBox="0 0 23 23"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" d="M12 12h10v10H12z"/></svg>',
  github: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.5v-1.9c-2.78.62-3.37-1.22-3.37-1.22-.46-1.2-1.11-1.53-1.11-1.53-.9-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.56 2.36 1.11 2.93.85.09-.67.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.79-4.57 5.05.36.32.68.94.68 1.9v2.81c0 .28.18.6.69.5A10.26 10.26 0 0 0 22 12.25C22 6.58 17.52 2 12 2z"/></svg>'
};

NUBE.alCambiar = () => {}; // inicio.js se entera por aquí de lo que cambia
const barra = el('div', { id: 'nubeBar', clase: 'bar' });
const panel = el('aside', { id: 'nubePanel', clase: 'sheet' });
panel.setAttribute('aria-label', 'Mis pizarras y mi cuenta');
const cuerpo = el('div', { clase: 'gp-body nv' });
const titulo = el('h3', {}, 'Mis pizarras');
panel.append(el('header', {}, titulo, el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar', icono: 'x2', onclick: () => cerrarPanel() })), cuerpo);
document.body.append(barra, panel);

function estadoTxt() {
  if (!N) return ['', ''];
  if (!vivo) return reintento > 1 ? ['mal', 'Sin conexión: lo que hagas se guardará al volver'] : ['va', N.listo ? 'Conectando…' : 'Abriendo…'];
  if (N.rol === 'ver') return ['ok', 'Solo puedes ver'];
  return cola.length || sucio || subiendo.size ? ['va', 'Guardando…'] : ['ok', 'Todo guardado'];
}
function pintarEstado() {
  const [c, t] = estadoTxt();
  document.querySelectorAll('.nv-punto').forEach((p) => { p.className = 'nv-punto ' + c; });
  const e = $('#nvEstado'); if (e) e.textContent = t;
}
function levantar() { pedi = !pedi; enviar({ t: 'mano', arriba: pedi }); toast(pedi ? 'Le avisamos a quien dirige la clase' : 'Bajaste la mano'); pintarBarra(); }
function pintarBarra() {
  barra.textContent = '';
  const otros = [...gente.values()];
  if (otros.length) {
    const g = el('div', { clase: 'nv-gente' });
    for (const q of otros.slice(0, 3)) g.append(el('button', { clase: 'nv-av' + (seguido === q.k ? ' sigo' : ''), color: colorDe(q.k), title: (q.mano ? '✋ Quiere escribir. ' : '') + (seguido === q.k ? 'Dejar de seguir a ' : 'Seguir a ') + q.nombre, 'aria-pressed': String(seguido === q.k), onclick: () => seguir(q) }, q.mano ? '✋' : inicial(q.nombre)));
    if (otros.length > 3) g.append(el('button', { clase: 'nv-av mas', title: 'Ver a todos', onclick: () => abrirPanel() }, '+' + (otros.length - 3)));
    barra.append(g);
  }
  const hayDueno = otros.some((q) => q.rol === 'dueno');
  if (N && vivo && clase && N.rol === 'ver' && hayDueno) barra.append(el('button', { clase: 'nv-comp nv-mano' + (pedi ? ' on' : ''), title: pedi ? 'Bajar la mano' : 'Pedir permiso para escribir', 'aria-pressed': String(pedi), onclick: levantar }, el('span', { clase: 'e' }, '✋'), el('span', {}, pedi ? 'Mano arriba' : 'Pedir escribir')));
  else barra.append(el('button', { clase: 'nv-comp', title: 'Compartir esta pizarra', onclick: () => NUBE.guardarEnCuenta(true) }, el('span', { clase: 'i', icono: 'users' }), el('span', {}, 'Compartir')));
  const b = el('button', { clase: 'nv-yo' + (yo ? ' con' : ''), title: yo ? 'Mis pizarras y mi cuenta' : 'Entrar o crear tu cuenta', 'aria-label': yo ? 'Mis pizarras y mi cuenta' : 'Entrar o crear tu cuenta', onclick: () => (panel.classList.contains('show') ? cerrarPanel() : abrirPanel()) });
  if (yo) b.append(el('span', { clase: 'nv-av yo' }, inicial(yo.nombre))); else b.append(el('span', { clase: 'i', icono: 'user' }), el('span', { clase: 'tx' }, 'Entrar'));
  if (N) b.append(el('i', { clase: 'nv-punto' }));
  const manos = NUBE.dirijo() ? otros.filter((q) => q.mano).length : 0;
  if (otros.length) b.append(el('b', { clase: 'nv-n' + (manos ? ' mano' : '') }, manos ? '✋' : String(otros.length + 1)));
  if (NUBE.botonNotas) barra.prepend(NUBE.botonNotas());
  barra.append(b); pintarEstado(); NUBE.alCambiar();
}

let vista = 'inicio', modo = 'entrar', tras = null;
let lista = token ? leer(K_LISTA) : null; // la última conocida, para mostrar el inicio de una vez y sin conexión
function ponerLista(l) { lista = l; poner(K_LISTA, l); }
const ACCIONES = {
  guardar: { id: 'guardar', f: () => guardarEnCuenta(false) }, compartir: { id: 'compartir', f: () => guardarEnCuenta(true) }
};
function abrirPanel(v = 'inicio') {
  M.commitEditor(); M.closePops(); M.closeHelp(); if (M.gp.it) M.closeGraphPanel();
  vista = v; panel.classList.add('show'); pintarPanel(); cargarTodo();
}
function cerrarPanel() { panel.classList.remove('show'); if (document.activeElement && panel.contains(document.activeElement)) document.activeElement.blur(); }
NUBE.abrirPanel = abrirPanel;
let error = '';
async function cargarTodo() {
  try {
    error = ''; cfg = await pedir('GET', '/api/config', null, { sinSesion: true });
    if (token) { if (!yo) await cargarYo(); ponerLista(await pedir('GET', '/api/pizarras')); }
  } catch (e) { error = e.message || SIN_RED; }
  pintarPanel(); NUBE.alCambiar();
}
async function trasEntrar() { const t = tras; tras = null; vista = 'inicio'; if (t) await t.f(); else if (N) abrirPanel(); else { cerrarPanel(); NUBE.abrirInicio(); } }

// Guarda en la cuenta lo que hay en pantalla; si se pidió compartir, muestra las opciones del enlace.
async function guardarEnCuenta(compartir) {
  while (guardando) await new Promise((r) => setTimeout(r, 100));
  if (N) { abrirPanel(); return; }
  if (!token) { tras = compartir ? ACCIONES.compartir : ACCIONES.guardar; abrirPanel(); return; }
  try {
    guardando = true; try { await crear(nombreDeArchivo() || SIN_NOMBRE); } finally { guardando = false; }
    toast('Guardada en tu cuenta ✓'); abrirPanel();
  } catch (e) { fallo(e); if (e.status === 401) { tras = compartir ? ACCIONES.compartir : ACCIONES.guardar; abrirPanel(); } }
}
NUBE.guardarEnCuenta = guardarEnCuenta;

const boton = (txt, f, clase = '', icono) => el('button', { clase: 'nv-btn ' + clase, type: 'button', onclick: f }, icono ? el('span', { clase: 'i', icono }) : null, el('span', {}, txt));
const campo = (at) => el('input', { clase: 'nv-in', spellcheck: false, ...at });
async function ocupando(b, f) { if (b.disabled) return; b.disabled = true; try { await f(); } catch (e) { fallo(e); } finally { b.disabled = false; } }

function hace(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'ahora mismo'; if (s < 3600) return `hace ${Math.round(s / 60)} min`; if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  if (s < 172800) return 'ayer'; if (s < 604800) return `hace ${Math.round(s / 86400)} días`;
  return new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

function pintarPanel(soloGente) {
  if (!panel.classList.contains('show')) return;
  if (soloGente) { const g = $('#nvGente'); if (g) g.replaceWith(verGente()); return; }
  const act = document.activeElement; if (act && cuerpo.contains(act) && act.tagName === 'INPUT' && act.value && vista === 'inicio' && !yo && token === null && cuerpo.dataset.v === 'entrar' + modo + !!cfg) return; // no borrar lo que se está escribiendo
  const alto = cuerpo.scrollTop; cuerpo.textContent = ''; cuerpo.dataset.v = '';
  titulo.textContent = vista === 'cuenta' ? 'Mi cuenta' : N ? 'Esta pizarra' : yo ? 'Mis pizarras' : 'Tu cuenta';
  if (vista === 'cuenta' && yo) { verCuenta(); cuerpo.scrollTop = alto; return; }
  if (N) verEsta();
  if (error) cuerpo.append(el('p', { clase: 'nv-error' }, error), boton('Reintentar', cargarTodo));
  if (!token) { verEntrar(); return; }
  if (!yo) { if (!error) cuerpo.append(el('p', { clase: 'note' }, 'Cargando…')); return; }
  cuerpo.append(boton('Ver todas mis pizarras', () => { cerrarPanel(); NUBE.abrirInicio(); }, 'ancho', 'tools'));
  cuerpo.append(el('hr'), el('button', { clase: 'nv-fila', onclick: () => { vista = 'cuenta'; pintarPanel(); } }, el('span', { clase: 'nv-av yo' }, inicial(yo.nombre)), el('span', { clase: 'tx' }, el('b', {}, yo.nombre), el('small', {}, 'Mi cuenta')), el('span', { clase: 'i', icono: 'right' })));
  cuerpo.scrollTop = alto;
}

function verGente() {
  const g = el('div', { id: 'nvGente' });
  if (!gente.size) { g.append(el('p', { clase: 'note' }, N && N.enlace ? 'Ahora mismo solo estás tú.' : '')); return g; }
  const dirijo = NUBE.dirijo();
  for (const q of [...gente.values()].sort((a, b) => (b.mano ? 1 : 0) - (a.mano ? 1 : 0))) g.append(el('div', { clase: 'nv-item' }, el('button', { clase: 'nv-fila', title: 'Seguir', onclick: () => { cerrarPanel(); if (seguido !== q.k) seguir(q); } }, el('span', { clase: 'nv-av', color: colorDe(q.k) }, inicial(q.nombre)), el('span', { clase: 'tx' }, el('b', {}, q.nombre), el('small', {}, q.mano ? '✋ Quiere escribir' : q.rol === 'dueno' ? 'Dueño' : q.rol === 'ver' ? 'Mirando' : 'Puede escribir'))),
    dirijo && q.rol !== 'dueno' ? boton(q.rol === 'ver' ? 'Dejar escribir' : 'Solo mirar', () => dirigir({ a: q.k, puede: q.rol === 'ver' }), 'chico' + (q.mano ? ' pri' : '')) : null));
  return g;
}
function verClase() {
  const llave = (txt, nota, on, f) => el('button', { clase: 'nv-llave', role: 'switch', 'aria-checked': String(on), onclick: f }, el('span', { clase: 'tx' }, el('b', {}, txt), el('small', {}, nota)), el('i'));
  const guio = clase.guia === miK;
  return el('div', { clase: 'nv-clase' }, el('h4', {}, 'Modo clase'),
    llave('Que todos vean lo que yo veo', guio ? 'Te acompañan de página en página' : 'Los lleva a tu parte de la pizarra', guio, () => dirigir({ guiar: !guio })),
    llave('Solo yo puedo escribir', clase.soloYo ? 'Abajo le das permiso a quien quieras' : 'Los demás miran hasta que los dejes', clase.soloYo, () => dirigir({ soloYo: !clase.soloYo })),
    boton('Temporizador para todos', () => NUBE.abrirReloj(), '', 'historial'));
}
function verEsta() {
  const s = el('section', { clase: 'nv-caja' }), dueno = N.rol === 'dueno';
  if (dueno) {
    const i = campo({ value: N.nombre, maxLength: 80, 'aria-label': 'Nombre de la pizarra', onkeydown: (e) => { if (e.key === 'Enter') i.blur(); }, onchange: () => { const v = i.value.trim(); if (v && v !== N.nombre) cambiar({ nombre: v }); else i.value = N.nombre; } });
    i.classList.add('tit'); s.append(i);
  } else s.append(el('strong', {}, N.nombre || 'Pizarra compartida'));
  s.append(el('p', { clase: 'nv-est' }, el('i', { clase: 'nv-punto' }), el('span', { id: 'nvEstado' })));
  if (dueno) {
    const seg = el('div', { clase: 'seg nv-seg', role: 'group', 'aria-label': 'Quién puede entrar' });
    for (const [v, t] of [['', 'Solo yo'], ['ver', 'Pueden ver'], ['editar', 'Pueden escribir']]) seg.append(el('button', { clase: (N.enlace || '') === v ? 'on' : '', 'aria-pressed': String((N.enlace || '') === v), onclick: () => (N.enlace || '') !== v && cambiar({ enlace: v }) }, t));
    s.append(el('h4', {}, 'Quién puede entrar'), seg);
    if (N.enlace) {
      const url = enlace();
      s.append(el('p', { clase: 'note' }, N.enlace === 'ver' ? 'Quien tenga el enlace la ve en vivo, sin necesidad de cuenta.' : 'Quien tenga el enlace puede escribir contigo en vivo, sin necesidad de cuenta.'),
        campo({ value: url, readOnly: true, 'aria-label': 'Enlace', onfocus: (e) => e.target.select() }),
        el('div', { clase: 'nv-dos' }, boton('Copiar enlace', copiar, 'pri', 'copy'), navigator.share ? boton('Enviar', () => navigator.share({ title: N.nombre, text: `Entra a mi pizarra «${N.nombre}»:`, url }).catch(() => {}), '', 'share') : null),
        el('button', { clase: 'nv-link', onclick: () => confirm('El enlace actual dejará de funcionar y saldrán las personas que entraron con él. ¿Crear uno nuevo?') && cambiar({ renovar: true }) }, 'Crear un enlace nuevo'));
    }
  }
  if (NUBE.dirijo() && (N.enlace || gente.size)) s.append(verClase());
  if (dueno && lista && lista.carpetas) s.append(el('div', { clase: 'nv-dos' }, boton('Versiones anteriores', () => { cerrarPanel(); NUBE.verVersiones(N.id); }, '', 'historial')));
  s.append(verGente());
  if (!token) {
    const i = campo({ value: leer(K_NOMBRE, '') || '', placeholder: 'Tu nombre, para que te reconozcan', maxLength: 40, 'aria-label': 'Tu nombre', onkeydown: (e) => { if (e.key === 'Enter') i.blur(); }, onchange: () => { poner(K_NOMBRE, i.value.trim()); if (N && vivo) conectar(); toast('Listo'); } });
    s.append(i);
  }
  s.append(el('div', { clase: 'nv-dos' }, !dueno && token ? boton('Guardar una copia', (e) => ocupando(e.currentTarget, async () => { if (await crear((N.nombre || 'Pizarra') + ' (copia)')) { toast('Copia guardada en tu cuenta ✓'); cargarTodo(); } })) : null, !token ? boton('Salir de la pizarra', () => soltar(true)) : null));
  cuerpo.append(s); pintarEstado();
}
const enlace = (p = N) => (location.protocol.startsWith('http') && cfg && APP_AQUI() === cfg.retorno ? APP_AQUI() : APP) + `#p=${p.id}.${p.clave}`;
async function copiar(p) { try { await navigator.clipboard.writeText(enlace(p && p.id ? p : N)); toast('Enlace copiado ✓'); } catch (_) { toast('Selecciona el enlace y cópialo'); } }
async function editarFicha(id, c) {
  const f = await pedir('PATCH', '/api/pizarras/' + id, c);
  if (N && N.id === id) { N.nombre = f.nombre; N.enlace = f.enlace; N.clave = f.clave; M.nombre(f.nombre); }
  if (lista) ponerLista({ ...lista, mias: lista.mias.map((p) => (p.id === id ? { ...p, ...f } : p)) });
  if (c.enlace) copiar(f);
  pintarPanel(); return f;
}
const cambiar = (c) => editarFicha(N.id, c).catch((e) => { fallo(e); pintarPanel(); });

function verEntrar() {
  cuerpo.dataset.v = 'entrar' + modo + !!cfg;
  const nuevo = modo === 'crear';
  if (!N) cuerpo.append(el('p', { clase: 'nv-intro' }, tras && tras.id === 'compartir' ? 'Para compartir, primero guarda la pizarra en tu cuenta. Es gratis.' : 'Guarda tus pizarras, ábrelas en cualquier dispositivo y compártelas para trabajar en vivo. Es gratis.'));
  else cuerpo.append(el('h4', {}, 'Tu cuenta'));
  if (!cfg) { if (!error) cuerpo.append(el('p', { clase: 'note' }, 'Conectando…')); return; }
  for (const p of cfg.proveedores) { const l = el('span', { clase: 'i logo' }); l.innerHTML = LOGOS[p.id] || ''; cuerpo.append(el('button', { clase: 'nv-btn prov', type: 'button', onclick: () => irA(p) }, l, el('span', {}, 'Continuar con ' + p.nombre))); }
  if (cfg.proveedores.length) cuerpo.append(el('div', { clase: 'nv-o' }, 'o con usuario y contraseña'));
  const u = campo({ placeholder: 'Usuario', autocomplete: 'username', autocapitalize: 'none', maxLength: 32, required: true, 'aria-label': 'Usuario' });
  const n = nuevo ? campo({ placeholder: 'Tu nombre', autocomplete: 'name', maxLength: 40, 'aria-label': 'Tu nombre' }) : null;
  const c = campo({ placeholder: nuevo ? 'Contraseña (8 o más, con letras y números)' : 'Contraseña', type: 'password', autocomplete: nuevo ? 'new-password' : 'current-password', maxLength: 200, required: true, 'aria-label': 'Contraseña' });
  const err = el('p', { clase: 'nv-error', role: 'alert' });
  const ok = el('button', { clase: 'nv-btn pri', type: 'submit' }, el('span', {}, nuevo ? 'Crear mi cuenta' : 'Entrar'));
  cuerpo.append(el('form', { clase: 'nv-form', onsubmit: async (e) => {
    e.preventDefault(); if (ok.disabled) return; ok.disabled = true; err.textContent = '';
    try { abrirSesion(await pedir('POST', '/api/auth/' + (nuevo ? 'registro' : 'entrar'), { usuario: u.value, nombre: n ? n.value : '', clave: c.value }, { sinSesion: true })); toast(`Hola, ${yo.nombre}`); if (N) conectar(); trasEntrar(); }
    catch (x) { err.textContent = x.message; ok.disabled = false; }
  } }, u, n, c, err, ok), el('button', { clase: 'nv-link', onclick: () => { modo = nuevo ? 'entrar' : 'crear'; cuerpo.dataset.v = ''; if (document.activeElement) document.activeElement.blur(); pintarPanel(); } }, nuevo ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'));
  cuerpo.append(el('p', { clase: 'note legal' }, 'Al entrar o crear una cuenta aceptas los ', aPagina('terminos.html', 'términos del servicio'), ' y la ', aPagina('privacidad.html', 'política de privacidad'), '.'));
  if (nuevo) cuerpo.append(el('p', { clase: 'note' }, 'Guarda bien tu contraseña: si la olvidas no se puede recuperar' + (cfg.proveedores.length ? ', salvo que conectes ' + cfg.proveedores.map((p) => p.nombre).join(' o ') + ' a tu cuenta.' : '.')));
}

function verCuenta() {
  cuerpo.append(el('button', { clase: 'nv-link iz', onclick: () => { if (NUBE.enInicio) { cerrarPanel(); return; } vista = 'inicio'; pintarPanel(); cargarTodo(); } }, '‹ Volver'));
  const n = campo({ value: yo.nombre, maxLength: 40, 'aria-label': 'Tu nombre', onkeydown: (e) => { if (e.key === 'Enter') n.blur(); }, onchange: async () => { try { yo = await pedir('PATCH', '/api/yo', { nombre: n.value }); toast('Nombre guardado ✓'); pintarBarra(); if (N && vivo) conectar(); } catch (e) { fallo(e); n.value = yo.nombre; } } });
  cuerpo.append(el('h4', {}, 'Nombre'), n);
  if (yo.usuario) cuerpo.append(el('p', { clase: 'note' }, 'Usuario: ' + yo.usuario));
  cuerpo.append(el('p', { clase: 'note' }, `Espacio usado: ${(yo.uso / 1048576).toFixed(1).replace('.', ',')} de ${Math.round(yo.max / 1048576)} MB`));
  if (cfg && cfg.proveedores.length) {
    cuerpo.append(el('h4', {}, 'Formas de entrar'));
    for (const p of cfg.proveedores) {
      const ya = yo.identidades.find((i) => i.proveedor === p.id), l = el('span', { clase: 'i logo' }); l.innerHTML = LOGOS[p.id] || '';
      cuerpo.append(el('div', { clase: 'nv-item' }, el('div', { clase: 'nv-fila quieta' }, l, el('span', { clase: 'tx' }, el('b', {}, p.nombre), el('small', {}, ya ? ya.correo || 'Conectada' : 'Sin conectar'))),
        boton(ya ? 'Quitar' : 'Conectar', (e) => ocupando(e.currentTarget, async () => { if (!ya) { tras = null; await irA(p, true); return; } yo = await pedir('DELETE', '/api/yo/identidades/' + p.id); pintarPanel(); }), 'chico')));
    }
  }
  if (yo.tieneClave) {
    const a = campo({ type: 'password', placeholder: 'Contraseña actual', autocomplete: 'current-password', required: true, 'aria-label': 'Contraseña actual' }), b = campo({ type: 'password', placeholder: 'Contraseña nueva', autocomplete: 'new-password', required: true, 'aria-label': 'Contraseña nueva' });
    cuerpo.append(el('h4', {}, 'Cambiar contraseña'), el('form', { clase: 'nv-form', onsubmit: (e) => { e.preventDefault(); ocupando(e.submitter || e.target, async () => { await pedir('POST', '/api/yo/clave', { actual: a.value, nueva: b.value }); a.value = b.value = ''; toast('Contraseña cambiada ✓'); }); } }, a, b, el('button', { clase: 'nv-btn', type: 'submit' }, el('span', {}, 'Cambiar'))));
  }
  cuerpo.append(el('hr'), boton('Cerrar sesión', async (e) => ocupando(e.currentTarget, async () => {
    if (N && soltar(true) === false) return;
    try { await pedir('POST', '/api/auth/salir'); } catch (_) {}
    cerrarSesionLocal(); vista = 'inicio'; modo = 'entrar'; pintarPanel(); toast('Sesión cerrada');
  })), el('button', { clase: 'nv-link peligro', onclick: async () => {
    if (!confirm('¿Borrar tu cuenta? Se borran también todas tus pizarras, para ti y para quienes las comparten. No se puede recuperar.')) return;
    let clave = ''; if (yo.tieneClave) { clave = prompt('Escribe tu contraseña para confirmar'); if (clave === null) return; }
    try { await pedir('POST', '/api/yo/borrar', { confirmar: true, clave }); if (N) soltar(true, true); cerrarSesionLocal(); vista = 'inicio'; pintarPanel(); toast('Cuenta borrada'); } catch (e) { fallo(e); }
  } }, 'Borrar mi cuenta'), el('p', { clase: 'note legal' }, aPagina('privacidad.html', 'Qué datos guardamos y cómo borrarlos')));
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('show')) { cerrarPanel(); e.stopPropagation(); } }, true);

NUBE.conCuenta = () => !!token; NUBE.nueva = nuevaEnCuenta;
NUBE.api = {
  pedir, el, boton, campo, ocupando, fallo, hace, inicial, limpio, repartir, leer, poner, cargarTodo, ponerLista, abrir, soltar, crear, editarFicha, copiar, mandarMini, cerrarPanel, ponerHash, aPagina,
  get yo() { return yo; }, get abierta() { return N; }, get lista() { return lista; }, get error() { return error; }, get enlace() { return enlace; }
};

/* ---------- Arranque ---------- */
const deHash = () => { const m = location.hash.match(/^#p=([\w-]{8,40})(?:\.([\w-]{4,40}))?$/); return m && { id: m[1], clave: m[2] || '' }; };
addEventListener('hashchange', () => { const h = deHash(); if (h) { NUBE.cerrarInicio(); abrir(h.id, h.clave); } });
NUBE.arrancar = async () => { // lo llama inicio.js cuando ya está lista su pantalla
  pintarBarra();
  if (token && !location.hash && !/[?&]state=/.test(location.search)) NUBE.abrirInicio(); // con cuenta, la app empieza en el inicio; un enlace va directo a su pizarra
  const volvio = await volverDeProveedor();
  const h = deHash(), g = leer(K_NUBE);
  if (h) abrir(h.id, h.clave); else if (g && g.id && !tras) abrir(g.id, g.clave); // al volver a abrir la app, sigue donde ibas
  if (token && !yo) cargarYo().catch(() => {});
  arrancado = true; void volvio;
};
})();
