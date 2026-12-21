// Inicio con un progreso antiguo de verdad. El 21.12.2026 el Chrome de Diego
// guardaba esto desde el 7 de julio: una sesión de AZ-900 a medias y una racha
// de 1 día. Con eso, la tarjeta de la misión decía "Reanudar (quedan 7)" en
// TODOS los cursos y el tema nuevo de AI-FLUENCY no aparecía nunca.
import { describe, expect, it } from 'vitest'
import { sesionVigente } from '../src/lib/sessionBuilder.js'
import { actualizarRacha, rachaViva } from '../src/lib/xp.js'
import { migrar } from '../src/lib/storage.js'
import { misionDelDia } from '../src/lib/aprendizaje.js'
import { cargarExamenes } from '../src/lib/contenido.js'

const item = (id, tipo) => ({ id, tipo, dominioId: 'az900-d1' })
const DE_JULIO = {
  schemaVersion: 1,
  ajustes: { tamanoSesion: 10, tema: 'oscuro', pomodoroTrabajo: 25, pomodoroDescanso: 5 },
  examenActivo: 'AZ-900',
  examenes: {
    'PL-300': { xp: 10, leitner: { 'pl300-d1-f01': { itemId: 'pl300-d1-f01', box: 1, lapses: 1, lastSeen: '2026-07-07', nextReview: '2026-07-07' } } },
    'AZ-900': {
      xp: 40,
      leitner: {
        'az900-d1-f01': { itemId: 'az900-d1-f01', box: 2, lapses: 0, lastSeen: '2026-07-07', nextReview: '2026-07-08' },
        'az900-d1-q01': { itemId: 'az900-d1-q01', box: 2, lapses: 0, lastSeen: '2026-07-07', nextReview: '2026-07-08' },
        'az900-d1-s01': { itemId: 'az900-d1-s01', box: 1, lapses: 0, lastSeen: '2026-07-07', nextReview: '2026-07-07' },
      },
    },
  },
  sesion: {
    examen: 'AZ-900',
    modo: 'repaso',
    dominioId: null,
    items: [
      item('az900-d1-f01', 'flashcard'), item('az900-d1-q01', 'pregunta'), item('az900-d1-s01', 'escenario'),
      item('az900-d1-f02', 'flashcard'), item('az900-d1-q02', 'pregunta'), item('az900-d1-s02', 'escenario'),
      item('az900-d1-f03', 'flashcard'), item('az900-d1-q03', 'pregunta'), item('az900-d1-s03', 'escenario'),
      item('az900-d1-f04', 'flashcard'),
    ],
    indice: 3,
    respondidos: 3,
    aciertos: 2,
    xpGanado: 40,
    terminada: false,
  },
  racha: { dias: 1, ultimoDia: '2026-07-07' },
}
const HOY = '2026-12-22'

describe('sesión a medias', () => {
  const estado = migrar(structuredClone(DE_JULIO))

  it('la sesión olvidada en julio ya no cuenta: caduca', () => {
    expect(sesionVigente(estado.sesion, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente(estado.sesion, 'AI-FLUENCY', HOY)).toBe(false)
  })

  it('una sesión empezada hoy en este curso sí se puede reanudar', () => {
    const deHoy = { ...estado.sesion, fecha: HOY }
    expect(sesionVigente(deHoy, 'AZ-900', HOY)).toBe(true)
  })

  it('...pero no tapa la misión de otro curso, ni vale al día siguiente', () => {
    const deHoy = { ...estado.sesion, fecha: HOY }
    expect(sesionVigente(deHoy, 'AI-FLUENCY', HOY)).toBe(false)
    expect(sesionVigente(deHoy, 'AZ-900', '2026-12-23')).toBe(false)
  })

  it('terminada, vacía o inexistente: no hay nada que reanudar', () => {
    expect(sesionVigente(null, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente(undefined, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente({ examen: 'AZ-900', fecha: HOY, items: [], indice: 0 }, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente({ ...estado.sesion, fecha: HOY, terminada: true }, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente({ ...estado.sesion, fecha: HOY, indice: 10 }, 'AZ-900', HOY)).toBe(false)
    expect(sesionVigente({ examen: 'AZ-900', fecha: HOY, indice: 0 }, 'AZ-900', HOY)).toBe(false)
  })
})

describe('misión de hoy con el progreso de julio', () => {
  const estado = migrar(structuredClone(DE_JULIO))
  const cursos = cargarExamenes()
  const ahora = new Date(2026, 11, 22, 7, 30)

  it('en AZ-900 toca repasar lo que venció en julio', () => {
    const m = misionDelDia(estado, cursos, 'AZ-900', ahora)
    expect(m.tipo).toBe('repaso')
    expect(m.cantidad).toBe(3)
  })

  it('dice cuántas tarjetas tocan, en singular si es una sola', () => {
    expect(misionDelDia(estado, cursos, 'AZ-900', ahora).texto).toBe('Repasa 3 tarjetas de AZ-900 antes de que se te olviden')
    expect(misionDelDia(estado, cursos, 'PL-300', ahora).texto).toBe('Repasa 1 tarjeta de PL-300 antes de que se te olvide')
  })

  it('en AI-FLUENCY la misión es el tema nuevo de pares que confunde', () => {
    const m = misionDelDia(estado, cursos, 'AI-FLUENCY', ahora)
    expect(m).toMatchObject({ tipo: 'aprender', codigo: 'AI-FLUENCY', dominioId: 'aif-d7' })
    expect(m.texto).toBe('Aprende: Pares que confundo (repaso)')
  })

  it('en SC-300 y AZ-104, sus dos prioridades, hay misión de aprender', () => {
    for (const c of ['SC-300', 'AZ-104']) expect(misionDelDia(estado, cursos, c, ahora).tipo, c).toBe('aprender')
  })
})

describe('racha viva', () => {
  it('la racha de julio ya no se enseña en diciembre', () => {
    expect(rachaViva(DE_JULIO.racha, HOY)).toBe(0)
  })

  it('aguanta hasta 2 días de descanso, igual que al sumar', () => {
    const r = { dias: 5, ultimoDia: '2026-12-19' }
    expect(rachaViva(r, '2026-12-19')).toBe(5)
    expect(rachaViva(r, '2026-12-20')).toBe(5)
    expect(rachaViva(r, '2026-12-22')).toBe(5) // 2 días sin actividad: congelada
    expect(actualizarRacha(r, '2026-12-22').dias).toBe(6)
    expect(rachaViva(r, '2026-12-23')).toBe(0) // 3 días: perdida
    expect(actualizarRacha(r, '2026-12-23').dias).toBe(1)
  })

  it('sin racha no hay nada que enseñar', () => {
    expect(rachaViva(null, HOY)).toBe(0)
    expect(rachaViva({ dias: 0, ultimoDia: null }, HOY)).toBe(0)
  })
})
