import type { EstiloSub } from '../types'
import { Campo } from './TituloPanel'

interface Props {
  estilo: EstiloSub
  onChange: (cambios: Partial<EstiloSub>) => void
}

function Color({ etiqueta, valor, onChange }: { etiqueta: string; valor: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm text-muted">
      {etiqueta}
      <input
        type="color"
        value={valor.toLowerCase()}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-14 cursor-pointer rounded border border-line bg-raised p-0.5"
      />
    </label>
  )
}

function Interruptor({ etiqueta, valor, onChange }: { etiqueta: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm text-muted">
      {etiqueta}
      <input type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Muestra aproximada: la fuente depende de la que tengas instalada. El resultado final lo dibuja ffmpeg. */
function Muestra({ e }: { e: EstiloSub }) {
  const cqw = (n: number) => `${(n / 1080) * 100}cqw`
  const frase = ['Así', 'se', 'verán', 'los', 'subtítulos', 'en', 'tu', 'clip'].slice(0, Math.max(1, e.max_palabras))
  return (
    <div
      aria-hidden
      className="relative aspect-9/16 w-36 overflow-hidden rounded-lg border border-line bg-[#0b0f14] @container"
    >
      <p
        className="absolute inset-x-[6%] text-center leading-tight"
        style={{
          bottom: `${e.posicion}%`,
          fontFamily: e.fuente,
          fontSize: cqw(e.tamano),
          fontWeight: e.negrita ? 700 : 400,
          textTransform: e.mayusculas ? 'uppercase' : 'none',
          color: e.color_texto,
          WebkitTextStroke: `${cqw(e.grosor_borde * 2)} ${e.color_borde}`,
          paintOrder: 'stroke fill',
        }}
      >
        {frase.map((p, i) => (
          <span key={i} style={{ color: e.resaltar && i === 1 ? e.color_resaltado : undefined }}>
            {p}{' '}
          </span>
        ))}
      </p>
    </div>
  )
}

export default function EstiloPanel({ estilo, onChange }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center">
        <Muestra e={estilo} />
      </div>

      <label className="flex items-center justify-between gap-3 text-sm text-muted">
        Fuente
        <input
          value={estilo.fuente}
          onChange={(e) => onChange({ fuente: e.target.value })}
          className="w-40 rounded-md border border-line bg-raised px-2 py-1.5 text-white"
        />
      </label>
      <Campo etiqueta="Tamaño" valor={estilo.tamano} min={20} max={160} paso={1} unidad="px" onChange={(tamano) => onChange({ tamano })} />
      <Campo etiqueta="Grosor del borde" valor={estilo.grosor_borde} min={0} max={20} paso={1} unidad="px" onChange={(grosor_borde) => onChange({ grosor_borde })} />
      <Campo etiqueta="Altura desde abajo" valor={estilo.posicion} min={0} max={80} paso={1} unidad="%" onChange={(posicion) => onChange({ posicion })} />
      <Campo etiqueta="Palabras a la vez" valor={estilo.max_palabras} min={1} max={8} paso={1} unidad="" onChange={(max_palabras) => onChange({ max_palabras })} />

      <Color etiqueta="Color del texto" valor={estilo.color_texto} onChange={(color_texto) => onChange({ color_texto })} />
      <Color etiqueta="Color de la palabra actual" valor={estilo.color_resaltado} onChange={(color_resaltado) => onChange({ color_resaltado })} />
      <Color etiqueta="Color del borde" valor={estilo.color_borde} onChange={(color_borde) => onChange({ color_borde })} />

      <Interruptor etiqueta="Resaltar la palabra actual" valor={estilo.resaltar} onChange={(resaltar) => onChange({ resaltar })} />
      <Interruptor etiqueta="Mayúsculas" valor={estilo.mayusculas} onChange={(mayusculas) => onChange({ mayusculas })} />
      <Interruptor etiqueta="Negrita" valor={estilo.negrita} onChange={(negrita) => onChange({ negrita })} />
    </div>
  )
}