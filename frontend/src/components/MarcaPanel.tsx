import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Trash2, Upload } from 'lucide-react'
import {
  borrarRecurso,
  cargarMarcaPredeterminada,
  guardarMarcaPredeterminada,
  listarRecursos,
  quitarMarcaPredeterminada,
  subirRecurso,
  urlRecurso,
} from '../api'
import type { Recurso } from '../api'
import { MARCA_NINGUNA } from '../marcaDefecto'
import type { MarcaAgua } from '../types'
import { Campo } from './TituloPanel'

interface Props {
  marca: MarcaAgua
  onChange: (cambios: Partial<MarcaAgua>) => void
  servidor: boolean // la biblioteca vive en el servidor: solo funciona conectado
}

// Cuadros de ajedrez para que se note la transparencia de las imágenes
const CUADRICULA = {
  backgroundImage: 'repeating-conic-gradient(#1a2230 0% 25%, #121821 0% 50%)',
  backgroundSize: '12px 12px',
}

const BOTON =
  'press rounded-md border border-line px-3 py-1.5 text-left text-sm hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40'

export default function MarcaPanel({ marca, onChange, servidor }: Props) {
  const [recursos, setRecursos] = useState<Recurso[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const archivoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!servidor) return
    listarRecursos('marcas')
      .then(setRecursos)
      .catch((e: unknown) => {
        setRecursos([])
        setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No pude leer tu biblioteca' })
      })
  }, [servidor])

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

  const alElegir = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    void ejecutar(async () => {
      const subido = await subirRecurso('marcas', archivo)
      setRecursos(await listarRecursos('marcas'))
      onChange({ archivo: subido.nombre, visible: true })
      return `Imagen añadida: ${subido.nombre}`
    })
  }

  const borrar = (nombre: string) =>
    void ejecutar(async () => {
      await borrarRecurso('marcas', nombre)
      setRecursos(await listarRecursos('marcas'))
      setConfirmando(null)
      if (marca.archivo === nombre) onChange({ archivo: '', visible: false })
      return 'Imagen borrada. Los clips que la usaban se regenerarán sin ella.'
    })

  const bloqueado = ocupado || !servidor

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center justify-between gap-3 text-sm">
        Mostrar marca de agua
        <input
          type="checkbox"
          checked={marca.visible}
          disabled={!marca.archivo}
          onChange={(e) => onChange({ visible: e.target.checked })}
        />
      </label>
      {!marca.archivo && <p className="text-xs text-muted">Elige o sube una imagen para activarla.</p>}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Tus imágenes</h3>
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => archivoRef.current?.click()}
            className="press inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Upload size={14} aria-hidden />
            Subir imagen
          </button>
          <input
            ref={archivoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={alElegir}
          />
        </div>

        {!servidor ? (
          <p className="text-sm text-muted">Disponible con el servidor conectado.</p>
        ) : recursos === null ? (
          <p className="text-sm text-muted">Leyendo tu biblioteca…</p>
        ) : recursos.length === 0 ? (
          <p className="text-sm text-muted">
            Todavía no tienes imágenes. Sube un PNG con fondo transparente (por ejemplo tu logo) para empezar.
          </p>
        ) : (
          <ul role="radiogroup" aria-label="Tus imágenes" className="grid grid-cols-3 gap-2">
            {recursos.map((r) => (
              <li key={r.nombre} className="group relative">
                <button
                  type="button"
                  role="radio"
                  aria-checked={marca.archivo === r.nombre}
                  title={r.nombre}
                  onClick={() => onChange({ archivo: r.nombre, visible: true })}
                  style={CUADRICULA}
                  className={`press flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border p-1 ${
                    marca.archivo === r.nombre ? 'border-accent' : 'border-line hover:border-muted'
                  }`}
                >
                  <img
                    src={urlRecurso('marcas', r.nombre)}
                    alt={r.nombre}
                    className="max-h-full max-w-full object-contain"
                  />
                </button>
                <button
                  type="button"
                  disabled={bloqueado}
                  onClick={() => setConfirmando(r.nombre)}
                  aria-label={`Borrar ${r.nombre}`}
                  className="press absolute right-1 top-1 rounded bg-black/70 p-1 text-muted opacity-0 hover:text-bad focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 size={12} aria-hidden />
                </button>
                {confirmando === r.nombre && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-md bg-black/85 text-xs">
                    <span>¿Borrar?</span>
                    <span className="flex gap-1">
                      <button type="button" disabled={ocupado} onClick={() => borrar(r.nombre)} className="press rounded border border-line px-2 py-0.5 text-bad hover:bg-raised">
                        Sí
                      </button>
                      <button type="button" onClick={() => setConfirmando(null)} className="press rounded border border-line px-2 py-0.5 hover:bg-raised">
                        No
                      </button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Campo etiqueta="Tamaño (ancho)" valor={marca.escala} min={2} max={100} paso={1} unidad="%" onChange={(escala) => onChange({ escala })} />
      <Campo
        etiqueta="Opacidad"
        valor={Math.round(marca.opacidad * 100)}
        min={0}
        max={100}
        paso={1}
        unidad="%"
        onChange={(v) => onChange({ opacidad: v / 100 })}
      />
      <Campo etiqueta="Posición horizontal" valor={marca.x} min={0} max={100} paso={0.1} unidad="%" onChange={(x) => onChange({ x })} />
      <Campo etiqueta="Posición vertical" valor={marca.y} min={0} max={100} paso={0.1} unidad="%" onChange={(y) => onChange({ y })} />

      <button
        type="button"
        onClick={() => onChange({ x: MARCA_NINGUNA.x, y: MARCA_NINGUNA.y })}
        className={`${BOTON} self-start`}
      >
        Restablecer posición
      </button>

      <p className="text-xs leading-relaxed text-muted">
        Arrastra la imagen en la vista previa, o usa las flechas del teclado (con Mayús, pasos grandes). En el
        video final queda por encima del título y de los subtítulos.
      </p>

      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Marca predeterminada</h3>
        <p className="text-xs leading-relaxed text-muted">
          Si guardas una, los clips nuevos nacen con ella. Los clips que ya existen no cambian. Sin ninguna
          guardada, los clips nuevos salen sin marca.
        </p>
        <button
          type="button"
          disabled={bloqueado || !marca.archivo}
          onClick={() =>
            void ejecutar(async () => {
              await guardarMarcaPredeterminada({
                archivo: marca.archivo,
                x: marca.x,
                y: marca.y,
                escala: marca.escala,
                opacidad: marca.opacidad,
              })
              return 'Guardada: los clips nuevos usarán esta marca.'
            })
          }
          className={`${BOTON} border-accent text-accent`}
        >
          Usar esta marca como predeterminada
        </button>
        <button
          type="button"
          disabled={bloqueado}
          onClick={() =>
            void ejecutar(async () => {
              const r = await cargarMarcaPredeterminada()
              if (!r.marca) throw new Error('Todavía no hay una marca predeterminada.')
              onChange({ ...r.marca, visible: true })
              return 'Cargada en este clip. Guarda el clip para verla en el video.'
            })
          }
          className={BOTON}
        >
          Cargar la predeterminada en este clip
        </button>
        <button
          type="button"
          disabled={bloqueado}
          onClick={() =>
            void ejecutar(async () => {
              await quitarMarcaPredeterminada()
              return 'Listo: los clips nuevos saldrán sin marca.'
            })
          }
          className={BOTON}
        >
          Dejar de usar una predeterminada
        </button>
      </section>

      {mensaje && (
        <p role="status" className={`text-xs ${mensaje.ok ? 'text-ok' : 'text-bad'}`}>
          {mensaje.texto}
        </p>
      )}
    </div>
  )
}