// APRENDER: enseña desde cero antes de preguntar.
// Calentamiento corto (curiosidad) -> Lección (gancho, resumen, analogía,
// ejemplo de tu mundo, trampas) -> Explícalo tú (texto o voz, se comprueban
// las ideas clave) -> Quiz de 5 con umbral 80 %. Lo respondido alimenta el Leitner.
import { useEffect, useRef, useState } from 'react'
import { useEstado, useFoco } from '../estado.js'
import Question from '../components/Question.jsx'
import BarraFoco from '../components/BarraFoco.jsx'
import { Dato } from '../components/SessionSummary.jsx'
import { IcoAviso, IcoFlecha, IcoMicro, IcoOk } from '../components/Iconos.jsx'
import { calificar, hoyISO } from '../lib/leitner.js'
import { actualizarRacha, xpPorRespuesta } from '../lib/xp.js'
import { sonido } from '../lib/sonido.js'
import { ambiente, useAmbiente } from '../lib/ambiente.js'
import { idiomaDictado } from '../lib/plataforma.js'
import { parrafos } from '../lib/texto.js'
import { traerALaVista } from '../lib/desplazar.js'
import {
  N_PRETEST,
  N_QUIZ,
  UMBRAL_APRENDIDO,
  bloquesDeLeccion,
  datosAprendizaje,
  elegirPreguntas,
  evaluarExplicacion,
  leccionDe,
  siguienteDominio,
} from '../lib/aprendizaje.js'

const ETIQUETA_ESTADO = {
  nuevo: { txt: 'Por aprender', cls: 'border-fosforo-800 text-fosforo-300' },
  pendiente: { txt: 'Repetir quiz', cls: 'border-ambar/70 text-ambar' },
  aprendido: { txt: 'Aprendido', cls: 'border-fosforo-500 bg-fosforo-800/40 text-fosforo-50' },
}
const PASOS = ['Calentar', 'Lección', 'Explicar', 'Quiz']
const PASO_DE_FASE = { pretest: 0, leccion: 1, explica: 2, quiz: 3 }

function Dictado({ onTexto }) {
  const [escuchando, setEscuchando] = useState(false)
  const rec = useRef(null)
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  useEffect(() => () => rec.current?.stop(), [])
  if (!SR) return null
  const alternar = () => {
    if (escuchando) {
      rec.current?.stop()
      return
    }
    const r = new SR()
    r.lang = idiomaDictado()
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      let t = ''
      for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript + ' '
      onTexto(t)
    }
    r.onend = () => setEscuchando(false)
    rec.current = r
    r.start()
    setEscuchando(true)
  }
  return (
    <button className={`btn-secundario ${escuchando ? '!border-peligro !text-peligro' : ''}`} onClick={alternar}>
      <IcoMicro className="h-4 w-4" />
      {escuchando ? 'Parar dictado' : 'Dictar con la voz'}
    </button>
  )
}

