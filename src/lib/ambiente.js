// Ambiente: canal entre las pantallas y la lluvia de fondo. La lluvia no es
// decoración: es la respuesta de la app a lo que haces.
//  - modo 'normal': pantallas de paso, la lluvia se ve entera.
//  - modo 'calma': estás leyendo o respondiendo, se aparta.
//  - pulso 'exito' | 'error' | 'nivel': reacción inmediata a una respuesta.
import { useEffect } from 'react'

const oyentes = new Set()
let modo = 'normal'

export const ambiente = {
  get modo() {
    return modo
  },
  setModo(m) {
    if (m === modo) return
    modo = m
    oyentes.forEach((fn) => fn({ tipo: 'modo', modo }))
  },
  pulso(pulso) {
    oyentes.forEach((fn) => fn({ tipo: 'pulso', pulso }))
  },
  suscribir(fn) {
    oyentes.add(fn)
    return () => oyentes.delete(fn)
  },
}

/** Fija el ambiente mientras la pantalla está montada. */
export function useAmbiente(m) {
  useEffect(() => {
    ambiente.setModo(m)
  }, [m])
}
