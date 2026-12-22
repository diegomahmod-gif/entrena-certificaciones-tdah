// Reglas de la Arena: ligas, rating, rivales, camino de niveles y el duelo.
import { describe, it, expect } from 'vitest'
import indice from '../src/content/index.json'
import { estadoInicial, migrar } from '../src/lib/storage.js'
import { calificar, hoyISO } from '../src/lib/leitner.js'
import {
  CASTIGO_JEFE,
  CASTIGO_JEFE_NO_SE,
  ETAPAS,
  ETAPAS_FINAL,
  LIGAS,
  PISO_BRONCE,
  RATING_INICIAL,
  RIVALES,
  VIDA,
  VIDA_JEFE_FINAL,
  abandonar,
  ajustarCamino,
  alcance,
  arenaDe,
  arenaInicial,
  azarDe,
  barajar,
  cerrarDuelo,
  clasificacion,
  componerDuelo,
  deltaRating,
  esperado,
  factorK,
  golpe,
  hoyDe,
  iniciarDuelo,
  liga,
  limiteMs,
  nivelesDe,
  nombreCorto,
  pisoDeRating,
  preguntaActual,
  prepararDuelo,
  punteriaBot,
  punteriaReciente,
  registrarRespuesta,
  repasosDeHoy,
  responder,
  respuestasBot,
  respuestasFantasma,
  resumenDuelo,
  ritmoBot,
  rivalDe,
  semilla,
  siguienteAccion,
  trofeos,
  vencidas,
} from '../src/lib/arena.js'

const modulos = import.meta.glob('../src/content/*.json', { eager: true })
const cursos = indice.examenes.map((e) => ({
  codigo: e.codigo,
  datos: modulos[`../src/content/${e.archivo}`].default ?? modulos[`../src/content/${e.archivo}`],
}))

const AHORA = new Date(2026, 11, 22, 8, 0)
const AYER = new Date(2026, 11, 21, 8, 0)

// Un curso de mentira: `tamanos` preguntas por dominio.
function curso(tamanos, extra = {}) {
  return {
    examen: 'X-1',
    nombre: 'Curso de prueba',
    dominios: tamanos.map((n, d) => ({
      id: `x-d${d + 1}`,
      dominio: `Dominio ${d + 1}`,
      preguntas: Array.from({ length: n }, (_, i) => ({
        id: `x-d${d + 1}-q${String(i + 1).padStart(2, '0')}`,
        pregunta: `Pregunta ${i + 1} del dominio ${d + 1}`,
        opciones: [
          { texto: 'buena', correcta: true, explicacion: 'sí' },
          { texto: 'mala uno', correcta: false, explicacion: 'no' },
          { texto: 'mala dos', correcta: false, explicacion: 'no' },
          { texto: 'mala tres', correcta: false, explicacion: 'no' },
        ],
      })),
    })),
    ...extra,
  }
}

// Juega un duelo entero: `acierta(pregunta, i)` decide cada respuesta.
function jugar(preparado, acierta, fraccion = 0.3) {
  let duelo = iniciarDuelo(preparado)
  let i = 0
  while (!duelo.terminado) {
    const p = preguntaActual(duelo)
    const r = acierta(p, i++)
    const ok = r === true
    duelo = responder(duelo, { ok, fraccionUsada: fraccion, noSe: r === 'nose' })
    if (i > 50) throw new Error('el duelo no termina')
  }
  return duelo
}

describe('ligas', () => {
  it('se empieza en Bronce II y cada liga tiene tres divisiones de 50 puntos', () => {
    expect(liga(RATING_INICIAL).etiqueta).toBe('Bronce II')
    expect(liga(700).etiqueta).toBe('Bronce III')
    expect(liga(799).etiqueta).toBe('Bronce III')
    expect(liga(850).etiqueta).toBe('Bronce I')
    expect(liga(899).etiqueta).toBe('Bronce I')
    expect(liga(900).etiqueta).toBe('Plata III')
    expect(liga(1049).etiqueta).toBe('Plata I')
    expect(liga(1050).etiqueta).toBe('Oro III')
  })

  it('Leyenda es la última y no tiene divisiones', () => {
    const l = liga(1900)
    expect(l.etiqueta).toBe('Leyenda')
    expect(l.division).toBeNull()
    expect(l.siguienteEn).toBeNull()
    expect(l.progreso).toBe(1)
  })

  it('el rango sube con cada división y el progreso va de 0 a 1', () => {
    let anterior = -1
    for (let r = 700; r <= 1700; r += 50) {
      const l = liga(r)
      expect(l.rango).toBeGreaterThanOrEqual(anterior)
      expect(l.progreso).toBeGreaterThanOrEqual(0)
      expect(l.progreso).toBeLessThanOrEqual(1)
      anterior = l.rango
    }
    expect(liga(825).progreso).toBeCloseTo(0.5)
    expect(liga(825).siguienteEn).toBe(850)
    expect(liga(1650).rango).toBe((LIGAS.length - 1) * 3)
  })

  it('el piso es 700 en Bronce y la entrada de la mejor liga alcanzada después', () => {
    expect(pisoDeRating(800)).toBe(PISO_BRONCE)
    expect(pisoDeRating(899)).toBe(PISO_BRONCE)
    expect(pisoDeRating(900)).toBe(900)
    expect(pisoDeRating(1100)).toBe(1050)
  })
})

describe('rating', () => {
  it('contra un igual se espera ganar la mitad, y más contra uno más flojo', () => {
    expect(esperado(800, 800)).toBeCloseTo(0.5)
    expect(esperado(800, 720)).toBeGreaterThan(0.6)
    expect(esperado(800, 1200)).toBeLessThan(0.1)
  })

  it('los 10 primeros duelos mueven más', () => {
    expect(factorK(0)).toBe(32)
    expect(factorK(9)).toBe(32)
    expect(factorK(10)).toBe(24)
  })

  it('ganar siempre suma al menos 1 y perder resta al menos 1', () => {
    expect(deltaRating({ rating: 1400, ratingRival: 700, resultado: 'victoria', duelos: 30 })).toBe(1)
    expect(deltaRating({ rating: 800, ratingRival: 800, resultado: 'victoria' })).toBe(16)
    expect(deltaRating({ rating: 1000, ratingRival: 1600, resultado: 'derrota', duelos: 30, mejorRating: 1000 })).toBe(-1)
    expect(deltaRating({ rating: 800, ratingRival: 800, resultado: 'empate' })).toBe(0)
  })

  it('con escudo una derrota no resta', () => {
    expect(deltaRating({ rating: 800, ratingRival: 800, resultado: 'derrota', escudo: true })).toBe(0)
    expect(deltaRating({ rating: 800, ratingRival: 800, resultado: 'derrota' })).toBe(-16)
  })

  it('nunca se baja del piso de la mejor liga alcanzada', () => {
    expect(deltaRating({ rating: 705, ratingRival: 705, resultado: 'derrota' })).toBe(-5)
    expect(deltaRating({ rating: 700, ratingRival: 700, resultado: 'derrota' })).toBe(0)
    expect(deltaRating({ rating: 905, ratingRival: 905, resultado: 'derrota', mejorRating: 930 })).toBe(-5)
    expect(deltaRating({ rating: 880, ratingRival: 880, resultado: 'derrota', mejorRating: 880 })).toBe(-16)
  })
})

