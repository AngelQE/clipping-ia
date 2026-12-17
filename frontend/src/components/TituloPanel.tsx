import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Upload } from 'lucide-react'
import { cargarFuenteRecurso, listarRecursos, subirRecurso } from '../api'
import type { Recurso } from '../api'
import { clamp } from '../lib/num'
import type { TituloVideo } from '../types'

interface Props {
  titulo: TituloVideo
  onChange: (cambios: Partial<TituloVideo>) => void
  zonasSeguras: boolean
  onZonasSeguras: (valor: boolean) => void
  servidor: boolean // la biblioteca de fuentes vive en el servidor: solo funciona conectado
}

interface CampoProps {
  etiqueta: string
  valor: number
  min: number
  max: number
  paso: number
  unidad: string
  onChange: (n: number) => void
}

// Se confirma al salir del campo o con Enter, para poder borrar y escribir con calma
export function Campo({ etiqueta, valor, min, max, paso, unidad, onChange }: CampoProps) {
  const aplicar = (input: HTMLInputElement) => {
    const n = input.valueAsNumber
    if (Number.isNaN(n)) {
      input.value = String(valor)
      return
    }
    onChange(clamp(n, min, max))
  }

  return (
    <label className="flex items-center justify-between gap-3 text-sm text-muted">
      {etiqueta}
      <span className="flex items-center gap-1.5">
        <input
          key={valor}
          type="number"
          inputMode="decimal"
          defaultValue={valor}
          min={min}
          max={max}
          step={paso}
          onBlur={(e) => aplicar(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') aplicar(e.currentTarget)
          }}
          className="tnum w-20 rounded-md border border-line bg-raised px-2 py-1.5 text-right text-white"
        />
        <span className="w-4 text-xs">{unidad}</span>
      </span>
    </label>
  )
}

const FUENTE_BASE = 'Arial' // la fuente de fábrica de los subtítulos
const sinExtension = (nombre: string) => nombre.replace(/\.(ttf|otf)$/i, '')

interface SelectorFuenteProps {
  etiqueta: string
  fuente: string | null | undefined // nombre de una fuente instalada en el sistema
  recurso: string | null | undefined // archivo de tu biblioteca de fuentes (si hay uno, manda sobre "fuente")
  permitirIgual: boolean // el título ofrece «Igual que los subtítulos»
  servidor: boolean
  onChange: (cambios: { fuente?: string | null; fuente_recurso: string | null }) => void
}

