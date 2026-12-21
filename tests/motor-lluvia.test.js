// El motor de la lluvia decide CUÁNDO se pinta. Estas pruebas fijan que gaste
// lo justo: los cuadros que tocan, ninguno si no se ve, y que baje de calidad
// solo si el aparato no puede con ella.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CALIDADES } from '../src/lib/lluvia.js'
import { CALENTAR_MS, crearMotor } from '../src/lib/motorLluvia.js'

let reloj = 0
let costeCuadro = 0 // ms que "tarda" en pintarse cada cuadro
let pintados = 0

const ATLAS = { lienzo: {}, lw: 10, lh: 12, margen: 2, filasNivel: 4, nGlifos: 78, primerIndiceLetras: 78 }

function lienzoFalso() {
  const canvas = { width: 0, height: 0 }
  const ctx = {
    canvas,
    clearRect() {
      pintados += 1
      reloj += costeCuadro
    },
    drawImage() {},
  }
  canvas.getContext = () => ctx
  return canvas
}

// Un solo reloj para todo: los temporizadores falsos viven en el mismo tiempo
// que performance.now(), y pintar un cuadro lo hace avanzar lo que "cuesta".
let cola = []
let siguienteId = 0

/** Deja pasar el tiempo, disparando cada temporizador a su hora. */
function pasar(ms) {
  const fin = reloj + ms
  for (;;) {
    cola.sort((a, b) => a.cuando - b.cuando || a.id - b.id)
    const t = cola[0]
    if (!t || t.cuando > fin) break
    cola.shift()
    reloj = Math.max(reloj, t.cuando)
    t.fn()
  }
  reloj = Math.max(reloj, fin)
}

function montar(extra = {}, opciones = {}) {
  const motor = crearMotor({ canvas: lienzoFalso(), ...opciones })
  motor.montar({ ancho: 200, alto: 300, celdaW: 10, celdaH: 12, atlas: ATLAS, ...extra })
  pintados = 0 // el cuadro fijo del montaje no cuenta
  return motor
}

