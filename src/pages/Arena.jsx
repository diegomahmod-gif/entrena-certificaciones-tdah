// ARENA: el curso como un camino de niveles. En cada nivel hay un entreno, dos
// rivales y un jefe; ganar sube tu rating y tu liga. Lo que respondes aquí
// cuenta igual que en el resto de la app: repaso espaciado, XP y racha.
//
// Una sola cosa que hacer al entrar ("Lo primero de hoy") y una meta corta
// (tres victorias) para que el día tenga un final claro.
import { useEffect, useMemo, useState } from 'react'
import { useEstado } from '../estado.js'
import { useAmbiente } from '../lib/ambiente.js'
import { voz } from '../lib/voz.js'
import { useInfoVoz } from '../lib/usarVoz.js'
import {
  VICTORIAS_META,
  ajustarCamino,
  arenaDe,
  clasificacion,
  hoyDe,
  liga as ligaDe,
  nivelesDe,
  prepararDuelo,
  rivalDe,
  siguienteAccion,
  trofeos,
} from '../lib/arena.js'
import Duelo from '../components/arena/Duelo.jsx'
import Resultado from '../components/arena/Resultado.jsx'
import { Avatar, Estrellas, Insignia, Puntos, colorDeLiga } from '../components/arena/piezas.jsx'
import { Dato } from '../components/SessionSummary.jsx'
import { IcoAltavoz, IcoCandado, IcoFlecha, IcoMicro } from '../components/Iconos.jsx'

const NOMBRE_ETAPA = { entreno: 'Entreno', rival: 'Rival', jefe: 'Jefe' }
// Cuántos niveles y cuántos puestos se ven sin desplegar la lista entera.
const NIVELES_A_LA_VISTA = 4
const VECINOS = 2

export default function Arena() {
  const { estado, examenActivo, navegar } = useEstado()
  const codigo = examenActivo?.meta?.codigo
  const niveles = useMemo(() => (examenActivo ? nivelesDe(examenActivo.datos) : []), [examenActivo])
  const [partida, setPartida] = useState(null)
  const [cierre, setCierre] = useState(null)
  const [briefing, setBriefing] = useState(null)

  useAmbiente('calma')

  const pantalla = partida ? 'duelo' : briefing ? 'briefing' : cierre ? 'resultado' : 'centro'
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pantalla, partida?.clave])

  if (!examenActivo) return <p className="tarjeta">Elige un curso en Inicio.</p>
  if (niveles.length === 0) {
    return (
      <div className="caja-aviso !bg-[#1c1500]">
        {codigo} todavía no tiene preguntas suficientes para la Arena. Elige otro curso en Inicio.
      </div>
    )
  }

  const arena = ajustarCamino(arenaDe(estado, codigo), niveles)
  const leitner = estado.examenes?.[codigo]?.leitner ?? {}
  const accion = siguienteAccion({ arena, niveles, leitner })

  const lanzar = (a) => {
    const preparado = prepararDuelo({ accion: a, codigo, arena, niveles, leitner })
    if (preparado.preguntas.length === 0) return
    setBriefing(null)
    setCierre(null)
    setPartida({ ...preparado, clave: String(Date.now()) })
  }
  // El entreno de un nivel con briefing empieza por leerlo.
  const empezar = (a) => {
    const nivel = a.nivelIdx != null ? niveles[a.nivelIdx] : null
    if (a.tipo === 'entreno' && nivel?.briefing) {
      setCierre(null)
      setBriefing({ nivelIdx: a.nivelIdx, accion: a })
    } else lanzar(a)
  }
  const verBriefing = (nivelIdx) => {
    setCierre(null)
    setBriefing({ nivelIdx, accion: null })
  }

  if (partida) {
    return (
      <Duelo
        key={partida.clave}
        partida={partida}
        niveles={niveles}
        rating={arena.rating}
        alTerminar={(informe, duelo) => {
          setCierre({ informe, partida, duelo })
          setPartida(null)
        }}
        alSalir={() => setPartida(null)}
      />
    )
  }

  if (briefing) {
    return (
      <Briefing
        nivel={niveles[briefing.nivelIdx]}
        total={niveles.length}
        alSeguir={briefing.accion ? () => lanzar(briefing.accion) : null}
        alCerrar={() => setBriefing(null)}
      />
    )
  }

  if (cierre) {
    return (
      <Resultado
        informe={cierre.informe}
        partida={cierre.partida}
        duelo={cierre.duelo}
        niveles={niveles}
        siguiente={accion}
        alSeguir={empezar}
        alCamino={() => setCierre(null)}
        alBriefing={verBriefing}
        alCerrarHoy={() => navegar('inicio')}
      />
    )
  }

  return (
    <Centro
      codigo={codigo}
      niveles={niveles}
      arena={arena}
      accion={accion}
      alEmpezar={empezar}
      alLanzar={lanzar}
      alBriefing={verBriefing}
    />
  )
}

