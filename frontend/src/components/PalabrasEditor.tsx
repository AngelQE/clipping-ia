import { useRef, useState } from 'react'
import { formatTime } from '../lib/time'
import type { Palabra } from '../types'

interface Props {
  palabras: Palabra[]
  inicio: number
  fin: number
  correcciones: Record<string, string>
  onCorregir: (i: number, texto: string | null) => void // null = volver a la palabra original
  onIrA: (t: number) => void
}

export default function PalabrasEditor({ palabras, inicio, fin, correcciones, onCorregir, onIrA }: Props) {
  const [editando, setEditando] = useState<number | null>(null)
  const cancelado = useRef(false)
  const dentro = palabras.filter((p) => p.fin > inicio && p.inicio < fin)

  if (dentro.length === 0) {
    return <p className="text-sm text-muted">Este clip no tiene palabras transcritas.</p>
  }

  return (
    <div className="flex flex-wrap gap-x-1 gap-y-1.5 text-sm leading-relaxed">
      {dentro.map((p) => {
        const corregida = correcciones[String(p.i)]
        const texto = corregida ?? p.texto

        if (editando === p.i) {
          return (
            <input
              key={p.i}
              autoFocus
              defaultValue={texto}
              size={Math.max(texto.length, 3)}
              aria-label={`Corregir la palabra "${p.texto}"`}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => {
                const nuevo = e.currentTarget.value.trim()
                const abortado = cancelado.current
                cancelado.current = false
                setEditando(null)
                if (abortado) return
                onCorregir(p.i, nuevo === '' || nuevo === p.texto ? null : nuevo)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') {
                  cancelado.current = true
                  e.currentTarget.blur()
                }
              }}
              className="rounded border border-accent bg-raised px-1 text-white"
            />
          )
        }

        return (
          <button
            key={p.i}
            type="button"
            title={formatTime(p.inicio, true)}
            onClick={() => {
              onIrA(p.inicio)
              setEditando(p.i)
            }}
            className={`press rounded px-1 hover:bg-raised ${
              corregida !== undefined ? 'text-accent underline decoration-dotted' : ''
            }`}
          >
            {texto}
          </button>
        )
      })}
    </div>
  )
}