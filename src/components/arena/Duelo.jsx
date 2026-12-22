// Un duelo de la Arena: presentación, combate pregunta a pregunta y cierre.
// Las reglas viven en lib/arena.js; aquí se pinta, se cronometra y se guarda.
//
// Ritmo: en un duelo, un acierto no se explica (se sigue peleando); un error
// para el reloj y enseña el porqué. En el entreno se explica siempre, porque
// ahí las preguntas son nuevas y no hay nada en juego.
import { useEffect, useRef, useState } from 'react'
import { useEstado, useFoco } from '../../estado.js'
import { sonido } from '../../lib/sonido.js'
import { ambiente } from '../../lib/ambiente.js'
import { sinRotulo } from '../../lib/texto.js'
import { traerALaVista } from '../../lib/desplazar.js'
import { usarGracia } from '../../lib/gracia.js'
import {
  abandonar,
  cerrarDuelo,
  iniciarDuelo,
  preguntaActual,
  registrarRespuesta,
  responder,
} from '../../lib/arena.js'
import BarraFoco from '../BarraFoco.jsx'
import { Veredicto } from '../Question.jsx'
import { IcoAviso } from '../Iconos.jsx'
import { Avatar, BarraVida } from './piezas.jsx'

const LETRAS = 'ABCDEFGHI'
const ESPERA_VERSUS_MS = 1800
const ESPERA_VERSUS_JEFE_MS = 3000
const ENTRE_GOLPES_MS = 380
const AVANCE_MS = 1150
const EN_LETRAS = { 5: 'Cinco', 7: 'Siete', 10: 'Diez' }

const limitar = (x, min, max) => Math.min(max, Math.max(min, x))

function reglaDe(partida, total) {
  const cuantas = EN_LETRAS[total] ?? total
  if (partida.tipo === 'jefe') return `${cuantas} preguntas. No responde: castiga cada error. Tres y estás fuera.`
  if (partida.tipo === 'defensa') return 'Tu fantasma responde como respondiste tú la última vez.'
  return `${cuantas} preguntas. Acertar rápido pega más fuerte.`
}

/** Lo que pasó en un turno, en una o dos líneas. */
function parteDelTurno(turno, partida) {
  const mio = turno.golpes.find((g) => g.de === 'jugador')
  const suyo = turno.golpes.find((g) => g.de === 'rival')
  const rival = partida.rival.nombre
  const lineas = []
  if (mio) {
    const extras = [
      mio.etiquetas.includes('rapido') && 'rápido',
      mio.etiquetas.includes('combo') && 'combo',
      mio.etiquetas.includes('venganza') && 'venganza',
    ].filter(Boolean)
    lineas.push({ bueno: true, texto: `Tu golpe: −${mio.dano}${extras.length ? ` (${extras.join(', ')})` : ''}` })
  }
  if (partida.tipo === 'jefe') {
    if (suyo) lineas.push({ bueno: false, texto: `${rival} te castiga: −${suyo.dano}${turno.noSe ? ' (menos, por decir "No sé")' : ''}` })
  } else if (partida.tipo !== 'entreno') {
    if (suyo) lineas.push({ bueno: false, texto: `${rival} acertó: −${suyo.dano}` })
    else if (turno.rivalOk === false) lineas.push({ bueno: true, texto: `${rival} falló` })
  }
  return lineas
}

