import type { MarcaAgua } from './types'

/** Una marca "vacía": sin imagen y apagada, con la posición y tamaño por defecto (igual que en el servidor). */
export const MARCA_NINGUNA: MarcaAgua = {
  visible: false,
  archivo: '',
  x: 82,
  y: 12,
  escala: 18,
  opacidad: 0.8,
}