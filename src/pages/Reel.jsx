// MODO REEL: como los reels de preguntas que enganchan.
// Pregunta grande, 3 opciones, cuenta atrás circular de 15 s, la voz la lee
// (e ilumina la opción que está leyendo), las incorrectas se apagan y se revela
// la buena con su "por qué no". Va en tandas de 5 con cierre claro, y pasa sola
// a la siguiente para poder usarlo sin manos.
// Elige primero lo que menos dominas (cajas Leitner bajas) y alimenta el Leitner.
import { useEffect, useRef, useState } from 'react'
import { useEstado } from '../estado.js'
import { calificar, hoyISO } from '../lib/leitner.js'
import { actualizarRacha, xpPorRespuesta } from '../lib/xp.js'
import { sonido } from '../lib/sonido.js'
import { reunirPreguntas } from '../lib/rafaga.js'
import { ambiente, useAmbiente } from '../lib/ambiente.js'
import { voz } from '../lib/voz.js'
import { LETRAS, guionDeReel } from '../lib/textosVoz.js'
import { sinRotulo } from '../lib/texto.js'
import { abrirEn, traerALaVista } from '../lib/desplazar.js'
import { usarGracia } from '../lib/gracia.js'
import { useInfoVoz } from '../lib/usarVoz.js'
import { Dato } from '../components/SessionSummary.jsx'
import { Veredicto } from '../components/Question.jsx'
import { IcoAltavoz, IcoAltavozNo, IcoCerrar, IcoPausa, IcoPlay, IcoRacha } from '../components/Iconos.jsx'

// Segundos para responder. Eran 8 y se quedaban cortos: 15 desde el 21.12.2026,
// igual que en el reel de las flashcards. No corren mientras la voz lee.
export const SEGUNDOS = 15
export const TANDA = 5
const CIRC = 2 * Math.PI * 26

function barajar(lista) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

export function elegirSiguiente(preguntas, leitner, ultimaId) {
  const caja = (p) => leitner[p.id]?.box ?? 0
  const orden = barajar(preguntas).sort((a, b) => caja(a) - caja(b))
  const min = caja(orden[0])
  const bajas = orden.filter((p) => caja(p) <= min + 1 && p.id !== ultimaId)
  return bajas[0] ?? orden[0]
}

/** Tiempo para leer la explicación antes de pasar sola a la siguiente. */
export function tiempoLectura(textos) {
  const letras = textos.filter(Boolean).join(' ').length
  return Math.min(18000, Math.max(4000, 2200 + letras * 55))
}

