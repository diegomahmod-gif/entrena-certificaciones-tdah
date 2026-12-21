// MOTOR de la lluvia: el bucle de cuadros, sin saber dónde corre.
//
// Tiene dos anfitriones (ver components/LluviaMatrix.jsx):
//  - un hilo aparte (lluvia.trabajador.js), cuando el navegador deja pintar un
//    <canvas> fuera del hilo principal. Es el camino normal: el fondo no compite
//    con tus toques ni con el texto, por lento que sea el aparato;
//  - la propia página, como respaldo en navegadores viejos.
//
// Lo que se midió antes de escribirlo así: lo caro de un cuadro no es el
// JavaScript (1 ms) sino entregar el lienzo entero a la pantalla, que crece con
// sus píxeles. Por eso: se pide cuadro solo cuando toca (no 60 veces por
// segundo), en calma va a la mitad de cuadros, y un regulador baja la nitidez
// si el aparato no puede.
import {
  AMBIENTES,
  PULSOS,
  avanzar,
  crearLluvia,
  crearRegulador,
  fpsDe,
  niveles,
  parametros,
  pintar,
  prepararPalabras,
  rafaga,
} from './lluvia.js'

/** Tras montar no se mide durante este rato: los primeros cuadros siempre cuestan más. */
export const CALENTAR_MS = 2500

/**
 * @param {object} o
 * @param {HTMLCanvasElement|OffscreenCanvas} o.canvas
 * @param {(fn: Function) => number} [o.pedirCuadro] En la página: requestAnimationFrame
 *   (pinta junto al refresco de pantalla y permite medir el coste entero del cuadro).
 *   En un hilo aparte no se pasa: se pinta directamente al vencer el temporizador.
 * @param {(id: number) => void} [o.cancelarCuadro]
 * @param {number} [o.presupuesto] Fracción del hilo que puede llevarse la lluvia.
 * @param {(nivel: number) => void} [o.alBajar] El regulador bajó la calidad.
 * @param {(medida: object) => void} [o.alMedir] Tras cada cuadro, con las cifras.
 */
