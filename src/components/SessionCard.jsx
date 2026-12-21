// Contenedor de un item: uno por pantalla, sin scroll interno.
// El contador ("3/10") va en la barra de concentración, arriba; aquí queda el
// tipo de item y la barra de avance.
export default function SessionCard({ posicion, total, tipo, children }) {
  const etiquetas = { flashcard: 'Flashcard', pregunta: 'Pregunta', escenario: 'Escenario' }
  return (
    <section className="tarjeta visor encender !p-4 sm:!p-5" aria-label={`Item ${posicion} de ${total}`}>
      <div className="mb-5 flex items-center gap-3">
        <span className="etiqueta shrink-0 rounded-sm border border-fosforo-800 px-1.5 py-0.5">{etiquetas[tipo] ?? tipo}</span>
        {/* Barra de avance de la sesión */}
        <div className="h-1 flex-1 overflow-hidden rounded-sm bg-fosforo-900/60" aria-hidden="true">
          <div className="h-full bg-fosforo-500 transition-all" style={{ width: `${((posicion - 1) / total) * 100}%` }} />
        </div>
      </div>
      {children}
    </section>
  )
}
