import { clamp } from './lib/num'
import type { Efecto } from './types'

/** Lista vacía compartida: así React no cree que cambió en cada dibujo. */
export const SIN_EFECTOS: Efecto[] = []

const DURACION_MIN = 0.2 // segundos: lo mínimo que dura un bloque
const redondear3 = (n: number) => Math.round(n * 1000) / 1000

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

/** Crea un zoom nuevo cerca de `inicio` (segundos desde el inicio del clip) en un hueco libre de la pista.
 *  Si cae dentro de otro bloque, se corre a su final; si el hueco es corto, el bloque sale más corto.
 *  Devuelve null si no cabe ni el mínimo. */
export function crearZoomLibre(efectos: Efecto[], inicio: number, duracionClip: number): Efecto | null {
  const nuevo = crearZoom(0)
  const ocupados = efectos
    .filter((e) => e.tipo === 'zoom')
    .map((e) => [e.inicio, e.inicio + e.duracion] as const)
    .sort((a, b) => a[0] - b[0])

  let desde = clamp(inicio, 0, Math.max(0, duracionClip - DURACION_MIN))
  for (const [a, b] of ocupados) {
    if (desde >= a && desde < b) desde = b // cae dentro de un bloque: se corre al final de ese bloque
  }
  const siguiente = ocupados.find(([a]) => a >= desde)
  const hasta = Math.min(duracionClip, siguiente ? siguiente[0] : duracionClip)
  const duracion = Math.min(nuevo.duracion, hasta - desde)
  if (duracion < DURACION_MIN) return null

  const suave = Math.min(nuevo.entrada, duracion / 2)
  return {
    ...nuevo,
    inicio: redondear3(desde),
    duracion: redondear3(duracion),
    entrada: redondear3(suave),
    salida: redondear3(suave),
  }
}

/** Lleva inicio y duración de un bloque a un lugar libre de su pista: sin montarse en los vecinos ni salirse del clip.
 *  ancla dice qué se está moviendo: 'mover' = todo el bloque, 'izq' = su borde izquierdo (el final se queda),
 *  'der' = su borde derecho (el inicio se queda). */
export function ubicarEnPista(
  efectos: Efecto[],
  i: number,
  deseado: { inicio: number; duracion: number },
  duracionClip: number,
  ancla: 'mover' | 'izq' | 'der' = 'mover',
) {
  const actual = efectos[i]
  const finActual = actual.inicio + actual.duracion
  const medio = actual.inicio + actual.duracion / 2

  // Hasta dónde llega el hueco libre: el vecino de la izquierda y el de la derecha
  let izq = 0
  let der = Math.max(duracionClip, finActual) // un bloque que ya se pasaba del clip no se encoge
  efectos.forEach((o, k) => {
    if (k === i || o.tipo !== actual.tipo) return
    if (o.inicio + o.duracion / 2 < medio) izq = Math.max(izq, o.inicio + o.duracion)
    else der = Math.min(der, o.inicio)
  })

  if (ancla === 'izq') {
    const inicio = clamp(deseado.inicio, izq, finActual - DURACION_MIN)
    return { inicio: redondear3(inicio), duracion: redondear3(finActual - inicio) }
  }
  if (ancla === 'der') {
    const duracion = clamp(deseado.duracion, DURACION_MIN, Math.max(DURACION_MIN, der - actual.inicio))
    return { inicio: actual.inicio, duracion: redondear3(duracion) }
  }
  const duracion = clamp(deseado.duracion, DURACION_MIN, Math.max(DURACION_MIN, der - izq))
  const inicio = clamp(deseado.inicio, izq, Math.max(izq, der - duracion))
  return { inicio: redondear3(inicio), duracion: redondear3(duracion) }
}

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