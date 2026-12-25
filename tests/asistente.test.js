// Pruebas del Asistente: qué entiende y qué responde.   node tests/asistente.test.js
const fs = require('fs'), path = require('path'), R = (f) => path.join(__dirname, '..', f);
global.window = {};
global.fetch = async (f) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(R(f))) });
for (const f of ['matematicas.js', 'ejercicios.js', 'red-neuronal.js']) require(R(f));
const red = window.RedNeuronal, g = { graficas: [{ funciones: ['x^2 - 4'], seleccionada: true }] };

// [mensaje, lo que debe entender, contexto]
const CASOS = [
  ['grafica x^2 - 3','grafica'],
  ['grafícame y = 2x + 1','grafica'],
  ['x^2 - 4x + 3','grafica'],
  ['y = 3x - 2','grafica'],
  ['parábola con raíces en -1 y 1 y un hueco en 3','describe'],
  ['recta con pendiente 2 que pase por (1, 3)','describe'],
  ['parábola con vértice en (1, 2)','describe'],
  ['quiero una función con máximo en (2, 5)','describe'],
['un plano cartesiano','plano'],
  ['fórmula general','formula'],
  ['escribe "Teorema de Pitágoras"','texto'],
  ['escribe "resuelve esto en casa"','texto'],
  ['pon el título Derivadas','texto'],
  ['dibuja un círculo rojo','figura'],
  ['dibuja un triángulo más grande','figura'],
  ['hola','charla'],
  ['qué puedes hacer?','charla'],
  ['cuéntame un chiste','charla'],
  ['gracias','charla'],
['2x + 1 = 5','resolver'],
  ['x^2=16','resolver'],
  ['x = 3','grafica'],
  ['x + y = 5 y x - y = 1','resolver'],
  ['2+2','calcular'],
  ['cuánto es 7 por 8?','calcular'],
  ['resuelbeme esta ecuacion: 3x+2=11','resolver'],
  ['Resuélveme x² − 5x + 6 = 0, por favor','resolver'],
  ['profe, ayúdeme con 3x - 9 = 0','resolver'],
  ['cuáles son las soluciones de x^2 - 9 = 0','resolver'],
['derivada de x^3','derivar'],
  ['derívala','derivar',g],
  ['agrégale la derivada','agregar',g],
  ['ponle también 2x+1','agregar',g],
  ['integra x^2 de 0 a 3','integrar'],
  ['área bajo x^2 entre 0 y 2','integrar'],
  ['límite de sen(x)/x cuando x tiende a 0','limite'],
  ['recta tangente a x^2 en x=1','tangente'],
  ['factoriza x^2-9','algebra'],
  ['tabla de valores de x^2','tabla'],
['analiza x^3 - 3x','analizar'],
  ['cuál es el dominio de sqrt(x-1)','analizar'],
  ['encuentra las raíces de x^2-5x+6','analizar'],
  ['marca sus raíces y vértice','analizar',g],
  ['dónde se cruzan x^2 y x+2','cruces'],
  ['bórralo','editar'],
  ['borra todo','editar'],
  ['deshaz','editar'],
  ['ponlo rojo','editar'],
  ['página nueva','editar'],
  ['cambia el fondo a puntos','editar'],
  ['pizarra negra','editar'],
['escribe la ecuación de la recta','formula'],
  ['fórmula a^2 + b^2 = c^2','formula'],
  ['el 20% de 150','calcular'],
  ['raíz cuadrada de 144','calcular'],
  ['grafica raiz de x','grafica'],
  ['tres círculos azules y una flecha roja','figura'],
  ['f(x)=x^2','grafica'],
  ['y > x + 1','grafica'],
  ['analízala','analizar',g],
  ['vértice','analizar',g],
  ['cuál es la hipotenusa si los catetos son 3 y 4','geometria'],
  ['cuánto vale f(3)','calcular',g]];

// [mensaje, trozo que debe tener la respuesta, contexto]
const RESPUESTAS = [
  ['resuelve x^2 - 5x + 6 = 0', 'x = 2 y x = 3'], ['x + y = 5 y x - y = 1', 'x = 3 y y = 2'], ['resuelve x^2 - 4 >= 0', '(-∞, -2] ∪ [2, ∞)'], ['resuelve 1/(x-1) = 2/(x^2-1)', 'No tiene soluciones reales'],
  ['resuelve sqrt(x+2) = x', 'x = 2.'], ['2x = 2x + 1', 'No tiene solución'], ['despeja y de 2x + 3y = 6', 'y = -2x/3 + 2'], ['deriva x^3 - 2x', '3x² - 2'], ['derivada de 1/(x^2+1) en x = 1', '-1/2'],
  ['integra x^2 de 0 a 3', 'vale 9'], ['integral de x e^x', 'x·e^x - e^x + C'], ['integral de 1/x de -1 a 1', 'No pude'], ['límite de sen(x)/x cuando x tiende a 0', 'es 1'], ['límite de 1/x cuando x tiende a 0', 'no existe'],
  ['factoriza x^3 - x', '(x - 1)(x + 1)'], ['simplifica (x^2-1)/(x-1)', 'x ≠ 1'], ['cuánto es 2/3 + 1/4', '11/12'], ['calcula el 15% de 80', '12'], ['analiza x^3 - 3x', 'Máximo en (-1, 2)'], ['dominio de sqrt(x-2)/(x-5)', '[2, 5) ∪ (5, ∞)'],
  ['analiza e^x', 'No corta el eje x'], ['recta tangente a x^2 en x = 1', 'y = 2x - 1'], ['dónde se cruzan x^2 y x + 2', '(-1, 1) y (2, 4)'], ['área de un círculo de radio 3', '9π'], ['derívala', "f'(x) = 2x", g]
];
(async () => {
  await red.cargar(); let mal = 0;
  const falla = (...x) => { mal++; console.log('✗', ...x); };
  for (const [m, q, c] of CASOS) { const i = red.intencion(m, c); if (i !== q) falla(m, '→', i, '· era', q); }
  for (const [m, q, c] of RESPUESTAS) { window.Ejercicios.olvidar(); const r = await red.responder(m, c); if (!r.texto.includes(q)) falla(m, '→', r.texto, '· faltó', q); }
  const n = (await red.responder('grafica x^2, agrégale la derivada y escribe "Clase 1"')).acciones.map((a) => a.tipo).join();
  if (n !== 'grafica,agregar_funcion,texto') falla('varios pedidos', n);
  console.log(mal ? `${mal} fallas` : `✓ ${CASOS.length + RESPUESTAS.length + 1} pruebas del Asistente`); process.exit(mal ? 1 : 0);
})();