// ---------------------------------------------------------------- centro

/** Qué se le dice de lo primero de hoy: cara, título, detalle y botón. */
function describir(accion, { codigo, niveles }) {
  if (accion.tipo === 'defensa') {
    return {
      avatar: '👻',
      clase: 'bot',
      titulo: 'Defensa del día',
      detalle: 'Tu fantasma responde como respondiste tú la última vez. Gánale con lo que hoy toca repasar.',
      boton: 'Defender',
    }
  }
  if (accion.tipo === 'rapida') {
    return {
      avatar: '🎓',
      clase: 'bot',
      titulo: 'Camino completado',
      detalle: 'Venciste a todos los jefes. Mantén tu liga con partidas rápidas.',
      boton: 'Partida rápida',
    }
  }
  const nivel = niveles[accion.nivelIdx]
  const rival = rivalDe(codigo, nivel, niveles.length, accion.etapa)
  if (accion.tipo === 'entreno') {
    return {
      avatar: rival.avatar,
      clase: 'bot',
      titulo: `Nivel ${nivel.indice + 1}: ${nivel.nombre}`,
      detalle: nivel.briefing
        ? 'Primero, tres ideas y un verso. Después, entreno con las preguntas nuevas. No hay rating en juego.'
        : 'Entreno con las preguntas nuevas del nivel. No hay rating en juego.',
      boton: 'Entrenar',
    }
  }
  if (accion.tipo === 'jefe') {
    return {
      avatar: rival.avatar,
      clase: 'jefe',
      titulo: rival.nombre,
      cita: rival.frase,
      detalle: nivel.final
        ? 'Jefe final. Diez preguntas de todo el curso. Tres errores y estás fuera.'
        : `Jefe del nivel ${nivel.indice + 1}. Siete preguntas. Tres errores y estás fuera.`,
      boton: 'Retar al jefe',
    }
  }
  return {
    avatar: rival.avatar,
    clase: 'bot',
    titulo: rival.nombre,
    detalle: `Rating ${rival.rating}. Cinco preguntas: acertar rápido pega más fuerte.`,
    boton: 'Pelear',
  }
}