function Luchador({ avatar, clase, nombre, vida, max, rival = false, golpes }) {
  const recibidos = golpes.filter((g) => (rival ? g.de === 'jugador' : g.de === 'rival'))
  const ultimo = recibidos[recibidos.length - 1]
  return (
    <div className="relative min-w-0">
      <div className={`mb-1.5 flex items-center gap-2 ${rival ? 'flex-row-reverse text-right' : ''}`}>
        <span key={ultimo?.id ?? 'quieto'} className={ultimo ? 'sacudir' : 'inline-block'}>
          <Avatar emoji={avatar} clase={clase} className="h-9 w-9 text-xl" />
        </span>
        {/* Hasta dos líneas: los nombres de los jefes son largos y se leen enteros. */}
        <span className="line-clamp-2 min-w-0 flex-1 font-mono text-xs font-bold leading-tight text-fosforo-50 [overflow-wrap:anywhere]">
          {nombre}
        </span>
      </div>
      <div className={`flex items-center gap-1.5 ${rival ? 'flex-row-reverse' : ''}`}>
        <span className={`w-7 shrink-0 font-mono text-[11px] tabular-nums text-fosforo-300 ${rival ? 'text-right' : ''}`}>
          {Math.max(0, vida)}
        </span>
        <div className="min-w-0 flex-1">
          <BarraVida vida={vida} max={max} rival={rival} nombre={nombre} />
        </div>
      </div>
      {recibidos.map((g) => (
        <span
          key={g.id}
          className={`flotar pointer-events-none absolute top-0 font-mono text-2xl font-bold ${
            rival ? 'left-1 text-fosforo-500' : 'right-1 text-peligro'
          }`}
          aria-hidden="true"
        >
          −{g.dano}
        </span>
      ))}
    </div>
  )
}

