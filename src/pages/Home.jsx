// Home: la app decide (Misión del día) y todo lo demás está a un toque.
import { useState } from 'react'
import { useEstado } from '../estado.js'
import { construirSesion } from '../lib/sessionBuilder.js'
import { nivelDesdeXp } from '../lib/xp.js'
import { rafagaInicial } from '../lib/rafaga.js'
import { progresoExamen } from '../lib/progreso.js'
import { misionDelDia, vencidosDe, siguienteDominio } from '../lib/aprendizaje.js'
import { AnilloExamen } from '../components/ProgressBar.jsx'
import BannerRetiro from '../components/BannerRetiro.jsx'

const AREAS = [
  { id: 'Microsoft', icono: '☁️' },
  { id: 'IA', icono: '🤖' },
  { id: 'Aprender', icono: '🧠' },
]

export default function Home() {
  const { estado, actualizar, examenes, examenActivo, navegar } = useEstado()
  const [aviso, setAviso] = useState(null)

  if (!examenActivo) return <p>No hay cursos cargados.</p>

  const codigo = examenActivo.meta.codigo
  const datosExamen = estado.examenes[codigo] ?? { xp: 0, leitner: {} }
  const { nivel } = nivelDesdeXp(datosExamen.xp)
  const progreso = progresoExamen(examenActivo.datos, datosExamen.leitner)
  const rafaga = estado.rafaga?.[codigo] ?? rafagaInicial()
  const mision = misionDelDia(estado, examenes, codigo)
  const porAprender = siguienteDominio(examenActivo.datos, estado, codigo)

  const sesionPendiente =
    estado.sesion && !estado.sesion.terminada && estado.sesion.indice < estado.sesion.items.length
  const quedan = sesionPendiente ? estado.sesion.items.length - estado.sesion.indice : 0

  const cambiarCurso = (c) => {
    setAviso(null)
    actualizar((s) => {
      s.examenActivo = c
    })
  }

  const iniciarSesion = (modo, codigoCurso = codigo) => {
    const curso = examenes.find((e) => e.meta.codigo === codigoCurso)
    const sesion = construirSesion({
      examen: curso.datos,
      leitner: estado.examenes[codigoCurso]?.leitner ?? {},
      tamano: estado.ajustes.tamanoSesion,
      modo,
    })
    if (sesion.items.length === 0) {
      setAviso('No hay tarjetas pendientes hoy en este curso. Prueba Aprender o un Reel 🙂')
      return
    }
    actualizar((s) => {
      s.examenActivo = codigoCurso
      s.sesion = { ...sesion, examen: codigoCurso, indice: 0, respondidos: 0, aciertos: 0, xpGanado: 0, terminada: false }
    })
    navegar('sesion')
  }

  const hacerMision = () => {
    if (sesionPendiente) return navegar('sesion')
    if (!mision || mision.tipo === 'libre') return navegar('reel')
    if (mision.tipo === 'repaso') return iniciarSesion('repaso', mision.codigo)
    actualizar((s) => {
      s.examenActivo = mision.codigo
      s.aprenderDominio = mision.dominioId
    })
    navegar('aprender')
  }

  return (
    <div className="mx-auto max-w-xl">
      {/* Selector de curso: chips por área */}
      <div className="-mx-4 mb-4 overflow-x-auto px-4 pb-1">
        <div className="flex w-max gap-2">
          {examenes.map((e) => {
            const a = AREAS.find((x) => x.id === (e.meta.area ?? 'Microsoft')) ?? AREAS[0]
            const v = vencidosDe(e.datos, estado.examenes[e.meta.codigo]?.leitner ?? {})
            const activo = e.meta.codigo === codigo
            return (
              <button
                key={e.meta.codigo}
                ref={activo ? (el) => el?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }) : undefined}
                onClick={() => cambiarCurso(e.meta.codigo)}
                className={`relative whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  activo
                    ? 'border-sky-500 bg-sky-500 text-white dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-sky-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {a.icono} {e.meta.codigo}
                {v > 0 && <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[10px] text-white">{v}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <BannerRetiro examen={examenActivo.datos} />

      <div className="tarjeta mb-4 flex items-center justify-between gap-4 !p-5">
        <div>
          <h1 className="text-xl font-bold">{examenActivo.meta.codigo}</h1>
          <p className="mb-2 text-sm text-slate-500 dark:text-slate-400">{examenActivo.datos.nombre}</p>
          <p className="text-sm">
            Nivel <span className="font-bold">{nivel}</span> ·{' '}
            <span className="text-slate-500 dark:text-slate-400">{datosExamen.xp} XP</span>
          </p>
        </div>
        <AnilloExamen porcentaje={progreso} etiqueta="dominado" />
      </div>

      {/* Misión del día: cero decisiones. */}
      <button
        className="mb-3 w-full rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-left text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-95"
        onClick={hacerMision}
      >
        <span className="block text-xs font-bold uppercase tracking-wider text-emerald-100">
          {sesionPendiente ? 'Sesión a medias' : 'Misión de hoy'}
        </span>
        <span className="block text-lg font-black leading-snug">
          {sesionPendiente ? `Reanudar (quedan ${quedan})` : mision?.texto}
        </span>
      </button>

      <div className="mb-3 grid grid-cols-2 gap-3">
        <button
          className="rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 p-4 text-left text-white shadow transition-transform hover:scale-[1.02] active:scale-95"
          onClick={() => navegar('aprender')}
        >
          <span className="block text-lg font-black">📖 Aprender</span>
          <span className="block text-xs text-violet-100">
            {porAprender ? 'Te lo explico, me lo explicas, quiz' : 'Curso aprendido ✓'}
          </span>
        </button>
        <button
          className="rounded-2xl bg-gradient-to-br from-pink-500 to-orange-500 p-4 text-left text-white shadow transition-transform hover:scale-[1.02] active:scale-95"
          onClick={() => navegar('reel')}
        >
          <span className="block text-lg font-black">🎬 Reel</span>
          <span className="block text-xs text-pink-100">3 opciones, 8 segundos, con voz</span>
        </button>
        <button
          className="rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 p-4 text-left text-white shadow transition-transform hover:scale-[1.02] active:scale-95"
          onClick={() => navegar('rafaga')}
        >
          <span className="block text-lg font-black">⚡ Ráfaga</span>
          <span className="block text-xs text-sky-100">60 s · rating {rafaga.rating}</span>
        </button>
        <button
          className="rounded-2xl bg-gradient-to-br from-slate-600 to-slate-800 p-4 text-left text-white shadow transition-transform hover:scale-[1.02] active:scale-95"
          onClick={() => (sesionPendiente ? navegar('sesion') : iniciarSesion('dominio'))}
        >
          <span className="block text-lg font-black">🗂️ Repasar</span>
          <span className="block text-xs text-slate-300">Tarjetas con repetición espaciada</span>
        </button>
      </div>

      {aviso && (
        <p className="mb-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-800 dark:bg-sky-900/30 dark:text-sky-200" role="status">
          {aviso}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <button className="enlace-discreto" onClick={() => iniciarSesion('repaso')}>
          Repaso general (mezcla temas)
        </button>
        <button className="enlace-discreto" onClick={() => navegar('metodo')}>
          ¿Cómo funciona mi método?
        </button>
      </div>
    </div>
  )
}
