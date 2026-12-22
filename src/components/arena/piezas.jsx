// Piezas pequeñas de la Arena: insignia de liga, estrellas, avatar y vida.

// La liga es lo único de la Arena con color propio: se reconoce de un vistazo.
const COLOR_LIGA = {
  bronce: '#d18a4a',
  plata: '#c9d3d8',
  oro: '#ffb000',
  platino: '#5cc8ff',
  diamante: '#b79cff',
  maestro: '#ff5252',
  leyenda: '#00ff41',
}
const NUMEROS = ['I', 'II', 'III']

export function colorDeLiga(id) {
  return COLOR_LIGA[id] ?? COLOR_LIGA.bronce
}

/** Insignia de liga: hexágono del color de la liga con la división dentro. */
export function Insignia({ liga, className = 'h-14 w-14' }) {
  const color = colorDeLiga(liga.id)
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label={liga.etiqueta}>
      <path
        d="M24 3l18 10.5v21L24 45 6 34.5v-21z"
        fill="rgba(0,0,0,.65)"
        stroke={color}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M24 9l13 7.5v15L24 39l-13-7.5v-15z" fill="none" stroke={color} strokeWidth="1" opacity=".45" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fontFamily="'IBM Plex Mono', ui-monospace, monospace"
        fontSize={liga.division ? 13 : 16}
        fontWeight="700"
        fill={color}
      >
        {liga.division ? NUMEROS[liga.division - 1] : '★'}
      </text>
    </svg>
  )
}

export function Estrellas({ n = 0, total = 3, className = '' }) {
  return (
    <span className={`whitespace-nowrap font-mono ${className}`} role="img" aria-label={`${n} de ${total} estrellas`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < n ? 'text-ambar' : 'text-fosforo-800'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  )
}

/**
 * Cara de un luchador. Los rivales traen un emoji; aquí se tiñe del verde de
 * la app (rojo para los jefes) para que no rompa el ambiente y se vea igual en
 * cualquier aparato.
 */
export function Avatar({ emoji, clase = 'bot', className = 'h-10 w-10 text-2xl' }) {
  return (
    <span className={`avatar ${clase === 'jefe' ? 'avatar-jefe' : ''} ${className}`} aria-hidden="true">
      <span>{emoji}</span>
    </span>
  )
}

export function BarraVida({ vida, max, rival = false, nombre }) {
  const parte = max > 0 ? Math.max(0, Math.min(1, vida / max)) : 0
  return (
    <div
      className={`vida ${rival ? 'vida-rival' : ''}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.max(0, vida)}
      aria-label={`Vida de ${nombre}`}
    >
      <span style={{ transform: `scaleX(${parte})` }} />
    </div>
  )
}

/** Puntos de la meta del día: uno por victoria. */
export function Puntos({ hechos, total }) {
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={`${Math.min(hechos, total)} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full border ${
            i < hechos ? 'border-fosforo-500 bg-fosforo-500 shadow-[0_0_8px_rgba(0,255,65,.7)]' : 'border-fosforo-700'
          }`}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}