export default function Duelo({ partida, niveles, rating, alTerminar, alSalir }) {
  const { estado, actualizar } = useEstado()
  const estadoActual = useRef(estado)
  estadoActual.current = estado

  const esEntreno = partida.tipo === 'entreno'
  const esJefe = partida.tipo === 'jefe'
  const [fase, setFase] = useState(esEntreno ? 'combate' : 'versus')
  const [duelo, setDuelo] = useState(() => iniciarDuelo(partida))
  // La pregunta recién respondida, mientras se ve qué pasó con ella.
  const [revelado, setRevelado] = useState(null)
  // La vida que se ve: baja golpe a golpe, no de una vez.
  const [vidas, setVidas] = useState(() => ({ jugador: duelo.vidaJugador, rival: duelo.vidaRival }))
  const [golpes, setGolpes] = useState([])
  const [restante, setRestante] = useState(() => partida.preguntas[0]?.limiteMs ?? 0)
  const [saliendo, setSaliendo] = useState(false)

  const restanteRef = useRef(restante)
  const ultimoTic = useRef(null)
  const bloqueado = useRef(false)
  const cerrado = useRef(false)
  const esperas = useRef([])
  const cuenta = useRef(0)
  const zonaResultado = useRef(null)

  // Sin barras de navegación: un toque de más no te saca del duelo.
  useFoco(true)
  // Ni un doble toque responde la pregunta que llega, se salta el porqué o te rinde.
  const firme = usarGracia(`${fase}|${duelo.indice}|${!!revelado}|${saliendo}`)

  const despues = (ms, fn) => {
    esperas.current.push(setTimeout(fn, ms))
  }
  useEffect(() => () => esperas.current.forEach(clearTimeout), [])

  const pregunta = revelado ? revelado.pregunta : preguntaActual(duelo)
  const total = duelo.preguntas.length
  const enSubita = revelado ? revelado.subita : duelo.muerteSubita
  const numero = Math.min(total, revelado ? duelo.indice : duelo.indice + 1)
  const corriendo = fase === 'combate' && !revelado && !saliendo && !!pregunta

  function empezarPregunta(p) {
    if (!p) return
    restanteRef.current = p.limiteMs
    ultimoTic.current = null
    setRestante(p.limiteMs)
  }

  // Presentación: unos segundos de "VS" (se salta con un toque).
  useEffect(() => {
    if (fase !== 'versus') return
    if (esJefe) sonido.jefe()
    const id = setTimeout(() => setFase('combate'), esJefe ? ESPERA_VERSUS_JEFE_MS : ESPERA_VERSUS_MS)
    return () => clearTimeout(id)
  }, [fase, esJefe])

  useEffect(() => {
    if (fase === 'combate') empezarPregunta(preguntaActual(duelo))
    // Solo al entrar en combate: cada pregunta siguiente arranca su reloj en avanzar().
  }, [fase])

  // Reloj de la pregunta. Se para mientras se ve una respuesta, mientras se
  // confirma la salida y con la app en segundo plano.
  useEffect(() => {
    if (!corriendo) return
    let antes = performance.now()
    const alVolver = () => {
      antes = performance.now()
    }
    const id = setInterval(() => {
      const ahora = performance.now()
      if (document.hidden) {
        antes = ahora
        return
      }
      restanteRef.current = Math.max(0, restanteRef.current - (ahora - antes))
      antes = ahora
      setRestante(restanteRef.current)
      const seg = Math.ceil(restanteRef.current / 1000)
      if (seg <= 5 && seg > 0 && ultimoTic.current !== seg) {
        ultimoTic.current = seg
        sonido.cuentaAtras()
      }
      if (restanteRef.current <= 0) contestarRef.current(null, { tiempo: true })
    }, 80)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [corriendo])

  function contestar(opcion, { noSe = false, tiempo = false } = {}) {
    if (bloqueado.current || fase !== 'combate' || revelado || saliendo) return
    const p = preguntaActual(duelo)
    if (!p) return
    bloqueado.current = true

    const ok = !!opcion?.correcta
    const fraccion = tiempo ? 1 : limitar(1 - restanteRef.current / p.limiteMs, 0, 1)
    const nuevo = responder(duelo, { ok, fraccionUsada: fraccion, eleccion: opcion?.texto ?? null, noSe })
    const turno = nuevo.turnos[nuevo.turnos.length - 1]
    // Cada respuesta se guarda al momento: si cierras la app a mitad, no se pierde.
    actualizar((s) => {
      registrarRespuesta(s, partida.codigo, p.id, ok, fraccion)
    })

    if (ok) {
      ambiente.pulso('exito')
      if (nuevo.combo === 3 || nuevo.combo === 5 || nuevo.combo === 7) sonido.comboHito()
      else sonido.acierto(nuevo.combo)
    } else {
      ambiente.pulso('error')
      sonido.fallo()
    }

    // Los golpes se ven uno detrás de otro, en el orden en que se dieron.
    let jugador = duelo.vidaJugador
    let rival = duelo.vidaRival
    turno.golpes.forEach((g, i) => {
      if (g.de === 'jugador') rival = Math.max(0, rival - g.dano)
      else jugador = Math.max(0, jugador - g.dano)
      const foto = { jugador, rival }
      const marca = { ...g, id: ++cuenta.current }
      despues(i * ENTRE_GOLPES_MS, () => {
        setVidas(foto)
        setGolpes((lista) => [...lista, marca])
      })
    })

    setDuelo(nuevo)
    setRevelado({ pregunta: p, eleccion: opcion ?? null, ok, noSe, tiempo, turno, subita: duelo.muerteSubita })
    if (ok && !esEntreno) despues(AVANCE_MS, () => avanzarRef.current())
  }

  function avanzar() {
    if (!revelado) return
    if (duelo.terminado) return terminar(duelo)
    setRevelado(null)
    setGolpes([])
    setVidas({ jugador: duelo.vidaJugador, rival: duelo.vidaRival })
    bloqueado.current = false
    empezarPregunta(preguntaActual(duelo))
    window.scrollTo?.(0, 0)
  }

  function terminar(final) {
    if (cerrado.current) return
    cerrado.current = true
    const ahora = new Date()
    // El informe se calcula sobre una copia; el guardado de verdad va por actualizar().
    const informe = cerrarDuelo(structuredClone(estadoActual.current), partida, final, niveles, ahora)
    if (!informe) return alSalir()
    actualizar((s) => {
      cerrarDuelo(s, partida, final, niveles, ahora)
    })
    alTerminar(informe, final)
  }

  function pedirSalida() {
    if (cerrado.current) return
    // Sin haber respondido nada no hay nada que perder.
    if (duelo.turnos.length === 0) return alSalir()
    if (duelo.terminado) return terminar(duelo)
    setSaliendo(true)
  }

  function salir() {
    if (esEntreno) return alSalir()
    terminar(abandonar(duelo))
  }

  // Los temporizadores llaman siempre a la versión al día de estas funciones.
  const contestarRef = useRef(contestar)
  contestarRef.current = contestar
  const avanzarRef = useRef(avanzar)
  avanzarRef.current = avanzar

  // Tras un error, el veredicto y su porqué se llevan a la vista.
  const esperaToque = !!revelado && (!revelado.ok || esEntreno)
  useEffect(() => {
    if (esperaToque && !saliendo) traerALaVista(zonaResultado.current)
  }, [esperaToque, saliendo])

  // Teclado: 1-4 responden, 0 es "No sé", Intro sigue, Esc pide salir.
  useEffect(() => {
    const alPulsar = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (saliendo) {
        if (e.key === 'Escape') setSaliendo(false)
        return
      }
      if (fase === 'versus') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setFase('combate')
        }
        return
      }
      if (revelado) {
        if (e.key === 'Enter' && esperaToque) {
          e.preventDefault()
          avanzar()
        }
        return
      }
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= (pregunta?.opciones.length ?? 0)) contestar(pregunta.opciones[n - 1])
      else if (e.key === '0') contestar(null, { noSe: true })
      else if (e.key === 'Escape') pedirSalida()
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  })

  const barra = (
    <BarraFoco
      titulo={partida.titulo}
      contador={fase === 'versus' ? null : enSubita ? 'Muerte súbita' : `${numero}/${total}`}
      alSalir={pedirSalida}
      etiquetaSalir="Salir del duelo"
    />
  )

  // ---------- PRESENTACIÓN ----------
  if (fase === 'versus') {
    return (
      <div>
        {barra}
        <button
          className="tarjeta visor encender block w-full text-center"
          onClick={firme(() => setFase('combate'))}
          aria-label={`Tú contra ${partida.rival.nombre}. Toca para empezar ya`}
        >
          <span className="etiqueta mb-5 block">{partida.titulo}</span>
          <span className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
            <span className="min-w-0">
              <Avatar emoji="😎" className="mx-auto h-16 w-16 text-4xl" />
              <span className="mt-2 block font-mono text-sm font-bold text-fosforo-50">Tú</span>
              <span className="block font-mono text-xs tabular-nums text-fosforo-300">{rating}</span>
            </span>
            <span className="versus mt-4 font-mono text-3xl font-bold text-fosforo-500">VS</span>
            <span className="min-w-0">
              <Avatar emoji={partida.rival.avatar} clase={partida.rival.clase} className="mx-auto h-16 w-16 text-4xl" />
              <span className="mt-2 block break-words font-mono text-sm font-bold text-fosforo-50">{partida.rival.nombre}</span>
              {partida.rival.rating != null && (
                <span className="block font-mono text-xs tabular-nums text-fosforo-300">{partida.rival.rating}</span>
              )}
            </span>
          </span>
          {partida.rival.frase && (
            <span className="mt-5 block font-sans text-base italic leading-snug text-fosforo-100">«{partida.rival.frase}»</span>
          )}
          <span className="mt-5 block text-sm text-fosforo-300">{reglaDe(partida, total)}</span>
          <span className="mt-4 block font-mono text-xs text-fosforo-600">Toca para empezar ya</span>
        </button>
      </div>
    )
  }

  // ---------- COMBATE ----------
  const limite = pregunta?.limiteMs ?? 1
  const parteReloj = limitar(restante / limite, 0, 1)
  const segundos = Math.ceil(restante / 1000)
  const apurado = parteReloj <= 0.2
  const correcta = pregunta?.opciones.find((o) => o.correcta)
  const lineas = revelado ? parteDelTurno(revelado.turno, partida) : []
  const tinte = !revelado ? '' : revelado.ok ? '!border-fosforo-500 !bg-[#03200c]' : '!border-peligro'

  return (
    <div>
      {barra}
      <section className={`tarjeta visor transition-colors duration-150 ${tinte}`}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <Luchador avatar="😎" nombre="Tú" vida={vidas.jugador} max={duelo.vidaJugadorMax} golpes={golpes} />
          <span className="font-mono text-[11px] font-bold leading-none text-fosforo-600" aria-hidden="true">
            VS
          </span>
          <Luchador
            avatar={partida.rival.avatar}
            clase={partida.rival.clase}
            nombre={partida.rival.nombre}
            vida={vidas.rival}
            max={duelo.vidaRivalMax}
            golpes={golpes}
            rival
          />
        </div>

        <div className="mb-3 mt-3 flex items-center gap-2">
          <div className="reloj flex-1" aria-hidden="true">
            <span
              className={apurado ? 'bg-peligro' : parteReloj <= 0.45 ? 'bg-ambar' : 'bg-fosforo-500'}
              style={{ transform: `scaleX(${parteReloj})` }}
            />
          </div>
          <span
            className={`w-9 shrink-0 text-right font-mono text-sm font-bold tabular-nums ${
              apurado ? 'text-peligro-claro' : 'text-fosforo-100'
            }`}
            role="timer"
            aria-label={`${segundos} segundos`}
          >
            {segundos}s
          </span>
        </div>

        {saliendo ? (
          <div className="encender py-3 text-center" role="alertdialog" aria-label="Salir del duelo">
            <p className="titulo mb-2">{esEntreno ? '¿Salir del entreno?' : '¿Seguro?'}</p>
            <p className="mb-5 text-sm text-fosforo-100">
              {esEntreno
                ? 'No pierdes nada: lo que respondiste queda guardado y el entreno te espera.'
                : 'Salir ahora cuenta como derrota.'}
            </p>
            <div className="flex flex-col gap-2">
              <button className="btn-primario" onClick={() => setSaliendo(false)}>
                Seguir peleando
              </button>
              <button className="btn-secundario" onClick={firme(salir)}>
                {esEntreno ? 'Salir del entreno' : 'Salir y perder'}
              </button>
            </div>
          </div>
        ) : (
          pregunta && (
            <div key={`${pregunta.id}-${enSubita ? 's' : 'n'}`} className={revelado ? '' : 'encender'}>
              {enSubita && (
                <p className="mb-3 rounded-sm border border-ambar bg-ambar/15 px-3 py-1.5 text-center font-mono text-xs font-bold uppercase tracking-wider text-ambar">
                  Muerte súbita · empate a vida, esta pregunta decide
                </p>
              )}
              <div className="mb-2 flex min-h-[22px] flex-wrap items-center gap-x-3 gap-y-1">
                {pregunta.trampa && (
                  <span className="inline-flex items-center gap-1.5 rounded-sm border border-ambar/60 bg-ambar/10 px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wider text-ambar">
                    <IcoAviso className="h-3.5 w-3.5" /> Pregunta trampa
                  </span>
                )}
                {pregunta.venganza && !revelado && (
                  <span className="font-mono text-xs font-bold text-peligro-claro">Venganza: la fallaste. Acertarla pega +6</span>
                )}
                {pregunta.repaso && !pregunta.venganza && !revelado && (
                  <span className="font-mono text-xs text-senal">Repaso de un nivel anterior</span>
                )}
                {duelo.combo >= 2 && (
                  <span className="ml-auto font-mono text-xs font-bold uppercase tracking-wider text-ambar">Combo x{duelo.combo}</span>
                )}
              </div>
              <h2 className="mb-4 font-sans text-lg font-semibold leading-snug text-fosforo-50">{pregunta.pregunta}</h2>

              {!revelado ? (
                <div className="grid gap-2.5" role="group" aria-label="Opciones de respuesta">
                  {pregunta.opciones.map((opcion, i) => (
                    <button key={i} className="opcion" onClick={firme(() => contestar(opcion))}>
                      <span className="opcion-tecla" aria-hidden="true">
                        {LETRAS[i]}
                      </span>
                      <span>{opcion.texto}</span>
                    </button>
                  ))}
                  <button className="opcion opcion-nose" onClick={firme(() => contestar(null, { noSe: true }))}>
                    <span className="opcion-tecla" aria-hidden="true">
                      ?
                    </span>
                    <span>No sé</span>
                  </button>
                </div>
              ) : revelado.ok && !esEntreno ? (
                // Acierto en un duelo: las opciones se quedan en su sitio (nada salta) y se sigue solo.
                <div className="grid gap-2.5" role="status">
                  {pregunta.opciones.map((opcion, i) => (
                    <div key={i} className={`opcion ${opcion.correcta ? 'opcion-ok' : 'opcion-apagada'}`}>
                      <span className="opcion-tecla" aria-hidden="true">
                        {opcion.correcta ? '✓' : LETRAS[i]}
                      </span>
                      <span>{opcion.texto}</span>
                    </div>
                  ))}
                  <ParteTurno lineas={lineas} />
                </div>
              ) : (
                <div ref={zonaResultado} className="encender scroll-mt-14 space-y-3" role="status">
                  <Veredicto
                    tipo={revelado.ok ? 'ok' : revelado.tiempo ? 'tiempo' : revelado.noSe ? 'nose' : 'mal'}
                    texto={revelado.ok ? 'Correcto' : revelado.tiempo ? 'Se acabó el tiempo' : revelado.noSe ? 'Bien dicho' : 'No era esa'}
                  />
                  <div className="grid gap-2.5">
                    {pregunta.opciones.map((opcion, i) =>
                      opcion.correcta || opcion === revelado.eleccion ? (
                        <div key={i} className={`opcion ${opcion.correcta ? 'opcion-ok' : 'opcion-mal'}`}>
                          <span className="opcion-tecla" aria-hidden="true">
                            {opcion.correcta ? '✓' : '✕'}
                          </span>
                          <span>{opcion.texto}</span>
                        </div>
                      ) : null,
                    )}
                  </div>
                  <ParteTurno lineas={lineas} />
                  {!revelado.ok && revelado.eleccion && (
                    <p className="caja-no">
                      <span className="caja-rotulo text-peligro-claro">Por qué no:</span> {sinRotulo(revelado.eleccion.explicacion)}
                    </p>
                  )}
                  <p className="caja-ok">
                    <span className="caja-rotulo text-fosforo-500">La correcta:</span> {sinRotulo(correcta?.explicacion)}
                  </p>
                  <div className="accion-fija">
                    <button className="btn-primario" onClick={firme(avanzar)}>
                      {duelo.terminado ? 'Ver el resultado' : 'Seguir'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </section>
      {!revelado && !saliendo && (
        <p className="mt-3 hidden text-center font-mono text-xs text-fosforo-300 lg:block">
          Teclas 1 a {pregunta?.opciones.length ?? 4} para responder, 0 para "No sé"
        </p>
      )}
    </div>
  )
}

function ParteTurno({ lineas }) {
  if (lineas.length === 0) return null
  return (
    <p className="font-mono text-[13px] leading-relaxed">
      {lineas.map((l, i) => (
        <span key={i} className={`block ${l.bueno ? 'text-fosforo-400' : 'text-peligro-claro'}`}>
          &gt; {l.texto}
        </span>
      ))}
    </p>
  )
}
