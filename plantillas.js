/* =====================================================================
   Mi Pizarra — plantillas listas para usar.
   Cada una es una función que devuelve sus páginas. Lo impreso va bloqueado
   (locked): se escribe encima y el borrador no lo toca; con Seleccionar se
   puede desbloquear. Para agregar otra, basta sumarla a la lista.
   ===================================================================== */
(() => {
'use strict';
const M = window.MiPizarra.interno, G = 40;
const TINTA = '#1d1d1f', GRIS = '#868e96', SUAVE = '#ced4da', AZUL = '#1971c2', ROJO = '#e03131', VERDE = '#2f9e44', MORADO = '#9c36b5', NARANJA = '#f08c00', PETROLEO = '#0c8599';
const linea = (x1, y1, x2, y2, c = GRIS, w = 2, t = 'line') => ({ t, x1, y1, x2, y2, c, w, locked: true });
const caja = (x, y, w, h, c = GRIS, g = 2, t = 'rect') => ({ t, x1: x, y1: y, x2: x + w, y2: y + h, c, w: g, locked: true });
const texto = (x, y, s, size = 22, c = TINTA) => ({ t: 'text', x, y, s, c, size, locked: true });
const plano = (x, y, w, h) => ({ t: 'plane', x1: x, y1: y, x2: x + w, y2: y + h, c: TINTA, w: 2, grid: true, ex: [], params: {}, u: G, kx: 1, ky: 1 });
const pagina = (bg, items) => ({ ...M.mkPage(), bg, items });
const campo = (x, y, w, s) => [texto(x, y, s, 20, GRIS), linea(x + s.length * 11 + 10, y + 24, x + w, y + 24, SUAVE)];

const LISTA = [
  { nombre: 'Plano cartesiano', hacer: () => [pagina('grid', [plano(0, 0, 20 * G, 14 * G)])] },
  { nombre: 'Cuatro planos', hacer: () => [pagina('grid', [0, 1, 2, 3].flatMap((i) => { const x = (i % 2) * 14 * G, y = Math.floor(i / 2) * 12 * G; return [texto(x, y, `${i + 1})`, 24), plano(x, y + G, 12 * G, 10 * G)]; }))] },
  { nombre: 'Ejercicio resuelto', hacer: () => [pagina('grid', [
    ...campo(0, 0, 900, 'Ejercicio:'), linea(0, 60, 900, 60, TINTA),
    texto(16, 80, 'Datos', 22, AZUL), texto(320, 80, 'Dibujo', 22, AZUL), caja(0, 70, 300, 290), caja(300, 70, 600, 290),
    texto(16, 380, 'Fórmulas', 22, AZUL), caja(0, 370, 300, 430), texto(320, 380, 'Procedimiento', 22, AZUL), caja(300, 370, 600, 430),
    texto(16, 818, 'Respuesta', 22, VERDE), caja(0, 808, 900, 90, VERDE, 3)
  ])] },
  { nombre: 'Planeador de clase', hacer: () => [pagina('blank', [
    texto(0, -70, 'Planeación de clase', 36), ...campo(0, 0, 440, 'Tema:'), ...campo(480, 0, 420, 'Fecha:'), ...campo(0, 50, 440, 'Grupo:'), ...campo(480, 50, 420, 'Duración:'),
    ...[['Objetivo', 110, MORADO], ['Inicio', 150, AZUL], ['Desarrollo', 260, VERDE], ['Cierre', 150, NARANJA], ['Materiales', 110, PETROLEO], ['Evaluación', 110, ROJO]].reduce(([l, y], [s, h, c]) => [[...l, caja(0, y, 900, h), linea(190, y, 190, y + h), texto(16, y + 16, s, 22, c)], y + h], [[], 110])[0]
  ])] },
  { nombre: 'Apuntes Cornell', hacer: () => [pagina('lines', [
    ...campo(0, -60, 560, 'Tema:'), ...campo(600, -60, 300, 'Fecha:'), linea(0, -10, 900, -10, ROJO), linea(260, -10, 260, 760, ROJO), linea(0, 760, 900, 760, ROJO),
    texto(8, 6, 'Ideas clave', 20, GRIS), texto(276, 6, 'Apuntes', 20, GRIS), texto(8, 774, 'Resumen', 20, GRIS), linea(0, 1000, 900, 1000, SUAVE)
  ])] },
  { nombre: 'Mapa mental', hacer: () => {
    const ramas = [[-560, -300, AZUL], [-640, -50, VERDE], [-560, 200, NARANJA], [300, -300, ROJO], [380, -50, MORADO], [300, 200, PETROLEO]];
    return [pagina('blank', [...ramas.map(([x, y, c]) => linea((x < 0 ? -1 : 1) * (y === -50 ? 170 : 150), y < -100 ? -40 : y > 100 ? 40 : 0, x < 0 ? x + 260 : x, y + 50, c, 4)), caja(-170, -80, 340, 160, TINTA, 4, 'ellipse'), ...ramas.map(([x, y, c]) => caja(x, y, 260, 100, c, 3)), texto(-34, -14, 'Tema', 26, GRIS)])];
  } },
  { nombre: 'Línea de tiempo', hacer: () => [pagina('blank', [linea(0, 0, 1200, 0, TINTA, 4, 'arrow'), ...[AZUL, VERDE, NARANJA, ROJO, MORADO].flatMap((c, i) => { const x = 100 + i * 230, s = i % 2 ? 1 : -1; return [caja(x - 9, -9, 18, 18, c, 5, 'ellipse'), linea(x, s * 12, x, s * 70, c), caja(x - 100, s > 0 ? 70 : -230, 200, 160, c, 2)]; })])] },
  { nombre: 'Diagrama de Venn', hacer: () => [pagina('blank', [caja(0, 0, 600, 600, AZUL, 4, 'ellipse'), caja(360, 0, 600, 600, ROJO, 4, 'ellipse'), texto(150, -50, 'Solo A', 26, AZUL), texto(710, -50, 'Solo B', 26, ROJO), texto(438, -50, 'Ambos', 26, MORADO)])] },
  { nombre: 'Cuadro comparativo', hacer: () => [pagina('blank', [caja(0, 0, 1000, 620, GRIS, 3), linea(0, 70, 1000, 70, GRIS, 3), linea(220, 0, 220, 620), linea(610, 0, 610, 620), ...[1, 2, 3, 4].map((i) => linea(0, 70 + i * 110, 1000, 70 + i * 110, SUAVE)), texto(16, 20, 'Criterio', 22, GRIS)])] },
  { nombre: 'Horario semanal', hacer: () => {
    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'], an = 190, al = 78, n = 8;
    return [pagina('blank', [caja(0, 0, 110 + an * 5, 50 + al * n, GRIS, 3), texto(16, 14, 'Hora', 20, GRIS), ...dias.flatMap((d, i) => [linea(110 + an * i, 0, 110 + an * i, 50 + al * n), texto(110 + an * i + 16, 12, d, 21, AZUL)]), ...Array.from({ length: n }, (_, i) => linea(0, 50 + al * i, 110 + an * 5, 50 + al * i, i ? SUAVE : GRIS))])];
  } }
];
M.NUBE.PLANTILLAS = LISTA;
})();
