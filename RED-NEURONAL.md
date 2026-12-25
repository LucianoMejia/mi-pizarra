# Red neuronal del Asistente — guía de integración

Rama: `feat/red-neuronal`

Mi Pizarra ya tiene el **botón Asistente** (abajo a la izquierda; en celular, el botón redondo con ✦ sobre la barra) y el **chat**. Falta la red neuronal: tu trabajo va **solo en `red-neuronal.js`**. El chat y el dibujo en la pizarra ya están hechos.

```
Usuario escribe ──► asistente.js ──► RedNeuronal.responder(mensaje, contexto)
                                              │
                                              ▼   (tu red)
                                   { texto, acciones: [...] }
                                              │
          pizarra ◄── MiPizarra.ejecutar(acciones) ◄──┘
```

La red **no dibuja**: solo decide *qué* hay que hacer y lo devuelve como acciones JSON. Mi Pizarra las dibuja, las coloca en un hueco libre, las selecciona y las deja en **un solo paso de deshacer** (Ctrl+Z quita la respuesta completa).

## Archivos

| Archivo | Qué es | ¿Lo tocas? |
|---|---|---|
| `red-neuronal.js` | La red en el navegador y el intérprete de descripciones | **Sí, aquí trabajas** |
| `modelo/intenciones.json` | Pesos de la red (lo genera `entrenar.py`) | No a mano |
| `entrenamiento/` | `entrenar.py` (Python + numpy) y `frases.txt` con los ejemplos | Sí, para mejorarla |
| `asistente.js` | Botón y chat | No |
| `script.js` (al final) | API pública `window.MiPizarra` | No (pídelo si te falta una acción) |
| `styles.css` (al final) | Estilos del chat | No |

## Cómo está hecha

1. **La red decide qué pide el usuario.** Es una red pequeña (entrada de n-gramas de letras → 40 neuronas → 19 salidas) entrenada en Python con numpy. Clasifica el mensaje en `grafica`, `describe`, `agregar`, `plano`, `formula`, `texto`, `figura`, `charla`, `editar` o un ejercicio (`resolver`, `derivar`, `integrar`, `limite`, `tangente`, `algebra`, `calcular`, `tabla`, `analizar`, `cruces`). Las palabras que no dejan duda («factoriza», «derivada de») se deciden antes con reglas. Pesa ~390 KB, corre en el navegador sin librerías y funciona sin internet. Aguanta errores de escritura («grafik», «parabola», sin tildes).
2. **Después se sacan los datos.** Si es `describe` («cuadrática con cortes en -1 y 1 y un hueco en 3»), `red-neuronal.js` lee raíces, vértice, puntos, pendiente, asíntotas, huecos, amplitud, periodo, base y desplazamientos, y arma la función exacta para el motor de gráficas (`f(x) = a(x + 1)(x - 1)(x - 3)/(x - 3)`, el deslizador `a = 1` y el punto del hueco). Cuando los datos no alcanzan para una sola función, deja un deslizador. Cuando se contradicen, lo explica en vez de graficar.

3. **Los ejercicios los resuelve álgebra exacta, no la red.** `ejercicios.js` saca la expresión del mensaje y `matematicas.js` (fracciones y raíces exactas, derivadas, integrales, polinomios, límites) hace la cuenta y el procedimiento. Las integrales se comprueban derivando antes de mostrarlas. Pruebas: `node tests/asistente.test.js`.

Si el modelo no carga (por ejemplo, abriendo `index.html` con doble clic), el chat sigue funcionando con palabras clave.

**Volver a entrenar:** agrega frases a `entrenamiento/frases.txt` (formato `intencion | frase`) y corre

```bash
pip install numpy
python entrenamiento/entrenar.py
```

Muestra el acierto con frases que no vio y guarda `modelo/intenciones.json`. Si cambias cómo se convierte el texto en números (`normalizar`, `rasgos`), cámbialo igual en `entrenar.py` y en `red-neuronal.js`.

Desde la consola: `RedNeuronal.clasificar('parábola con vértice en (1, 2)')` y `RedNeuronal.interpretar('cúbica con raíces en -2, 0 y 3')`.

**Huecos:** un punto que cae donde la función no existe pero sí a los lados (0/0, como en `(x - 3)/(x - 3)`) se dibuja vacío, como en los libros. Lo hace `script.js` solo; no hay que marcarlo.

## 1. El contrato

`red-neuronal.js` debe dejar esto en `window.RedNeuronal`:

```js
window.RedNeuronal = {
  nombre: 'Red neuronal',     // se muestra en el chat cuando estado = 'lista'
  estado: 'sin-conectar',     // 'demo' | 'sin-conectar' | 'cargando' | 'lista' | 'error'

  async cargar() {            // se llama UNA vez, al abrir el chat por primera vez
    this.estado = 'cargando';
    // ... cargar pesos, vocabulario, worker ...
    this.estado = 'lista';
  },

  async responder(mensaje, contexto) {   // cada mensaje del usuario
    return {
      texto: 'Aquí está la gráfica.',                       // lo que se ve en el chat
      acciones: [{ tipo: 'grafica', funciones: ['x^2 - 3'] }] // lo que se dibuja (puede ser [])
    };
  }
};
```

