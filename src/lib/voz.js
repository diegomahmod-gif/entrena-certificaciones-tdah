// VOZ de la app. Dos fuentes, por este orden:
//   1. Clips ya grabados (public/voz/): la voz clonada de Diego, generada en su
//      PC a partir de herramientas/voz/textos.json. Suenan igual en cualquier aparato.
//      Si el manifiesto dice que van cifrados, cada aparato los abre con la frase
//      de su dueño (cifradoVoz.js); sin la frase, es como si no hubiera clips.
//   2. Una voz del aparato (speechSynthesis), SOLO si él la eligió a mano en
//      Ajustes, y solo entre las latinas que no son de Google.
//
// Reglas, y de dónde salen:
//  - Nunca se lee español con una voz de otro idioma. La primera versión usaba
//    la voz por defecto del sistema; en un Windows en francés leía con acento francés.
//  - Nunca suena una voz de España, ni eligiéndola: la app habla español de América.
//  - Nunca suena una voz de Google: la de Chrome ("Google español de Estados
//    Unidos") se entiende mal (prueba del 21.12.2026).
//  - Ninguna voz del aparato suena por su cuenta: o su voz grabada, o silencio.
//    Si no hay voz que valga, la app calla y lo dice.
import frases from './frases-voz.json'
import { almacen, cifradoValido, derivarLlave, descifrarClip, hayCripto, llaveAbre } from './cifradoVoz.js'

export const FRASES = frases

const ES = /^es([-_]|$)/i

// El orden solo desempata entre voces latinas.
const REGIONES = ['CO', 'US', 'MX', '419', 'PE', 'VE', 'EC', 'CL', 'AR', 'UY']

const idDe = (v) => v?.voiceURI || v?.name || ''

/** Región de una voz en mayúsculas: 'CO', 'ES', '419' o '' si no la dice. */
export function regionDe(v) {
  return (String(v?.lang || '').split(/[-_]/)[1] || '').toUpperCase()
}

/** ¿Es una voz en español? */
export function esEspanol(v) {
  return !!v && ES.test(v.lang || '')
}

/**
 * ¿Puede sonar sin que nadie la elija? Solo el español con región que no sea
 * España. Una voz "es" a secas no dice de dónde es, y suele ser de España.
 */
export function esLatina(v) {
  const region = regionDe(v)
  return esEspanol(v) && region !== '' && region !== 'ES'
}

/** Voces de Google que trae Chrome ("Google español de Estados Unidos"). */
export function esDeGoogle(v) {
  return /google/i.test(`${v?.name ?? ''} ${v?.voiceURI ?? ''}`)
}

/**
 * ¿Se puede elegir a mano en Ajustes como voz de reserva? Solo una voz latina
 * del aparato que no sea de Google. Las de España y las de Google, nunca.
 */
export function sePuedeElegir(v) {
  return esLatina(v) && !esDeGoogle(v)
}

/** De mejor a peor entre las que se pueden elegir: Colombia primero, las naturales arriba. */
function calidad(v) {
  const i = REGIONES.indexOf(regionDe(v))
  let p = i === -1 ? 30 : 100 - i * 6
  if (/natural|neural|online|premium|enhanced|mejorada/i.test(v.name || '')) p += 60
  if (/compact|espeak/i.test(v.name || '')) p -= 30
  return Math.max(1, p)
}

/**
 * Puntúa una voz del aparato. -1 = no puede sonar. Solo suena la que el usuario
 * eligió a mano, y solo si se puede elegir: por su cuenta no suena ninguna.
 */
export function puntuarVoz(v, preferida = null) {
  if (!sePuedeElegir(v)) return -1
  const elegida = !!preferida && (v.voiceURI === preferida || v.name === preferida)
  return elegida ? 1000 + calidad(v) : -1
}

/** La voz que puede sonar (la elegida a mano, si sigue en el aparato), o null. */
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

/** Las voces del aparato que se pueden elegir como reserva, de mejor a peor. */
export function vocesElegibles(voces) {
  return (voces || []).filter(sePuedeElegir).sort((a, b) => calidad(b) - calidad(a))
}

function leerVoces(synth) {
  try {
    return Array.from(synth?.getVoices?.() || [])
  } catch {
    return []
  }
}

/**
 * Las voces del navegador llegan tarde (getVoices() devuelve [] al principio).
 * Espera a que estén, con un tope de tiempo. Nunca falla: sin voces da [].
 */
