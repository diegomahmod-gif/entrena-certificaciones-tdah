// Resultado de un duelo: quién ganó, qué pasó con tu rating y tu liga, y tus
// errores con su porqué. Debajo del veredicto, una sola acción principal: el
// siguiente duelo, o cerrar por hoy cuando acabas de cumplir la meta del día.
import { useEffect } from 'react'
import { sonido } from '../../lib/sonido.js'
import { ambiente } from '../../lib/ambiente.js'
import { conPunto, sinRotulo } from '../../lib/texto.js'
import { VICTORIAS_META } from '../../lib/arena.js'
import { Dato } from '../SessionSummary.jsx'
import { IcoFlecha } from '../Iconos.jsx'
import { Estrellas, Insignia, Puntos, colorDeLiga } from './piezas.jsx'

const TITULO = { victoria: 'Victoria', derrota: 'Derrota', empate: 'Empate' }
const COLOR_TITULO = { victoria: 'text-fosforo-500', derrota: 'text-peligro', empate: 'text-ambar' }

function comentario(informe, partida) {
  const { resultado, resumen, abandono } = informe
  const rival = partida.rival.nombre
  if (partida.tipo === 'entreno') {
    return resumen.perfecto
      ? 'Todas bien a la primera.'
      : `Acertaste ${resumen.aciertos} de ${resumen.total}. Las que fallaste vuelven en los duelos.`
  }
  if (abandono) return 'Saliste antes de terminar.'
  if (resultado === 'victoria') return resumen.perfecto ? 'Sin un solo error.' : resumen.ko ? 'Por K.O.' : 'Terminaste con más vida.'
  if (resultado === 'derrota') return resumen.ko ? `${rival} te dejó sin vida.` : `${rival} terminó con más vida.`
  return 'Ni la pregunta de desempate los separó.'
}

/** Cómo se llama el botón que lleva al siguiente duelo. */
function textoSiguiente(accion, partida, informe) {
  if (accion.tipo === 'defensa') return 'Defensa del día'
  if (accion.tipo === 'rapida') return partida.tipo === 'rapida' ? 'Otra partida' : 'Partida rápida'
  if (accion.tipo === 'tema') return 'Otra de este tema'
  if (!partida.enCamino) return 'Seguir el camino'
  if (accion.nivelIdx === partida.nivelIdx && accion.etapa === partida.etapa) return 'Revancha'
  if (accion.tipo === 'entreno') return informe.nivelSuperado ? 'Siguiente nivel' : 'Seguir el camino'
  if (accion.tipo === 'jefe') return '¡A por el jefe!'
  return 'Siguiente rival'
}