export default function Reel() {
  const { estado, actualizar, examenActivo, navegar } = useEstado()
  const codigo = examenActivo?.meta?.codigo
  const preguntas = useRef(reunirPreguntas(examenActivo?.datos)).current
  const conVoz = estado.reel?.voz ?? true
  const auto = estado.reel?.auto ?? true
  const infoVoz = useInfoVoz()
  // Sin voz posible en este aparato. Mientras las voces aún se buscan no se
  // sabe, y no se avisa (antes salía un aviso falso al abrir).
  // Los clips cifrados no cuentan hasta que se escribe la frase en este aparato.
  const vozCerrada = infoVoz.nClips > 0 && infoVoz.cifrado && !infoVoz.abierta
  const sinVoz = conVoz && infoVoz.cargada && (infoVoz.nClips === 0 || vozCerrada) && !infoVoz.hayVozEs

  const [actual, setActual] = useState(null)
  const [opciones, setOpciones] = useState([])
  const [elegida, setElegida] = useState(null)
  const [t, setT] = useState(SEGUNDOS)
  const [racha, setRacha] = useState(0)
  const [pausa, setPausa] = useState(false)
  const [leyendo, setLeyendo] = useState(-1) // 0 = pregunta, 1..3 = opción que suena
  const [tanda, setTanda] = useState({ n: 0, aciertos: 0 })
  const [fin, setFin] = useState(false)
  const [autoMs, setAutoMs] = useState(null)
  const [autoParado, setAutoParado] = useState(false)
  const [ayudaVoz, setAyudaVoz] = useState(false)
  // La voz suena en este aparato, pero esta pregunta aún no está grabada (un
  // curso recién añadido, un texto que cambió): se lee en silencio y el botón
  // lo dice, para que no parezca que la voz dejó de funcionar.
  const sinClip = conVoz && !sinVoz && infoVoz.cargada && !!actual && !voz.puedeDecir(actual.pregunta)
  const ultima = useRef(null)
  const resultado = useRef(null)

  useAmbiente('calma')
  // Un doble toque no responde la pregunta que llega ni se salta el porqué.
  const firme = usarGracia(`${actual?.id}|${elegida !== null}|${fin}`)

  const siguiente = () => {
    const leitner = estado.examenes?.[codigo]?.leitner ?? {}
    const p = elegirSiguiente(preguntas, leitner, ultima.current)
    if (!p) return
    ultima.current = p.id
    const buena = p.opciones.find((o) => o.correcta)
    const malas = barajar(p.opciones.filter((o) => !o.correcta)).slice(0, 2)
    // Cuando la voz va a sonar, cada pregunta sale siempre con las mismas tres
    // opciones y en el mismo orden: así está grabada, cada opción con su letra.
    // Si este aparato va a leer en silencio, se barajan.
    const ops = conVoz && !sinVoz ? guionDeReel(p).opciones : barajar([buena, ...malas])
    setActual(p)
    setOpciones(ops)
    setElegida(null)
    setAutoMs(null)
    setAutoParado(false)
    setT(SEGUNDOS)
    if (conVoz) voz.decir([p.pregunta, ...ops.map((o, i) => `${LETRAS[i]}, ${o.texto}`)], { alCambiar: setLeyendo })
    else setLeyendo(-1)
  }

  // Tras responder: o resumen de la tanda, o la siguiente pregunta.
  const avanzar = () => {
    if (tanda.n >= TANDA) {
      voz.callar()
      setFin(true)
      ambiente.pulso(tanda.aciertos === TANDA ? 'nivel' : 'exito')
      if (tanda.aciertos === TANDA) sonido.comboHito()
    } else siguiente()
  }

  const otraTanda = () => {
    setTanda({ n: 0, aciertos: 0 })
    setFin(false)
    siguiente()
  }

  const salir = () => {
    voz.callar()
    navegar('inicio')
  }

  useEffect(() => {
    siguiente()
    return () => voz.callar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cuenta atrás. No corre mientras la voz lee (no se castiga escuchar).
  useEffect(() => {
    if (!actual || elegida || pausa || fin) return undefined
    const iv = setInterval(() => {
      if (conVoz && voz.hablando) return
      setT((x) => Math.max(0, x - 0.1))
    }, 100)
    return () => clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual, elegida, pausa, fin, conVoz])

  useEffect(() => {
    if (actual && !elegida && t <= 0) responder({ tiempo: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t])

  // Avance automático: cuando la voz termina, deja tiempo de lectura y sigue.
  useEffect(() => {
    if (!elegida || !auto || autoParado || pausa || fin) {
      setAutoMs(null)
      return undefined
    }
    const buena = actual.opciones.find((o) => o.correcta)
    const ms = tiempoLectura([!elegida.correcta && elegida.explicacion, buena.explicacion, actual.ejemplo])
    let cancelado = false
    let to = 0
    const iv = setInterval(() => {
      if (cancelado || (conVoz && voz.hablando)) return
      clearInterval(iv)
      setAutoMs(ms)
      to = setTimeout(() => !cancelado && avanzar(), ms)
    }, 200)
    return () => {
      cancelado = true
      clearInterval(iv)
      clearTimeout(to)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegida, auto, autoParado, pausa, fin])

  function responder(op) {
    if (elegida || !actual) return
    const acierto = !!op?.correcta
    setElegida(op)
    if (acierto) sonido.acierto(racha)
    else sonido.fallo()
    if (acierto) ambiente.pulso('exito')
    else if (!op?.noSe) ambiente.pulso('error')
    if (conVoz) {
      // El veredicto y la respuesta suenan en una sola frase (ver textosVoz.js).
      const guion = guionDeReel(actual)
      voz.decir(acierto ? guion.acierto : guion.fallo, { alCambiar: () => setLeyendo(-1) })
    }
    const nuevaRacha = acierto ? racha + 1 : 0
    setRacha(nuevaRacha)
    setTanda((x) => ({ n: x.n + 1, aciertos: x.aciertos + (acierto ? 1 : 0) }))
    actualizar((s) => {
      if (!s.examenes[codigo]) s.examenes[codigo] = { xp: 0, leitner: {} }
      const ex = s.examenes[codigo]
      ex.leitner[actual.id] = calificar(ex.leitner[actual.id], actual.id, acierto ? 'bien' : 'mal')
      // Los 10 puntos son por responder: si se acaba el tiempo, no hay respuesta.
      if (!op?.tiempo) ex.xp += xpPorRespuesta(acierto)
      s.racha = actualizarRacha(s.racha, hoyISO())
      s.reel.jugadas += 1
      s.reel.mejorRacha = Math.max(s.reel.mejorRacha, nuevaRacha)
    })
  }

  // Al responder, la pregunta se encoge y el veredicto se lleva a la vista.
  useEffect(() => {
    if (elegida) traerALaVista(resultado.current)
  }, [elegida])

  // Teclado: 1-3 o A-C responden, 4 o D es "No sé", espacio o Intro siguen, Esc sale.
  useEffect(() => {
    const alPulsar = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape') return salir()
      if (fin) return undefined
      if (!elegida) {
        const i = '123'.indexOf(e.key) !== -1 ? '123'.indexOf(e.key) : 'abc'.indexOf(e.key.toLowerCase())
        if (i >= 0 && opciones[i]) responder(opciones[i])
        // "No sé" es el cuarto botón: 4, D, 0, N o ?.
        else if ('40?'.includes(e.key) || 'dn'.includes(e.key.toLowerCase())) responder({ noSe: true })
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        avanzar()
      }
      return undefined
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  })

  const marco =
    'fixed inset-0 z-40 flex flex-col overflow-y-auto bg-black/75 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-fosforo-100'

  if (!preguntas.length) {
    return <p className="tarjeta">Este curso no tiene preguntas.</p>
  }
  if (!actual) return null

  // ---------- Fin de la tanda ----------
  if (fin) {
    return (
      <div className={marco}>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
          <section className="tarjeta visor encender text-center" aria-label="Resumen de la tanda">
            <p className="etiqueta mb-2 !text-fosforo-500">Tanda completada</p>
            <h2 className="titulo mb-1 !text-4xl tabular-nums">
              {tanda.aciertos}/{TANDA}
            </h2>
            <p className="mb-5 text-sm text-fosforo-300">
              {tanda.aciertos === TANDA
                ? 'Pleno. Estas preguntas ya suben de caja.'
                : 'Las que fallaste volverán antes. Así funciona el repaso.'}
            </p>
            <div className="mb-6 grid grid-cols-2 gap-3">
              <Dato valor={racha} nombre="racha actual" />
              <Dato valor={estado.reel?.mejorRacha ?? 0} nombre="récord" />
            </div>
            <p className="mb-5 font-mono text-xs text-fosforo-300">Ya cuenta para tu racha de hoy.</p>
            <div className="grid gap-3">
              <button className="btn-primario" onClick={firme(otraTanda)} autoFocus>
                Otra tanda
              </button>
              <button className="btn-secundario" onClick={firme(salir)}>
                Salir
              </button>
            </div>
          </section>
        </div>
      </div>
    )
  }

  const buena = actual.opciones.find((o) => o.correcta)
  const respondida = elegida !== null
  const tiempoAgotado = respondida && elegida.tiempo
  const offset = CIRC * (1 - t / SEGUNDOS)
  const numero = Math.min(tanda.n + (respondida ? 0 : 1), TANDA)
  // Que pregunta y opciones quepan en una pantalla: letra según el largo.
  const largo = actual.pregunta.length
  const letraPregunta = largo > 170 ? 'text-lg lg:text-xl' : largo > 110 ? 'text-xl lg:text-2xl' : 'text-2xl lg:text-3xl'
  const letraOpcion = opciones.some((o) => o.texto.length > 70) ? '!text-[15px]' : '!text-base'
  const control = 'flex min-h-[44px] items-center gap-1.5 rounded-md px-2 font-mono text-xs text-fosforo-300 hover:text-fosforo-50'

  return (
    <div className={marco}>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="etiqueta min-w-0 truncate rounded-sm bg-black/85 px-2 py-1.5">
            {codigo} · {actual.dominio}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="rounded-sm bg-black/85 px-2 py-1 font-mono text-xs font-bold tabular-nums text-fosforo-50">
              {numero}/{TANDA}
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-sm border border-ambar/50 bg-black/85 px-2 py-1 font-mono text-xs font-bold text-ambar"
              title={`Racha de aciertos: ${racha}. Récord: ${estado.reel?.mejorRacha ?? 0}`}
              aria-label={`Racha de aciertos: ${racha}`}
            >
              <IcoRacha className="h-3.5 w-3.5" />
              {racha}
            </span>
            <button
              className="flex h-11 w-11 items-center justify-center rounded-md bg-black/85 text-fosforo-300 hover:text-fosforo-50"
              onClick={salir}
              aria-label="Salir del reel"
            >
              <IcoCerrar className="h-5 w-5" />
            </button>
          </span>
        </div>

        {/* Avance de la tanda: 5 casillas */}
        <div className="mb-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
          {Array.from({ length: TANDA }, (_, i) => (
            <span
              key={i}
              className={`h-1 rounded-sm ${i < tanda.n ? 'bg-fosforo-500' : i === tanda.n && !respondida ? 'bg-fosforo-700' : 'bg-fosforo-900'}`}
            />
          ))}
        </div>

        {/* Tras responder, la pregunta se encoge (sin reloj) para que el porqué quepa en pantalla. */}
        <section
          className={`tarjeta visor mb-3 text-center transition-shadow ${respondida ? '!px-4 !py-3' : '!p-4'} ${leyendo === 0 ? 'shadow-fosforo' : ''}`}
        >
          <svg
            viewBox="0 0 60 60"
            className={`mx-auto mb-2 h-12 w-12 -rotate-90 ${respondida ? 'hidden' : ''}`}
            role="img"
            aria-label={`Quedan ${Math.ceil(t)} segundos`}
          >
            <circle cx="30" cy="30" r="26" fill="none" stroke="#003b00" strokeWidth="5" />
            <circle
              cx="30"
              cy="30"
              r="26"
              fill="none"
              stroke={t < 3 ? '#ff5252' : '#00ff41'}
              strokeWidth="5"
              strokeDasharray={CIRC}
              strokeDashoffset={offset}
              style={{ filter: `drop-shadow(0 0 4px ${t < 3 ? 'rgba(255,82,82,.8)' : 'rgba(0,255,65,.8)'})` }}
            />
            <text
              x="30"
              y="36"
              textAnchor="middle"
              fill="#effff1"
              fontSize="17"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
              transform="rotate(90 30 30)"
            >
              {Math.ceil(t)}
            </text>
          </svg>
          <h2 className={`font-sans font-semibold leading-snug text-fosforo-50 ${respondida ? 'text-[15px]' : letraPregunta}`}>
            {actual.pregunta}
          </h2>
        </section>

        <div className="grid gap-2.5">
          {opciones.map((o, i) => {
            let cls = leyendo === i + 1 ? '!border-fosforo-400 shadow-fosforo' : ''
            if (respondida) {
              if (o.correcta) cls = 'opcion-ok'
              else if (o === elegida) cls = 'opcion-mal'
              else cls = '!-mt-2.5 !max-h-0 !border-0 !p-0 overflow-hidden opacity-0' // sin hueco: se pliega del todo
            }
            return (
              <button
                key={i}
                disabled={respondida}
                className={`opcion !bg-black/90 !py-3 font-semibold duration-500 ${letraOpcion} ${cls}`}
                onClick={firme(() => responder(o))}
              >
                <span className="opcion-tecla" aria-hidden="true">
                  {respondida && o.correcta ? '✓' : respondida && o === elegida ? '✕' : 'ABC'[i]}
                </span>
                <span>{o.texto}</span>
              </button>
            )
          })}
          {!respondida && (
            <button className="opcion opcion-nose !bg-black/90 !py-2.5" onClick={firme(() => responder({ noSe: true }))}>
              <span className="opcion-tecla" aria-hidden="true">
                ?
              </span>
              <span>No sé</span>
            </button>
          )}
        </div>

        {respondida && (
          <div ref={resultado} className="encender mt-3 scroll-mt-4 space-y-2.5" role="status">
            <Veredicto
              tipo={elegida.correcta ? 'ok' : tiempoAgotado ? 'tiempo' : elegida.noSe ? 'nose' : 'mal'}
              texto={
                elegida.correcta
                  ? 'Correcto'
                  : tiempoAgotado
                    ? 'Se acabó el tiempo'
                    : elegida.noSe
                      ? 'Ahora ya lo sabes'
                      : 'No era esa'
              }
              xp={tiempoAgotado ? null : xpPorRespuesta(!!elegida.correcta)}
            />
            {!elegida.correcta && elegida.explicacion && (
              <p className="caja-no !bg-[#1a0606]">
                <span className="caja-rotulo text-peligro-claro">Por qué no:</span> {sinRotulo(elegida.explicacion)}
              </p>
            )}
            <p className="caja-ok !bg-[#03200c]">
              <span className="caja-rotulo text-fosforo-500">Por qué sí:</span> {sinRotulo(buena.explicacion)}
            </p>
            {actual.ejemplo && (
              <p className="caja-info !bg-[#05161f]">
                <span className="caja-rotulo text-senal">En tu mundo:</span> {actual.ejemplo}
              </p>
            )}
          </div>
        )}

        {/* "Siguiente" siempre a la vista: pegado abajo aunque el porqué sea largo. */}
        {respondida && (
          <div className="reel-sigue">
            <button className="btn-primario" onClick={firme(avanzar)}>
              {tanda.n >= TANDA ? 'Ver resultado' : 'Siguiente'}
            </button>
            {autoMs != null && (
              <button
                className="mt-2 block w-full rounded-sm px-2 py-1.5 text-center font-mono text-xs text-fosforo-300"
                onClick={() => setAutoParado(true)}
              >
                <span className="mb-1.5 block h-1 overflow-hidden rounded-sm bg-fosforo-900">
                  <span
                    key={actual.id}
                    className="block h-full origin-left bg-fosforo-500"
                    style={{ animation: `vaciar ${autoMs}ms linear forwards` }}
                  />
                </span>
                Sigue sola en {Math.round(autoMs / 1000)} s · toca aquí para parar
              </button>
            )}
          </div>
        )}
        <div className={`grid gap-2 ${respondida ? 'pt-2' : 'mt-auto pt-4'}`}>
          {/* Solo si se pide (tocando "Sin voz"): un aviso fijo distraía en plena cuenta atrás. */}
          {sinClip && ayudaVoz && (
            <p className="rounded-sm bg-black/90 px-3 py-2 text-center text-xs leading-relaxed text-fosforo-100" role="status">
              Esta pregunta todavía no está grabada con tu voz: la leo en silencio.
            </p>
          )}
          {sinVoz && ayudaVoz && (
            <p className="rounded-sm bg-black/90 px-3 py-2 text-center text-xs leading-relaxed text-fosforo-100" role="status">
              {vozCerrada
                ? 'Tu voz está protegida con tu frase. Escríbela una vez y sonará en este aparato.'
                : 'Tu voz aún no está grabada aquí, y no uso las de Google ni las de España: leo en silencio.'}{' '}
              <button
                className="font-semibold text-fosforo-50 underline underline-offset-2"
                onClick={() => {
                  voz.callar()
                  abrirEn('aj-voz')
                  navegar('ajustes')
                }}
              >
                {vozCerrada ? 'Activar mi voz' : 'Opciones de voz'}
              </button>
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-x-2 rounded-md bg-black/85">
            <button className={control} onClick={() => setPausa((p) => !p)} aria-pressed={pausa}>
              {pausa ? <IcoPlay className="h-4 w-4" /> : <IcoPausa className="h-4 w-4" />}
              {pausa ? 'Seguir' : 'Pausa'}
            </button>
            {sinVoz || sinClip ? (
              <button
                className={control}
                aria-expanded={ayudaVoz}
                onClick={() => {
                  setAyudaVoz((v) => !v)
                  setPausa(true)
                }}
              >
                <IcoAltavozNo className="h-4 w-4" />
                Sin voz
              </button>
            ) : (
              <button
                className={control}
                aria-pressed={conVoz}
                onClick={() => {
                  if (conVoz) voz.callar()
                  actualizar((s) => {
                    s.reel.voz = !conVoz
                  })
                }}
              >
                {conVoz ? <IcoAltavoz className="h-4 w-4" /> : <IcoAltavozNo className="h-4 w-4" />}
                Voz {conVoz ? 'sí' : 'no'}
              </button>
            )}
            <button
              className={control}
              aria-pressed={auto}
              onClick={() =>
                actualizar((s) => {
                  s.reel.auto = !auto
                })
              }
            >
              <IcoPlay className="h-4 w-4" />
              Sola {auto ? 'sí' : 'no'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
