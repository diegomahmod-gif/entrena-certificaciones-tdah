// Fondo: lluvia de código en un <canvas> fijo detrás de toda la app.
// La simulación y el pintor están en lib/lluvia.js y el bucle de cuadros en
// lib/motorLluvia.js. Aquí va el ciclo de vida: dónde corre el motor, tamaño,
// fuentes, pausa cuando la pestaña no se ve y la escucha del ambiente
// (calma / normal / pulsos).
//
// El motor corre en un hilo aparte siempre que el navegador lo permita
// (OffscreenCanvas): medido con el móvil frenado 4x, pintar la lluvia en el
// hilo de la página retrasaba cada toque de 12 a 88 ms. Si no se puede, corre
// en la página con un regulador que baja la calidad en aparatos lentos.
import { useEffect, useRef, useState } from 'react'
import { ambiente } from '../lib/ambiente.js'
import { CALIDADES, PULSOS, construirAtlas, parametros } from '../lib/lluvia.js'
import { crearMotor } from '../lib/motorLluvia.js'
import Trabajador from '../lib/lluvia.trabajador.js?worker'

// Calidad a la que tuvo que bajar este aparato. No es progreso de estudio: va
// en su propia clave y caduca, por si aquel día el aparato solo estaba ocupado.
const CLAVE_NIVEL = 'estudio.lluvia.nivel'
const VALE_MS = 3 * 24 * 3600 * 1000
const PLAZO_HILO_MS = 6000

let hiloRoto = false // si el hilo aparte falla una vez, no se reintenta en esta visita

function leerNivel() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_NIVEL) || 'null')
    if (g && Number.isInteger(g.nivel) && g.nivel > 0 && g.nivel < CALIDADES.length && Date.now() - g.t < VALE_MS) return g.nivel
  } catch {
    // sin almacenamiento: se empieza por la mejor calidad
  }
  return 0
}

function guardarNivel(nivel) {
  try {
    localStorage.setItem(CLAVE_NIVEL, JSON.stringify({ nivel, t: Date.now() }))
  } catch {
    // sin almacenamiento: se volverá a medir en la próxima visita
  }
}

