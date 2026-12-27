# Mi Pizarra

Pizarra digital para dar clases, tutorías, explicar ideas, hacer lluvias de ideas o tomar notas a mano. Incluye herramientas especiales para matemáticas (planos cartesianos, gráficas tipo GeoGebra y símbolos), pero sirve para cualquier materia o tema. Es una página estática: abre `index.html` en Chrome o Edge (doble clic) o publícala en cualquier hosting estático.

## Instalar como app (Windows, Mac, Linux, Android)

Mi Pizarra es una app web instalable (PWA):

1. Abre https://lucianomejia.github.io/mi-pizarra/ en **Chrome** o **Edge**.
2. Menú ☰ → **Instalar Mi Pizarra como app**, o el ícono de instalar (⊕) en la barra de direcciones.
3. Queda en el menú Inicio y la barra de tareas, abre en su propia ventana y **funciona sin internet**.

Con la app instalada, los archivos `.pizarra` se pueden abrir con doble clic (en Windows: clic derecho → Abrir con → Mi Pizarra la primera vez).
Las actualizaciones llegan solas al publicar una nueva versión en GitHub Pages.
En iPhone/iPad: Safari → Compartir → «Agregar a inicio».

## Herramientas

| Tecla | Herramienta |
|---|---|
| V | Seleccionar y mover |
| S | Selección libre: dibuja un lazo alrededor de lo que quieres seleccionar |
| 1…9 | Lápices de la bandeja (P = último bolígrafo, M = último resaltador) |
| E | Borrador: Goma (corta lo que tocas) o Trazo completo |
| L / A / R / O / Y | Línea, flecha, rectángulo, elipse, triángulo (Mayús = recto/cuadrado). En su estilo eliges el trazo: continuo, discontinuo, punteado o raya y punto |
| G | Plano cartesiano |
| F | Graficar, tipo GeoGebra |
| T | Texto con barra de símbolos (π, √, ², ≤, ∞, θ, Σ, ∫, ℝ…) |
| Q | Fórmula (LaTeX) |
| C | Compás |
| K | Puntero láser |
| H / Espacio / Esc | Mover el lienzo (Esc siempre vuelve a la mano) |

## En el celular

- La barra de herramientas va **abajo**; deslízala de lado para ver todas. Deshacer y rehacer están al inicio.
- Las páginas van arriba. El zoom se hace **pellizcando con dos dedos**, que también sirven para moverte.
- **Doble toque** sobre una fórmula o una gráfica para editarla.
- Los paneles suben desde abajo y los menús se abren hacia arriba cuando no caben.
- Se puede instalar como app: en Android, Chrome → menú ⋮ → Instalar; en iPhone, Safari → Compartir → «Agregar a inicio».

## Tabletas gráficas y lápices digitales

Funciona con Wacom, Huion, XP-Pen, Surface Pen, etc.: la presión cambia el grosor y la punta borradora borra.
El botón lateral del lápiz mueve el lienzo. Todos los atajos están en Menú → **Atajos de teclado** (F1 o ?), en un panel a la derecha.

Atajos de una tecla para asignar a los botones de la tableta (ExpressKeys):

| Tecla | Acción |
|---|---|
| 1 … 9 | Elegir lápiz de la bandeja |
| . y , | Lápiz siguiente / anterior |
| + y − | Acercar / alejar donde está el lápiz |
| 0 | Zoom 100 % |
| Alt + / Alt − | Más / menos grosor del lápiz, borrador, figuras o texto |
| Alt + clic derecho y arrastrar | Como Photoshop: ← → tamaño, ↑ ↓ opacidad (Mac: Ctrl + Option + arrastrar) |
| E | Borrador |
| Esc | Mano de mover |
| Ctrl+Z / Ctrl+Y | Deshacer / rehacer |
| AvPág / RePág | Página siguiente / anterior |

Al cambiar de lápiz aparece un aviso con el lápiz activo, así no tienes que mirar la barra.

## Bandeja de lápices

