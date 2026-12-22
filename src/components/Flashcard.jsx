// Flashcard: concepto → "Mostrar respuesta" → explicación + autoevaluación.
import { useState } from 'react'
import { ambiente } from '../lib/ambiente.js'
import { usarGracia } from '../lib/gracia.js'

export function BotonesAutoevaluacion({ onGrado }) {
  // Un doble toque en «Mostrar respuesta» no califica la tarjeta sin querer.
  const firme = usarGracia('')
  const boton = 'min-h-[52px] rounded-md border px-2 py-3 font-mono text-sm font-bold transition-colors'
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Autoevaluación">
      <button
        className={`${boton} border-fosforo-500 bg-fosforo-800/40 text-fosforo-50 hover:bg-fosforo-700/60`}
        onClick={firme(() => {
          ambiente.pulso('exito')
          onGrado('bien')
        })}
      >
        Sí lo sabía
      </button>
      <button
        className={`${boton} border-ambar bg-ambar/10 text-ambar hover:bg-ambar/20`}
        onClick={firme(() => onGrado('regular'))}
      >
        Más o menos
      </button>
      <button
        className={`${boton} border-peligro bg-peligro/10 text-peligro-claro hover:bg-peligro/20`}
        onClick={firme(() => onGrado('mal'))}
      >
        No
      </button>
    </div>
  )
}

export default function Flashcard({ data, onResuelto }) {
  const [revelado, setRevelado] = useState(false)
  const firme = usarGracia(data.id)

  return (
    <div>
      <h2 className={`font-sans text-xl font-semibold leading-snug text-fosforo-50 ${revelado ? 'mb-6' : 'mb-2'}`}>{data.concepto}</h2>
      {!revelado ? (
        <div className="accion-fija">
          <button className="btn-primario" onClick={firme(() => setRevelado(true))}>
            Mostrar respuesta
          </button>
        </div>
      ) : (
        <div className="encender">
          <p className="caja-ok !text-base">{data.explicacion}</p>
          {data.ejemplo && (
            <p className="caja-info mt-4">
              <span className="caja-rotulo text-senal">En tu mundo:</span> {data.ejemplo}
            </p>
          )}
          <div className="accion-fija">
            <p className="etiqueta mb-2">¿Lo sabías?</p>
            <BotonesAutoevaluacion onGrado={onResuelto} />
          </div>
        </div>
      )}
    </div>
  )
}
