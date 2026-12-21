// La voz de la app. Lo que estas pruebas protegen, por orden de importancia:
//  1. Nunca se lee español con una voz que no sea española (el fallo de la
//     primera versión: en un Windows en francés la voz por defecto era Hortense).
//  2. Entre las voces españolas se prefiere la latinoamericana.
//  3. Los clips grabados (voz clonada) ganan a la voz del navegador.
//  4. La huella que da nombre a cada clip es la misma en JS y en Python.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { elegirVoz, huella, puntuarVoz, trocear, vocesEspanolas } from '../src/lib/voz.js'
import vectores from '../herramientas/voz/vectores-huella.json'

const v = (name, lang, extra = {}) => ({ name, lang, voiceURI: name, localService: true, default: false, ...extra })

// Las 24 voces reales del Chrome de Diego, resumidas: locales solo en francés y
// alemán; español solo como voces de Google en red.
const CHROME_DE_DIEGO = [
  v('Microsoft Hortense - French (France)', 'fr-FR', { default: true }),
  v('Microsoft Julie - French (France)', 'fr-FR'),
  v('Microsoft Paul - French (France)', 'fr-FR'),
  v('Microsoft Guillaume - French (Switzerland)', 'fr-CH'),
  v('Microsoft Karsten - German (Switzerland)', 'de-CH'),
  v('Google Deutsch', 'de-DE', { localService: false }),
  v('Google US English', 'en-US', { localService: false }),
  v('Google español', 'es-ES', { localService: false }),
  v('Google español de Estados Unidos', 'es-US', { localService: false }),
  v('Google français', 'fr-FR', { localService: false }),
  v('Google italiano', 'it-IT', { localService: false }),
]
const SOLO_FRANCES = CHROME_DE_DIEGO.filter((x) => !x.lang.startsWith('es'))

describe('elección de voz', () => {
  it('una voz que no es española queda prohibida', () => {
    for (const voz of SOLO_FRANCES) expect(puntuarVoz(voz), voz.name).toBe(-1)
    expect(puntuarVoz(null)).toBe(-1)
    expect(puntuarVoz({ name: 'Estonio', lang: 'et-EE' })).toBe(-1) // "es" suelto dentro de otro código no cuenta
  })

  it('sin voces españolas no elige ninguna, aunque haya una por defecto', () => {
    expect(elegirVoz(SOLO_FRANCES)).toBeNull()
    expect(elegirVoz([])).toBeNull()
    expect(elegirVoz(undefined)).toBeNull()
  })

  it('en el Chrome de Diego elige el español latino, no el de España ni el francés por defecto', () => {
    expect(elegirVoz(CHROME_DE_DIEGO).lang).toBe('es-US')
  })

  it('Colombia gana a todo; después Estados Unidos, México y al final España', () => {
    const voces = [v('ES', 'es-ES'), v('MX', 'es-MX'), v('US', 'es-US'), v('CO', 'es-CO'), v('AR', 'es-AR')]
    expect(vocesEspanolas(voces).map((x) => x.name)).toEqual(['CO', 'US', 'MX', 'AR', 'ES'])
  })

  it('una voz natural sube, pero no por encima de la región... salvo que sea de la misma', () => {
    const voces = [v('Microsoft Salome Online (Natural) - Spanish (Colombia)', 'es-CO'), v('Microsoft Gonzalo - Spanish (Colombia)', 'es-CO')]
    expect(elegirVoz(voces).name).toMatch(/Salome/)
  })

  it('la voz que el usuario eligió en Ajustes manda', () => {
    expect(elegirVoz(CHROME_DE_DIEGO, 'Google español').lang).toBe('es-ES')
    // ...pero nunca si no es española
    expect(elegirVoz(CHROME_DE_DIEGO, 'Microsoft Hortense - French (France)').lang).toBe('es-US')
  })

  it('acepta es_MX con guion bajo (Android) y "es" a secas', () => {
    expect(puntuarVoz(v('x', 'es_MX'))).toBeGreaterThan(0)
    expect(puntuarVoz(v('x', 'es'))).toBeGreaterThan(0)
  })
})

describe('trocear', () => {
  it('no pierde texto y ningún trozo pasa del máximo', () => {
    const largo =
      'En el acceso condicional, una directiva evalúa señales como el usuario, la ubicación y el riesgo del inicio de sesión, y después decide si concede el acceso, lo bloquea o exige un segundo factor. ¿Qué licencia hace falta? Entra ID P1; para el riesgo, P2.'
    const trozos = trocear(largo, 90)
    expect(trozos.every((t) => t.length <= 90)).toBe(true)
    expect(trozos.join(' ').replace(/\s+/g, ' ')).toBe(largo)
  })
  it('texto vacío o nulo da lista vacía', () => {
    expect(trocear('')).toEqual([])
    expect(trocear(null)).toEqual([])
    expect(trocear('   ')).toEqual([])
  })
  it('una palabra más larga que el máximo se corta sin colgarse', () => {
    const t = trocear('a'.repeat(400), 100)
    expect(t.length).toBeGreaterThanOrEqual(4)
    expect(t.join('').length).toBe(400)
  })
})

