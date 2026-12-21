// Escenario: situación + pregunta → pensar (textarea opcional, NO persistida)
// → revelar respuesta esperada y razonamiento → autoevaluación.
import { useState } from 'react'
import { BotonesAutoevaluacion } from './Flashcard.jsx'

export default function Scenario({ data, onResuelto }) {
  const [revelado, setRevelado] = useState(false)
  const [apunte, setApunte] = useState('')

  return (
    <div>
      <p className="caja-neutra mb-4">{data.situacion}</p>
      <h2 className="mb-4 font-sans text-lg font-semibold leading-snug text-fosforo-50">{data.pregunta}</h2>

      {!revelado ? (
        <div>
          <label className="etiqueta mb-1.5 block" htmlFor="apunte">
            Apunta tu idea si quieres (no se guarda)
          </label>
          <textarea
            id="apunte"
            className="campo mb-4 w-full"
            rows={3}
            value={apunte}
            onChange={(e) => setApunte(e.target.value)}
          />
          <button className="btn-primario" onClick={() => setRevelado(true)}>
            Mostrar respuesta esperada
          </button>
        </div>
      ) : (
        <div className="encender">
          <div className="mb-5 space-y-3">
            <p className="caja-ok">
              <span className="caja-rotulo text-fosforo-500">Respuesta esperada:</span> {data.respuestaEsperada}
            </p>
            <p className="caja-info">
              <span className="caja-rotulo text-senal">Razonamiento:</span> {data.razonamiento}
            </p>
          </div>
          <p className="etiqueta mb-2">¿Tu respuesta iba por ahí?</p>
          <BotonesAutoevaluacion onGrado={onResuelto} />
        </div>
      )}
    </div>
  )
}
