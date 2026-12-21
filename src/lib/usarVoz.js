// Estado de la voz para la interfaz (qué voz española hay, cuántos clips).
import { useEffect, useState } from 'react'
import { voz } from './voz.js'

export function useInfoVoz() {
  const [info, setInfo] = useState(() => voz.info())
  useEffect(() => {
    const baja = voz.suscribir(() => setInfo(voz.info()))
    voz.iniciar().then(() => setInfo(voz.info()))
    return baja
  }, [])
  return info
}
