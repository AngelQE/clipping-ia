import { useCallback, useEffect, useRef, useState } from 'react'
import { listarProcesos } from '../api'
import type { ProcesoVideo } from '../api'

const ACTIVO = (p: ProcesoVideo) => p.estado === 'en_cola' || p.estado === 'procesando'

/** Sigue los videos que se procesan en el servidor y avisa una sola vez cuando cada uno termina. */
export function useProcesos(habilitado: boolean, alTerminar: (p: ProcesoVideo) => void) {
  const [procesos, setProcesos] = useState<ProcesoVideo[]>([])
  const conocidos = useRef<Set<string> | null>(null)
  const alTerminarRef = useRef(alTerminar)
  useEffect(() => {
    alTerminarRef.current = alTerminar
  })

  const refrescar = useCallback(async () => {
    const lista = await listarProcesos()
    setProcesos(lista)
    const terminados = lista.filter((p) => !ACTIVO(p))
    if (conocidos.current === null) {
      // Lo que ya había terminado antes de abrir la página no se vuelve a avisar
      conocidos.current = new Set(terminados.map((p) => p.id))
    } else {
      for (const p of terminados) {
        if (!conocidos.current.has(p.id)) {
          conocidos.current.add(p.id)
          alTerminarRef.current(p)
        }
      }
    }
    return lista
  }, [])

  const activos = procesos.filter(ACTIVO)
  const hayActivos = activos.length > 0

  useEffect(() => {
    if (habilitado) refrescar().catch(() => {})
  }, [habilitado, refrescar])

  // Solo se consulta mientras haya algo en marcha
  useEffect(() => {
    if (!habilitado || !hayActivos) return
    const reloj = window.setInterval(() => {
      refrescar().catch(() => {})
    }, 1500)
    return () => window.clearInterval(reloj)
  }, [habilitado, hayActivos, refrescar])

  return { activos, refrescar }
}