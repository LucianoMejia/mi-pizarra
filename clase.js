/* =====================================================================
   Mi Pizarra — temporizador a la vista. Sirve sin cuenta; en una pizarra
   compartida, el que pone el dueño lo ven todos (nube.js, modo clase).
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, ico, toast } = M, { el, campo } = NUBE.api;
let fin = 0, tic = 0, sonido = null, pausa = 0;

const hora = el('span', { clase: 'rj-hora', role: 'timer' });
const parar = el('button', { clase: 'ib', title: 'Pausar', 'aria-label': 'Pausar', onclick: () => alternar() });
const quitar = el('button', { clase: 'ib', title: 'Quitar el temporizador', 'aria-label': 'Quitar el temporizador', icono: 'x2', onclick: () => pedir(0) });
const caja = el('div', { id: 'reloj', clase: 'bar', hidden: true }, hora, parar, quitar);
const pop = el('div', { id: 'relojPop', clase: 'pop' });
document.body.append(caja, pop);

const texto = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
const mio = () => !NUBE.enClase() || NUBE.dirijo(); // en una clase ajena solo se mira
function pintar() {
  const falta = pausa || fin - Date.now(), s = Math.max(0, Math.ceil(falta / 1000));
  hora.textContent = s ? texto(s) : '¡Tiempo!';
  caja.classList.toggle('poco', s <= 10); caja.classList.toggle('ya', !s); caja.classList.toggle('pausa', !!pausa);
  if (!s && !caja.dataset.sono) { caja.dataset.sono = '1'; if (falta > -3000) sonar(); setTimeout(() => { if (fin && fin <= Date.now()) quitarLocal(); }, 12000); }
}
function quitarLocal() { clearInterval(tic); fin = pausa = 0; caja.hidden = true; }
// f: a qué hora termina, según el reloj de este dispositivo (0 = no hay).
function poner(f) {
  clearInterval(tic); fin = f; pausa = 0; if (!f || f < Date.now() - 12000) { quitarLocal(); return; }
  delete caja.dataset.sono; caja.hidden = false; parar.hidden = quitar.hidden = !mio(); parar.innerHTML = ico('pausa'); parar.title = 'Pausar';
  pintar(); tic = setInterval(pintar, 200);
}
function pedir(seg) { if (NUBE.dirijo()) NUBE.dirigir({ seg }); else poner(seg ? Date.now() + seg * 1000 : 0); }
function alternar() {
  if (pausa) { const s = Math.ceil(pausa / 1000); pedir(s); return; }
  const queda = fin - Date.now(); if (queda <= 0) return;
  if (NUBE.dirijo()) NUBE.dirigir({ seg: 0 }); // a los demás se les quita; al seguir, vuelve con lo que faltaba
  clearInterval(tic); fin = 0; pausa = queda; caja.hidden = false; parar.innerHTML = ico('seguir'); parar.title = 'Seguir'; pintar();
}
NUBE.reloj = (f) => { if (!f && pausa && NUBE.dirijo()) return; poner(f); };

function sonar() {
  try {
    sonido ||= new AudioContext(); const t = sonido.currentTime;
    [0, 0.28, 0.56].forEach((d, i) => { const o = sonido.createOscillator(), g = sonido.createGain(); o.frequency.value = i === 2 ? 880 : 660; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.2, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.24); o.connect(g).connect(sonido.destination); o.start(t + d); o.stop(t + d + 0.26); });
  } catch (_) {} // sin sonido, igual se ve
}
addEventListener('pointerdown', () => { if (sonido && sonido.state === 'suspended') sonido.resume(); }, true);

function abrir() {
  M.closePops(); NUBE.api.cerrarPanel();
  try { sonido ||= new AudioContext(); sonido.resume(); } catch (_) {} // el navegador solo deja sonar después de un toque
  const i = campo({ type: 'number', min: 1, max: 600, inputMode: 'numeric', placeholder: 'Otros', 'aria-label': 'Minutos' });
  const ya = (min) => { pop.classList.remove('show'); pedir(Math.round(min * 60)); };
  pop.replaceChildren(el('div', { clase: 'nv rj-pop' }, el('h4', {}, 'Temporizador'), el('div', { clase: 'rj-min' }, [1, 2, 5, 10, 15, 20, 30, 45].map((n) => el('button', { clase: 'nv-btn', onclick: () => ya(n) }, `${n} min`))),
    el('form', { clase: 'nv-dos', onsubmit: (e) => { e.preventDefault(); const n = +i.value; if (n > 0 && n <= 600) ya(n); else toast('Escribe de 1 a 600 minutos'); } }, i, el('button', { clase: 'nv-btn pri', type: 'submit' }, el('span', {}, 'Empezar'))),
    NUBE.dirijo() ? el('p', { clase: 'note' }, 'Lo ven todos los que están en esta pizarra.') : null));
  pop.classList.add('show'); pop.querySelector('button').focus({ preventScroll: true });
}
NUBE.abrirReloj = abrir;
addEventListener('pointerdown', (e) => { if (!pop.contains(e.target)) pop.classList.remove('show'); }, true);
addEventListener('keydown', (e) => { if (pop.classList.contains('show')) { if (e.key === 'Escape') { pop.classList.remove('show'); e.preventDefault(); } e.stopPropagation(); } }, true);
})();