export default function Resultado({ informe, partida, duelo, niveles, siguiente, alSeguir, alCamino, alBriefing, alCerrarHoy }) {
  const { resultado, resumen } = informe
  const esEntreno = partida.tipo === 'entreno'
  const gano = resultado === 'victoria'
  const nivel = partida.nivelIdx != null ? niveles[partida.nivelIdx] : null

  useEffect(() => {
    sonido.finCarrera(gano)
    ambiente.pulso(!gano ? 'error' : informe.ascenso || informe.nivelSuperado ? 'nivel' : 'exito')
  }, [])

  // Lo que se jugó fuera del camino se repite tal cual; lo demás sigue el camino.
  const fueraDelCamino = partida.tipo === 'rapida' || partida.tipo === 'tema'
  const proxima = fueraDelCamino ? { tipo: partida.tipo, nivelIdx: partida.nivelIdx ?? undefined } : siguiente
  const perdioConJefe = partida.tipo === 'jefe' && resultado !== 'victoria' && !!nivel?.briefing

  const porId = Object.fromEntries([...duelo.preguntas, duelo.reserva].filter(Boolean).map((p) => [p.id, p]))
  const errores = duelo.turnos.filter((t) => !t.ok && porId[t.preguntaId]).map((t) => ({ turno: t, pregunta: porId[t.preguntaId] }))

  const signo = informe.delta > 0 ? '+' : informe.delta < 0 ? '−' : ''
  const adelantados = informe.adelantados ?? []
  const nombres =
    adelantados.length > 2
      ? `${adelantados[0].nombre}, ${adelantados[1].nombre} y ${adelantados.length - 2} más`
      : adelantados.map((x) => x.nombre).join(' y ')

  return (
    <div className="encender">
      <section className="tarjeta visor mb-4 text-center" aria-label="Resultado del duelo">
        <p className="etiqueta mb-2">{partida.titulo}</p>
        <h2 className={`font-mono text-4xl font-bold uppercase tracking-wide ${esEntreno ? 'text-fosforo-50' : COLOR_TITULO[resultado]}`}>
          {esEntreno ? 'Entreno hecho' : TITULO[resultado]}
        </h2>
        <p className="mt-1 text-sm text-fosforo-100">{comentario(informe, partida)}</p>

        {esEntreno && <Estrellas n={informe.estrellas} className="mt-3 block text-3xl" />}

        {informe.puntua && (
          <div className="mt-5 flex items-center justify-center gap-3">
            <Insignia liga={informe.ligaDespues} className="h-14 w-14 shrink-0" />
            <div className="text-left">
              <p className="font-mono text-3xl font-bold tabular-nums leading-none text-fosforo-50">
                {informe.ratingDespues}{' '}
                <span
                  className={`inline-block text-xl ${informe.delta > 0 ? 'text-fosforo-500' : informe.delta < 0 ? 'text-peligro' : 'text-fosforo-300'}`}
                  style={{ animation: 'saltar 0.5s ease-out both' }}
                >
                  {signo}
                  {Math.abs(informe.delta)}
                </span>
              </p>
              <p className="mt-1 font-mono text-sm font-bold" style={{ color: colorDeLiga(informe.ligaDespues.id) }}>
                {informe.ligaDespues.etiqueta}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2.5 text-left">
          {informe.ascenso && (
            <p className="caja-ok text-center font-semibold !text-fosforo-50" role="status">
              Ascenso a {informe.ligaDespues.etiqueta}
            </p>
          )}
          {informe.escudo && (
            <p className="caja-info" role="status">
              <span className="caja-rotulo text-senal">Escudo anti-tilt:</span> van varias derrotas seguidas, así que esta no te quitó rating.
            </p>
          )}
          {informe.nivelSuperado && (
            <div className="caja-ok text-center" role="status">
              <p className="font-semibold text-fosforo-50">Nivel superado: {informe.nivelSuperado.nombre}</p>
              <Estrellas n={informe.estrellas} className="block text-2xl" />
              <p className="text-sm">
                {informe.caminoCompletado
                  ? 'Camino completado: venciste a todos los jefes.'
                  : `Se abre el nivel ${informe.desbloqueado.indice + 1}: ${informe.desbloqueado.nombre}.`}
              </p>
            </div>
          )}
          {informe.mejoraEstrellas && nivel && (
            <p className="caja-ok text-center" role="status">
              Mejor marca contra {nivel.jefe.nombre}: <Estrellas n={informe.estrellas} />
            </p>
          )}
        </div>

        {informe.puntua && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-fosforo-100">
            <span>
              {informe.metaCumplida
                ? 'Meta de hoy cumplida'
                : informe.metaDespues > VICTORIAS_META
                  ? 'Meta de hoy cumplida: esta fue extra'
                  : `Meta de hoy: ${informe.metaDespues} de ${VICTORIAS_META} victorias`}
            </span>
            <Puntos hechos={informe.metaDespues} total={VICTORIAS_META} />
          </div>
        )}
        {informe.puntua && informe.puestoDespues != null && (
          <p className="mt-1.5 font-mono text-xs text-fosforo-300">
            Puesto {informe.puestoDespues} de {informe.participantes}
            {adelantados.length > 0 && ` · adelantaste a ${nombres}`}
          </p>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2">
          <Dato valor={`${resumen.aciertos}/${resumen.total}`} nombre="aciertos" />
          <Dato valor={`x${resumen.mejorCombo}`} nombre="combo" />
          <Dato
            valor={resumen.tiempoMedioMs != null ? `${(resumen.tiempoMedioMs / 1000).toFixed(1).replace('.', ',')}s` : '·'}
            nombre="rapidez"
          />
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {informe.metaCumplida ? (
            <>
              <button className="btn-primario" onClick={alCerrarHoy} autoFocus>
                Terminar por hoy
              </button>
              {proxima && (
                <button className="btn-secundario" onClick={() => alSeguir(proxima)}>
                  {textoSiguiente(proxima, partida, informe)}
                </button>
              )}
            </>
          ) : (
            proxima && (
              <button className="btn-primario flex items-center justify-center gap-2" onClick={() => alSeguir(proxima)} autoFocus>
                {textoSiguiente(proxima, partida, informe)} <IcoFlecha className="h-5 w-5" />
              </button>
            )
          )}
          {perdioConJefe && (
            <button className="btn-secundario" onClick={() => alBriefing(partida.nivelIdx)}>
              Repasar el briefing del nivel
            </button>
          )}
          <button className="btn-secundario" onClick={alCamino}>
            Volver al camino
          </button>
        </div>
      </section>

      {errores.length > 0 && (
        <section className="tarjeta" aria-label="Tus errores">
          <h3 className="etiqueta mb-1 !text-fosforo-500">Tus errores ({errores.length})</h3>
          <p className="mb-3 text-xs text-fosforo-300">Tócalos si quieres el porqué.</p>
          <div className="space-y-2">
            {errores.map(({ turno, pregunta }) => {
              const correcta = pregunta.opciones.find((o) => o.correcta)
              const elegida = turno.eleccion ? pregunta.opciones.find((o) => o.texto === turno.eleccion) : null
              return (
                <details key={turno.preguntaId} className="caja-neutra">
                  <summary className="cursor-pointer font-sans text-[15px] font-semibold leading-snug text-fosforo-50">
                    {pregunta.pregunta}
                  </summary>
                  <div className="mt-3 space-y-2">
                    {elegida ? (
                      <p className="caja-no">
                        <span className="caja-rotulo text-peligro-claro">Elegiste:</span> {conPunto(elegida.texto)}{' '}
                        {sinRotulo(elegida.explicacion)}
                      </p>
                    ) : (
                      <p className="font-mono text-xs text-fosforo-300">
                        {turno.noSe ? '> Dijiste "No sé".' : '> Se te acabó el tiempo.'}
                      </p>
                    )}
                    <p className="caja-ok">
                      <span className="caja-rotulo text-fosforo-500">Era:</span> {conPunto(correcta.texto)}{' '}
                      {sinRotulo(correcta.explicacion)}
                    </p>
                    {pregunta.ejemplo && (
                      <p className="caja-info">
                        <span className="caja-rotulo text-senal">En tu mundo:</span> {pregunta.ejemplo}
                      </p>
                    )}
                  </div>
                </details>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
