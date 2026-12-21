// Desplazamientos de pantalla hechos por la app.

/**
 * Lleva un elemento a la vista, con suavidad salvo que el sistema pida menos
 * movimiento. Con 'nearest' solo se mueve lo justo (y nada si ya se ve entero).
 */
export function traerALaVista(el, bloque = 'nearest') {
  if (!el?.scrollIntoView) return
  const quieto = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: bloque })
}

let destino = null

/** Pide que la pantalla que se abra a continuación muestre este apartado (por su id). */
export function abrirEn(id) {
  destino = id
}

/** El apartado pedido con abrirEn, una sola vez. */
export function destinoPendiente() {
  const id = destino
  destino = null
  return id
}
