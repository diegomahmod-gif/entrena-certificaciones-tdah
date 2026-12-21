// LLUVIA DE CÓDIGO al estilo de la primera Matrix. Implementación propia.
//
// Cómo funciona de verdad el efecto de la película (estudiado antes de escribir
// esto, ver README):
//  - Los glifos NO caen. Viven en una rejilla fija. Lo que baja es una onda de
//    luz (una "gota") que los enciende al pasar y deja una estela que se apaga.
//  - Mientras están encendidos, los glifos cambian de forma al azar.
//  - Solo algunas gotas llevan la cabeza casi blanca.
//  - El alfabeto es katakana de medio ancho en espejo, números y pocos símbolos.
//
// Este archivo tiene dos mitades: la SIMULACIÓN (pura, sin navegador, con
// pruebas) y el PINTOR (canvas 2D con un atlas de glifos ya dibujados).

export const GLIFOS_KANA = 'ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ日'
export const GLIFOS_OTROS = '0123456789Z:.=*+-<>|"'
// Letras para las palabras que la lluvia "revela" (términos que ya dominas).
export const GLIFOS_LETRAS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789-'

/** Generador determinista (mulberry32): misma semilla, misma lluvia. */
export function azar(semilla = 1) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Parámetros por ambiente. `hueco` = filas vacías entre dos gotas de la misma
 * columna (más hueco, lluvia más rala). `mutacion` = fracción de celdas que
 * cambian de glifo por segundo. `palabras` = probabilidad de que una gota
 * revele un término aprendido.
 */
export const AMBIENTES = {
  // Pantallas de paso (inicio, progreso): la lluvia se ve entera.
  normal: { velocidad: 1, hueco: [5, 26], opacidad: 0.9, mutacion: 0.45, palabras: 0.05 },
  // Leyendo o respondiendo: rala, lenta y tenue para no competir con el texto.
  calma: { velocidad: 0.45, hueco: [16, 46], opacidad: 0.42, mutacion: 0.2, palabras: 0 },
  // Ajuste "suave" del usuario: siempre tranquila.
  suave: { velocidad: 0.4, hueco: [18, 50], opacidad: 0.32, mutacion: 0.15, palabras: 0.02 },
}

/** Pulsos: respuesta inmediata a lo que haces. Duración en segundos. */
export const PULSOS = {
  exito: { dura: 1.3, velocidad: 2.6, hueco: [1, 7], opacidad: 1, rafaga: 0.22 },
  nivel: { dura: 2.8, velocidad: 3.2, hueco: [0, 4], opacidad: 1, rafaga: 0.7 },
  error: { dura: 0.5, velocidad: 0.25, hueco: [20, 50], opacidad: 0.9, rafaga: 0 },
}

/**
 * Parámetros que tocan ahora: los del ambiente (`modo`) o, mientras dura, los
 * del pulso. `pulso` = { tipo, hasta } con `hasta` en el mismo reloj que `ahora`.
 */
export function parametros(modo, pulso, ahora) {
  const b = AMBIENTES[modo] ?? AMBIENTES.normal
  if (!pulso || !(ahora < pulso.hasta)) return b
  const p = PULSOS[pulso.tipo]
  if (!p) return b
  // Con el ajuste "suave" el pulso también se nota, pero menos.
  const tope = modo === 'suave' ? 0.6 : 1
  return { ...b, velocidad: p.velocidad, hueco: p.hueco, opacidad: Math.max(b.opacidad, p.opacidad * tope) }
}

/**
 * Calidades, de la mejor a la más barata. `dpr` = tope de densidad del lienzo;
 * `fps` = cuadros por segundo con la lluvia entera; `fpsCalma` = mientras lees
 * o respondes. El coste de un cuadro crece con los píxeles del lienzo, así que
 * bajar la densidad ahorra mucho más que bajar los cuadros.
 */
export const CALIDADES = [
  { dpr: 2, fps: 24, fpsCalma: 12 }, // el cine va a 24: a saltos se ve mejor que fluida
  { dpr: 1.5, fps: 20, fpsCalma: 10 },
  { dpr: 1, fps: 16, fpsCalma: 8 },
  { dpr: 1, fps: 10, fpsCalma: 5 },
]

