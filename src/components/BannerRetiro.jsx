// Aviso ámbar si el examen tiene fecha de retiro futura.
import { hoyISO } from '../lib/leitner.js'
import { IcoAviso } from './Iconos.jsx'

export default function BannerRetiro({ examen }) {
  const fecha = examen?.vigencia?.retirementDate
  if (!fecha || fecha <= hoyISO()) return null
  const texto =
    examen.avisoRetiro ??
    `Este examen se retira el ${fecha}${examen.vigencia?.sucesor ? ` (sucesor: ${examen.vigencia.sucesor})` : ''}.`
  return (
    <div className="caja-aviso mb-4 flex items-start gap-2 !bg-black/90 text-sm" role="note">
      <IcoAviso className="mt-0.5 h-4 w-4 shrink-0 text-ambar" />
      <span>{texto.replace(/^⚠️\s*/, '')}</span>
    </div>
  )
}
