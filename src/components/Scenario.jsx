// Escenario: situación + pregunta → pensar (textarea opcional, NO persistida)
// → revelar respuesta esperada y razonamiento → autoevaluación.
import { useState } from 'react'
import { BotonesAutoevaluacion } from './Flashcard.jsx'
import { usarGracia } from '../lib/gracia.js'

export default function Scenario({ data, onResuelto }) {
  const [revelado, setRevelado] = useState(false)
  const [apunte, setApunte] = useState('')
  const firme = usarGracia(data.id)

  return (
    <div>
      <p className="caja-neutra mb-4">{data.situacion}</p>
      <h2 className="mb-4 font-sans text-lg font-semibold leading-snug text-fosforo-50">{data.pregunta}</h2>

      {!revelado ? (
        <div>
          <label className="etiqueta mb-1.5 block" htmlFor="apunte">
            Anota tu idea si quieres (no se guarda)
          </label>
          <textarea
            id="apunte"
            className="campo w-full"
            rows={3}
            value={apunte}
            onChange={(e) => setApunte(e.target.value)}
          />
          <div className="accion-fija">
            <button className="btn-primario" onClick={firme(() => setRevelado(true))}>
              Mostrar respuesta esperada
            </button>
          </div>
        </div>
      ) : (
        <div className="encender">
          <div className="mb-1 space-y-3">
            <p className="caja-ok">
              <span className="caja-rotulo text-fosforo-500">Respuesta esperada:</span> {data.respuestaEsperada}
            </p>
            <p className="caja-info">
              <span className="caja-rotulo text-senal">Razonamiento:</span> {data.razonamiento}
            </p>
          </div>
          <div className="accion-fija">
            <p className="etiqueta mb-2">¿Tu respuesta iba por ahí?</p>
            <BotonesAutoevaluacion onGrado={onResuelto} />
          </div>
        </div>
      )}
    </div>
  )
}