beforeEach(() => {
  reloj = 1000
  costeCuadro = 0
  pintados = 0
  cola = []
  vi.stubGlobal('setTimeout', (fn, ms = 0) => {
    siguienteId += 1
    cola.push({ id: siguienteId, cuando: reloj + Math.max(0, Math.trunc(ms)), fn })
    return siguienteId
  })
  vi.stubGlobal('clearTimeout', (id) => {
    cola = cola.filter((t) => t.id !== id)
  })
  vi.spyOn(performance, 'now').mockImplementation(() => reloj)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('motor de la lluvia', () => {
  it('al montar pinta un cuadro aunque no haya movimiento', () => {
    const motor = crearMotor({ canvas: lienzoFalso() })
    motor.montar({ ancho: 200, alto: 300, celdaW: 10, celdaH: 12, atlas: ATLAS, quieto: true })
    expect(pintados).toBe(1)
    pasar(3000)
    expect(pintados).toBe(1) // "menos movimiento": se queda en ese cuadro
    motor.pulsar('exito')
    pasar(2000)
    expect(pintados).toBe(1)
    motor.destruir()
  })

  it('con la lluvia entera pinta 24 cuadros por segundo', () => {
    const motor = montar()
    pasar(5000)
    expect(pintados).toBeGreaterThanOrEqual(5 * 24 - 4)
    expect(pintados).toBeLessThanOrEqual(5 * 24 + 1)
    expect(motor.medida.cuadros).toBe(pintados)
    expect(motor.medida.fps).toBe(24)
    motor.destruir()
  })

  it('en calma (leyendo o respondiendo) pinta la mitad', () => {
    const motor = montar({ modo: 'calma' })
    pasar(5000)
    expect(pintados).toBeGreaterThanOrEqual(5 * 12 - 3)
    expect(pintados).toBeLessThanOrEqual(5 * 12 + 1)
    motor.destruir()
  })

  it('cambiar de ambiente cambia el ritmo sin remontar', () => {
    const motor = montar()
    motor.fijarModo('calma')
    pasar(2000)
    const enCalma = pintados
    motor.fijarModo('normal')
    pasar(2000)
    expect(enCalma).toBeLessThanOrEqual(2 * 12 + 1)
    expect(pintados - enCalma).toBeGreaterThanOrEqual(2 * 24 - 3)
    motor.destruir()
  })

  it('un acierto acelera los cuadros solo mientras dura el pulso', () => {
    const motor = montar({ modo: 'calma' })
    pasar(1000)
    pintados = 0
    motor.pulsar('exito') // dura 1,3 s
    pasar(1300)
    const enPulso = pintados
    pasar(2000)
    expect(enPulso).toBeGreaterThanOrEqual(28) // ~24 por segundo
    expect(pintados - enPulso).toBeLessThanOrEqual(2 * 12 + 1) // y vuelve a la calma
    motor.destruir()
  })

  it('con la pestaña oculta no pinta nada, y al volver sigue', () => {
    const motor = montar()
    pasar(500)
    motor.verse(false)
    pintados = 0
    pasar(5000)
    expect(pintados).toBe(0)
    motor.verse(true)
    pasar(1000)
    expect(pintados).toBeGreaterThanOrEqual(20)
    motor.destruir()
  })

  it('tras destruirlo no queda nada pendiente', () => {
    const motor = montar()
    pasar(200)
    motor.destruir()
    pintados = 0
    pasar(3000)
    expect(pintados).toBe(0)
    expect(cola.length).toBe(0)
  })

  it('en la página pide un cuadro al navegador solo cuando toca, no en cada refresco', () => {
    let pedidos = 0
    const refresco = []
    const motor = montar(
      {},
      {
        pedirCuadro: (fn) => {
          pedidos += 1
          refresco.push(fn)
          return pedidos
        },
        cancelarCuadro: () => {},
      },
    )
    // Un "refresco de pantalla" cada 16 ms durante 5 s.
    for (let i = 0; i < 5000; i += 16) {
      pasar(16)
      refresco.splice(0).forEach((fn) => fn())
    }
    expect(pedidos).toBeLessThanOrEqual(5 * 24 + 2) // antes eran 300: uno por refresco
    expect(pintados).toBeGreaterThanOrEqual(5 * 24 - 15)
    motor.destruir()
  })

  it('si el aparato va sobrado, la calidad no se toca', () => {
    const bajadas = []
    costeCuadro = 3 // 3 ms de 41: 7 % del hilo
    const motor = montar({}, { presupuesto: 0.2, alBajar: (n) => bajadas.push(n) })
    pasar(20000)
    expect(bajadas).toEqual([])
    expect(motor.medida.nivel).toBe(0)
    motor.destruir()
  })

  it('si cada cuadro cuesta demasiado, baja de calidad (y avisa) hasta que quepa', () => {
    const bajadas = []
    const motor = montar({}, { presupuesto: 0.2, alBajar: (n) => bajadas.push(n) })
    costeCuadro = 30 // 30 ms por cuadro: imposible a 24 por segundo
    pasar(CALENTAR_MS - 600)
    expect(bajadas).toEqual([]) // recién montada no se mide
    pasar(60000)
    expect(bajadas.length).toBeGreaterThan(0)
    expect(bajadas).toEqual([...bajadas].sort((a, b) => a - b)) // siempre hacia abajo
    expect(new Set(bajadas).size).toBe(bajadas.length)
    expect(motor.medida.nivel).toBe(CALIDADES.length - 1)
    expect(motor.medida.fps).toBe(CALIDADES[CALIDADES.length - 1].fps)
    motor.destruir()
  })

  it('al remontar con un nivel guardado empieza ya en esa calidad', () => {
    const motor = montar({ nivel: 2 })
    pasar(3000)
    expect(motor.medida.nivel).toBe(2)
    expect(pintados).toBeLessThanOrEqual(3 * CALIDADES[2].fps + 1)
    expect(pintados).toBeGreaterThanOrEqual(3 * CALIDADES[2].fps - 3)
    motor.destruir()
  })
})
