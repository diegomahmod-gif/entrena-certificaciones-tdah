// ARENA. El temario convertido en una liga: duelos cortos contra rivales
// simulados, un camino de niveles con jefe y una clasificación.
//
// Reglas de diseño:
//  - No hay servidor ni otros jugadores: los rivales son bots con rating y
//    todo se guarda en el aparato, dentro del estado de la app.
//  - Jugar es estudiar: cada respuesta cuenta para el repaso espaciado y el XP
//    del curso, y lo fallado vuelve como "venganza" o como repaso.
//  - Perder no hunde: hay un piso de rating por liga y un escudo tras dos
//    derrotas seguidas.
//  - "No sé" siempre está. Cuenta como fallo, pero el jefe castiga menos al
//    que lo admite que al que adivina mal.
//
// Este archivo es solo lógica, sin pantalla ni reloj propio: el azar y la
// fecha entran por parámetro para poder probarlo todo.
import { calificar, estaVencido, hoyISO } from './leitner.js'
import { actualizarRacha, xpPorRespuesta } from './xp.js'

export const RATING_INICIAL = 800
export const PISO_BRONCE = 700
export const VIDA = 100
export const VIDA_JEFE_FINAL = 180
export const PREGUNTAS_DUELO = 5
export const PREGUNTAS_JEFE = 7
export const PREGUNTAS_JEFE_FINAL = 10
export const CASTIGO_JEFE = 34
export const CASTIGO_JEFE_NO_SE = 24
export const VICTORIAS_META = 3
export const REPASOS_PARA_DEFENSA = 5
export const DERROTAS_PARA_ESCUDO = 2
export const ETAPAS = ['entreno', 'rival', 'rival', 'jefe']
export const ETAPAS_FINAL = ['rival', 'rival', 'jefe']

const limitar = (x, min, max) => Math.min(max, Math.max(min, x))
const esObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const soloObjetos = (x) => Object.fromEntries(Object.entries(esObjeto(x) ? x : {}).filter(([, v]) => esObjeto(v)))
const entero = (x, defecto = 0) => (Number.isFinite(x) ? Math.max(0, Math.floor(x)) : defecto)

// ---------------------------------------------------------------- azar

