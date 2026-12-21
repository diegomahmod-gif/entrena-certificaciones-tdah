// "Mi método": el sistema de aprendizaje de Diego, explicado dentro de la app.
// Está escrito a partir de lo que funcionó y lo que no en SC-300, AI Fluency,
// AZ-900/104/305 y PL-300.
import { useEstado } from '../estado.js'

const Seccion = ({ titulo, children }) => (
  <section className="tarjeta mb-4 space-y-2 text-[15px] leading-relaxed">
    <h2 className="text-lg font-bold">{titulo}</h2>
    {children}
  </section>
)

export default function Metodo() {
  const { navegar } = useEstado()
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 text-2xl font-black">Tu manual de usuario</h1>
      <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
        Cómo aprendes tú, y cómo está hecha esta app para eso.
      </p>

      <Seccion titulo="🔍 Lo que sabemos de cómo aprendes">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Te enciendes con reto, novedad y urgencia</b>, no con "esto es importante". En clase SC-300 cazaste 31 imprecisiones del profe: con un reto delante, 4 horas de foco.</li>
          <li><b>Aprendes discutiendo el concepto</b> hasta que queda nítido (automatización vs agencia, Priva vs Viva). Necesitas el "por qué", no solo el "qué".</li>
          <li><b>Te ayuda el "por qué no"</b> de cada opción incorrecta: las confusiones son justo las trampas del examen.</li>
          <li><b>Retienes con ejemplos de tu mundo</b> (tu lab, tus clientes, tu día a día), no con ejemplos de marketing.</li>
          <li><b>Las flashcards fijan, pero no enseñan desde cero.</b> Primero entender, luego explicar, luego test.</li>
          <li><b>El formato reel te engancha</b>: pregunta grande, 3 opciones, cuenta atrás.</li>
          <li><b>Tu riesgo</b>: el hiperfoco salta a lo nuevo (otro curso, otra app) y lo actual queda a medias. AZ-900 y AZ-104 aprobados con poca retención: faltó repaso espaciado después.</li>
          <li>Estudias desde el móvil y te gusta tener siempre la opción <b>"No sé"</b>.</li>
        </ul>
      </Seccion>

      <Seccion titulo="🔁 Tu ciclo diario (20 minutos)">
        <ol className="list-decimal space-y-1 pl-5">
          <li><b>Misión de hoy</b>: un botón. La app decide: si hay repaso vencido va primero; si no, el siguiente tema.</li>
          <li><b>Aprender</b>: 2 preguntas de calentamiento (adivinar despierta la curiosidad) → lección corta con analogía, ejemplo tuyo y trampas.</li>
          <li><b>Explícalo tú</b>: por escrito o dictado. La app comprueba si tocaste las ideas clave. Es el paso que más fija.</li>
          <li><b>Quiz de 5</b> con objetivo 80 %. Si llegas, el tema queda aprendido y pasa al repaso espaciado. Si no, el re-quiz es otro día.</li>
          <li><b>Hecho por hoy.</b> Una cosa nueva al día. Mañana empiezas comprobando la de hoy.</li>
        </ol>
      </Seccion>

      <Seccion titulo="⏱️ Para los huecos del día">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>🎬 Reel</b>: en la cola, el bus o antes de jugar. Elige lo que peor llevas.</li>
          <li><b>⚡ Ráfaga</b>: 60 segundos contrarreloj con rating que puede bajar. Para cuando quieres reto puro.</li>
          <li><b>🗂️ Repasar</b>: las tarjetas que te tocan hoy según las cajas (hoy, 1, 3, 7 y 21 días).</li>
        </ul>
      </Seccion>

      <Seccion titulo="🧭 Tus reglas">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Una prioridad a la vez</b>: ahora SC-300 (última clase el 26.12, examen a inicios de 2027). AI Fluency como segundo carril, con tope de unas 2 h por semana.</li>
          <li><b>No avanzas sin verificar</b> al día siguiente lo de ayer.</li>
          <li><b>Lo nuevo tiene tope</b> hasta terminar lo actual. Apúntalo en vez de empezarlo.</li>
          <li><b>Nada de brain dumps</b> (ExamTopics): riesgo de veto y de perder AZ-900 y AZ-104. Simuladores oficiales sí.</li>
          <li><b>Un mal día no borra nada</b>: el récord nunca baja y el rating tiene suelo.</li>
        </ul>
      </Seccion>

      <Seccion titulo="📚 Qué hay dentro">
        <p>SC-300 (con un tema entero de trampas sacadas de tu bitácora), AI Fluency, AB-410, Aprender a aprender, AZ-305, AZ-104, AZ-900, PL-300, AZ-800 y AZ-500. Para añadir un curso nuevo basta un archivo JSON.</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">Instálala en el móvil: en el navegador, menú → "Añadir a pantalla de inicio". Funciona sin conexión.</p>
      </Seccion>

      <button className="btn-primario" onClick={() => navegar('inicio')}>
        A estudiar →
      </button>
    </div>
  )
}
