import { clamp } from './lib/num'
import type { Efecto, Luz } from './types'

/** Listas vacías compartidas: así React no cree que cambiaron en cada dibujo. */
export const SIN_EFECTOS: Efecto[] = []
export const SIN_LUCES: Luz[] = []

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

/** Un bloque de luz nuevo: empieza oscureciendo un poco. */
export const crearLuz = (inicio: number): Luz => ({
  inicio,
  duracion: 2,
  brillo: -0.25,
  contraste: 1,
  saturacion: 1,
  entrada: 0.4,
  salida: 0.4,
})

/** Busca un hueco libre de una pista cerca de `inicio` (segundos desde el inicio del clip).
 *  Si cae dentro de otro bloque, se corre a su final; si el hueco es corto, el bloque sale más corto.
 *  Devuelve null si no cabe ni el mínimo. */
function huecoLibre(
  bloques: { inicio: number; duracion: number }[],
  inicio: number,
  duracionClip: number,
  duracionMax: number,
) {
  const ocupados = bloques.map((e) => [e.inicio, e.inicio + e.duracion] as const).sort((a, b) => a[0] - b[0])
  let desde = clamp(inicio, 0, Math.max(0, duracionClip - DURACION_MIN))
  for (const [a, b] of ocupados) {
    if (desde >= a && desde < b) desde = b // cae dentro de un bloque: se corre al final de ese bloque
  }
  const siguiente = ocupados.find(([a]) => a >= desde)
  const hasta = Math.min(duracionClip, siguiente ? siguiente[0] : duracionClip)
  const duracion = Math.min(duracionMax, hasta - desde)
  if (duracion < DURACION_MIN) return null
  return { inicio: redondear3(desde), duracion: redondear3(duracion) }
}

/** Crea un zoom nuevo en un hueco libre de la pista de zoom (o null si no cabe). */
export function crearZoomLibre(efectos: Efecto[], inicio: number, duracionClip: number): Efecto | null {
  const nuevo = crearZoom(0)
  const hueco = huecoLibre(efectos.filter((e) => e.tipo === 'zoom'), inicio, duracionClip, nuevo.duracion)
  if (!hueco) return null
  const suave = redondear3(Math.min(nuevo.entrada, hueco.duracion / 2))
  return { ...nuevo, ...hueco, entrada: suave, salida: suave }
}

/** Crea un bloque de luz nuevo en un hueco libre de la pista de luz (o null si no cabe). */
export function crearLuzLibre(luces: Luz[], inicio: number, duracionClip: number): Luz | null {
  const nuevo = crearLuz(0)
  const hueco = huecoLibre(luces, inicio, duracionClip, nuevo.duracion)
  if (!hueco) return null
  const suave = redondear3(Math.min(nuevo.entrada, hueco.duracion / 2))
  return { ...nuevo, ...hueco, entrada: suave, salida: suave }
}

/** Lleva inicio y duración de un bloque a un lugar libre de su pista: sin montarse en los vecinos ni salirse del clip.
 *  Sirve para cualquier lista de bloques de una misma pista.
 *  ancla dice qué se está moviendo: 'mover' = todo el bloque, 'izq' = su borde izquierdo (el final se queda),
 *  'der' = su borde derecho (el inicio se queda). */
export function ubicarEnPista<T extends { inicio: number; duracion: number }>(
  bloques: T[],
  i: number,
  deseado: { inicio: number; duracion: number },
  duracionClip: number,
  ancla: 'mover' | 'izq' | 'der' = 'mover',
) {
  const actual = bloques[i]
  const finActual = actual.inicio + actual.duracion
  const medio = actual.inicio + actual.duracion / 2

  // Hasta dónde llega el hueco libre: el vecino de la izquierda y el de la derecha
  let izq = 0
  let der = Math.max(duracionClip, finActual) // un bloque que ya se pasaba del clip no se encoge
  bloques.forEach((o, k) => {
    if (k === i) return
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

/** Qué tanto vale un bloque en el segundo t: 0 fuera, sube suave hasta 1, se queda y baja suave a 0. */
function envolvente(e: { inicio: number; duracion: number; entrada: number; salida: number }, t: number) {
  const a = Math.max(e.entrada, 0.001)
  const b = Math.max(e.salida, 0.001)
  const u = clamp(Math.min((t - e.inicio) / a, (e.inicio + e.duracion - t) / b), 0, 1)
  return u * u * (3 - 2 * u)
}

/** El zoom en el segundo t del clip. Es la misma cuenta que _filtro_zoom del servidor:
 *  z = zoom total; dx, dy = cuánto se corre el video (en fracción del cuadro) para que el punto elegido no se mueva. */
export function zoomEn(efectos: Efecto[], t: number) {
  let k = 0
  let kx = 0
  let ky = 0
  for (const e of efectos) {
    if (e.tipo !== 'zoom') continue
    const aporte = (e.zoom - 1) * envolvente(e, t)
    k += aporte
    kx += (e.x / 100) * aporte
    ky += (e.y / 100) * aporte
  }
  return { z: 1 + k, dx: kx, dy: ky }
}

/** La luz en el segundo t del clip. Es la misma cuenta que _filtro_luz del servidor. */
export function luzEn(luces: Luz[], t: number) {
  let brillo = 0
  let contraste = 0
  let saturacion = 0
  for (const l of luces) {
    const f = envolvente(l, t)
    brillo += l.brillo * f
    contraste += (l.contraste - 1) * f
    saturacion += (l.saturacion - 1) * f
  }
  return { brillo, contraste: 1 + contraste, saturacion: 1 + saturacion }
}

/** Un resumen corto de lo que hace un bloque de luz (para la lista y para la línea de tiempo). */
export const resumenLuz = (l: Luz) => {
  const partes: string[] = []
  if (Math.abs(l.brillo) > 0.001) partes.push(l.brillo < 0 ? 'Oscurece' : 'Aclara')
  if (l.saturacion < 0.05) partes.push('B/N')
  else if (Math.abs(l.saturacion - 1) > 0.001) partes.push(l.saturacion < 1 ? 'Menos color' : 'Más color')
  if (Math.abs(l.contraste - 1) > 0.001) partes.push(l.contraste < 1 ? 'Menos contraste' : 'Más contraste')
  return partes.join(' · ') || 'Sin cambios'
}