describe('azar repetible', () => {
  it('la misma semilla da la misma secuencia', () => {
    const a = azarDe(semilla('hola'))
    const b = azarDe(semilla('hola'))
    const c = azarDe(semilla('adiós'))
    const sa = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(sa)
    expect([c(), c(), c()]).not.toEqual(sa)
    for (const x of sa) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('barajar no pierde ni repite elementos y no toca la lista original', () => {
    const lista = [1, 2, 3, 4, 5, 6, 7, 8]
    const b = barajar(lista, azarDe(7))
    expect([...b].sort()).toEqual(lista)
    expect(lista).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
})

describe('rivales', () => {
  it('hay rivales de sobra y ninguno se repite', () => {
    expect(RIVALES.length).toBeGreaterThanOrEqual(30)
    expect(new Set(RIVALES.map((r) => r.nombre)).size).toBe(RIVALES.length)
    for (const r of RIVALES) expect(r.avatar, r.nombre).toBeTruthy()
  })

  it('a más rating, un bot acierta más y responde más rápido', () => {
    expect(punteriaBot(700)).toBeCloseTo(0.45)
    expect(punteriaBot(1450)).toBeGreaterThan(punteriaBot(720))
    expect(punteriaBot(5000)).toBe(0.97)
    expect(punteriaBot(0)).toBe(0.3)
    expect(ritmoBot(1450)).toBeLessThan(ritmoBot(720))
    expect(ritmoBot(5000)).toBe(0.3)
  })

  it('las respuestas de un bot son repetibles con la misma semilla', () => {
    const a = respuestasBot(900, 6, azarDe(1))
    expect(respuestasBot(900, 6, azarDe(1))).toEqual(a)
    expect(a).toHaveLength(6)
    for (const r of a) {
      expect(typeof r.ok).toBe('boolean')
      expect(r.fraccion).toBeGreaterThanOrEqual(0.1)
      expect(r.fraccion).toBeLessThanOrEqual(0.96)
    }
  })

  it('el fantasma responde como tú la última vez', () => {
    const preguntas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const r = respuestasFantasma(preguntas, { a: { ok: 1, f: 0.2 }, b: { ok: 0, f: 0.99 } }, () => 0.9)
    expect(r[0]).toEqual({ ok: true, fraccion: 0.2 })
    expect(r[1]).toEqual({ ok: false, fraccion: 0.96 })
    expect(r[2]).toEqual({ ok: false, fraccion: 0.6 })
  })
})

describe('niveles', () => {
  it('nombre corto: traducción entre paréntesis, sin aclaraciones y sin colas largas', () => {
    expect(nombreCorto('Describe cloud concepts (Conceptos de nube)')).toBe('Conceptos de nube')
    expect(nombreCorto('Pares que confundo (repaso)')).toBe('Pares que confundo')
    expect(nombreCorto('Delegación (lecciones 6-7)')).toBe('Delegación')
    expect(nombreCorto('Design data storage solutions')).toBe('Design data storage solutions')
    expect(nombreCorto('Crear la base para aplicaciones inteligentes: diseño, entornos, ALM y modelo de datos')).toBe(
      'Crear la base para aplicaciones inteligentes',
    )
  })

  it('sin niveles propios, cada dominio se parte en niveles de unas 10 preguntas', () => {
    const n = nivelesDe(curso([10, 25, 3, 14]))
    expect(n.map((x) => x.nombre)).toEqual([
      'Dominio 1',
      'Dominio 2 · 1/3',
      'Dominio 2 · 2/3',
      'Dominio 2 · 3/3',
      'Dominio 4',
      'Examen final',
    ])
    expect(n.map((x) => x.preguntas.length)).toEqual([10, 9, 9, 7, 14, 52])
    expect(n.map((x) => x.indice)).toEqual([0, 1, 2, 3, 4, 5])
    expect(n[0].etapas).toEqual(ETAPAS)
    expect(n.at(-1).final).toBe(true)
    expect(n.at(-1).etapas).toEqual(ETAPAS_FINAL)
    expect(new Set(n.slice(0, -1).map((x) => x.jefe.nombre)).size).toBe(5)
  })

  it('un curso muy corto no tiene examen final, y uno diminuto no tiene camino', () => {
    expect(nivelesDe(curso([5, 5])).map((x) => x.final)).toEqual([false, false])
    expect(nivelesDe(curso([2, 2, 2]))).toEqual([])
    expect(nivelesDe(null)).toEqual([])
  })

  it('con niveles propios: preguntas por marca, o las del dominio que no tengan marca', () => {
    const c = curso([8, 12], {
      arena: {
        niveles: [
          { id: 'uno', nombre: 'Uno', dominio: 'x-d1', jefe: { nombre: 'Jefe Uno', emoji: 'J', frase: 'f' }, briefing: { puntos: ['a'], verso: 'v' } },
          { id: 'dos', nombre: 'Dos', dominio: 'x-d2' },
          { id: 'tres', nombre: 'Tres', dominio: 'x-d2' },
          { id: 'vacio', nombre: 'Vacío' },
        ],
        jefeFinal: { nombre: 'El Jefazo', emoji: 'F', frase: 'fin' },
      },
    })
    for (const p of c.dominios[1].preguntas.slice(0, 5)) p.nivel = 'dos'
    const n = nivelesDe(c)
    expect(n.map((x) => x.id)).toEqual(['uno', 'dos', 'tres', 'final'])
    expect(n.map((x) => x.preguntas.length)).toEqual([8, 5, 7, 20])
    expect(n[0].jefe.nombre).toBe('Jefe Uno')
    expect(n[0].briefing.verso).toBe('v')
    expect(n[1].jefe.nombre).toBeTruthy()
    expect(n[3].jefe.nombre).toBe('El Jefazo')
  })

  it('el tiempo para responder va de 15 a 40 segundos según lo que hay que leer', () => {
    const corta = { pregunta: '¿Sí o no?', opciones: [{ texto: 'sí' }, { texto: 'no' }] }
    const media = { pregunta: Array(30).fill('palabra').join(' '), opciones: [{ texto: 'una dos tres cuatro cinco' }] }
    const larga = { pregunta: Array(200).fill('palabra').join(' '), opciones: [] }
    expect(limiteMs(corta)).toBe(15000)
    expect(limiteMs(media)).toBe(21000)
    expect(limiteMs(larga)).toBe(40000)
  })

  for (const { codigo, datos } of cursos) {
    it(`${codigo}: el camino real es coherente`, () => {
      const n = nivelesDe(datos)
      const total = datos.dominios.reduce((s, d) => s + (d.preguntas ?? []).length, 0)
      if (n.length === 0) {
        expect(total, 'sin camino solo si hay pocas preguntas').toBeLessThan(20)
        return
      }
      expect(new Set(n.map((x) => x.id)).size).toBe(n.length)
      for (const nivel of n) {
        expect(nivel.nombre, nivel.id).toBeTruthy()
        expect(nivel.jefe?.nombre, nivel.id).toBeTruthy()
        expect(nivel.jefe?.emoji, nivel.id).toBeTruthy()
        expect(nivel.preguntas.length, nivel.id).toBeGreaterThanOrEqual(4)
        expect(new Set(nivel.preguntas.map((p) => p.id)).size, nivel.id).toBe(nivel.preguntas.length)
        if (nivel.briefing) {
          expect(nivel.briefing.puntos.length, nivel.id).toBeGreaterThanOrEqual(2)
          expect(nivel.briefing.verso.split('\n').length, nivel.id).toBeGreaterThanOrEqual(2)
        }
      }
      // Ninguna pregunta se queda sin nivel si el curso define los suyos.
      if (datos.arena?.niveles) {
        const enCamino = new Set(n.filter((x) => !x.final).flatMap((x) => x.preguntas.map((p) => p.id)))
        const fuera = datos.dominios.flatMap((d) => d.preguntas ?? []).filter((p) => !enCamino.has(p.id))
        expect(fuera.map((p) => p.id)).toEqual([])
        for (const def of datos.arena.niveles) expect(n.some((x) => x.id === def.id), def.id).toBe(true)
      }
    })
  }
})

describe('qué preguntas entran en un duelo', () => {
  const niveles = nivelesDe(curso([10, 10, 10]))
  const base = { niveles, arena: arenaInicial(), ahora: AHORA, aleatorio: azarDe(3) }

  it('5 preguntas contra un rival, 7 contra el jefe y 10 contra el jefe final, sin repetir', () => {
    for (const [tipo, nivel, n] of [
      ['entreno', niveles[0], 5],
      ['rival', niveles[0], 5],
      ['jefe', niveles[1], 7],
      ['jefe', niveles[3], 10],
    ]) {
      const d = componerDuelo({ ...base, tipo, nivel })
      expect(d.preguntas, tipo).toHaveLength(n)
      expect(new Set(d.preguntas.map((p) => p.id)).size).toBe(n)
      expect(d.reserva).toBeTruthy()
      expect(d.preguntas.some((p) => p.id === d.reserva.id)).toBe(false)
    }
  })

  it('las preguntas de un nivel salen de ese nivel', () => {
    const d = componerDuelo({ ...base, tipo: 'rival', nivel: niveles[1] })
    for (const p of d.preguntas) expect(p.dominioId).toBe('x-d2')
  })

  it('primero las que nunca viste, luego las que fallaste la última vez', () => {
    const arena = arenaInicial()
    const ids = niveles[0].preguntas.map((p) => p.id)
    // Vistas y acertadas: 5. Vista y fallada: 1. Nunca vistas: 4.
    for (const id of ids.slice(0, 5)) arena.q[id] = { n: 1, a: 1, ok: 1, f: 0.5 }
    arena.q[ids[5]] = { n: 1, a: 0, ok: 0, f: 0.5 }
    const d = componerDuelo({ ...base, arena, tipo: 'rival', nivel: niveles[0] })
    const elegidas = d.preguntas.map((p) => p.id)
    for (const id of ids.slice(6)) expect(elegidas).toContain(id)
    expect(elegidas).toContain(ids[5])
  })

  it('el rival trae 1 repaso de niveles anteriores y el jefe 2; el entreno ninguno', () => {
    const leitner = {}
    for (const p of niveles[0].preguntas.slice(0, 4)) leitner[p.id] = calificar(undefined, p.id, 'mal', AYER)
    const arena = { ...arenaInicial(), nivel: 1 }
    const de = (tipo) => componerDuelo({ ...base, arena, leitner, tipo, nivel: niveles[1] })
    expect(de('rival').repasos).toHaveLength(1)
    expect(de('jefe').repasos).toHaveLength(2)
    expect(de('entreno').repasos).toHaveLength(0)
    const rival = de('rival')
    expect(rival.preguntas.filter((p) => p.dominioId === 'x-d1').map((p) => p.id)).toEqual(rival.repasos)
  })

  it('un nivel con pocas preguntas se completa con las de niveles anteriores', () => {
    const cortos = nivelesDe(curso([10, 4, 10]))
    const d = componerDuelo({ ...base, niveles: cortos, tipo: 'jefe', nivel: cortos[1] })
    expect(d.preguntas).toHaveLength(7)
    expect(d.preguntas.filter((p) => p.dominioId === 'x-d2')).toHaveLength(4)
    expect(d.preguntas.filter((p) => p.dominioId === 'x-d1')).toHaveLength(3)
  })

  it('vencidas y repasos de hoy: solo lo ya visto cuyo repaso toca', () => {
    const preguntas = niveles[0].preguntas
    const leitner = {
      [preguntas[0].id]: calificar(undefined, preguntas[0].id, 'mal', AYER),
      [preguntas[1].id]: calificar(undefined, preguntas[1].id, 'mal', AHORA),
      [preguntas[2].id]: calificar(calificar(undefined, preguntas[2].id, 'bien', AYER), preguntas[2].id, 'bien', AYER),
    }
    expect(vencidas(preguntas, leitner, AHORA).map((p) => p.id)).toEqual([preguntas[0].id, preguntas[1].id])
    expect(repasosDeHoy(preguntas, leitner, AHORA).map((p) => p.id)).toEqual([preguntas[0].id])
    expect(vencidas(preguntas, {}, AHORA)).toEqual([])
  })

  it('la defensa del día se arma con los repasos que tocan, de los niveles abiertos', () => {
    const leitner = {}
    for (const p of [...niveles[0].preguntas.slice(0, 6), ...niveles[2].preguntas.slice(0, 3)]) {
      leitner[p.id] = calificar(undefined, p.id, 'mal', AYER)
    }
    const arena = { ...arenaInicial(), nivel: 1, duelos: 4 }
    expect(alcance(niveles, arena)).toHaveLength(20)
    const d = componerDuelo({ ...base, arena, leitner, tipo: 'defensa' })
    expect(d.preguntas).toHaveLength(5)
    for (const p of d.preguntas) expect(p.dominioId).toBe('x-d1')
    expect(d.repasos).toHaveLength(5)
    const r = componerDuelo({ ...base, arena, leitner, tipo: 'rapida' })
    expect(r.preguntas).toHaveLength(5)
    expect(r.repasos).toHaveLength(3)
    for (const p of r.preguntas) expect(['x-d1', 'x-d2']).toContain(p.dominioId)
  })
})

describe('qué toca y contra quién', () => {
  const niveles = nivelesDe(curso([10, 10, 10]))

  it('se empieza por el entreno del primer nivel', () => {
    expect(siguienteAccion({ arena: arenaInicial(), niveles, ahora: AHORA })).toEqual({
      tipo: 'entreno',
      nivelIdx: 0,
      etapa: 0,
      enCamino: true,
    })
    expect(siguienteAccion({ arena: arenaInicial(), niveles: [], ahora: AHORA })).toBeNull()
  })

  it('con 5 repasos esperando toca la defensa: una vez al día y nunca en el primer duelo', () => {
    const leitner = {}
    for (const p of niveles[0].preguntas.slice(0, 5)) leitner[p.id] = calificar(undefined, p.id, 'mal', AYER)
    const arena = { ...arenaInicial(), duelos: 3, etapa: 2 }
    expect(siguienteAccion({ arena, niveles, leitner, ahora: AHORA }).tipo).toBe('defensa')
    expect(siguienteAccion({ arena: { ...arena, duelos: 0 }, niveles, leitner, ahora: AHORA }).tipo).toBe('rival')
    const hecha = { ...arena, hoy: { dia: hoyISO(AHORA), duelos: 1, victorias: 0, defensa: true } }
    expect(siguienteAccion({ arena: hecha, niveles, leitner, ahora: AHORA }).tipo).toBe('rival')
    const deAyer = { ...arena, hoy: { dia: hoyISO(AYER), duelos: 1, victorias: 0, defensa: true } }
    expect(siguienteAccion({ arena: deAyer, niveles, leitner, ahora: AHORA }).tipo).toBe('defensa')
  })

  it('con el camino terminado tocan partidas rápidas', () => {
    expect(siguienteAccion({ arena: { ...arenaInicial(), completado: true }, niveles, ahora: AHORA })).toEqual({
      tipo: 'rapida',
      enCamino: false,
    })
  })

  it('cada etapa tiene su rival, siempre el mismo', () => {
    const r1 = rivalDe('X-1', niveles[0], niveles.length, 1)
    const r2 = rivalDe('X-1', niveles[0], niveles.length, 2)
    expect(rivalDe('X-1', niveles[0], niveles.length, 1)).toEqual(r1)
    expect(r1.clase).toBe('bot')
    expect(r1.nombre).not.toBe(r2.nombre)
    expect(Math.abs(r1.rating - 720)).toBeLessThanOrEqual(10)
    expect(Math.abs(r2.rating - 745)).toBeLessThanOrEqual(10)
    expect(rivalDe('X-1', niveles[0], niveles.length, 0).clase).toBe('sparring')
    const jefe = rivalDe('X-1', niveles[0], niveles.length, 3)
    expect(jefe.clase).toBe('jefe')
    expect(jefe.nombre).toBe(niveles[0].jefe.nombre)
    expect(jefe.rating).toBe(780)
    // Otro curso reparte a los rivales en otro orden.
    const nombres = (codigo) => niveles.slice(0, 3).map((n) => rivalDe(codigo, n, niveles.length, 1).nombre)
    expect(nombres('X-1')).not.toEqual(nombres('Y-2'))
  })

  it('si hay más etapas que rivales, los nombres llevan número', () => {
    const muchos = nivelesDe(curso(Array(22).fill(10)))
    const nombres = muchos.flatMap((n) => n.etapas.map((t, e) => (t === 'rival' ? rivalDe('X-1', n, muchos.length, e).nombre : null)).filter(Boolean))
    expect(new Set(nombres).size).toBe(nombres.length)
    expect(nombres.some((n) => n.endsWith(' II'))).toBe(true)
  })

  it('la clasificación te incluye, marca al siguiente rival y tiene cinco de élite', () => {
    const arena = { ...arenaInicial(), nivel: 1, etapa: 1, rating: 905 }
    const tabla = clasificacion({ codigo: 'X-1', niveles, arena })
    expect(tabla.filter((x) => x.yo)).toHaveLength(1)
    expect(tabla.filter((x) => x.elite)).toHaveLength(5)
    expect(tabla.filter((x) => x.siguiente)).toHaveLength(1)
    expect(tabla.filter((x) => x.vencido)).toHaveLength(2)
    expect(tabla).toHaveLength(8 + 5 + 1)
    expect(tabla.map((x) => x.puesto)).toEqual(tabla.map((_, i) => i + 1))
    for (let i = 1; i < tabla.length; i++) expect(tabla[i - 1].rating).toBeGreaterThanOrEqual(tabla[i].rating)
    expect(new Set(tabla.map((x) => x.nombre)).size).toBe(tabla.length)
  })
})

describe('el duelo', () => {
  const niveles = nivelesDe(curso([10, 10, 10]))
  const preparar = (accion, arena = arenaInicial(), semillaAzar = 5) =>
    prepararDuelo({ accion, codigo: 'X-1', arena, niveles, ahora: AHORA, aleatorio: azarDe(semillaAzar) })

  it('un acierto pega entre 16 y 26; el combo suma 4 y la venganza 6', () => {
    expect(golpe(1)).toEqual({ dano: 16, etiquetas: [] })
    expect(golpe(0)).toEqual({ dano: 26, etiquetas: ['rapido'] })
    expect(golpe(0.4).etiquetas).toEqual(['rapido'])
    expect(golpe(0.5).etiquetas).toEqual([])
    expect(golpe(1, { combo: 3 })).toEqual({ dano: 20, etiquetas: ['combo'] })
    expect(golpe(1, { combo: 2 }).dano).toBe(16)
    expect(golpe(1, { venganza: true })).toEqual({ dano: 22, etiquetas: ['venganza'] })
  })

  it('preparar deja las opciones barajadas, con tiempo y con una sola correcta', () => {
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })
    expect(p.preguntas).toHaveLength(5)
    expect(p.puntua).toBe(true)
    expect(p.rival.clase).toBe('bot')
    expect(p.respuestasRival).toHaveLength(6)
    expect(p.vidaRival).toBe(VIDA)
    for (const q of p.preguntas) {
      expect(q.opciones).toHaveLength(4)
      expect(q.opciones.filter((o) => o.correcta)).toHaveLength(1)
      expect(q.limiteMs).toBeGreaterThanOrEqual(15000)
      expect(q.venganza).toBe(false)
    }
    expect(preparar({ tipo: 'entreno', nivelIdx: 0, etapa: 0, enCamino: true }).puntua).toBe(false)
    expect(preparar({ tipo: 'jefe', nivelIdx: 3, etapa: 2, enCamino: true }).vidaRival).toBe(VIDA_JEFE_FINAL)
    expect(preparar({ tipo: 'jefe', nivelIdx: 0, etapa: 3, enCamino: true }).respuestasRival).toEqual([])
  })

  it('una pregunta fallada la última vez vuelve marcada como venganza', () => {
    const arena = arenaInicial()
    for (const p of niveles[0].preguntas) arena.q[p.id] = { n: 1, a: 0, ok: 0, f: 0.5 }
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true }, arena)
    expect(p.preguntas.every((q) => q.venganza)).toBe(true)
  })

  it('la partida rápida y la defensa encuentran rival', () => {
    const arena = { ...arenaInicial(), nivel: 1, duelos: 3 }
    const rapida = preparar({ tipo: 'rapida' }, arena)
    expect(rapida.rival.clase).toBe('bot')
    expect(rapida.titulo).toBe('Partida rápida')
    expect(rapida.nivelIdx).toBeNull()
    const defensa = preparar({ tipo: 'defensa' }, arena)
    expect(defensa.rival.nombre).toBe('Tu fantasma')
    expect(defensa.rival.rating).toBe(arena.rating)
    expect(defensa.respuestasRival).toHaveLength(6)
    const tema = preparar({ tipo: 'tema', nivelIdx: 0 }, arena)
    expect(tema.titulo).toBe('Entrenar · Dominio 1')
    expect(tema.enCamino).toBe(false)
  })

  it('pega primero el que responde antes, y el que cae no devuelve el golpe', () => {
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })
    p.respuestasRival = p.respuestasRival.map(() => ({ ok: true, fraccion: 0.5 }))
    let d = iniciarDuelo(p)
    d = responder(d, { ok: true, fraccionUsada: 0.2 })
    expect(d.turnos[0].golpes.map((g) => g.de)).toEqual(['jugador', 'rival'])
    expect(d.vidaRival).toBe(VIDA - 24)
    expect(d.vidaJugador).toBe(VIDA - 21)
    d = responder(d, { ok: true, fraccionUsada: 0.9 })
    expect(d.turnos[1].golpes.map((g) => g.de)).toEqual(['rival', 'jugador'])
    // A punto de caer los dos: el más rápido gana y el otro no llega a pegar.
    const alLimite = { ...d, vidaJugador: 5, vidaRival: 5 }
    const fin = responder(alLimite, { ok: true, fraccionUsada: 0.1 })
    expect(fin.terminado).toBe(true)
    expect(fin.resultado).toBe('victoria')
    expect(fin.ko).toBe(true)
    expect(fin.vidaJugador).toBe(5)
    expect(fin.turnos.at(-1).golpes).toHaveLength(1)
  })

  it('si fallas, no pegas y se corta el combo', () => {
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })
    p.respuestasRival = p.respuestasRival.map(() => ({ ok: false, fraccion: 0.5 }))
    let d = iniciarDuelo(p)
    for (let i = 0; i < 3; i++) d = responder(d, { ok: true, fraccionUsada: 1 })
    expect(d.combo).toBe(3)
    expect(d.turnos[2].golpes[0].dano).toBe(20)
    d = responder(d, { ok: false, fraccionUsada: 1 })
    expect(d.combo).toBe(0)
    expect(d.mejorCombo).toBe(3)
    expect(d.turnos[3].golpes).toEqual([])
  })

  it('al terminar las preguntas gana quien conserva más vida', () => {
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })
    p.respuestasRival = p.respuestasRival.map((_, i) => ({ ok: i < 2, fraccion: 0.5 }))
    const d = jugar(p, (_, i) => i < 3, 0.5)
    expect(d.terminado).toBe(true)
    expect(d.ko).toBe(false)
    expect(d.resultado).toBe('victoria')
    expect(d.turnos).toHaveLength(5)
    const perdido = jugar(p, (_, i) => i < 1, 0.5)
    expect(perdido.resultado).toBe('derrota')
  })

  it('empate a vida: una pregunta de reserva lo decide', () => {
    const p = preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })
    p.respuestasRival = p.respuestasRival.map(() => ({ ok: false, fraccion: 0.5 }))
    let d = iniciarDuelo(p)
    for (let i = 0; i < 5; i++) d = responder(d, { ok: false, fraccionUsada: 1 })
    expect(d.terminado).toBe(false)
    expect(d.muerteSubita).toBe(true)
    expect(preguntaActual(d).id).toBe(p.reserva.id)
    const gana = responder(d, { ok: true, fraccionUsada: 0.5 })
    expect(gana.terminado).toBe(true)
    expect(gana.resultado).toBe('victoria')
    const sigue = responder(d, { ok: false, fraccionUsada: 1 })
    expect(sigue.resultado).toBe('empate')
    // Sin pregunta de reserva, el empate se queda en empate.
    let sinReserva = iniciarDuelo({ ...p, reserva: null })
    for (let i = 0; i < 5; i++) sinReserva = responder(sinReserva, { ok: false, fraccionUsada: 1 })
    expect(sinReserva.resultado).toBe('empate')
  })

  it('el jefe no responde: castiga cada fallo, y menos si dices "No sé"', () => {
    const p = preparar({ tipo: 'jefe', nivelIdx: 0, etapa: 3, enCamino: true })
    let d = iniciarDuelo(p)
    d = responder(d, { ok: false, fraccionUsada: 0.5 })
    expect(d.vidaJugador).toBe(VIDA - CASTIGO_JEFE)
    d = responder(d, { ok: false, fraccionUsada: 0.5, noSe: true })
    expect(d.vidaJugador).toBe(VIDA - CASTIGO_JEFE - CASTIGO_JEFE_NO_SE)
    expect(d.turnos[1].noSe).toBe(true)
    d = responder(d, { ok: true, fraccionUsada: 0.5 })
    expect(d.vidaJugador).toBe(VIDA - CASTIGO_JEFE - CASTIGO_JEFE_NO_SE)
    expect(d.vidaRival).toBeLessThan(VIDA)
  })

  it('tres fallos contra el jefe y estás fuera', () => {
    const p = preparar({ tipo: 'jefe', nivelIdx: 0, etapa: 3, enCamino: true })
    const d = jugar(p, () => false)
    expect(d.resultado).toBe('derrota')
    expect(d.ko).toBe(true)
    expect(d.turnos).toHaveLength(3)
  })

  it('estrellas contra el jefe: 3 sin fallos, 2 con uno, 1 con dos', () => {
    const p = preparar({ tipo: 'jefe', nivelIdx: 0, etapa: 3, enCamino: true })
    expect(resumenDuelo(jugar(p, () => true)).estrellas).toBe(3)
    expect(resumenDuelo(jugar(p, (_, i) => i !== 0)).estrellas).toBe(2)
    expect(resumenDuelo(jugar(p, (_, i) => i > 1)).estrellas).toBe(1)
    const perdido = jugar(p, () => false)
    expect(resumenDuelo(perdido).estrellas).toBe(0)
  })

  it('el entreno se juega entero pase lo que pase y siempre termina bien', () => {
    const p = preparar({ tipo: 'entreno', nivelIdx: 0, etapa: 0, enCamino: true })
    const d = jugar(p, () => false)
    expect(d.turnos).toHaveLength(5)
    expect(d.resultado).toBe('victoria')
    expect(d.vidaJugador).toBe(VIDA)
    const r = resumenDuelo(jugar(p, () => true))
    expect(r.estrellas).toBe(3)
    expect(r.perfecto).toBe(true)
    expect(r.aciertos).toBe(5)
    expect(r.mejorCombo).toBe(5)
    expect(resumenDuelo(jugar(p, (_, i) => i < 4)).estrellas).toBe(2)
  })

  it('abandonar un duelo cuenta como derrota; el entreno queda sin resultado', () => {
    const rival = abandonar(iniciarDuelo(preparar({ tipo: 'rival', nivelIdx: 0, etapa: 1, enCamino: true })))
    expect(rival.terminado).toBe(true)
    expect(rival.resultado).toBe('derrota')
    expect(rival.abandono).toBe(true)
    const entreno = abandonar(iniciarDuelo(preparar({ tipo: 'entreno', nivelIdx: 0, etapa: 0, enCamino: true })))
    expect(entreno.resultado).toBeNull()
    expect(preguntaActual(rival)).toBeNull()
    expect(responder(rival, { ok: true, fraccionUsada: 0.1 })).toBe(rival)
  })
})

