// Qué textos dice la app en voz alta. Sirve para tres cosas: que el Reel sepa
// qué decir de cada pregunta, saber qué clips hay que grabar con la voz clonada
// (herramientas/voz/exportar-textos.mjs) y comprobar en las pruebas que la
// lista grabada sigue al día con el contenido.
//
// Regla de la voz clonada: ningún clip es una palabra suelta. Con una letra o
// un "¡Correcto!" a solas, el motor saca un timbre distinto al del resto y se
// nota el corte entre un clip y el siguiente. Por eso la letra va en la misma
// frase que su opción ("B, Acceso condicional") y el veredicto en la misma
// frase que la respuesta ("¡Correcto! Acceso condicional").
import { FRASES, huella } from './voz.js'
import { reunirPreguntas } from './rafaga.js'

export const LETRAS = ['A', 'B', 'C']

/** La frase de prueba de Ajustes: la única que no depende de una pregunta. */
export function frasesFijas() {
  return [FRASES.prueba]
}

/** Los versos de los niveles de la Arena: se oyen antes de pelear con el jefe. */
export function versosDeCurso(examen) {
  return (examen?.arena?.niveles ?? []).map((n) => n.briefing?.verso).filter(Boolean)
}

/** Dos números que salen del id de la pregunta: siempre los mismos para la misma pregunta. */
function semilla(pregunta) {
  const h = huella(pregunta?.id ?? pregunta?.pregunta ?? '')
  return [parseInt(h.slice(0, 8), 16), parseInt(h.slice(8), 16)]
}

/**
 * Las opciones que el Reel enseña cuando lee en voz alta: la buena y dos de las
 * otras, siempre las mismas y en el mismo orden para una pregunta dada, porque
 * cada opción está grabada con su letra. El reparto sale del id de la
 * pregunta: cambia de una pregunta a otra, no de una vez a otra.
 *
 * Ojo: cambiar este reparto deja sin clip a las opciones ya grabadas.
 */
export function opcionesDeReel(pregunta) {
  const opciones = pregunta?.opciones ?? []
  const buena = opciones.find((o) => o.correcta)
  let malas = opciones.filter((o) => !o.correcta)
  const [a, b] = semilla(pregunta)
  const sitio = LETRAS.length - (buena ? 1 : 0)
  if (malas.length > sitio) {
    const desde = a % malas.length
    malas = Array.from({ length: sitio }, (_, i) => malas[(desde + i) % malas.length])
  }
  if (b % 2) malas = [...malas].reverse()
  if (!buena) return malas
  const puesto = (b >>> 3) % (malas.length + 1)
  return [...malas.slice(0, puesto), buena, ...malas.slice(puesto)]
}

/**
 * Lo que el Reel dice de una pregunta; cada texto es un clip. `leidas` va en el
 * mismo orden que `opciones`. Al responder se dice `acierto` o `fallo`: la
 * respuesta buena con su veredicto delante, en una sola frase.
 */
export function guionDeReel(pregunta) {
  const opciones = opcionesDeReel(pregunta)
  const buena = opciones.find((o) => o.correcta)
  const [a] = semilla(pregunta)
  const aplauso = FRASES.acierto[(a >>> 5) % FRASES.acierto.length]
  return {
    opciones,
    pregunta: pregunta?.pregunta ?? '',
    leidas: opciones.map((o, i) => `${LETRAS[i]}, ${o.texto}`),
    acierto: buena ? `${aplauso} ${buena.texto}` : null,
    fallo: buena ? `${FRASES.fallo} ${buena.texto}` : null,
  }
}

/**
 * Todo lo que la app puede leer de un curso: los versos de la Arena y, para el
 * Reel, el guion de cada pregunta.
 */
export function textosDeCurso(examen) {
  const salida = [...versosDeCurso(examen)]
  for (const p of reunirPreguntas(examen)) {
    const guion = guionDeReel(p)
    salida.push(guion.pregunta, ...guion.leidas, guion.acierto, guion.fallo)
  }
  return salida.filter(Boolean)
}

/**
 * Convierte textos en { h, t } sin repetidos. `vistos` se comparte entre cursos
 * para que una frase igual en dos cursos se grabe una sola vez.
 */
export function conHuella(textos, vistos = new Set()) {
  const salida = []
  for (const crudo of textos) {
    const t = String(crudo ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
    if (!t) continue
    const h = huella(t)
    if (vistos.has(h)) continue
    vistos.add(h)
    salida.push({ h, t })
  }
  return salida
}

/**
 * Lista completa por grupos, en el orden en que conviene grabar.
 * @param {{ codigo: string, datos: object }[]} cursos ya ordenados
 */
export function listaDeGrabacion(cursos) {
  const vistos = new Set()
  const grupos = [{ nombre: 'frases', textos: conHuella(frasesFijas(), vistos) }]
  for (const c of cursos) grupos.push({ nombre: c.codigo, textos: conHuella(textosDeCurso(c.datos), vistos) })
  return { formato: 1, grupos }
}