export function crearMotor({ canvas, pedirCuadro = null, cancelarCuadro = null, presupuesto = 0.2, alBajar = () => {}, alMedir = () => {} }) {
  const ctx = canvas.getContext('2d')
  const ahora = () => performance.now()

  let l = null // estado de la simulación
  let niv = null
  let atlas = null
  let celdaW = 0
  let celdaH = 0
  let modo = 'normal'
  let pulso = null
  let quieto = false
  let visible = true
  let vivo = true
  let nivel = 0
  let regulador = crearRegulador({ presupuesto })
  let temporizador = 0
  let pedido = 0
  let ultimo = 0 // cuándo se pintó el último cuadro
  let objetivoMs = 0 // separación que se le pidió al cuadro en curso
  let intervaloReal = 0 // la que hubo de verdad
  let montadoEn = 0
  let inicioCuadro = 0
  const actual = { ...AMBIENTES.normal }
  // cuadros y ms: acumulados (ms = solo simular y pintar). coste: lo que tardó el
  // último cuadro entero. fps y nivel: los vigentes.
  const medida = { cuadros: 0, ms: 0, coste: 0, fps: 0, nivel: 0 }

  // En la página, el coste real de un cuadro incluye lo que el navegador hace
  // DESPUÉS de nuestro código (entregar el lienzo). Un mensaje a uno mismo llega
  // justo cuando eso termina: la diferencia es el coste entero.
  const canal = pedirCuadro && typeof MessageChannel === 'function' ? new MessageChannel() : null
  if (canal) canal.port1.onmessage = () => apuntar(ahora() - inicioCuadro)

  const enPulso = () => !!pulso && ahora() < pulso.hasta
  const fpsActual = () => fpsDe(nivel, { calma: modo !== 'normal', pulso: enPulso() })

  function cuadroFijo() {
    niveles(l, niv)
    pintar(ctx, l, niv, atlas, celdaW, celdaH)
  }

  function parar() {
    clearTimeout(temporizador)
    temporizador = 0
    if (pedido && cancelarCuadro) cancelarCuadro(pedido)
    pedido = 0
  }

  /** Deja pedido el siguiente cuadro para cuando toque (y solo uno). */
  function programar() {
    parar()
    if (!vivo || !visible || quieto || !l) return
    const fps = fpsActual()
    medida.fps = fps
    if (!fps) return
    objetivoMs = 1000 / fps
    // En la página el cuadro sale en el siguiente refresco de pantalla (hasta
    // 16 ms después): se pide medio refresco antes para no ir siempre tarde.
    const margen = pedirCuadro ? 8 : 0
    const espera = ultimo ? Math.max(0, Math.ceil(objetivoMs - (ahora() - ultimo) - margen)) : 0
    temporizador = setTimeout(tic, espera)
  }

  function tic() {
    temporizador = 0
    if (pedirCuadro) pedido = pedirCuadro(cuadro)
    else cuadro()
  }

  function cuadro() {
    pedido = 0
    if (!vivo || !visible || quieto || !l) return
    const t = ahora()
    const intervalo = ultimo ? t - ultimo : objetivoMs
    const dt = Math.min(0.2, intervalo / 1000)
    ultimo = t
    inicioCuadro = t

    const o = parametros(modo, pulso, t)
    const k = 1 - Math.exp(-dt * 5)
    actual.velocidad += (o.velocidad - actual.velocidad) * k
    actual.hueco = o.hueco
    actual.mutacion = o.mutacion
    actual.palabras = o.palabras
    avanzar(l, dt, actual)
    cuadroFijo()

    const propio = ahora() - t
    medida.cuadros += 1
    medida.ms += propio
    intervaloReal = intervalo
    if (canal) canal.port2.postMessage(0)
    else apuntar(propio)
    programar()
  }

  /** Apunta el coste del cuadro y deja que el regulador decida. */
  function apuntar(coste) {
    if (!vivo) return
    medida.coste = coste
    alMedir(medida)
    if (ahora() - montadoEn < CALENTAR_MS || !objetivoMs) return
    let carga = coste / objetivoMs
    // Si los cuadros llegan muy tarde, el aparato no da abasto aunque el coste
    // medido parezca pequeño.
    if (intervaloReal > objetivoMs * 1.6) carga = Math.max(carga, 1)
    if (regulador.medir(carga)) {
      nivel = regulador.nivel
      medida.nivel = nivel
      alBajar(nivel)
    }
  }

  return {
    medida,

    /**
     * (Re)crea la lluvia para un lienzo de `ancho` x `alto` píxeles.
     * `atlas` = lo que devuelve construirAtlas, con `lienzo` pintable (un
     * <canvas> o un ImageBitmap).
     */
    montar({ ancho, alto, celdaW: cw, celdaH: ch, atlas: a, terminos = [], nivel: n = 0, quieto: q = false, modo: m = modo }) {
      if (!vivo) return
      parar()
      if (atlas && atlas.lienzo !== a.lienzo) atlas.lienzo.close?.()
      canvas.width = ancho
      canvas.height = alto
      atlas = a
      celdaW = cw
      celdaH = ch
      modo = m
      quieto = q
      l = crearLluvia({ columnas: Math.ceil(ancho / cw), filas: Math.ceil(alto / ch), nGlifos: a.nGlifos })
      l.palabras = prepararPalabras(terminos, a.primerIndiceLetras)
      niv = new Int8Array(l.columnas * l.filas)
      // Que no arranque vacía: adelanta unos segundos de lluvia.
      for (let i = 0; i < 70; i++) avanzar(l, 0.06, actual)
      cuadroFijo()
      regulador = crearRegulador({ nivel: n, presupuesto })
      nivel = regulador.nivel
      medida.nivel = nivel
      montadoEn = ahora()
      ultimo = 0
      programar()
    },

    /** 'normal' | 'calma' | 'suave' */
    fijarModo(m) {
      if (m === modo) return
      modo = m
      programar()
    },

    pulsar(tipo) {
      const p = PULSOS[tipo]
      if (!p || !l || quieto) return
      pulso = { tipo, hasta: ahora() + p.dura * 1000 }
      if (p.rafaga) rafaga(l, p.rafaga, actual)
      // El pulso va a todos los cuadros: que no espere al siguiente tic lento.
      programar()
    },

    fijarTerminos(terminos) {
      if (l && atlas) l.palabras = prepararPalabras(terminos, atlas.primerIndiceLetras)
    },

    /** Pestaña a la vista o no: oculta, la lluvia no gasta nada. */
    verse(si) {
      visible = !!si
      ultimo = 0
      programar()
    },

    destruir() {
      vivo = false
      parar()
      if (canal) {
        canal.port1.onmessage = null
        canal.port1.close()
        canal.port2.close()
      }
      atlas?.lienzo.close?.()
      atlas = null
      l = null
    },
  }
}
