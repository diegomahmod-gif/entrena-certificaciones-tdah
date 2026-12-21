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

// Abreviaturas tras las que un punto no cierra la frase.
const ABREVIATURA = /(?:^|[\s(])(?:p|ej|etc|vs|aprox|núm|art|pág|fig|cap|sr|sra|dr|dra)\.$/i
const EMPIEZA_FRASE = /[A-ZÁÉÍÓÚÑÜ¿¡"“«(\d]/

/**
 * Parte un texto en frases. Corta solo tras . ! ? … seguidos de espacio y de
 * algo que empieza frase, así que "2.0", "gmail.com" o "p. ej." no se rompen.
 */
export function frases(texto) {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim()
  const salida = []
  const corte = /[.!?…]+["'”»)\]]*\s+/g
  let inicio = 0
  let m
  while ((m = corte.exec(t))) {
    const fin = m.index + m[0].length
    if (ABREVIATURA.test(t.slice(inicio, m.index + 1))) continue
    if (!EMPIEZA_FRASE.test(t[fin] ?? '')) continue
    salida.push(t.slice(inicio, fin).trim())
    inicio = fin
  }
  const resto = t.slice(inicio).trim()
  if (resto) salida.push(resto)
  return salida
}

/**
 * Agrupa las frases en párrafos cortos (un muro de texto no se lee): como
 * mucho `maxFrases` frases y unas `maxLetras` letras por párrafo.
 */
export function parrafos(texto, { maxFrases = 2, maxLetras = 240 } = {}) {
  const salida = []
  let actual = []
  let letras = 0
  for (const f of frases(texto)) {
    if (actual.length && (actual.length >= maxFrases || letras + f.length > maxLetras)) {
      salida.push(actual.join(' '))
      actual = []
      letras = 0
    }
    actual.push(f)
    letras += f.length + 1
  }
  if (actual.length) salida.push(actual.join(' '))
  return salida
}
