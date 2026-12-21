// Contenedor de un item: uno por pantalla, sin scroll interno.
export default function SessionCard({ posicion, total, tipo, children }) {
  const etiquetas = { flashcard: 'Flashcard', pregunta: 'Pregunta', escenario: 'Escenario' }
  return (
    <section className="tarjeta visor encender" aria-label={`Item ${posicion} de ${total}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <span className="etiqueta rounded-sm border border-fosforo-800 px-1.5 py-0.5">{etiquetas[tipo] ?? tipo}</span>
        <span className="font-mono text-xs text-fosforo-300">
          {posicion} / {total}
        </span>
      </div>
      {/* Barra de avance de la sesión */}
      <div className="mb-5 h-1 overflow-hidden rounded-sm bg-fosforo-900/60" aria-hidden="true">
        <div className="h-full bg-fosforo-500 transition-all" style={{ width: `${((posicion - 1) / total) * 100}%` }} />
      </div>
      {children}
    </section>
  )
}