describe('lo que se guarda', () => {
  const datos = curso([10, 10, 10])
  const niveles = nivelesDe(datos)
  const nuevo = () => estadoInicial()
  const duelo = (estado, accion, acierta, ahora = AHORA) => {
    const arena = arenaDe(estado, 'X-1')
    const leitner = estado.examenes['X-1']?.leitner ?? {}
    const p = prepararDuelo({ accion, codigo: 'X-1', arena, niveles, leitner, ahora, aleatorio: azarDe(11) })
    // El rival nunca acierta: el resultado depende solo de `acierta`.
    p.respuestasRival = p.respuestasRival.map(() => ({ ok: false, fraccion: 0.5 }))
    let d = iniciarDuelo(p)
    let i = 0
    while (!d.terminado) {
      const q = preguntaActual(d)
      const ok = acierta(q, i++)
      d = responder(d, { ok, fraccionUsada: 0.3 })
      registrarRespuesta(estado, 'X-1', q.id, ok, 0.3, ahora)
    }
    return cerrarDuelo(estado, p, d, niveles, ahora)
  }
  const camino = (estado) => siguienteAccion({ arena: arenaDe(estado, 'X-1'), niveles, leitner: {}, ahora: AHORA })

  it('cada respuesta cuenta para el repaso, el XP, la racha y el registro', () => {
    const e = nuevo()
    registrarRespuesta(e, 'X-1', 'x-d1-q01', true, 0.25, AHORA)
    registrarRespuesta(e, 'X-1', 'x-d1-q02', false, 2, AHORA)
    expect(e.examenes['X-1'].xp).toBe(25)
    expect(e.examenes['X-1'].leitner['x-d1-q01'].box).toBe(2)
    expect(e.examenes['X-1'].leitner['x-d1-q02']).toMatchObject({ box: 1, lapses: 1 })
    expect(e.racha).toEqual({ dias: 1, ultimoDia: hoyISO(AHORA) })
    expect(e.arena['X-1'].q['x-d1-q01']).toEqual({ n: 1, a: 1, ok: 1, f: 0.25 })
    expect(e.arena['X-1'].q['x-d1-q02']).toEqual({ n: 1, a: 0, ok: 0, f: 1 })
    expect(e.arena['X-1'].ultimas).toEqual([1, 0])
    expect(punteriaReciente(e.arena['X-1'])).toBe(50)
    expect(punteriaReciente(arenaInicial())).toBeNull()
  })

  it('acertar otra vez el mismo día no vuelve a subir la caja del repaso', () => {
    const e = nuevo()
    registrarRespuesta(e, 'X-1', 'x-d1-q01', true, 0.3, AHORA)
    const caja = e.examenes['X-1'].leitner['x-d1-q01'].box
    registrarRespuesta(e, 'X-1', 'x-d1-q01', true, 0.3, AHORA)
    registrarRespuesta(e, 'X-1', 'x-d1-q01', true, 0.3, AHORA)
    expect(e.examenes['X-1'].leitner['x-d1-q01'].box).toBe(caja)
    expect(e.arena['X-1'].q['x-d1-q01'].n).toBe(3)
    // Un fallo sí la devuelve a la caja 1, sea cuando sea.
    registrarRespuesta(e, 'X-1', 'x-d1-q01', false, 0.3, AHORA)
    expect(e.examenes['X-1'].leitner['x-d1-q01'].box).toBe(1)
  })

  it('el entreno no mueve el rating y abre la siguiente etapa', () => {
    const e = nuevo()
    const informe = duelo(e, camino(e), () => false)
    expect(informe.puntua).toBe(false)
    expect(informe.delta).toBe(0)
    const a = e.arena['X-1']
    expect(a.rating).toBe(RATING_INICIAL)
    expect(a.duelos).toBe(0)
    expect(a.etapa).toBe(1)
    expect(a.hoy).toEqual({ dia: hoyISO(AHORA), duelos: 1, victorias: 0, defensa: false })
    expect(camino(e)).toMatchObject({ tipo: 'rival', nivelIdx: 0, etapa: 1 })
  })

  it('ganar al rival sube el rating y avanza; perder baja y no avanza', () => {
    const e = nuevo()
    duelo(e, camino(e), () => true)
    const gana = duelo(e, camino(e), () => true)
    expect(gana.resultado).toBe('victoria')
    expect(gana.delta).toBeGreaterThan(0)
    expect(gana.ratingDespues).toBe(RATING_INICIAL + gana.delta)
    expect(e.arena['X-1']).toMatchObject({ etapa: 2, duelos: 1, victorias: 1, racha: 1 })
    expect(e.arena['X-1'].historial).toEqual([{ d: hoyISO(AHORA), r: gana.ratingDespues }])
    const pierde = duelo(e, camino(e), () => false)
    expect(pierde.resultado).toBe('empate')
    const pierdeDeVerdad = (() => {
      const arena = arenaDe(e, 'X-1')
      const p = prepararDuelo({ accion: camino(e), codigo: 'X-1', arena, niveles, ahora: AHORA, aleatorio: azarDe(2) })
      p.respuestasRival = p.respuestasRival.map(() => ({ ok: true, fraccion: 0.2 }))
      let d = iniciarDuelo(p)
      while (!d.terminado) d = responder(d, { ok: false, fraccionUsada: 0.9 })
      return cerrarDuelo(e, p, d, niveles, AHORA)
    })()
    expect(pierdeDeVerdad.resultado).toBe('derrota')
    expect(pierdeDeVerdad.delta).toBeLessThan(0)
    expect(e.arena['X-1']).toMatchObject({ etapa: 2, derrotas: 1, empates: 1, racha: 0, derrotasSeguidas: 1 })
  })

  it('vencer al jefe supera el nivel, guarda las estrellas y abre el siguiente', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), etapa: 3 } }
    const informe = duelo(e, camino(e), (_, i) => i !== 0)
    expect(informe.resultado).toBe('victoria')
    expect(informe.nivelSuperado.id).toBe(niveles[0].id)
    expect(informe.desbloqueado.id).toBe(niveles[1].id)
    expect(informe.estrellas).toBe(2)
    const a = e.arena['X-1']
    expect(a).toMatchObject({ nivel: 1, etapa: 0, completado: false })
    expect(a.superados[niveles[0].id]).toEqual({ dia: hoyISO(AHORA), estrellas: 2 })
    expect(trofeos(a)).toEqual({ trofeos: 1, estrellas: 2 })
  })

  it('la revancha con un jefe vencido solo puede mejorar las estrellas', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: 1, etapa: 2, superados: { [niveles[0].id]: { dia: '2026-12-20', estrellas: 1 } } } }
    const accion = { tipo: 'jefe', nivelIdx: 0, etapa: 3, enCamino: false, revancha: true }
    const mejor = duelo(e, accion, () => true)
    expect(mejor.mejoraEstrellas).toBe(true)
    expect(mejor.nivelSuperado).toBeNull()
    expect(e.arena['X-1'].superados[niveles[0].id]).toEqual({ dia: '2026-12-20', estrellas: 3 })
    expect(e.arena['X-1']).toMatchObject({ nivel: 1, etapa: 2 })
    const peor = duelo(e, accion, (_, i) => i > 1)
    expect(peor.mejoraEstrellas).toBe(false)
    expect(e.arena['X-1'].superados[niveles[0].id].estrellas).toBe(3)
  })

  it('vencer al último jefe completa el camino', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: niveles.length - 1, etapa: 2 } }
    const informe = duelo(e, camino(e), () => true)
    expect(informe.caminoCompletado).toBe(true)
    expect(informe.desbloqueado).toBeNull()
    expect(e.arena['X-1'].completado).toBe(true)
    expect(camino(e)).toEqual({ tipo: 'rapida', enCamino: false })
  })

  it('tras dos derrotas seguidas, la tercera no quita rating (escudo)', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), etapa: 1, rating: 860, mejorRating: 860 } }
    const perder = () => {
      const arena = arenaDe(e, 'X-1')
      const p = prepararDuelo({ accion: camino(e), codigo: 'X-1', arena, niveles, ahora: AHORA, aleatorio: azarDe(4) })
      p.respuestasRival = p.respuestasRival.map(() => ({ ok: true, fraccion: 0.2 }))
      let d = iniciarDuelo(p)
      while (!d.terminado) d = responder(d, { ok: false, fraccionUsada: 0.9 })
      return cerrarDuelo(e, p, d, niveles, AHORA)
    }
    const uno = perder()
    const dos = perder()
    const tres = perder()
    expect(uno.escudo).toBe(false)
    expect(uno.delta).toBeLessThan(0)
    expect(dos.delta).toBeLessThan(0)
    expect(tres.escudo).toBe(true)
    expect(tres.delta).toBe(0)
    expect(e.arena['X-1'].derrotasSeguidas).toBe(3)
  })

  it('la meta del día se cumple a la tercera victoria y se reinicia al día siguiente', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: 2, etapa: 1 } }
    const rapida = { tipo: 'rapida' }
    const r1 = duelo(e, rapida, () => true)
    const r2 = duelo(e, rapida, () => true)
    const r3 = duelo(e, rapida, () => true)
    const r4 = duelo(e, rapida, () => true)
    expect([r1, r2, r3, r4].map((r) => r.metaCumplida)).toEqual([false, false, true, false])
    expect(r3).toMatchObject({ metaAntes: 2, metaDespues: 3 })
    expect(e.arena['X-1'].hoy).toMatchObject({ duelos: 4, victorias: 4 })
    const manana = new Date(2026, 11, 23, 8, 0)
    expect(hoyDe(e.arena['X-1'], hoyISO(manana))).toEqual({ dia: hoyISO(manana), duelos: 0, victorias: 0, defensa: false })
    const r5 = duelo(e, rapida, () => true, manana)
    expect(r5).toMatchObject({ metaAntes: 0, metaDespues: 1 })
  })

  it('la defensa del día queda marcada como hecha', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: 1, duelos: 2 } }
    duelo(e, { tipo: 'defensa' }, () => true)
    expect(e.arena['X-1'].hoy.defensa).toBe(true)
  })

  it('ganar adelanta puestos en la clasificación', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: 2, etapa: 1 } }
    const informe = duelo(e, { tipo: 'rapida' }, () => true)
    expect(informe.participantes).toBe(8 + 5 + 1)
    expect(informe.puestoDespues).toBeLessThanOrEqual(informe.puestoAntes)
    for (const r of informe.adelantados) {
      expect(r.rating).toBeGreaterThan(informe.ratingAntes)
      expect(r.rating).toBeLessThanOrEqual(informe.ratingDespues)
    }
  })

  it('subir de división se anuncia como ascenso', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), nivel: 2, etapa: 1, rating: 848, mejorRating: 848 } }
    const informe = duelo(e, { tipo: 'rapida' }, () => true)
    expect(informe.ligaAntes.etiqueta).toBe('Bronce II')
    expect(informe.ligaDespues.etiqueta).toBe('Bronce I')
    expect(informe.ascenso).toBe(true)
  })

  it('un entreno abandonado no se cierra ni avanza', () => {
    const e = nuevo()
    const arena = arenaDe(e, 'X-1')
    const p = prepararDuelo({ accion: camino(e), codigo: 'X-1', arena, niveles, ahora: AHORA, aleatorio: azarDe(1) })
    expect(cerrarDuelo(e, p, abandonar(iniciarDuelo(p)), niveles, AHORA)).toBeNull()
    expect(cerrarDuelo(e, p, iniciarDuelo(p), niveles, AHORA)).toBeNull()
    expect(e.arena).toEqual({})
  })

  it('un estado guardado con basura no rompe nada', () => {
    const sucio = {
      arena: {
        'X-1': { rating: 'mil', nivel: -3, etapa: 99, q: null, ultimas: [1, 'x', 0, 7], historial: [{ d: 1 }, { d: '2026-12-01', r: 810 }], hoy: 'ayer', superados: [1] },
        'Y-2': 'nada',
      },
    }
    const a = arenaDe(sucio, 'X-1')
    expect(a).toMatchObject({ rating: RATING_INICIAL, mejorRating: RATING_INICIAL, nivel: 0, etapa: 99, q: {}, superados: {} })
    expect(a.ultimas).toEqual([1, 0])
    expect(a.historial).toEqual([{ d: '2026-12-01', r: 810 }])
    expect(a.hoy).toEqual({ dia: null, duelos: 0, victorias: 0, defensa: false })
    expect(ajustarCamino(a, niveles)).toMatchObject({ nivel: 0, etapa: 3 })
    expect(arenaDe(sucio, 'Y-2')).toEqual(arenaInicial())
    expect(arenaDe(null, 'X-1')).toEqual(arenaInicial())
    expect(siguienteAccion({ arena: a, niveles, ahora: AHORA })).toMatchObject({ tipo: 'jefe', nivelIdx: 0, etapa: 3 })
  })

  it('el progreso guardado conserva la Arena y descarta lo que no es un objeto', () => {
    const e = nuevo()
    e.arena = { 'X-1': { ...arenaInicial(), rating: 912 }, roto: 5 }
    const m = migrar(JSON.parse(JSON.stringify(e)))
    expect(m.arena['X-1'].rating).toBe(912)
    expect(m.arena.roto).toBeUndefined()
    expect(migrar({ ...nuevo(), arena: 'x' }).arena).toEqual({})
    expect(estadoInicial().arena).toEqual({})
  })
})

