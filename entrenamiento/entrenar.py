"""
Entrena la red que decide qué pide el usuario en el chat del Asistente.

    python entrenamiento/entrenar.py

Lee entrenamiento/frases.txt, genera más ejemplos con plantillas y con errores
de escritura, entrena una red de una capa oculta y guarda modelo/intenciones.json.
red-neuronal.js carga ese archivo y hace la misma cuenta en el navegador.

Solo necesita numpy (pip install numpy).
"""
import json
import random
import re
import unicodedata
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
SALIDA = AQUI.parent / 'modelo' / 'intenciones.json'

DIM = 1024       # largo del vector de entrada (n-gramas con hashing)
OCULTA = 32
EPOCAS = 40
SEMILLA = 7

random.seed(SEMILLA)
np.random.seed(SEMILLA)


# ---------------------------------------------------------------------------
# Texto -> vector. OJO: red-neuronal.js hace exactamente lo mismo; si cambias
# algo aquí, cámbialo allá también.

def normalizar(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = re.sub('[̀-ͯ]', '', s)
    s = re.sub('[0-9]', '0', s)
    return re.sub(r'\s+', ' ', s).strip()


def fnv(s):
    h = 2166136261
    for c in s:
        h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    return h


def rasgos(texto):
    t = ' ' + normalizar(texto) + ' '
    v = np.zeros(DIM, dtype=np.float32)
    for n in (2, 3, 4):
        for i in range(len(t) - n + 1):
            v[fnv(t[i:i + n]) % DIM] = 1
    for palabra in t.split():
        v[fnv('#' + palabra) % DIM] = 1
    total = v.sum()
    return v / np.sqrt(total) if total else v


# ---------------------------------------------------------------------------
# Datos

def leer_frases():
    datos = []
    for linea in (AQUI / 'frases.txt').read_text(encoding='utf-8').splitlines():
        linea = linea.strip()
        if not linea or linea.startswith('#') or '|' not in linea:
            continue
        intencion, frase = (x.strip() for x in linea.split('|', 1))
        datos.append((frase, intencion))
    return datos


def numero():
    return random.choice([str(random.randint(-6, 6)), str(random.randint(1, 9)), f'{random.randint(1, 5)}/{random.randint(2, 4)}', '0'])


def punto():
    return f'({numero()}, {numero()})' if random.random() < .7 else f'({numero()},{numero()})'


def expresion():
    a, b, c = random.randint(1, 5), random.randint(-5, 5), random.randint(1, 9)
    return random.choice([
        f'x^2 - {c}', f'{a}x + {c}', f'x^3 - {a}x', f'{a}x^2 + {b}x - {c}', f'sin({a}x)', f'cos(x) + {c}',
        f'sqrt(x + {c})', 'ln(x)', f'{a}^x', 'e^x', '|x|', f'1/(x - {c})', f'tan(x)', f'raiz(x)',
        f'y = {a}x - {c}', f'f(x) = x^2 + {c}', f'y = -x^2', f'g(x) = {a}sin(x)', f'y > {a}x', f'y <= x^2',
        f'x^2 y {a}x + {c}', f'sen(x) y cos(x)', f'{a}x^4 - x^2', f'(x - {a})(x + {c})',
    ])


VERBOS = ['grafica', 'graficame', 'grafíca', 'dibuja', 'dibújame', 'traza', 'haz la grafica de', 'hazme', 'muéstrame',
          'quiero ver', 'quiero graficar', 'me puedes graficar', 'puedes dibujar', 'necesito', 'pon', 'grafique', '', '', '']

TIPOS = ['una parábola', 'una función cuadrática', 'la cuadrática', 'una recta', 'una función lineal', 'una cúbica',
         'una función', 'una exponencial', 'una función logarítmica', 'un seno', 'una función seno', 'un coseno',
         'una racional', 'una hipérbola', 'una función valor absoluto', 'una raíz cuadrada', 'un polinomio de grado 4',
         'una función de segundo grado', 'una parabola', 'una cuadratica', 'una linea recta', 'un logaritmo']

CONDICIONES = [
    'con raíces en {n} y {n}', 'que corte el eje x en {n} y {n}', 'con cortes en {n}, {n}', 'con dos puntos de corte en {n} y {n}',
    'con vértice en {p}', 'que pase por {p}', 'que pase por {p} y {p}', 'con pendiente {n}', 'que abra hacia abajo',
    'que abra hacia arriba', 'con un hueco en x = {n}', 'que tenga un hueco en {n}', 'con asíntota vertical en x = {n}',
    'con asíntota horizontal en y = {n}', 'con amplitud {n} y periodo {n}', 'con mínimo en {p}', 'con máximo en {p}',
    'desplazada {n} unidades a la derecha', 'corrida {n} hacia arriba', 'que corte el eje y en {n}', 'creciente',
    'decreciente', 'con base {n}', 'con raíz doble en {n}', 'que toque el eje x en {n}', 'que empiece en {p}',
    'que pase por el origen', 'con ordenada al origen {n}', 'con ceros en {n}, {n} y {n}',
]

PLANTILLAS = {
    'grafica': lambda: f'{random.choice(VERBOS)} {random.choice(["", "la función ", "la gráfica de "])}{expresion()}',
    'describe': lambda: ' '.join([
        random.choice(VERBOS), random.choice(TIPOS),
        f' {random.choice([" y ", ", ", " que ", " "])} '.join(
            random.choice(CONDICIONES).replace('{n}', '{}').replace('{p}', '{}') for _ in range(random.randint(1, 3)))
    ]),
    'agregar': lambda: random.choice([
        f'agrégale {expresion()}', f'añade {expresion()} a la gráfica', f'ponle también {expresion()}',
        f'en la misma gráfica pon {expresion()}', f'agrega la función {expresion()}', 'agrégale la derivada',
        'añade la derivada', 'ponle la segunda derivada', f'súmale {expresion()}', f'agrega a la gráfica {random.choice(TIPOS)} '
        f'{random.choice(CONDICIONES)}', f'agrega otra: {expresion()}', f'mételo en la misma gráfica: {expresion()}',
    ]),
    'plano': lambda: random.choice([
        'un plano cartesiano', 'hazme un plano', 'dibuja los ejes', 'pon un plano', 'plano vacío', 'necesito un plano cartesiano',
        'crea unos ejes', 'dame un plano', 'quiero un plano para graficar', 'ejes coordenados', 'un plano xy', 'plano cartesiano grande',
    ]),
    'formula': lambda: random.choice([
        'fórmula ' + random.choice(['a^2 + b^2 = c^2', 'e = mc^2', r'\frac{1}{2}', r'x = \sqrt{y}', r'\int x dx', 'F = ma']),
        'escribe la fórmula ' + random.choice(['general', 'cuadrática', 'de la pendiente', 'del área del círculo', 'de la distancia']),
        f'pon la ecuación {random.choice(["cuadrática", "de la recta", "general"])}', 'el teorema de pitágoras como fórmula',
        'escríbelo en latex', f'ecuación: {random.choice(["y = mx + b", "a^2 + b^2 = c^2", "v = d/t"])}',
    ]),
    'texto': lambda: random.choice([
        f'escribe "{random.choice(["Tarea", "Ejercicio 3", "Teorema de Pitágoras", "Hola", "Clase de hoy", "Funciones"])}"',
        f'pon el título {random.choice(["Derivadas", "Límites", "Repaso", "Examen final"])}',
        f'anota {random.choice(["que mañana hay quiz", "la tarea", "esto: repasar"])}',
        f'escribe {random.choice(["hola a todos", "bienvenidos", "mi nombre", "la fecha"])}', 'pon un texto que diga ejercicio 1',
    ]),
    'figura': lambda: f'{random.choice(["dibuja", "haz", "pon", "dibújame", "traza", "hazme", ""])} '
                      f'{random.choice(["un círculo", "un cuadrado", "una flecha", "un triángulo", "un rectángulo", "una línea", "una circunferencia", "una elipse", "un óvalo", "un segmento"])}'
                      f'{random.choice(["", "", " grande", " pequeño", " rojo"])}',
    'charla': lambda: random.choice([
        'hola', 'gracias', 'qué puedes hacer', 'ayuda', 'cómo funcionas', 'buenas', 'quién eres', 'jajaja', 'ok', 'vale', 'no entiendo',
        'chao', 'qué hora es', 'cuéntame un chiste', 'muchas gracias', 'perfecto', 'genial', 'hola, cómo estás', 'eres un robot?',
        'buenas tardes', 'excelente', 'no sé', 'que eres', 'me ayudas?', 'dale',
    ]),
}


def rellenar(frase):
    # Las plantillas de describe dejan {} donde va un número o un punto.
    while '{}' in frase:
        frase = frase.replace('{}', punto() if random.random() < .3 else numero(), 1)
    return frase


def con_errores(frase):
    """Errores de escritura típicos: sin tildes, una letra de menos, dos letras cambiadas, mayúsculas."""
    s = list(frase)
    for _ in range(random.randint(0, 2)):
        if len(s) < 4:
            break
        i = random.randrange(len(s) - 1)
        if random.random() < .5:
            del s[i]
        else:
            s[i], s[i + 1] = s[i + 1], s[i]
    s = ''.join(s)
    if random.random() < .5:
        s = unicodedata.normalize('NFD', s)
        s = re.sub('[̀-ͯ]', '', s)
    if random.random() < .2:
        s = s.capitalize()
    return s


def armar_datos(por_intencion=500):
    escritas = leer_frases()
    datos = []
    for frase, intencion in escritas:
        datos.append((frase, intencion))
        datos.extend((con_errores(frase), intencion) for _ in range(4))
    for intencion, plantilla in PLANTILLAS.items():
        for _ in range(por_intencion):
            frase = re.sub(r'\s+', ' ', rellenar(plantilla())).strip()
            datos.append((con_errores(frase) if random.random() < .4 else frase, intencion))
    random.shuffle(datos)
    return datos


# Frases que NO están en el entrenamiento: sirven para ver si la red generaliza.
PRUEBA = [
    ('grafícame la función x^2 - 5x + 6', 'grafica'), ('y = 4 - x^2', 'grafica'), ('dibuja cos(x) y sin(x)', 'grafica'),
    ('traza 3x - 1', 'grafica'), ('quiero ver e^(-x)', 'grafica'),
    ('quiero una parábola que corte en -3 y 3', 'describe'), ('recta que pase por (1,1) y (3,7)', 'describe'),
    ('dibujame una cubica con ceros en 0, 1 y 2', 'describe'), ('función racional con asíntota en x = -2', 'describe'),
    ('parábola con vértice en (3, 2) que abra hacia abajo', 'describe'), ('una exponencial decreciente', 'describe'),
    ('grafica una cuadrática con raíces -2 y 4 y un hueco en 0', 'describe'),
    ('agrégale la derivada a f', 'agregar'), ('ponle también y = 2', 'agregar'), ('añádele cos(x)', 'agregar'),
    ('un plano por favor', 'plano'), ('hazme unos ejes', 'plano'),
    ('fórmula general de la cuadrática', 'formula'), ('escribe la ecuación de la recta', 'formula'),
    ('escribe "Unidad 2"', 'texto'), ('pon el título Trigonometría', 'texto'),
    ('dibuja un círculo grande', 'figura'), ('hazme una flecha', 'figura'),
    ('hola, buenas', 'charla'), ('gracias profe', 'charla'), ('qué sabes hacer?', 'charla'),
]


# ---------------------------------------------------------------------------
# Red: entrada (DIM) -> oculta (OCULTA, relu) -> salida (softmax)

def softmax(z):
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def entrenar(X, y, k):
    W1 = np.random.randn(DIM, OCULTA).astype(np.float32) * np.sqrt(2 / DIM) * 4
    b1 = np.zeros(OCULTA, np.float32)
    W2 = np.random.randn(OCULTA, k).astype(np.float32) * np.sqrt(2 / OCULTA)
    b2 = np.zeros(k, np.float32)
    params = [W1, b1, W2, b2]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    lr, l2, paso = 0.01, 1e-4, 0
    Y = np.eye(k, dtype=np.float32)[y]

    for epoca in range(EPOCAS):
        orden = np.random.permutation(len(X))
        perdida = 0
        for i in range(0, len(X), 64):
            idx = orden[i:i + 64]
            xb, yb = X[idx], Y[idx]
            h = np.maximum(0, xb @ W1 + b1)
            mascara = (np.random.rand(*h.shape) > .2) / .8   # dropout
            hd = h * mascara
            p = softmax(hd @ W2 + b2)
            perdida += -np.sum(yb * np.log(p + 1e-9))

            dz = (p - yb) / len(idx)
            dW2 = hd.T @ dz + l2 * W2
            dh = (dz @ W2.T) * mascara * (h > 0)
            dW1 = xb.T @ dh + l2 * W1
            grads = [dW1, dh.sum(0), dW2, dz.sum(0)]

            paso += 1
            for j, (p_, g) in enumerate(zip(params, grads)):  # Adam
                m[j] = .9 * m[j] + .1 * g
                v[j] = .999 * v[j] + .001 * g * g
                p_ -= lr * (m[j] / (1 - .9 ** paso)) / (np.sqrt(v[j] / (1 - .999 ** paso)) + 1e-8)
        if epoca % 10 == 9 or epoca == EPOCAS - 1:
            print(f'  época {epoca + 1:>2}: pérdida {perdida / len(X):.4f}')
    return params


def predecir(params, X):
    W1, b1, W2, b2 = params
    return softmax(np.maximum(0, X @ W1 + b1) @ W2 + b2)


def main():
    datos = armar_datos()
    etiquetas = sorted({i for _, i in datos})
    X = np.stack([rasgos(f) for f, _ in datos])
    y = np.array([etiquetas.index(i) for _, i in datos])

    corte = int(len(X) * .9)
    print(f'{len(X)} ejemplos, {len(etiquetas)} intenciones: {", ".join(etiquetas)}')
    params = entrenar(X[:corte], y[:corte], len(etiquetas))

    # Se guardan los pesos redondeados; se evalúa con esos mismos para no llevarse sorpresas.
    params = [np.round(p, 4) for p in params]
    acierto = (predecir(params, X[corte:]).argmax(1) == y[corte:]).mean()
    print(f'acierto en validación: {acierto:.1%}')

    Xp = np.stack([rasgos(f) for f, _ in PRUEBA])
    pp = predecir(params, Xp)
    bien = 0
    for (frase, esperada), fila in zip(PRUEBA, pp):
        dijo = etiquetas[fila.argmax()]
        bien += dijo == esperada
        if dijo != esperada:
            print(f'  falló: «{frase}» -> {dijo} ({fila.max():.0%}), era {esperada}')
    print(f'acierto en frases nuevas: {bien}/{len(PRUEBA)}')

    W1, b1, W2, b2 = params
    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA.write_text(json.dumps({
        'version': 1, 'dim': DIM, 'oculta': OCULTA, 'etiquetas': etiquetas,
        'w1': W1.ravel().tolist(), 'b1': b1.tolist(), 'w2': W2.ravel().tolist(), 'b2': b2.tolist(),
    }, separators=(',', ':')), encoding='utf-8')
    print(f'guardado {SALIDA.relative_to(AQUI.parent)} ({SALIDA.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
