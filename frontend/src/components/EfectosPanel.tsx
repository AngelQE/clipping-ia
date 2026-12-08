import { Eye, Plus, Trash2 } from 'lucide-react'
import type { Efecto } from '../types'
import { Campo } from './TituloPanel'


interface Props {
  efectos: Efecto[]
  seleccionado: number | null
  duracionClip: number
  onSeleccionar: (i: number) => void
  onAgregar: () => void
  onCambiar: (i: number, cambios: Partial<Efecto>) => void
  onQuitar: (i: number) => void
  onVer: (i: number) => void
}

const BOTON =
  'press inline-flex items-center justify-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised'

export default function EfectosPanel({
  efectos,
  seleccionado,
  duracionClip,
  onSeleccionar,
  onAgregar,
  onCambiar,
  onQuitar,
  onVer,
}: Props) {
  const e = seleccionado !== null ? efectos[seleccionado] : undefined

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onAgregar} className={`${BOTON} border-accent text-accent`}>
        <Plus size={15} aria-hidden />
        Zoom aquí
      </button>

      {efectos.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          Aún no hay efectos. Lleva el video al momento donde quieras el zoom y pulsa «Zoom aquí».
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {efectos.map((x, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={i === seleccionado}
                onClick={() => onSeleccionar(i)}
                className={`press flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${
                  i === seleccionado ? 'border-accent bg-raised' : 'border-line hover:bg-raised'
                }`}
              >
                <span>Zoom {x.zoom.toFixed(2)}×</span>
                <span className="tnum text-xs text-muted">
                  {x.inicio.toFixed(1)} s · dura {x.duracion.toFixed(1)} s
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {e && seleccionado !== null && (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          <Campo etiqueta="Empieza en" valor={e.inicio} min={0} max={Math.max(0, duracionClip - 0.2)} paso={0.1} unidad="s" onChange={(inicio) => onCambiar(seleccionado, { inicio })} />
          <Campo etiqueta="Dura" valor={e.duracion} min={0.2} max={Math.max(0.2, duracionClip)} paso={0.1} unidad="s" onChange={(duracion) => onCambiar(seleccionado, { duracion })} />
          <Campo etiqueta="Zoom" valor={e.zoom} min={1} max={4} paso={0.05} unidad="×" onChange={(zoom) => onCambiar(seleccionado, { zoom })} />
          <Campo etiqueta="Tarda en acercarse" valor={e.entrada} min={0} max={e.duracion} paso={0.05} unidad="s" onChange={(entrada) => onCambiar(seleccionado, { entrada })} />
          <Campo etiqueta="Tarda en volver" valor={e.salida} min={0} max={e.duracion} paso={0.05} unidad="s" onChange={(salida) => onCambiar(seleccionado, { salida })} />

          <div className="flex gap-2">
            <button type="button" onClick={() => onCambiar(seleccionado, { entrada: 0.4, salida: 0.4 })} className={`${BOTON} flex-1`}>
              Suave
            </button>
            <button type="button" onClick={() => onCambiar(seleccionado, { entrada: 0, salida: 0 })} className={`${BOTON} flex-1`}>
              De golpe
            </button>
          </div>

          <Campo etiqueta="Punto horizontal" valor={e.x} min={0} max={100} paso={0.1} unidad="%" onChange={(x) => onCambiar(seleccionado, { x })} />
          <Campo etiqueta="Punto vertical" valor={e.y} min={0} max={100} paso={0.1} unidad="%" onChange={(y) => onCambiar(seleccionado, { y })} />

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
            Haz clic o arrastra en la vista previa para elegir hacia dónde se acerca. «Ver» salta al momento de
            mayor zoom. Con más de 2× la regeneración tarda mucho más.
          </p>
        </div>
      )}
    </div>
  )
}