export function cargarVoces(synth = globalThis.speechSynthesis, esperaMs = 2500) {
  return new Promise((ok) => {
    if (!synth) return ok([])
    const ya = leerVoces(synth)
    if (ya.length) return ok(ya)
    let hecho = false
    let iv = 0
    let to = 0
    const fin = () => {
      if (hecho) return
      hecho = true
      clearInterval(iv)
      clearTimeout(to)
      try {
        synth.removeEventListener?.('voiceschanged', fin)
      } catch {
        /* */
      }
      ok(leerVoces(synth))
    }
    try {
      synth.addEventListener?.('voiceschanged', fin)
    } catch {
      /* */
    }
    iv = setInterval(() => leerVoces(synth).length && fin(), 150)
    to = setTimeout(fin, esperaMs)
  })
}

/**
 * Parte un texto largo en frases cortas. Las voces en red de Chrome se cortan
 * hacia los 15 segundos: con trozos cortos no pasa. Solo corta donde acaba una
 * frase (signo seguido de espacio), así "OAuth 2.0" y "gmail.com" quedan enteros.
 */
export function trocear(texto, max = 170) {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim()
  if (!limpio) return []
  const frasesTexto = []
  const finDeFrase = /[.!?;:…]+(?=\s|$)/g
  let inicio = 0
  let m
  while ((m = finDeFrase.exec(limpio))) {
    const hasta = m.index + m[0].length
    frasesTexto.push(limpio.slice(inicio, hasta))
    inicio = hasta
  }
  if (inicio < limpio.length) frasesTexto.push(limpio.slice(inicio))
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
 * Huella de un texto: nombre del clip de audio que le corresponde. El
 * generador no la recalcula: la lee de herramientas/voz/textos.json. Si otro
 * programa la necesita, herramientas/voz/vectores-huella.json trae ejemplos.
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
  cargada: false,
  voces: [],
  vozEs: null,
  clips: new Set(),
  metaClips: null,
  cifrado: null, // el bloque "cifrado" del manifiesto, si los clips van cifrados
  llave: null, // la llave que los abre en este aparato (sale de la frase)
  urls: new Map(), // huella -> dirección del clip ya abierto (solo los últimos)
  trayendo: new Map(), // huella -> clip que se está bajando y abriendo
  lentaHasta: 0, // tras una espera agotada, un rato sin esperar a la red
  desbloqueado: false,
  vigilando: false,
  preferida: null,
  velocidad: 1,
  turno: 0,
  activo: false,
  audio: null,
  enunciado: null, // se guarda la referencia: Chrome pierde el evento "end" si se recoge
  oyentes: new Set(),
}

const ESPERA_CLIPS_MS = 3000
const ESPERA_CLIP_CIFRADO_MS = 6000
const PAUSA_RED_LENTA_MS = 20000
const MAX_CLIPS_ABIERTOS = 48
const TIPO_DE_AUDIO = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', webm: 'audio/webm' }

const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis)

function avisar() {
  interno.oyentes.forEach((fn) => {
    try {
      fn()
    } catch {
      /* un oyente roto no deja muda a la app */
    }
  })
}

function reelegir() {
  interno.vozEs = elegirVoz(interno.voces, interno.preferida)
  avisar()
}

/** Vuelve a mirar las voces del navegador: pueden llegar tarde o desaparecer. */
function refrescarVoces() {
  const s = synth()
  if (!s) return
  const ahora = leerVoces(s)
  // Una lista vacía de pronto suele ser un fallo pasajero: se conserva la anterior.
  if (!ahora.length && interno.voces.length) return
  const cambio = ahora.length !== interno.voces.length || ahora.some((v, i) => idDe(v) !== idDe(interno.voces[i]))
  if (cambio) {
    interno.voces = ahora
    reelegir()
  }
}

