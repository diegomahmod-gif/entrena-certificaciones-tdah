// MODO REEL: como los reels de preguntas que te enganchan en Facebook.
// Pregunta grande, 3 opciones, cuenta atrás circular de 8 s, la voz la lee,
// las incorrectas se desvanecen y se revela la buena con su "por qué".
// Elige primero lo que menos dominas (cajas Leitner bajas) y alimenta el Leitner.
import { useEffect, useRef, useState } from 'react'
import { useEstado } from '../estado.js'
import { calificar, hoyISO } from '../lib/leitner.js'
import { actualizarRacha, xpPorRespuesta } from '../lib/xp.js'
import { sonido } from '../lib/sonido.js'
import { reunirPreguntas } from '../lib/rafaga.js'

const SEGUNDOS = 8
const CIRC = 2 * Math.PI * 26

function barajar(lista) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

function decir(texto, activo) {
  if (!activo || typeof speechSynthesis === 'undefined') return
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(texto)
    const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang))
    if (v) u.voice = v
    u.lang = v?.lang ?? 'es-ES'
    u.rate = 1.05
    speechSynthesis.speak(u)
  } catch {
    /* sin voz no pasa nada */
  }
}

export function elegirSiguiente(preguntas, leitner, ultimaId) {
  const caja = (p) => leitner[p.id]?.box ?? 0
  const orden = barajar(preguntas).sort((a, b) => caja(a) - caja(b))
  const min = caja(orden[0])
  const bajas = orden.filter((p) => caja(p) <= min + 1 && p.id !== ultimaId)
  return bajas[0] ?? orden[0]
}

