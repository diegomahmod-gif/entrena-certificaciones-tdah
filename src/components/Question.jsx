// Pregunta de opción múltiple: opciones barajadas + "No sé" siempre.
// Respuesta inmediata: por qué es correcta la buena y POR QUÉ NO la que
// elegiste. Botón "Ver un ejemplo" con un caso del mundo de Diego.
// Teclado: 1-9 eligen opción, 0 = No sé, Intro = siguiente.
import { useEffect, useMemo, useState } from 'react'
import { ambiente } from '../lib/ambiente.js'
import { IcoAviso, IcoIdea } from './Iconos.jsx'
import { sinRotulo } from '../lib/texto.js'

function barajar(lista) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

export const NO_SE = { texto: 'No sé', correcta: false, noSe: true }
const LETRAS = 'ABCDEFGHI'

export default function Question({ data, onResuelto, textoSiguiente = 'Siguiente' }) {
  // Baraja una vez por item para que la correcta no esté siempre en la misma posición.
  const opciones = useMemo(() => barajar(data.opciones), [data.id])
  const [elegida, setElegida] = useState(null)
  const [verEjemplo, setVerEjemplo] = useState(false)

  const correcta = opciones.find((o) => o.correcta)
  const respondida = elegida !== null
  const acerto = respondida && elegida.correcta

  const elegir = (opcion) => {
    if (respondida) return
    setElegida(opcion)
    // La lluvia responde: se acelera si aciertas, se tiñe de rojo si no.
    if (opcion.correcta) ambiente.pulso('exito')
    else if (!opcion.noSe) ambiente.pulso('error')
  }
  const seguir = () => onResuelto(acerto ? 'bien' : 'mal')

  useEffect(() => {
    const alPulsar = (e) => {
      if (e.target?.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return
      if (!respondida) {
        const n = parseInt(e.key, 10)
        if (n >= 1 && n <= opciones.length) elegir(opciones[n - 1])
        else if (e.key === '0') elegir(NO_SE)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        seguir()
      }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  })

  const claseOpcion = (opcion) => {
    if (!respondida) return ''
    if (opcion.correcta) return 'opcion-ok'
    if (opcion === elegida) return 'opcion-mal'
    return 'opcion-apagada'
  }

  return (
    <div>
      {data.trampa && (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-sm border border-ambar/60 bg-ambar/10 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider text-ambar">
          <IcoAviso className="h-3.5 w-3.5" /> Pregunta trampa
        </p>
      )}
      <h2 className="mb-5 font-sans text-lg font-semibold leading-snug text-fosforo-50">{data.pregunta}</h2>

      {!respondida ? (
        <div className="grid gap-2.5" role="group" aria-label="Opciones de respuesta">
          {opciones.map((opcion, i) => (
            <button key={i} className="opcion" onClick={() => elegir(opcion)}>
              <span className="opcion-tecla" aria-hidden="true">
                {LETRAS[i]}
              </span>
              <span>{opcion.texto}</span>
            </button>
          ))}
          <button className="opcion opcion-nose" onClick={() => elegir(NO_SE)}>
            <span className="opcion-tecla" aria-hidden="true">
              ?
            </span>
            <span>No sé</span>
          </button>
        </div>
      ) : (
        <div className="encender">
          <div className="mb-4 grid gap-2.5">
            {opciones.map((opcion, i) => (
              <div key={i} className={`opcion ${claseOpcion(opcion)}`}>
                <span
                  className={`opcion-tecla ${opcion.correcta ? '!border-fosforo-500 !text-fosforo-500' : opcion === elegida ? '!border-peligro !text-peligro' : ''}`}
                  aria-hidden="true"
                >
                  {opcion.correcta ? '✓' : opcion === elegida ? '✕' : LETRAS[i]}
                </span>
                <span>{opcion.texto}</span>
              </div>
            ))}
          </div>

          <div className="mb-5 space-y-3" role="status">
            <p className={`font-mono text-sm font-bold ${acerto ? 'text-fosforo-500' : 'text-fosforo-100'}`}>
              {acerto
                ? '> Correcto.'
                : elegida.noSe
                  ? '> Bien dicho: "No sé" enseña más que adivinar. Aquí va:'
                  : '> Esta vez no era esa. Así se entiende:'}
            </p>
            {!acerto && !elegida.noSe && (
              <p className="caja-no">
                <span className="caja-rotulo text-peligro">Por qué no:</span> {sinRotulo(elegida.explicacion)}
              </p>
            )}
            <p className="caja-ok">
              <span className="caja-rotulo text-fosforo-500">La correcta:</span> {sinRotulo(correcta.explicacion)}
            </p>
            {data.ejemplo &&
              (verEjemplo ? (
                <p className="caja-info encender">
                  <span className="caja-rotulo text-senal">En tu mundo:</span> {data.ejemplo}
                </p>
              ) : (
                <button className="btn-secundario !border-senal/60 !text-senal" onClick={() => setVerEjemplo(true)}>
                  <IcoIdea className="h-4 w-4" /> Ver un ejemplo
                </button>
              ))}
          </div>

          <button className="btn-primario" onClick={seguir}>
            {textoSiguiente}
          </button>
        </div>
      )}
    </div>
  )
}