describe('una temporada entera', () => {
  // Un jugador que acierta el 80 % recorre el camino de cada curso real hasta
  // el final: nada se queda colgado y los números se mantienen en su sitio.
  for (const { codigo, datos } of cursos) {
    const niveles = nivelesDe(datos)
    if (niveles.length === 0) continue
    it(`${codigo}: el camino se puede completar`, () => {
      const estado = estadoInicial()
      const azar = azarDe(semilla(`temporada|${codigo}`))
      let ahora = new Date(2026, 11, 22, 8, 0)
      let partidas = 0
      while (!arenaDe(estado, codigo).completado) {
        if (++partidas > 2000) throw new Error('el camino no se termina')
        if (partidas % 6 === 0) ahora = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, 8, 0)
        const arena = arenaDe(estado, codigo)
        const leitner = estado.examenes[codigo]?.leitner ?? {}
        const accion = siguienteAccion({ arena, niveles, leitner, ahora })
        const p = prepararDuelo({ accion, codigo, arena, niveles, leitner, ahora, aleatorio: azar })
        expect(p.preguntas.length, `${accion.tipo}`).toBeGreaterThanOrEqual(Math.min(5, niveles[0].preguntas.length))
        let d = iniciarDuelo(p)
        while (!d.terminado) {
          const q = preguntaActual(d)
          expect(q.opciones.filter((o) => o.correcta), q.id).toHaveLength(1)
          const ok = azar() < 0.8
          const f = 0.2 + azar() * 0.5
          d = responder(d, { ok, fraccionUsada: f, noSe: !ok && azar() < 0.5 })
          registrarRespuesta(estado, codigo, q.id, ok, f, ahora)
        }
        const informe = cerrarDuelo(estado, p, d, niveles, ahora)
        expect(informe.ratingDespues).toBeGreaterThanOrEqual(PISO_BRONCE)
      }
      const fin = arenaDe(estado, codigo)
      expect(Object.keys(fin.superados)).toHaveLength(niveles.length)
      expect(fin.rating).toBeGreaterThan(RATING_INICIAL)
      expect(fin.mejorRating).toBeGreaterThanOrEqual(fin.rating)
      expect(fin.victorias + fin.derrotas + fin.empates).toBe(fin.duelos)
      expect(fin.ultimas.length).toBeLessThanOrEqual(50)
      expect(fin.historial.length).toBeLessThanOrEqual(120)
      // El estado sigue siendo un progreso válido después de guardarlo y leerlo.
      const leido = migrar(JSON.parse(JSON.stringify(estado)))
      expect(arenaDe(leido, codigo)).toEqual(fin)
    })
  }
})