export default function Reel() {
  const { estado, actualizar, examenActivo, navegar } = useEstado()
  const codigo = examenActivo?.meta?.codigo
  const preguntas = useRef(reunirPreguntas(examenActivo?.datos)).current
  const voz = estado.reel?.voz ?? true

  const [actual, setActual] = useState(null)
  const [opciones, setOpciones] = useState([])
  const [elegida, setElegida] = useState(null)
  const [t, setT] = useState(SEGUNDOS)
  const [racha, setRacha] = useState(0)
  const [pausa, setPausa] = useState(false)
  const ultima = useRef(null)

  const siguiente = () => {
    const leitner = estado.examenes?.[codigo]?.leitner ?? {}
    const p = elegirSiguiente(preguntas, leitner, ultima.current)
    if (!p) return
    ultima.current = p.id
    const buena = p.opciones.find((o) => o.correcta)
    const malas = barajar(p.opciones.filter((o) => !o.correcta)).slice(0, 2)
    const ops = barajar([buena, ...malas])
    setActual(p)
    setOpciones(ops)
    setElegida(null)
    setT(SEGUNDOS)
    decir(`${p.pregunta}. ${ops.map((o, i) => `${'ABC'[i]}: ${o.texto}`).join('. ')}`, voz)
  }

  useEffect(() => {
    siguiente()
    return () => {
      try {
        speechSynthesis.cancel()
      } catch {
        /* */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cuenta atrás. No corre mientras la voz lee la pregunta (para no castigar la lectura).
  useEffect(() => {
    if (!actual || elegida || pausa) return
    const iv = setInterval(() => {
      let hablando = false
      try {
        hablando = voz && speechSynthesis.speaking
      } catch {
        /* */
      }
      if (hablando) return
      setT((x) => Math.max(0, x - 0.1))
    }, 100)
    return () => clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual, elegida, pausa])

  useEffect(() => {
    if (actual && !elegida && t <= 0) responder({ tiempo: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t])

  function responder(op) {
    if (elegida) return
    const acierto = !!op?.correcta
    setElegida(op)
    const buena = actual.opciones.find((o) => o.correcta)
    if (acierto) sonido.acierto(racha)
    else sonido.fallo()
    decir(acierto ? `¡Correcto! ${buena.texto}` : `La respuesta es: ${buena.texto}`, voz)
    const nuevaRacha = acierto ? racha + 1 : 0
    setRacha(nuevaRacha)
    actualizar((s) => {
      if (!s.examenes[codigo]) s.examenes[codigo] = { xp: 0, leitner: {} }
      const ex = s.examenes[codigo]
      ex.leitner[actual.id] = calificar(ex.leitner[actual.id], actual.id, acierto ? 'bien' : 'mal')
      ex.xp += xpPorRespuesta(acierto)
      s.racha = actualizarRacha(s.racha, hoyISO())
      s.reel.jugadas += 1
      s.reel.mejorRacha = Math.max(s.reel.mejorRacha, nuevaRacha)
    })
  }

  if (!preguntas.length) return <p>Este curso no tiene preguntas.</p>
  if (!actual) return null

  const buena = actual.opciones.find((o) => o.correcta)
  const respondida = elegida !== null
  const tiempoAgotado = respondida && elegida.tiempo
  const offset = CIRC * (1 - t / SEGUNDOS)

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-gradient-to-b from-indigo-950 via-slate-900 to-black px-4 py-5 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between text-xs text-indigo-200">
          <span>
            {codigo} · {actual.dominio}
          </span>
          <span className="font-bold">🔥 {racha} · récord {estado.reel?.mejorRacha ?? 0}</span>
        </div>

        <div className="mb-3 flex justify-center">
          <svg viewBox="0 0 60 60" className="h-16 w-16 -rotate-90">
            <circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="5" />
            <circle
              cx="30"
              cy="30"
              r="26"
              fill="none"
              stroke={t < 3 ? '#fb7185' : '#38bdf8'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={offset}
            />
            <text x="30" y="35" textAnchor="middle" fill="white" fontSize="16" fontWeight="bold" transform="rotate(90 30 30)">
              {Math.ceil(t)}
            </text>
          </svg>
        </div>

        <h2 className="mb-5 text-center text-2xl font-black leading-tight">{actual.pregunta}</h2>

        <div className="grid gap-3">
          {opciones.map((o, i) => {
            let cls = 'bg-white/10 border-white/20 hover:bg-white/20'
            if (respondida) {
              if (o.correcta) cls = 'bg-emerald-500 border-emerald-300 scale-105'
              else if (o === elegida) cls = 'bg-rose-600/70 border-rose-300 opacity-70'
              else cls = 'max-h-0 !p-0 !border-0 overflow-hidden opacity-0'
            }
            return (
              <button
                key={i}
                disabled={respondida}
                className={`rounded-2xl border-2 p-4 text-left text-base font-semibold transition-all duration-500 ${cls}`}
                onClick={() => responder(o)}
              >
                <span className="mr-2 text-indigo-200">{'ABC'[i]}</span>
                {o.texto}
              </button>
            )
          })}
          {!respondida && (
            <button className="rounded-2xl border-2 border-dashed border-white/20 p-3 text-sm text-indigo-200" onClick={() => responder({ noSe: true })}>
              🤷 No sé
            </button>
          )}
        </div>

        {respondida && (
          <div className="mt-4 space-y-2 text-sm">
            <p className="font-bold">
              {elegida.correcta ? '✅ ¡Correcto!' : tiempoAgotado ? '⏰ Se acabó el tiempo' : elegida.noSe ? '🤷 Ahora ya lo sabes:' : '❌ No era esa'}
            </p>
            {!elegida.correcta && elegida.explicacion && (
              <p className="rounded-xl bg-rose-500/20 p-3">
                <b>Por qué no:</b> {elegida.explicacion}
              </p>
            )}
            <p className="rounded-xl bg-emerald-500/20 p-3">{buena.explicacion}</p>
            {actual.ejemplo && <p className="rounded-xl bg-sky-500/20 p-3">💡 {actual.ejemplo}</p>}
          </div>
        )}

        <div className="mt-auto grid gap-2 pt-4">
          {respondida && (
            <button className="w-full rounded-2xl bg-sky-500 py-4 text-lg font-black text-slate-950" onClick={siguiente}>
              Siguiente ▶
            </button>
          )}
          <div className="flex justify-center gap-4 text-xs text-indigo-200">
            <button onClick={() => setPausa((p) => !p)}>{pausa ? '▶ Seguir' : '⏸ Pausa'}</button>
            <button
              onClick={() =>
                actualizar((s) => {
                  s.reel.voz = !voz
                })
              }
            >
              🔊 Voz: {voz ? 'sí' : 'no'}
            </button>
            <button
              onClick={() => {
                try {
                  speechSynthesis.cancel()
                } catch {
                  /* */
                }
                navegar('inicio')
              }}
            >
              ✕ Salir
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
