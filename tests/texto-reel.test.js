import { describe, expect, it } from 'vitest'
import { conPunto, sinRotulo } from '../src/lib/texto.js'
import { SEGUNDOS, TANDA, elegirSiguiente, tiempoLectura } from '../src/pages/Reel.jsx'

describe('texto', () => {
  it('quita el rótulo repetido y deja la mayúscula', () => {
    expect(sinRotulo('Por qué no: el Sandbox no vence.')).toBe('El Sandbox no vence.')
    expect(sinRotulo('Por qué sí: es lo que pasó en tu Lab 01.')).toBe('Es lo que pasó en tu Lab 01.')
    expect(sinRotulo('por que no:administra apps')).toBe('Administra apps')
  })
  it('no toca lo que no empieza por el rótulo', () => {
    expect(sinRotulo('PIM activa roles justo a tiempo.')).toBe('PIM activa roles justo a tiempo.')
    expect(sinRotulo('Explica por qué no: ...')).toBe('Explica por qué no: ...')
    expect(sinRotulo(undefined)).toBeUndefined()
  })
  it('un solo punto final', () => {
    expect(conPunto('Seamless SSO.')).toBe('Seamless SSO.')
    expect(conPunto('Seamless SSO')).toBe('Seamless SSO.')
    expect(conPunto('¿Seguro?')).toBe('¿Seguro?')
    expect(conPunto('')).toBe('')
  })
})

describe('reel', () => {
  it('una tanda son 5 preguntas', () => expect(TANDA).toBe(5))

  it('hay 15 segundos para responder cada pregunta', () => expect(SEGUNDOS).toBe(15))

  it('el tiempo de lectura crece con el texto, entre 4 y 18 segundos', () => {
    expect(tiempoLectura([])).toBe(4000)
    expect(tiempoLectura(['x'.repeat(100)])).toBe(2200 + 100 * 55)
    expect(tiempoLectura(['x'.repeat(5000)])).toBe(18000)
    expect(tiempoLectura(['a', null, undefined, 'b'])).toBe(4000)
  })

  it('elige primero lo que menos dominas y no repite la última', () => {
    const preguntas = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    const leitner = { a: { box: 5 }, b: { box: 4 }, c: { box: 1 }, d: { box: 5 } }
    for (let i = 0; i < 30; i++) {
      // 'c' está en la caja más baja; 'b' no entra (4 > 1 + 1)
      expect(elegirSiguiente(preguntas, leitner, null).id).toBe('c')
    }
    const iguales = [{ id: 'a' }, { id: 'b' }]
    for (let i = 0; i < 30; i++) expect(elegirSiguiente(iguales, {}, 'a').id).toBe('b')
  })

  it('con una sola pregunta la repite antes que quedarse sin nada', () => {
    expect(elegirSiguiente([{ id: 'a' }], {}, 'a').id).toBe('a')
  })
})
