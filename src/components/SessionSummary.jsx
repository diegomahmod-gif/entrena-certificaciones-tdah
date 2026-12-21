// Resumen de sesión: aciertos, XP ganado y un CIERRE claro.
// El "otra sesión" es discreto (enlace secundario), no un botón grande.
import { useEffect } from 'react'
import { nivelDesdeXp } from '../lib/xp.js'
import { ambiente } from '../lib/ambiente.js'

export function Dato({ valor, nombre }) {
  return (
    <div className="rounded-md border border-fosforo-800 bg-black/60 p-3 text-center">
      <p className="font-mono text-2xl font-bold tabular-nums text-fosforo-50">{valor}</p>
      <p className="etiqueta mt-0.5 whitespace-nowrap !tracking-[0.12em]">{nombre}</p>
    </div>
  )
}

export default function SessionSummary({ sesion, xpTotal, onCerrar, onOtraSesion }) {
  const { nivel } = nivelDesdeXp(xpTotal)
  useEffect(() => {
    ambiente.pulso('nivel')
  }, [])
  return (
    <section className="tarjeta visor encender text-center" aria-label="Resumen de la sesión">
      <p className="etiqueta mb-2 !text-fosforo-500">Sesión completada</p>
      <h2 className="titulo mb-2 !text-2xl">Guardado.</h2>
      <p className="mb-6 text-sm text-fosforo-300">Buen trabajo. Lo que fallaste vuelve solo cuando toque.</p>
      <div className="mb-8 grid grid-cols-3 gap-3">
        <Dato valor={`${sesion.aciertos}/${sesion.respondidos}`} nombre="aciertos" />
        <Dato valor={`+${sesion.xpGanado}`} nombre="XP" />
        <Dato valor={nivel} nombre="nivel" />
      </div>
      <button className="btn-primario mb-4" onClick={onCerrar}>
        Terminar por hoy
      </button>
      <p>
        <button className="enlace-discreto" onClick={onOtraSesion}>
          ¿Con ganas de más? Otra sesión corta
        </button>
      </p>
    </section>
  )
}
