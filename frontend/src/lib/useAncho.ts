import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { clamp } from './num'

/** Ancho de un panel que se redimensiona arrastrando su borde (o con las flechas del teclado).
 *  crecePorLaDerecha: true para un panel a la izquierda, false para uno a la derecha. */
export function useAncho(inicial: number, min: number, max: number, crecePorLaDerecha: boolean) {
  const [ancho, setAncho] = useState(inicial)
  const arrastre = useRef<{ x: number; ancho: number } | null>(null)
  const signo = crecePorLaDerecha ? 1 : -1

  return {
    ancho,
    min,
    max,
    agarre: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        arrastre.current = { x: e.clientX, ancho }
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        const a = arrastre.current
        if (!a) return
        setAncho(clamp(a.ancho + signo * (e.clientX - a.x), min, max))
      },
      onPointerUp: () => {
        arrastre.current = null
      },
      onPointerCancel: () => {
        arrastre.current = null
      },
      onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
        const paso = e.shiftKey ? 48 : 16
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setAncho((a) => clamp(a - signo * paso, min, max))
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          setAncho((a) => clamp(a + signo * paso, min, max))
        }
      },
    },
  }
}