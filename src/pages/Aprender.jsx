// APRENDER: enseña desde cero antes de preguntar.
// Pre-test corto (curiosidad) -> Lección (gancho, resumen, analogía, ejemplo de
// tu mundo, trampas) -> Explícalo tú (texto o voz, se comprueban las ideas
// clave) -> Quiz de 5 con umbral 80 %. Lo respondido alimenta el Leitner.
import { useEffect, useRef, useState } from 'react'
import { useEstado } from '../estado.js'
import Question from '../components/Question.jsx'
import { calificar, hoyISO } from '../lib/leitner.js'
import { actualizarRacha, xpPorRespuesta } from '../lib/xp.js'
import { sonido } from '../lib/sonido.js'
import {
  N_PRETEST,
  N_QUIZ,
  UMBRAL_APRENDIDO,
  datosAprendizaje,
  elegirPreguntas,
  evaluarExplicacion,
  leccionDe,
  siguienteDominio,
} from '../lib/aprendizaje.js'

const ETIQUETA_ESTADO = {
  nuevo: { txt: 'Por aprender', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  pendiente: { txt: 'Repetir quiz', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  aprendido: { txt: 'Aprendido', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
}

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
    r.lang = 'es-ES'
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
    <button
      className={`btn-secundario ${escuchando ? 'border-rose-500 text-rose-600 dark:text-rose-300' : ''}`}
      onClick={alternar}
    >
      {escuchando ? '⏹ Parar dictado' : '🎙️ Dictar con la voz'}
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

  if (!curso) return <p>No hay curso activo.</p>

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
    setFase(pre.length ? 'pretest' : 'leccion')
    window.scrollTo?.(0, 0)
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

  // ---------- Lista de dominios ----------
  if (fase === 'elegir') {
    const sig = siguienteDominio(curso, estado, codigo)
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="mb-1 text-xl font-bold">Aprender · {codigo}</h1>
        <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
          Primero te lo explico, luego me lo explicas tú, y al final un quiz de {N_QUIZ}. Con 80 % el tema queda aprendido y pasa al repaso espaciado.
        </p>
        {sig && (
          <button className="btn-primario mb-5" onClick={() => empezar(sig)}>
            ▶ Siguiente: {sig.dominio}
          </button>
        )}
        <div className="grid gap-2">
          {curso.dominios.map((d) => {
            const a = datosAprendizaje(estado, codigo, d.id)
            const et = ETIQUETA_ESTADO[a.estado] ?? ETIQUETA_ESTADO.nuevo
            return (
              <button
                key={d.id}
                className="tarjeta flex items-center justify-between gap-3 !p-4 text-left hover:border-sky-400"
                onClick={() => empezar(d)}
              >
                <span>
                  <span className="block text-sm font-semibold">{d.dominio}</span>
                  {d.ponderacion && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">Peso en examen: {d.ponderacion}</span>
                  )}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${et.cls}`}>
                  {et.txt}
                  {a.mejor > 0 ? ` · ${Math.round(a.mejor * 100)}%` : ''}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const lec = leccionDe(dominio)
  const cabecera = (pasoTxt) => (
    <p className="mb-3 text-center text-xs text-slate-500 dark:text-slate-400">
      {codigo} · {dominio.dominio} · <span className="font-semibold">{pasoTxt}</span>
    </p>
  )

  // ---------- 1. Pre-test ----------
  if (fase === 'pretest') {
    const p = pretest[paso]
    return (
      <div className="mx-auto max-w-xl">
        {cabecera(`Calentamiento ${paso + 1}/${pretest.length}`)}
        <p className="mb-3 rounded-lg bg-sky-50 p-3 text-sm dark:bg-sky-900/30">
          Aún no lo has estudiado: adivina o pulsa "No sé". Intentarlo antes hace que la lección se te quede mejor. No cuenta para nada.
        </p>
        <div className="tarjeta">
          <Question
            key={p.id}
            data={p}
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
  if (fase === 'leccion') {
    return (
      <div className="mx-auto max-w-xl">
        {cabecera('Lección')}
        <article className="tarjeta space-y-4 text-[15px] leading-relaxed">
          {lec.gancho && <p className="text-lg font-semibold">🤔 {lec.gancho}</p>}
          {lec.resumen && <p>{lec.resumen}</p>}
          {lec.puntos?.length > 0 && (
            <div>
              <h3 className="mb-1 font-semibold">Lo esencial</h3>
              <ul className="list-disc space-y-1 pl-5">
                {lec.puntos.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {lec.analogia && (
            <p className="rounded-lg bg-violet-50 p-3 dark:bg-violet-900/20">
              <span className="font-semibold">Imagínatelo así:</span> {lec.analogia}
            </p>
          )}
          {lec.ejemplo && (
            <p className="rounded-lg bg-sky-50 p-3 dark:bg-sky-900/20">
              <span className="font-semibold">En tu mundo:</span> {lec.ejemplo}
            </p>
          )}
          {lec.trampas?.length > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-900/20">
              <p className="mb-1 font-semibold">⚠️ Trampas típicas</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {lec.trampas.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
        </article>
        <button className="btn-primario mt-4" onClick={() => setFase('explica')}>
          Lo tengo. Ahora te lo explico yo →
        </button>
      </div>
    )
  }

  // ---------- 3. Explícalo tú ----------
  if (fase === 'explica') {
    const claves = lec.claves || []
    return (
      <div className="mx-auto max-w-xl">
        {cabecera('Explícalo tú')}
        <div className="tarjeta">
          <p className="mb-3 font-semibold">🗣️ {lec.explicaloTu}</p>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Sin mirar la lección. Escríbelo o díctalo; frases cortas valen. Es el paso que más fija.
          </p>
          <textarea
            className="mb-3 h-36 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-600 dark:bg-slate-900"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Con tus palabras..."
          />
          <div className="mb-4 flex flex-wrap gap-2">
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
            <div className="mb-4 space-y-2 text-sm" role="status">
              <p className="font-semibold">
                {revision.pct >= 0.8
                  ? '🔥 Muy completa.'
                  : revision.pct >= 0.5
                    ? '👍 Bien, te faltan algunas ideas.'
                    : '🧩 Te faltan piezas importantes.'}{' '}
                ({revision.encontradas.length}/{claves.length} ideas clave)
              </p>
              {revision.encontradas.length > 0 && (
                <p className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-900/20">
                  ✔ Mencionaste: {revision.encontradas.join(', ')}
                </p>
              )}
              {revision.faltan.length > 0 && (
                <p className="rounded-lg bg-amber-50 p-2 dark:bg-amber-900/20">
                  ✚ Te faltó tocar: {revision.faltan.join(', ')}
                </p>
              )}
              <details className="rounded-lg bg-slate-100 p-2 dark:bg-slate-700/50">
                <summary className="cursor-pointer">Ver la explicación modelo</summary>
                <p className="mt-2">{lec.resumen}</p>
              </details>
            </div>
          )}
          {revision && claves.length === 0 && (
            <details className="mb-4 rounded-lg bg-slate-100 p-2 text-sm dark:bg-slate-700/50" open>
              <summary className="cursor-pointer">Compárala con la lección</summary>
              <ul className="mt-2 list-disc pl-5">
                {(lec.puntos || []).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </details>
          )}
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
            {revision || texto.trim().length >= 15 ? 'Al quiz →' : 'Lo expliqué en voz alta, al quiz →'}
          </button>
        </div>
      </div>
    )
  }

  // ---------- 4. Quiz ----------
  if (fase === 'quiz') {
    const p = quiz[paso]
    return (
      <div className="mx-auto max-w-xl">
        {cabecera(`Quiz ${paso + 1}/${quiz.length} · objetivo 80 %`)}
        <div className="tarjeta">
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
                if (pct >= UMBRAL_APRENDIDO) sonido.jefe()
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
  return (
    <div className="mx-auto max-w-xl text-center">
      <div className="tarjeta">
        <p className="mb-2 text-5xl">{aprobado ? '🏆' : '🌱'}</p>
        <h2 className="mb-2 text-xl font-bold">
          {quiz.length ? `${aciertos}/${quiz.length} (${Math.round(pct * 100)} %)` : 'Lección completada'}
        </h2>
        <p className="mb-5 text-sm text-slate-600 dark:text-slate-300">
          {aprobado
            ? 'Tema aprendido. Desde ahora vuelve solo en el repaso espaciado (mañana, en 3 días, en una semana...).'
            : 'Todavía no. Lo que fallaste vuelve mañana en el repaso, y repites el quiz otro día: al momento solo medirías memoria inmediata.'}
        </p>
        <div className="grid gap-2">
          {aprobado && sig && sig.id !== dominio.id ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mañana toca: <b>{sig.dominio}</b>. Una cosa nueva al día.
            </p>
          ) : null}
          <button className="btn-primario" onClick={() => navegar('inicio')}>
            Hecho por hoy ✓
          </button>
          <button className="enlace-discreto" onClick={() => setFase('elegir')}>
            Ver los temas del curso
          </button>
        </div>
      </div>
    </div>
  )
}
