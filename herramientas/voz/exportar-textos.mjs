// Escribe herramientas/voz/textos.json: todos los textos que la app dice en voz
// alta, cada uno con su huella (el nombre del clip de audio). El generador de
// la voz clonada, que corre en el PC de Diego, lee ese archivo.
//
// Uso:  npx vite-node herramientas/voz/exportar-textos.mjs
import { writeFileSync } from 'node:fs'
import { construirLista, RUTA_TEXTOS } from './lista.mjs'

const lista = construirLista()
writeFileSync(RUTA_TEXTOS, JSON.stringify(lista, null, 1) + '\n')
for (const g of lista.grupos) {
  const letras = g.textos.reduce((n, x) => n + x.t.length, 0)
  console.log(g.nombre.padEnd(12), String(g.textos.length).padStart(5), 'textos', String(letras).padStart(7), 'caracteres')
}
