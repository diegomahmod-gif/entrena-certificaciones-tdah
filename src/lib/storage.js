// Capa localStorage: todo el estado del usuario vive bajo una única clave
// versionada para poder migrar en el futuro.

export const CLAVE_RAIZ = 'certtrainer.v1'
export const SCHEMA_VERSION = 1

function almacen() {
  return globalThis.localStorage
}

/** Estado inicial por defecto. */
export function estadoInicial() {
  return {
    schemaVersion: SCHEMA_VERSION,
    ajustes: {
      tamanoSesion: 10,
      tema: 'oscuro',
      pomodoroTrabajo: 25,
      pomodoroDescanso: 5,
      // Lluvia de fondo: null = automática (viva, o quieta si el sistema pide
      // menos movimiento), 'viva' | 'suave' | 'apagada'.
      lluvia: null,
      // Voz del navegador preferida (id) y velocidad de lectura.
      vozPreferida: null,
      vozVelocidad: 1,
    },
    examenActivo: null,
    // { [codigo]: { xp: number, leitner: { [itemId]: entradaLeitner } } }
    examenes: {},
    // { [codigo]: { rating, record, carreras, ratingsPregunta, mejorCombo } }
    rafaga: {},
    // Sesión en curso o null. Persistida para poder reanudar tras recargar.
    sesion: null,
    racha: { dias: 0, ultimoDia: null },
    // { [codigo]: { [dominioId]: { estado, mejor, intentos, fecha, explicacion } } }
    aprendizaje: {},
    // Modo Reel: { mejorRacha, jugadas, voz, auto }. auto = pasa solo a la siguiente.
    reel: { mejorRacha: 0, jugadas: 0, voz: true, auto: true },
    // Modo Arena: { [codigo]: { rating, nivel, etapa, superados, q, hoy... } } (lib/arena.js).
    arena: {},
  }
}

const esObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const objeto = (x) => (esObjeto(x) ? x : {})
const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Migra un objeto crudo leído de localStorage (o de un archivo importado) al
 * esquema actual. Nunca devuelve algo que rompa la app: cada parte que no
 * tenga la forma esperada se sustituye por su valor por defecto. Un archivo
 * con "examenes": null dejaba la pantalla en blanco para siempre.
 */
export function migrar(crudo) {
  if (!esObjeto(crudo)) return estadoInicial()
  // Versión desconocida (futura o corrupta): no arriesgamos, estado limpio.
  if (crudo.schemaVersion !== SCHEMA_VERSION) return estadoInicial()

  const base = estadoInicial()
  const examenes = {}
  for (const [codigo, v] of Object.entries(objeto(crudo.examenes))) {
    if (!esObjeto(v)) continue
    examenes[codigo] = { ...v, xp: Number.isFinite(v.xp) ? Math.max(0, v.xp) : 0, leitner: objeto(v.leitner) }
  }
  const soloObjetos = (x) => Object.fromEntries(Object.entries(objeto(x)).filter(([, v]) => esObjeto(v)))

  const ajustes = { ...base.ajustes, ...objeto(crudo.ajustes) }
  if (![5, 10, 15].includes(ajustes.tamanoSesion)) ajustes.tamanoSesion = base.ajustes.tamanoSesion

  const r = objeto(crudo.racha)
  const racha = {
    dias: Number.isFinite(r.dias) && r.dias > 0 ? Math.floor(r.dias) : 0,
    ultimoDia: typeof r.ultimoDia === 'string' && FECHA.test(r.ultimoDia) ? r.ultimoDia : null,
  }
  if (!racha.ultimoDia) racha.dias = 0

  const ses = crudo.sesion
  const sesion =
    esObjeto(ses) &&
    typeof ses.examen === 'string' &&
    Array.isArray(ses.items) &&
    ses.items.every((it) => esObjeto(it) && typeof it.id === 'string') &&
    Number.isInteger(ses.indice) &&
    ses.indice >= 0
      ? ses
      : null

  const reel = { ...base.reel, ...objeto(crudo.reel) }
  for (const k of ['mejorRacha', 'jugadas']) if (!Number.isFinite(reel[k])) reel[k] = 0

  return {
    ...base,
    ...crudo,
    schemaVersion: SCHEMA_VERSION,
    ajustes,
    examenActivo: typeof crudo.examenActivo === 'string' ? crudo.examenActivo : null,
    examenes,
    rafaga: soloObjetos(crudo.rafaga),
    sesion,
    racha,
    aprendizaje: soloObjetos(crudo.aprendizaje),
    reel,
    arena: soloObjetos(crudo.arena),
  }
}

/** Carga el estado desde localStorage (o el inicial si no existe/está corrupto). */
export function cargar() {
  try {
    const texto = almacen().getItem(CLAVE_RAIZ)
    if (!texto) return estadoInicial()
    return migrar(JSON.parse(texto))
  } catch {
    return estadoInicial()
  }
}

/** Guarda el estado completo. Se llama tras CADA interacción. */
export function guardar(estado) {
  almacen().setItem(CLAVE_RAIZ, JSON.stringify(estado))
}

/** Serializa el estado para descarga (export de progreso). */
export function exportar(estado) {
  return JSON.stringify(estado, null, 2)
}

/**
 * Valida e importa un progreso exportado.
 * @throws {Error} si no es un progreso de esta app: JSON inválido, otra
 *   versión, o sin la parte de los cursos (importarlo borraría lo que hay).
 */
export function importar(texto) {
  let obj
  try {
    obj = JSON.parse(texto)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  if (!esObjeto(obj) || obj.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`no es un progreso de Estudio (schemaVersion ${SCHEMA_VERSION}).`)
  }
  if (!esObjeto(obj.examenes) || !esObjeto(obj.ajustes)) {
    throw new Error('al archivo le faltan partes (cursos o ajustes). No se ha cambiado nada.')
  }
  return migrar(obj)
}

/** Borra todo el progreso. */
export function reiniciar() {
  almacen().removeItem(CLAVE_RAIZ)
  return estadoInicial()
}
