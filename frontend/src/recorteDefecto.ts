import type { RecorteManual } from './types'

/** Sin recorte manual: la ventana centrada de siempre (igual que en el servidor). */
export const RECORTE_NINGUNO: RecorteManual = {
  activo: false,
  x: 50,
  y: 50,
  zoom: 1,
}