- Si `cargar()` lanza un error, el chat muestra «La red no pudo cargar» (punto rojo).
- Si `responder()` lanza un error, el chat muestra un mensaje de error y lo deja en la consola.
- El chat espera tu promesa y muestra «Pensando…» mientras tanto.

## 2. Las acciones

Medidas en **cuadros** de la cuadrícula (1 cuadro = 40 px a 100 % de zoom). Lo que no pongas toma un valor razonable.

| tipo | campos | ejemplo |
|---|---|---|
| `grafica` | `funciones: string[]`, `ancho?`, `alto?` | `{ tipo: 'grafica', funciones: ['f(x) = x^2', 'y = 2x + 1'] }` |
| `agregar_funcion` | `funcion: string` | `{ tipo: 'agregar_funcion', funcion: 'g(x) = sin(x)' }` (va a la gráfica seleccionada o a la última; si no hay, crea una) |
| `formula` | `latex: string` | `{ tipo: 'formula', latex: '\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}' }` |
| `texto` | `texto: string`, `tamano?`, `color?` | `{ tipo: 'texto', texto: 'Vértice en (0, −3)' }` |
| `figura` | `forma: 'rect' \| 'ellipse' \| 'triangle' \| 'line' \| 'arrow'`, `ancho?`, `alto?`, `color?` | `{ tipo: 'figura', forma: 'ellipse', ancho: 4, alto: 4 }` |

| `borrar`, `color`, `escalar` | `que?: 'seleccion' \| 'todo' \| 'ultimo' \| 'graficas' \| 'textos' \| 'formulas' \| 'figuras'`, `color`, `factor` | `{ tipo: 'color', color: '#e03131' }` |
| `quitar_funcion`, `deshacer`, `rehacer` | | `{ tipo: 'deshacer' }` |
| `pagina` | `a: 'nueva' \| 'siguiente' \| 'anterior' \| número` | `{ tipo: 'pagina', a: 'nueva' }` |
| `fondo` | `fondo?: 'blank' \| 'grid' \| 'lines' \| 'dots' \| 'plane'`, `tablero?: 'white' \| 'cream' \| 'chalk' \| 'dark'` | `{ tipo: 'fondo', tablero: 'chalk' }` |

Una `grafica` sin funciones (`funciones: []`) es un plano cartesiano vacío.

### Qué entiende una función (el mismo motor del panel de gráficas)

- Funciones: `x^2 - 3`, `f(x) = 2x + 1`, `y = sin(x)`, `g(x) = f(x) + 1`, `f'(x)` (derivada).
- Desigualdades: `y > x`, `y <= x^2`.
- Recta vertical: `x = 2`.
- Puntos: `A = (1, 2)`, `(3, -1)`.
- Deslizadores: `a = 2` y luego `y = a x^2`.
- Funciones: `sin sen cos tan asin acos atan sinh cosh tanh sqrt raiz cbrt abs ln log exp floor ceil round sign sec csc cot`.
- Constantes: `pi`, `e`. Multiplicación implícita: `2x`, `3sin(x)`. También acepta `π`, `√`, `²`, `·`.

Si una función no se puede leer, el chat lo avisa en rojo («No pude leer: …»). Si **ninguna** función de una `grafica` se puede leer, no se crea la gráfica.

## 3. El contexto que recibes

```js
{
  pagina: 1, paginas: 3,
  graficas: [{ funciones: ['f(x) = x^2'], seleccionada: true }],
  textos: ['Teorema de Pitágoras'],      // últimos 10
  formulas: ['a^2 + b^2 = c^2'],          // últimos 10
  seleccion: ['plane'],                   // tipos de lo seleccionado
  historial: [{ rol: 'usuario', texto: '…' }, { rol: 'asistente', texto: '…' }]  // últimos 10
}
```

Sirve para casos como «agrégale la derivada»: miras `contexto.graficas` y devuelves `{ tipo: 'agregar_funcion', funcion: "f'(x)" }`.

## 4. Cómo probar

Abre la app con un servidor local (el service worker y los `fetch` del modelo no funcionan con `file://`):

```bash
git fetch && git switch feat/red-neuronal
python -m http.server 8000      # y abre http://localhost:8000
```

Desde la consola del navegador puedes probar las acciones sin la red:

```js
MiPizarra.ejecutar([{ tipo: 'grafica', funciones: ['x^2 - 3', '2x'] }]);
MiPizarra.contexto();
MiPizarra.acciones;            // ['grafica', 'agregar_funcion', 'texto', 'formula', 'figura']
await RedNeuronal.responder('grafica x^2', MiPizarra.contexto());
```

