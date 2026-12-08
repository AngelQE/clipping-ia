import { clamp } from './lib/num'
import type { Efecto } from './types'

/** Lista vacía compartida: así React no cree que cambió en cada dibujo. */
export const SIN_EFECTOS: Efecto[] = []

/** Un bloque de zoom nuevo, con los mismos valores por defecto que el servidor. */
export const crearZoom = (inicio: number): Efecto => ({
  tipo: 'zoom',
  inicio,
  duracion: 2,
  zoom: 1.3,
  x: 50,
  y: 50,
  entrada: 0.4,
  salida: 0.4,
})

/** El zoom en el segundo t del clip. Es la misma cuenta que _filtro_zoom del servidor:
 *  z = zoom total; dx, dy = cuánto se corre el video (en fracción del cuadro) para que el punto elegido no se mueva. */
export function zoomEn(efectos: Efecto[], t: number) {
  let k = 0
  let kx = 0
  let ky = 0
  for (const e of efectos) {
    if (e.tipo !== 'zoom') continue
    const a = Math.max(e.entrada, 0.001)
    const b = Math.max(e.salida, 0.001)
    const u = clamp(Math.min((t - e.inicio) / a, (e.inicio + e.duracion - t) / b), 0, 1)
    const f = u * u * (3 - 2 * u) // sube y baja suave
    const aporte = (e.zoom - 1) * f
    k += aporte
    kx += (e.x / 100) * aporte
    ky += (e.y / 100) * aporte
  }
  return { z: 1 + k, dx: kx, dy: ky }
}