function Centro({ codigo, niveles, arena, accion, alEmpezar, alLanzar, alBriefing }) {
  const lg = ligaDe(arena.rating)
  const color = colorDeLiga(lg.id)
  const hoy = hoyDe(arena)
  const { trofeos: jefes } = trofeos(arena)
  const tabla = clasificacion({ codigo, niveles, arena })
  const yo = tabla.find((x) => x.yo)
  const d = describir(accion, { codigo, niveles })
  const nivelActual = niveles[arena.nivel]
  const metaHecha = hoy.victorias >= VICTORIAS_META

  return (
    <div className="encender">
      <section className="tarjeta visor mb-3" aria-label={`Tu liga en ${codigo}`}>
        <p className="etiqueta mb-3">{codigo} · Arena</p>
        <div className="flex items-center gap-4">
          <Insignia liga={lg} className="h-16 w-16 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-base font-bold leading-tight" style={{ color }}>
              {lg.etiqueta}
            </p>
            <p className="font-mono text-3xl font-bold tabular-nums leading-tight text-fosforo-50">
              {arena.rating} <span className="text-sm font-medium text-fosforo-300">de rating</span>
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-fosforo-900/70" aria-hidden="true">
              <div className="h-full" style={{ width: `${Math.round(lg.progreso * 100)}%`, background: color }} />
            </div>
            <p className="mt-1 text-xs text-fosforo-300">
              {lg.siguienteEn == null
                ? 'Estás en la liga más alta.'
                : `Te faltan ${Math.max(1, lg.siguienteEn - arena.rating)} para ${ligaDe(lg.siguienteEn).etiqueta}`}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Dato valor={`${jefes}/${niveles.length}`} nombre="jefes" />
          <Dato valor={arena.racha} nombre="seguidas" />
          <Dato valor={`#${yo?.puesto ?? '·'}`} nombre="puesto" />
        </div>
      </section>

      {/* Lo primero de hoy: un solo botón, cero decisiones. */}
      <button
        className="tarjeta group mb-3 block w-full border-fosforo-500 text-left shadow-fosforo transition-all hover:shadow-fosforo-fuerte active:scale-[0.99]"
        onClick={() => alEmpezar(accion)}
      >
        <span className="flex items-center gap-3.5">
          <Avatar emoji={d.avatar} clase={d.clase} className="h-12 w-12 text-3xl" />
          <span className="min-w-0 flex-1">
            <span className="etiqueta block !text-fosforo-500">Lo primero de hoy</span>
            <span className="block break-words font-sans text-lg font-semibold leading-snug text-fosforo-50">{d.titulo}</span>
          </span>
        </span>
        {d.cita && <span className="mt-2.5 block font-sans text-[15px] italic leading-snug text-fosforo-100">«{d.cita}»</span>}
        <span className="mt-2 block text-sm text-fosforo-300">{d.detalle}</span>
        {accion.enCamino && (
          <span className="mt-3 flex gap-1.5" role="img" aria-label={`Etapa ${accion.etapa + 1} de ${nivelActual.etapas.length} del nivel`}>
            {nivelActual.etapas.map((tipo, i) => (
              <span
                key={i}
                className={`flex-1 rounded-sm border py-1 text-center font-mono text-[10px] font-bold uppercase ${
                  i < accion.etapa
                    ? 'border-fosforo-800 bg-fosforo-800/50 text-fosforo-300'
                    : i === accion.etapa
                      ? 'border-fosforo-500 text-fosforo-50'
                      : 'border-fosforo-900 text-fosforo-700'
                }`}
                aria-hidden="true"
              >
                {NOMBRE_ETAPA[tipo]}
              </span>
            ))}
          </span>
        )}
        <span className="btn-primario mt-3 flex items-center justify-center gap-2 !py-3 group-hover:bg-fosforo-400">
          {d.boton} <IcoFlecha className="h-5 w-5" />
        </span>
      </button>

      <div className="tarjeta mb-3 flex items-center justify-between gap-3 !py-3">
        <p className="text-sm text-fosforo-100">
          {metaHecha ? 'Meta de hoy cumplida. Lo demás es extra.' : `Meta de hoy: gana ${VICTORIAS_META} duelos`}
        </p>
        <Puntos hechos={hoy.victorias} total={VICTORIAS_META} />
      </div>

      {(accion.tipo !== 'rapida' || nivelActual?.briefing) && (
        <div className="mb-5 flex gap-2">
          {accion.tipo !== 'rapida' && (
            <button className="btn-secundario flex-[3] whitespace-nowrap" onClick={() => alLanzar({ tipo: 'rapida' })}>
              Partida rápida
            </button>
          )}
          {nivelActual?.briefing && (
            <button className="btn-secundario flex-[2] whitespace-nowrap" onClick={() => alBriefing(nivelActual.indice)}>
              Briefing
            </button>
          )}
        </div>
      )}

      <Camino codigo={codigo} niveles={niveles} arena={arena} jefes={jefes} alLanzar={alLanzar} alBriefing={alBriefing} />
      <Clasificacion codigo={codigo} tabla={tabla} />
    </div>
  )
}

// ---------------------------------------------------------------- camino

