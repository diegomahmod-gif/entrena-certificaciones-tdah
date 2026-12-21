// Fondo: lluvia de código en un <canvas> fijo detrás de toda la app.
// La simulación y el pintor están en lib/lluvia.js; aquí solo va el ciclo de
// vida: tamaño, fuentes, pausa cuando la pestaña no se ve, y la escucha del
// ambiente (calma / normal / pulsos).
import { useEffect, useRef } from 'react'
import { ambiente } from '../lib/ambiente.js'
import {
  AMBIENTES,
  PULSOS,
  avanzar,
  construirAtlas,
  crearLluvia,
  niveles,
  pintar,
  prepararPalabras,
  rafaga,
} from '../lib/lluvia.js'

const FPS = 24 // el cine va a 24: la lluvia a saltos se ve mejor que fluida, y gasta menos

export default function LluviaMatrix({ ajuste = null, terminos = [] }) {
  const ref = useRef(null)
  const terminosRef = useRef(terminos)
  const motor = useRef(null)
  terminosRef.current = terminos

  useEffect(() => {
    if (ajuste === 'apagada') return undefined
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    // Si el sistema pide menos movimiento y el usuario no eligió nada: un cuadro fijo.
    const quieto = ajuste == null && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let vivo = true
    let raf = 0
    let l = null
    let niv = null
    let atlas = null
    let celdaW = 0
    let celdaH = 0
    let ancho = 0
    let alto = 0
    let pulso = null
    let ultimo = 0
    let acumulado = 0
    const actual = { ...AMBIENTES.normal }
    const medida = { cuadros: 0, ms: 0 }
    window.__lluvia = medida

    const base = () => AMBIENTES[ajuste === 'suave' ? 'suave' : ambiente.modo] ?? AMBIENTES.normal
    const objetivo = () => {
      const b = base()
      if (pulso && performance.now() < pulso.hasta) {
        const p = PULSOS[pulso.tipo]
        const tope = ajuste === 'suave' ? 0.6 : 1
        return { ...b, velocidad: p.velocidad, hueco: p.hueco, opacidad: Math.max(b.opacidad, p.opacidad * tope) }
      }
      return b
    }
    const aplicarOpacidad = () => {
      canvas.style.opacity = String(objetivo().opacidad)
    }

    function montar() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      ancho = canvas.clientWidth
      alto = canvas.clientHeight
      canvas.width = Math.floor(ancho * dpr)
      canvas.height = Math.floor(alto * dpr)
      const tam = Math.round((ancho < 640 ? 15 : ancho < 1400 ? 17 : 19) * dpr)
      celdaW = Math.round(tam * 0.74)
      celdaH = Math.round(tam * 1.04)
      const conKana = !!document.fonts?.check?.(`${tam}px "Lluvia Kana"`, 'ｱ')
      atlas = construirAtlas({ celdaW, celdaH, tam, conKana })
      l = crearLluvia({
        columnas: Math.ceil(canvas.width / celdaW),
        filas: Math.ceil(canvas.height / celdaH),
        nGlifos: atlas.nGlifos,
      })
      l.palabras = prepararPalabras(terminosRef.current, atlas.primerIndiceLetras)
      niv = new Int8Array(l.columnas * l.filas)
      // Que no arranque vacía: adelanta unos segundos de lluvia.
      for (let i = 0; i < 70; i++) avanzar(l, 0.06, actual)
      cuadroFijo()
    }

    function cuadroFijo() {
      niveles(l, niv)
      pintar(ctx, l, niv, atlas, celdaW, celdaH)
    }

    function paso(dt) {
      const o = objetivo()
      const k = 1 - Math.exp(-dt * 5)
      actual.velocidad += (o.velocidad - actual.velocidad) * k
      actual.hueco = o.hueco
      actual.mutacion = o.mutacion
      actual.palabras = o.palabras
      const t0 = performance.now()
      avanzar(l, dt, actual)
      cuadroFijo()
      medida.cuadros += 1
      medida.ms += performance.now() - t0
    }

    function cuadro(t) {
      if (!vivo) return
      raf = requestAnimationFrame(cuadro)
      if (!ultimo) ultimo = t
      acumulado += Math.min(0.12, (t - ultimo) / 1000)
      ultimo = t
      if (acumulado < 1 / FPS) return
      const dt = acumulado
      acumulado = 0
      paso(dt)
    }

    const arrancar = () => {
      cancelAnimationFrame(raf)
      ultimo = 0
      if (!quieto && !document.hidden) raf = requestAnimationFrame(cuadro)
    }

    let temporizador = 0
    const alRedimensionar = () => {
      clearTimeout(temporizador)
      temporizador = setTimeout(() => {
        // En el móvil la barra del navegador cambia el alto al hacer scroll: no reiniciar por eso.
        if (!l || canvas.clientWidth !== ancho || Math.abs(canvas.clientHeight - alto) > 160) montar()
      }, 180)
    }

    const baja = ambiente.suscribir((ev) => {
      if (ev.tipo === 'pulso' && l && !quieto) {
        const p = PULSOS[ev.pulso]
        if (!p) return
        pulso = { tipo: ev.pulso, hasta: performance.now() + p.dura * 1000 }
        if (p.rafaga) rafaga(l, p.rafaga, actual)
        if (ev.pulso === 'error') {
          canvas.classList.add('lluvia-error')
          setTimeout(() => canvas.classList.remove('lluvia-error'), 450)
        }
        setTimeout(aplicarOpacidad, p.dura * 1000 + 40)
      }
      aplicarOpacidad()
    })

    motor.current = {
      setTerminos(t) {
        if (l && atlas) l.palabras = prepararPalabras(t, atlas.primerIndiceLetras)
      },
    }

    const listas = Promise.all([
      document.fonts?.load?.('16px "Lluvia Kana"', 'ｱ日') ?? Promise.resolve(),
      document.fonts?.load?.('500 16px "IBM Plex Mono"', '0Z') ?? Promise.resolve(),
      document.fonts?.load?.('700 16px "IBM Plex Mono"', 'AZ') ?? Promise.resolve(),
    ]).catch(() => {})
    Promise.race([listas, new Promise((r) => setTimeout(r, 2500))]).then(() => {
      if (!vivo) return
      montar()
      aplicarOpacidad()
      arrancar()
    })

    window.addEventListener('resize', alRedimensionar)
    document.addEventListener('visibilitychange', arrancar)
    return () => {
      vivo = false
      cancelAnimationFrame(raf)
      clearTimeout(temporizador)
      baja()
      motor.current = null
      window.removeEventListener('resize', alRedimensionar)
      document.removeEventListener('visibilitychange', arrancar)
    }
  }, [ajuste])

  useEffect(() => {
    motor.current?.setTerminos(terminos)
  }, [terminos])

  return (
    <>
      {ajuste !== 'apagada' && <canvas ref={ref} className="lluvia" style={{ opacity: 0 }} aria-hidden="true" />}
      <div className="tubo" aria-hidden="true" />
    </>
  )
}
