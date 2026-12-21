// Barras de progreso: lineal por dominio y anillo por examen.

export function BarraDominio({ etiqueta, porcentaje, ponderacion }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 leading-snug text-fosforo-100">
          {etiqueta}
          {ponderacion ? <span className="whitespace-nowrap font-mono text-xs text-fosforo-300"> · peso {ponderacion}</span> : null}
        </span>
        <span className="shrink-0 font-mono text-sm font-bold text-fosforo-400">{porcentaje}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-sm bg-fosforo-900/60"
        role="progressbar"
        aria-valuenow={porcentaje}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progreso de ${etiqueta}`}
      >
        <div
          className="h-full rounded-sm bg-fosforo-500 shadow-[0_0_10px_rgba(0,255,65,.7)] transition-all"
          style={{ width: `${porcentaje}%` }}
        />
      </div>
    </div>
  )
}

export function AnilloExamen({ porcentaje, etiqueta, tamano = 112 }) {
  const radio = 50
  const circunferencia = 2 * Math.PI * radio
  const progreso = circunferencia * (1 - porcentaje / 100)
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 120 120"
      className="shrink-0"
      role="img"
      aria-label={`Progreso del examen: ${porcentaje}%`}
    >
      <circle cx="60" cy="60" r={radio} fill="none" strokeWidth="7" className="stroke-fosforo-900" />
      {/* Marcas de visor cada 30 grados */}
      <circle
        cx="60"
        cy="60"
        r={radio}
        fill="none"
        strokeWidth="7"
        strokeDasharray="1.5 24.68"
        className="stroke-fosforo-700"
      />
      <circle
        cx="60"
        cy="60"
        r={radio}
        fill="none"
        strokeWidth="7"
        strokeLinecap="butt"
        strokeDasharray={circunferencia}
        strokeDashoffset={progreso}
        transform="rotate(-90 60 60)"
        className="stroke-fosforo-500 transition-all"
        style={{ filter: 'drop-shadow(0 0 5px rgba(0,255,65,.8))' }}
      />
      <text x="60" y="58" textAnchor="middle" className="fill-fosforo-50 font-mono text-[22px] font-bold">
        {porcentaje}%
      </text>
      {etiqueta && (
        <text x="60" y="76" textAnchor="middle" className="fill-fosforo-300 font-mono text-[10px] uppercase tracking-widest">
          {etiqueta}
        </text>
      )}
    </svg>
  )
}
