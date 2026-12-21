// Racha "amable": solo cuenta días activos. Se congela hasta 2 días sin
// actividad y NUNCA muestra mensajes de culpa ni pérdida dramática.
import { IcoRacha } from './Iconos.jsx'
import { hoyISO } from '../lib/leitner.js'
import { rachaViva } from '../lib/xp.js'

export default function StreakBadge({ racha }) {
  const dias = rachaViva(racha, hoyISO())
  if (dias <= 0) return null
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-ambar/50 bg-ambar/10 px-2 py-1 font-mono text-xs font-bold text-ambar"
      title="Días activos (la racha se congela si descansas un par de días)"
      aria-label={`Racha: ${dias} ${dias === 1 ? 'día' : 'días'}`}
    >
      <IcoRacha className="h-3.5 w-3.5" />
      {dias}
      <span className="hidden font-medium sm:inline">{dias === 1 ? 'día' : 'días'}</span>
    </span>
  )
}
