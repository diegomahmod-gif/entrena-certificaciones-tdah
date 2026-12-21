// Activar la voz grabada en este aparato. Los audios se publican cifrados: se
// escribe la frase una vez y el aparato guarda la llave (no la frase).
import { useState } from 'react'
import { FRASES, voz } from '../lib/voz.js'

export default function FraseVoz({ info }) {
  const [frase, setFrase] = useState('')
  const [ver, setVer] = useState(false)
  const [comprobando, setComprobando] = useState(false)
  const [aviso, setAviso] = useState(null)

  if (!info.cifrado || info.nClips === 0) return null

  const audios = `${info.nClips} audios${info.clipsDe ? ` con la voz de ${info.clipsDe}` : ''}`

  if (info.abierta) {
    return (
      <div className="caja-ok mb-3 text-sm">
        <p>
          <span className="caja-rotulo text-fosforo-500">Voz grabada:</span> {audios}, protegidos con tu frase y ya
          activos en este aparato.
        </p>
        {aviso && (
          <p className="mt-2" role="status">
            {aviso}
          </p>
        )}
        <button
          type="button"
          className="enlace-discreto mt-2 !text-xs"
          onClick={async () => {
            const borrada = await voz.olvidarFrase()
            setAviso(borrada ? null : 'No pude borrarla del todo en este navegador. Borra los datos del sitio para quitarla.')
          }}
        >
          Olvidar la frase en este aparato
        </button>
      </div>
    )
  }

  const activar = async (e) => {
    e.preventDefault()
    if (!frase.trim() || comprobando) return
    setComprobando(true)
    setAviso(null)
    let r
    try {
      r = await voz.abrirConFrase(frase)
    } catch {
      r = { ok: false, motivo: 'cripto' }
    }
    setComprobando(false)
    if (r.ok) {
      setFrase('')
      setVer(false)
      setAviso(
        r.recordada ? null : 'Este navegador no deja recordarla: habrá que escribirla cada vez que abras la app aquí.',
      )
      voz.decir(FRASES.prueba)
    } else if (r.motivo === 'frase') {
      setAviso('Esa frase no abre los audios. Fíjate en mayúsculas, tildes y espacios.')
    } else {
      setAviso('No pude abrir los audios en este navegador. Recarga la página y prueba otra vez.')
    }
  }

  return (
    <form className="caja-aviso mb-3 text-sm" onSubmit={activar}>
      <p className="mb-1 font-semibold text-fosforo-50">Tu voz está protegida con tu frase</p>
      <p className="mb-3">
        Hay {audios}. Están publicados cifrados y solo suenan donde escribas tu frase. Escríbela una vez y este aparato
        la recuerda.
      </p>
      {info.puedeAbrir ? (
        <>
          {/* Campo de usuario oculto: así el gestor de contraseñas puede guardar y rellenar la frase. */}
          <input type="text" name="username" autoComplete="username" value="voz-estudio" readOnly hidden />
          <label htmlFor="frase-voz" className="etiqueta mb-1 block">
            Tu frase
          </label>
          <div className="flex gap-2">
            <input
              id="frase-voz"
              name="password"
              className="campo min-h-[44px] min-w-0 flex-1"
              type={ver ? 'text' : 'password'}
              value={frase}
              onChange={(e) => {
                setFrase(e.target.value)
                setAviso(null)
              }}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={aviso ? true : undefined}
              aria-describedby={aviso ? 'frase-voz-aviso' : undefined}
            />
            <button type="button" className="btn-secundario shrink-0" aria-pressed={ver} onClick={() => setVer((v) => !v)}>
              {ver ? 'Ocultar' : 'Ver'}
            </button>
          </div>
          <button type="submit" className="btn-secundario mt-3" disabled={!frase.trim() || comprobando}>
            {comprobando ? 'Comprobando...' : 'Activar mi voz'}
          </button>
        </>
      ) : (
        <p className="font-semibold text-fosforo-50">
          Este navegador no puede abrirlos en esta dirección: entra por la dirección que empieza por https.
        </p>
      )}
      {aviso && (
        <p id="frase-voz-aviso" className="mt-2 font-semibold text-fosforo-50" role="alert">
          {aviso}
        </p>
      )}
    </form>
  )
}
