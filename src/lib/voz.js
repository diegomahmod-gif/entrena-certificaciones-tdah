// VOZ de la app. Dos fuentes, por este orden:
//   1. Clips ya grabados (public/voz/): la voz clonada de Diego, generada en su
//      PC con herramientas/voz/generar_voz.py. Suenan igual en cualquier aparato.
//   2. La voz del navegador (speechSynthesis), SOLO si es española.
//
// Por qué existe este archivo: la primera versión hablaba con la voz por defecto
// del sistema. En un Windows en francés esa voz es francesa y leía el español
// con acento francés. Regla nueva: si no hay voz española, la app calla y lo
// dice; nunca lee español con una voz de otro idioma.
import frases from './frases-voz.json'

export const FRASES = frases

const ES = /^es([-_]|$)/i

// Latinoamérica primero, España al final.
const REGIONES = ['CO', 'US', 'MX', '419', 'PE', 'VE', 'EC', 'CL', 'AR', 'UY', 'ES']

/** Puntúa una voz del navegador. -1 = no es española (prohibida). */
export function puntuarVoz(v, preferida = null) {
  if (!v || !ES.test(v.lang || '')) return -1
  let p = 0
  if (preferida && (v.voiceURI === preferida || v.name === preferida)) p += 1000
  const region = (String(v.lang).split(/[-_]/)[1] || '').toUpperCase()
  const i = REGIONES.indexOf(region)
  p += i === -1 ? 20 : 100 - i * 6
  if (/natural|neural|online|premium|enhanced|mejorada/i.test(v.name || '')) p += 60
  else if (/google/i.test(v.name || '')) p += 25
  if (/compact|espeak/i.test(v.name || '')) p -= 30
  return p
}

/** La mejor voz española de la lista, o null si no hay ninguna. */
export function elegirVoz(voces, preferida = null) {
  let mejor = null
  let puntos = -1
  for (const v of voces || []) {
    const p = puntuarVoz(v, preferida)
    if (p > puntos) {
      mejor = v
      puntos = p
    }
  }
  return mejor
}

/** Solo las voces españolas, de mejor a peor. */
export function vocesEspanolas(voces) {
  return (voces || []).filter((v) => puntuarVoz(v) >= 0).sort((a, b) => puntuarVoz(b) - puntuarVoz(a))
}

/**
 * Las voces del navegador llegan tarde (getVoices() devuelve [] al principio).
 * Espera a que estén, con un tope de tiempo.
 */
export function cargarVoces(synth = globalThis.speechSynthesis, esperaMs = 2500) {
  return new Promise((ok) => {
    if (!synth) return ok([])
    const ya = synth.getVoices()
    if (ya.length) return ok(ya)
    let hecho = false
    let iv = 0
    let to = 0
    const fin = () => {
      if (hecho) return
      hecho = true
      clearInterval(iv)
      clearTimeout(to)
      synth.removeEventListener?.('voiceschanged', fin)
      ok(synth.getVoices())
    }
    synth.addEventListener?.('voiceschanged', fin)
    iv = setInterval(() => synth.getVoices().length && fin(), 150)
    to = setTimeout(fin, esperaMs)
  })
}

/**
 * Parte un texto largo en frases cortas. Las voces en red de Chrome se cortan
 * hacia los 15 segundos: con trozos cortos no pasa.
 */
export function trocear(texto, max = 170) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim()
  if (!limpio) return []
  const frasesTexto = limpio.match(/[^.!?;:]+[.!?;:]*\s*/g) || [limpio]
  const salida = []
  for (let f of frasesTexto) {
    f = f.trim()
    while (f.length > max) {
      let corte = f.lastIndexOf(',', max)
      if (corte < max * 0.4) corte = f.lastIndexOf(' ', max)
      if (corte <= 0) corte = max
      salida.push(f.slice(0, corte + 1).trim())
      f = f.slice(corte + 1).trim()
    }
    if (f) salida.push(f)
  }
  return salida
}

/**
 * Huella de un texto: nombre del clip de audio que le corresponde. La misma
 * función está en Python (herramientas/voz/generar_voz.py); si cambias una,
 * cambia la otra. Hay una prueba que compara las dos.
 */
export function huella(texto) {
  const t = String(texto).normalize('NFC').trim().replace(/\s+/g, ' ')
  const bytes = new TextEncoder().encode(t)
  let a = 0x811c9dc5
  let b = 0x4b3d2f61
  for (const x of bytes) {
    a = Math.imul(a ^ x, 0x01000193) >>> 0
    b = Math.imul(b ^ x, 0x85ebca6b) >>> 0
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')
}

// ------------------------------------------------------------------------
// Reproductor
// ------------------------------------------------------------------------

const interno = {
  iniciando: null,
  voces: [],
  vozEs: null,
  clips: new Set(),
  metaClips: null,
  preferida: null,
  velocidad: 1,
  turno: 0,
  activo: false,
  audio: null,
  enunciado: null, // se guarda la referencia: Chrome pierde el evento "end" si se recoge
  oyentes: new Set(),
}

const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis)

function avisar() {
  interno.oyentes.forEach((fn) => fn())
}

