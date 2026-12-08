import { Eye, Plus, Trash2 } from 'lucide-react'
import type { Luz } from '../types'
import { Campo } from './TituloPanel'

interface Props {
  luces: Luz[]
  seleccionado: number | null
  duracionClip: number
  onSeleccionar: (i: number) => void
  onAgregar: () => void
  onCambiar: (i: number, cambios: Partial<Luz>) => void
  onQuitar: (i: number) => void
  onVer: (i: number) => void
}

const BOTON =
  'press inline-flex items-center justify-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised'

const PRESETS: { nombre: string; valores: Partial<Luz> }[] = [
  { nombre: 'Oscurecer', valores: { brillo: -0.25, contraste: 1, saturacion: 1 } },
  { nombre: 'Aclarar', valores: { brillo: 0.2, contraste: 1, saturacion: 1 } },
  { nombre: 'Blanco y negro', valores: { brillo: 0, contraste: 1, saturacion: 0 } },
  { nombre: 'Más color', valores: { brillo: 0, contraste: 1.1, saturacion: 1.6 } },
  { nombre: 'Destello', valores: { brillo: 0.6, contraste: 1, saturacion: 1, duracion: 0.4, entrada: 0, salida: 0.3 } },
]

/** Un resumen corto de lo que hace el bloque, para la lista. */
const resumen = (l: Luz) => {
  const partes: string[] = []
  if (Math.abs(l.brillo) > 0.001) partes.push(l.brillo < 0 ? 'Oscurece' : 'Aclara')
  if (l.saturacion < 0.05) partes.push('B/N')
  else if (Math.abs(l.saturacion - 1) > 0.001) partes.push(l.saturacion < 1 ? 'Menos color' : 'Más color')
  if (Math.abs(l.contraste - 1) > 0.001) partes.push(l.contraste < 1 ? 'Menos contraste' : 'Más contraste')
  return partes.join(' · ') || 'Sin cambios'
}

export default function LuzPanel({
  luces,
  seleccionado,
  duracionClip,
  onSeleccionar,
  onAgregar,
  onCambiar,
  onQuitar,
  onVer,
}: Props) {
  const l = seleccionado !== null ? luces[seleccionado] : undefined

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onAgregar} className={`${BOTON} border-accent text-accent`}>
        <Plus size={15} aria-hidden />
        Luz aquí
      </button>

      {luces.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          Aún no hay bloques de luz. Lleva el video al momento donde quieras oscurecer, aclarar o cambiar el color
          y pulsa «Luz aquí».
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {luces.map((x, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={i === seleccionado}
                onClick={() => onSeleccionar(i)}
                className={`press flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${
                  i === seleccionado ? 'border-accent bg-raised' : 'border-line hover:bg-raised'
                }`}
              >
                <span className="truncate">{resumen(x)}</span>
                <span className="tnum shrink-0 text-xs text-muted">
                  {x.inicio.toFixed(1)} s · dura {x.duracion.toFixed(1)} s
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {l && seleccionado !== null && (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.nombre}
                type="button"
                onClick={() => onCambiar(seleccionado, p.valores)}
                className="press rounded-md border border-line px-2.5 py-1 text-xs hover:bg-raised"
              >
                {p.nombre}
              </button>
            ))}
          </div>

          <Campo etiqueta="Empieza en" valor={l.inicio} min={0} max={Math.max(0, duracionClip - 0.2)} paso={0.1} unidad="s" onChange={(inicio) => onCambiar(seleccionado, { inicio })} />
          <Campo etiqueta="Dura" valor={l.duracion} min={0.2} max={Math.max(0.2, duracionClip)} paso={0.1} unidad="s" onChange={(duracion) => onCambiar(seleccionado, { duracion })} />
          <Campo etiqueta="Brillo (− oscurece, + aclara)" valor={l.brillo} min={-1} max={1} paso={0.05} unidad="" onChange={(brillo) => onCambiar(seleccionado, { brillo })} />
          <Campo etiqueta="Contraste" valor={l.contraste} min={0} max={2} paso={0.05} unidad="" onChange={(contraste) => onCambiar(seleccionado, { contraste })} />
          <Campo etiqueta="Saturación (0 = blanco y negro)" valor={l.saturacion} min={0} max={3} paso={0.05} unidad="" onChange={(saturacion) => onCambiar(seleccionado, { saturacion })} />
          <Campo etiqueta="Tarda en entrar" valor={l.entrada} min={0} max={l.duracion} paso={0.05} unidad="s" onChange={(entrada) => onCambiar(seleccionado, { entrada })} />
          <Campo etiqueta="Tarda en salir" valor={l.salida} min={0} max={l.duracion} paso={0.05} unidad="s" onChange={(salida) => onCambiar(seleccionado, { salida })} />

          <div className="flex gap-2">
            <button type="button" onClick={() => onVer(seleccionado)} className={`${BOTON} flex-1`}>
              <Eye size={15} aria-hidden />
              Ver
            </button>
            <button type="button" onClick={() => onQuitar(seleccionado)} className={`${BOTON} flex-1 text-bad`}>
              <Trash2 size={15} aria-hidden />
              Quitar
            </button>
          </div>

          <p className="text-xs leading-relaxed text-muted">
            «Ver» salta al momento de mayor efecto. La vista previa es aproximada: el color final lo decide el
            video regenerado.
          </p>
        </div>
      )}
    </div>
  )
}