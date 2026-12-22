// Pregunta de opción múltiple: opciones barajadas + "No sé" siempre.
// Respuesta inmediata: veredicto (con los puntos), por qué es correcta la buena
// y POR QUÉ NO la que elegiste; las demás opciones, con su porqué, a un toque.
// Botón "Ver un ejemplo" con un caso del mundo de Diego.
// Teclado: 1-9 eligen opción, 0 = No sé, Intro = siguiente.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ambiente } from '../lib/ambiente.js'
import { IcoAviso, IcoIdea, IcoReloj } from './Iconos.jsx'
import { sinRotulo } from '../lib/texto.js'
import { xpPorRespuesta } from '../lib/xp.js'
import { traerALaVista } from '../lib/desplazar.js'
import { usarGracia } from '../lib/gracia.js'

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

/**
 * Veredicto de una respuesta: bloque relleno (verde, rojo, azul o ámbar). Es lo
 * único que no es verde sobre negro. Los puntos solo van DENTRO del bloque al
 * acertar (premio visible); si no, los 10 de responder se dicen debajo, en
 * pequeño y con su porqué: un "+10 XP" sobre el rojo parecía premiar el fallo.
 */
// Nombres de clase enteros: Tailwind solo conserva los que ve escritos.
const CLASE_VEREDICTO = { ok: 'veredicto-ok', mal: 'veredicto-mal', nose: 'veredicto-nose', tiempo: 'veredicto-tiempo' }

export function Veredicto({ tipo, texto, xp = null }) {
  const icono = { ok: '✓', mal: '✕', nose: '?', tiempo: <IcoReloj className="h-5 w-5" /> }[tipo]
  const premio = tipo === 'ok'
  return (
    <div>
      <p className={`veredicto ${CLASE_VEREDICTO[tipo] ?? ''}`}>
        <span aria-hidden="true">{icono}</span>
        <span>{texto}</span>
        {premio && xp != null && <span className="veredicto-xp">+{xp} XP</span>}
      </p>
      {!premio && xp > 0 && <p className="veredicto-nota">+{xp} XP por responder</p>}
    </div>
  )
}

export default function Question({ data, onResuelto, textoSiguiente = 'Siguiente', conXp = true, nota = null }) {
  // Baraja una vez por item para que la correcta no esté siempre en la misma posición.
  const opciones = useMemo(() => barajar(data.opciones), [data.id])
  const [elegida, setElegida] = useState(null)
  const [verEjemplo, setVerEjemplo] = useState(false)
  const resultado = useRef(null)

  const correcta = opciones.find((o) => o.correcta)
  const respondida = elegida !== null
  const acerto = respondida && elegida.correcta
  // Un doble toque no responde la pregunta que llega ni se salta el porqué.
  const firme = usarGracia(`${data.id}|${respondida}`)

  const elegir = (opcion) => {
    if (respondida) return
    setElegida(opcion)
    // La lluvia responde: se acelera si aciertas, se tiñe de rojo si no.
    if (opcion.correcta) ambiente.pulso('exito')
    else if (!opcion.noSe) ambiente.pulso('error')
  }
  const seguir = () => onResuelto(acerto ? 'bien' : 'mal')

  // Al responder, el veredicto y su explicación se llevan a la vista: que el
  // botón "Siguiente" esté siempre a mano no debe invitar a saltarse el porqué.
  useEffect(() => {
    if (respondida) traerALaVista(resultado.current)
  }, [respondida])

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

  // Tras responder quedan a la vista la correcta y la que elegiste; el resto
  // se pliega (con su porqué) para que la explicación quepa en la pantalla.
  const otras = respondida ? opciones.filter((o) => !o.correcta && o !== elegida) : []

  return (
    <div>
      {data.trampa && (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-sm border border-ambar/60 bg-ambar/10 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider text-ambar">
          <IcoAviso className="h-3.5 w-3.5" /> Pregunta trampa
        </p>
      )}
      {nota && !respondida && <p className="mb-2.5 text-[13px] leading-snug text-senal">{nota}</p>}
      <h2 className="mb-4 font-sans text-lg font-semibold leading-snug text-fosforo-50">{data.pregunta}</h2>

      {!respondida ? (
        <div className="grid gap-2.5" role="group" aria-label="Opciones de respuesta">
          {opciones.map((opcion, i) => (
            <button key={i} className="opcion" onClick={firme(() => elegir(opcion))}>
              <span className="opcion-tecla" aria-hidden="true">
                {LETRAS[i]}
              </span>
              <span>{opcion.texto}</span>
            </button>
          ))}
          <button className="opcion opcion-nose" onClick={firme(() => elegir(NO_SE))}>
            <span className="opcion-tecla" aria-hidden="true">
              ?
            </span>
            <span>No sé</span>
          </button>
        </div>
      ) : (
        <div ref={resultado} className="encender scroll-mt-14">
          <div className="mb-1 space-y-3" role="status">
            <Veredicto
              tipo={acerto ? 'ok' : elegida.noSe ? 'nose' : 'mal'}
              texto={acerto ? 'Correcto' : elegida.noSe ? 'Bien dicho' : 'No era esa'}
              xp={conXp ? xpPorRespuesta(acerto) : null}
            />
            <div className="grid gap-2.5">
              {opciones.map((opcion, i) =>
                opcion.correcta || opcion === elegida ? (
                  <div key={i} className={`opcion ${opcion.correcta ? 'opcion-ok' : 'opcion-mal'}`}>
                    <span className="opcion-tecla" aria-hidden="true">
                      {opcion.correcta ? '✓' : '✕'}
                    </span>
                    <span>{opcion.texto}</span>
                  </div>
                ) : null,
              )}
            </div>
            {!acerto && (
              <p className="font-mono text-sm text-fosforo-100">
                {elegida.noSe ? '> "No sé" enseña más que adivinar. Aquí va:' : '> Así se entiende:'}
              </p>
            )}
            {!acerto && !elegida.noSe && (
              <p className="caja-no">
                <span className="caja-rotulo text-peligro-claro">Por qué no:</span> {sinRotulo(elegida.explicacion)}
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
            {otras.length > 0 && (
              <details className="caja-neutra">
                <summary className="cursor-pointer font-mono text-sm text-fosforo-300">
                  Por qué no las otras ({otras.length})
                </summary>
                <ul className="mt-2 space-y-2.5">
                  {otras.map((o, i) => (
                    <li key={i}>
                      <span className="font-semibold text-fosforo-50">{o.texto}</span>
                      {o.explicacion ? <span className="block text-fosforo-100">{sinRotulo(o.explicacion)}</span> : null}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <div className="accion-fija">
            <button className="btn-primario" onClick={firme(seguir)}>
              {textoSiguiente}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
