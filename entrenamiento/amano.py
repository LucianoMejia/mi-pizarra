"""Entrena el reconocedor de fórmulas a mano y guarda modelo/amano.json.

  node entrenamiento/amano.js ujipenchars2.txt /tmp/amano && python entrenamiento/amano.py /tmp/amano
"""
import base64, json, os, sys
import numpy as np

D = sys.argv[1]
OCULTA, VUELTAS, LOTE = 160, int(os.environ.get('VUELTAS', 14)), 128
clases = json.load(open(f'{D}/clases.json'))
C = len(clases)
def lee(k):
    y = np.fromfile(f'{D}/{k}.y', np.uint8).astype(int)
    return np.fromfile(f'{D}/{k}.x', np.float32).reshape(len(y), -1), y
X, Y = lee('ent'); XP, YP = lee('pru')
r = np.random.default_rng(1)
N = X.shape[1]
W = [r.normal(0, (2 / N) ** .5, (N, OCULTA)), np.zeros(OCULTA), r.normal(0, (2 / OCULTA) ** .5, (OCULTA, C)), np.zeros(C)]
W = [w.astype(np.float32) for w in W]
m = [np.zeros_like(w) for w in W]; v = [np.zeros_like(w) for w in W]
def probas(x, w):
    s = np.maximum(x @ w[0] + w[1], 0) @ w[2] + w[3]; s -= s.max(1, keepdims=True); e = np.exp(s); return e / e.sum(1, keepdims=True)
paso, total = 0, VUELTAS * (len(X) // LOTE)
for vuelta in range(VUELTAS):
    o = r.permutation(len(X))
    for k in range(0, len(o) - LOTE + 1, LOTE):
        i = o[k:k + LOTE]; paso += 1
        x = X[i] * (r.random((LOTE, N)) > .1)
        h = np.maximum(x @ W[0] + W[1], 0); q = (r.random(h.shape) > .3) / .7; h = (h * q).astype(np.float32)
        s = h @ W[2] + W[3]; s -= s.max(1, keepdims=True); p = np.exp(s); p /= p.sum(1, keepdims=True)
        g = p - .05 / C; g[np.arange(LOTE), Y[i]] -= .95; g /= LOTE
        d = (g @ W[2].T) * (h > 0) * q
        G = [x.T @ d, d.sum(0), h.T @ g, g.sum(0)]
        lr = 2e-3 * (.5 + .5 * np.cos(np.pi * paso / total))
        for j in range(4):
            m[j] += .1 * (G[j] - m[j]); v[j] += .001 * (G[j] ** 2 - v[j])
            W[j] -= (lr * (m[j] / (1 - .9 ** paso)) / (np.sqrt(v[j] / (1 - .999 ** paso)) + 1e-8) + (lr * 1e-2 * W[j] if j % 2 == 0 else 0)).astype(np.float32)
    print(vuelta + 1, 'personas nuevas:', round(float((probas(XP, W).argmax(1) == YP).mean()), 4), flush=True)
# A enteros de 8 bits, con una escala por neurona
ka = np.abs(W[0]).max(0) / 127; kc = np.abs(W[2]).max(1) / 127
a, c = np.round(W[0] / ka).astype(np.int8), np.round(W[2] / kc[:, None]).astype(np.int8)
q = [a * ka, W[1], c * kc[:, None], W[3]]
P = probas(XP, q); mejor = P.argsort(1)[:, ::-1]
print('en 8 bits:', round(float((mejor[:, 0] == YP).mean()), 4), ' entre las 3 primeras:', round(float((mejor[:, :3] == YP[:, None]).any(1).mean()), 4))
from collections import Counter
print(Counter(f'{clases[t]}→{clases[z]}' for t, z in zip(YP, mejor[:, 0]) if t != z).most_common(30))
f = lambda z: [float(f'{n:.5g}') for n in z]
b = lambda z: base64.b64encode(z.tobytes()).decode()
json.dump({'clases': clases, 'oculta': OCULTA, 'a': b(a), 'ba': f(W[1]), 'ka': f(ka), 'c': b(c), 'bc': f(W[3]), 'kc': f(kc)}, open(os.path.join(os.path.dirname(__file__), '..', 'modelo', 'amano.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
