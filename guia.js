/* =====================================================================
   Mi Pizarra — guía: todo lo que se puede hacer, con imagen y pasos.
   Vive en el inicio (inicio.js llama a NUBE.guia…) y «Probar» lleva a la
   pizarra con la herramienta lista y los pasos al lado.
   Las imágenes salen de la app misma: node guia/capturar.js
     { id, n: nombre, q: qué hace, p: pasos, t?: tecla, u?: probar }
   u: nombre de una herramienta, o una función. Sin u no hay nada que probar.
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, { NUBE, toast } = M, A = NUBE.api, { el, boton } = A;
const enPizarra = (f) => () => f();
const tocar = (s) => () => { const b = document.querySelector(s); if (b) b.click(); };

const TEMAS = [
  ['Escribir y dibujar', [
    { id: 'lapices', n: 'Lápices y resaltadores', t: '1 a 9', u: 'pen', q: 'Bolígrafo, pluma, marcador, lápiz y resaltador. La tinta cambia de grosor con la velocidad o la presión.', p: ['Toca un lápiz de la barra y escribe.', 'Tócalo otra vez para cambiarle el tipo, el color, el grosor o la opacidad.', 'Con + agregas los tuyos, hasta 12. Las teclas 1 a 9 cambian de uno a otro.'] },
    { id: 'borrador', n: 'Borrador', t: 'E', u: 'eraser', q: 'Una goma de verdad: corta solo lo que tocas, también en figuras.', p: ['Elige el borrador y pásalo por encima.', 'Tócalo otra vez para cambiar su tamaño o borrar trazos completos.', 'Ctrl+Z trae de vuelta lo que borraste.'] },
    { id: 'corregir', n: 'Figuras perfectas a pulso', u: 'pen', q: 'Dibuja un círculo, un triángulo o una línea a mano y se endereza sola.', p: ['Con cualquier lápiz, dibuja la figura de un solo trazo.', 'Al terminar, deja el lápiz quieto medio segundo sin soltar.', 'Se convierte en una figura limpia. Si es una línea, sigue moviendo para ajustarla.', 'En la varita de la barra lo apagas o eliges qué tan bonita queda tu letra.'] },
    { id: 'figuras', n: 'Figuras y flechas', t: 'L A R O Y', u: 'rect', q: 'Líneas, flechas, rectángulos, elipses y triángulos, con trazo continuo o punteado.', p: ['Abre el grupo Figuras y elige una.', 'Arrastra para dibujarla. Con Mayús sale recta, cuadrada o redonda.', 'En Color y grosor eliges el trazo: continuo, discontinuo o punteado.'] },
    { id: 'texto', n: 'Texto con símbolos', t: 'T', u: 'text', q: 'Escribe con el teclado donde quieras, con π, √, ≤, ∞ y más a un toque.', p: ['Elige Texto y toca el lugar donde va.', 'Escribe. En la barra de arriba están los símbolos.', 'Toca afuera para terminar, y doble clic para editarlo después.'] },
    { id: 'seleccionar', n: 'Seleccionar y mover', t: 'V o S', u: 'lasso', q: 'Encierra con un lazo lo que quieras y muévelo, agrándalo, duplícalo o bloquéalo.', p: ['Con Selección libre (S), dibuja una línea alrededor de lo que quieres.', 'Arrastra para moverlo, o usa las esquinas para cambiar el tamaño.', 'En la barra que aparece encima puedes bloquearlo, duplicarlo o borrarlo.'] },
    { id: 'fondos', n: 'Fondos y pizarras', u: tocar('#btnBg'), q: 'Cuadrícula, renglones, puntos o plano, sobre blanco, crema, verde u oscuro.', p: ['Toca el botón de cuadrícula de la barra.', 'Elige el fondo y el color de la pizarra. Lo escrito se adapta para que siempre se lea.', 'Cada página puede tener el suyo.'] }
  ]],
  ['Matemáticas', [
    { id: 'graficas', n: 'Gráficas interactivas', t: 'F', u: 'func', q: 'Escribe la función y aparece con sus raíces, máximos, mínimos y cortes marcados.', p: ['Elige Graficar y arrastra un recuadro.', 'En el panel escribe, por ejemplo, f(x) = x^2 - 3.', 'Agrega otra función, un punto A = (2, 3) o una región y > x + 1.', 'Doble clic sobre la gráfica para volver a editarla.'] },
    { id: 'deslizadores', n: 'Deslizadores', u: 'func', q: 'Usa letras en vez de números y muévelas para ver cómo cambia la gráfica.', p: ['En una gráfica escribe a·x^2 + b.', 'Aparecen los deslizadores a y b: muévelos y mira la curva.', 'El botón ▶ los anima solos.'] },
    { id: 'amano', n: 'Fórmulas a mano', t: 'Q', u: enPizarra(() => { NUBE.formulaAMano(); }), q: 'Escribe la fórmula con el lápiz y se convierte en letra de libro.', p: ['Elige Fórmula, toca el lugar donde va y elige «A mano».', 'Escríbela, con fracciones, raíces y exponentes.', 'Si leyó mal un símbolo, tócalo debajo y elige el correcto.', 'También sirve con lo ya escrito: selecciona los trazos y toca «Convertir en fórmula».'] },
    { id: 'formulas', n: 'Fórmulas en LaTeX', t: 'Q', u: 'math', q: 'Matrices, integrales, sistemas y límites, con vista previa y botones.', p: ['Elige Fórmula y toca el lugar donde va.', 'Escribe en LaTeX o usa los botones de fracción, raíz, Σ, ∫ o matriz.', 'Enter la inserta. Doble clic para corregirla después.'] },
    { id: 'instrumentos', n: 'Regla, transportador y compás', t: 'C', u: 'ruler', q: 'Instrumentos que se mueven y giran sobre la pizarra, como los de verdad.', p: ['En el grupo Matemáticas, elige Regla o Transportador.', 'Arrástralo para moverlo y gíralo con el botón azul.', 'Dibuja pegado al borde de la regla y la línea sale recta.', 'Con el Compás: presiona en el centro, abre hasta el radio y gira.'] },
    { id: 'asistente', n: 'Asistente', u: tocar('#aiFab'), q: 'Pídele gráficas, fórmulas y figuras con tus palabras. Funciona sin internet.', p: ['Toca Asistente, abajo a la izquierda.', 'Escribe lo que quieres: «parábola con raíces en -1 y 1».', 'Sigue pidiendo: «agrégale la derivada» o «píntala de rojo».', 'Ctrl+Z quita la respuesta completa.'] },
    { id: 'ejercicios', n: 'Ejercicios paso a paso', u: tocar('#aiFab'), q: 'Ecuaciones, derivadas, integrales, límites y más, con el procedimiento.', p: ['Abre el Asistente.', 'Escribe el ejercicio: «resuelve x^2 - 5x + 6 = 0» o «integra x·cos(x)».', 'Lee el procedimiento y pásalo a la pizarra para explicarlo.', '«Analiza x^3 - 3x» saca dominio, raíces, máximos y mínimos.'] }
  ]],
  ['Dar clase', [
    { id: 'laser', n: 'Puntero láser', t: 'K', u: 'laser', q: 'Señala mientras explicas: el trazo brilla y desaparece solo.', p: ['Elige Puntero láser en el grupo Presentar, o presiona K.', 'Mueve o arrastra sobre lo que explicas.', 'Presiona K otra vez para volver a tu lápiz.'] },
    { id: 'cortina', n: 'Cortina', u: 'curtain', q: 'Tapa la página y revela el contenido poco a poco.', p: ['En el grupo Presentar, elige Cortina.', 'Arrástrala hacia abajo para ir mostrando.', 'Elígela otra vez para quitarla.'] },
    { id: 'foco', n: 'Foco', u: 'spot', q: 'Oscurece todo menos un círculo que sigue al puntero.', p: ['En el grupo Presentar, elige Foco.', 'Mueve el puntero hacia lo que quieres destacar.', 'Cambia el tamaño del círculo, o elígelo otra vez para quitarlo.'] },
    { id: 'flotante', n: 'Pizarra flotante', t: 'B', u: 'float', q: 'Una hoja aparte, encima de todo, para hacer cálculos sin dañar la clase.', p: ['Presiona B o elígela en el grupo Presentar.', 'Escribe en ella con el lápiz que tengas activo.', 'Muévela por la barra de arriba y fíjala con el pin.', '«Pasar a la pizarra» copia lo que hiciste a la página.'] },
    { id: 'plantillas', n: 'Plantillas', u: enPizarra(() => NUBE.plantillas()), q: 'Planos, ejercicio resuelto, planeador, Cornell, mapa mental, horario y más.', p: ['En el inicio toca Plantillas para empezar una pizarra con formato.', 'Dentro de una pizarra: Menú, Página con plantilla.', 'Escribe encima: lo impreso está bloqueado y no se daña.', 'Con cuenta, cualquier pizarra tuya puede ser plantilla desde sus tres puntos.'] },
    { id: 'temporizador', n: 'Temporizador', u: enPizarra(() => NUBE.abrirReloj()), q: 'Cuenta regresiva a la vista. En una pizarra compartida la ven todos.', p: ['Menú, Temporizador.', 'Elige los minutos o escribe los tuyos.', 'Puedes pausarlo o quitarlo desde el mismo reloj.'] },
    { id: 'clase', n: 'Modo clase', q: 'Todos ven lo que tú ves y tú decides quién escribe.', p: ['Comparte la pizarra y toca tu cuenta, arriba a la derecha.', 'Activa «Que todos vean lo que yo veo» para llevarlos contigo.', 'Activa «Solo yo puedo escribir» para que los demás miren.', 'Quien quiera participar levanta la mano ✋ y tú le das permiso.'] }
  ]],
  ['Trabajar con otros', [
    { id: 'compartir', n: 'Compartir con un enlace', q: 'Los demás entran sin cuenta. Tú decides si solo ven o también escriben.', p: ['Entra a tu cuenta y abre la pizarra.', 'Toca el botón de personas, arriba a la derecha.', 'Elige «Pueden ver» o «Pueden escribir» y copia el enlace.', 'Con «Solo yo» dejas de compartirla.'] },
    { id: 'vivo', n: 'Trabajo en vivo', q: 'Ves el cursor y los trazos de cada persona mientras los hace.', p: ['Comparte la pizarra con «Pueden escribir».', 'Cuando alguien entra, aparece su círculo arriba a la derecha.', 'Toca su círculo para seguirlo y ver la misma parte que esa persona.', 'Deshacer solo quita lo tuyo.'] },
    { id: 'comentarios', n: 'Comentarios', t: 'N', u: enPizarra(() => NUBE.comentar()), q: 'Deja una nota en un punto para corregir o preguntar sin rayar la pizarra.', p: ['Presiona N, o Menú, Comentar un punto.', 'Toca el lugar y escribe la nota.', 'Los demás responden ahí mismo y se marca como resuelta al terminar.', 'No sale al exportar a PDF o imagen.'] }
  ]],
  ['Guardar y ordenar', [
    { id: 'cuenta', n: 'Tus pizarras en todas partes', q: 'Con tu cuenta todo se guarda solo y lo abres desde cualquier dispositivo.', p: ['Toca Entrar y usa Google, o crea un usuario y contraseña.', 'Crea una pizarra: se guarda mientras escribes.', 'Vuelve a todas con el botón Inicio.', 'Sin cuenta también se guarda, pero solo en este dispositivo.'] },
    { id: 'carpetas', n: 'Carpetas', q: 'Ordena tus pizarras por materia, grupo o lo que quieras.', p: ['En el inicio toca Nueva carpeta y ponle nombre.', 'Arrastra una pizarra encima, o usa sus tres puntos: Mover a una carpeta.', 'Lo que crees dentro de una carpeta queda en ella.'] },
    { id: 'versiones', n: 'Versiones anteriores', q: 'Mira cómo estaba una pizarra y vuelve a ese momento.', p: ['En el inicio, toca los tres puntos de la pizarra.', 'Elige Versiones anteriores.', 'Vuelve a la que quieras o ábrela como copia. Lo actual también queda guardado.'] },
    { id: 'papelera', n: 'Papelera', q: 'Lo que borras se queda 30 días, por si lo necesitas de vuelta.', p: ['Borra una pizarra desde sus tres puntos.', 'Abre Papelera, al final del inicio o en su menú.', 'Toca la pizarra y elige Recuperar.'] },
    { id: 'exportar', n: 'Exportar a PDF o imagen', t: 'Ctrl+P', q: 'Entrega la clase completa en PDF, una página en PNG o el archivo editable.', p: ['Menú, Exportar todas las páginas a PDF.', 'Desde el inicio también: tres puntos de la pizarra, Exportar.', 'El archivo .pizarra se vuelve a abrir y editar después.'] },
    { id: 'pdf', n: 'Escribir sobre un PDF', u: enPizarra(() => M.abrirPDF()), q: 'Cada hoja se vuelve una página para resolver guías y calificar encima.', p: ['Arrastra el PDF a la ventana, o Menú, Abrir PDF como páginas.', 'Escribe encima: las hojas están bloqueadas y no se mueven.', 'Exporta a PDF para entregarlo con tus notas.'] },
    { id: 'imagenes', n: 'Imágenes', t: 'Ctrl+V', q: 'Pega una captura o arrastra una foto y escribe sobre ella.', p: ['Copia una imagen y presiona Ctrl+V en la pizarra.', 'Muévela y cambia su tamaño con Seleccionar.', 'La tinta siempre queda encima: puedes borrar sin dañar la imagen.'] }
  ]],
  ['Donde la necesites', [
    { id: 'celular', n: 'En el celular', q: 'Con el dedo escribes; con dos te mueves y haces zoom.', p: ['Abre la misma página en el celular.', 'Desliza la barra de abajo para ver todas las herramientas.', 'Pellizca para acercar. Doble toque para editar una fórmula o gráfica.'] },
    { id: 'instalar', n: 'Instalarla como app', u: enPizarra(() => M.installApp()), q: 'Queda en tu escritorio, abre en su propia ventana y funciona sin internet.', p: ['En Chrome o Edge: Menú, Instalar Mi Pizarra como app.', 'En iPhone o iPad: Safari, Compartir, Agregar a inicio.', 'Las versiones nuevas llegan solas.'] },
    { id: 'atajos', n: 'Atajos y tabletas gráficas', t: 'F1', u: enPizarra(() => M.showHelp()), q: 'Todo se puede hacer con una tecla. Con lápiz digital, la presión cambia el grosor.', p: ['Presiona F1 para ver todos los atajos.', 'Asigna teclas a los botones de tu tableta: 1 a 9 cambian de lápiz.', 'Alt + y Alt − cambian el grosor de lo que estés usando.'] }
  ]]
];
const TODAS = TEMAS.flatMap(([, l]) => l), foto = (c) => el('img', { src: `guia/${c.id}.webp`, alt: '', loading: 'lazy', decoding: 'async', width: 960, height: 600, draggable: false });
const carta = (c) => el('button', { clase: 'gu-carta', 'data-guia': c.id, onclick: () => abrir(c.id) }, el('span', { clase: 'in-mini' }, foto(c)), el('b', {}, c.n), el('small', {}, c.q));

/* ---------- En el inicio ---------- */
const MUESTRA = ['amano', 'graficas', 'vivo', 'asistente'];
let portada = null, pagina = null; // se arman una vez: el inicio se repinta seguido
NUBE.guiaPortada = (verTodo) => (portada ||= el('section', { clase: 'gu-portada' }, el('div', { clase: 'gu-tit' }, el('h2', {}, 'Conoce Mi Pizarra'), el('button', { clase: 'nv-link', onclick: verTodo }, `Ver las ${TODAS.length} características`)), el('div', { clase: 'in-reja' }, MUESTRA.map((i) => carta(TODAS.find((c) => c.id === i))))));
NUBE.guiaPagina = () => (pagina ||= el('div', { clase: 'gu-pagina' }, el('p', { clase: 'in-nota' }, 'Toca cualquiera para ver cómo se usa y probarla.'),
  el('nav', { clase: 'gu-temas', 'aria-label': 'Temas' }, TEMAS.map(([t], i) => el('button', { onclick: () => pagina.querySelectorAll('.gu-tema')[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }, t))),
  TEMAS.map(([t, l]) => el('section', { clase: 'gu-tema' }, el('h2', {}, t), el('div', { clase: 'in-reja' }, l.map(carta))))));

/* ---------- Cómo se usa ---------- */
const hoja = el('div', { id: 'guiaVer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cómo se usa', hidden: true, onclick: (e) => { if (e.target === hoja) cerrar(); } });
document.body.append(hoja);
let actual = -1, vuelve = null;
const pasos = (c) => el('ol', { clase: 'gu-pasos' }, c.p.map((t) => el('li', {}, t)));
function abrir(id) { if (hoja.hidden) vuelve = document.activeElement; actual = TODAS.findIndex((c) => c.id === id); hoja.hidden = false; pintar(); }
function pintar(foco) {
  const c = TODAS[actual], tema = TEMAS.find(([, l]) => l.includes(c))[0], mover = (d) => { actual = (actual + d + TODAS.length) % TODAS.length; pintar(d); };
  const antes = el('button', { clase: 'ib', title: 'Anterior', 'aria-label': 'Anterior', icono: 'left', onclick: () => mover(-1) }), sigue = el('button', { clase: 'ib', title: 'Siguiente', 'aria-label': 'Siguiente', icono: 'right', onclick: () => mover(1) });
  hoja.replaceChildren(el('div', { clase: 'gu-hoja' }, el('div', { clase: 'gu-foto' }, foto(c)), el('div', { clase: 'gu-tx' },
    el('header', {}, el('small', {}, tema), el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar', icono: 'x2', onclick: cerrar })),
    el('h2', {}, c.n), el('p', {}, c.q), pasos(c), c.t ? el('p', { clase: 'gu-tecla' }, 'Tecla: ', el('kbd', {}, c.t)) : null,
    el('footer', {}, antes, el('span', {}, `${actual + 1} de ${TODAS.length}`), sigue, c.u ? boton('Probar', () => probar(c), 'pri') : null))));
  (foco === -1 ? antes : foco === 1 ? sigue : hoja.querySelector('.nv-btn.pri') || sigue).focus({ preventScroll: true });
}
function cerrar() { hoja.hidden = true; hoja.replaceChildren(); if (vuelve && vuelve.isConnected) vuelve.focus({ preventScroll: true }); vuelve = null; }
addEventListener('keydown', (e) => {
  if (hoja.hidden) return; e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); hoja.querySelector(e.key === 'ArrowLeft' ? '[title=Anterior]' : '[title=Siguiente]').click(); }
  else if (e.key === 'Tab') { const l = [...hoja.querySelectorAll('button')], i = l.indexOf(document.activeElement), n = e.shiftKey ? i - 1 : i + 1; if (n < 0 || n >= l.length) { e.preventDefault(); l[n < 0 ? l.length - 1 : 0].focus(); } }
}, true);

/* ---------- Probar: la pizarra con los pasos al lado ---------- */
const ayuda = el('aside', { id: 'guiaPaso', 'aria-label': 'Pasos', hidden: true });
document.body.append(ayuda);
function probar(c) {
  cerrar(); if (NUBE.enInicio) NUBE.cerrarInicio(true); document.body.classList.remove('present');
  ayuda.replaceChildren(el('header', {}, el('b', {}, c.n), el('button', { clase: 'ib', title: 'Cerrar', 'aria-label': 'Cerrar los pasos', icono: 'x2', onclick: () => { ayuda.hidden = true; } })), pasos(c), boton('Volver a la guía', () => { ayuda.hidden = true; NUBE.verGuia(); }, 'chico'));
  ayuda.hidden = false;
  if (NUBE.soloVer && typeof c.u === 'string') { toast('Aquí solo puedes mirar: abre una pizarra tuya para probarla'); return; }
  setTimeout(() => { if (typeof c.u === 'string') M.usar(c.u); else c.u(); }, 60);
}
})();
