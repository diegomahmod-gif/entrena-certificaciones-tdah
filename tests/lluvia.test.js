// La lluvia de código es decoración, pero decoración que no puede fallar ni
// distraer: estas pruebas fijan lo que la hace segura.
import { describe, expect, it } from 'vitest'
import {
  AMBIENTES,
  CALIDADES,
  GLIFOS_KANA,
  GLIFOS_LETRAS,
  GLIFOS_OTROS,
  NIVELES,
  NIVEL_PALABRA,
  PULSOS,
  avanzar,
  azar,
  crearLluvia,
  crearRegulador,
  fpsDe,
  niveles,
  parametros,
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

describe('ambiente y pulsos', () => {
  it('fuera de un pulso manda el ambiente; un ambiente desconocido cae en el normal', () => {
    expect(parametros('calma', null, 0)).toBe(AMBIENTES.calma)
    expect(parametros('suave', null, 0)).toBe(AMBIENTES.suave)
    expect(parametros('no-existe', null, 0)).toBe(AMBIENTES.normal)
  })
  it('durante un pulso de acierto la lluvia corre y se enciende aunque estés en calma', () => {
    const p = parametros('calma', { tipo: 'exito', hasta: 1000 }, 500)
    expect(p.velocidad).toBe(PULSOS.exito.velocidad)
    expect(p.hueco).toBe(PULSOS.exito.hueco)
    expect(p.opacidad).toBe(1)
    expect(p.mutacion).toBe(AMBIENTES.calma.mutacion)
  })
  it('el pulso se acaba solo y uno desconocido no hace nada', () => {
    expect(parametros('calma', { tipo: 'exito', hasta: 1000 }, 1000)).toBe(AMBIENTES.calma)
    expect(parametros('calma', { tipo: 'no-existe', hasta: 1000 }, 500)).toBe(AMBIENTES.calma)
  })
  it('con el ajuste "suave" el pulso se nota menos', () => {
    const p = parametros('suave', { tipo: 'exito', hasta: 1000 }, 500)
    expect(p.opacidad).toBeCloseTo(0.6)
    expect(p.opacidad).toBeGreaterThan(AMBIENTES.suave.opacidad)
  })
})

describe('calidades y regulador', () => {
  it('cada calidad es igual o más barata que la anterior y ninguna deja la lluvia parada', () => {
    for (let i = 0; i < CALIDADES.length; i++) {
      const q = CALIDADES[i]
      expect(q.fpsCalma).toBeGreaterThan(0)
      expect(q.fpsCalma).toBeLessThanOrEqual(q.fps / 2)
      if (!i) continue
      const antes = CALIDADES[i - 1]
      expect(q.dpr).toBeLessThanOrEqual(antes.dpr)
      expect(q.fps).toBeLessThanOrEqual(antes.fps)
      // Coste relativo: píxeles (dpr al cuadrado) por cuadros por segundo.
      expect(q.dpr * q.dpr * q.fps).toBeLessThan(antes.dpr * antes.dpr * antes.fps)
    }
  })
  it('en calma va a la mitad de cuadros, salvo durante un pulso', () => {
    expect(fpsDe(0)).toBe(24)
    expect(fpsDe(0, { calma: true })).toBe(12)
    expect(fpsDe(0, { calma: true, pulso: true })).toBe(24)
  })
  it('un nivel fuera de rango no rompe nada', () => {
    expect(fpsDe(-3)).toBe(CALIDADES[0].fps)
    expect(fpsDe(99)).toBe(CALIDADES[CALIDADES.length - 1].fps)
    expect(fpsDe(undefined)).toBe(CALIDADES[0].fps)
    expect(crearRegulador({ nivel: 99 }).nivel).toBe(CALIDADES.length - 1)
    expect(crearRegulador({ nivel: -1 }).nivel).toBe(0)
  })

  const M = 12 // cuadros por ventana
  const ventana = (r, carga) => {
    let bajo = false
    for (let i = 0; i < M; i++) bajo = r.medir(carga) || bajo
    return bajo
  }
  it('si la lluvia cabe en su presupuesto, la calidad no se toca', () => {
    const r = crearRegulador({ presupuesto: 0.2, muestras: M })
    for (let i = 0; i < 10; i++) expect(ventana(r, 0.12)).toBe(false)
    expect(r.nivel).toBe(0)
  })
  it('baja tras dos ventanas seguidas por encima del presupuesto', () => {
    const r = crearRegulador({ presupuesto: 0.2, muestras: M })
    expect(ventana(r, 0.3)).toBe(false)
    expect(r.nivel).toBe(0)
    expect(ventana(r, 0.3)).toBe(true)
    expect(r.nivel).toBe(1)
  })
  it('si va muy pasada, salta de una vez al nivel que debería caber', () => {
    // Carga 0,5: el nivel 1 (menos de la mitad de coste) aún no cabría; el 2 sí.
    const r = crearRegulador({ presupuesto: 0.2, muestras: M })
    ventana(r, 0.5)
    expect(ventana(r, 0.5)).toBe(true)
    expect(r.nivel).toBe(2)
    // Carga enorme: directo al más barato.
    const s = crearRegulador({ presupuesto: 0.2, muestras: M })
    ventana(s, 4)
    expect(ventana(s, 4)).toBe(true)
    expect(s.nivel).toBe(CALIDADES.length - 1)
  })
  it('un tirón suelto no cuenta: decide la mediana y hacen falta ventanas seguidas', () => {
    const r = crearRegulador({ presupuesto: 0.2, muestras: M })
    // 5 cuadros carísimos de 12: la mediana sigue siendo buena.
    for (let v = 0; v < 6; v++) {
      for (let i = 0; i < 5; i++) expect(r.medir(5)).toBe(false)
      for (let i = 0; i < 7; i++) expect(r.medir(0.05)).toBe(false)
    }
    // Una ventana mala entre dos buenas tampoco baja.
    for (let v = 0; v < 4; v++) {
      expect(ventana(r, 0.9)).toBe(false)
      expect(ventana(r, 0.05)).toBe(false)
    }
    expect(r.nivel).toBe(0)
  })
  it('nunca baja de la calidad más barata ni sube sola', () => {
    const r = crearRegulador({ presupuesto: 0.2, muestras: M })
    for (let i = 0; i < 40; i++) ventana(r, 3)
    expect(r.nivel).toBe(CALIDADES.length - 1)
    for (let i = 0; i < 40; i++) ventana(r, 0.01)
    expect(r.nivel).toBe(CALIDADES.length - 1)
  })
  it('ignora medidas sin sentido', () => {
    const r = crearRegulador({ presupuesto: 0.2 })
    for (let i = 0; i < 100; i++) expect(r.medir(NaN)).toBe(false)
    for (let i = 0; i < 100; i++) expect(r.medir(-1)).toBe(false)
    expect(r.nivel).toBe(0)
  })
})
