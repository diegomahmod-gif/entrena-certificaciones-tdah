// La voz de la app. Lo que estas pruebas protegen, por orden de importancia:
//  1. Nunca se lee español con una voz que no sea española (el fallo de la
//     primera versión: en un Windows en francés la voz por defecto era Hortense).
//  2. Nunca suena una voz de España ni una de Google (decisión de diseño),
//     ni siquiera eligiéndolas a mano.
//  3. Ninguna voz del aparato suena por su cuenta: o la voz grabada, o silencio.
//     Una latina que no sea de Google solo suena si él la elige en Ajustes.
//  4. Los clips grabados (voz clonada) ganan a la voz de reserva.
//  5. Pase lo que pase con el navegador, el reel no se queda colgado.
//  6. La huella que da nombre a cada clip no cambia.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { elegirVoz, esDeGoogle, esLatina, huella, puntuarVoz, sePuedeElegir, trocear, vocesElegibles } from '../src/lib/voz.js'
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
// Voces latinas que no son de Google: las de Edge y las que se instalan en Windows.
const SALOME = v('Microsoft Salome Online (Natural) - Spanish (Colombia)', 'es-CO', { localService: false })
const GONZALO = v('Microsoft Gonzalo - Spanish (Colombia)', 'es-CO')
const SABINA = v('Microsoft Sabina - Spanish (Mexico)', 'es-MX')
const CON_SABINA = [...SOLO_FRANCES, SABINA]

