/** 75.5 -> "01:15"  |  con milisegundos -> "01:15.500" */
export function formatTime(segundos: number, milisegundos = false): string {
  const s = Math.max(0, segundos)
  const minutos = Math.floor(s / 60)
  const resto = s - minutos * 60
  const entero = Math.floor(resto)
  const base = `${String(minutos).padStart(2, '0')}:${String(entero).padStart(2, '0')}`
  if (!milisegundos) return base
  return `${base}.${String(Math.floor((resto - entero) * 1000)).padStart(3, '0')}`
}