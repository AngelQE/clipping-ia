export const clamp = (valor: number, min: number, max: number) =>
  Math.min(max, Math.max(min, valor))

export const redondear1 = (valor: number) => Math.round(valor * 10) / 10