async function cargarClips() {
  const control = typeof AbortController === 'undefined' ? null : new AbortController()
  const tope = setTimeout(() => control?.abort(), ESPERA_CLIPS_MS * 4)
  try {
    const r = await fetch('./voz/manifest.json', { cache: 'no-cache', signal: control?.signal })
    if (!r.ok) return
    const m = await r.json()
    if (Array.isArray(m?.clips)) {
      const cifrado = cifradoValido(m.cifrado) ? m.cifrado : null
      // Un cifrado que esta versión no entiende: mejor callar que tocar ruido.
      if (m.cifrado && !cifrado) return
      if (cifrado?.sal !== interno.cifrado?.sal) soltarLlave()
      interno.cifrado = cifrado
      interno.clips = new Set(m.clips)
      interno.metaClips = { voz: m.voz ?? null, motor: m.motor ?? null, formato: m.formato ?? 'mp3', ext: cifrado?.ext ?? 'bin' }
      if (cifrado) await recuperarLlave()
      avisar()
    }
  } catch {
    /* sin clips: silencio, o la voz de reserva si se eligió una */
  } finally {
    clearTimeout(tope)
  }
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ------------------------------------------------------------------------
// Clips cifrados
// ------------------------------------------------------------------------

/** ¿Hay clip para esta huella y se puede tocar ya en este aparato? */
function clipListo(h) {
  return interno.clips.has(h) && (!interno.cifrado || !!interno.llave)
}

function soltarLlave() {
  interno.llave = null
  interno.urls.forEach((url) => {
    try {
      URL.revokeObjectURL(url)
    } catch {
      /* */
    }
  })
  interno.urls.clear()
  interno.trayendo.clear()
}

/** Si este aparato ya abrió los clips otra vez, la llave sigue guardada: no se vuelve a pedir la frase. */
async function recuperarLlave() {
  if (interno.llave || !hayCripto()) return
  try {
    const guardado = await almacen.leer()
    const cifrado = interno.cifrado
    if (guardado?.llave && guardado.sal === cifrado?.sal && (await llaveAbre(guardado.llave, cifrado)) && cifrado === interno.cifrado) {
      interno.llave = guardado.llave
      vigilarPrimerToque()
    }
  } catch {
    /* sin llave: la app lo dice y pide la frase */
  }
}

const redLenta = () => Date.now() < interno.lentaHasta

async function bajarYAbrir(h) {
  const llave = interno.llave
  if (!llave) throw new Error('sin llave')
  const control = typeof AbortController === 'undefined' ? null : new AbortController()
  const tope = setTimeout(() => {
    interno.lentaHasta = Date.now() + PAUSA_RED_LENTA_MS
    control?.abort()
  }, ESPERA_CLIP_CIFRADO_MS)
  try {
    const r = await fetch(`./voz/${h}.${interno.metaClips?.ext ?? 'bin'}`, { signal: control?.signal })
    if (!r.ok) throw new Error(`clip ${r.status}`)
    const claro = await descifrarClip(llave, await r.arrayBuffer(), h)
    if (llave !== interno.llave) throw new Error('la llave cambió')
    const tipo = TIPO_DE_AUDIO[interno.metaClips?.formato] ?? 'audio/mpeg'
    const url = URL.createObjectURL(new Blob([claro], { type: tipo }))
    interno.urls.set(h, url)
    // Solo se guardan abiertos los últimos: el que suena ahora es siempre de los más nuevos.
    while (interno.urls.size > MAX_CLIPS_ABIERTOS) {
      const [viejo, direccion] = interno.urls.entries().next().value
      interno.urls.delete(viejo)
      URL.revokeObjectURL(direccion)
    }
    return url
  } finally {
    clearTimeout(tope)
  }
}

/** Dirección de un clip cifrado ya abierto (se baja y se abre una sola vez aunque se pida dos). */
function traerClip(h) {
  const ya = interno.urls.get(h)
  if (ya) {
    interno.urls.delete(h)
    interno.urls.set(h, ya)
    return Promise.resolve(ya)
  }
  let pendiente = interno.trayendo.get(h)
  if (!pendiente) {
    const mia = bajarYAbrir(h).finally(() => interno.trayendo.get(h) === mia && interno.trayendo.delete(h))
    pendiente = mia
    interno.trayendo.set(h, pendiente)
  }
  return pendiente
}

/** Mientras suena un clip se van abriendo los dos siguientes, para que no haya huecos. */
function adelantar(lista, desde) {
  if (!interno.cifrado || !interno.llave || redLenta()) return
  for (const texto of lista.slice(desde, desde + 2)) {
    const h = huella(texto)
    if (interno.clips.has(h)) traerClip(h).catch(() => {})
  }
}

// 50 ms de silencio (WAV de 16 bits a 8 kHz).
let silencio = null
function clipDeSilencio() {
  if (!silencio) {
    const muestras = 400
    const b = new Uint8Array(44 + muestras * 2)
    const vista = new DataView(b.buffer)
    const texto = (en, t) => [...t].forEach((c, i) => (b[en + i] = c.charCodeAt(0)))
    texto(0, 'RIFF')
    vista.setUint32(4, 36 + muestras * 2, true)
    texto(8, 'WAVEfmt ')
    vista.setUint32(16, 16, true)
    vista.setUint16(20, 1, true)
    vista.setUint16(22, 1, true)
    vista.setUint32(24, 8000, true)
    vista.setUint32(28, 16000, true)
    vista.setUint16(32, 2, true)
    vista.setUint16(34, 16, true)
    texto(36, 'data')
    vista.setUint32(40, muestras * 2, true)
    silencio = 'data:audio/wav;base64,' + btoa(String.fromCharCode(...b))
  }
  return silencio
}

/**
 * iPhone solo deja sonar un <audio> si su primer play() sale de un toque. Un
 * clip cifrado llega después del toque (hay que bajarlo y abrirlo), así que en
 * el primer toque se hace sonar un instante de silencio en ese mismo <audio>.
 */
function desbloquearAudio() {
  if (interno.desbloqueado || !interno.cifrado || !interno.llave || typeof Audio === 'undefined') return
  interno.desbloqueado = true
  dejarDeVigilar()
  try {
    if (!interno.audio) interno.audio = new Audio()
    const a = interno.audio
    a.onended = null
    a.onerror = null
    a.src = clipDeSilencio()
    const p = a.play()
    // Solo cuenta como fallo que el navegador lo prohíba; que lo corte el clip de verdad es lo normal.
    p?.catch?.((e) => {
      if (e?.name !== 'NotAllowedError') return
      interno.desbloqueado = false
      vigilarPrimerToque()
    })
  } catch {
    interno.desbloqueado = false
  }
}

function alTocar() {
  // Si ya está sonando algo, el <audio> está en uso (y por tanto desbloqueado).
  if (!interno.activo) desbloquearAudio()
}

function vigilarPrimerToque() {
  if (interno.vigilando || interno.desbloqueado || typeof document === 'undefined') return
  interno.vigilando = true
  document.addEventListener('click', alTocar, true)
  document.addEventListener('keydown', alTocar, true)
}

function dejarDeVigilar() {
  if (!interno.vigilando || typeof document === 'undefined') return
  interno.vigilando = false
  document.removeEventListener('click', alTocar, true)
  document.removeEventListener('keydown', alTocar, true)
}

export const voz = {
  /**
   * Carga las voces del navegador y la lista de clips. Se puede llamar muchas
   * veces y nunca falla. No espera a los clips más de unos segundos: si la red
   * va lenta, se empieza sin ellos (en silencio, o con la voz de reserva) y entran al llegar.
   */
  iniciar() {
    if (!interno.iniciando) {
      const voces = cargarVoces()
        .then((v) => {
          interno.voces = v
          reelegir()
          try {
            synth()?.addEventListener?.('voiceschanged', refrescarVoces)
          } catch {
            /* */
          }
        })
        .catch(() => {})
      const clips = Promise.race([cargarClips(), esperar(ESPERA_CLIPS_MS)]).catch(() => {})
      interno.iniciando = Promise.all([voces, clips]).then(() => {
        interno.cargada = true
        avisar()
      })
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
      /** false mientras se buscan las voces: aún no se sabe si habrá o no. */
      cargada: interno.cargada,
      /** Hay una voz de reserva elegida a mano y sigue en el aparato. */
      hayVozEs: !!interno.vozEs,
      nombre: interno.vozEs?.name ?? null,
      idioma: interno.vozEs?.lang ?? null,
      /** Voces latinas del aparato (no de Google) que se pueden elegir como reserva. */
      vocesEs: vocesElegibles(interno.voces).map((v) => ({ id: idDe(v), nombre: v.name, idioma: v.lang })),
      nClips: interno.clips.size,
      clipsDe: interno.metaClips?.voz ?? null,
      /** Los clips están cifrados: hace falta la frase una vez en cada aparato. */
      cifrado: !!interno.cifrado,
      /** Cifrados y ya abiertos en este aparato. */
      abierta: !!interno.cifrado && !!interno.llave,
      /** false si este navegador no puede descifrar (página sin https). */
      puedeAbrir: hayCripto(),
    }
  },

  /**
   * Abre los clips cifrados con la frase de su dueño. La frase no se guarda:
   * se guarda la llave que sale de ella, para no pedirla más en este aparato.
   * Devuelve { ok, motivo, recordada }; motivo: 'frase' | 'cripto' | 'sin-cifrado'.
   */
  async abrirConFrase(frase) {
    await this.iniciar()
    const cifrado = interno.cifrado
    if (!cifrado) return { ok: false, motivo: 'sin-cifrado' }
    if (!hayCripto()) return { ok: false, motivo: 'cripto' }
    let llave
    try {
      llave = await derivarLlave(frase, cifrado)
    } catch {
      return { ok: false, motivo: 'cripto' }
    }
    if (!(await llaveAbre(llave, cifrado))) return { ok: false, motivo: 'frase' }
    if (cifrado !== interno.cifrado) return { ok: false, motivo: 'sin-cifrado' }
    soltarLlave()
    interno.llave = llave
    const recordada = await almacen.guardar({ llave, sal: cifrado.sal })
    vigilarPrimerToque()
    avisar()
    return { ok: true, recordada }
  },

  /** Borra la llave de este aparato: los clips vuelven a quedar cerrados hasta escribir la frase. */
  async olvidarFrase() {
    this.callar()
    soltarLlave()
    const borrada = await almacen.borrar()
    avisar()
    return borrada
  },

  suscribir(fn) {
    interno.oyentes.add(fn)
    return () => interno.oyentes.delete(fn)
  },

  get hablando() {
    return interno.activo
  },

  /** ¿Sonará algo al decir este texto? (clip grabado o voz de reserva elegida) */
  puedeDecir(texto) {
    return clipListo(huella(texto)) || !!interno.vozEs
  },

  /**
   * Dice una lista de textos en orden. `alCambiar(i)` avisa de cuál suena
   * (sirve para iluminar la opción que se está leyendo).
   */
  decir(unidades, { alCambiar, alTerminar } = {}) {
    this.callar()
    const mio = ++interno.turno
    const lista = [].concat(unidades).filter(Boolean)
    desbloquearAudio()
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
      if (clipListo(h)) {
        tocarClip(h, mio, sig, () => hablar(texto, mio, sig))
        adelantar(lista, i + 1)
      } else hablar(texto, mio, sig)
    }
    const empezar = () => {
      refrescarVoces()
      tocar(0)
    }
    this.iniciar().then(empezar, empezar)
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
  if (!interno.cifrado) return sonar(`./voz/${h}.${interno.metaClips?.formato ?? 'mp3'}`, mio, sig, respaldo)
  // Con la red colgada no se espera clip por clip: el reel no puede quedarse parado.
  if (redLenta() && !interno.urls.has(h) && !interno.trayendo.has(h)) return respaldo()
  traerClip(h).then(
    (url) => mio === interno.turno && sonar(url, mio, sig, respaldo),
    () => mio === interno.turno && respaldo(),
  )
}

function sonar(direccion, mio, sig, respaldo) {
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
    a.src = direccion
    a.playbackRate = interno.velocidad
    const p = a.play()
    if (p?.catch) p.catch(acabar(respaldo))
  } catch {
    respaldo()
  }
}

