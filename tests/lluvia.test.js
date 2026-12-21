// La lluvia de código es decoración, pero decoración que no puede fallar ni
// distraer: estas pruebas fijan lo que la hace segura.
import { describe, expect, it } from 'vitest'
import {
  AMBIENTES,
  GLIFOS_KANA,
  GLIFOS_LETRAS,
  GLIFOS_OTROS,
  NIVELES,
  NIVEL_PALABRA,
  PULSOS,
  avanzar,
  azar,
  crearLluvia,
  niveles,
  prepararPalabras,
  rafaga,
} from '../src/lib/lluvia.js'

const N_GLIFOS = GLIFOS_KANA.length + GLIFOS_OTROS.length

function simular(ambiente, segundos, semilla = 7, palabras = []) {
  const rnd = azar(semilla)
  const l = crearLluvia({ columnas: 40, filas: 50, nGlifos: N_GLIFOS, rnd })
  l.palabras = palabras
  const niv = new Int8Array(40 * 50)
  const antes = new Int8Array(40 * 50)
  let encendidas = 0
  let cambios = 0
  let cuadros = 0
  for (let t = 0; t < segundos; t += 1 / 24) {
    antes.set(niv)
    avanzar(l, 1 / 24, ambiente, rnd)
    niveles(l, niv)
    for (let i = 0; i < niv.length; i++) {
      if (niv[i] >= 0) encendidas++
      if (niv[i] !== antes[i]) cambios++
    }
    cuadros++
  }
  return {
    l,
    niv,
    // fracción media de celdas encendidas
    media: encendidas / cuadros / niv.length,
    // luz que llega al ojo: celdas encendidas por la opacidad del lienzo
    luz: (encendidas / cuadros / niv.length) * ambiente.opacidad,
    // movimiento: fracción de celdas que cambian de brillo en cada cuadro
    movimiento: cambios / cuadros / niv.length,
  }
}

describe('lluvia de código', () => {
  it('misma semilla, misma lluvia (determinista)', () => {
    const a = simular(AMBIENTES.normal, 5, 42)
    const b = simular(AMBIENTES.normal, 5, 42)
    expect(Array.from(a.niv)).toEqual(Array.from(b.niv))
    expect(Array.from(a.l.glifo)).toEqual(Array.from(b.l.glifo))
  })

  it('los niveles de brillo y los glifos nunca se salen del atlas', () => {
    const letras = prepararPalabras(['Acceso condicional', 'PIM'], N_GLIFOS)
    const { l, niv } = simular({ ...AMBIENTES.normal, palabras: 1 }, 20, 3, letras)
    for (const n of niv) {
      expect(n).toBeGreaterThanOrEqual(-1)
      expect(n).toBeLessThan(NIVELES)
    }
    for (const g of l.glifo) expect(g).toBeLessThan(N_GLIFOS + GLIFOS_LETRAS.length)
  })

  it('en calma (leyendo o respondiendo) llega menos de la mitad de luz y de movimiento que en las pantallas de paso', () => {
    const normal = simular(AMBIENTES.normal, 30)
    const calma = simular(AMBIENTES.calma, 30)
    expect(calma.luz).toBeLessThan(normal.luz * 0.4)
    expect(calma.movimiento).toBeLessThan(normal.movimiento * 0.5)
    expect(calma.media).toBeLessThan(normal.media)
    expect(AMBIENTES.calma.palabras).toBe(0) // nada que leer en el fondo mientras lees
  })

  it('el ajuste "suave" es todavía más tranquilo que la calma', () => {
    const calma = simular(AMBIENTES.calma, 30)
    const suave = simular(AMBIENTES.suave, 30)
    expect(suave.luz).toBeLessThan(calma.luz)
    expect(suave.movimiento).toBeLessThanOrEqual(calma.movimiento)
  })

  it('las gotas de una columna nunca se pisan', () => {
    const { l } = simular(AMBIENTES.normal, 30, 11)
    for (const col of l.cols) {
      for (let k = 1; k < col.gotas.length; k++) {
        const arriba = col.gotas[k]
        const abajo = col.gotas[k - 1]
        expect(abajo.y - abajo.largo).toBeGreaterThan(arriba.y)
      }
    }
  })

  it('las gotas viejas se retiran: la memoria no crece', () => {
    const { l } = simular(AMBIENTES.normal, 120, 5)
    const total = l.cols.reduce((n, c) => n + c.gotas.length, 0)
    expect(total).toBeLessThan(40 * 8)
  })

  it('una ráfaga de acierto enciende columnas al instante', () => {
    const rnd = azar(9)
    const l = crearLluvia({ columnas: 40, filas: 50, nGlifos: N_GLIFOS, rnd })
    const antes = l.cols.reduce((n, c) => n + c.gotas.length, 0)
    rafaga(l, PULSOS.nivel.rafaga, PULSOS.nivel, rnd)
    const despues = l.cols.reduce((n, c) => n + c.gotas.length, 0)
    expect(despues - antes).toBeGreaterThan(40 * 0.4)
  })

  it('revela términos aprendidos como palabras verticales', () => {
    const letras = prepararPalabras(['PIM'], N_GLIFOS)
    const { niv } = simular({ ...AMBIENTES.normal, palabras: 1 }, 12, 21, letras)
    expect(Array.from(niv).some((n) => n === NIVEL_PALABRA)).toBe(true)
  })
})

describe('palabras que revela la lluvia', () => {
  const texto = (palabras) => palabras.map((w) => w.map((i) => GLIFOS_LETRAS[i]).join(''))

  it('mayúsculas, sin tildes, palabra a palabra, sin palabras vacías', () => {
    expect(texto(prepararPalabras(['licencia por grupo', 'Autenticación'], 0))).toEqual(['LICENCIA', 'GRUPO', 'AUTENTICACION'])
  })
  it('conserva la ñ y los números', () => {
    expect(texto(prepararPalabras(['contraseña', 'FIDO2'], 0))).toEqual(['CONTRASEÑA', 'FIDO2'])
  })
  it('descarta lo muy corto, lo muy largo y los repetidos', () => {
    expect(texto(prepararPalabras(['a', 'MF', 'PIM', 'pim', 'supercalifragilisticoespialidoso'], 0))).toEqual(['PIM'])
  })
  it('todas las letras existen en el atlas', () => {
    const p = prepararPalabras(['Acceso condicional (CA) – señales/riesgo', 'B2B y B2C'], 100)
    for (const w of p) for (const i of w) expect(i).toBeGreaterThanOrEqual(100)
  })
})