export default function Aprender() {
  const { estado, actualizar, examenActivo, navegar } = useEstado()
  const curso = examenActivo?.datos
  const codigo = examenActivo?.meta?.codigo
  const [fase, setFase] = useState('elegir')
  const [dominio, setDominio] = useState(null)
  const [pretest, setPretest] = useState([])
  const [quiz, setQuiz] = useState([])
  const [paso, setPaso] = useState(0)
  const [aciertos, setAciertos] = useState(0)
  const [texto, setTexto] = useState('')
  const [revision, setRevision] = useState(null)
  // La lección se lee por bloques: cuántos hay ya a la vista.
  const [bloque, setBloque] = useState(0)
  const ultimoBloque = useRef(null)

  // La misión del día puede pedir un dominio concreto.
  useEffect(() => {
    const pedido = estado.aprenderDominio
    if (pedido && curso) {
      const d = curso.dominios.find((x) => x.id === pedido)
      actualizar((s) => {
        delete s.aprenderDominio
      })
      if (d) empezar(d)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Pantalla de leer y responder: la lluvia se queda en calma (los pulsos de
  // acierto y de tema aprendido siguen saliendo).
  useAmbiente('calma')
  // Dentro de un tema, sin barras de navegación: solo salida y contador.
  useFoco(fase !== 'elegir' && fase !== 'resultado')
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [fase, paso])
  // Al abrir un bloque nuevo de la lección, se lleva a la vista.
  useEffect(() => {
    if (fase === 'leccion' && bloque > 0) traerALaVista(ultimoBloque.current, 'start')
  }, [fase, bloque])

  if (!curso) return <p className="tarjeta">No hay curso activo.</p>

  function empezar(d) {
    const total = (d.preguntas || []).length
    const nPre = Math.min(N_PRETEST, Math.max(0, total - N_QUIZ))
    const pre = elegirPreguntas(d, nPre)
    const q = elegirPreguntas(d, N_QUIZ, pre.map((p) => p.id))
    setDominio(d)
    setPretest(pre)
    setQuiz(q)
    setPaso(0)
    setAciertos(0)
    setTexto('')
    setRevision(null)
    setBloque(0)
    setFase(pre.length ? 'pretest' : 'leccion')
  }

  const registrar = (itemId, grado) => {
    actualizar((s) => {
      if (!s.examenes[codigo]) s.examenes[codigo] = { xp: 0, leitner: {} }
      const ex = s.examenes[codigo]
      ex.leitner[itemId] = calificar(ex.leitner[itemId], itemId, grado)
      ex.xp += xpPorRespuesta(grado === 'bien')
      s.racha = actualizarRacha(s.racha, hoyISO())
    })
  }

  // ---------- Lista de temas ----------
  if (fase === 'elegir') {
    const sig = siguienteDominio(curso, estado, codigo)
    return (
      <div className="encender">
        <section className="tarjeta visor mb-4">
          <p className="etiqueta mb-1">Aprender</p>
          <h1 className="titulo mb-2">{codigo}</h1>
          <p className="text-sm leading-relaxed text-fosforo-300">
            Primero te lo explico, luego me lo explicas tú, y al final un quiz de {N_QUIZ}. Con 80 % el tema queda
            aprendido y pasa al repaso espaciado.
          </p>
          {sig && (
            <button className="btn-primario mt-4 !normal-case" onClick={() => empezar(sig)}>
              <span className="block text-xs font-medium uppercase tracking-[0.18em]">Cargar siguiente tema</span>
              <span className="block font-sans text-base leading-snug">{sig.dominio}</span>
            </button>
          )}
        </section>
        <div className="grid gap-2">
          {curso.dominios.map((d, i) => {
            const a = datosAprendizaje(estado, codigo, d.id)
            const et = ETIQUETA_ESTADO[a.estado] ?? ETIQUETA_ESTADO.nuevo
            return (
              <button
                key={d.id}
                className="tarjeta flex items-start gap-3 !p-4 text-left transition-colors hover:border-fosforo-500"
                onClick={() => empezar(d)}
              >
                <span className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-bold text-fosforo-600">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-fosforo-50">{d.dominio}</span>
                    <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="whitespace-nowrap font-mono text-xs text-fosforo-300">
                        {d.ponderacion ? `Peso: ${d.ponderacion}` : ''}
                      </span>
                      <span className={`whitespace-nowrap rounded-sm border px-2 py-0.5 font-mono text-xs font-bold ${et.cls}`}>
                        {et.txt}
                        {a.mejor > 0 ? ` · ${Math.round(a.mejor * 100)}%` : ''}
                      </span>
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const lec = leccionDe(dominio)

  // Cabecera de las fases: barra de concentración (salir, tema, contador) y
  // dónde estás del recorrido (4 pasos).
  const cabecera = (contador, nota) => {
    const actual = PASO_DE_FASE[fase] ?? 0
    return (
      <>
        <BarraFoco
          titulo={`${codigo} · ${dominio.dominio}`}
          contador={contador}
          nota={nota}
          alSalir={() => setFase('elegir')}
          etiquetaSalir="Salir del tema y volver a la lista"
          etapa={PASOS[actual]}
          tramos={{ total: PASOS.length, actual }}
        />
        {/* En el móvil los pasos van en la barra de arriba: aquí le quitaban sitio a la pregunta. */}
        <ol className="tarjeta mb-3 hidden grid-cols-4 gap-1.5 !px-4 !py-2.5 lg:grid" aria-label="Pasos del tema">
          {PASOS.map((nombre, i) => (
            <li key={nombre} aria-current={i === actual ? 'step' : undefined}>
              <span className={`mb-1 block h-1 rounded-sm ${i <= actual ? 'bg-fosforo-500' : 'bg-fosforo-900'}`} />
              <span
                className={`block font-mono text-[11px] uppercase tracking-wider ${
                  i === actual ? 'font-bold text-fosforo-500' : i < actual ? 'text-fosforo-300' : 'text-fosforo-600'
                }`}
              >
                {nombre}
              </span>
            </li>
          ))}
        </ol>
      </>
    )
  }

  // ---------- 1. Calentamiento ----------
  if (fase === 'pretest') {
    const p = pretest[paso]
    return (
      <div className="encender">
        {cabecera(`${paso + 1}/${pretest.length}`)}
        <div className="tarjeta visor !p-4 sm:!p-5">
          {/* El aviso va dentro de la tarjeta y corto: en una caja aparte empujaba "No sé" fuera de la pantalla. */}
          <Question
            key={p.id}
            data={p}
            conXp={false}
            nota="Calentamiento: adivina o pulsa «No sé». Probar antes ayuda a recordar; no cuenta."
            textoSiguiente={paso + 1 < pretest.length ? 'Siguiente' : 'Ir a la lección'}
            onResuelto={() => {
              if (paso + 1 < pretest.length) setPaso(paso + 1)
              else {
                setPaso(0)
                setFase('leccion')
              }
            }}
          />
        </div>
      </div>
    )
  }

  // ---------- 2. Lección ----------
  // Por bloques cortos, uno cada vez: un muro de texto no se lee. Cada toque
  // abre el siguiente y el botón dice qué viene.
  if (fase === 'leccion') {
    const bloques = bloquesDeLeccion(lec)
    const visibles = Math.min(bloque + 1, bloques.length)
    const queda = bloques[visibles]
    const pintar = (b) => {
      if (b.tipo === 'idea') {
        return (
          <div className="space-y-3">
            {lec.gancho && <p className="font-sans text-xl font-semibold leading-snug text-fosforo-50">{lec.gancho}</p>}
            {parrafos(lec.resumen).map((t, i) => (
              <p key={i}>{t}</p>
            ))}
            {lec.temas?.length > 0 && (
              <div>
                <h3 className="etiqueta mb-2">Este tema cubre</h3>
                <ul className="space-y-1.5 text-[15px] leading-snug">
                  {lec.temas.map((x, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="mt-[0.5em] h-1.5 w-1.5 shrink-0 bg-fosforo-700" aria-hidden="true" />
                      <span>{x}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      }
      if (b.tipo === 'puntos') {
        return (
          <div>
            <h3 className="etiqueta mb-2 !text-fosforo-500">{b.titulo}</h3>
            <ul className="space-y-2.5">
              {b.puntos.map((x, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 bg-fosforo-500" aria-hidden="true" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      }
      if (b.tipo === 'ejemplo') {
        return (
          <div className="space-y-3">
            {lec.analogia && (
              <p className="caja-neutra">
                <span className="caja-rotulo text-fosforo-400">Imagínatelo así:</span> {lec.analogia}
              </p>
            )}
            {lec.ejemplo && (
              <p className="caja-info">
                <span className="caja-rotulo text-senal">En tu mundo:</span> {lec.ejemplo}
              </p>
            )}
          </div>
        )
      }
      return (
        <div className="caja-aviso">
          <p className="caja-rotulo mb-1.5 flex items-center gap-1.5 text-ambar">
            <IcoAviso className="h-4 w-4" /> Trampas típicas
          </p>
          <ul className="space-y-1.5">
            {lec.trampas.map((x, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 bg-ambar" aria-hidden="true" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>
      )
    }
    return (
      <div className="encender">
        {cabecera(bloques.length > 1 ? `${visibles}/${bloques.length}` : null)}
        <article className="tarjeta visor !p-4 text-base leading-relaxed sm:!p-5">
          <div className="space-y-5">
            {bloques.slice(0, visibles).map((b, i) => (
              <div key={b.id} ref={i === visibles - 1 ? ultimoBloque : undefined} className="encender scroll-mt-16">
                {pintar(b)}
              </div>
            ))}
          </div>
          <div className="accion-fija">
            {queda ? (
              <button className="btn-primario !normal-case" onClick={() => setBloque(visibles)}>
                Sigue: {queda.rotulo}
              </button>
            ) : (
              <button className="btn-primario" onClick={() => setFase('explica')}>
                Lo tengo. Ahora te lo explico yo
              </button>
            )}
          </div>
        </article>
      </div>
    )
  }

  // ---------- 3. Explícalo tú ----------
  if (fase === 'explica') {
    const claves = lec.claves || []
    return (
      <div className="encender">
        {cabecera()}
        <div className="tarjeta visor">
          <p className="mb-2 font-sans text-lg font-semibold leading-snug text-fosforo-50">{lec.explicaloTu}</p>
          <p className="mb-3 text-sm text-fosforo-300">
            Sin mirar la lección. Escríbelo o díctalo; frases cortas valen. Es el paso que más fija.
          </p>
          <textarea
            className="campo mb-3 h-36 w-full !font-sans !text-base"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Con tus palabras..."
            aria-label="Tu explicación"
          />
          <div className="flex flex-wrap gap-2">
            <Dictado onTexto={(t) => setTexto((prev) => (prev ? prev + ' ' : '') + t.trim())} />
            <button
              className="btn-secundario"
              disabled={texto.trim().length < 15}
              onClick={() => setRevision(evaluarExplicacion(texto, claves))}
            >
              Revisar mi explicación
            </button>
          </div>
          {revision && claves.length > 0 && (
            <div className="encender mt-4 space-y-2" role="status">
              <p className="font-mono text-sm font-bold text-fosforo-50">
                {revision.pct >= 0.8
                  ? '> Muy completa.'
                  : revision.pct >= 0.5
                    ? '> Bien, te faltan algunas ideas.'
                    : '> Te faltan piezas importantes.'}{' '}
                <span className="font-medium text-fosforo-300">
                  ({revision.encontradas.length}/{claves.length} ideas clave)
                </span>
              </p>
              {revision.encontradas.length > 0 && (
                <p className="caja-ok">
                  <span className="caja-rotulo text-fosforo-500">Mencionaste:</span> {revision.encontradas.join(', ')}
                </p>
              )}
              {revision.faltan.length > 0 && (
                <p className="caja-aviso">
                  <span className="caja-rotulo text-ambar">Te faltó tocar:</span> {revision.faltan.join(', ')}
                </p>
              )}
              <details className="caja-neutra">
                <summary className="cursor-pointer font-mono text-sm text-fosforo-300">Ver la explicación modelo</summary>
                <p className="mt-2">{lec.resumen}</p>
              </details>
            </div>
          )}
          {revision && claves.length === 0 && (
            <details className="caja-neutra mt-4" open>
              <summary className="cursor-pointer font-mono text-sm text-fosforo-300">Compárala con la lección</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {(lec.puntos || []).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </details>
          )}
          {/* Aquí el botón no va fijo: primero se escribe, y a la vista invitaría a saltarse el paso. */}
          <div className="mt-5">
            <button
              className="btn-primario"
              onClick={() => {
                actualizar((s) => {
                  s.aprendizaje[codigo] ??= {}
                  const prev = s.aprendizaje[codigo][dominio.id] ?? { estado: 'nuevo', mejor: 0, intentos: 0 }
                  s.aprendizaje[codigo][dominio.id] = { ...prev, explicacion: texto.slice(0, 2000) }
                })
                setPaso(0)
                setFase(quiz.length ? 'quiz' : 'resultado')
              }}
            >
              {revision || texto.trim().length >= 15 ? 'Al quiz' : 'Lo expliqué en voz alta, al quiz'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ---------- 4. Quiz ----------
  if (fase === 'quiz') {
    const p = quiz[paso]
    return (
      <div className="encender">
        {cabecera(`${paso + 1}/${quiz.length}`, 'meta 80 %')}
        <div className="tarjeta visor !p-4 sm:!p-5">
          <Question
            key={p.id}
            data={p}
            onResuelto={(grado) => {
              registrar(p.id, grado)
              const nuevos = aciertos + (grado === 'bien' ? 1 : 0)
              setAciertos(nuevos)
              if (paso + 1 < quiz.length) setPaso(paso + 1)
              else {
                const pct = nuevos / quiz.length
                actualizar((s) => {
                  s.aprendizaje[codigo] ??= {}
                  const prev = s.aprendizaje[codigo][dominio.id] ?? { estado: 'nuevo', mejor: 0, intentos: 0 }
                  const aprobado = pct >= UMBRAL_APRENDIDO
                  s.aprendizaje[codigo][dominio.id] = {
                    ...prev,
                    estado: aprobado || prev.estado === 'aprendido' ? 'aprendido' : 'pendiente',
                    mejor: Math.max(prev.mejor ?? 0, pct),
                    intentos: (prev.intentos ?? 0) + 1,
                    fecha: hoyISO(),
                  }
                })
                if (pct >= UMBRAL_APRENDIDO) {
                  sonido.jefe()
                  ambiente.pulso('nivel')
                }
                setFase('resultado')
              }
            }}
          />
        </div>
      </div>
    )
  }

  // ---------- 5. Resultado ----------
  const pct = quiz.length ? aciertos / quiz.length : 1
  const aprobado = pct >= UMBRAL_APRENDIDO
  const sig = siguienteDominio(curso, estado, codigo)
  const ganchoSiguiente = aprobado && sig && sig.id !== dominio.id ? leccionDe(sig).gancho : null
  return (
    <div className="encender text-center">
      <div className="tarjeta visor">
        <p className={`etiqueta mb-2 ${aprobado ? '!text-fosforo-500' : '!text-ambar'}`}>
          {aprobado ? 'Programa cargado' : 'Carga incompleta'}
        </p>
        <h2 className="titulo mb-1 !text-2xl">{aprobado ? 'Ya lo sabes.' : 'Todavía no.'}</h2>
        <p className="mb-3 text-sm font-semibold text-fosforo-100">{dominio.dominio}</p>
        {quiz.length > 0 && (
          <div className="mx-auto mb-4 grid max-w-xs grid-cols-2 gap-3">
            <Dato valor={`${aciertos}/${quiz.length}`} nombre="aciertos" />
            <Dato valor={`${Math.round(pct * 100)}%`} nombre="meta 80 %" />
          </div>
        )}
        <p className="mb-4 text-[15px] leading-relaxed text-fosforo-300">
          {aprobado
            ? 'Desde ahora vuelve solo en el repaso espaciado: mañana, en 3 días, en una semana.'
            : 'Lo que fallaste vuelve mañana en el repaso, y repites el quiz otro día: ahora mismo solo medirías memoria inmediata.'}
        </p>
        {ganchoSiguiente && (
          <div className="caja-info text-left">
            <p className="caja-rotulo mb-1 text-senal">Mañana: {sig.dominio}</p>
            <p>{ganchoSiguiente}</p>
          </div>
        )}
        {/* Siempre a la vista: antes el enlace quedaba cortado por la barra de abajo. */}
        <div className="accion-fija grid gap-2.5">
          <button className="btn-primario" onClick={() => navegar('inicio')}>
            <IcoOk className="mr-1 inline h-5 w-5 -translate-y-px" /> Hecho por hoy
          </button>
          <button className="enlace-discreto" onClick={() => setFase('elegir')}>
            Ver los temas del curso <IcoFlecha className="inline h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
