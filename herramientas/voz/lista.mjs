// Arma la lista de textos que la app dice en voz alta, en el orden de grabación.
// La usan exportar-textos.mjs (que escribe textos.json) y la prueba que vigila
// que textos.json siga al día con el contenido.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { listaDeGrabacion } from '../../src/lib/textosVoz.js'
import { ORDEN_DE_GRABACION } from './orden.mjs'

const aqui = dirname(fileURLToPath(import.meta.url))
const contenido = join(aqui, '../../src/content')

export const RUTA_TEXTOS = join(aqui, 'textos.json')

/** Los cursos con su contenido, en el orden de grabación. */
export function leerCursos() {
  const indice = JSON.parse(readFileSync(join(contenido, 'index.json'), 'utf8'))
  const puesto = (codigo) => (ORDEN_DE_GRABACION.includes(codigo) ? ORDEN_DE_GRABACION.indexOf(codigo) : 999)
  return indice.examenes
    .map((e) => ({ codigo: e.codigo, datos: JSON.parse(readFileSync(join(contenido, e.archivo), 'utf8')) }))
    .sort((a, b) => puesto(a.codigo) - puesto(b.codigo))
}

export function construirLista() {
  return listaDeGrabacion(leerCursos())
}
