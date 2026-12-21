// Inicio: la app decide (Misión de hoy) y todo lo demás está a un toque.
// Dos puertas grandes, como las dos pastillas: la roja es aprender de verdad,
// la azul son dos minutos de reel para los días flojos (y cuenta para la racha).
import { useState } from 'react'
import { useEstado } from '../estado.js'
import { construirSesion, sesionVigente } from '../lib/sessionBuilder.js'
import { hoyISO } from '../lib/leitner.js'
import { nivelDesdeXp } from '../lib/xp.js'
import { rafagaInicial } from '../lib/rafaga.js'
import { progresoExamen } from '../lib/progreso.js'
import { misionDelDia, vencidosDe, siguienteDominio } from '../lib/aprendizaje.js'
import { useAmbiente } from '../lib/ambiente.js'
import { useInfoVoz } from '../lib/usarVoz.js'
import { abrirEn } from '../lib/desplazar.js'
import { AnilloExamen } from '../components/ProgressBar.jsx'
import BannerRetiro from '../components/BannerRetiro.jsx'
import { IcoAltavoz, IcoAprender, IcoFlecha, IcoRafaga, IcoTarjetas, Pastilla } from '../components/Iconos.jsx'

const DETALLE_MISION = {
  // Cortos: en el móvil caben en una línea y dejan ver la pastilla azul entera.
  aprender: 'Un tema nuevo, a fondo. 15 min.',
  repaso: 'Lo que toca hoy. Unos 5 min.',
  libre: 'Nada pendiente: un reel y listo.',
}