Vienen 7 lápices listos: bolígrafo negro, azul y rojo, pluma caligráfica, marcador y dos resaltadores.
- Toca un lápiz para usarlo; **tócalo otra vez** para cambiar su tipo (Bolígrafo, Pluma, Marcador, Lápiz, Resaltador), color y grosor.
- **+** agrega un lápiz nuevo (hasta 12). Desde su menú puedes duplicarlo o eliminarlo.
- Cada lápiz tiene también su **opacidad** (10–100 %). Las figuras, el texto y las fórmulas usan la opacidad del menú de estilo.
- Al cambiar el grosor aparece una guía circular con el tamaño y color reales.
- La bandeja se recuerda entre sesiones.

## Fórmulas

Herramienta **Fórmula (Q)**: haz clic donde quieras y escribe en LaTeX, por ejemplo `\frac{-b \pm \sqrt{b^2-4ac}}{2a}`, o usa los botones (fracción, raíz, potencia, Σ, ∫, límite, matriz, sistema…). Se ve como en un libro, se adapta al color de la pizarra y sale en PNG/PDF. Doble clic para editarla.

## Barra de herramientas en grupos

Las herramientas están en grupos: **Selección**, **Lápices y resaltadores**, **Figuras**, **Matemáticas** y **Presentar**. El botón de cada grupo muestra una de sus herramientas: un toque la usa y otro toque abre el grupo completo. En el menú del grupo, el **pin** de cada herramienta la deja fija en la barra (o la quita). Lo que elijas se recuerda, y **Menú → Restablecer barra de herramientas** la deja como viene (solo tres bolígrafos y un resaltador fijos). Al pasar el mouse por cualquier herramienta aparece cómo funciona y su atajo.

## Instrumentos y presentación

En los grupos **Matemáticas** y **Presentar**:
- **Regla**: arrástrala para moverla y gírala con el botón azul o la rueda (Mayús = de 15° en 15°). Dibuja con cualquier lápiz pegado a uno de sus bordes y la línea sale perfectamente recta.
- **Transportador**: se mueve y gira igual; escala de 0° a 180° en ambos sentidos.
- **Compás (C)**: presiona en el centro, abre hasta el radio y gira para trazar el arco. Si sueltas sin girar, dibuja el círculo completo.
- **Cortina**: tapa la página y la arrastras hacia abajo para ir revelando.
- **Foco**: oscurece todo menos un círculo que sigue al puntero (tamaño S, M o L).
- **Pizarra flotante (B)**: una hoja auxiliar encima de todo para hacer cálculos aparte. Se arrastra por su barra y cambia de tamaño por la esquina; con el pin queda fija. Escribe con el lápiz activo, y también acepta figuras, planos y gráficas con funciones (doble clic sobre una gráfica para editarla); Seleccionar mueve lo que hiciste, la goma borra y la mano mueve su contenido (Ctrl + rueda hace zoom). El botón ◐ ajusta la opacidad del fondo para ver la pizarra de atrás. Tiene su propio deshacer, y **Pasar a la pizarra** copia lo escrito a la página actual. Se guarda con el archivo.

## Selección libre (lazo)

Con **S** (o el botón del lazo, junto a Seleccionar) dibuja a mano alrededor de lo que quieras: se selecciona todo lo que quede dentro, aunque tenga cualquier forma. Sin cambiar de herramienta puedes arrastrar la selección, cambiarle el tamaño desde las esquinas o usar la barra (bloquear, duplicar, orden, eliminar). Mayús suma a la selección y un toque sin dibujar selecciona lo que está debajo.

## Bloquear elementos

Con Seleccionar (V) toca un elemento: arriba aparece una barra con **Bloquear**, Duplicar, Traer al frente, Enviar atrás y Eliminar (también **Ctrl+L**).
Arrastra cualquiera de las cuatro esquinas de la selección para cambiarle el tamaño: trazos, fórmulas, textos, figuras, imágenes o varios elementos a la vez se escalan manteniendo su proporción (el grosor de los trazos también).
Lo bloqueado no se mueve, no se borra y queda debajo de la tinta (la goma no lo toca). Las imágenes y las gráficas también van siempre debajo de la tinta.

## PDFs

