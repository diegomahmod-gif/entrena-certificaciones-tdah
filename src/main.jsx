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

// PWA: instalable en el celular y usable sin conexión (solo en producción).
// El service worker solo guarda lo que ve pasar, y hay dos momentos en que la
// página ya cargó sin él: la primera visita, y la visita que trae una versión
// nueva (el service worker nuevo arranca con la caché vacía). En los dos, en
// cuanto hay uno al mando, se le pasa la lista de lo ya cargado para que lo
// guarde. Sin esto, sin conexión no abría hasta la visita siguiente.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const avisar = (trabajador) => {
    const origen = window.location.origin
    const pagina = window.location.href.split('#')[0]
    const cargado = performance.getEntriesByType('resource').map((r) => r.name)
    const urls = [...new Set([pagina, ...cargado])].filter((u) => u.startsWith(origen))
    trabajador?.postMessage({ tipo: 'guardar', urls })
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => avisar(navigator.serviceWorker.controller))
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registro) => avisar(registro.active))
      .catch(() => {})
  })
}
