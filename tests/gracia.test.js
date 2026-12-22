import { describe, expect, it } from 'vitest'
import { GRACIA_MS, crearGracia } from '../src/lib/gracia.js'

function conReloj(ms) {
  const reloj = { t: 1000 }
  return { reloj, gracia: crearGracia(ms, () => reloj.t) }
}

describe('guarda contra el doble toque', () => {
  it('dura menos de medio segundo: no se nota al leer, pero cubre un doble toque', () => {
    expect(GRACIA_MS).toBeGreaterThanOrEqual(300)
    expect(GRACIA_MS).toBeLessThanOrEqual(500)
  })

  it('antes de marcar ninguna pantalla, los toques pasan', () => {
    const { gracia } = conReloj(400)
    let toques = 0
    gracia.firme(() => toques++)()
    expect(toques).toBe(1)
  })

  it('el segundo toque de un doble toque no hace nada en la pantalla nueva', () => {
    const { reloj, gracia } = conReloj(400)
    const respuestas = []
    const responder = gracia.firme((opcion) => respuestas.push(opcion))
    gracia.marcar() // llega la pregunta nueva
    reloj.t += 150 // el segundo toque del doble toque
    responder('No sé')
    expect(respuestas).toEqual([])
    expect(gracia.enGracia()).toBe(true)
  })

  it('pasada la guarda, el toque responde y devuelve lo que devuelva la función', () => {
    const { reloj, gracia } = conReloj(400)
    const responder = gracia.firme((opcion) => `elegida ${opcion}`)
    gracia.marcar()
    reloj.t += 399
    expect(responder('B')).toBeUndefined()
    reloj.t += 1
    expect(gracia.enGracia()).toBe(false)
    expect(responder('B')).toBe('elegida B')
  })

  it('cada cambio de pantalla vuelve a abrir la guarda', () => {
    const { reloj, gracia } = conReloj(400)
    let toques = 0
    const tocar = gracia.firme(() => toques++)
    gracia.marcar()
    reloj.t += 1000
    tocar() // responde
    gracia.marcar() // sale el veredicto con «Siguiente» debajo del dedo
    reloj.t += 200
    tocar() // doble toque: no salta la explicación
    expect(toques).toBe(1)
    reloj.t += 300
    tocar()
    expect(toques).toBe(2)
  })
})
