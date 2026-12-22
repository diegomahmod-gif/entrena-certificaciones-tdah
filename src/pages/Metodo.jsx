// "Mi método": el sistema de aprendizaje de Diego, explicado dentro de la app.
// Está escrito a partir de lo que funcionó y lo que no en SC-300, AI Fluency,
// AZ-900/104/305 y PL-300.
import { useEstado } from '../estado.js'
import { useAmbiente } from '../lib/ambiente.js'

const Seccion = ({ numero, titulo, children }) => (
  <section className="tarjeta mb-4 space-y-3 text-base leading-relaxed">
    <h2 className="flex items-baseline gap-2 font-mono text-lg font-bold text-fosforo-50">
      <span className="text-sm text-fosforo-500">{numero}</span>
      {titulo}
    </h2>
    {children}
  </section>
)

const Lista = ({ children, ordenada = false }) => {
  const Etiqueta = ordenada ? 'ol' : 'ul'
  return <Etiqueta className={`space-y-2 pl-5 marker:text-fosforo-500 ${ordenada ? 'list-decimal' : 'list-[square]'}`}>{children}</Etiqueta>
}

const B = ({ children }) => <b className="font-semibold text-fosforo-50">{children}</b>

export default function Metodo() {
  const { navegar } = useEstado()
  useAmbiente('calma') // pantalla de leer: la lluvia se aparta
  return (
    <div className="encender">
      <section className="tarjeta visor mb-4">
        <p className="etiqueta mb-1">Mi método</p>
        <h1 className="titulo !text-2xl">Tu manual de usuario</h1>
        <p className="mt-1 text-sm text-fosforo-300">Cómo aprendes tú, y cómo está hecha esta app para eso.</p>
      </section>

      <Seccion numero="01" titulo="Cómo aprendes">
        <Lista>
          <li><B>Te enciendes con reto, novedad y urgencia</B>, no con "esto es importante". En clase SC-300 cazaste 31 imprecisiones del profe: con un reto delante, 4 horas de foco.</li>
          <li><B>Aprendes discutiendo el concepto</B> hasta que queda nítido (automatización vs agencia, Priva vs Viva). Necesitas el "por qué", no solo el "qué".</li>
          <li><B>Te ayuda el "por qué no"</B> de cada opción incorrecta: las confusiones son justo las trampas del examen.</li>
          <li><B>Retienes con ejemplos de tu mundo</B> (tu lab, tus clientes, tu día a día), no con ejemplos de marketing.</li>
          <li><B>Las flashcards fijan, pero no enseñan desde cero.</B> Primero entender, luego explicar, luego test.</li>
          <li><B>El formato reel te engancha</B>: pregunta grande, 3 opciones, cuenta atrás.</li>
          <li><B>El ambiente importa</B>: si la app no da ganas de abrirla, no se estudia. Por eso la lluvia de código, y por eso se aparta cuando lees.</li>
          <li><B>Tu riesgo</B>: el hiperfoco salta a lo nuevo (otro curso, otra app) y lo actual queda a medias. Lo estudiado sin repaso espaciado se va: por eso la app lo trae de vuelta sola.</li>
          <li>Estudias desde el celular y te gusta tener siempre la opción <B>"No sé"</B>.</li>
        </Lista>
      </Seccion>

      <Seccion numero="02" titulo="Tu ciclo diario (20 minutos)">
        <Lista ordenada>
          <li><B>Misión de hoy</B>: un botón, la pastilla roja. La app decide: si hay repaso vencido va primero; si no, el siguiente tema.</li>
          <li><B>Aprender</B>: 2 preguntas de calentamiento (adivinar despierta la curiosidad) y una lección corta con analogía, ejemplo tuyo y trampas.</li>
          <li><B>Explícalo tú</B>: por escrito o dictado. La app comprueba si tocaste las ideas clave. Es el paso que más fija.</li>
          <li><B>Quiz de 5</B> con objetivo 80 %. Si llegas, el tema queda aprendido y pasa al repaso espaciado. Si no, repites el quiz otro día.</li>
          <li><B>Hecho por hoy.</B> Una cosa nueva al día. Mañana empiezas comprobando la de hoy.</li>
        </Lista>
      </Seccion>

      <Seccion numero="03" titulo="Para los huecos del día">
        <Lista>
          <li><B>Reel</B>, la pastilla azul: 5 preguntas con 15 segundos cada una, en la cola, el bus o entre series en el gimnasio. Pasa sola a la siguiente. Dos minutos ya cuentan para tu racha.</li>
          <li><B>Arena</B>: el curso como un camino de niveles. En cada uno, un entreno, dos rivales y un jefe; ganar sube tu rating y tu liga. La meta del día son tres victorias, y lo que respondes cuenta para tus repasos.</li>
          <li><B>Ráfaga</B>: 60 segundos contrarreloj con rating que puede bajar. Para cuando quieres reto puro.</li>
          <li><B>Repasar</B>: las tarjetas que te tocan hoy según las cajas (hoy, 1, 3, 7 y 21 días).</li>
        </Lista>
      </Seccion>

      <Seccion numero="04" titulo="Tus reglas">
        <Lista>
          <li><B>Una prioridad a la vez</B>: primero SC-300 y AZ-104, los que más pide el mercado. AI Fluency como segundo carril, con tope de unas 2 h por semana.</li>
          <li><B>No avanzas sin verificar</B> al día siguiente lo de ayer.</li>
          <li><B>Lo nuevo tiene tope</B> hasta terminar lo actual. Apúntalo en vez de empezarlo.</li>
          <li><B>Nada de brain dumps</B> (ExamTopics): riesgo de veto en los exámenes de Microsoft. Simuladores oficiales sí.</li>
          <li><B>Un mal día no borra nada</B>: el récord nunca baja, el rating tiene suelo y la racha aguanta dos días de descanso.</li>
        </Lista>
      </Seccion>

      <Seccion numero="05" titulo="Qué hay dentro">
        <p>SC-300 (con un tema entero de trampas sacadas de tu bitácora), AI Fluency, AB-410, Aprender a aprender, AZ-305, AZ-104, AZ-900, PL-300, AZ-800 y AZ-500. Para añadir un curso nuevo basta un archivo JSON.</p>
        <p><B>La lluvia te habla</B>: se acelera cuando aciertas, se tiñe de rojo cuando fallas y va mostrando palabras de los temas que ya dominas. Solo se ve entera en Inicio; mientras estudias se queda en calma.</p>
        <p className="text-sm text-fosforo-300">Instálala en el celular: en el navegador, menú, "Añadir a pantalla de inicio". Funciona sin conexión.</p>
      </Seccion>

      <button className="btn-primario" onClick={() => navegar('inicio')}>
        A estudiar
      </button>
    </div>
  )
}
