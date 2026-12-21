import React from 'react'
import ReactDOM from 'react-dom/client'
// Tipografías dentro de la app (sin pedir nada a internet): mono para la
// interfaz de terminal, sans para leer lecciones largas con comodidad.
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-700.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import App from './App.jsx'
import Salvavidas from './components/Salvavidas.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Salvavidas>
      <App />
    </Salvavidas>
  </React.StrictMode>
)

// PWA: instalable en el móvil y usable sin conexión (solo en producción).
// En la primera visita el service worker aún no vigilaba la carga, así que no
// había guardado nada y sin conexión no abría hasta la segunda visita. Ahora,
// en cuanto está listo, se le pasa la lista de lo ya cargado para que lo guarde.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registro) => {
        const origen = window.location.origin
        const pagina = window.location.href.split('#')[0]
        const cargado = performance.getEntriesByType('resource').map((r) => r.name)
        const urls = [...new Set([pagina, ...cargado])].filter((u) => u.startsWith(origen))
        registro.active?.postMessage({ tipo: 'guardar', urls })
      })
      .catch(() => {})
  })
}