describe('huella (nombre de cada clip)', () => {
  it('coincide con los vectores compartidos con el generador en Python', () => {
    for (const { texto, huella: esperada } of vectores) expect(huella(texto), texto).toBe(esperada)
  })
  it('ignora espacios de más y saltos de línea, pero no las tildes ni los signos', () => {
    expect(huella(' Hola   mundo\n')).toBe(huella('Hola mundo'))
    expect(huella('¿Qué?')).not.toBe(huella('Que'))
    expect(huella('esta')).not.toBe(huella('está'))
  })
  it('da lo mismo con la tilde compuesta o descompuesta (NFC)', () => {
    expect(huella('canci\u00f3n')).toBe(huella('cancio\u0301n'))
  })
  it('siempre 16 caracteres hexadecimales', () => {
    for (const t of ['', 'a', 'ñ', '日本', 'x'.repeat(5000)]) expect(huella(t)).toMatch(/^[0-9a-f]{16}$/)
  })
})

// ------------------------------------------------------------------------
// El reproductor entero, con un navegador de mentira.
// ------------------------------------------------------------------------

function navegadorFalso({ voces, tarde = 0, clips = null }) {
  const dichos = []
  const audios = []
  let lista = tarde ? [] : voces
  const oyentes = new Set()
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
    }
  }
  globalThis.speechSynthesis = {
    getVoices: () => lista,
    speak(u) {
      dichos.push({ texto: u.text, voz: u.voice?.name ?? '(por defecto)', lang: u.lang })
      setTimeout(() => u.onend?.(), 1)
    },
    cancel() {},
    addEventListener: (_, fn) => oyentes.add(fn),
    removeEventListener: (_, fn) => oyentes.delete(fn),
  }
  if (tarde) {
    setTimeout(() => {
      lista = voces
      oyentes.forEach((fn) => fn())
    }, tarde)
  }
  globalThis.fetch = async () => (clips ? { ok: true, json: async () => clips } : { ok: false })
  globalThis.Audio = class {
    constructor() {
      audios.push(this)
      this.fuentes = []
    }
    set src(x) {
      this.fuentes.push(x)
    }
    play() {
      setTimeout(() => this.onended?.(), 1)
      return Promise.resolve()
    }
    pause() {}
  }
  return { dichos, audios }
}

async function decir(voz, unidades) {
  const orden = []
  await new Promise((ok) => voz.decir(unidades, { alCambiar: (i) => orden.push(i), alTerminar: ok }))
  return orden
}

describe('reproductor', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => {
    for (const k of ['speechSynthesis', 'SpeechSynthesisUtterance', 'fetch', 'Audio']) delete globalThis[k]
  })

  it('PC con solo voces francesas: no dice nada (antes leía con Hortense)', async () => {
    const nav = navegadorFalso({ voces: SOLO_FRANCES })
    const { voz } = await import('../src/lib/voz.js')
    const orden = await decir(voz, ['¿Qué es PIM?', 'Una llave temporal.'])
    expect(nav.dichos).toEqual([])
    expect(voz.info().hayVozEs).toBe(false)
    expect(voz.puedeDecir('hola')).toBe(false)
    // aun así avisa de cada unidad, para que el reel siga su ritmo
    expect(orden).toEqual([0, 1, -1])
  })

  it('Chrome de Diego: todo se dice con la voz española latina', async () => {
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO })
    const { voz } = await import('../src/lib/voz.js')
    await decir(voz, ['¿Qué es PIM?', 'Una llave temporal.'])
    expect(nav.dichos.map((d) => d.texto)).toEqual(['¿Qué es PIM?', 'Una llave temporal.'])
    expect(new Set(nav.dichos.map((d) => d.lang))).toEqual(new Set(['es-US']))
    expect(nav.dichos.every((d) => /español/.test(d.voz))).toBe(true)
  })

  it('si las voces llegan tarde, espera: nunca habla con la voz por defecto', async () => {
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO, tarde: 250 })
    const { voz } = await import('../src/lib/voz.js')
    await decir(voz, ['Hola'])
    expect(nav.dichos).toHaveLength(1)
    expect(nav.dichos[0].lang).toBe('es-US')
  })

  it('un clip grabado gana a la voz del navegador, y lo que no tiene clip va por voz española', async () => {
    const conClip = '¡Correcto!'
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO, clips: { clips: [huella(conClip)], voz: 'Diego', formato: 'mp3' } })
    const { voz } = await import('../src/lib/voz.js')
    await decir(voz, [conClip, 'Texto sin grabar.'])
    expect(nav.audios).toHaveLength(1)
    expect(nav.audios[0].fuentes).toEqual([`./voz/${huella(conClip)}.mp3`])
    expect(nav.dichos.map((d) => d.texto)).toEqual(['Texto sin grabar.'])
    expect(voz.info().nClips).toBe(1)
    expect(voz.info().clipsDe).toBe('Diego')
  })

  it('con clips grabados suena aunque el aparato no tenga voz española', async () => {
    const texto = 'La respuesta era:'
    const nav = navegadorFalso({ voces: SOLO_FRANCES, clips: { clips: [huella(texto)], voz: 'Diego' } })
    const { voz } = await import('../src/lib/voz.js')
    await voz.iniciar()
    expect(voz.puedeDecir(texto)).toBe(true)
    await decir(voz, [texto])
    expect(nav.audios[0].fuentes).toHaveLength(1)
    expect(nav.dichos).toEqual([])
  })

  it('callar corta la cola: lo siguiente ya no suena', async () => {
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO })
    const { voz } = await import('../src/lib/voz.js')
    await voz.iniciar()
    voz.decir(['uno', 'dos', 'tres'])
    await new Promise((r) => setTimeout(r, 0))
    voz.callar()
    await new Promise((r) => setTimeout(r, 30))
    expect(nav.dichos.length).toBeLessThanOrEqual(1)
    expect(voz.hablando).toBe(false)
  })
})
