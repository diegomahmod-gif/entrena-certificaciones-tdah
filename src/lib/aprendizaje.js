// Modo Aprender: enseñar ANTES de preguntar.
// Ciclo por dominio: pre-test corto (2) -> lección -> "explícalo tú" -> quiz (5, umbral 80 %).
// Estado: estado.aprendizaje[codigo][dominioId] = { estado, mejor, intentos, fecha, explicacion }

import { estaVencido } from './leitner.js'
import { aplanarItems } from './sessionBuilder.js'

export const UMBRAL_APRENDIDO = 0.8
export const N_PRETEST = 2
export const N_QUIZ = 5

/** Minúsculas y sin tildes, para comparar palabras clave sin exigir ortografía. */
export function normalizar(texto) {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

const VACIAS = new Set(['por', 'para', 'con', 'sin', 'del', 'las', 'los', 'una', 'uno', 'que', 'the', 'and', 'de', 'el', 'la', 'en', 'y', 'o', 'a'])

/** Raíces de una clave: palabras significativas recortadas a 5 letras ("licencias" -> "licen"). */
function raices(clave) {
  return normalizar(clave)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && (w.length >= 3 || /\d/.test(w)) && !VACIAS.has(w))
    .map((w) => w.slice(0, 5))
}

/**
 * Compara la explicación de Diego con las ideas clave del dominio.
 * Tolerante: sin tildes, singular/plural y orden libre. Una clave de varias
 * palabras cuenta si aparecen todas sus raíces en cualquier parte del texto.
 */
export function evaluarExplicacion(texto, claves = []) {
  const t = normalizar(texto)
  const encontradas = []
  const faltan = []
  for (const clave of claves) {
    const r = raices(clave)
    const ok = r.length ? r.every((x) => t.includes(x)) : t.includes(normalizar(clave))
    if (ok) encontradas.push(clave)
    else faltan.push(clave)
  }
  const pct = claves.length ? encontradas.length / claves.length : 0
  return { encontradas, faltan, pct }
}

/** Lección del dominio; si el curso no la trae, se construye con sus flashcards. */
export function leccionDe(dominio) {
  if (dominio.leccion) return dominio.leccion
  const fc = dominio.flashcards || []
  return {
    gancho: `Vamos con: ${dominio.dominio}.`,
    resumen: '',
    // Los subtemas se muestran como lista ("Este tema cubre"), no en una frase larga.
    temas: dominio.subtemas || [],
    puntos: fc.slice(0, 8).map((f) => `${f.concepto}: ${f.explicacion}`),
    analogia: '',
    ejemplo: '',
    trampas: [],
    explicaloTu: `Explica con tus palabras las ideas principales de "${dominio.dominio}".`,
    claves: [],
  }
}

/**
 * Trozos en que se lee una lección, uno cada vez (un muro de texto no se lee):
 * la idea, lo esencial (en grupos de pocos puntos), el ejemplo y las trampas.
 * `rotulo` es lo que anuncia el botón "Sigue: ..." del bloque anterior.
 */
export function bloquesDeLeccion(lec, { maxPuntos = 4 } = {}) {
  const bloques = []
  if (lec.gancho || lec.resumen || lec.temas?.length) bloques.push({ id: 'idea', tipo: 'idea' })
  const puntos = lec.puntos || []
  const grupos = Math.ceil(puntos.length / maxPuntos)
  const porGrupo = grupos ? Math.ceil(puntos.length / grupos) : 0
  for (let i = 0; i < grupos; i++) {
    bloques.push({
      id: `esencial-${i}`,
      tipo: 'puntos',
      rotulo: i === 0 ? 'lo esencial' : 'más de lo esencial',
      titulo: grupos > 1 ? `Lo esencial (${i + 1} de ${grupos})` : 'Lo esencial',
      puntos: puntos.slice(i * porGrupo, (i + 1) * porGrupo),
    })
  }
  if (lec.analogia || lec.ejemplo) {
    bloques.push({ id: 'ejemplo', tipo: 'ejemplo', rotulo: lec.ejemplo ? 'un ejemplo de tu mundo' : 'una imagen para recordarlo' })
  }
  if (lec.trampas?.length) bloques.push({ id: 'trampas', tipo: 'trampas', rotulo: 'las trampas del examen' })
  return bloques
}

export function datosAprendizaje(estado, codigo, dominioId) {
  return estado.aprendizaje?.[codigo]?.[dominioId] ?? { estado: 'nuevo', mejor: 0, intentos: 0 }
}

/** Primer dominio aún no aprendido (en el orden del curso), o null si todos lo están. */
export function siguienteDominio(curso, estado, codigo) {
  return (
    curso.dominios.find((d) => datosAprendizaje(estado, codigo, d.id).estado !== 'aprendido') ?? null
  )
}

function barajar(lista) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

/** Elige n preguntas del dominio, sin repetir las de `excluir`. */
export function elegirPreguntas(dominio, n, excluir = []) {
  const libres = (dominio.preguntas || []).filter((p) => !excluir.includes(p.id))
  return barajar(libres).slice(0, n)
}

/** Items vencidos de un curso según su Leitner. */
export function vencidosDe(curso, leitner = {}, ahora = new Date()) {
  return aplanarItems(curso).filter((it) => leitner[it.id] && estaVencido(leitner[it.id], ahora)).length
}

/**
 * Misión del día: la app decide. Prioridad:
 * 1) repaso vencido del curso activo (lo que se olvida primero),
 * 2) siguiente dominio por aprender del curso activo,
 * 3) repaso vencido de otro curso.
 */
export function misionDelDia(estado, cursos, codigoActivo, ahora = new Date()) {
  const activo = cursos.find((c) => c.meta.codigo === codigoActivo)
  if (!activo) return null
  const leitner = estado.examenes?.[codigoActivo]?.leitner ?? {}
  const vencidos = vencidosDe(activo.datos, leitner, ahora)
  if (vencidos > 0) {
    const k = Math.min(vencidos, estado.ajustes?.tamanoSesion ?? 10)
    return { tipo: 'repaso', codigo: codigoActivo, cantidad: vencidos, texto: `Repasa ${k} ${k === 1 ? 'tarjeta' : 'tarjetas'} de ${codigoActivo} antes de que se te ${k === 1 ? 'olvide' : 'olviden'}` }
  }
  const dom = siguienteDominio(activo.datos, estado, codigoActivo)
  if (dom) {
    return { tipo: 'aprender', codigo: codigoActivo, dominioId: dom.id, texto: `Aprende: ${dom.dominio}` }
  }
  for (const c of cursos) {
    const v = vencidosDe(c.datos, estado.examenes?.[c.meta.codigo]?.leitner ?? {}, ahora)
    if (v > 0) return { tipo: 'repaso', codigo: c.meta.codigo, cantidad: v, texto: `Repasa ${c.meta.codigo}: ${v} ${v === 1 ? 'tarjeta vencida' : 'tarjetas vencidas'}` }
  }
  return { tipo: 'libre', codigo: codigoActivo, texto: 'Todo al día. Una Ráfaga o un Reel para mantener el nivel' }
}
