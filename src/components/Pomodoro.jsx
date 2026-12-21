// Pomodoro opcional y discreto en el header. Configurable (25/5 por defecto).
// Al terminar el bloque sugiere una pausa SIN interrumpir el item actual.
// Durante los items no se muestra el contador numérico (regla TDAH: nada de
// contadores de tiempo visibles mientras se estudia).
import { useEffect, useRef, useState } from 'react'
import { useEstado } from '../estado.js'
import { IcoReloj } from './Iconos.jsx'

export default function Pomodoro({ ocultarContador = false, compacto = false }) {
  const { estado } = useEstado()
  const [fase, setFase] = useState(null) // null | 'trabajo' | 'descanso'
  const [restante, setRestante] = useState(0)
  const [sugerirPausa, setSugerirPausa] = useState(false)
  const intervalo = useRef(null)

  const minutosTrabajo = estado.ajustes.pomodoroTrabajo
  const minutosDescanso = estado.ajustes.pomodoroDescanso

  useEffect(() => {
    if (!fase) return undefined
    intervalo.current = setInterval(() => {
      setRestante((r) => {
        if (r > 1) return r - 1
        // Fin del bloque
        clearInterval(intervalo.current)
        if (fase === 'trabajo') setSugerirPausa(true)
        setFase(null)
        return 0
      })
    }, 1000)
    return () => clearInterval(intervalo.current)
  }, [fase])

  const iniciar = (nuevaFase) => {
    setSugerirPausa(false)
    setFase(nuevaFase)
    setRestante((nuevaFase === 'trabajo' ? minutosTrabajo : minutosDescanso) * 60)
  }

  const detener = () => {
    clearInterval(intervalo.current)
    setFase(null)
    setRestante(0)
    setSugerirPausa(false)
  }

  const mmss = `${String(Math.floor(restante / 60)).padStart(2, '0')}:${String(restante % 60).padStart(2, '0')}`

  const botonCls =
    'flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-md px-2 font-mono text-xs tabular-nums text-fosforo-300 transition-colors hover:text-fosforo-50'

  return (
    <div className="relative flex items-center">
      {fase === null && !sugerirPausa && (
        <button
          className={botonCls}
          onClick={() => iniciar('trabajo')}
          title={`Iniciar pomodoro (${minutosTrabajo}/${minutosDescanso})`}
          aria-label="Iniciar pomodoro"
        >
          <IcoReloj className="h-5 w-5" />
          {!compacto && <span>Pomodoro</span>}
        </button>
      )}
      {fase !== null && (
        <button className={`${botonCls} text-fosforo-500`} onClick={detener} title="Detener pomodoro">
          <IcoReloj className="h-5 w-5" />
          {ocultarContador ? (
            <span aria-label="Pomodoro en marcha">●</span>
          ) : (
            <span>
              {mmss}
              {fase === 'descanso' ? ' pausa' : ''}
            </span>
          )}
        </button>
      )}
      {sugerirPausa && (
        <div
          className="absolute right-0 top-12 z-40 w-60 rounded-md border border-ambar/60 bg-black p-3 text-sm text-fosforo-100 shadow-xl lg:bottom-12 lg:left-0 lg:right-auto lg:top-auto"
          role="status"
        >
          <p className="mb-2">Fin del bloque. Buen momento para una pausa.</p>
          <div className="flex gap-2">
            <button className="btn-secundario !min-h-[40px] !px-2 !text-xs" onClick={() => iniciar('descanso')}>
              Pausa {minutosDescanso} min
            </button>
            <button className="btn-secundario !min-h-[40px] !px-2 !text-xs" onClick={detener}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