/** Número de 32 bits a partir de un texto: la misma semilla, siempre. */
export function semilla(texto) {
  let h = 1779033703 ^ texto.length
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/** Generador de azar repetible (mulberry32): mismo número, misma secuencia. */
export function azarDe(n) {
  let a = n >>> 0
  return () => {
    a = (a + 1831565813) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function barajar(lista, azar = Math.random) {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

const sinRepetir = (preguntas) => {
  const vistos = new Set()
  return preguntas.filter((p) => (vistos.has(p.id) ? false : (vistos.add(p.id), true)))
}

// ---------------------------------------------------------------- ligas y rating

export const LIGAS = [
  { id: 'bronce', nombre: 'Bronce', min: 750 },
  { id: 'plata', nombre: 'Plata', min: 900 },
  { id: 'oro', nombre: 'Oro', min: 1050 },
  { id: 'platino', nombre: 'Platino', min: 1200 },
  { id: 'diamante', nombre: 'Diamante', min: 1350 },
  { id: 'maestro', nombre: 'Maestro', min: 1500 },
  { id: 'leyenda', nombre: 'Leyenda', min: 1650 },
]
export const PUNTOS_DIVISION = 50
const DIVISIONES = ['I', 'II', 'III']

/**
 * Liga y división de un rating. Cada liga tiene tres divisiones de 50 puntos
 * (III la más baja); Leyenda no tiene. `rango` crece con cada división y sirve
 * para saber si hubo ascenso.
 */
export function liga(rating) {
  let indice = 0
  for (let i = 0; i < LIGAS.length; i++) if (rating >= LIGAS[i].min) indice = i
  const l = LIGAS[indice]
  if (indice === LIGAS.length - 1) {
    return { ...l, indice, division: null, etiqueta: l.nombre, piso: l.min, siguienteEn: null, progreso: 1, rango: indice * 3 }
  }
  const escalon = Math.min(2, Math.floor(Math.max(0, rating - l.min) / PUNTOS_DIVISION))
  const division = 3 - escalon
  const piso = l.min + escalon * PUNTOS_DIVISION
  return {
    ...l,
    indice,
    division,
    etiqueta: `${l.nombre} ${DIVISIONES[division - 1]}`,
    piso,
    siguienteEn: piso + PUNTOS_DIVISION,
    progreso: limitar((rating - piso) / PUNTOS_DIVISION, 0, 1),
    rango: indice * 3 + escalon,
  }
}

/** Por debajo de aquí no se baja: la entrada de la mejor liga que alcanzaste. */
export function pisoDeRating(mejorRating) {
  const l = liga(mejorRating)
  return l.indice === 0 ? PISO_BRONCE : LIGAS[l.indice].min
}

/** Probabilidad de ganar según la diferencia de rating (Elo). */
export function esperado(yo, rival) {
  return 1 / (1 + 10 ** ((rival - yo) / 400))
}

/** Los primeros 10 duelos mueven más el rating: te coloca rápido en tu sitio. */
export function factorK(duelos) {
  return duelos < 10 ? 32 : 24
}

export function deltaRating({ rating, ratingRival, resultado, duelos = 0, escudo = false, mejorRating = rating }) {
  const puntos = resultado === 'victoria' ? 1 : resultado === 'empate' ? 0.5 : 0
  let delta = Math.round(factorK(duelos) * (puntos - esperado(rating, ratingRival)))
  if (resultado === 'victoria') delta = Math.max(1, delta)
  if (resultado === 'derrota') delta = escudo ? 0 : Math.min(-1, delta)
  const piso = pisoDeRating(mejorRating)
  if (rating + delta < piso) delta = Math.min(0, piso - rating)
  return delta
}

// ---------------------------------------------------------------- rivales

export const RIVALES = [
  { nombre: 'NubeNinja', avatar: '🥷' },
  { nombre: 'Sr_Latencia', avatar: '🐢' },
  { nombre: 'KernelPanic', avatar: '😱' },
  { nombre: 'LaReinaDelRBAC', avatar: '👸' },
  { nombre: 'PingDeOro', avatar: '🏓' },
  { nombre: 'TokenTiger', avatar: '🐯' },
  { nombre: 'DNS_Dinamita', avatar: '🧨' },
  { nombre: 'xX_Subnet_Xx', avatar: '🕸️' },
  { nombre: 'Capitan_Kerberos', avatar: '🐕' },
  { nombre: 'TioPaaS', avatar: '🧔' },
  { nombre: 'LadyFirewall', avatar: '🧱' },
  { nombre: 'RootCauseRita', avatar: '🕵️‍♀️' },
  { nombre: '404_Paco', avatar: '🫥' },
  { nombre: 'ElPhisher', avatar: '🎣' },
  { nombre: 'MFA_Master', avatar: '🔐' },
  { nombre: 'SyncSamurai', avatar: '⚔️' },
  { nombre: 'DoñaGPO', avatar: '👵' },
  { nombre: 'BlobMonster', avatar: '👾' },
  { nombre: 'CapEx_Kid', avatar: '🧒' },
  { nombre: 'Tenant_Tornado', avatar: '🌪️' },
  { nombre: 'PIM_Pantera', avatar: '🐆' },
  { nombre: 'Zero_Trust_Zoe', avatar: '🦊' },
  { nombre: 'El_Failover', avatar: '🔁' },
  { nombre: 'HashHunter', avatar: '🏹' },
  { nombre: 'Conditional_Carl', avatar: '🤖' },
  { nombre: 'LaVNet', avatar: '🦑' },
  { nombre: 'Passkey_Pro', avatar: '🗝️' },
  { nombre: 'SAML_Sam', avatar: '🦝' },
  { nombre: 'DrDownTime', avatar: '🧟' },
  { nombre: 'OAuth_Olivia', avatar: '🦉' },
  { nombre: 'GuestGhost', avatar: '👻' },
  { nombre: 'Proxy_Pirata', avatar: '🏴‍☠️' },
  { nombre: 'Clúster_Kong', avatar: '🦍' },
  { nombre: 'Backup_Betty', avatar: '🐝' },
  { nombre: 'LordLatency', avatar: '🧛' },
  { nombre: 'ScriptKiddo', avatar: '🐣' },
]
const SUFIJOS = ['', ' II', ' III', ' IV', ' V']
const ELITE = 5

// Jefes para los cursos que todavía no tienen los suyos.
export const JEFES_GENERICOS = [
  { nombre: 'El Cortocircuito', emoji: '⚡' },
  { nombre: 'La Hidra', emoji: '🐉' },
  { nombre: 'El Laberinto', emoji: '🌀' },
  { nombre: 'El Intruso', emoji: '🥷' },
  { nombre: 'La Tormenta', emoji: '🌩️' },
  { nombre: 'El Coloso', emoji: '🗿' },
  { nombre: 'El Espejismo', emoji: '🎭' },
  { nombre: 'La Avalancha', emoji: '🏔️' },
]
export const JEFE_FINAL_GENERICO = {
  nombre: 'El Examinador',
  emoji: '🎓',
  frase: 'Diez preguntas de todo el temario. Tres errores y vuelves a empezar.',
}

/** Cuánto acierta un bot: del 45 % en 700 de rating a casi todo arriba. */
export function punteriaBot(rating) {
  return limitar(0.45 + (rating - 700) * 0.0005, 0.3, 0.97)
}

/** Qué parte del tiempo gasta un bot: cuanto más rating, más rápido. */
export function ritmoBot(rating) {
  return limitar(0.62 - (rating - 700) * 0.00027, 0.3, 0.7)
}

export function respuestasBot(rating, cuantas, azar = Math.random) {
  const punteria = punteriaBot(rating)
  const ritmo = ritmoBot(rating)
  return Array.from({ length: cuantas }, () => ({
    ok: azar() < punteria,
    fraccion: limitar(ritmo + (azar() - 0.5) * 0.36, 0.1, 0.96),
  }))
}

/** Tu fantasma responde como respondiste tú la última vez en cada pregunta. */
export function respuestasFantasma(preguntas, registro = {}, azar = Math.random) {
  return preguntas.map((p) => {
    const r = registro[p.id]
    if (!r) return { ok: azar() < 0.5, fraccion: 0.6 }
    return { ok: r.ok === 1, fraccion: limitar(r.f ?? 0.6, 0.1, 0.96) }
  })
}

/** Rating del rival de una etapa: sube del primer nivel (720) al último (1450). */
export function ratingDeEtapa(indiceNivel, totalNiveles, tipo, etapa = 0) {
  const avance = totalNiveles > 1 ? indiceNivel / (totalNiveles - 1) : 0
  const base = Math.round(720 + avance * 730)
  if (tipo === 'jefe') return base + 60
  return base + (etapa >= 2 ? 25 : 0)
}

/** Orden de los rivales de un curso: distinto en cada curso, fijo para siempre. */
function repartoDe(codigo) {
  return barajar(RIVALES, azarDe(semilla(`reparto|${codigo}`)))
}

// ---------------------------------------------------------------- niveles

/**
 * Nombre corto de un dominio para titular un nivel. Los dominios en inglés
 * traen su traducción entre paréntesis ("Describe cloud concepts (Conceptos de
 * nube)") y se usa esa; una aclaración en minúscula ("(lecciones 1-3)") se
 * quita, y de un título muy largo con dos puntos queda la primera parte.
 */
export function nombreCorto(dominio) {
  let texto = String(dominio ?? '').trim()
  const m = texto.match(/^(.*?)\s*\(([^)]+)\)\s*$/)
  if (m) texto = /^\p{Lu}/u.test(m[2]) ? m[2].trim() : m[1].trim()
  if (texto.length > 48 && texto.includes(': ')) texto = texto.split(': ')[0].trim()
  return texto
}

export function preguntasDe(datos) {
  const lista = []
  for (const d of datos?.dominios ?? []) for (const p of d.preguntas ?? []) lista.push({ ...p, dominioId: d.id })
  return lista
}

/**
 * El camino de un curso. Si el curso trae `arena.niveles`, cada nivel reúne las
 * preguntas marcadas con su id (o, si no hay ninguna, las de su dominio que no
 * estén marcadas). Si no, se arma solo: cada dominio se parte en niveles de
 * unas 10 preguntas. Con dos niveles o más y 20 preguntas hay examen final.
 */
export function nivelesDe(datos) {
  const dominios = datos?.dominios ?? []
  const nombres = Object.fromEntries(dominios.map((d) => [d.id, nombreCorto(d.dominio)]))
  const todas = preguntasDe(datos)
  const niveles = []
  const propios = datos?.arena?.niveles

  if (Array.isArray(propios) && propios.length > 0) {
    for (const n of propios) {
      let preguntas = todas.filter((p) => p.nivel === n.id)
      if (preguntas.length === 0 && n.dominio) preguntas = todas.filter((p) => p.dominioId === n.dominio && !p.nivel)
      if (preguntas.length === 0) continue
      const dominioId = n.dominio ?? preguntas[0].dominioId
      niveles.push({
        id: n.id,
        nombre: n.nombre,
        dominioId,
        dominio: nombres[dominioId] ?? '',
        preguntas,
        jefe: n.jefe ?? JEFES_GENERICOS[niveles.length % JEFES_GENERICOS.length],
        briefing: n.briefing ?? null,
        final: false,
        etapas: ETAPAS,
      })
    }
  } else {
    for (const d of dominios) {
      const suyas = todas.filter((p) => p.dominioId === d.id)
      if (suyas.length < 4) continue
      const partes = Math.max(1, Math.round(suyas.length / 10))
      const porParte = Math.ceil(suyas.length / partes)
      const nombre = nombreCorto(d.dominio)
      for (let i = 0; i < partes; i++) {
        const preguntas = suyas.slice(i * porParte, (i + 1) * porParte)
        if (preguntas.length === 0) continue
        niveles.push({
          id: `${d.id}-n${i + 1}`,
          nombre: partes > 1 ? `${nombre} · ${i + 1}/${partes}` : nombre,
          dominioId: d.id,
          dominio: nombre,
          preguntas,
          jefe: JEFES_GENERICOS[niveles.length % JEFES_GENERICOS.length],
          briefing: null,
          final: false,
          etapas: ETAPAS,
        })
      }
    }
  }

  if (niveles.length >= 2 && todas.length >= 20) {
    niveles.push({
      id: 'final',
      nombre: 'Examen final',
      dominioId: null,
      dominio: 'Todo el temario',
      preguntas: todas,
      jefe: datos?.arena?.jefeFinal ?? JEFE_FINAL_GENERICO,
      briefing: null,
      final: true,
      etapas: ETAPAS_FINAL,
    })
  }
  return niveles.map((n, indice) => ({ ...n, indice }))
}

const palabras = (texto) => String(texto ?? '').trim().split(/\s+/).filter(Boolean).length

/**
 * Tiempo para responder, según lo que hay que leer: entre 15 y 40 segundos.
 * Una pregunta corta no da tiempo a dudar; un caso largo se alcanza a leer.
 */
export function limiteMs(pregunta) {
  const n = palabras(pregunta.pregunta) + (pregunta.opciones ?? []).reduce((s, o) => s + palabras(o.texto), 0)
  return limitar(Math.round(8 + n * 0.36), 15, 40) * 1000
}

// ---------------------------------------------------------------- estado

export function arenaInicial() {
  return {
    rating: RATING_INICIAL,
    mejorRating: RATING_INICIAL,
    duelos: 0,
    victorias: 0,
    derrotas: 0,
    empates: 0,
    racha: 0,
    mejorRacha: 0,
    derrotasSeguidas: 0,
    // Dónde vas en el camino: índice de nivel y de etapa dentro del nivel.
    nivel: 0,
    etapa: 0,
    completado: false,
    // { [nivelId]: { dia, estrellas } }
    superados: {},
    // { [preguntaId]: { n: veces, a: aciertos, ok: 1|0 la última, f: fracción de tiempo usada } }
    q: {},
    // Últimas 50 respuestas (1 acierto, 0 fallo) y últimos 120 ratings { d, r }.
    ultimas: [],
    historial: [],
    hoy: { dia: null, duelos: 0, victorias: 0, defensa: false },
  }
}

/**
 * La Arena guardada de un curso, siempre con forma válida: lo que falte o venga
 * mal de un archivo importado se sustituye por su valor de partida.
 */
export function arenaDe(estado, codigo) {
  const base = arenaInicial()
  const g = estado?.arena?.[codigo]
  if (!esObjeto(g)) return base
  const rating = Number.isFinite(g.rating) ? Math.max(0, Math.round(g.rating)) : base.rating
  const hoy = esObjeto(g.hoy) ? g.hoy : {}
  return {
    ...base,
    ...g,
    rating,
    mejorRating: Math.max(rating, Number.isFinite(g.mejorRating) ? Math.round(g.mejorRating) : rating),
    duelos: entero(g.duelos),
    victorias: entero(g.victorias),
    derrotas: entero(g.derrotas),
    empates: entero(g.empates),
    racha: entero(g.racha),
    mejorRacha: entero(g.mejorRacha),
    derrotasSeguidas: entero(g.derrotasSeguidas),
    nivel: entero(g.nivel),
    etapa: entero(g.etapa),
    completado: g.completado === true,
    superados: soloObjetos(g.superados),
    q: soloObjetos(g.q),
    ultimas: Array.isArray(g.ultimas) ? g.ultimas.filter((x) => x === 0 || x === 1).slice(-50) : [],
    historial: Array.isArray(g.historial)
      ? g.historial.filter((h) => esObjeto(h) && typeof h.d === 'string' && Number.isFinite(h.r)).slice(-120)
      : [],
    hoy: {
      dia: typeof hoy.dia === 'string' ? hoy.dia : null,
      duelos: entero(hoy.duelos),
      victorias: entero(hoy.victorias),
      defensa: hoy.defensa === true,
    },
  }
}

/** La cuenta de hoy; si lo guardado es de otro día, empieza de cero. */
export function hoyDe(arena, dia = hoyISO()) {
  return arena.hoy?.dia === dia ? arena.hoy : { dia, duelos: 0, victorias: 0, defensa: false }
}

/** Posición en el camino, ajustada por si el contenido del curso cambió. */
export function ajustarCamino(arena, niveles) {
  if (niveles.length === 0) return { ...arena, nivel: 0, etapa: 0 }
  const nivel = limitar(arena.nivel ?? 0, 0, niveles.length - 1)
  const etapa = limitar(arena.etapa ?? 0, 0, niveles[nivel].etapas.length - 1)
  return { ...arena, nivel, etapa }
}

export function trofeos(arena) {
  const lista = Object.values(arena.superados ?? {})
  return { trofeos: lista.length, estrellas: lista.reduce((s, x) => s + (x.estrellas ?? 0), 0) }
}

/** Porcentaje de acierto de las últimas respuestas, o null si no hay ninguna. */
export function punteriaReciente(arena) {
  const u = arena.ultimas ?? []
  if (u.length === 0) return null
  return Math.round((u.reduce((s, x) => s + x, 0) / u.length) * 100)
}

// ---------------------------------------------------------------- qué preguntas entran

const tieneRepaso = (pregunta, leitner, ahora) => {
  const entrada = leitner?.[pregunta.id]
  return !!entrada && estaVencido(entrada, ahora)
}

/** Preguntas ya vistas cuyo repaso toca: primero las más atrasadas y falladas. */
export function vencidas(preguntas, leitner, ahora = new Date()) {
  return preguntas
    .filter((p) => tieneRepaso(p, leitner, ahora))
    .sort((a, b) => {
      const x = leitner[a.id]
      const y = leitner[b.id]
      return String(x.nextReview).localeCompare(String(y.nextReview)) || (y.lapses ?? 0) - (x.lapses ?? 0)
    })
}

/** Las vencidas que hoy todavía no has visto: son las de la defensa del día. */
export function repasosDeHoy(preguntas, leitner, ahora = new Date()) {
  const hoy = hoyISO(ahora)
  return vencidas(preguntas, leitner, ahora).filter((p) => (leitner[p.id].lastSeen ?? '') < hoy)
}

/** Preguntas de los niveles ya abiertos (todas, si terminaste el camino). */
export function alcance(niveles, arena) {
  const hasta = arena.completado ? niveles.length - 1 : arena.nivel
  return sinRepetir(niveles.slice(0, hasta + 1).flatMap((n) => n.preguntas))
}

/**
 * Orden de entrada a un duelo: primero las que nunca viste, luego las que
 * fallaste la última vez, luego las que toca repasar y al final el resto.
 * Dentro de cada grupo, las menos jugadas; el azar desempata.
 */
function porPrioridad(preguntas, { registro, leitner, ahora, aleatorio }) {
  const grupo = (p) => {
    const r = registro?.[p.id]
    if (!r) return 0
    if (r.ok === 0) return 1
    return tieneRepaso(p, leitner, ahora) ? 2 : 3
  }
  return preguntas
    .map((p) => ({ p, g: grupo(p), n: registro?.[p.id]?.n ?? 0, azar: aleatorio() }))
    .sort((a, b) => a.g - b.g || a.n - b.n || a.azar - b.azar)
    .map((x) => x.p)
}

/**
 * Elige las preguntas de un duelo.
 *  - defensa: hasta 5 repasos que tocan hoy, y se completa con otras.
 *  - rapida: hasta 3 repasos vencidos y el resto variado, de lo ya abierto.
 *  - entreno / rival / jefe / tema: las del nivel, más repasos de niveles
 *    anteriores (rival y tema 1, jefe 2, entreno y examen final ninguno).
 * Devuelve también una pregunta de reserva para la muerte súbita.
 */
export function componerDuelo({ tipo, nivel = null, niveles, arena, leitner = {}, ahora = new Date(), aleatorio = Math.random }) {
  const ctx = { registro: arena.q ?? {}, leitner, ahora, aleatorio }
  const anteriores = nivel
    ? sinRepetir(niveles.slice(0, nivel.indice).filter((n) => !n.final).flatMap((n) => n.preguntas))
    : []
  const fuera = (lista) => {
    const ids = new Set(lista.map((p) => p.id))
    return (p) => !ids.has(p.id)
  }
  let elegidas = []
  let repasos = []
  let fuente = []

  if (tipo === 'defensa' || tipo === 'rapida') {
    fuente = alcance(niveles, arena)
    const atrasadas = vencidas(fuente, leitner, ahora)
    elegidas =
      tipo === 'defensa'
        ? sinRepetir([...repasosDeHoy(fuente, leitner, ahora), ...atrasadas]).slice(0, PREGUNTAS_DUELO)
        : atrasadas.slice(0, 3)
    repasos = elegidas.map((p) => p.id)
    const resto = porPrioridad(fuente.filter(fuera(elegidas)), ctx)
    elegidas = [...elegidas, ...barajar(resto.slice(0, 12), aleatorio)].slice(0, PREGUNTAS_DUELO)
  } else {
    const esJefe = tipo === 'jefe'
    const cuantas = esJefe ? (nivel.final ? PREGUNTAS_JEFE_FINAL : PREGUNTAS_JEFE) : PREGUNTAS_DUELO
    fuente = nivel.preguntas
    const nRepasos = tipo === 'entreno' || nivel.final ? 0 : esJefe ? 2 : 1
    const deAntes = vencidas(anteriores, leitner, ahora).slice(0, nRepasos)
    repasos = deAntes.map((p) => p.id)
    elegidas = [...porPrioridad(nivel.preguntas.filter(fuera(deAntes)), ctx).slice(0, cuantas - deAntes.length), ...deAntes]
    if (elegidas.length < cuantas) {
      const relleno = porPrioridad(anteriores.filter(fuera(elegidas)), ctx)
      elegidas = [...elegidas, ...relleno].slice(0, cuantas)
    }
  }

  elegidas = barajar(sinRepetir(elegidas), aleatorio)
  const libres = sinRepetir([...fuente, ...anteriores]).filter(fuera(elegidas))
  const reserva = libres.length > 0 ? libres[Math.floor(aleatorio() * libres.length)] : null
  return { preguntas: elegidas, reserva, repasos }
}

/** La pregunta tal como se juega: opciones barajadas, tiempo y avisos. */
function presentar(p, { registro, repasos, aleatorio }) {
  return {
    id: p.id,
    pregunta: p.pregunta,
    opciones: barajar(p.opciones, aleatorio),
    ejemplo: p.ejemplo ?? null,
    trampa: p.trampa ?? null,
    limiteMs: limiteMs(p),
    venganza: registro?.[p.id]?.ok === 0,
    repaso: repasos.includes(p.id),
  }
}

// ---------------------------------------------------------------- qué toca y contra quién

/**
 * Lo primero de hoy: la defensa del día si hay 5 repasos esperando (una vez al
 * día y nunca en tu primer duelo), si no la etapa del camino donde vas, y con
 * el camino terminado, partidas rápidas.
 */
export function siguienteAccion({ arena, niveles, leitner = {}, ahora = new Date() }) {
  if (niveles.length === 0) return null
  const hoy = hoyDe(arena, hoyISO(ahora))
  if (!hoy.defensa && arena.duelos > 0 && repasosDeHoy(alcance(niveles, arena), leitner, ahora).length >= REPASOS_PARA_DEFENSA) {
    return { tipo: 'defensa', enCamino: false }
  }
  if (arena.completado) return { tipo: 'rapida', enCamino: false }
  const c = ajustarCamino(arena, niveles)
  return { tipo: niveles[c.nivel].etapas[c.etapa], nivelIdx: c.nivel, etapa: c.etapa, enCamino: true }
}

/** El rival de una etapa del camino: saco de entreno, bot o jefe. */
export function rivalDe(codigo, nivel, totalNiveles, etapa) {
  const tipo = nivel.etapas[etapa]
  if (tipo === 'entreno') return { nombre: 'El Saco', avatar: '🥊', rating: null, clase: 'sparring' }
  if (tipo === 'jefe') {
    return {
      nombre: nivel.jefe.nombre,
      avatar: nivel.jefe.emoji,
      frase: nivel.jefe.frase ?? null,
      rating: ratingDeEtapa(nivel.indice, totalNiveles, 'jefe'),
      clase: 'jefe',
    }
  }
  const reparto = repartoDe(codigo)
  const porNivel = ETAPAS.filter((e) => e === 'rival').length
  const orden = nivel.indice * porNivel + nivel.etapas.slice(0, etapa).filter((e) => e === 'rival').length
  const bot = reparto[orden % reparto.length]
  const vuelta = Math.floor(orden / reparto.length)
  const azar = azarDe(semilla(`${codigo}|${nivel.id}|${etapa}`))
  return {
    ...bot,
    nombre: bot.nombre + (SUFIJOS[vuelta] ?? ` ${vuelta + 1}`),
    rating: ratingDeEtapa(nivel.indice, totalNiveles, 'rival', etapa) + Math.round((azar() - 0.5) * 20),
    clase: 'bot',
  }
}

/**
 * La clasificación del curso: los rivales del camino, cinco de élite por
 * encima del último y tú. Devuelve la lista ordenada con `puesto`.
 */
export function clasificacion({ codigo, niveles, arena }) {
  const c = ajustarCamino(arena, niveles)
  const lista = []
  for (const nivel of niveles) {
    nivel.etapas.forEach((tipo, etapa) => {
      if (tipo !== 'rival') return
      const r = rivalDe(codigo, nivel, niveles.length, etapa)
      const vencido = !!arena.completado || c.nivel > nivel.indice || (c.nivel === nivel.indice && c.etapa > etapa)
      lista.push({ nombre: r.nombre, avatar: r.avatar, rating: r.rating, vencido, siguiente: false, elite: false, yo: false })
    })
  }
  const siguiente = lista.find((x) => !x.vencido)
  if (siguiente) siguiente.siguiente = true
  const techo = lista.reduce((m, x) => Math.max(m, x.rating), 1450)
  repartoDe(codigo)
    .slice(lista.length, lista.length + ELITE)
    .forEach((bot, i) => {
      lista.push({ ...bot, rating: techo + 45 * (i + 1), vencido: false, siguiente: false, elite: true, yo: false })
    })
  lista.push({ nombre: 'Tú', avatar: '😎', rating: arena.rating, vencido: false, siguiente: false, elite: false, yo: true })
  lista.sort((a, b) => b.rating - a.rating || (a.yo ? -1 : b.yo ? 1 : 0))
  return lista.map((x, i) => ({ ...x, puesto: i + 1 }))
}

/**
 * Deja un duelo listo para jugar a partir de una acción:
 * { tipo: 'entreno'|'rival'|'jefe'|'tema'|'defensa'|'rapida', nivelIdx?, etapa?, enCamino?, revancha? }.
 */
export function prepararDuelo({ accion, codigo, arena, niveles, leitner = {}, ahora = new Date(), aleatorio = Math.random }) {
  const { tipo } = accion
  const nivel = accion.nivelIdx != null ? niveles[accion.nivelIdx] : null
  const registro = arena.q ?? {}
  const { preguntas: elegidas, reserva: deReserva, repasos } = componerDuelo({ tipo, nivel, niveles, arena, leitner, ahora, aleatorio })
  const preguntas = elegidas.map((p) => presentar(p, { registro, repasos, aleatorio }))
  const reserva = deReserva ? presentar(deReserva, { registro, repasos, aleatorio }) : null
  const total = preguntas.length + (reserva ? 1 : 0)

  let rival
  let respuestasRival = []
  let titulo
  if (tipo === 'defensa') {
    rival = { nombre: 'Tu fantasma', avatar: '👻', rating: arena.rating, clase: 'fantasma' }
    respuestasRival = respuestasFantasma(reserva ? [...preguntas, reserva] : preguntas, registro, aleatorio)
    titulo = 'Defensa del día'
  } else if (tipo === 'rapida' || tipo === 'tema') {
    // Un rival de tu tamaño: uno de los cuatro más cercanos a tu rating.
    const cercanos = clasificacion({ codigo, niveles, arena })
      .filter((x) => !x.yo)
      .sort((a, b) => Math.abs(a.rating - arena.rating) - Math.abs(b.rating - arena.rating))
      .slice(0, 4)
    const elegido = cercanos[Math.floor(aleatorio() * cercanos.length)] ?? {
      ...RIVALES[Math.floor(aleatorio() * RIVALES.length)],
      rating: arena.rating,
    }
    rival = { nombre: elegido.nombre, avatar: elegido.avatar, rating: elegido.rating, clase: 'bot' }
    respuestasRival = respuestasBot(rival.rating, total, aleatorio)
    titulo = tipo === 'tema' ? `Entrenar · ${nivel.nombre}` : 'Partida rápida'
  } else {
    rival = rivalDe(codigo, nivel, niveles.length, accion.etapa ?? nivel.etapas.indexOf(tipo))
    if (rival.clase === 'bot') respuestasRival = respuestasBot(rival.rating, total, aleatorio)
    titulo = tipo === 'jefe' ? `Jefe · ${nivel.nombre}` : tipo === 'entreno' ? `Entreno · ${nivel.nombre}` : nivel.nombre
  }

  return {
    tipo,
    codigo,
    nivelIdx: nivel ? nivel.indice : null,
    etapa: accion.etapa ?? null,
    enCamino: !!accion.enCamino,
    revancha: !!accion.revancha,
    // El entreno no mueve el rating: es para ver las preguntas nuevas sin riesgo.
    puntua: tipo !== 'entreno',
    titulo,
    rival,
    preguntas,
    reserva,
    respuestasRival,
    vidaRival: tipo === 'jefe' && nivel?.final ? VIDA_JEFE_FINAL : VIDA,
  }
}

// ---------------------------------------------------------------- el duelo

/** Daño de un acierto: 16 de base y hasta 10 más por rapidez, más combo y venganza. */
export function golpe(fraccionUsada, { combo = 0, venganza = false } = {}) {
  const sobra = limitar(1 - fraccionUsada, 0, 1)
  let dano = 16 + Math.round(10 * sobra)
  const etiquetas = []
  if (sobra >= 0.6) etiquetas.push('rapido')
  if (combo >= 3) {
    dano += 4
    etiquetas.push('combo')
  }
  if (venganza) {
    dano += 6
    etiquetas.push('venganza')
  }
  return { dano, etiquetas }
}

export function iniciarDuelo(preparado) {
  return {
    tipo: preparado.tipo,
    preguntas: preparado.preguntas,
    reserva: preparado.reserva ?? null,
    respuestasRival: preparado.respuestasRival ?? [],
    vidaJugador: VIDA,
    vidaJugadorMax: VIDA,
    vidaRival: preparado.vidaRival ?? VIDA,
    vidaRivalMax: preparado.vidaRival ?? VIDA,
    indice: 0,
    combo: 0,
    mejorCombo: 0,
    turnos: [],
    muerteSubita: false,
    terminado: false,
    resultado: null,
    ko: false,
    abandono: false,
  }
}

export function preguntaActual(duelo) {
  if (duelo.terminado) return null
  if (duelo.indice < duelo.preguntas.length) return duelo.preguntas[duelo.indice]
  return duelo.muerteSubita ? duelo.reserva : null
}

const parte = (vida, max) => (max > 0 ? vida / max : 0)

/**
 * Resuelve un turno y devuelve el duelo nuevo (no modifica el anterior).
 *  - Si aciertas, golpeas. Contra un bot o tu fantasma, él golpea si acertó la
 *    suya, y pega primero el que respondió antes.
 *  - El jefe no responde: te castiga cada fallo (menos si dijiste "No sé").
 *  - En el entreno nadie pierde vida tuya: solo cuentas aciertos.
 * Al acabar las preguntas gana quien conserve más parte de su vida; si hay
 * empate, una pregunta de reserva lo decide.
 */
export function responder(duelo, { ok, fraccionUsada, eleccion = null, noSe = false }) {
  const pregunta = preguntaActual(duelo)
  if (!pregunta) return duelo
  let { vidaJugador, vidaRival } = duelo
  const combo = ok ? duelo.combo + 1 : 0
  const eraMuerteSubita = duelo.muerteSubita

  let mio = null
  let suyo = null
  let rivalOk = null
  if (ok) {
    const g = golpe(fraccionUsada, { combo, venganza: pregunta.venganza })
    mio = { de: 'jugador', dano: g.dano, etiquetas: g.etiquetas, momento: fraccionUsada }
  }
  if (duelo.tipo === 'jefe') {
    if (!ok) suyo = { de: 'rival', dano: noSe ? CASTIGO_JEFE_NO_SE : CASTIGO_JEFE, etiquetas: ['castigo'], momento: 1 }
  } else if (duelo.tipo !== 'entreno') {
    const r = duelo.respuestasRival[duelo.indice]
    rivalOk = !!r?.ok
    if (r?.ok) {
      const g = golpe(r.fraccion)
      suyo = { de: 'rival', dano: g.dano, etiquetas: g.etiquetas.filter((e) => e === 'rapido'), momento: r.fraccion }
    }
  }

  const golpes = []
  for (const g of [mio, suyo].filter(Boolean).sort((a, b) => a.momento - b.momento)) {
    // Quien cae primero ya no devuelve el golpe.
    if (duelo.tipo !== 'entreno' && (vidaJugador <= 0 || vidaRival <= 0)) break
    if (g.de === 'jugador') vidaRival = Math.max(0, vidaRival - g.dano)
    else vidaJugador = Math.max(0, vidaJugador - g.dano)
    golpes.push(g)
  }

  const turno = {
    preguntaId: pregunta.id,
    ok,
    noSe: !ok && noSe,
    fraccionUsada,
    msUsados: Math.round(fraccionUsada * pregunta.limiteMs),
    eleccion,
    rivalOk,
    venganza: ok && !!pregunta.venganza,
    golpes,
    vidaJugador,
    vidaRival,
  }
  const indice = duelo.indice + 1
  const yo = parte(vidaJugador, duelo.vidaJugadorMax)
  const el = parte(vidaRival, duelo.vidaRivalMax)
  const porVida = () => (yo > el ? 'victoria' : yo < el ? 'derrota' : 'empate')

  let terminado = false
  let resultado = null
  let ko = false
  let muerteSubita = duelo.muerteSubita
  if (duelo.tipo === 'entreno') {
    if (indice >= duelo.preguntas.length) {
      terminado = true
      resultado = 'victoria'
    }
  } else if (vidaJugador <= 0 || vidaRival <= 0) {
    terminado = true
    ko = true
    resultado = vidaRival <= 0 ? 'victoria' : 'derrota'
  } else if (eraMuerteSubita) {
    terminado = true
    resultado = porVida()
  } else if (indice >= duelo.preguntas.length) {
    if (yo !== el) {
      terminado = true
      resultado = porVida()
    } else if (duelo.reserva) {
      muerteSubita = true
    } else {
      terminado = true
      resultado = 'empate'
    }
  }

  return {
    ...duelo,
    vidaJugador,
    vidaRival,
    indice,
    combo,
    mejorCombo: Math.max(duelo.mejorCombo, combo),
    turnos: [...duelo.turnos, turno],
    muerteSubita,
    terminado,
    resultado,
    ko,
  }
}

/**
 * Dejar el duelo a medias cuenta como derrota. En el entreno no hay nada que
 * perder: queda sin resultado y no se cierra (la etapa sigue pendiente).
 */
export function abandonar(duelo) {
  if (duelo.terminado) return duelo
  return { ...duelo, terminado: true, resultado: duelo.tipo === 'entreno' ? null : 'derrota', abandono: true }
}

/**
 * Números del duelo. Estrellas: al jefe, 3 sin fallos, 2 con uno y 1 con más;
 * en el entreno, 3 con todo bien, 2 con cuatro y 1 con menos.
 */
export function resumenDuelo(duelo) {
  const turnos = duelo.turnos
  const aciertos = turnos.filter((t) => t.ok).length
  const fallos = turnos.length - aciertos
  const tiempos = turnos.filter((t) => t.ok).map((t) => t.msUsados)
  const mios = turnos.flatMap((t) => t.golpes.filter((g) => g.de === 'jugador'))
  let estrellas = 0
  if (duelo.resultado === 'victoria' && !duelo.abandono) {
    if (duelo.tipo === 'jefe') estrellas = limitar(3 - fallos, 1, 3)
    else if (duelo.tipo === 'entreno') estrellas = limitar(aciertos - 2, 1, 3)
  }
  return {
    aciertos,
    fallos,
    total: turnos.length,
    perfecto: turnos.length > 0 && fallos === 0,
    ko: duelo.ko,
    mejorCombo: duelo.mejorCombo,
    mejorGolpe: mios.reduce((m, g) => Math.max(m, g.dano), 0),
    danoTotal: mios.reduce((s, g) => s + g.dano, 0),
    tiempoMedioMs: tiempos.length > 0 ? Math.round(tiempos.reduce((s, x) => s + x, 0) / tiempos.length) : null,
    venganzas: turnos.filter((t) => t.venganza).length,
    estrellas,
  }
}

// ---------------------------------------------------------------- guardar

function arenaGuardada(estado, codigo) {
  if (!esObjeto(estado.arena)) estado.arena = {}
  estado.arena[codigo] = arenaDe(estado, codigo)
  return estado.arena[codigo]
}

/**
 * Apunta una respuesta en el estado (lo modifica): repaso espaciado, XP, racha
 * de días y el registro de la Arena. Un acierto solo sube de caja si la
 * pregunta era nueva o tocaba repasarla: repetir duelos el mismo día no infla
 * el repaso.
 */
export function registrarRespuesta(estado, codigo, preguntaId, ok, fraccionUsada, ahora = new Date()) {
  if (!estado.examenes[codigo]) estado.examenes[codigo] = { xp: 0, leitner: {} }
  const ex = estado.examenes[codigo]
  const entrada = ex.leitner[preguntaId]
  if (!ok) ex.leitner[preguntaId] = calificar(entrada, preguntaId, 'mal', ahora)
  else if (!entrada || estaVencido(entrada, ahora)) ex.leitner[preguntaId] = calificar(entrada, preguntaId, 'bien', ahora)
  ex.xp += xpPorRespuesta(ok)
  estado.racha = actualizarRacha(estado.racha, hoyISO(ahora))

  const arena = arenaGuardada(estado, codigo)
  const antes = arena.q[preguntaId] ?? { n: 0, a: 0 }
  arena.q[preguntaId] = {
    n: (antes.n ?? 0) + 1,
    a: (antes.a ?? 0) + (ok ? 1 : 0),
    ok: ok ? 1 : 0,
    f: Math.round(limitar(fraccionUsada, 0, 1) * 100) / 100,
  }
  arena.ultimas = [...arena.ultimas, ok ? 1 : 0].slice(-50)
}

/**
 * Cierra un duelo terminado: mueve el rating, avanza el camino, cuenta la meta
 * del día y calcula la clasificación. Modifica el estado y devuelve lo que la
 * pantalla de resultado necesita enseñar (o null si el duelo no tiene resultado).
 */
export function cerrarDuelo(estado, preparado, duelo, niveles, ahora = new Date()) {
  if (!duelo.terminado || duelo.resultado == null) return null
  const dia = hoyISO(ahora)
  const arena = arenaGuardada(estado, preparado.codigo)
  Object.assign(arena, ajustarCamino(arena, niveles))
  arena.hoy = { ...hoyDe(arena, dia) }

  const resumen = resumenDuelo(duelo)
  const { resultado } = duelo
  const gano = resultado === 'victoria'
  const informe = {
    resultado,
    abandono: !!duelo.abandono,
    resumen,
    puntua: !!preparado.puntua,
    ratingAntes: arena.rating,
    ratingDespues: arena.rating,
    delta: 0,
    ligaAntes: liga(arena.rating),
    ligaDespues: liga(arena.rating),
    ascenso: false,
    escudo: false,
    racha: arena.racha,
    nivelSuperado: null,
    desbloqueado: null,
    caminoCompletado: false,
    estrellas: resumen.estrellas,
    mejoraEstrellas: false,
    metaAntes: arena.hoy.victorias,
    metaDespues: arena.hoy.victorias,
    metaCumplida: false,
    puestoAntes: null,
    puestoDespues: null,
    participantes: 0,
    adelantados: [],
  }

  if (preparado.puntua) {
    const escudo = resultado === 'derrota' && arena.derrotasSeguidas >= DERROTAS_PARA_ESCUDO
    const delta = deltaRating({
      rating: arena.rating,
      ratingRival: preparado.rival.rating ?? arena.rating,
      resultado,
      duelos: arena.duelos,
      escudo,
      mejorRating: arena.mejorRating,
    })
    arena.rating += delta
    arena.mejorRating = Math.max(arena.mejorRating, arena.rating)
    arena.duelos += 1
    if (gano) {
      arena.victorias += 1
      arena.racha += 1
      arena.mejorRacha = Math.max(arena.mejorRacha, arena.racha)
      arena.derrotasSeguidas = 0
      arena.hoy.victorias += 1
    } else if (resultado === 'derrota') {
      arena.derrotas += 1
      arena.racha = 0
      arena.derrotasSeguidas += 1
    } else {
      arena.empates += 1
    }
    arena.historial = [...arena.historial, { d: dia, r: arena.rating }].slice(-120)
    informe.delta = delta
    informe.escudo = escudo
    informe.ratingDespues = arena.rating
    informe.ligaDespues = liga(arena.rating)
    informe.ascenso = informe.ligaDespues.rango > informe.ligaAntes.rango
    informe.racha = arena.racha
    informe.metaDespues = arena.hoy.victorias
    informe.metaCumplida = gano && arena.hoy.victorias === VICTORIAS_META
  }
  arena.hoy.duelos += 1
  if (preparado.tipo === 'defensa') arena.hoy.defensa = true

  const nivel = preparado.nivelIdx != null ? niveles[preparado.nivelIdx] : null
  const esEtapaActual =
    preparado.enCamino && !arena.completado && nivel && preparado.nivelIdx === arena.nivel && preparado.etapa === arena.etapa
  if (esEtapaActual) {
    // El entreno se pasa con jugarlo entero; al rival y al jefe hay que ganarles.
    if (preparado.tipo === 'entreno' || (preparado.tipo === 'rival' && gano)) {
      arena.etapa += 1
    } else if (preparado.tipo === 'jefe' && gano) {
      arena.superados[nivel.id] = { dia, estrellas: resumen.estrellas }
      informe.nivelSuperado = nivel
      if (arena.nivel + 1 < niveles.length) {
        arena.nivel += 1
        arena.etapa = 0
        informe.desbloqueado = niveles[arena.nivel]
      } else {
        arena.completado = true
        informe.caminoCompletado = true
      }
    }
  } else if (preparado.tipo === 'jefe' && gano && nivel && arena.superados[nivel.id]) {
    // Revancha con un jefe ya vencido: solo puede mejorar las estrellas.
    if (resumen.estrellas > (arena.superados[nivel.id].estrellas ?? 0)) {
      arena.superados[nivel.id] = { ...arena.superados[nivel.id], estrellas: resumen.estrellas }
      informe.mejoraEstrellas = true
    }
  }

  if (preparado.puntua && niveles.length > 0) {
    const tabla = clasificacion({ codigo: preparado.codigo, niveles, arena })
    const otros = tabla.filter((x) => !x.yo)
    informe.participantes = tabla.length
    informe.puestoDespues = tabla.find((x) => x.yo)?.puesto ?? null
    informe.puestoAntes = 1 + otros.filter((x) => x.rating > informe.ratingAntes).length
    informe.adelantados = otros
      .filter((x) => x.rating > informe.ratingAntes && x.rating <= informe.ratingDespues)
      .map((x) => ({ nombre: x.nombre, avatar: x.avatar, rating: x.rating }))
  }
  return informe
}