function Camino({ codigo, niveles, arena, jefes, alLanzar, alBriefing }) {
  const [todo, setTodo] = useState(false)
  const [abierto, setAbierto] = useState(null)
  const desde = Math.max(0, Math.min(arena.nivel - 1, niveles.length - NIVELES_A_LA_VISTA))
  const visibles = todo ? niveles : niveles.slice(desde, desde + NIVELES_A_LA_VISTA)

  return (
    <section className="tarjeta mb-4" aria-label={`El camino de ${codigo}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="etiqueta !text-fosforo-500">El camino · {codigo}</h2>
        <p className="shrink-0 font-mono text-xs tabular-nums text-fosforo-300">
          {jefes} de {niveles.length} jefes
        </p>
      </div>
      <ol className="space-y-1.5">
        {visibles.map((nivel) => {
          const superado = arena.superados[nivel.id]
          const actual = !arena.completado && nivel.indice === arena.nivel
          // Cerrado: lo que queda por delante. Con el camino terminado no hay nada cerrado.
          const cerrado = !superado && !arena.completado && nivel.indice > arena.nivel
          const desplegado = abierto === nivel.id && !cerrado
          return (
            <li key={nivel.id}>
              <button
                className={`flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                  actual
                    ? 'border-fosforo-500 bg-fosforo-900/30'
                    : cerrado
                      ? 'cursor-default border-fosforo-900 bg-black/40'
                      : 'border-fosforo-800 bg-black/40 hover:border-fosforo-600'
                }`}
                onClick={() => !cerrado && setAbierto(desplegado ? null : nivel.id)}
                aria-expanded={cerrado ? undefined : desplegado}
                aria-disabled={cerrado || undefined}
              >
                {cerrado ? (
                  <span className="avatar h-9 w-9 text-fosforo-700">
                    <IcoCandado className="h-4 w-4" />
                  </span>
                ) : (
                  <Avatar emoji={nivel.jefe.emoji} clase="jefe" className="h-9 w-9 text-xl" />
                )}
                <span className="min-w-0 flex-1">
                  <span className={`block font-sans text-[15px] font-semibold leading-snug ${cerrado ? 'text-fosforo-300' : 'text-fosforo-50'}`}>
                    {nivel.indice + 1}. {nivel.nombre}
                  </span>
                  <span className="block font-mono text-[11px] leading-snug text-fosforo-300">
                    {superado
                      ? `Vencido: ${nivel.jefe.nombre}`
                      : cerrado
                        ? `Se abre al vencer al jefe del nivel ${nivel.indice}`
                        : `Jefe: ${nivel.jefe.nombre}`}
                  </span>
                </span>
                {superado ? (
                  <Estrellas n={superado.estrellas ?? 0} className="shrink-0 text-sm" />
                ) : actual ? (
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-fosforo-500">
                    {arena.etapa}/{nivel.etapas.length}
                  </span>
                ) : null}
              </button>
              {desplegado && (
                <div className="encender mt-1.5 flex flex-wrap gap-2 pl-12">
                  <button className="btn-secundario" onClick={() => alLanzar({ tipo: 'tema', nivelIdx: nivel.indice })}>
                    Entrenar este tema
                  </button>
                  {superado && (
                    <button
                      className="btn-secundario"
                      onClick={() =>
                        alLanzar({ tipo: 'jefe', nivelIdx: nivel.indice, etapa: nivel.etapas.length - 1, revancha: true })
                      }
                    >
                      Revancha con {nivel.jefe.nombre}
                    </button>
                  )}
                  {nivel.briefing && (
                    <button className="btn-secundario" onClick={() => alBriefing(nivel.indice)}>
                      Ver el briefing
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {niveles.length > NIVELES_A_LA_VISTA && (
        <button className="enlace-discreto mt-3" onClick={() => setTodo(!todo)}>
          {todo ? 'Ver solo donde voy' : `Ver los ${niveles.length} niveles`}
        </button>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- clasificación

function Clasificacion({ codigo, tabla }) {
  const [todo, setTodo] = useState(false)
  const mio = tabla.findIndex((x) => x.yo)
  if (mio < 0) return null
  const ancho = VECINOS * 2 + 1
  let desde = Math.max(0, mio - VECINOS)
  const hasta = Math.min(tabla.length, desde + ancho)
  desde = Math.max(0, hasta - ancho)
  const filas = todo ? tabla : tabla.slice(desde, hasta)
  const delCamino = tabla.filter((x) => !x.yo && !x.elite)
  const vencidos = delCamino.filter((x) => x.vencido).length

  return (
    <section className="tarjeta mb-4" aria-label={`Clasificación de ${codigo}`}>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="etiqueta !text-fosforo-500">Clasificación</h2>
        <p className="shrink-0 font-mono text-sm font-bold tabular-nums text-fosforo-50">
          Puesto {tabla[mio].puesto} <span className="font-medium text-fosforo-300">de {tabla.length}</span>
        </p>
      </div>
      <p className="mb-3 text-xs text-fosforo-300">
        Rivales del camino vencidos: {vencidos} de {delCamino.length}
      </p>
      <ol className="space-y-1">
        {filas.map((f) => (
          <li
            key={f.yo ? 'yo' : f.nombre}
            className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${
              f.yo ? 'border-fosforo-500 bg-fosforo-900/40' : 'border-transparent bg-black/40'
            }`}
            aria-current={f.yo ? 'true' : undefined}
          >
            <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-fosforo-300">{f.puesto}</span>
            <Avatar emoji={f.avatar} className="h-7 w-7 text-base" />
            <span className={`min-w-0 flex-1 truncate font-mono text-[13px] ${f.yo ? 'font-bold text-fosforo-50' : 'text-fosforo-100'}`}>
              {f.nombre}
              {f.vencido && <span className="ml-1.5 text-fosforo-500">✓</span>}
              {f.siguiente && <span className="ml-1.5 text-xs font-bold text-ambar">te toca</span>}
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-fosforo-300">{f.rating}</span>
          </li>
        ))}
      </ol>
      <button className="enlace-discreto mt-3" onClick={() => setTodo(!todo)}>
        {todo ? 'Ver solo mi zona' : 'Ver toda la clasificación'}
      </button>
      <p className="mt-3 text-xs leading-relaxed text-fosforo-300">
        Los rivales son bots con rating: no hay servidor, todo se guarda en este dispositivo.
      </p>
    </section>
  )
}