/** Elegir la fuente de un texto y subir fuentes propias (.ttf / .otf). Lo usan el título y los subtítulos. */
export function SelectorFuente({ etiqueta, fuente, recurso, permitirIgual, servidor, onChange }: SelectorFuenteProps) {
  const [recursos, setRecursos] = useState<Recurso[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const archivoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!servidor) return
    listarRecursos('fuentes')
      .then(setRecursos)
      .catch((e: unknown) => {
        setRecursos([])
        setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No pude leer tu biblioteca de fuentes' })
      })
  }, [servidor])

  const valor = recurso
    ? `recurso:${recurso}`
    : fuente
      ? `sistema:${fuente}`
      : permitirIgual
        ? 'igual'
        : `sistema:${FUENTE_BASE}`
  const fueraDeLista = !!recurso && !recursos?.some((r) => r.nombre === recurso)
  const otraInstalada = !recurso && !!fuente && fuente !== FUENTE_BASE

  const elegir = (v: string) => {
    const separador = v.indexOf(':')
    const tipo = separador < 0 ? v : v.slice(0, separador)
    const nombre = separador < 0 ? '' : v.slice(separador + 1)
    if (tipo === 'igual') {
      onChange({ fuente: null, fuente_recurso: null })
    } else if (tipo === 'sistema') {
      onChange({ fuente: nombre, fuente_recurso: null })
    } else {
      void cargarFuenteRecurso(nombre)
      onChange(permitirIgual ? { fuente: null, fuente_recurso: nombre } : { fuente_recurso: nombre })
    }
  }

  const alElegirArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setOcupado(true)
    setMensaje(null)
    try {
      const subido = await subirRecurso('fuentes', archivo)
      setRecursos(await listarRecursos('fuentes'))
      elegir(`recurso:${subido.nombre}`)
      setMensaje({ ok: true, texto: `Fuente añadida: ${subido.nombre}` })
    } catch (err) {
      setMensaje({ ok: false, texto: err instanceof Error ? err.message : 'No se pudo subir la fuente' })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center justify-between gap-3 text-sm text-muted">
        {etiqueta}
        <select
          value={valor}
          title={valor.slice(valor.indexOf(':') + 1)}
          onChange={(e) => elegir(e.target.value)}
          className="w-44 min-w-0 rounded-md border border-line bg-raised px-2 py-1.5 text-white"
        >
          {permitirIgual && <option value="igual">Igual que los subtítulos</option>}
          <option value={`sistema:${FUENTE_BASE}`}>{FUENTE_BASE} (del sistema)</option>
          {otraInstalada && <option value={`sistema:${fuente}`}>{fuente} (del sistema)</option>}
          {fueraDeLista && recurso && (
            <option value={`recurso:${recurso}`}>
              {sinExtension(recurso)}
              {recursos ? ' (no está en tu biblioteca)' : ''}
            </option>
          )}
          {recursos?.map((r) => (
            <option key={r.nombre} value={`recurso:${r.nombre}`}>
              {sinExtension(r.nombre)}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!servidor || ocupado}
          onClick={() => archivoRef.current?.click()}
          className="press inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Upload size={14} aria-hidden />
          {ocupado ? 'Subiendo…' : 'Subir fuente'}
        </button>
        <span className="text-xs text-muted">.ttf o .otf</span>
        <input
          ref={archivoRef}
          type="file"
          accept=".ttf,.otf"
          className="hidden"
          onChange={(e) => void alElegirArchivo(e)}
        />
      </div>

      {!servidor && <p className="text-xs text-muted">Subir fuentes está disponible con el servidor conectado.</p>}
      {servidor && recursos?.length === 0 && (
        <p className="text-xs text-muted">Todavía no tienes fuentes propias. Sube un .ttf o .otf para empezar.</p>
      )}
      <p className="text-xs leading-relaxed text-muted">
        Sube solo fuentes tuyas o con licencia que permita usarlas en video: muchas fuentes gratis son solo para uso
        personal. La vista previa es aproximada; el video final usa la fuente real.
      </p>
      {mensaje && (
        <p role="status" className={`text-xs ${mensaje.ok ? 'text-ok' : 'text-bad'}`}>
          {mensaje.texto}
        </p>
      )}
    </div>
  )
}

export default function TituloPanel({ titulo, onChange, zonasSeguras, onZonasSeguras, servidor }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center justify-between gap-3 text-sm">
        Mostrar título en el video
        <input
          type="checkbox"
          checked={titulo.visible}
          onChange={(e) => onChange({ visible: e.target.checked })}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm text-muted">
        Texto del título
        <textarea
          value={titulo.texto}
          onChange={(e) => onChange({ texto: e.target.value })}
          rows={3}
          className="resize-none rounded-md border border-line bg-raised px-3 py-2 text-white"
        />
      </label>

      <SelectorFuente
        etiqueta="Fuente"
        fuente={titulo.fuente}
        recurso={titulo.fuente_recurso}
        permitirIgual
        servidor={servidor}
        onChange={onChange}
      />

      <Campo etiqueta="Posición horizontal" valor={titulo.x} min={0} max={100} paso={0.1} unidad="%" onChange={(x) => onChange({ x })} />
      <Campo etiqueta="Posición vertical" valor={titulo.y} min={0} max={100} paso={0.1} unidad="%" onChange={(y) => onChange({ y })} />
      <Campo etiqueta="Tamaño" valor={titulo.tamano} min={20} max={200} paso={1} unidad="px" onChange={(tamano) => onChange({ tamano })} />

      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={zonasSeguras} onChange={(e) => onZonasSeguras(e.target.checked)} />
          Zonas seguras
        </label>
        <button
          type="button"
          onClick={() => onChange({ x: 50, y: 16 })}
          className="press rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
        >
          Restablecer
        </button>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Arrastra el título en la vista previa, o usa las flechas del teclado (con Mayús, pasos grandes). Las
        zonas seguras son aproximadas: marcan dónde las apps suelen poner sus botones.
      </p>
    </div>
  )
}