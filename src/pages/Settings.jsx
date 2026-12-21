// Ajustes: ambiente (lluvia), voz, tamaño de sesión, pomodoro, copia de
// seguridad y reinicio con doble confirmación.
import { useEffect, useRef, useState } from 'react'
import { useEstado } from '../estado.js'
import { exportar, importar, reiniciar, estadoInicial } from '../lib/storage.js'
import { TAMANOS_VALIDOS } from '../lib/sessionBuilder.js'
import { useAmbiente } from '../lib/ambiente.js'
import { FRASES, voz } from '../lib/voz.js'
import { useInfoVoz } from '../lib/usarVoz.js'
import { AYUDA_VOZ, plataforma } from '../lib/plataforma.js'
import { destinoPendiente, traerALaVista } from '../lib/desplazar.js'
import { IcoAltavoz } from '../components/Iconos.jsx'
import FraseVoz from '../components/FraseVoz.jsx'

const LLUVIAS = [
  { id: 'viva', nombre: 'Viva', detalle: 'Reacciona a lo que haces' },
  { id: 'suave', nombre: 'Suave', detalle: 'Lenta y tenue' },
  { id: 'apagada', nombre: 'Apagada', detalle: 'Fondo negro' },
]

export default function Settings() {
  const { estado, actualizar } = useEstado()
  const [mensaje, setMensaje] = useState(null)
  const [confirmandoReset, setConfirmandoReset] = useState(false)
  const inputArchivo = useRef(null)
  const infoVoz = useInfoVoz()
  useAmbiente('calma') // pantalla de leer y tocar: la lluvia se aparta

  // Si se llegó aquí pidiendo un apartado (p. ej. "Activar mi voz" desde Inicio), se abre en él.
  useEffect(() => {
    const id = destinoPendiente()
    if (!id) return undefined
    // Después de que la app suba la pantalla al principio al cambiar de vista.
    const espera = setTimeout(() => traerALaVista(document.getElementById(id), 'start'), 80)
    return () => clearTimeout(espera)
  }, [])

  // Clips que pueden sonar ya en este aparato (si van cifrados, hace falta haber escrito la frase).
  const clipsActivos = infoVoz.nClips > 0 && (!infoVoz.cifrado || infoVoz.abierta)
  const vozCerrada = infoVoz.nClips > 0 && infoVoz.cifrado && !infoVoz.abierta

  const pideMenosMovimiento =
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // Sin elegir nada: viva (o quieta, si el sistema pide menos movimiento).
  const lluvia = estado.ajustes.lluvia ?? (pideMenosMovimiento ? null : 'viva')

  const descargarProgreso = () => {
    const blob = new Blob([exportar(estado)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `estudio-progreso-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMensaje('Progreso exportado.')
  }

  const importarProgreso = async (evento) => {
    const archivo = evento.target.files?.[0]
    if (!archivo) return
    try {
      const texto = await archivo.text()
      const nuevo = importar(texto)
      actualizar(() => nuevo)
      setMensaje('Progreso importado correctamente.')
    } catch (e) {
      setMensaje(`No se pudo importar: ${e.message}`)
    } finally {
      evento.target.value = ''
    }
  }

  const resetear = () => {
    if (!confirmandoReset) {
      setConfirmandoReset(true)
      return
    }
    // Segunda confirmación explícita
    if (window.confirm('Última confirmación: se borrará TODO el progreso. ¿Continuar?')) {
      reiniciar()
      actualizar(() => estadoInicial())
      setMensaje('Progreso reiniciado.')
    }
    setConfirmandoReset(false)
  }

  const fila = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3'
  const rotulo = 'text-[15px] font-semibold text-fosforo-50'

  return (
    <div className="encender">
      <header className="tarjeta visor mb-4 !py-3">
        <h1 className="titulo">Ajustes</h1>
      </header>

      {/* ---------- Ambiente ---------- */}
      <section className="tarjeta mb-4" aria-labelledby="aj-ambiente">
        <h2 id="aj-ambiente" className="etiqueta mb-3 !text-fosforo-500">
          Ambiente
        </h2>
        <p className={`${rotulo} mb-2`}>Lluvia de código</p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Lluvia de código">
          {LLUVIAS.map((l) => (
            <button
              key={l.id}
              aria-pressed={lluvia === l.id}
              className={`min-h-[64px] rounded-md border px-2 py-2 text-left transition-colors ${
                lluvia === l.id
                  ? 'border-fosforo-500 bg-fosforo-800/40 shadow-fosforo'
                  : 'border-fosforo-800 bg-black/60 hover:border-fosforo-500'
              }`}
              onClick={() =>
                actualizar((s) => {
                  s.ajustes.lluvia = l.id
                })
              }
            >
              <span className="block font-mono text-sm font-bold text-fosforo-50">{l.nombre}</span>
              <span className="block text-xs leading-snug text-fosforo-300">{l.detalle}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-fosforo-300">
          Mientras lees o respondes, la lluvia se aparta sola para no distraer. Al acertar se acelera; al fallar se
          tiñe de rojo un instante. Y poco a poco te enseña palabras de los temas que ya dominas.
        </p>
        {pideMenosMovimiento && estado.ajustes.lluvia == null && (
          <p className="caja-aviso mt-3 text-sm">
            Tu sistema pide menos movimiento, así que la lluvia está quieta. Toca "Viva" si la quieres animada.
          </p>
        )}
      </section>

      {/* ---------- Voz ---------- */}
      <section className="tarjeta mb-4" aria-labelledby="aj-voz">
        {/* scroll-mt: al abrir aquí desde Inicio, el título no queda debajo de la barra de arriba. */}
        <h2 id="aj-voz" className="etiqueta mb-3 scroll-mt-20 !text-fosforo-500">
          Voz del reel
        </h2>
        <FraseVoz info={infoVoz} />
        {infoVoz.nClips > 0 && !infoVoz.cifrado && (
          <p className="caja-ok mb-3 text-sm">
            <span className="caja-rotulo text-fosforo-500">Voz grabada:</span> {infoVoz.nClips} audios
            {infoVoz.clipsDe ? ` con la voz de ${infoVoz.clipsDe}` : ''}. Suenan igual en cualquier aparato.
          </p>
        )}
        {/* Tres casos: buscando voces, hay una de reserva elegida a mano, o silencio. */}
        {!infoVoz.cargada ? (
          <p className="mb-3 text-sm text-fosforo-300">Buscando las voces de este aparato...</p>
        ) : infoVoz.hayVozEs ? (
          <p className="mb-3 text-sm text-fosforo-300">
            {clipsActivos ? 'Para lo que aún no está grabado uso la voz que elegiste: ' : 'Voz de reserva que elegiste: '}
            <span className="font-semibold text-fosforo-50">{infoVoz.nombre}</span>{' '}
            <span className="font-mono text-xs">({infoVoz.idioma})</span>
          </p>
        ) : vozCerrada ? null : (
          // Con la voz por activar, arriba ya se dice qué hacer: aquí no se repite.
          <div className="caja-aviso mb-3 text-sm">
            <p className="mb-1 font-semibold text-fosforo-50">
              {clipsActivos
                ? 'Lo que aún no está grabado con tu voz lo leo en silencio.'
                : 'Tu voz aún no está grabada aquí: leo en silencio.'}
            </p>
            <p>
              No uso por mi cuenta ninguna voz del aparato, y las de Google y las de España no suenan nunca.{' '}
              {infoVoz.vocesEs.length > 0
                ? 'Si quieres una de reserva mientras tanto, elige abajo una voz latina de este aparato.'
                : `Este aparato no tiene una voz latina que sirva de reserva. ${AYUDA_VOZ[plataforma()]}`}
            </p>
          </div>
        )}

        <div className="divide-y divide-fosforo-900">
          {(infoVoz.vocesEs.length > 0 || estado.ajustes.vozPreferida) && (
            <div className={fila}>
              <label htmlFor="voz" className={rotulo}>
                Voz de reserva
              </label>
              <select
                id="voz"
                className="campo max-w-[15rem]"
                value={estado.ajustes.vozPreferida ?? ''}
                onChange={(e) =>
                  actualizar((s) => {
                    s.ajustes.vozPreferida = e.target.value || null
                  })
                }
              >
                <option value="">Ninguna (solo tu voz grabada)</option>
                {infoVoz.vocesEs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre} ({v.idioma})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={fila}>
            <label htmlFor="vel" className={rotulo}>
              Velocidad
            </label>
            <span className="flex items-center gap-3">
              <input
                id="vel"
                type="range"
                min="0.8"
                max="1.3"
                step="0.05"
                className="w-28 min-w-0 accent-[#00ff41] sm:w-36"
                value={estado.ajustes.vozVelocidad ?? 1}
                onChange={(e) =>
                  actualizar((s) => {
                    s.ajustes.vozVelocidad = Number(e.target.value)
                  })
                }
              />
              <span className="w-12 shrink-0 whitespace-nowrap text-right font-mono text-sm tabular-nums text-fosforo-100">
                x{(estado.ajustes.vozVelocidad ?? 1).toFixed(2)}
              </span>
            </span>
          </div>
          <div className={fila}>
            <span className={rotulo}>Pasar sola a la siguiente</span>
            <button
              className="btn-secundario"
              aria-pressed={estado.reel?.auto ?? true}
              onClick={() =>
                actualizar((s) => {
                  s.reel.auto = !(s.reel.auto ?? true)
                })
              }
            >
              {(estado.reel?.auto ?? true) ? 'Sí' : 'No'}
            </button>
          </div>
        </div>
        <button
          className="btn-secundario mt-3"
          disabled={!infoVoz.hayVozEs && !clipsActivos}
          onClick={() => voz.decir(FRASES.prueba)}
        >
          <IcoAltavoz className="h-4 w-4" /> Probar la voz
        </button>
      </section>

      {/* ---------- Estudio ---------- */}
      <section className="tarjeta mb-4" aria-labelledby="aj-estudio">
        <h2 id="aj-estudio" className="etiqueta mb-1 !text-fosforo-500">
          Estudio
        </h2>
        <div className="divide-y divide-fosforo-900">
          <div className={fila}>
            <label htmlFor="tamano" className={rotulo}>
              Tamaño de sesión
            </label>
            <select
              id="tamano"
              className="campo"
              value={estado.ajustes.tamanoSesion}
              onChange={(e) =>
                actualizar((s) => {
                  s.ajustes.tamanoSesion = Number(e.target.value)
                })
              }
            >
              {TAMANOS_VALIDOS.map((n) => (
                <option key={n} value={n}>
                  {n} items
                </option>
              ))}
            </select>
          </div>

          <div className={fila}>
            <label htmlFor="pomo-t" className={rotulo}>
              Pomodoro (trabajo / descanso, min)
            </label>
            <span className="flex items-center gap-2">
              <input
                id="pomo-t"
                type="number"
                min="5"
                max="60"
                className="campo w-16"
                value={estado.ajustes.pomodoroTrabajo}
                onChange={(e) =>
                  actualizar((s) => {
                    s.ajustes.pomodoroTrabajo = Math.max(1, Number(e.target.value) || 25)
                  })
                }
              />
              <span aria-hidden="true">/</span>
              <input
                aria-label="Minutos de descanso del pomodoro"
                type="number"
                min="1"
                max="30"
                className="campo w-16"
                value={estado.ajustes.pomodoroDescanso}
                onChange={(e) =>
                  actualizar((s) => {
                    s.ajustes.pomodoroDescanso = Math.max(1, Number(e.target.value) || 5)
                  })
                }
              />
            </span>
          </div>
        </div>
      </section>

      <section className="tarjeta mb-4" aria-labelledby="aj-copia">
        <h2 id="aj-copia" className="etiqueta mb-3 !text-fosforo-500">
          Copia de seguridad
        </h2>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secundario" onClick={descargarProgreso}>
            Exportar progreso (JSON)
          </button>
          <button className="btn-secundario" onClick={() => inputArchivo.current?.click()}>
            Importar progreso
          </button>
          <input
            ref={inputArchivo}
            type="file"
            accept="application/json"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={importarProgreso}
          />
        </div>
      </section>

      <section className="tarjeta" aria-labelledby="aj-riesgo">
        <h2 id="aj-riesgo" className="etiqueta mb-3 !text-peligro">
          Zona de riesgo
        </h2>
        <button
          className={`min-h-[44px] rounded-md border border-peligro px-4 py-2 font-mono text-sm font-bold transition-colors ${
            confirmandoReset ? 'bg-peligro text-black' : 'bg-peligro/10 text-peligro hover:bg-peligro/20'
          }`}
          onClick={resetear}
        >
          {confirmandoReset ? '¿Seguro? Toca otra vez para borrar todo' : 'Reiniciar todo el progreso'}
        </button>
        {confirmandoReset && (
          <button className="enlace-discreto ml-3" onClick={() => setConfirmandoReset(false)}>
            Cancelar
          </button>
        )}
      </section>

      {mensaje && (
        <p className="caja-info mt-4 !bg-black/90" role="status">
          {mensaje}
        </p>
      )}
    </div>
  )
}
