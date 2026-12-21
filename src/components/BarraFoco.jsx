// Barra fina del modo concentración: salir, dónde estás y cuánto llevas.
// Sustituye a las barras de navegación mientras estudias, así que el contador
// ("2/5") nunca queda cortado ni tapado.
import { IcoCerrar } from './Iconos.jsx'

export default function BarraFoco({ titulo, contador, nota, alSalir, etiquetaSalir = 'Salir' }) {
  return (
    <div className="barra-foco">
      <button
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-fosforo-300 transition-colors hover:text-fosforo-50"
        onClick={alSalir}
        aria-label={etiquetaSalir}
        title={etiquetaSalir}
      >
        <IcoCerrar className="h-5 w-5" />
      </button>
      <p className="min-w-0 flex-1 truncate font-mono text-xs text-fosforo-300">{titulo}</p>
      {contador && (
        <p className="shrink-0 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-fosforo-50">
          {contador}
          {nota && <span className="hidden font-medium text-fosforo-300 min-[400px]:inline"> · {nota}</span>}
        </p>
      )}
    </div>
  )
}
