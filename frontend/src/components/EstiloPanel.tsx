import { useEffect, useState } from 'react'
import {
  cargarEstiloPredeterminado,
  cargarFuenteRecurso,
  familiaCss,
  guardarEstiloPredeterminado,
  restaurarEstiloPredeterminado,
} from '../api'
import type { EstiloSub } from '../types'
import { Campo, SelectorFuente } from './TituloPanel'

interface Props {
  estilo: EstiloSub
  onChange: (cambios: Partial<EstiloSub>) => void
  servidor: boolean // el predeterminado vive en el servidor: solo funciona conectado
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
  useEffect(() => {
    if (e.fuente_recurso) void cargarFuenteRecurso(e.fuente_recurso)
  }, [e.fuente_recurso])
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
          fontFamily: familiaCss(e.fuente, e.fuente_recurso),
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

function Predeterminado({ estilo, onChange, servidor }: Props) {
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)

  const ejecutar = async (accion: () => Promise<string>) => {
    setOcupado(true)
    setMensaje(null)
    try {
      setMensaje({ ok: true, texto: await accion() })
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo completar la acción' })
    } finally {
      setOcupado(false)
    }
  }

  const BOTON =
    'press rounded-md border border-line px-3 py-1.5 text-left text-sm hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40'
  const bloqueado = ocupado || !servidor

  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Estilo predeterminado</h3>
      <p className="text-xs leading-relaxed text-muted">
        Es el estilo con el que nacen los clips nuevos. Los clips que ya existen no cambian.
      </p>
      <button
        type="button"
        disabled={bloqueado}
        onClick={() =>
          void ejecutar(async () => {
            await guardarEstiloPredeterminado(estilo)
            return 'Guardado: los clips nuevos usarán este estilo.'
          })
        }
        className={`${BOTON} border-accent text-accent`}
      >
        Guardar este estilo como predeterminado
      </button>
      <button
        type="button"
        disabled={bloqueado}
        onClick={() =>
          void ejecutar(async () => {
            onChange(await cargarEstiloPredeterminado())
            return 'Cargado en este clip. Guarda el clip para verlo en el video.'
          })
        }
        className={BOTON}
      >
        Cargar el predeterminado en este clip
      </button>
      <button
        type="button"
        disabled={bloqueado}
        onClick={() =>
          void ejecutar(async () => {
            await restaurarEstiloPredeterminado()
            return 'El predeterminado volvió a los valores de fábrica.'
          })
        }
        className={BOTON}
      >
        Volver a los valores de fábrica
      </button>
      {!servidor && <p className="text-xs text-muted">Disponible con el servidor conectado.</p>}
      {mensaje && (
        <p role="status" className={`text-xs ${mensaje.ok ? 'text-ok' : 'text-bad'}`}>
          {mensaje.texto}
        </p>
      )}
    </section>
  )
}

export default function EstiloPanel({ estilo, onChange, servidor }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center">
        <Muestra e={estilo} />
      </div>

      <SelectorFuente
        etiqueta="Fuente"
        fuente={estilo.fuente}
        recurso={estilo.fuente_recurso}
        permitirIgual={false}
        servidor={servidor}
        onChange={(c) => onChange({ ...(c.fuente ? { fuente: c.fuente } : {}), fuente_recurso: c.fuente_recurso })}
      />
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

      <Predeterminado estilo={estilo} onChange={onChange} servidor={servidor} />
    </div>
  )
}