describe('elección de voz', () => {
  it('una voz que no es española queda prohibida', () => {
    for (const voz of SOLO_FRANCES) expect(puntuarVoz(voz, voz.name), voz.name).toBe(-1)
    expect(puntuarVoz(null)).toBe(-1)
    expect(puntuarVoz({ name: 'Estonio', lang: 'et-EE' }, 'Estonio')).toBe(-1) // "es" suelto dentro de otro código no cuenta
  })

  it('sin voces españolas no elige ninguna, aunque haya una por defecto', () => {
    expect(elegirVoz(SOLO_FRANCES)).toBeNull()
    expect(elegirVoz([])).toBeNull()
    expect(elegirVoz(undefined)).toBeNull()
  })

  it('por su cuenta no suena ninguna voz del aparato, ni la latina más natural', () => {
    expect(elegirVoz(CHROME_DE_DIEGO)).toBeNull()
    expect(elegirVoz([SALOME, GONZALO, SABINA])).toBeNull()
    for (const voz of [SALOME, GONZALO, SABINA]) expect(puntuarVoz(voz), voz.name).toBe(-1)
  })

  it('en el Chrome de Diego (el español solo viene de Google) calla siempre, también eligiéndolas a mano', () => {
    expect(elegirVoz(CHROME_DE_DIEGO, 'Google español de Estados Unidos')).toBeNull()
    expect(elegirVoz(CHROME_DE_DIEGO, 'Google español')).toBeNull()
    expect(elegirVoz(CHROME_DE_DIEGO, 'Microsoft Hortense - French (France)')).toBeNull()
    expect(vocesElegibles(CHROME_DE_DIEGO)).toEqual([])
  })

  it('reconoce las voces de Google por el nombre o por el identificador', () => {
    expect(esDeGoogle(v('Google español de Estados Unidos', 'es-US'))).toBe(true)
    expect(esDeGoogle({ name: 'español', voiceURI: 'Google español', lang: 'es-US' })).toBe(true)
    expect(esDeGoogle(SABINA)).toBe(false)
    expect(esDeGoogle(null)).toBe(false)
  })

  it('una voz de España no suena ni elegida a mano, tampoco la "mejorada"', () => {
    const elvira = v('Microsoft Elvira Online (Natural) - Spanish (Spain)', 'es-ES')
    expect(puntuarVoz(elvira, elvira.name)).toBe(-1)
    expect(elegirVoz([elvira], elvira.name)).toBeNull()
    expect(sePuedeElegir(elvira)).toBe(false)
  })

  it('una voz "es" sin región no dice de dónde es: tampoco suena', () => {
    expect(puntuarVoz(v('x', 'es'), 'x')).toBe(-1)
    expect(elegirVoz([v('eSpeak Spanish', 'es')], 'eSpeak Spanish')).toBeNull()
  })

  it('una latina que no es de Google suena solo si Diego la elige en Ajustes', () => {
    expect(elegirVoz([SALOME, GONZALO, SABINA], GONZALO.name).name).toBe(GONZALO.name)
    expect(elegirVoz(CON_SABINA, SABINA.name).lang).toBe('es-MX')
    // Si la que eligió ya no está en el aparato, silencio: no se cambia por otra.
    expect(elegirVoz([SALOME, SABINA], GONZALO.name)).toBeNull()
  })

  it('acepta es_MX con guion bajo (Android)', () => {
    expect(esLatina(v('x', 'es_MX'))).toBe(true)
    expect(sePuedeElegir(v('x', 'es_MX'))).toBe(true)
    expect(puntuarVoz(v('x', 'es_MX'), 'x')).toBeGreaterThan(0)
  })

  it('cualquier región latina vale de reserva, esté o no en la lista de preferidas, y una voz floja también', () => {
    for (const lang of ['es-CR', 'es-BO', 'es-PR', 'es-419']) expect(sePuedeElegir(v('x', lang)), lang).toBe(true)
    expect(puntuarVoz(v('eSpeak compact', 'es-419'), 'eSpeak compact')).toBeGreaterThan(0)
  })

  it('la lista para Ajustes: solo latinas que no son de Google, Colombia primero y las naturales arriba', () => {
    const voces = [v('ES', 'es-ES'), v('MX', 'es-MX'), v('US', 'es-US'), v('CO', 'es-CO'), v('AR', 'es-AR'), v('sin región', 'es'), ...CHROME_DE_DIEGO]
    expect(vocesElegibles(voces).map((x) => x.name)).toEqual(['CO', 'US', 'MX', 'AR'])
    expect(vocesElegibles([GONZALO, SALOME]).map((x) => x.name)).toEqual([SALOME.name, GONZALO.name])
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
  it('no corta en puntos que no acaban frase: versiones, dominios, direcciones', () => {
    expect(trocear('OAuth 2.0 autentica al usuario. Bloquea gmail.com y usa 10.0.1.4: listo.')).toEqual([
      'OAuth 2.0 autentica al usuario.',
      'Bloquea gmail.com y usa 10.0.1.4:',
      'listo.',
    ])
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

function navegadorFalso({ voces, tarde = 0, clips = null, vocesFallan = false, redColgada = false, alHablar = null }) {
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
    getVoices: () => {
      if (vocesFallan) throw new Error('getVoices roto')
      return lista
    },
    speak(u) {
      dichos.push({ texto: u.text, voz: u.voice?.name ?? '(por defecto)', lang: u.lang })
      alHablar?.(dichos.length, (nuevas) => (lista = nuevas))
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
  globalThis.fetch = redColgada
    ? () => new Promise(() => {})
    : async () => (clips ? { ok: true, json: async () => clips } : { ok: false })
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

  it('Chrome de Diego: no dice nada con las voces de Google, y el reel sigue su ritmo', async () => {
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO })
    const { voz } = await import('../src/lib/voz.js')
    const orden = await decir(voz, ['¿Qué es PIM?', 'Una llave temporal.'])
    expect(nav.dichos).toEqual([])
    expect(orden).toEqual([0, 1, -1])
    expect(voz.info().hayVozEs).toBe(false)
    expect(voz.info().vocesEs).toEqual([])
    // Ni aunque en los ajustes guardados quede elegida una de Google.
    voz.configurar({ preferida: 'Google español de Estados Unidos' })
    await decir(voz, ['¿Qué es PIM?'])
    expect(nav.dichos).toEqual([])
  })

  it('con una voz latina del aparato sin elegir: silencio, y la ofrece como reserva', async () => {
    const nav = navegadorFalso({ voces: CON_SABINA })
    const { voz } = await import('../src/lib/voz.js')
    await decir(voz, ['¿Qué es PIM?'])
    expect(nav.dichos).toEqual([])
    expect(voz.info().hayVozEs).toBe(false)
    expect(voz.info().vocesEs).toEqual([{ id: SABINA.name, nombre: SABINA.name, idioma: 'es-MX' }])
    // Elegida a mano en Ajustes, entonces sí.
    voz.configurar({ preferida: SABINA.name })
    await decir(voz, ['¿Qué es PIM?', 'Una llave temporal.'])
    expect(nav.dichos.map((d) => d.texto)).toEqual(['¿Qué es PIM?', 'Una llave temporal.'])
    expect(new Set(nav.dichos.map((d) => d.lang))).toEqual(new Set(['es-MX']))
    expect(voz.info().hayVozEs).toBe(true)
  })

  it('si las voces llegan tarde, espera: nunca habla con la voz por defecto', async () => {
    const nav = navegadorFalso({ voces: CON_SABINA, tarde: 250 })
    const { voz } = await import('../src/lib/voz.js')
    voz.configurar({ preferida: SABINA.name })
    await decir(voz, ['Hola'])
    expect(nav.dichos).toHaveLength(1)
    expect(nav.dichos[0].lang).toBe('es-MX')
  })

  it('un clip grabado gana a la voz de reserva, y lo que no tiene clip va por la reserva elegida', async () => {
    const conClip = '¡Correcto!'
    const nav = navegadorFalso({ voces: CON_SABINA, clips: { clips: [huella(conClip)], voz: 'Diego', formato: 'mp3' } })
    const { voz } = await import('../src/lib/voz.js')
    voz.configurar({ preferida: SABINA.name })
    await decir(voz, [conClip, 'Texto sin grabar.'])
    expect(nav.audios).toHaveLength(1)
    expect(nav.audios[0].fuentes).toEqual([`./voz/${huella(conClip)}.mp3`])
    expect(nav.dichos.map((d) => d.texto)).toEqual(['Texto sin grabar.'])
    expect(voz.info().nClips).toBe(1)
    expect(voz.info().clipsDe).toBe('Diego')
  })

  it('sin reserva elegida, lo que tiene clip suena y lo demás va en silencio', async () => {
    const conClip = '¡Correcto!'
    const nav = navegadorFalso({ voces: CHROME_DE_DIEGO, clips: { clips: [huella(conClip)], voz: 'Diego', formato: 'mp3' } })
    const { voz } = await import('../src/lib/voz.js')
    const orden = await decir(voz, [conClip, 'Texto sin grabar.'])
    expect(nav.audios[0].fuentes).toEqual([`./voz/${huella(conClip)}.mp3`])
    expect(nav.dichos).toEqual([])
    expect(orden).toEqual([0, 1, -1])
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

  it('aparato que solo tiene voz de España: calla, y ni eligiéndola a mano suena', async () => {
    const nav = navegadorFalso({ voces: [...SOLO_FRANCES, v('Google español', 'es-ES', { localService: false }), v('Microsoft Elvira - Spanish (Spain)', 'es-ES')] })
    const { voz } = await import('../src/lib/voz.js')
    await decir(voz, ['¿Qué es PIM?'])
    expect(nav.dichos).toEqual([])
    expect(voz.info().hayVozEs).toBe(false)
    expect(voz.info().vocesEs).toEqual([])
    voz.configurar({ preferida: 'Microsoft Elvira - Spanish (Spain)' })
    await decir(voz, ['¿Qué es PIM?'])
    expect(nav.dichos).toEqual([])
    expect(voz.info().hayVozEs).toBe(false)
  })

  it('mientras busca las voces no afirma que no hay: "cargada" avisa de cuándo ya se sabe', async () => {
    navegadorFalso({ voces: CON_SABINA, tarde: 200 })
    const { voz } = await import('../src/lib/voz.js')
    voz.configurar({ preferida: SABINA.name })
    expect(voz.info().cargada).toBe(false)
    await voz.iniciar()
    expect(voz.info().cargada).toBe(true)
    expect(voz.info().hayVozEs).toBe(true)
  })

  it('si la voz desaparece a mitad de una pregunta, sigue en silencio y termina (antes se colgaba)', async () => {
    const nav = navegadorFalso({
      voces: CON_SABINA,
      alHablar: (n, cambiar) => n === 1 && cambiar(SOLO_FRANCES),
    })
    const { voz } = await import('../src/lib/voz.js')
    voz.configurar({ preferida: SABINA.name })
    const orden = await decir(voz, ['Primera frase. Segunda frase. Tercera frase.', 'Otra unidad.'])
    expect(nav.dichos.map((d) => d.texto)).toEqual(['Primera frase.'])
    expect(nav.dichos.every((d) => d.lang === 'es-MX')).toBe(true)
    expect(orden).toEqual([0, 1, -1])
    expect(voz.hablando).toBe(false)
  })

  it('si el navegador falla al dar las voces, los clips grabados siguen sonando', async () => {
    const texto = '¡Correcto!'
    const nav = navegadorFalso({ voces: [], vocesFallan: true, clips: { clips: [huella(texto)], voz: 'Diego' } })
    const { voz } = await import('../src/lib/voz.js')
    const orden = await decir(voz, [texto, 'Sin grabar.'])
    expect(nav.audios[0].fuentes).toEqual([`./voz/${huella(texto)}.mp3`])
    expect(nav.dichos).toEqual([])
    expect(orden).toEqual([0, 1, -1])
  })

  it('si la lista de clips no llega nunca, no espera para siempre: sigue con la reserva, o en silencio', async () => {
    vi.useFakeTimers()
    try {
      const nav = navegadorFalso({ voces: CON_SABINA, redColgada: true })
      const { voz } = await import('../src/lib/voz.js')
      voz.configurar({ preferida: SABINA.name })
      let terminado = false
      voz.decir(['Hola'], { alTerminar: () => (terminado = true) })
      await vi.advanceTimersByTimeAsync(3500)
      expect(nav.dichos.map((d) => d.texto)).toEqual(['Hola'])
      expect(terminado).toBe(true)
      // Sin reserva: no suena nada, pero termina igual (el reel no se cuelga).
      voz.configurar({ preferida: null })
      terminado = false
      voz.decir(['Hola otra vez'], { alTerminar: () => (terminado = true) })
      await vi.advanceTimersByTimeAsync(500)
      expect(nav.dichos).toHaveLength(1)
      expect(terminado).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('callar corta la cola: lo siguiente ya no suena', async () => {
    const nav = navegadorFalso({ voces: CON_SABINA })
    const { voz } = await import('../src/lib/voz.js')
    voz.configurar({ preferida: SABINA.name })
    await voz.iniciar()
    voz.decir(['uno', 'dos', 'tres'])
    await new Promise((r) => setTimeout(r, 0))
    voz.callar()
    await new Promise((r) => setTimeout(r, 30))
    expect(nav.dichos.length).toBeLessThanOrEqual(1)
    expect(voz.hablando).toBe(false)
  })
})