export default function LluviaMatrix({ ajuste = null, terminos = [] }) {
  const caja = useRef(null)
  const terminosRef = useRef(terminos)
  const mando = useRef(null)
  const [intento, setIntento] = useState(0)
  terminosRef.current = terminos

  useEffect(() => {
    if (ajuste === 'apagada') return undefined
    // El lienzo se crea aquí y no en el JSX: una vez cedido al hilo aparte no se
    // puede recuperar, así que cada montaje estrena el suyo.
    const canvas = document.createElement('canvas')
    canvas.className = 'lluvia'
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.opacity = '0'
    caja.current.appendChild(canvas)

    // Si el sistema pide menos movimiento y el usuario no eligió nada: un cuadro fijo.
    const quieto = ajuste == null && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const modoDe = () => (ajuste === 'suave' ? 'suave' : ambiente.modo)
    const dprDe = (n) => Math.min(window.devicePixelRatio || 1, CALIDADES[n].dpr)
    let vivo = true
    let anfitrion = null // quien lleva el motor: { montar, modo, pulso, terminos, visible, fin }
    let pulso = null
    let nivel = leerNivel()
    let ancho = 0
    let alto = 0
    let dprMontado = 0
    let temporizador = 0
    // Cifras a la vista para las pruebas de rendimiento (window.__lluvia).
    const medida = { cuadros: 0, ms: 0, coste: 0, fps: 0, nivel, hilo: '' }
    window.__lluvia = medida

    const aplicarOpacidad = () => {
      canvas.style.opacity = String(parametros(modoDe(), pulso, performance.now()).opacidad)
    }

    /** Todo lo que el motor necesita para (re)crear la lluvia a este tamaño y calidad. */
    function datos() {
      const dpr = dprDe(nivel)
      dprMontado = dpr
      ancho = canvas.clientWidth
      alto = canvas.clientHeight
      const tam = Math.round((ancho < 640 ? 15 : ancho < 1400 ? 17 : 19) * dpr)
      const celdaW = Math.round(tam * 0.74)
      const celdaH = Math.round(tam * 1.04)
      const conKana = !!document.fonts?.check?.(`${tam}px "Lluvia Kana"`, 'ｱ')
      return {
        ancho: Math.floor(ancho * dpr),
        alto: Math.floor(alto * dpr),
        celdaW,
        celdaH,
        atlas: construirAtlas({ celdaW, celdaH, tam, conKana }),
        terminos: terminosRef.current,
        nivel,
        quieto,
        modo: modoDe(),
      }
    }

    /** El regulador bajó la calidad: se recuerda y, si cambia la nitidez, se rehace el lienzo. */
    function alBajar(n) {
      nivel = n
      medida.nivel = n
      guardarNivel(n)
      if (vivo && dprDe(n) !== dprMontado) anfitrion?.montar(datos())
    }

    function enPagina() {
      const motor = crearMotor({
        canvas,
        pedirCuadro: (fn) => requestAnimationFrame(fn),
        cancelarCuadro: (id) => cancelAnimationFrame(id),
        alBajar,
      })
      motor.medida.hilo = 'pagina'
      window.__lluvia = motor.medida
      return {
        montar: (d) => motor.montar(d),
        modo: (m) => motor.fijarModo(m),
        pulso: (p) => motor.pulsar(p),
        terminos: (t) => motor.fijarTerminos(t),
        visible: (v) => motor.verse(v),
        fin: () => motor.destruir(),
      }
    }

    function enHilo(w) {
      const fuera = canvas.transferControlToOffscreen()
      w.postMessage({ tipo: 'lienzo', canvas: fuera }, [fuera])
      medida.hilo = 'aparte'
      w.onmessage = (ev) => {
        const m = ev.data
        if (m.tipo === 'nivel') alBajar(m.nivel)
        else if (m.tipo === 'medida') {
          medida.cuadros += m.cuadros
          medida.ms += m.ms
          medida.coste = m.coste
          medida.fps = m.fps
          medida.nivel = m.nivel
        }
      }
      // Si el hilo se rompe a medias, se vuelve a montar todo en la página.
      w.onerror = () => {
        hiloRoto = true
        if (vivo) setIntento((i) => i + 1)
      }
      let turno = 0
      return {
        montar(d) {
          const mio = ++turno
          const { lienzo, ...resto } = d.atlas
          // El atlas viaja como imagen ya lista: el hilo no necesita las fuentes.
          createImageBitmap(lienzo)
            .then((mapa) => {
              lienzo.width = 0 // el hilo tiene su copia: se suelta la de la página
              if (!vivo || mio !== turno) {
                mapa.close()
                return
              }
              // Ambiente y términos, los de ahora mismo (pudieron cambiar mientras tanto).
              w.postMessage({ tipo: 'montar', ...d, modo: modoDe(), terminos: terminosRef.current, atlas: { ...resto, mapa } }, [mapa])
            })
            .catch(() => {})
        },
        modo: (m) => w.postMessage({ tipo: 'modo', modo: m }),
        pulso: (p) => w.postMessage({ tipo: 'pulso', pulso: p }),
        terminos: (t) => w.postMessage({ tipo: 'terminos', terminos: t }),
        visible: (v) => w.postMessage({ tipo: 'visible', visible: v }),
        fin() {
          w.onmessage = null
          w.onerror = null
          w.terminate()
        },
      }
    }

    /** Arranca el hilo aparte y espera a que conteste. Da null si no se puede. */
    function abrirHilo() {
      const puede =
        !hiloRoto &&
        typeof Worker === 'function' &&
        typeof createImageBitmap === 'function' &&
        typeof canvas.transferControlToOffscreen === 'function'
      if (!puede) return Promise.resolve(null)
      return new Promise((resolver) => {
        let w = null
        let plazo = 0
        const fallo = () => {
          clearTimeout(plazo)
          hiloRoto = true
          w?.terminate()
          resolver(null)
        }
        try {
          w = new Trabajador()
        } catch {
          fallo()
          return
        }
        plazo = setTimeout(fallo, PLAZO_HILO_MS)
        w.onerror = fallo
        w.onmessage = (ev) => {
          if (ev.data?.tipo !== 'listo') return
          clearTimeout(plazo)
          resolver(w)
        }
      })
    }

    const baja = ambiente.suscribir((ev) => {
      if (ev.tipo === 'pulso') {
        const p = PULSOS[ev.pulso]
        if (!p) return
        if (anfitrion && !quieto) {
          pulso = { tipo: ev.pulso, hasta: performance.now() + p.dura * 1000 }
          anfitrion.pulso(ev.pulso)
          if (ev.pulso === 'error') {
            canvas.classList.add('lluvia-error')
            setTimeout(() => canvas.classList.remove('lluvia-error'), 450)
          }
          setTimeout(aplicarOpacidad, p.dura * 1000 + 40)
        }
      } else {
        anfitrion?.modo(modoDe())
      }
      aplicarOpacidad()
    })

    mando.current = {
      setTerminos(t) {
        anfitrion?.terminos(t)
      },
    }

    const alVerse = () => anfitrion?.visible(!document.hidden)
    const alRedimensionar = () => {
      clearTimeout(temporizador)
      temporizador = setTimeout(() => {
        if (!anfitrion) return
        // En el móvil la barra del navegador cambia el alto al hacer scroll: no reiniciar por eso.
        if (canvas.clientWidth !== ancho || Math.abs(canvas.clientHeight - alto) > 160) anfitrion.montar(datos())
      }, 180)
    }

    const espera = (ms) => new Promise((r) => setTimeout(r, ms))
    const fuentes = Promise.all([
      document.fonts?.load?.('16px "Lluvia Kana"', 'ｱ日') ?? Promise.resolve(),
      document.fonts?.load?.('500 16px "IBM Plex Mono"', '0Z') ?? Promise.resolve(),
      document.fonts?.load?.('700 16px "IBM Plex Mono"', 'AZ') ?? Promise.resolve(),
    ]).catch(() => {})
    Promise.all([Promise.race([fuentes, espera(2500)]), abrirHilo()]).then(([, w]) => {
      if (!vivo) {
        w?.terminate()
        return
      }
      if (w && hiloRoto) {
        // Falló mientras esperábamos las fuentes: a la página.
        w.terminate()
        anfitrion = enPagina()
      } else if (w) {
        try {
          anfitrion = enHilo(w)
        } catch {
          // El lienzo pudo quedar cedido a medias: se estrena otro, ya en la página.
          hiloRoto = true
          w.terminate()
          setIntento((i) => i + 1)
          return
        }
      } else {
        anfitrion = enPagina()
      }
      anfitrion.montar(datos())
      anfitrion.visible(!document.hidden)
      aplicarOpacidad()
    })

    window.addEventListener('resize', alRedimensionar)
    document.addEventListener('visibilitychange', alVerse)
    return () => {
      vivo = false
      clearTimeout(temporizador)
      baja()
      mando.current = null
      window.removeEventListener('resize', alRedimensionar)
      document.removeEventListener('visibilitychange', alVerse)
      anfitrion?.fin()
      canvas.remove()
    }
  }, [ajuste, intento])

  useEffect(() => {
    mando.current?.setTerminos(terminos)
  }, [terminos])

  return (
    <>
      <div ref={caja} className="contents" aria-hidden="true" />
      <div className="tubo" aria-hidden="true" />
    </>
  )
}
