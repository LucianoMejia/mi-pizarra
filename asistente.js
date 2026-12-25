/* =====================================================================
   Mi Pizarra — Asistente: botón y chat.
   Habla con la red (window.RedNeuronal, en red-neuronal.js) y dibuja lo que
   ella pide con la API pública window.MiPizarra (definida en script.js).
   Para integrar la red NO hace falta tocar este archivo: ver RED-NEURONAL.md.
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const MP = window.MiPizarra, ico = MP.ui.icono;

  /* ---------- Chat ---------- */
  const historial = MP.historial; // [{ rol: 'usuario' | 'asistente', texto }]
  let cargada = null, ocupado = false;
  const red = () => window.RedNeuronal || { nombre: 'Sin conectar', estado: 'sin-conectar', responder: async () => ({ texto: 'La red neuronal no está conectada.', acciones: [] }) };

  const fab = document.createElement('button');
  fab.id = 'aiFab'; fab.className = 'bar'; fab.title = 'Asistente'; fab.setAttribute('aria-label', 'Abrir el asistente');
  fab.innerHTML = ico('sparkle') + '<span>Asistente</span>';

  const panel = document.createElement('aside');
  panel.id = 'aiPanel'; panel.className = 'sheet'; panel.setAttribute('aria-label', 'Asistente');
  panel.innerHTML = `
    <header>
      <div class="ai-title"><h3>Asistente</h3><span class="ai-badge">beta</span></div>
      <button class="ib" id="aiClose" title="Cerrar" aria-label="Cerrar">${ico('close')}</button>
    </header>
    <p class="ai-status"><span class="ai-dot"></span><span id="aiStatus"></span></p>
    <div class="ai-msgs" id="aiMsgs" role="log" aria-live="polite"></div>
    <div class="ai-chips" id="aiChips"></div>
    <form class="ai-input" id="aiForm">
      <textarea id="aiText" rows="1" placeholder="Escribe un ejercicio o pide una gráfica…" spellcheck="true"></textarea>
      <button class="ai-send" id="aiSend" type="submit" title="Enviar" aria-label="Enviar">${ico('send')}</button>
    </form>`;
  document.body.append(fab, panel);

  const msgs = $('#aiMsgs'), txt = $('#aiText'), chips = $('#aiChips');
  const SUGERENCIAS = ['Resuelve x^2 - 5x + 6 = 0', 'Analiza x^3 - 3x', 'Grafica x^2 - 3 y su derivada', 'Factoriza x^3 - x', 'Integra x^2 de 0 a 3', 'Parábola con raíces en -1 y 1'];

  function estado() {
    const r = red(), nombres = { demo: 'Modo demostración (sin red)', 'sin-conectar': 'Red neuronal sin conectar', cargando: 'Cargando la red neuronal…', lista: r.nombre || 'Red neuronal lista', error: 'La red no pudo cargar' };
    $('#aiStatus').textContent = nombres[r.estado] || r.nombre || '';
    panel.dataset.estado = r.estado || 'sin-conectar';
  }

  function burbuja(rol, texto, extra) {
    const b = document.createElement('div'); b.className = 'ai-msg ' + rol;
    const p = document.createElement('p'); p.textContent = texto; b.append(p);
    if (extra && extra.hechas.length) { const d = document.createElement('div'); d.className = 'ai-done'; d.textContent = '✓ ' + extra.hechas.join(' · '); b.append(d); }
    if (extra && extra.avisos.length) { const d = document.createElement('div'); d.className = 'ai-warn'; d.textContent = extra.avisos.join('\n'); b.append(d); }
    msgs.append(b); msgs.scrollTop = msgs.scrollHeight;
    chips.hidden = true;
    return b;
  }

  function pintarChips(lista = SUGERENCIAS) {
    chips.textContent = ''; chips.hidden = !lista.length;
    for (const s of lista) {
      const c = document.createElement('button'); c.type = 'button'; c.textContent = s;
      c.onclick = () => enviar(s); chips.append(c);
    }
  }

  async function asegurarCarga() {
    if (!cargada) {
      const r = red();
      cargada = (async () => { try { if (r.cargar) await r.cargar(); } catch (e) { r.estado = 'error'; console.error('[RedNeuronal] cargar():', e); } estado(); })();
      estado();
    }
    return cargada;
  }

  async function enviar(texto) {
    texto = String(texto || '').trim(); if (!texto || ocupado) return;
    ocupado = true; $('#aiSend').disabled = true;
    txt.value = ''; ajustar();
    burbuja('user', texto); historial.push({ rol: 'usuario', texto });
    const pens = burbuja('bot pensando', 'Pensando…');
    try {
      await asegurarCarga();
      const res = (await red().responder(texto, MP.contexto())) || {};
      await MP.preparar(res.acciones);
      const out = MP.ejecutar(res.acciones || []);
      pens.remove();
      const pidio = (res.acciones || []).length, nada = pidio && !out.hechas.length;
      const resp = nada ? 'No pude hacerlo en la pizarra.' : String(res.texto || (out.hechas.length ? 'Listo.' : 'No entendí. ¿Puedes decirlo de otra forma?'));
      burbuja('bot', resp, out); historial.push({ rol: 'asistente', texto: resp });
      if (!nada && (res.sugerencias || []).length) { pintarChips(res.sugerencias.slice(0, 3)); msgs.scrollTop = msgs.scrollHeight; }
    } catch (e) {
      console.error('[RedNeuronal] responder():', e);
      pens.remove(); burbuja('bot error', 'La red tuvo un error y no pudo responder. Mira la consola para más detalles.');
    } finally { ocupado = false; $('#aiSend').disabled = false; }
  }

  function ajustar() { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 120) + 'px'; }

  function abrir() {
    MP.ui.cerrarPaneles();
    panel.classList.add('show'); fab.classList.add('on'); fab.setAttribute('aria-expanded', 'true');
    if (!msgs.childElementCount) { pintarChips(); chips.hidden = false; }
    estado(); asegurarCarga();
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => txt.focus(), 80);
  }
  function cerrar() { panel.classList.remove('show'); fab.classList.remove('on'); fab.setAttribute('aria-expanded', 'false'); txt.blur(); }

  fab.onclick = () => (panel.classList.contains('show') ? cerrar() : abrir());
  $('#aiClose').onclick = cerrar;
  $('#aiForm').onsubmit = (e) => { e.preventDefault(); enviar(txt.value); };
  txt.addEventListener('input', ajustar);
  txt.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(txt.value); }
    else if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
  });
  // El panel de gráficas y el chat no se abren a la vez.
  new MutationObserver(() => { if ($('#graphPanel').classList.contains('show') && panel.classList.contains('show')) cerrar(); })
    .observe($('#graphPanel'), { attributes: true, attributeFilter: ['class'] });
})();
