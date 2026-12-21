// Hilo aparte que pinta la lluvia de fondo. La página le pasa el lienzo y los
// cambios de ambiente; él simula y pinta. Así el fondo nunca compite con tus
// toques: el hilo de la página queda libre para la app.
import { crearMotor } from './motorLluvia.js'

let motor = null
let enviado = 0 // cuándo se mandaron cifras por última vez
let cuadros = 0 // lo ya contado a la página
let ms = 0

function informar(medida, ya = false) {
  const t = performance.now()
  if (!ya && t - enviado < 1000) return
  enviado = t
  // Se mandan incrementos: la página lleva la suma y puede ponerla a cero para medir.
  self.postMessage({
    tipo: 'medida',
    cuadros: medida.cuadros - cuadros,
    ms: medida.ms - ms,
    coste: medida.coste,
    fps: medida.fps,
    nivel: medida.nivel,
  })
  cuadros = medida.cuadros
  ms = medida.ms
}

self.onmessage = (ev) => {
  const m = ev.data
  if (m.tipo === 'lienzo') {
    motor = crearMotor({
      canvas: m.canvas,
      // Fuera del hilo de la página la lluvia no estorba a nadie: puede gastar algo más.
      presupuesto: 0.35,
      alBajar: (nivel) => {
        self.postMessage({ tipo: 'nivel', nivel })
        informar(motor.medida, true)
      },
      alMedir: (medida) => informar(medida),
    })
  } else if (!motor) {
    return
  } else if (m.tipo === 'montar') {
    const { mapa, ...resto } = m.atlas
    motor.montar({ ...m, atlas: { ...resto, lienzo: mapa } })
  } else if (m.tipo === 'modo') motor.fijarModo(m.modo)
  else if (m.tipo === 'pulso') motor.pulsar(m.pulso)
  else if (m.tipo === 'terminos') motor.fijarTerminos(m.terminos)
  else if (m.tipo === 'visible') motor.verse(m.visible)
  else if (m.tipo === 'fin') {
    motor.destruir()
    motor = null
    self.close()
  }
}

self.postMessage({ tipo: 'listo' })
