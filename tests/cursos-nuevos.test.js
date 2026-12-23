import { describe, it, expect } from 'vitest'
import indice from '../src/content/index.json'
import sc300 from '../src/content/sc-300.json'
import ab410 from '../src/content/ab-410.json'
import aif from '../src/content/ai-fluency.json'
import aprender from '../src/content/aprender.json'
import dockerK8s from '../src/content/docker-k8s.json'
import claude from '../src/content/claude.json'
import { validarExamen } from '../src/lib/contenido.js'
import { evaluarExplicacion, leccionDe, misionDelDia, siguienteDominio, normalizar } from '../src/lib/aprendizaje.js'
import { estadoInicial } from '../src/lib/storage.js'

const cursos = { 'sc-300.json': sc300, 'ab-410.json': ab410, 'ai-fluency.json': aif, 'aprender.json': aprender, 'docker-k8s.json': dockerK8s, 'claude.json': claude }

describe('cursos nuevos', () => {
  for (const [archivo, curso] of Object.entries(cursos)) {
    describe(archivo, () => {
      it('pasa el validador de la app', () => {
        expect(validarExamen(curso, archivo)).toEqual([])
      })
      it('cada dominio trae lección completa', () => {
        for (const d of curso.dominios) {
          const l = d.leccion
          expect(l, d.id).toBeTruthy()
          expect(l.resumen.length, d.id).toBeGreaterThan(80)
          expect(l.explicaloTu, d.id).toBeTruthy()
          expect(l.claves.length, d.id).toBeGreaterThanOrEqual(3)
        }
      })
      it('cada pregunta tiene una sola correcta y "por qué" en todas las opciones', () => {
        for (const d of curso.dominios) {
          for (const p of d.preguntas) {
            expect(p.opciones.filter((o) => o.correcta).length, p.id).toBe(1)
            for (const o of p.opciones) expect(o.explicacion?.length, p.id).toBeGreaterThan(5)
          }
        }
      })
      it('está declarado en index.json', () => {
        expect(indice.examenes.some((e) => e.archivo === archivo && e.codigo === curso.examen)).toBe(true)
      })
    })
  }

  it('ids únicos entre todos los cursos nuevos', () => {
    const ids = []
    for (const c of Object.values(cursos))
      for (const d of c.dominios) for (const k of ['flashcards', 'preguntas', 'escenarios']) for (const x of d[k] || []) ids.push(x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('AI-FLUENCY: pares que confundo', () => {
  const pares = aif.dominios[0]
  it('va el primero, para que la Misión de hoy lo proponga antes que el resto', () => {
    expect(pares.id).toBe('aif-d7')
    expect(siguienteDominio(aif, estadoInicial(), 'AI-FLUENCY').id).toBe('aif-d7')
  })
  it('da para un tema entero: 2 de calentamiento y 5 de quiz sin repetir', () => {
    expect(pares.preguntas.length).toBeGreaterThanOrEqual(7)
    expect(pares.flashcards.length).toBeGreaterThanOrEqual(10)
  })
  it('cada pregunta enfrenta la etiqueta buena con tres vecinas, todas con su porqué', () => {
    for (const p of pares.preguntas) {
      expect(p.opciones.length, p.id).toBe(4)
      const textos = p.opciones.map((o) => o.texto)
      expect(new Set(textos).size, p.id).toBe(4)
      for (const o of p.opciones.filter((x) => !x.correcta)) expect(o.explicacion.length, p.id).toBeGreaterThan(20)
      expect(p.ejemplo.length, p.id).toBeGreaterThan(20)
    }
  })
  it('la explicación con tus palabras reconoce las cinco ideas aunque las digas a tu manera', () => {
    const r = evaluarExplicacion(
      'La de creacion va antes, la transparencia es contarlo y la implementacion es al entregar. La ventana olvida el chat y el corte es lo nuevo.',
      pares.leccion.claves,
    )
    expect(r.faltan).toEqual([])
  })
})

describe('aprendizaje', () => {
  it('evalúa la explicación sin exigir tildes', () => {
    const r = evaluarExplicacion('La Autenticación prueba quién eres; la autorizacion decide acceso', ['autentic', 'autoriz', 'mfa'])
    expect(r.encontradas).toEqual(['autentic', 'autoriz'])
    expect(r.faltan).toEqual(['mfa'])
    expect(normalizar('Ácción')).toBe('accion')
    const r2 = evaluarExplicacion('las licencias se asignan por grupo dinámico a cada usuario', ['licencia por grupo', 'por usuario', 'usage location'])
    expect(r2.encontradas).toEqual(['licencia por grupo', 'por usuario'])
  })
  it('construye una lección de respaldo para cursos antiguos', () => {
    const l = leccionDe({ dominio: 'X', subtemas: ['a'], flashcards: [{ concepto: 'c', explicacion: 'e' }] })
    expect(l.puntos).toEqual(['c: e'])
  })
  it('la misión del día propone aprender el primer dominio si no hay repaso', () => {
    const e = estadoInicial()
    const cursosCargados = [{ meta: { codigo: 'SC-300' }, datos: sc300 }]
    const m = misionDelDia(e, cursosCargados, 'SC-300')
    expect(m.tipo).toBe('aprender')
    expect(m.dominioId).toBe(sc300.dominios[0].id)
  })
  it('la misión prioriza el repaso vencido', () => {
    const e = estadoInicial()
    const id = sc300.dominios[0].preguntas[0].id
    e.examenes['SC-300'] = { xp: 0, leitner: { [id]: { itemId: id, box: 1, nextReview: '2000-01-01' } } }
    const m = misionDelDia(e, [{ meta: { codigo: 'SC-300' }, datos: sc300 }], 'SC-300')
    expect(m.tipo).toBe('repaso')
  })
  it('salta dominios ya aprendidos', () => {
    const e = estadoInicial()
    e.aprendizaje['SC-300'] = { [sc300.dominios[0].id]: { estado: 'aprendido' } }
    expect(siguienteDominio(sc300, e, 'SC-300').id).toBe(sc300.dominios[1].id)
  })
})
