// RÁFAGA: 60 segundos, una pulsación para empezar, sin explicaciones durante la
// carrera. Todo el diseño está subordinado a dos cosas: coste de arranque cero
// y urgencia constante.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useEstado, useFoco } from '../estado.js'
import { sonido } from '../lib/sonido.js'
import { ambiente, useAmbiente } from '../lib/ambiente.js'
import { Dato } from '../components/SessionSummary.jsx'
import { IcoCerrar, IcoRacha } from '../components/Iconos.jsx'
import { conPunto, sinRotulo } from '../lib/texto.js'
import {
  DURACION_S,
  BONUS_ACIERTO_S,
  PENALIZACION_FALLO_S,
  RATING_INICIAL,
  aplicarElo,
  construirCola,
  esJefe,
  multiplicador,
  puntos,
  rafagaInicial,
  reunirPreguntas,
  siguienteHito,
} from '../lib/rafaga.js'

function barajar(lista) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

export default function Rafaga() {
  const { estado, actualizar, examenActivo, navegar } = useEstado()
  const codigo = examenActivo?.meta?.codigo
  const guardado = estado.rafaga?.[codigo] ?? rafagaInicial()

  const [fase, setFase] = useState('inicio')
  const [cola, setCola] = useState([])
  const [indice, setIndice] = useState(0)
  const [msRestantes, setMsRestantes] = useState(DURACION_S * 1000)
  const [combo, setCombo] = useState(0)
  const [puntuacion, setPuntuacion] = useState(0)
  const [flash, setFlash] = useState(null)
  const [pop, setPop] = useState(null)
  const [resumen, setResumen] = useState(null)

  const acumulado = useRef({ aciertos: 0, fallos: 0, fallados: [], ratings: {}, rating: 0, maxCombo: 0, puntos: 0 })
  const finRef = useRef(0)
  const ultimoTic = useRef(null)
  const bloqueado = useRef(false)
  const faseRef = useRef('inicio')
  faseRef.current = fase

  // Lluvia en calma (los pulsos de acierto, fallo y récord siguen saliendo) y,
  // en carrera, sin barras de navegación: un toque de más no te saca.
  useAmbiente('calma')
  useFoco(fase === 'corriendo')

  const preguntas = useMemo(
    () => (examenActivo ? reunirPreguntas(examenActivo.datos) : []),
    [examenActivo],
  )

  const actual = cola[indice]
  const jefe = esJefe(indice)
  const opciones = useMemo(
    () => (actual ? barajar(actual.pregunta.opciones) : []),
    [actual?.pregunta?.id],
  )

  // Reloj. Intervalo corto para que el número se mueva de verdad.
  useEffect(() => {
    if (fase !== 'corriendo') return
    const id = setInterval(() => {
      const queda = Math.max(0, finRef.current - Date.now())
      setMsRestantes(queda)
      const seg = Math.ceil(queda / 1000)
      if (seg <= 10 && seg > 0 && ultimoTic.current !== seg) {
        ultimoTic.current = seg
        sonido.cuentaAtras()
      }
      if (queda <= 0) terminar()
    }, 80)
    return () => clearInterval(id)
  }, [fase])

  // Teclas 1-4: responder sin soltar el teclado es la mitad de la velocidad.
  useEffect(() => {
    if (fase !== 'corriendo') return
    const onKey = (e) => {
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= opciones.length) responder(opciones[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fase, opciones, indice, combo])

  function empezar() {
    const ratings = { ...(guardado.ratingsPregunta || {}) }
    setCola(construirCola(preguntas, guardado.rating, ratings))
    acumulado.current = {
      aciertos: 0,
      fallos: 0,
      fallados: [],
      ratings,
      rating: guardado.rating,
      maxCombo: 0,
      puntos: 0,
    }
    setIndice(0)
    setCombo(0)
    setPuntuacion(0)
    setResumen(null)
    setFlash(null)
    setPop(null)
    ultimoTic.current = null
    bloqueado.current = false
    finRef.current = Date.now() + DURACION_S * 1000
    setMsRestantes(DURACION_S * 1000)
    setFase('corriendo')
    sonido.acierto(0)
  }

  function responder(opcion) {
    if (bloqueado.current || faseRef.current !== 'corriendo' || !actual) return
    bloqueado.current = true

    const acierto = !!opcion.correcta
    const acc = acumulado.current
    const idPregunta = actual.pregunta.id
    const ratingPregunta = acc.ratings[idPregunta] ?? RATING_INICIAL
    const elo = aplicarElo(acc.rating, ratingPregunta, acierto)
    acc.rating = elo.jugador
    acc.ratings[idPregunta] = elo.pregunta

    if (acierto) {
      const nuevoCombo = combo + 1
      const gana = puntos(ratingPregunta, combo, jefe)
      acc.aciertos += 1
      acc.maxCombo = Math.max(acc.maxCombo, nuevoCombo)
      acc.puntos += gana
      setCombo(nuevoCombo)
      setPuntuacion(acc.puntos)
      setPop({ texto: '+' + gana, bueno: true, id: indice })
      setFlash('bien')
      ambiente.pulso('exito')
      finRef.current += BONUS_ACIERTO_S * 1000
      if (jefe) sonido.jefe()
      else if (nuevoCombo === 3 || nuevoCombo === 6 || nuevoCombo === 10) sonido.comboHito()
      else sonido.acierto(nuevoCombo)
    } else {
      acc.fallos += 1
      acc.fallados.push({ pregunta: actual.pregunta, elegida: opcion, dominio: actual.dominio })
      setCombo(0)
      setPop({ texto: '-' + PENALIZACION_FALLO_S + 's', bueno: false, id: indice })
      setFlash('mal')
      ambiente.pulso('error')
      finRef.current -= PENALIZACION_FALLO_S * 1000
      sonido.fallo()
    }

    // Sin explicaciones aquí: cortan el ritmo. Van todas juntas al final.
    setTimeout(
      () => {
        setFlash(null)
        bloqueado.current = false
        if (Date.now() >= finRef.current) {
          terminar()
          return
        }
        setIndice((i) => (i + 1 < cola.length ? i + 1 : 0))
      },
      acierto ? 260 : 420,
    )
  }

  function terminar() {
    if (faseRef.current === 'fin') return
    faseRef.current = 'fin'
    const acc = acumulado.current
    const puntosFinales = acc.puntos
    const anterior = guardado
    const esRecord = puntosFinales > (anterior.record ?? 0)

    setFase('fin')
    setPuntuacion(puntosFinales)
    sonido.finCarrera(esRecord)
    if (esRecord) ambiente.pulso('nivel')

    actualizar((e) => {
      if (!e.rafaga) e.rafaga = {}
      const previo = e.rafaga[codigo] ?? rafagaInicial()
      e.rafaga[codigo] = {
        rating: acc.rating,
        record: Math.max(previo.record ?? 0, puntosFinales),
        carreras: (previo.carreras ?? 0) + 1,
        ratingsPregunta: acc.ratings,
        mejorCombo: Math.max(previo.mejorCombo ?? 0, acc.maxCombo),
      }
    })

    setResumen({
      puntuacion: puntosFinales,
      esRecord,
      recordPrevio: anterior.record ?? 0,
      ratingPrevio: anterior.rating,
      rating: acc.rating,
      aciertos: acc.aciertos,
      fallos: acc.fallos,
      maxCombo: acc.maxCombo,
      fallados: acc.fallados,
    })
  }

  if (!examenActivo) return <p className="tarjeta">Elige un curso en Inicio.</p>

  if (preguntas.length < 5) {
    return <div className="caja-aviso !bg-[#1c1500]">Este curso todavía no tiene preguntas suficientes para el modo Ráfaga.</div>
  }

  // ---------- INICIO: una sola pulsación ----------
  if (fase === 'inicio') {
    return (
      <div className="encender text-center">
        <section className="tarjeta visor">
          <p className="etiqueta mb-1">{codigo} · Ráfaga</p>
          <p className="mb-6 text-sm text-fosforo-300">
            {DURACION_S} segundos. Acertar suma {BONUS_ACIERTO_S} s, fallar resta {PENALIZACION_FALLO_S} s.
          </p>

          <button
            className="mx-auto flex h-44 w-44 items-center justify-center rounded-full border-2 border-fosforo-500 bg-fosforo-900/40 font-mono text-2xl font-bold tracking-widest text-fosforo-50 shadow-fosforo-fuerte transition-transform hover:scale-105 hover:bg-fosforo-800/60 active:scale-95"
            onClick={empezar}
            autoFocus
          >
            EMPEZAR
          </button>

          <div className="mx-auto mt-8 grid max-w-sm grid-cols-3 gap-3">
            <Dato valor={guardado.rating} nombre="rating" />
            <Dato valor={guardado.record} nombre="récord" />
            <Dato valor={guardado.carreras} nombre="carreras" />
          </div>
        </section>
      </div>
    )
  }

  // ---------- CARRERA ----------
  if (fase === 'corriendo') {
    const seg = Math.ceil(msRestantes / 1000)
    const apurado = seg <= 10
    const mult = multiplicador(combo)
    const anchoBarra = Math.min(100, (msRestantes / (DURACION_S * 1000)) * 100)
    return (
      <div
        className={
          'tarjeta visor relative transition-colors duration-150 ' +
          (flash === 'bien' ? '!border-fosforo-500 !bg-[#03200c]' : flash === 'mal' ? '!border-peligro !bg-[#1a0606]' : '')
        }
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          {/* Sin parpadeo: al apagarse, el número dejaba de leerse justo cuando más importa. */}
          <div className={'font-mono text-4xl font-bold tabular-nums ' + (apurado ? 'text-peligro' : 'text-fosforo-50')}>
            {seg}
            <span className={'text-base font-medium ' + (apurado ? 'text-peligro-claro' : 'text-fosforo-300')}>s</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="font-mono text-2xl font-bold tabular-nums text-fosforo-500">{puntuacion}</p>
              {combo >= 2 && (
                <p className="flex items-center justify-end gap-1 font-mono text-xs font-bold text-ambar">
                  <IcoRacha className="h-3.5 w-3.5" /> {combo} seguidas {mult > 1 ? '· x' + mult : ''}
                </p>
              )}
            </div>
            <button
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fosforo-300 transition-colors hover:text-fosforo-50"
              onClick={terminar}
              aria-label="Terminar la carrera ya"
              title="Terminar la carrera ya"
            >
              <IcoCerrar className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mb-4 h-1.5 overflow-hidden rounded-sm bg-fosforo-900/70">
          <div
            className={'h-full transition-[width] duration-100 ' + (apurado ? 'bg-peligro' : 'bg-fosforo-500')}
            style={{ width: anchoBarra + '%' }}
          />
        </div>

        {pop && (
          <p
            key={pop.id}
            className={
              'pointer-events-none absolute right-16 top-12 font-mono text-2xl font-bold flotar ' +
              (pop.bueno ? 'text-fosforo-500' : 'text-peligro')
            }
          >
            {pop.texto}
          </p>
        )}

        {jefe && (
          <p className="mb-3 rounded-sm border border-ambar bg-ambar/15 px-3 py-1.5 text-center font-mono text-xs font-bold uppercase tracking-wider text-ambar">
            Pregunta jefe · puntos x3
          </p>
        )}

        <p className="etiqueta mb-1">{actual.dominio}</p>
        <h2 className="mb-4 font-sans text-lg font-semibold leading-snug text-fosforo-50">{actual.pregunta.pregunta}</h2>

        <div className="grid gap-2.5">
          {opciones.map((opcion, i) => (
            <button
              key={i}
              disabled={!!flash}
              className={'opcion ' + (flash && opcion.correcta ? 'opcion-ok' : '')}
              onClick={() => responder(opcion)}
            >
              <span className="opcion-tecla" aria-hidden="true">
                {i + 1}
              </span>
              <span>{opcion.texto}</span>
            </button>
          ))}
        </div>

        <p className="mt-4 hidden text-center font-mono text-xs text-fosforo-300 lg:block">
          Teclas 1 a {opciones.length} para responder sin mouse
        </p>
      </div>
    )
  }

  // ---------- FIN ----------
  const hito = siguienteHito({
    rating: resumen.rating,
    puntuacion: resumen.puntuacion,
    record: resumen.recordPrevio,
  })
  const deltaRating = resumen.rating - resumen.ratingPrevio

  return (
    <div className="encender">
      <section className="tarjeta visor mb-4 text-center">
        {resumen.esRecord && <p className="etiqueta mb-1 !text-ambar">Récord nuevo</p>}
        <p className="font-mono text-6xl font-bold tabular-nums text-fosforo-50">{resumen.puntuacion}</p>
        <p className="mt-1 text-sm text-fosforo-300">
          {resumen.aciertos} aciertos · {resumen.fallos} errores · mejor combo {resumen.maxCombo}
        </p>
        <p className="mt-3 font-mono text-lg font-bold tabular-nums text-fosforo-100">
          Rating {resumen.rating}{' '}
          <span className={deltaRating >= 0 ? 'text-fosforo-500' : 'text-peligro'}>
            {deltaRating >= 0 ? '+' : ''}
            {deltaRating}
          </span>
        </p>

        {hito && <p className="caja-info mt-4 text-center text-sm">Te faltan {hito.texto}.</p>}

        <div className="mt-5 flex gap-2">
          <button className="btn-primario flex-1" onClick={empezar} autoFocus>
            Otra ({DURACION_S} s)
          </button>
          <button className="btn-secundario" onClick={() => navegar('inicio')}>
            Salir
          </button>
        </div>
      </section>

      {resumen.fallados.length > 0 && (
        <section className="tarjeta">
          <h3 className="etiqueta mb-3 !text-fosforo-500">Lo que fallaste ({resumen.fallados.length})</h3>
          <div className="space-y-5">
            {resumen.fallados.map((f, i) => {
              const correcta = f.pregunta.opciones.find((o) => o.correcta)
              return (
                <div key={i} className="space-y-2 border-t border-fosforo-900 pt-4 first:border-0 first:pt-0">
                  <p className="font-semibold leading-snug text-fosforo-50">{f.pregunta.pregunta}</p>
                  <p className="caja-no">
                    <span className="caja-rotulo text-peligro-claro">Elegiste:</span> {conPunto(f.elegida.texto)} {sinRotulo(f.elegida.explicacion)}
                  </p>
                  <p className="caja-ok">
                    <span className="caja-rotulo text-fosforo-500">Era:</span> {conPunto(correcta.texto)} {sinRotulo(correcta.explicacion)}
                  </p>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
