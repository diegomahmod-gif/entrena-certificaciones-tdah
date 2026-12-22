// Guarda contra el doble toque.
//
// Cuando la pantalla cambia (llega otra pregunta, sale el veredicto, aparece el
// resumen), el segundo toque de un doble toque cae sobre lo que haya quedado
// debajo del dedo. Sin guarda, tocar dos veces «Siguiente» respondía la pregunta
// nueva sin leerla, y tocar dos veces una opción se saltaba la explicación.
// Durante un instante tras cada cambio de pantalla, los botones envueltos no
// hacen nada. El teclado no pasa por aquí: dos teclas distintas no se pisan.
import { useLayoutEffect, useRef } from 'react'

/** Lo que dura la guarda. Un doble toque tarda menos; leer una pregunta, bastante más. */
export const GRACIA_MS = 400

/** La guarda sin React: `marcar()` cuando cambia la pantalla, `firme(fn)` envuelve un toque. */
export function crearGracia(ms = GRACIA_MS, ahora = () => performance.now()) {
  let desde = -Infinity
  const enGracia = () => ahora() - desde < ms
  return {
    marcar() {
      desde = ahora()
    },
    enGracia,
    firme:
      (fn) =>
      (...args) =>
        enGracia() ? undefined : fn(...args),
  }
}

/**
 * `pantalla` es cualquier valor que cambie cuando cambia lo que se ve:
 *
 *   const firme = usarGracia(`${pregunta.id}|${respondida}`)
 *   <button onClick={firme(() => elegir(opcion))}>
 *
 * Al montarse también cuenta: protege del toque que abrió la pantalla.
 */
export function usarGracia(pantalla, ms = GRACIA_MS) {
  const gracia = useRef(null)
  if (!gracia.current) gracia.current = crearGracia(ms)
  useLayoutEffect(() => {
    gracia.current.marcar()
  }, [pantalla])
  return gracia.current.firme
}
