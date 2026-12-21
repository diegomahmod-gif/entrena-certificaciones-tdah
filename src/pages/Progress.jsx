// Progreso: detalle por examen/dominio y vista de cajas Leitner.
import { useState } from 'react'
import { useEstado } from '../estado.js'
import { progresoDominio, progresoExamen, cajasPorExamen } from '../lib/progreso.js'
import { BarraDominio, AnilloExamen } from '../components/ProgressBar.jsx'
import BannerRetiro from '../components/BannerRetiro.jsx'
import { nivelDesdeXp } from '../lib/xp.js'
import { useAmbiente } from '../lib/ambiente.js'

const NOMBRES_CAJAS = ['Sin ver', 'Caja 1', 'Caja 2', 'Caja 3', 'Caja 4', 'Caja 5']

export default function Progress() {
  const { estado, examenes, examenActivo } = useEstado()
  const [codigo, setCodigo] = useState(examenActivo?.meta.codigo)
  useAmbiente('calma') // pantalla de leer cifras: la lluvia se aparta

  const examen = examenes.find((e) => e.meta.codigo === codigo) ?? examenes[0]
  if (!examen) return <p className="tarjeta">No hay cursos cargados.</p>

  const datosExamen = estado.examenes[examen.meta.codigo] ?? { xp: 0, leitner: {} }
  const { nivel, xpEnNivel, xpParaSubir } = nivelDesdeXp(datosExamen.xp)
  const cajas = cajasPorExamen(examen.datos, datosExamen.leitner)

  return (
    <div className="encender">
      <div className="tarjeta mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 !py-3">
        <h1 className="titulo">Progreso</h1>
        <label className="flex min-w-0 items-center gap-2 font-mono text-xs uppercase tracking-wider text-fosforo-300">
          Curso
          <select className="campo min-w-0 max-w-full" value={examen.meta.codigo} onChange={(e) => setCodigo(e.target.value)}>
            {examenes.map((ex) => (
              <option key={ex.meta.codigo} value={ex.meta.codigo}>
                {ex.meta.codigo}
              </option>
            ))}
          </select>
        </label>
      </div>

      <BannerRetiro examen={examen.datos} />

      <section className="tarjeta visor mb-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-sans text-lg font-semibold leading-snug text-fosforo-50">{examen.datos.nombre}</h2>
          <p className="mb-2 mt-0.5 text-xs text-fosforo-300">
            {examen.datos.certificacion} · cobertura {examen.meta.cobertura}
          </p>
          <p className="font-mono text-sm text-fosforo-100">
            NIVEL <span className="font-bold text-fosforo-500">{nivel}</span>{' '}
            <span className="text-fosforo-300">
              · {xpEnNivel}/{xpParaSubir} XP para subir
            </span>
          </p>
        </div>
        <AnilloExamen porcentaje={progresoExamen(examen.datos, datosExamen.leitner)} etiqueta="dominado" />
      </section>

      <section className="tarjeta mb-4">
        <h3 className="etiqueta mb-3 !text-fosforo-500">Por tema</h3>
        <div className="space-y-4">
          {examen.datos.dominios.map((d) => (
            <BarraDominio
              key={d.id}
              etiqueta={d.dominio}
              ponderacion={d.ponderacion}
              porcentaje={progresoDominio(d, datosExamen.leitner)}
            />
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-fosforo-300">
          El % de un tema = items en caja 4 o 5. El anillo pondera cada tema con su peso oficial en el examen.
        </p>
      </section>

      <section className="tarjeta">
        <h3 className="etiqueta mb-3 !text-fosforo-500">Cajas de repaso</h3>
        <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
          {NOMBRES_CAJAS.map((nombre, caja) => (
            <div key={caja} className="rounded-md border border-fosforo-800 bg-black/60 p-2">
              <p className="font-mono text-lg font-bold tabular-nums text-fosforo-50">{cajas[caja]}</p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-fosforo-300">{nombre}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-fosforo-300">
          Intervalos de repaso: 0, 1, 3, 7 y 21 días según la caja. Fallar devuelve el item a la caja 1.
        </p>
      </section>
    </div>
  )
}