- **Menú → Abrir PDF como páginas…** o arrastra el PDF a la ventana: cada hoja se convierte en una página, ya bloqueada, para escribir encima.
- **Menú → Exportar esta página a PDF** guarda solo la página actual; **Exportar todas las páginas a PDF** (Ctrl+P) guarda la clase completa.

## Gráficas (tipo GeoGebra)

Elige **F**, arrastra un recuadro y escribe en el panel lateral:

| Escribe | Resultado |
|---|---|
| `f(x) = x^2 - 3` | función con nombre |
| `2sin(x)` | función rápida (se llama g, h…) |
| `a·x^2 + b` | crea deslizadores **a** y **b**, con botón ▶ para animarlos |
| `A = (2, 3)` o `(a, f(a))` | punto, fijo o móvil |
| `x = 2` | recta vertical |
| `y > x + 1`, `y <= x^2` | región sombreada |
| `g(x) = f'(x)` | derivada y funciones que usan otras |
| `{x < 0: -x, x^2}` | función a trozos (como en Desmos; lo último sin condición vale para el resto) |
| `x^2 {0 <= x <= 3}` | la función solo en ese tramo |

- Marca automáticamente **raíces, máximos, mínimos, corte con y e intersecciones**, con sus coordenadas.
- Pasa el mouse sobre una curva para leer el punto exacto.
- Con el panel abierto: arrastra dentro de la gráfica para moverla y usa la rueda para hacer zoom. También puedes elegir cuánto vale cada cuadro en x y en y.
- Doble clic sobre una gráfica (con Seleccionar) para volver a editarla.
- Con Seleccionar, arrastra cualquiera de sus cuatro esquinas para cambiarle el tamaño; los ejes no se mueven (Mayús la hace cuadrada).

## Corrección de trazo (botón de varita)

- **Mantener para corregir figura**: dibuja a mano una línea, círculo, rectángulo, triángulo o un ángulo y deja el lápiz quieto medio segundo al final. Se convierte en una figura limpia. Si es una línea, puedes seguir moviendo para ajustarla (se alinea a 0°, 45° y 90°).
- **Letra bonita**: No / Suave / Medio / Fuerte. Estabiliza la mano mientras escribes y pule el trazo al soltar.
- El bolígrafo y la pluma usan tinta con grosor variable según la velocidad (o la presión del lápiz digital) y puntas afinadas; la pluma imita una plumilla caligráfica.

## Imágenes

- **Ctrl+V** pega una imagen copiada (captura de pantalla, foto, ejercicio de un PDF…). También puedes arrastrar imágenes a la ventana o usar Menú → Insertar imagen.
- Las imágenes quedan **debajo de la tinta**: puedes escribir y borrar encima sin dañarlas.
- Con Seleccionar (V): arrastra para mover, usa cualquiera de las cuatro esquinas para cambiar el tamaño y Supr para eliminarla.

## Archivo

- Ctrl+S guarda la clase como `.pizarra`; Ctrl+O la abre. También puedes arrastrar un `.pizarra` a la ventana.
- Exporta la página actual a PNG o todas las páginas a PDF (Ctrl+P).
- Todo se autoguarda en el navegador: si cierras la pestaña, al volver sigue donde lo dejaste.

Otros atajos: Ctrl+Z / Ctrl+Y, Supr, Ctrl+C / V / D, Ctrl+A, AvPág / RePág, Ctrl+rueda para zoom, Tab para ocultar las barras, F1 para ver todos.

## Imágenes

- **Ctrl+V** pega una imagen copiada (captura de pantalla, foto, ejercicio de un PDF…). También puedes arrastrar imágenes a la ventana o usar Menú → Insertar imagen.
- Las imágenes quedan **debajo de la tinta**: puedes escribir y borrar encima sin dañarlas.
- Con Seleccionar (V): arrastra para mover, usa cualquiera de las cuatro esquinas para cambiar el tamaño y Supr para eliminarla.

## Cuentas, compartir y trabajar en vivo

