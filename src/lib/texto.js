// Arreglos pequeños de texto para la interfaz.

// Los cursos más nuevos escriben cada explicación empezando por "Por qué no:" o
// "Por qué sí:". La interfaz ya pone ese rótulo, así que aquí se quita para no
// decirlo dos veces.
const ROTULO = /^\s*por\s+qu[eé]\s+(?:no|s[ií])\s*:\s*/i

export function sinRotulo(texto) {
  if (typeof texto !== 'string') return texto
  const limpio = texto.replace(ROTULO, '')
  if (limpio === texto) return texto
  return limpio.charAt(0).toLocaleUpperCase('es') + limpio.slice(1)
}

/** Termina el texto con un solo punto, salvo que ya acabe en ? ! o … */
export function conPunto(texto) {
  const t = String(texto ?? '').trim()
  if (!t) return ''
  if (/[?!…]$/.test(t)) return t
  return t.replace(/[.\s]+$/, '') + '.'
}