/** Cuadros por segundo que tocan: los de calma, salvo durante un pulso. */
export function fpsDe(nivel, { calma = false, pulso = false } = {}) {
  const q = CALIDADES[Math.max(0, Math.min(CALIDADES.length - 1, nivel | 0))]
  return calma && !pulso ? q.fpsCalma : q.fps
}

/** Coste relativo de una calidad: píxeles del lienzo por cuadros por segundo. */
const pesoDe = (q) => q.dpr * q.dpr * q.fps

/**
 * Regulador de calidad: vigila cuánto del hilo se lleva la lluvia y, si se pasa
 * del presupuesto, baja de calidad. Nunca sube solo (evita ir y venir).
 *
 * `medir(carga)` apunta un cuadro; `carga` = fracción del tiempo del hilo que
 * gastaría la lluvia a este ritmo (coste del cuadro / separación entre cuadros).
 * Decide por la MEDIANA de cada ventana de `muestras` cuadros, y solo baja
 * tras `seguidas` ventanas malas: un tirón suelto (abrir una pantalla) no cuenta.
 * Al bajar salta de una vez al primer nivel que, por sus píxeles y cuadros,
 * debería caber: un aparato lento no tiene por qué sufrir cada escalón.
 * Devuelve true cuando acaba de bajar.
 */
export function crearRegulador({ nivel = 0, tope = CALIDADES.length - 1, presupuesto = 0.2, muestras = 12, seguidas = 2 } = {}) {
  let n = Math.max(0, Math.min(tope, nivel | 0))
  let ventana = []
  let malas = 0
  return {
    get nivel() {
      return n
    },
    medir(carga) {
      if (n >= tope || !(carga >= 0)) return false
      ventana.push(carga)
      if (ventana.length < muestras) return false
      ventana.sort((a, b) => a - b)
      const mediana = ventana[ventana.length >> 1]
      ventana = []
      if (mediana <= presupuesto) {
        malas = 0
        return false
      }
      malas += 1
      if (malas < seguidas) return false
      malas = 0
      const ahora = pesoDe(CALIDADES[n])
      n += 1
      while (n < tope && (mediana * pesoDe(CALIDADES[n])) / ahora > presupuesto) n += 1
      return true
    },
  }
}

const entre = (rnd, [a, b]) => a + rnd() * (b - a)

/** Crea el estado de la lluvia para una rejilla de columnas x filas. */
export function crearLluvia({ columnas, filas, nGlifos, rnd = Math.random }) {
  const n = columnas * filas
  const glifo = new Uint8Array(n)
  for (let i = 0; i < n; i++) glifo[i] = Math.floor(rnd() * nGlifos)
  return {
    columnas,
    filas,
    nGlifos,
    glifo,
    // Segundos que le quedan a una celda como letra de una palabra revelada.
    fijo: new Float32Array(n),
    cols: Array.from({ length: columnas }, () => ({
      v: 7 + rnd() * 13, // filas por segundo, propia de cada columna
      gotas: [],
      espera: rnd() * 3.5, // arranque escalonado
    })),
    palabras: [], // cada palabra: array de índices de glifo
    resto: 0, // mutaciones pendientes (fracción)
  }
}

function nuevaGota(l, col, p, rnd) {
  const g = {
    y: -1,
    largo: 6 + Math.floor(rnd() * Math.min(26, l.filas * 0.7)),
    blanca: rnd() < 0.35,
    hueco: entre(rnd, p.hueco),
    palabra: null,
    desde: 0,
  }
  if (l.palabras.length && p.palabras > 0 && rnd() < p.palabras) {
    const letras = l.palabras[Math.floor(rnd() * l.palabras.length)]
    if (letras.length + 4 < l.filas) {
      g.palabra = letras
      g.desde = 2 + Math.floor(rnd() * (l.filas - letras.length - 4))
      g.blanca = true
    }
  }
  col.gotas.push(g)
}

/**
 * Avanza la simulación `dt` segundos con los parámetros `p`
 * ({ velocidad, hueco, mutacion, palabras }).
 */
