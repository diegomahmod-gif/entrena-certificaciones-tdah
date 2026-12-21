import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { construirLista, RUTA_TEXTOS } from '../herramientas/voz/lista.mjs'
import { frasesFijas, textosDeCurso, conHuella } from '../src/lib/textosVoz.js'
import { huella } from '../src/lib/voz.js'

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

  it('incluye cada pregunta y cada opción que lee el Reel, sin repetir ni dejar huecos', () => {
    const examen = {
      dominios: [
        { id: 'd1', dominio: 'Uno', preguntas: [{ id: 'p1', pregunta: '¿Qué es MFA?', opciones: [{ texto: 'Dos factores' }, { texto: 'Un rol' }] }] },
        { id: 'd2', dominio: 'Dos', preguntas: [{ id: 'p2', pregunta: '¿Y PIM?', opciones: [{ texto: 'Un rol' }] }] },
      ],
    }
    expect(textosDeCurso(examen)).toEqual(['¿Qué es MFA?', 'Dos factores', 'Un rol', '¿Y PIM?', 'Un rol'])
    expect(conHuella(['  Hola   mundo ', 'Hola mundo', '', null])).toEqual([{ h: huella('Hola mundo'), t: 'Hola mundo' }])
  })
})
