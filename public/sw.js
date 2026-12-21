// Service worker mínimo: red primero (para recibir contenido nuevo) y caché
// como respaldo, así la app abre sin conexión en el tren.
const CACHE = 'estudio-v6'
self.addEventListener('install', (e) => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        // Solo se guarda lo que llegó bien: un 404 guardado se serviría sin conexión.
        if (r.ok) {
          const copia = r.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copia))
        }
        return r
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./'))),
  )
})

// Primera visita: la página avisa de lo que ya cargó antes de que este
// service worker vigilara, para tenerlo también sin conexión.
self.addEventListener('message', (e) => {
  const d = e.data
  if (!d || d.tipo !== 'guardar' || !Array.isArray(d.urls)) return
  const urls = d.urls.filter((u) => typeof u === 'string' && u.startsWith(location.origin)).slice(0, 200)
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(urls.map((u) => c.match(u).then((ya) => ya || c.add(u).catch(() => {})))),
    ),
  )
})
