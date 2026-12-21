import { describe, it, expect, beforeEach } from 'vitest'

// Mock mínimo de localStorage para entorno node.
function crearLocalStorage() {
  const mapa = new Map()
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: (k) => mapa.delete(k),
    clear: () => mapa.clear(),
  }
}
globalThis.localStorage = crearLocalStorage()

const {
  cargar,
  guardar,
  exportar,
  importar,
  reiniciar,
  estadoInicial,
  migrar,
  SCHEMA_VERSION,
  CLAVE_RAIZ,
} = await import('../src/lib/storage.js')

describe('storage', () => {
  beforeEach(() => {
    globalThis.localStorage.clear()
  })

  it('sin datos previos devuelve el estado inicial', () => {
    const estado = cargar()
    expect(estado.schemaVersion).toBe(SCHEMA_VERSION)
    expect(estado.sesion).toBeNull()
    expect(estado.ajustes.tema).toBe('oscuro')
    expect(estado.ajustes.tamanoSesion).toBe(10)
  })

  it('guardar y cargar es un roundtrip fiel (persistencia tras recarga)', () => {
    const estado = estadoInicial()
    estado.examenActivo = 'PL-300'
    estado.examenes['PL-300'] = { xp: 125, leitner: { 'pl300-d1-f01': { box: 3 } } }
    estado.sesion = { examen: 'PL-300', indice: 4, items: [{ id: 'a' }] }
    guardar(estado)
    const recargado = cargar()
    expect(recargado.examenActivo).toBe('PL-300')
    expect(recargado.examenes['PL-300'].xp).toBe(125)
    expect(recargado.examenes['PL-300'].leitner['pl300-d1-f01'].box).toBe(3)
    expect(recargado.sesion.indice).toBe(4)
  })

  it('todo se guarda bajo una única clave raíz versionada', () => {
    guardar(estadoInicial())
    expect(globalThis.localStorage.getItem(CLAVE_RAIZ)).toBeTruthy()
  })

  it('datos corruptos no rompen: devuelve estado inicial', () => {
    globalThis.localStorage.setItem(CLAVE_RAIZ, '{esto no es json')
    expect(cargar().schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('migrar rellena claves que falten con los defaults', () => {
    const migrado = migrar({ schemaVersion: SCHEMA_VERSION, examenActivo: 'AZ-900' })
    expect(migrado.examenActivo).toBe('AZ-900')
    expect(migrado.ajustes.tamanoSesion).toBe(10)
    expect(migrado.racha.dias).toBe(0)
  })

  it('exportar/importar es un roundtrip válido', () => {
    const estado = estadoInicial()
    estado.examenes['AZ-900'] = { xp: 50, leitner: {} }
    const texto = exportar(estado)
    const importado = importar(texto)
    expect(importado.examenes['AZ-900'].xp).toBe(50)
  })

  it('importar rechaza schemaVersion incompatible', () => {
    expect(() => importar(JSON.stringify({ schemaVersion: 99 }))).toThrow(/schemaVersion/)
  })

  it('importar rechaza JSON inválido', () => {
    expect(() => importar('no-json')).toThrow(/JSON/)
  })

  it('reiniciar borra el progreso', () => {
    const estado = estadoInicial()
    estado.examenActivo = 'PL-300'
    guardar(estado)
    reiniciar()
    expect(cargar().examenActivo).toBeNull()
  })
})

// Lo que encontró el probador independiente el 21.12.2026: un archivo de
// progreso mal formado se daba por bueno y dejaba la app en blanco.
describe('progreso mal formado', () => {
  it('importar rechaza lo que no es un progreso, sin tocar nada', () => {
    for (const malo of ['hola', '', '[1,2]', '{"foo":1}', 'null', '42', '{"schemaVersion":1}', '{"schemaVersion":1,"examenes":null}', '{"schemaVersion":1,"examenes":{}}', '{"schemaVersion":1,"examenes":[],"ajustes":{}}']) {
      expect(() => importar(malo), malo).toThrow()
    }
  })

  it('importar acepta un progreso antiguo de verdad (sin las claves nuevas)', () => {
    const deJulio = { schemaVersion: 1, ajustes: { tamanoSesion: 10, tema: 'oscuro' }, examenActivo: 'AZ-900', examenes: { 'AZ-900': { xp: 40, leitner: {} } }, sesion: null, racha: { dias: 1, ultimoDia: '2026-07-07' } }
    const e = importar(JSON.stringify(deJulio))
    expect(e.examenes['AZ-900'].xp).toBe(40)
    expect(e.reel).toEqual({ mejorRacha: 0, jugadas: 0, voz: true, auto: true })
    expect(e.aprendizaje).toEqual({})
  })

  it('migrar nunca devuelve partes con mala forma, venga lo que venga guardado', () => {
    const raros = [
      { schemaVersion: 1, examenes: null },
      { schemaVersion: 1, examenes: [], ajustes: 'x', racha: 7, rafaga: null, aprendizaje: 'no', reel: [], sesion: 'x' },
      { schemaVersion: 1, examenes: { 'AZ-900': null, 'SC-300': { xp: 'mucho', leitner: null }, 'PL-300': 5 } },
      { schemaVersion: 1, sesion: { examen: 'AZ-900', items: 'no', indice: 0 } },
      { schemaVersion: 1, sesion: { examen: 'AZ-900', items: [null], indice: 0 } },
      { schemaVersion: 1, sesion: { items: [], indice: 0 } },
      { schemaVersion: 1, examenActivo: 42, ajustes: { tamanoSesion: 'grande' }, racha: { dias: 'tres', ultimoDia: 'ayer' } },
      { schemaVersion: 1, rafaga: { 'AZ-900': null }, aprendizaje: { 'AZ-900': 'x' }, reel: { jugadas: 'x', mejorRacha: null } },
    ]
    for (const crudo of raros) {
      const e = migrar(crudo)
      const donde = JSON.stringify(crudo)
      expect(e.schemaVersion, donde).toBe(SCHEMA_VERSION)
      expect(e.examenes && typeof e.examenes === 'object' && !Array.isArray(e.examenes), donde).toBe(true)
      for (const v of Object.values(e.examenes)) {
        expect(typeof v.xp, donde).toBe('number')
        expect(v.leitner && typeof v.leitner === 'object', donde).toBe(true)
      }
      expect([5, 10, 15], donde).toContain(e.ajustes.tamanoSesion)
      expect(e.examenActivo === null || typeof e.examenActivo === 'string', donde).toBe(true)
      expect(typeof e.racha.dias, donde).toBe('number')
      expect(e.racha.ultimoDia === null || /^\d{4}-\d{2}-\d{2}$/.test(e.racha.ultimoDia), donde).toBe(true)
      expect(e.sesion === null || Array.isArray(e.sesion.items), donde).toBe(true)
      for (const parte of [e.rafaga, e.aprendizaje]) for (const v of Object.values(parte)) expect(v && typeof v === 'object', donde).toBe(true)
      expect(typeof e.reel.jugadas, donde).toBe('number')
      expect(typeof e.reel.mejorRacha, donde).toBe('number')
    }
  })

  it('lo que estaba bien se conserva tal cual', () => {
    const bueno = estadoInicial()
    bueno.examenActivo = 'SC-300'
    bueno.examenes['SC-300'] = { xp: 310, leitner: { 'sc300-d1-q01': { itemId: 'sc300-d1-q01', box: 3, lapses: 1, lastSeen: '2026-12-21', nextReview: '2026-12-24' } } }
    bueno.racha = { dias: 4, ultimoDia: '2026-12-21' }
    bueno.aprendizaje = { 'SC-300': { 'sc300-d1': { estado: 'aprendido', mejor: 0.8, intentos: 1 } } }
    bueno.rafaga = { 'SC-300': { rating: 1040, record: 9, carreras: 3 } }
    bueno.reel = { mejorRacha: 6, jugadas: 30, voz: false, auto: false }
    bueno.sesion = { examen: 'SC-300', fecha: '2026-12-21', modo: 'vencidas', dominioId: null, items: [{ id: 'sc300-d1-q01', tipo: 'pregunta', dominioId: 'sc300-d1' }], indice: 0, respondidos: 0, aciertos: 0, xpGanado: 0, terminada: false }
    expect(migrar(structuredClone(bueno))).toEqual(bueno)
    expect(importar(exportar(bueno))).toEqual(bueno)
  })
})