Se puede usar sin cuenta, como siempre. Con cuenta (Google, o usuario y contraseña; Facebook, Microsoft y GitHub cuando se configuren) las pizarras se guardan solas y se abren desde cualquier dispositivo. Con cuenta, la app abre en el **inicio**: todas las pizarras con miniatura, para crear, buscar, ordenar, cambiar el nombre, duplicar, exportar, compartir o borrar, y un menú con lo demás (abrir archivos, novedades, instalar…). Se ordenan en **carpetas** (se pueden arrastrar), lo borrado queda 30 días en la **papelera** y cada pizarra guarda sus **versiones anteriores**: una copia cada 10 minutos mientras se escribe y otra antes de un borrado grande; se conservan todas las del último día, una por hora de la última semana y una por día hasta 60 días. En **Compartir** se elige si los demás solo ven o también escriben; quien recibe el enlace no necesita cuenta. Todos ven los trazos y cursores de los demás al momento (una flecha en el borde avisa de quien está fuera de la vista, y tocar su círculo sigue su pantalla), lo hecho sin conexión se envía al volver y Deshacer solo quita lo propio.

**Modo clase** (panel de la cuenta, en una pizarra compartida): el dueño puede hacer que todos vean lo que él ve, dejar que solo él escriba, darle permiso a cada persona (quien mira puede levantar la mano ✋) y poner un temporizador para todos. Si el dueño se va, a los 10 minutos vuelven los permisos del enlace.