function hablar(texto, mio, sig) {
  const s = synth()
  // Sin voz elegida no se habla: ninguna voz del aparato suena por su cuenta.
  if (!s || !interno.vozEs) return setTimeout(sig, 0)
  const trozos = trocear(texto)
  let k = 0
  const siguienteTrozo = () => {
    if (mio !== interno.turno) return
    if (k >= trozos.length) return sig()
    // La voz puede haber desaparecido entre un trozo y el siguiente (se desinstala,
    // se pierde la red): se vuelve a mirar y, si ya no hay, se sigue en silencio.
    refrescarVoces()
    const vozActual = interno.vozEs
    if (!vozActual) return sig()
    let hecho = false
    let perro = 0
    const fin = () => {
      if (hecho) return
      hecho = true
      clearTimeout(perro)
      siguienteTrozo()
    }
    try {
      const u = new SpeechSynthesisUtterance(trozos[k++])
      u.voice = vozActual
      u.lang = vozActual.lang
      u.rate = interno.velocidad
      u.onend = fin
      u.onerror = fin
      // Perro guardián: si el navegador no avisa del final, seguimos igual.
      perro = setTimeout(fin, 4000 + u.text.length * 110)
      interno.enunciado = u
      s.speak(u)
    } catch {
      fin()
    }
  }
  siguienteTrozo()
}
