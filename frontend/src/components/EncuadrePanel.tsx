import type { RecorteManual } from '../types'
import { Campo } from './TituloPanel'

interface Props {
  recorte: RecorteManual
  onChange: (cambios: Partial<RecorteManual>) => void
  formato?: 'original' | 'recorte' | 'borroso'
}

export default function EncuadrePanel({ recorte, onChange, formato }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center justify-between gap-3 text-sm">
        Usar recorte manual
        <input
          type="checkbox"
          checked={recorte.activo}
          onChange={(e) => onChange({ activo: e.target.checked })}
        />
      </label>

      <Campo etiqueta="Zoom" valor={recorte.zoom} min={1} max={4} paso={0.05} unidad="×" onChange={(zoom) => onChange({ activo: true, zoom })} />
      <Campo etiqueta="Centro horizontal" valor={recorte.x} min={0} max={100} paso={0.1} unidad="%" onChange={(x) => onChange({ activo: true, x })} />
      <Campo etiqueta="Centro vertical" valor={recorte.y} min={0} max={100} paso={0.1} unidad="%" onChange={(y) => onChange({ activo: true, y })} />

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onChange({ activo: false, x: 50, y: 50, zoom: 1 })}
          className="press rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
        >
          Restablecer
        </button>
      </div>

      {recorte.activo && formato && formato !== 'recorte' && (
        <p className="text-xs leading-relaxed text-warn">
          Este clip está en formato «{formato}». Al guardar pasará a formato «recorte».
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted">
        En la vista previa: haz clic para centrar el recorte en ese punto, arrastra para mover el video y usa
        la rueda del ratón para acercar o alejar. Al guardar, el clip se vuelve a generar.
      </p>
    </div>
  )
}