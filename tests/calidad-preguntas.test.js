// Que la respuesta correcta no se delate por la forma, y que el texto no traiga
// giros de España. Salió de la revisión general del 21.12.2026: en AI-FLUENCY la
// buena era la más larga en 97 de 104 preguntas y la única con punto final en 82.
import { describe, it, expect } from 'vitest'
import indice from '../src/content/index.json'

const modulos = import.meta.glob('../src/content/*.json', { eager: true })
const cursos = indice.examenes.map((e) => ({
  codigo: e.codigo,
  datos: modulos[`../src/content/${e.archivo}`].default ?? modulos[`../src/content/${e.archivo}`],
}))
const preguntasDe = (curso) => curso.dominios.flatMap((d) => d.preguntas ?? [])
const acabaEnPunto = (t) => t.trim().endsWith('.')

describe('las opciones no delatan la respuesta', () => {
  it('hay cursos que comprobar', () => {
    expect(cursos.length).toBeGreaterThanOrEqual(10)
    for (const c of cursos) expect(c.datos?.dominios?.length, c.codigo).toBeGreaterThan(0)
  })

  for (const { codigo, datos } of cursos) {
    it(`${codigo}: o todas las opciones acaban en punto o ninguna`, () => {
      const mezcladas = preguntasDe(datos)
        .filter((p) => {
          const puntos = p.opciones.map((o) => acabaEnPunto(o.texto))
          return puntos.some(Boolean) && !puntos.every(Boolean)
        })
        .map((p) => p.id)
      expect(mezcladas).toEqual([])
    })

    it(`${codigo}: ninguna pregunta repite una opción`, () => {
      for (const p of preguntasDe(datos)) {
        const textos = p.opciones.map((o) => o.texto.trim().toLowerCase())
        expect(new Set(textos).size, p.id).toBe(textos.length)
      }
    })
  }

  // Cursos ya revisados. Con 4 opciones, por azar la correcta sería la más larga
  // el 25 % de las veces. Antes de la revisión: AI-FLUENCY 93 %, SC-300 64 %, AZ-900 55 %.
  for (const codigo of ['AI-FLUENCY', 'SC-300', 'AZ-900']) {
    it(`${codigo}: la correcta es la más larga solo las veces que tocan por azar`, () => {
      const preguntas = preguntasDe(cursos.find((c) => c.codigo === codigo).datos)
      const masLarga = preguntas.filter((p) => {
        const buena = p.opciones.find((o) => o.correcta).texto.length
        return p.opciones.every((o) => o.correcta || o.texto.length < buena)
      })
      expect(masLarga.length / preguntas.length).toBeLessThan(0.35)
    })
  }

  it('AI-FLUENCY: el porqué de la correcta explica, no repite la opción', () => {
    const curso = cursos.find((c) => c.codigo === 'AI-FLUENCY').datos
    const limpio = (t) => t.replace(/^correcto:\s*/i, '').trim().replace(/\.$/, '').toLowerCase()
    for (const p of preguntasDe(curso)) {
      const buena = p.opciones.find((o) => o.correcta)
      expect(limpio(buena.explicacion), p.id).not.toBe(limpio(buena.texto))
    }
  })

  it('AI-FLUENCY: ninguna opción pasa de 70 caracteres (caben en el reel sin achicar la letra)', () => {
    const curso = cursos.find((c) => c.codigo === 'AI-FLUENCY').datos
    const largas = preguntasDe(curso)
      .filter((p) => p.opciones.some((o) => o.texto.length > 70))
      .map((p) => p.id)
    expect(largas).toEqual([])
  })
})

describe('español de América, no de España', () => {
  // Formas de «vosotros» y palabras que en Colombia no se usan así.
  const DE_ESPANA = [
    /[a-záéíóúñ]+(áis|éis)(?![a-záéíóúñ])/i,
    /(^|[^a-záéíóúñ])(vosotr[oa]s|vuestr[oa]s?)(?![a-záéíóúñ])/i,
    /(^|[^a-záéíóúñ])(ordenador(es)?|coches?|ficheros?|vídeos?|enfadad[oa]s?|costes?)(?![a-záéíóúñ])/i,
    /(^|[^a-záéíóúñ])(monitoriz|infrautiliz)[a-záéíóúñ]+/i,
    /(^|[^a-záéíóúñ])(el|del|al|tu|su|mi) móvil(?![a-záéíóúñ])/i,
  ]
  const SALVO = /^(seis|dieciséis|veintiséis)$/i

  const textosDe = (nodo, salida = []) => {
    if (typeof nodo === 'string') salida.push(nodo)
    else if (Array.isArray(nodo)) nodo.forEach((x) => textosDe(x, salida))
    else if (nodo && typeof nodo === 'object') Object.values(nodo).forEach((x) => textosDe(x, salida))
    return salida
  }

  for (const { codigo, datos } of cursos) {
    it(`${codigo}: sin «vosotros» ni vocabulario de España`, () => {
      const hallazgos = []
      for (const texto of textosDe(datos)) {
        for (const patron of DE_ESPANA) {
          const m = texto.match(patron)
          if (m && !SALVO.test(m[0].trim())) hallazgos.push(`${m[0].trim()} → ${texto.slice(0, 80)}`)
        }
      }
      expect(hallazgos).toEqual([])
    })
  }
})