export function avanzar(l, dt, p, rnd = Math.random) {
  const { columnas, filas } = l
  for (let c = 0; c < columnas; c++) {
    const col = l.cols[c]
    const paso = col.v * p.velocidad * dt
    for (let k = col.gotas.length - 1; k >= 0; k--) {
      const g = col.gotas[k]
      const antes = Math.floor(g.y)
      g.y += paso
      const ahora = Math.min(filas - 1, Math.floor(g.y))
      // Cada celda que la cabeza estrena recibe un glifo nuevo (o la letra de la palabra).
      for (let r = Math.max(0, antes + 1); r <= ahora; r++) {
        const i = r * columnas + c
        if (g.palabra && r >= g.desde && r < g.desde + g.palabra.length) {
          l.glifo[i] = g.palabra[r - g.desde]
          l.fijo[i] = 3.2
        } else if (l.fijo[i] <= 0) {
          l.glifo[i] = Math.floor(rnd() * l.nGlifos)
        }
      }
      if (g.y - g.largo > filas) col.gotas.splice(k, 1)
    }
    // ¿Toca gota nueva? Solo si la anterior ya dejó su hueco (nunca se pisan).
    col.espera -= dt
    const ultima = col.gotas[col.gotas.length - 1]
    if (col.espera <= 0 && (!ultima || ultima.y - ultima.largo > ultima.hueco)) {
      nuevaGota(l, col, p, rnd)
      col.espera = 0.15 + rnd() * 0.9
    }
  }
  // Los glifos cambian solos (sin tocar las letras de palabras reveladas).
  l.resto += columnas * filas * p.mutacion * dt
  while (l.resto >= 1) {
    l.resto -= 1
    const i = Math.floor(rnd() * columnas * filas)
    if (l.fijo[i] <= 0) l.glifo[i] = Math.floor(rnd() * l.nGlifos)
  }
  for (let i = 0; i < l.fijo.length; i++) if (l.fijo[i] > 0) l.fijo[i] = Math.max(0, l.fijo[i] - dt)
}

/** Fuerza una ráfaga: una fracción de columnas suelta una gota blanca ya. */
export function rafaga(l, fraccion, p, rnd = Math.random) {
  for (const col of l.cols) {
    if (rnd() < fraccion) {
      nuevaGota(l, col, { ...p, palabras: 0 }, rnd)
      const g = col.gotas[col.gotas.length - 1]
      g.blanca = true
      g.hueco = 1
    }
  }
}

/** Niveles de brillo del atlas: 0..6 verde de oscuro a vivo, 7 cabeza blanca, 8 palabra. */
export const NIVEL_CABEZA = 7
export const NIVEL_PALABRA = 8
export const NIVELES = 9

/**
 * Calcula el nivel de brillo de cada celda (-1 = apagada) en `salida` (Int8Array).
 * Es lo único que necesita el pintor.
 */
export function niveles(l, salida) {
  const { columnas, filas } = l
  salida.fill(-1)
  for (let c = 0; c < columnas; c++) {
    for (const g of l.cols[c].gotas) {
      const cabeza = Math.floor(g.y)
      const desde = Math.max(0, Math.ceil(g.y - g.largo))
      const hasta = Math.min(filas - 1, cabeza)
      for (let r = desde; r <= hasta; r++) {
        const i = r * columnas + c
        // 1 en la cabeza, 0 al final de la estela; la curva deja la estela larga y tenue.
        const b = Math.pow(1 - (g.y - r) / g.largo, 1.7)
        let n = Math.min(6, Math.floor(b * 7))
        if (r === cabeza && cabeza < filas) n = g.blanca ? NIVEL_CABEZA : 6
        if (n > salida[i]) salida[i] = n
      }
    }
  }
  for (let i = 0; i < l.fijo.length; i++) {
    if (l.fijo[i] > 0.5) salida[i] = NIVEL_PALABRA
    else if (l.fijo[i] > 0) salida[i] = Math.max(salida[i], Math.round(l.fijo[i] * 12))
  }
  return salida
}

const VACIAS = new Set(['POR', 'PARA', 'CON', 'SIN', 'DEL', 'LAS', 'LOS', 'UNA', 'UNO', 'QUE', 'THE', 'AND', 'COMO', 'ESTE', 'ESTA'])

/**
 * Convierte términos aprendidos en palabras pintables: mayúsculas, sin tildes,
 * palabra a palabra ("licencia por grupo" da LICENCIA y GRUPO).
 */