El servidor está en `servidor/` (Go) y corre como la app `pizarra` de [Mis servicios](https://github.com/LucianoMejia/mis-servicios). Cada push a `main` que lo cambie publica una Release y Mis servicios la baja sola. Las claves de los proveedores van en el panel, en `apps/pizarra/.env` (ver `servidor/.env.example`), nunca aquí. Pruebas: `cd servidor && go test ./...` y `node tests/asistente.test.js`.

**Comentarios** (tecla N, o Menú → *Comentar un punto…*): una marca sobre la pizarra con su hilo de respuestas, para corregir o preguntar sin rayar encima. Se marcan como resueltos, se guardan con la pizarra y con el archivo `.pizarra`, y no salen al exportar a PNG o PDF. Quien solo puede ver los lee, pero no escribe.

## Guía de características

En el inicio, **Conoce Mi Pizarra** (o Menú → *Todo lo que puedes hacer*) muestra cada característica con su imagen y los pasos para usarla; **Probar** abre la pizarra con la herramienta lista y los pasos al lado. Los textos están en `guia.js`: al agregar algo nuevo a la app, súmalo ahí. Las imágenes se toman de la app misma con `guia/capturar.js` (arriba del archivo dice cómo).

## Fórmulas a mano

En **Fórmula** (Q) → *A mano* se escribe con el lápiz y sale en LaTeX; también se pueden seleccionar trazos ya hechos en la pizarra y tocar *Convertir en fórmula*. Todo se lee en el navegador, sin enviar nada y sin internet.

- `amano.js` separa los trazos en símbolos (una red pequeña, `modelo/amano.json`) y arma la estructura: fracciones, exponentes, subíndices, raíces, sumatorias e integrales. `escribir.js` es la pantalla. Pruebas: `node tests/amano.test.js`.
- Lee números, letras minúsculas, `+ − = ± ( ) < > ≤ ≥ / ÷ →`, `√ Σ ∫ π θ α ∞` y `sin cos tan log ln lim`. No lee mayúsculas ni matrices: esas van en LaTeX.
- Con letra de 12 personas que no se usaron para entrenar acierta el 96 % de los símbolos sueltos y el 86 % de las fórmulas completas (armadas con sus símbolos). Lo que falle se corrige tocando el símbolo.
- Para volver a entrenar: descarga [UJI Pen Characters (Version 2)](https://archive.ics.uci.edu/dataset/177) (Llorens et al., UCI, CC BY 4.0) y corre `node entrenamiento/amano.js ujipenchars2.txt /tmp/amano && python entrenamiento/amano.py /tmp/amano`; `node entrenamiento/amano-formulas.js ujipenchars2.txt` mide las fórmulas completas.

## Plantillas y temporizador

- En el inicio, **Plantillas** crea una pizarra con un formato listo; dentro de una pizarra, Menú → *Página con plantilla…* la agrega como página. Lo impreso está bloqueado: se escribe encima sin dañarlo. Con cuenta, cualquier pizarra puede ser una plantilla propia (tres puntos → *Usar como plantilla*). Para agregar otra a la app, súmala a la lista de `plantillas.js`.
- **Temporizador**: Menú → *Temporizador…*. Sirve también sin cuenta.

## Asistente

El botón **Asistente** abre un chat para pedir gráficas, fórmulas, textos y figuras escribiendo. Una red neuronal pequeña (sin librerías, funciona sin internet) decide qué pides, y luego se arma la función exacta. Entiende funciones escritas («grafica x^2 - 3 y 2x») y descritas con palabras: «parábola con raíces en -1 y 1 y un hueco en 3», «recta con pendiente 2 que pase por (1, 3)», «seno con amplitud 2 y periodo π». También «agrégale la derivada».

Resuelve ejercicios con procedimiento: «resuelve x^2 - 5x + 6 = 0», «x + y = 5 y x - y = 1», «deriva x^2 sen(x)», «integra x^2 de 0 a 3», «límite de sen(x)/x cuando x tiende a 0», «factoriza x^3 - x», «analiza x^3 - 3x», «tabla de valores de 2x + 1», «área de un círculo de radio 3». Acepta varios pedidos en un mensaje y cambios en la pizarra («bórralo», «ponlo rojo», «página nueva»). Todo lo que hace se deshace con un solo Ctrl+Z.

Cómo está hecho y cómo volver a entrenarla: [RED-NEURONAL.md](RED-NEURONAL.md).

## Publicar una versión nueva

1. En `script.js` agrega un bloque nuevo **arriba** de `CHANGELOGS` con la versión y sus cambios (emoji + texto). No borres los anteriores: quien se salte versiones verá todas las novedades que se perdió, y en Menú → Novedades está el historial completo.
2. En `index.html`, `sw.js` y las páginas que usan `legal.css` cambia el número de versión (`?v=…` y `VERSION`).
3. Haz commit y push. Quien ya usaba Mi Pizarra verá una sola vez, abajo a la derecha, las novedades de las versiones que no había visto (las personas nuevas no lo ven).

## Créditos

Hecho por **José Luciano Mejía Arias** · [Instagram](https://instagram.com/lucianomejia17) · [GitHub](https://github.com/LucianoMejia) · [LinkedIn](https://www.linkedin.com/in/jos%C3%A9-luciano-mej%C3%ADa-arias-a35806383/). También aparece en Menú → Acerca de Mi Pizarra.

## Archivos

- `index.html` — estructura
- `styles.css` — tokens de color, sombras y movimiento (los mismos de mi-qr)
- `script.js` — lienzo, herramientas, reconocimiento de figuras, exportación y API `window.MiPizarra` para el asistente
- `asistente.js` — botón y chat del asistente · `red-neuronal.js` — la red y el intérprete de descripciones ([guía](RED-NEURONAL.md))
- `matematicas.js` — álgebra y cálculo exactos · `ejercicios.js` — saca el ejercicio del mensaje y arma el procedimiento
- `inicio.js`, `inicio.css` — pantalla de inicio con todas las pizarras
- `nube.js`, `nube.css` — cuentas, compartir y trabajo en vivo · `servidor/` — su servidor · `tests/` — pruebas del Asistente
- `modelo/intenciones.json` — pesos de la red · `entrenamiento/` — `entrenar.py` y `frases.txt` para volver a entrenarla
- `acerca.html`, `privacidad.html`, `terminos.html`, `legal.css` — qué es la app, política de privacidad y términos (los pide Google para «Continuar con Google»). Si cambia qué datos se guardan o con quién se comparten, hay que actualizarlos y cambiar su fecha
- `manifest.webmanifest`, `sw.js` — app instalable y modo sin conexión
- `logo.svg`, `icon-*.png`, `favicon.ico` — íconos · `og-image.jpg` — vista previa al compartir el link
- `vendor/mathjax` (fórmulas) y `vendor/pdfjs` (PDFs) — librerías incluidas para que funcione sin internet; se cargan solo cuando se usan
