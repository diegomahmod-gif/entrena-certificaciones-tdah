// Qué textos dice la app en voz alta. Sirve para dos cosas: saber qué clips
// hay que grabar con la voz clonada (herramientas/voz/exportar-textos.mjs) y
// comprobar en las pruebas que la lista grabada sigue al día con el contenido.
import { FRASES, huella } from './voz.js'
import { reunirPreguntas } from './rafaga.js'

/** Frases fijas del Reel y de Ajustes. */
export function frasesFijas() {
  return [...FRASES.correcto, FRASES.eraEsta, FRASES.tiempo, FRASES.noSe, FRASES.prueba]
}

/** Los versos de los niveles de la Arena: se oyen antes de pelear con el jefe. */
export function versosDeCurso(examen) {
  return (examen?.arena?.niveles ?? []).map((n) => n.briefing?.verso).filter(Boolean)
}

/**
 * Todo lo que la app puede leer de un curso: los versos de la Arena y, para el
 * Reel, cada pregunta y cada una de sus opciones.
 */
export function textosDeCurso(examen) {
  const salida = [...versosDeCurso(examen)]
  for (const p of reunirPreguntas(examen)) {
    salida.push(p.pregunta)
    for (const o of p.opciones ?? []) salida.push(o.texto)
  }
  return salida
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
