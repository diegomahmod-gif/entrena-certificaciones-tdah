import { describe, it, expect } from 'vitest'
import sc500 from '../src/content/sc-500.json'
import az802 from '../src/content/az-802.json'
import indice from '../src/content/index.json'
import { validarExamen } from '../src/lib/contenido.js'
import { problemasCoberturaCompleta } from './helpers/contenido.js'

// Cobertura "parcial": todos los dominios de la guía, con menos profundidad
// que el estándar de "completa" (25/30/8 por dominio).
const MINIMOS_PARCIAL = { flashcards: 14, preguntas: 9, escenarios: 2 }

const casos = [
  ['SC-500', sc500, 'sc-500.json', ['sc500-d1', 'sc500-d2', 'sc500-d3', 'sc500-d4']],
  ['AZ-802', az802, 'az-802.json', [1, 2, 3, 4, 5, 6, 7].map((n) => `az802-d${n}`)],
]

describe.each(casos)('contenido %s', (codigo, examen, archivo, dominios) => {
  it('pasa el validador de esquema de la app', () => {
    expect(validarExamen(examen, archivo)).toEqual([])
  })

  it('tiene los dominios de la guía oficial', () => {
    expect(examen.dominios.map((d) => d.id)).toEqual(dominios)
  })

  it('cumple mínimos y reglas de calidad', () => {
    expect(problemasCoberturaCompleta(examen, MINIMOS_PARCIAL)).toEqual([])
  })

  it('index.json lo declara y los exámenes retirados ya no están', () => {
    const meta = indice.examenes.find((e) => e.codigo === codigo)
    expect(meta.archivo).toBe(archivo)
    expect(meta.cobertura).toBe(examen.cobertura)
    const codigos = indice.examenes.map((e) => e.codigo)
    expect(codigos).not.toContain('AZ-500')
    expect(codigos).not.toContain('AZ-800')
  })
})
