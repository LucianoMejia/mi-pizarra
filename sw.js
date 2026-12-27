/* Mi Pizarra — service worker: funciona sin internet y se actualiza solo. */
const VERSION = 'mi-pizarra-v1.15.0';
const SHELL = [
  './', './index.html', './styles.css?v=1.15.0', './script.js?v=1.15.0', './nube.js?v=1.15.0', './nube.css?v=1.15.0', './clase.js?v=1.15.0', './plantillas.js?v=1.15.0', './notas.js?v=1.15.0', './amano.js?v=1.15.0', './escribir.js?v=1.15.0', './guia.js?v=1.15.0', './guia.css?v=1.15.0', './inicio.js?v=1.15.0', './inicio.css?v=1.15.0', './matematicas.js?v=1.15.0', './ejercicios.js?v=1.15.0', './red-neuronal.js?v=1.15.0', './asistente.js?v=1.15.0', './logo.svg?v=1.15.0', './acerca.html', './privacidad.html', './terminos.html', './legal.css?v=1.15.0', './logo.svg', './guia/lapices.webp',
  './favicon.ico?v=1.15.0', './icon-180.png?v=1.15.0', './icon-192.png', './icon-512.png', './manifest.webmanifest', './modelo/intenciones.json', './modelo/amano.json'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('mi-pizarra-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Red primero (para ver siempre la última versión) y caché si no hay conexión.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname) || u.searchParams.has('code')) return; // el código de «Entrar con…» no se guarda
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || caches.match('./index.html')))
  );
});
