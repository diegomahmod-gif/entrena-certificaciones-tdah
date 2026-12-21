// Red de seguridad. Si algo rompe la app al pintar (por ejemplo, un progreso
// guardado con un dato de mala forma), en vez de una pantalla en blanco sale
// esto, con una salida que no borra nada.
import { Component } from 'react'
import { CLAVE_RAIZ } from '../lib/storage.js'

export default class Salvavidas extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    const apartar = () => {
      try {
        const crudo = localStorage.getItem(CLAVE_RAIZ)
        if (crudo) localStorage.setItem(`${CLAVE_RAIZ}.apartado`, crudo)
        localStorage.removeItem(CLAVE_RAIZ)
      } catch {
        /* sin almacenamiento: recargar es lo único que queda */
      }
      window.location.reload()
    }
    return (
      <main className="relative z-10 mx-auto max-w-md p-6" role="alert">
        <div className="tarjeta">
          <h1 className="mb-2 font-mono text-lg font-bold text-fosforo-50">Algo se rompió al abrir</h1>
          <p className="mb-4 text-sm leading-relaxed text-fosforo-300">
            No es culpa tuya. Prueba primero a recargar. Si vuelve a salir esto, lo más probable es que el progreso
            guardado en este aparato tenga un dato con mala forma.
          </p>
          <button className="btn-primario mb-3 w-full" onClick={() => window.location.reload()}>
            Recargar
          </button>
          <button className="btn-secundario w-full" onClick={apartar}>
            Apartar el progreso y abrir limpio
          </button>
          <p className="mt-3 text-xs leading-relaxed text-fosforo-300">
            No se borra: queda apartado en este aparato y se puede recuperar.
          </p>
          <pre className="mt-3 max-h-24 overflow-auto whitespace-pre-wrap text-[11px] text-fosforo-300">
            {String(this.state.error?.message ?? this.state.error)}
          </pre>
        </div>
      </main>
    )
  }
}