// ---------------------------------------------------------------- briefing

/** Antes del entreno de un nivel: tres ideas, el verso para decir en voz alta y quién es el jefe. */
function Briefing({ nivel, total, alSeguir, alCerrar }) {
  // Se vuelve a pintar cuando llegan los audios: el botón de escuchar solo sale si va a sonar.
  useInfoVoz()
  const { briefing, jefe } = nivel
  const seOye = !!briefing.verso && voz.puedeDecir(briefing.verso)
  useEffect(() => () => voz.callar(), [])

  return (
    <div className="encender">
      <section className="tarjeta visor" aria-label={`Briefing del nivel ${nivel.indice + 1}`}>
        <p className="etiqueta mb-1 !text-fosforo-500">
          Briefing · nivel {nivel.indice + 1} de {total}
        </p>
        <h2 className="titulo mb-4 !text-2xl">{nivel.nombre}</h2>
        <ol className="space-y-3">
          {briefing.puntos.map((punto, i) => (
            <li key={i} className="flex gap-3 font-sans text-[15px] leading-relaxed text-fosforo-100">
              <span className="opcion-tecla mt-0.5" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0">{punto}</span>
            </li>
          ))}
        </ol>
        {briefing.verso && (
          <div className="caja-aviso mt-4">
            <div className="mb-2 flex min-h-[36px] items-center justify-between gap-3">
              <p className="caja-rotulo flex items-center gap-1.5 text-ambar">
                <IcoMicro className="h-4 w-4" /> Dilo en voz alta
              </p>
              {seOye && (
                <button
                  className="btn-secundario !min-h-[36px] !px-2.5 !py-1 !text-xs"
                  onClick={() => voz.decir(briefing.verso)}
                  aria-label="Escuchar el verso"
                >
                  <IcoAltavoz className="h-4 w-4" /> Escuchar
                </button>
              )}
            </div>
            <p className="font-sans text-[17px] font-semibold italic leading-snug text-fosforo-50">
              {briefing.verso.split('\n').map((linea, i) => (
                <span key={i} className="block pl-4 -indent-4 [&:not(:first-child)]:mt-1">
                  {linea}
                </span>
              ))}
            </p>
          </div>
        )}
        <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm text-fosforo-300">
          Jefe del nivel: <Avatar emoji={jefe.emoji} clase="jefe" className="h-7 w-7 text-base" />
          <span className="font-semibold text-peligro-claro">{jefe.nombre}</span>
        </p>
        <div className="accion-fija flex gap-2">
          {alCerrar && (
            <button className={alSeguir ? 'btn-secundario' : 'btn-secundario flex-1'} onClick={alCerrar}>
              {alSeguir ? 'Ahora no' : 'Cerrar'}
            </button>
          )}
          {alSeguir && (
            <button className="btn-primario flex-1" onClick={alSeguir} autoFocus>
              ¡A entrenar!
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