function reelegir() {
  interno.vozEs = elegirVoz(interno.voces, interno.preferida)
  avisar()
}

async function cargarClips() {
  try {
    const r = await fetch('./voz/manifest.json', { cache: 'no-cache' })
    if (!r.ok) return
    const m = await r.json()
    if (Array.isArray(m?.clips)) {
      interno.clips = new Set(m.clips)
      interno.metaClips = { voz: m.voz ?? null, motor: m.motor ?? null, formato: m.formato ?? 'mp3' }
    }
  } catch {
    /* sin clips: se usa la voz del navegador */
  }
}

export const voz = {
  /** Carga las voces del navegador y la lista de clips. Se puede llamar muchas veces. */
  iniciar() {
    if (!interno.iniciando) {
      interno.iniciando = Promise.all([
        cargarVoces().then((v) => {
          interno.voces = v
          reelegir()
          synth()?.addEventListener?.('voiceschanged', () => {
            interno.voces = synth().getVoices()
            reelegir()
          })
        }),
        cargarClips(),
      ]).then(avisar)
    }
    return interno.iniciando
  },

  configurar({ preferida, velocidad } = {}) {
    if (preferida !== undefined && preferida !== interno.preferida) {
      interno.preferida = preferida
      reelegir()
    }
    if (velocidad) interno.velocidad = Math.min(1.5, Math.max(0.7, velocidad))
  },

  /** Estado para la interfaz. */
  info() {
    return {
      hayVozEs: !!interno.vozEs,
      nombre: interno.vozEs?.name ?? null,
      idioma: interno.vozEs?.lang ?? null,
      vocesEs: vocesEspanolas(interno.voces).map((v) => ({ id: v.voiceURI || v.name, nombre: v.name, idioma: v.lang })),
      nClips: interno.clips.size,
      clipsDe: interno.metaClips?.voz ?? null,
    }
  },

  suscribir(fn) {
    interno.oyentes.add(fn)
    return () => interno.oyentes.delete(fn)
  },

  get hablando() {
    return interno.activo
  },

  /** ¿Sonará algo al decir este texto? (clip grabado o voz española) */
  puedeDecir(texto) {
    return interno.clips.has(huella(texto)) || !!interno.vozEs
  },

  /**
   * Dice una lista de textos en orden. `alCambiar(i)` avisa de cuál suena
   * (sirve para iluminar la opción que se está leyendo).
   */
  decir(unidades, { alCambiar, alTerminar } = {}) {
    this.callar()
    const mio = ++interno.turno
    const lista = [].concat(unidades).filter(Boolean)
    interno.activo = true
    const fin = () => {
      if (mio !== interno.turno) return
      interno.activo = false
      alCambiar?.(-1)
      alTerminar?.()
    }
    const tocar = (i) => {
      if (mio !== interno.turno) return
      if (i >= lista.length) return fin()
      alCambiar?.(i)
      const texto = lista[i]
      const sig = () => tocar(i + 1)
      const h = huella(texto)
      if (interno.clips.has(h)) tocarClip(h, mio, sig, () => hablar(texto, mio, sig))
      else hablar(texto, mio, sig)
    }
    this.iniciar().then(() => tocar(0))
  },

  callar() {
    interno.turno += 1
    interno.activo = false
    try {
      synth()?.cancel()
    } catch {
      /* */
    }
    try {
      interno.audio?.pause()
    } catch {
      /* */
    }
  },
}

function tocarClip(h, mio, sig, respaldo) {
  try {
    // Un solo <audio> reutilizado: iOS solo deja sonar el que se desbloqueó con un toque.
    if (!interno.audio) interno.audio = new Audio()
    const a = interno.audio
    let hecho = false
    const acabar = (fn) => () => {
      if (hecho || mio !== interno.turno) return
      hecho = true
      a.onended = null
      a.onerror = null
      fn()
    }
    a.onended = acabar(sig)
    a.onerror = acabar(respaldo)
    a.src = `./voz/${h}.${interno.metaClips?.formato ?? 'mp3'}`
    a.playbackRate = interno.velocidad
    const p = a.play()
    if (p?.catch) p.catch(acabar(respaldo))
  } catch {
    respaldo()
  }
}

function hablar(texto, mio, sig) {
  const s = synth()
  // Sin voz española no se habla: nunca español con voz de otro idioma.
  if (!s || !interno.vozEs) return setTimeout(sig, 0)
  const trozos = trocear(texto)
  let k = 0
  const siguienteTrozo = () => {
    if (mio !== interno.turno) return
    if (k >= trozos.length) return sig()
    const u = new SpeechSynthesisUtterance(trozos[k++])
    u.voice = interno.vozEs
    u.lang = interno.vozEs.lang
    u.rate = interno.velocidad
    let hecho = false
    let perro = 0
    const fin = () => {
      if (hecho) return
      hecho = true
      clearTimeout(perro)
      siguienteTrozo()
    }
    u.onend = fin
    u.onerror = fin
    // Perro guardián: si el navegador no avisa del final, seguimos igual.
    perro = setTimeout(fin, 4000 + u.text.length * 110)
    interno.enunciado = u
    try {
      s.speak(u)
    } catch {
      fin()
    }
  }
  siguienteTrozo()
}