> Consejo: el service worker guarda los archivos para usar sin internet. Mientras desarrollas, en DevTools → Application → Service Workers marca **Update on reload** (o Bypass for network) para ver tus cambios.

## 5. Cómo hacer que la red cree gráficas

La forma más sencilla y que funciona con una red **pequeña** es separar el problema en dos:

1. **Intención** (clasificación): ¿qué quiere el usuario? → `graficar`, `agregar_funcion`, `plano`, `formula`, `texto`, `figura`, `charla` (saludo / no entendí).
2. **Datos** (extracción): la expresión matemática, el texto, la forma…

Luego conviertes intención + datos en acciones con un `switch`. Así la red nunca inventa JSON inválido.

```js
async responder(mensaje, contexto) {
  const intencion = await this.clasificar(mensaje);          // tu red
  const expr = extraerExpresion(mensaje);                    // regex o una 2.ª red que etiquete tokens
  switch (intencion) {
    case 'graficar':        return { texto: 'Aquí está la gráfica.', acciones: [{ tipo: 'grafica', funciones: dividir(expr) }] };
    case 'agregar_funcion': return { texto: 'Listo, la agregué.',    acciones: [{ tipo: 'agregar_funcion', funcion: expr }] };
    case 'plano':           return { texto: 'Aquí tienes el plano.', acciones: [{ tipo: 'grafica', funciones: [] }] };
    case 'formula':         return { texto: 'Escribí la fórmula.',   acciones: [{ tipo: 'formula', latex: expr }] };
    case 'texto':           return { texto: 'Listo.',                acciones: [{ tipo: 'texto', texto: entreComillas(mensaje) }] };
    default:                return { texto: 'Puedo graficar funciones, escribir fórmulas y dibujar figuras.', acciones: [] };
  }
}
```

**Clasificador de intención en el navegador (TensorFlow.js)** — sugerido:

- Datos: unas 50–200 frases por intención, en español y con errores de escritura reales («grafica», «graficame», «dibujame la parabola», «hazme el plano»…). Quita tildes y pasa a minúsculas antes de entrenar.
- Entrada: bolsa de palabras o n-gramas de caracteres (aguanta mejor los errores) → `Dense(64, relu)` → `Dropout` → `Dense(n_intenciones, softmax)`.
- Entrena en Python (Keras) o en el navegador, y exporta a `modelo/model.json` + pesos con `tensorflowjs_converter`.
- Si la confianza de la mejor intención es baja (< 0,6), responde como `charla` en vez de adivinar.
- Para la expresión, un regex que tome lo que va después del verbo funciona sorprendentemente bien; ya hay uno en el modo demo (`separarFunciones`) que puedes reutilizar.

**Otras opciones**, si quieren ir más allá:

- **Texto → JSON** con un modelo seq2seq pequeño: más flexible («grafica una parábola que abra hacia abajo con vértice en 2»), pero necesita más datos. Valida el JSON antes de devolverlo.
- **Servidor** (Python/PyTorch) que reciba el mensaje por `fetch` y devuelva `{ texto, acciones }`. GitHub Pages es estático, así que el servidor va aparte (Render, Railway, Hugging Face Spaces…) y necesita CORS.

## 6. Reglas para que no se rompa nada

- **No uses `innerHTML` con texto del usuario.** El chat ya usa `textContent`; tú solo devuelves strings.
- **Carga perezosa:** carga el modelo en `cargar()`, no al abrir la página. Quien no abra el chat no debe descargar nada.
- **Que no se trabe la pizarra:** si la inferencia tarda más de ~50 ms, córrela en un Web Worker.
- **Librerías:** guárdalas en `vendor/` (como MathJax y pdf.js), no desde un CDN, para que funcione sin internet.
- **Peso:** intenta que el modelo pese menos de ~5 MB. Pon sus archivos en `modelo/`.
- **Sin internet:** si quieren que el asistente funcione offline, agreguen los archivos del modelo y la librería a `SHELL` en `sw.js`.
- `script.js`, `asistente.js` y `styles.css` ya están listos; si necesitas otra acción (por ejemplo, borrar o mover algo), pídela y se agrega a `MiPizarra`.

## 7. Al terminar

1. Cambia `estado` a `'lista'` y `nombre` a lo que quieran mostrar; borra las reglas del modo demo.
2. Sube la versión como en el resto de la app (`?v=` y «Versión X» en `index.html`, `VERSION`/`SHELL` en `sw.js`, y un bloque nuevo arriba de `CHANGELOGS` en `script.js`). Sugerencia: **1.5.0** — «✦ Asistente: pídele gráficas, fórmulas y figuras escribiendo».
3. Commit en español (`feat: … (v1.5.0)`) y Pull Request de `feat/red-neuronal` a `main`.