export function prepararPalabras(terminos, primerIndiceLetras) {
  const vistas = new Set()
  const salida = []
  for (const t of terminos) {
    const palabras = String(t)
      .toUpperCase()
      .normalize('NFD')
      .replace(/N\u0303/g, 'Ñ')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^A-ZÑ0-9-]+/)
    for (const w of palabras) {
      if (w.length < 3 || w.length > 14 || VACIAS.has(w) || vistas.has(w)) continue
      vistas.add(w)
      salida.push(Array.from(w, (ch) => primerIndiceLetras + GLIFOS_LETRAS.indexOf(ch)))
    }
  }
  return salida
}

// ------------------------------------------------------------------------
// PINTOR (solo navegador)
// ------------------------------------------------------------------------

const COLORES = ['#00340e', '#00561a', '#007c26', '#00a531', '#00cc3a', '#00f040', '#7dff98']
const POR_FILA = 32 // glifos por fila del atlas

/**
 * Dibuja una vez todos los glifos en todos los niveles de brillo (con su
 * resplandor) en un lienzo oculto. Pintar un cuadro es solo copiar trocitos.
 */
export function construirAtlas({ celdaW, celdaH, tam, conKana }) {
  const glifos = (conKana ? GLIFOS_KANA : '') + GLIFOS_OTROS
  const todos = glifos + GLIFOS_LETRAS
  const margen = Math.round(tam * 0.45)
  const lw = celdaW + margen * 2
  const lh = celdaH + margen * 2
  const filasNivel = Math.ceil(todos.length / POR_FILA)
  const atlas = document.createElement('canvas')
  atlas.width = POR_FILA * lw
  atlas.height = NIVELES * filasNivel * lh
  const ctx = atlas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let nivel = 0; nivel < NIVELES; nivel++) {
    if (nivel === NIVEL_CABEZA) {
      ctx.fillStyle = '#eafff0'
      ctx.shadowColor = '#8dffab'
      ctx.shadowBlur = tam * 0.55
    } else if (nivel === NIVEL_PALABRA) {
      ctx.fillStyle = '#f4fff6'
      ctx.shadowColor = '#00ff41'
      ctx.shadowBlur = tam * 0.7
    } else {
      ctx.fillStyle = COLORES[nivel]
      ctx.shadowColor = 'rgba(0,255,65,0.75)'
      ctx.shadowBlur = nivel >= 4 ? tam * 0.1 * (nivel - 2) : 0
    }
    for (let g = 0; g < todos.length; g++) {
      const ch = todos[g]
      const esLetra = g >= glifos.length
      const esKana = conKana && g < GLIFOS_KANA.length
      ctx.font = esKana
        ? `${tam}px "Lluvia Kana", "MS Gothic", "Yu Gothic", monospace`
        : `${esLetra ? 700 : 500} ${Math.round(tam * 0.92)}px "IBM Plex Mono", ui-monospace, monospace`
      const x = (g % POR_FILA) * lw + lw / 2
      const y = (nivel * filasNivel + Math.floor(g / POR_FILA)) * lh + lh / 2
      ctx.save()
      ctx.translate(x, y)
      // En la película el código se ve en espejo. Las palabras reveladas no.
      if (!esLetra) ctx.scale(-1, 1)
      ctx.fillText(ch, 0, 0)
      ctx.restore()
    }
  }
  return { lienzo: atlas, lw, lh, margen, filasNivel, nGlifos: glifos.length, primerIndiceLetras: glifos.length }
}

/** Pinta un cuadro: copia del atlas el glifo de cada celda encendida. */
export function pintar(ctx, l, niv, atlas, celdaW, celdaH) {
  const { columnas, filas, glifo } = l
  const { lienzo, lw, lh, margen, filasNivel } = atlas
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (let r = 0; r < filas; r++) {
    const y = r * celdaH - margen
    for (let c = 0; c < columnas; c++) {
      const i = r * columnas + c
      const n = niv[i]
      if (n < 0) continue
      const g = glifo[i]
      ctx.drawImage(
        lienzo,
        (g % POR_FILA) * lw,
        (n * filasNivel + ((g / POR_FILA) | 0)) * lh,
        lw,
        lh,
        c * celdaW - margen,
        y,
        lw,
        lh,
      )
    }
  }
}
