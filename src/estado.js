// Contexto global de estado + navegación.
import { createContext, useContext, useEffect } from 'react'

export const EstadoContexto = createContext(null)

/**
 * Devuelve { estado, actualizar, examenes, vista, navegar, setFoco }.
 * `actualizar(fn)` muta una copia del estado, la persiste en localStorage
 * y re-renderiza. Se llama tras CADA interacción.
 */
export function useEstado() {
  return useContext(EstadoContexto)
}

/**
 * Modo concentración: mientras `activo`, la app esconde sus barras de
 * navegación (menos cosas que tocar por error a mitad de una pregunta) y la
 * pantalla pone su propia barra fina con salida y contador (BarraFoco).
 */
export function useFoco(activo) {
  const { setFoco } = useEstado()
  useEffect(() => {
    setFoco(!!activo)
    return () => setFoco(false)
  }, [activo, setFoco])
}
