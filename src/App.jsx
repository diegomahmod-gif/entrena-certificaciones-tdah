import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EstadoContexto } from './estado.js'
import { CLAVE_RAIZ, cargar, guardar } from './lib/storage.js'
import { cargarExamenes, obtenerIndice } from './lib/contenido.js'
import { leccionDe } from './lib/aprendizaje.js'
import { voz } from './lib/voz.js'
import Home from './pages/Home.jsx'
import Session from './pages/Session.jsx'
import Rafaga from './pages/Rafaga.jsx'
import Arena from './pages/Arena.jsx'
import Progress from './pages/Progress.jsx'
import Settings from './pages/Settings.jsx'
import Aprender from './pages/Aprender.jsx'
import Reel from './pages/Reel.jsx'
import Metodo from './pages/Metodo.jsx'
import Pomodoro from './components/Pomodoro.jsx'
import StreakBadge from './components/StreakBadge.jsx'
import LluviaMatrix from './components/LluviaMatrix.jsx'
import {
  IcoAjustes,
  IcoAprender,
  IcoArena,
  IcoInicio,
  IcoMetodo,
  IcoProgreso,
  IcoRafaga,
  IcoReel,
} from './components/Iconos.jsx'

const INICIO = { id: 'inicio', etiqueta: 'Inicio', Icono: IcoInicio }
const APRENDER = { id: 'aprender', etiqueta: 'Aprender', Icono: IcoAprender }
const REEL = { id: 'reel', etiqueta: 'Reel', Icono: IcoReel }
const ARENA = { id: 'arena', etiqueta: 'Arena', Icono: IcoArena }
const RAFAGA = { id: 'rafaga', etiqueta: 'Ráfaga', Icono: IcoRafaga }
const PROGRESO = { id: 'progreso', etiqueta: 'Progreso', Icono: IcoProgreso }
// Barra inferior del celular: cinco sitios y ni uno más (el pulgar no acierta
// a seis). La Ráfaga sigue en Inicio, en "Otros modos", y en el carril del PC.
const BARRA = [INICIO, APRENDER, REEL, ARENA, PROGRESO]
// Carril lateral del escritorio: caben todos.
const PRINCIPAL = [INICIO, APRENDER, REEL, ARENA, RAFAGA, PROGRESO]
const SECUNDARIA = [
  { id: 'metodo', etiqueta: 'Mi método', Icono: IcoMetodo },
  { id: 'ajustes', etiqueta: 'Ajustes', Icono: IcoAjustes },
]
// Pantallas a las que se puede volver con el botón Atrás.
const VISTAS = new Set([...PRINCIPAL, ...SECUNDARIA].map((x) => x.id).concat('sesion'))
// Pantallas donde tiene sentido la nota legal (no mientras estudias).
const CON_PIE = new Set(['inicio', 'progreso', 'metodo', 'ajustes'])

