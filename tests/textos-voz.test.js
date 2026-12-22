import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { construirLista, leerCursos, RUTA_TEXTOS } from '../herramientas/voz/lista.mjs'
import { LETRAS, conHuella, frasesFijas, guionDeReel, opcionesDeReel, textosDeCurso } from '../src/lib/textosVoz.js'
import { reunirPreguntas } from '../src/lib/rafaga.js'
import { FRASES, huella } from '../src/lib/voz.js'

const guardada = JSON.parse(readFileSync(RUTA_TEXTOS, 'utf8'))
const actual = construirLista()

describe('lista de textos para grabar con la voz clonada', () => {
  it('textos.json está al día con el contenido (si falla: npx vite-node herramientas/voz/exportar-textos.mjs)', () => {
    expect(guardada).toEqual(actual)
  })

  it('empieza por las frases fijas y sigue por los exámenes que Diego presenta antes', () => {
    const nombres = actual.grupos.map((g) => g.nombre)
    expect(nombres.slice(0, 3)).toEqual(['frases', 'SC-300', 'AZ-104'])
    expect(actual.grupos[0].textos.map((x) => x.t)).toEqual(frasesFijas())
  })

  it('cada texto lleva la huella con la que la app busca su clip', () => {
    for (const g of actual.grupos) {
      for (const { h, t } of g.textos) {
        expect(h).toMatch(/^[0-9a-f]{16}$/)
        expect(h).toBe(huella(t))
      }
    }
  })

  it('no repite un mismo texto en dos grupos', () => {
    const vistas = new Set()
    for (const g of actual.grupos) {
      for (const { h } of g.textos) {
        expect(vistas.has(h)).toBe(false)
        vistas.add(h)
      }
    }
    expect(vistas.size).toBeGreaterThan(3000)
  })

  it('no repite textos y se salta los vacíos', () => {
    expect(conHuella(['  Hola   mundo ', 'Hola mundo', '', null])).toEqual([{ h: huella('Hola mundo'), t: 'Hola mundo' }])
  })
})