export default function Home() {
  const { estado, actualizar, examenes, examenActivo, navegar } = useEstado()
  const [aviso, setAviso] = useState(null)
  const infoVoz = useInfoVoz()
  useAmbiente('normal')

  if (!examenActivo) return <p className="tarjeta">No hay cursos cargados.</p>

  const codigo = examenActivo.meta.codigo
  const datosExamen = estado.examenes[codigo] ?? { xp: 0, leitner: {} }
  const { nivel, xpEnNivel, xpParaSubir } = nivelDesdeXp(datosExamen.xp)
  const progreso = progresoExamen(examenActivo.datos, datosExamen.leitner)
  const rafaga = estado.rafaga?.[codigo] ?? rafagaInicial()
  const mision = misionDelDia(estado, examenes, codigo)
  const porAprender = siguienteDominio(examenActivo.datos, estado, codigo)

  // Solo cuenta la sesión empezada hoy en este curso: una de otro día caduca.
  const sesionPendiente = sesionVigente(estado.sesion, codigo, hoyISO())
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
      setAviso('No hay tarjetas pendientes hoy en este curso. Prueba Aprender o un Reel.')
      return
    }
    actualizar((s) => {
      s.examenActivo = codigoCurso
      s.sesion = { ...sesion, examen: codigoCurso, fecha: hoyISO(), indice: 0, respondidos: 0, aciertos: 0, xpGanado: 0, terminada: false }
    })
    navegar('sesion')
  }

  const hacerMision = () => {
    if (sesionPendiente) return navegar('sesion')
    if (!mision || mision.tipo === 'libre') return navegar('reel')
    // La misión promete un número de tarjetas: la sesión trae esas y ninguna más.
    if (mision.tipo === 'repaso') return iniciarSesion('vencidas', mision.codigo)
    actualizar((s) => {
      s.examenActivo = mision.codigo
      s.aprenderDominio = mision.dominioId
    })
    navegar('aprender')
  }

  const programa = (Icono, titulo, detalle, alPulsar) => (
    <button
      className="tarjeta flex min-h-[92px] flex-col items-start gap-1 !p-3 text-left transition-all hover:border-fosforo-500 hover:shadow-fosforo active:scale-[0.98]"
      onClick={alPulsar}
    >
      <Icono className="h-5 w-5 text-fosforo-500" />
      <span className="font-mono text-sm font-bold text-fosforo-50">{titulo}</span>
      <span className="text-xs leading-snug text-fosforo-300">{detalle}</span>
    </button>
  )

  return (
    <div className="encender">
      {/* Selector de curso */}
      <div className="-mx-4 mb-3 overflow-x-auto px-4 pb-1">
        <div className="flex w-max gap-2" role="group" aria-label="Curso activo">
          {examenes.map((e) => {
            const v = vencidosDe(e.datos, estado.examenes[e.meta.codigo]?.leitner ?? {})
            const activo = e.meta.codigo === codigo
            return (
              <button
                key={e.meta.codigo}
                ref={activo ? (el) => el?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }) : undefined}
                onClick={() => cambiarCurso(e.meta.codigo)}
                aria-pressed={activo}
                className={`chip ${activo ? 'chip-activo' : ''}`}
              >
                {e.meta.codigo}
                {v > 0 && (
                  <span
                    className={`rounded-sm px-1 text-[11px] font-bold ${activo ? 'bg-fosforo-950 text-ambar' : 'bg-ambar text-black'}`}
                    title={`${v} tarjetas por repasar`}
                  >
                    {v}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <BannerRetiro examen={examenActivo.datos} />

      {/* Solo en un aparato donde su voz grabada aún no se ha activado: un toque y a Ajustes. */}
      {infoVoz.nClips > 0 && infoVoz.cifrado && !infoVoz.abierta && (
        <button
          className="mb-2 flex min-h-[44px] w-full items-center gap-2.5 rounded-md border border-ambar/60 bg-black/85 px-3 py-1.5 text-left text-sm text-fosforo-100 transition-colors hover:border-ambar"
          onClick={() => {
            abrirEn('aj-voz')
            navegar('ajustes')
          }}
        >
          <IcoAltavoz className="h-4 w-4 shrink-0 text-ambar" />
          <span className="min-w-0 flex-1">Activa tu voz en este aparato</span>
          <IcoFlecha className="h-4 w-4 shrink-0 text-ambar" />
        </button>
      )}

      <section className="tarjeta visor mb-3 flex items-center justify-between gap-4 !py-4">
        <div className="min-w-0">
          <p className="etiqueta mb-1">Programa activo</p>
          <h1 className="titulo cursor !text-2xl">{codigo}</h1>
          <p className="mb-2 mt-1 text-sm leading-snug text-fosforo-300">{examenActivo.datos.nombre}</p>
          <p className="font-mono text-sm text-fosforo-100">
            NIVEL <span className="font-bold text-fosforo-500">{nivel}</span>
            <span className="text-fosforo-300">
              {' '}
              · {xpEnNivel}/{xpParaSubir} XP
            </span>
          </p>
        </div>
        <AnilloExamen porcentaje={progreso} etiqueta="dominado" tamano={100} />
      </section>

      {/* Pastilla roja: la misión. Cero decisiones. Es el botón de la pantalla:
          lleva dentro una barra rellena para que se vea que se pulsa. */}
      <button
        className="tarjeta group mb-3 block w-full border-fosforo-500 text-left shadow-fosforo transition-all hover:shadow-fosforo-fuerte active:scale-[0.99]"
        onClick={hacerMision}
      >
        <span className="flex items-center gap-3.5">
          <Pastilla color="roja" className="h-10 w-10 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="etiqueta block !text-fosforo-500">{sesionPendiente ? 'Sesión a medias' : 'Misión de hoy'}</span>
            <span className="block font-sans text-lg font-semibold leading-snug text-fosforo-50">
              {sesionPendiente ? `Reanudar (quedan ${quedan})` : mision?.texto}
            </span>
            <span className="mt-1 block text-sm text-fosforo-300">
              {sesionPendiente ? 'La dejaste a medias. Sigue donde estabas.' : DETALLE_MISION[mision?.tipo] ?? ''}
            </span>
          </span>
        </span>
        <span className="btn-primario mt-3 flex items-center justify-center gap-2 !py-3 group-hover:bg-fosforo-400">
          {sesionPendiente ? 'Reanudar' : 'Empezar'} <IcoFlecha className="h-5 w-5" />
        </span>
      </button>

      {/* Pastilla azul: lo mínimo que mantiene la racha. Botón secundario. */}
      <button
        className="tarjeta mb-5 flex w-full items-center gap-3 border-senal/60 !py-3.5 text-left transition-all hover:border-senal active:scale-[0.99]"
        onClick={() => navegar('reel')}
      >
        <Pastilla color="azul" className="h-9 w-9 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="etiqueta block !text-senal">Día flojo</span>
          <span className="block font-sans text-base font-semibold leading-snug text-fosforo-50">Reel de 5 preguntas</span>
          <span className="mt-0.5 block text-sm text-fosforo-300">Dos minutos. Cuenta para tu racha.</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-md border border-senal px-2.5 py-2 font-mono text-xs font-bold uppercase tracking-wide text-senal">
          2 min <IcoFlecha className="h-4 w-4" />
        </span>
      </button>

      <p className="etiqueta mb-2 inline-block rounded-sm bg-black/85 px-1.5 py-0.5">Otros modos</p>
      <div className="mb-4 grid grid-cols-3 gap-2">
        {programa(IcoAprender, 'Aprender', porAprender ? 'Elige tú el tema' : 'Curso aprendido', () => navegar('aprender'))}
        {programa(IcoRafaga, 'Ráfaga', `60 s · rating ${rafaga.rating}`, () => navegar('rafaga'))}
        {programa(IcoTarjetas, 'Repasar', 'Tarjetas de hoy', () =>
          sesionPendiente ? navegar('sesion') : iniciarSesion('dominio'),
        )}
      </div>

      {aviso && (
        <p className="caja-info mb-4 !bg-[#05161f]" role="status">
          {aviso}
        </p>
      )}

      <div className="tarjeta flex flex-wrap items-center justify-between gap-x-4 gap-y-2 !px-4 !py-3">
        <button className="enlace-discreto" onClick={() => iniciarSesion('repaso')}>
          Repaso general
        </button>
        <button className="enlace-discreto" onClick={() => navegar('metodo')}>
          Cómo funciona mi método
        </button>
      </div>
    </div>
  )
}