export default function App() {
  const [estado, setEstado] = useState(() => cargar())
  const [vista, setVista] = useState('inicio')
  const vistaActual = useRef('inicio')
  const atrasPropio = useRef(0)
  // Modo concentración: lo activa la pantalla que está en mitad de un ejercicio.
  const [foco, setFoco] = useState(false)

  const carga = useMemo(() => {
    try {
      return { examenes: cargarExamenes(), error: null }
    } catch (e) {
      return { examenes: [], error: e.message }
    }
  }, [])

  // Persiste tras cada interacción y re-renderiza.
  const actualizar = (fn) => {
    setEstado((prev) => {
      const copia = structuredClone(prev)
      const resultado = fn(copia) ?? copia
      guardar(resultado)
      return resultado
    })
  }

  // Botón Atrás (del móvil o del navegador): desde cualquier pantalla vuelve a
  // Inicio, y desde Inicio sale de la app. Antes sacaba de la app desde donde
  // fuera. El historial tiene como mucho dos niveles: [Inicio, pantalla].
  useEffect(() => {
    try {
      window.history.replaceState({ vista: 'inicio' }, '')
    } catch {
      /* sin historial (vista previa incrustada): se navega igual */
    }
    const alVolver = (e) => {
      if (atrasPropio.current > 0) {
        atrasPropio.current -= 1
        return
      }
      const v = VISTAS.has(e.state?.vista) ? e.state.vista : 'inicio'
      vistaActual.current = v
      setVista(v)
    }
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [])

  const navegar = useCallback((v) => {
    const actual = vistaActual.current
    if (v === actual) return
    try {
      const h = window.history
      if (v === 'inicio') {
        // Se quita el nivel de arriba: así, Atrás desde Inicio sale de la app.
        if (h.state?.vista && h.state.vista !== 'inicio') {
          atrasPropio.current += 1
          h.back()
        }
      } else if (actual === 'inicio') h.pushState({ vista: v }, '')
      else h.replaceState({ vista: v }, '')
    } catch {
      /* sin historial: se navega igual */
    }
    vistaActual.current = v
    setVista(v)
  }, [])

  // Si la app está abierta en dos pestañas, la que no escribió se pone al día:
  // antes la segunda guardaba encima con su copia vieja y se perdía progreso.
  useEffect(() => {
    const alCambiar = (e) => {
      if (e.key === CLAVE_RAIZ || e.key === null) setEstado(cargar())
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  // La voz se prepara al abrir (las voces del navegador tardan en llegar).
  useEffect(() => {
    voz.iniciar()
  }, [])
  useEffect(() => {
    voz.configurar({ preferida: estado.ajustes.vozPreferida ?? null, velocidad: estado.ajustes.vozVelocidad ?? 1 })
  }, [estado.ajustes.vozPreferida, estado.ajustes.vozVelocidad])

  // Al cambiar de pantalla, arriba del todo.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [vista])

  // La lluvia revela términos de los temas que ya aprendiste.
  const terminos = useMemo(() => {
    const lista = []
    for (const e of carga.examenes) {
      const ap = estado.aprendizaje?.[e.meta.codigo]
      if (!ap) continue
      for (const d of e.datos.dominios) {
        if (ap[d.id]?.estado === 'aprendido') lista.push(...(leccionDe(d).claves || []))
      }
    }
    return lista
  }, [carga.examenes, estado.aprendizaje])

  if (carga.error) {
    return (
      <main className="relative z-10 mx-auto max-w-xl p-8" role="alert">
        <h1 className="mb-4 text-xl font-bold text-peligro">Error al cargar el contenido</h1>
        <pre className="tarjeta whitespace-pre-wrap text-sm text-fosforo-100">{carga.error}</pre>
      </main>
    )
  }

  const codigoActivo = estado.examenActivo ?? obtenerIndice().examenes[0]?.codigo
  // Si el curso guardado ya no existe (se renombró), el primero de la lista.
  const examenActivo = carga.examenes.find((e) => e.meta.codigo === codigoActivo) ?? carga.examenes[0]
  const enItem =
    (vista === 'sesion' && estado.sesion && !estado.sesion.terminada) ||
    vista === 'rafaga' ||
    vista === 'reel'

  // El Reel ocupa toda la pantalla: sin barras, solo la lluvia detrás.
  const inmersivo = vista === 'reel'
  // En mitad de un ejercicio tampoco hay barras en el móvil: la pantalla pone
  // la suya, fina, con salida y contador.
  const sinBarras = inmersivo || foco

  const contexto = {
    estado,
    actualizar,
    examenes: carga.examenes,
    examenActivo,
    vista,
    navegar,
    setFoco,
  }

  const marca = (
    <button
      className="whitespace-nowrap font-mono text-base font-bold tracking-[0.12em] text-fosforo-50 sm:text-lg"
      onClick={() => navegar('inicio')}
      aria-label="Estudio, ir al inicio"
    >
      <span className="text-fosforo-500">&gt;</span> ESTUDIO
      <span className="cursor" aria-hidden="true" />
    </button>
  )

  return (
    <EstadoContexto.Provider value={contexto}>
      <LluviaMatrix ajuste={estado.ajustes.lluvia ?? null} terminos={terminos} />

      <div className={`relative z-10 flex min-h-screen flex-col lg:pl-60 ${sinBarras ? '' : 'con-barra-inferior'}`}>
        {/* Barra superior: móvil y tableta */}
        <header
          className={`sticky top-0 z-30 border-b border-fosforo-900 bg-black/95 lg:hidden ${sinBarras ? 'hidden' : ''}`}
        >
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-2.5">
            {marca}
            <div className="flex items-center gap-1">
              <StreakBadge racha={estado.racha} />
              <Pomodoro ocultarContador={enItem} compacto />
              {SECUNDARIA.map(({ id, etiqueta, Icono }) => (
                <button
                  key={id}
                  className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors ${
                    vista === id ? 'text-fosforo-500' : 'text-fosforo-300 hover:text-fosforo-50'
                  }`}
                  aria-label={etiqueta}
                  aria-current={vista === id ? 'page' : undefined}
                  onClick={() => navegar(id)}
                >
                  <Icono className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Carril lateral: escritorio */}
        <aside
          className={`fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-fosforo-900 bg-black/90 px-4 py-6 ${inmersivo ? '' : 'lg:flex'}`}
        >
          <div className="mb-8 px-2">{marca}</div>
          <nav className="flex flex-1 flex-col gap-1" aria-label="Navegación principal">
            {[...PRINCIPAL, ...SECUNDARIA].map(({ id, etiqueta, Icono }, i) => (
              <button
                key={id}
                className={`flex items-center gap-3 rounded-md border px-3 py-2.5 text-left font-mono text-sm transition-colors ${
                  i === PRINCIPAL.length ? 'mt-6' : ''
                } ${
                  vista === id
                    ? 'border-fosforo-700 bg-fosforo-900/40 font-bold text-fosforo-50 shadow-fosforo'
                    : 'border-transparent text-fosforo-300 hover:bg-fosforo-950 hover:text-fosforo-50'
                }`}
                aria-current={vista === id ? 'page' : undefined}
                onClick={() => navegar(id)}
              >
                <Icono className={`h-5 w-5 ${vista === id ? 'text-fosforo-500' : ''}`} />
                {etiqueta}
              </button>
            ))}
          </nav>
          <div className="flex items-center justify-between gap-2 border-t border-fosforo-900 pt-4">
            <StreakBadge racha={estado.racha} />
            <Pomodoro ocultarContador={enItem} />
          </div>
        </aside>

        <main className={`mx-auto w-full max-w-2xl flex-1 px-4 pt-5 lg:pb-12 lg:pt-10 ${sinBarras ? 'pb-6' : 'pb-28'}`}>
          {vista === 'inicio' && <Home />}
          {vista === 'sesion' && <Session />}
          {vista === 'rafaga' && <Rafaga />}
          {vista === 'arena' && <Arena key={examenActivo?.meta?.codigo} />}
          {vista === 'progreso' && <Progress />}
          {vista === 'ajustes' && <Settings />}
          {vista === 'aprender' && <Aprender key={examenActivo?.meta?.codigo} />}
          {vista === 'reel' && <Reel key={examenActivo?.meta?.codigo} />}
          {vista === 'metodo' && <Metodo />}

          {CON_PIE.has(vista) && (
            <footer className="mt-8 rounded-md border border-fosforo-900 bg-black/85 px-4 py-3 text-center text-xs leading-relaxed text-fosforo-300">
              <p>{examenActivo?.datos?.notaLegal}</p>
              <p className="mt-1">Esta app entrena conocimiento y razonamiento; no reemplaza los labs reales.</p>
            </footer>
          )}
        </main>

        {/* Barra inferior: móvil y tableta. El pulgar llega a todo. */}
        <nav
          className={`fixed inset-x-0 bottom-0 z-30 border-t border-fosforo-900 bg-black/95 lg:hidden ${sinBarras ? 'hidden' : ''}`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          aria-label="Navegación principal"
        >
          <div className="mx-auto grid max-w-2xl grid-cols-5">
            {BARRA.map(({ id, etiqueta, Icono }) => (
              <button
                key={id}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 font-mono text-[11px] transition-colors ${
                  vista === id ? 'font-bold text-fosforo-500' : 'text-fosforo-300 hover:text-fosforo-50'
                }`}
                aria-current={vista === id ? 'page' : undefined}
                onClick={() => navegar(id)}
              >
                {vista === id && (
                  <span
                    className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-fosforo-500 shadow-[0_0_10px_rgba(0,255,65,.9)]"
                    aria-hidden="true"
                  />
                )}
                <Icono className="h-5 w-5" />
                {etiqueta}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </EstadoContexto.Provider>
  )
}