// La voz clonada cambia de timbre en los clips de una sola palabra: una letra,
// un "¡Correcto!". Por eso el Reel no dice nunca una palabra suelta: la letra va
// en la frase de su opción y el veredicto en la frase de la respuesta.
describe('el guion del Reel: lo que la voz dice de cada pregunta', () => {
  const pregunta = {
    id: 'p1',
    pregunta: '¿Qué pide MFA?',
    opciones: [{ texto: 'Dos factores', correcta: true }, { texto: 'Un rol' }, { texto: 'Una licencia' }, { texto: 'Un grupo' }],
  }

  it('enseña la buena y dos de las otras, cada una con su letra en la misma frase', () => {
    const g = guionDeReel(pregunta)
    expect(LETRAS).toEqual(['A', 'B', 'C'])
    expect(g.pregunta).toBe('¿Qué pide MFA?')
    expect(g.opciones).toHaveLength(3)
    expect(new Set(g.opciones).size).toBe(3)
    expect(g.opciones.filter((o) => o.correcta)).toHaveLength(1)
    for (const o of g.opciones) expect(pregunta.opciones).toContain(o)
    expect(g.leidas).toEqual(g.opciones.map((o, i) => `${'ABC'[i]}, ${o.texto}`))
    expect(opcionesDeReel(pregunta)).toEqual(g.opciones)
  })

  it('el veredicto suena en la misma frase que la respuesta', () => {
    const g = guionDeReel(pregunta)
    expect(g.fallo).toBe('La respuesta es: Dos factores')
    expect(FRASES.acierto.map((f) => `${f} Dos factores`)).toContain(g.acierto)
    // Las frases sueltas ya no se graban: solo la de prueba de Ajustes.
    expect(frasesFijas()).toEqual([FRASES.prueba])
    const grabados = new Set(actual.grupos.flatMap((grupo) => grupo.textos.map((x) => x.t)))
    for (const suelta of [...FRASES.acierto, FRASES.fallo, ...LETRAS]) expect(grabados.has(suelta), suelta).toBe(false)
  })

  it('el reparto sale del id y no cambia de una vez a otra (cambiarlo deja sin clip a lo ya grabado)', () => {
    expect(guionDeReel(pregunta)).toEqual(guionDeReel(structuredClone(pregunta)))
    expect(guionDeReel(pregunta).leidas).toEqual(['A, Dos factores', 'B, Una licencia', 'C, Un grupo'])
    expect(guionDeReel(pregunta).acierto).toBe('¡Eso es! Dos factores')
    expect(guionDeReel({ ...pregunta, id: 'p2' }).leidas).toEqual(['A, Un rol', 'B, Un grupo', 'C, Dos factores'])
    expect(guionDeReel({ ...pregunta, id: 'p2' }).acierto).toBe('¡Bien visto! Dos factores')
    expect(guionDeReel({ ...pregunta, id: 'sc300-d1-q01' }).leidas).toEqual(['A, Dos factores', 'B, Un grupo', 'C, Una licencia'])
    expect(guionDeReel({ ...pregunta, id: 'sc300-d1-q01' }).acierto).toBe('¡Correcto! Dos factores')
  })

  it('con menos opciones enseña las que hay, y sin respuesta buena no inventa veredicto', () => {
    const dos = { id: 'p2', pregunta: '¿Sí o no?', opciones: [{ texto: 'Sí', correcta: true }, { texto: 'No' }] }
    expect(guionDeReel(dos).opciones).toHaveLength(2)
    expect(guionDeReel(dos).leidas.map((t) => t.slice(0, 3)).sort()).toEqual(['A, ', 'B, '])
    const sinBuena = { id: 'p3', pregunta: 'Rara', opciones: [{ texto: 'Uno' }, { texto: 'Dos' }, { texto: 'Tres' }, { texto: 'Cuatro' }] }
    expect(guionDeReel(sinBuena).opciones).toHaveLength(3)
    expect(guionDeReel(sinBuena).acierto).toBeNull()
    expect(guionDeReel(sinBuena).fallo).toBeNull()
    expect(guionDeReel({ id: 'p4', pregunta: 'Vacía' })).toEqual({ opciones: [], pregunta: 'Vacía', leidas: [], acierto: null, fallo: null })
    expect(guionDeReel(undefined)).toEqual({ opciones: [], pregunta: '', leidas: [], acierto: null, fallo: null })
  })

  it('de cada pregunta se graban la pregunta, sus opciones con letra y las dos frases de la respuesta, tras los versos', () => {
    const otra = { id: 'p2', pregunta: '¿Y PIM?', opciones: [{ texto: 'Un rol a tiempo', correcta: true }, { texto: 'Un grupo' }] }
    const examen = {
      arena: { niveles: [{ briefing: { verso: 'Uno\nDos' } }, { briefing: {} }] },
      dominios: [
        { id: 'd1', dominio: 'Uno', preguntas: [pregunta] },
        { id: 'd2', dominio: 'Dos', preguntas: [otra] },
      ],
    }
    const [g1, g2] = [guionDeReel(pregunta), guionDeReel(otra)]
    expect(textosDeCurso(examen)).toEqual([
      'Uno\nDos',
      '¿Qué pide MFA?', ...g1.leidas, g1.acierto, g1.fallo,
      '¿Y PIM?', ...g2.leidas, g2.acierto, g2.fallo,
    ])
    expect(textosDeCurso(examen)).toHaveLength(1 + 6 + 5)
  })

  it('en los cursos de verdad la buena cae más o menos igual en A, B y C, y los tres aplausos se usan', () => {
    const puestos = [0, 0, 0]
    const aplausos = new Map()
    let total = 0
    for (const { datos } of leerCursos()) {
      for (const p of reunirPreguntas(datos)) {
        const g = guionDeReel(p)
        expect(g.opciones.filter((o) => o.correcta), p.id).toHaveLength(1)
        expect(g.opciones.length, p.id).toBe(Math.min(3, p.opciones.length))
        puestos[g.opciones.findIndex((o) => o.correcta)] += 1
        const aplauso = FRASES.acierto.find((f) => g.acierto.startsWith(`${f} `))
        aplausos.set(aplauso, (aplausos.get(aplauso) ?? 0) + 1)
        total += 1
      }
    }
    expect(total).toBeGreaterThan(800)
    for (const n of puestos) {
      expect(n / total).toBeGreaterThan(0.28)
      expect(n / total).toBeLessThan(0.39)
    }
    expect([...aplausos.keys()].sort()).toEqual([...FRASES.acierto].sort())
    for (const n of aplausos.values()) expect(n / total).toBeGreaterThan(0.25)
  })
})
