// Párrafos cortos de la lección y ayudas que dependen del aparato.
import { describe, it, expect } from 'vitest'
import { frases, parrafos } from '../src/lib/texto.js'
import { AYUDA_VOZ, idiomaDictado, plataforma } from '../src/lib/plataforma.js'
import { cargarExamenes } from '../src/lib/contenido.js'
import { bloquesDeLeccion, leccionDe } from '../src/lib/aprendizaje.js'

describe('frases', () => {
  it('corta tras punto, interrogación o exclamación seguidos de frase nueva', () => {
    expect(frases('Uno es así. ¿Dos también? ¡Claro! Tres.')).toEqual(['Uno es así.', '¿Dos también?', '¡Claro!', 'Tres.'])
  })

  it('no rompe versiones, dominios ni abreviaturas', () => {
    expect(frases('OAuth 2.0 da permisos. Escribe a nombre@gmail.com hoy.')).toEqual([
      'OAuth 2.0 da permisos.',
      'Escribe a nombre@gmail.com hoy.',
    ])
    expect(frases('Usa un grupo, p. ej. Ventas, y asígnalo. Luego revisa.')).toEqual([
      'Usa un grupo, p. ej. Ventas, y asígnalo.',
      'Luego revisa.',
    ])
    expect(frases('Zonas vs. Regiones: no es lo mismo. Mira el mapa.')).toEqual([
      'Zonas vs. Regiones: no es lo mismo.',
      'Mira el mapa.',
    ])
  })

  it('aguanta vacío, nulo y texto sin punto final', () => {
    expect(frases('')).toEqual([])
    expect(frases(null)).toEqual([])
    expect(frases('  sin punto  ')).toEqual(['sin punto'])
  })
})

describe('parrafos', () => {
  it('agrupa de dos en dos frases', () => {
    expect(parrafos('A uno. B dos. C tres. D cuatro. E cinco.')).toEqual(['A uno. B dos.', 'C tres. D cuatro.', 'E cinco.'])
  })

  it('una frase larga va sola en su párrafo', () => {
    const larga = 'Esta frase es larga ' + 'y sigue '.repeat(30) + 'hasta aquí.'
    expect(parrafos(`${larga} Corta.`)).toEqual([larga, 'Corta.'])
  })

  it('no pierde ni cambia texto: al unir los párrafos queda el original', () => {
    const cursos = cargarExamenes()
    let lecciones = 0
    for (const curso of cursos) {
      for (const d of curso.datos.dominios) {
        const resumen = leccionDe(d).resumen
        if (!resumen) continue
        lecciones += 1
        const original = resumen.replace(/\s+/g, ' ').trim()
        const trozos = parrafos(resumen)
        expect(trozos.join(' ')).toBe(original)
        for (const t of trozos) expect(t.length).toBeGreaterThan(0)
      }
    }
    expect(lecciones).toBeGreaterThanOrEqual(20)
  })

  it('en los cursos reales, ningún párrafo del resumen pasa de dos frases', () => {
    for (const curso of cargarExamenes()) {
      for (const d of curso.datos.dominios) {
        for (const t of parrafos(leccionDe(d).resumen)) expect(frases(t).length).toBeLessThanOrEqual(2)
      }
    }
  })
})

describe('plataforma', () => {
  const nav = (userAgent, maxTouchPoints = 0) => ({ userAgent, maxTouchPoints })

  it('reconoce el aparato por el agente de usuario', () => {
    expect(plataforma(nav('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131 Mobile'))).toBe('android')
    expect(plataforma(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1'))).toBe('ios')
    expect(plataforma(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131'))).toBe('windows')
    expect(plataforma(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'))).toBe('mac')
    expect(plataforma(nav('Mozilla/5.0 (X11; Linux x86_64) Firefox/133'))).toBe('otro')
  })

  it('el iPad que se presenta como Mac se distingue por la pantalla táctil', () => {
    expect(plataforma(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5))).toBe('ios')
  })

  it('sin navegador no falla', () => {
    expect(plataforma(null)).toBe('otro')
  })

  it('hay ayuda de voz para cada aparato, y ninguna manda instalar voz de España', () => {
    for (const p of ['windows', 'android', 'ios', 'mac', 'otro']) {
      expect(AYUDA_VOZ[p].length).toBeGreaterThan(20)
      expect(AYUDA_VOZ[p]).not.toMatch(/España/)
    }
  })
})

describe('idiomaDictado', () => {
  it('usa el español que tenga el navegador, con su región', () => {
    expect(idiomaDictado({ languages: ['fr-CH', 'es-MX', 'en'] })).toBe('es-MX')
    expect(idiomaDictado({ languages: ['es-419'] })).toBe('es-419')
  })

  it('sin español con región en el navegador, el de Colombia', () => {
    expect(idiomaDictado({ languages: ['fr-CH', 'fr', 'en-US'] })).toBe('es-CO')
    expect(idiomaDictado({ languages: ['es'] })).toBe('es-CO')
    expect(idiomaDictado({ language: 'de-CH' })).toBe('es-CO')
    expect(idiomaDictado(null)).toBe('es-CO')
  })
})

describe('bloquesDeLeccion', () => {
  it('una lección completa se lee en cuatro bloques, en orden', () => {
    const b = bloquesDeLeccion({ gancho: 'g', resumen: 'r', puntos: ['1', '2', '3'], analogia: 'a', ejemplo: 'e', trampas: ['t'] })
    expect(b.map((x) => x.tipo)).toEqual(['idea', 'puntos', 'ejemplo', 'trampas'])
    expect(b[1].titulo).toBe('Lo esencial')
    expect(b[2].rotulo).toBe('un ejemplo de tu mundo')
  })

  it('muchos puntos se reparten en grupos parejos de cuatro como mucho', () => {
    const puntos = (n) => Array.from({ length: n }, (_, i) => String(i))
    const tamanos = (n) => bloquesDeLeccion({ puntos: puntos(n) }).map((x) => x.puntos.length)
    expect(tamanos(4)).toEqual([4])
    expect(tamanos(5)).toEqual([3, 2])
    expect(tamanos(8)).toEqual([4, 4])
    expect(tamanos(9)).toEqual([3, 3, 3])
    const b = bloquesDeLeccion({ puntos: puntos(8) })
    expect(b[0].titulo).toBe('Lo esencial (1 de 2)')
    expect(b[1].rotulo).toBe('más de lo esencial')
    expect(b.flatMap((x) => x.puntos)).toEqual(puntos(8))
  })

  it('no inventa bloques vacíos', () => {
    expect(bloquesDeLeccion({})).toEqual([])
    expect(bloquesDeLeccion({ analogia: 'a' }).map((x) => x.rotulo)).toEqual(['una imagen para recordarlo'])
  })

  it('en los cursos reales toda lección tiene al menos un bloque y ninguno pasa de cuatro puntos', () => {
    for (const curso of cargarExamenes()) {
      for (const d of curso.datos.dominios) {
        const b = bloquesDeLeccion(leccionDe(d))
        expect(b.length, `${curso.meta.codigo} ${d.id}`).toBeGreaterThan(0)
        for (const x of b) if (x.tipo === 'puntos') expect(x.puntos.length).toBeLessThanOrEqual(4)
      }
    }
  })

  it('la lección de respaldo de los cursos antiguos lista sus subtemas en vez de una frase larga', () => {
    const l = leccionDe({ dominio: 'X', subtemas: ['a', 'b'], flashcards: [] })
    expect(l.temas).toEqual(['a', 'b'])
    expect(l.resumen).toBe('')
  })
})
