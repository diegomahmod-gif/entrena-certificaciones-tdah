// Barra fina del modo concentración: salir, dónde estás y cuánto llevas.
// Sustituye a las barras de navegación mientras estudias, así que el contador
// ("2/5") nunca queda cortado ni tapado.
//
// `etapa` y `tramos` son para los temas con varias fases (calentar, lección...):
// en el móvil la fase va aquí, en una palabra y una raya de tramos, en vez de
// en una tarjeta aparte que le quitaba sitio a la pregunta. En pantallas
// anchas esa tarjeta sí se muestra, y esto se oculta.
import { IcoCerrar } from './Iconos.jsx'

export default function BarraFoco({ titulo, contador, nota, alSalir, etiquetaSalir = 'Salir', etapa = null, tramos = null }) {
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
      {(contador || etapa) && (
        <p className="shrink-0 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-fosforo-50">
          {etapa && <span className="text-xs uppercase tracking-wider text-fosforo-500 lg:hidden">{etapa} </span>}
          {contador}
          {nota && <span className="hidden font-medium text-fosforo-300 min-[400px]:inline"> · {nota}</span>}
        </p>
      )}
      {tramos && (
        <div
          className="absolute inset-x-0 -bottom-px grid gap-1 lg:hidden"
          style={{ gridTemplateColumns: `repeat(${tramos.total}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          {Array.from({ length: tramos.total }, (_, i) => (
            <span key={i} className={`h-0.5 ${i <= tramos.actual ? 'bg-fosforo-500' : 'bg-fosforo-900'}`} />
          ))}
        </div>
      )}
    </div>
  )
}
