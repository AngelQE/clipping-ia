import { useEffect, useRef, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { Plus, Trash2, Upload, X } from 'lucide-react'
import { listarVideos, procesarVideo, subirVideo } from '../api'
import type { VideoLocal } from '../api'

type Origen = 'subir' | 'link' | 'pc'
type ModoProceso = 'ia' | 'rangos' | 'partes' | 'completo'
type Duracion = 'auto' | 'corto' | 'medio' | 'largo' | 'rango'
interface Rango {
  ini: string
  fin: string
}
interface OrigenCuerpo {
  tipo: 'archivo' | 'link'
  archivo: string | null
  url: string | null
  desde_min: number | null
  hasta_min: number | null
}

interface Props {
  onCerrar: () => void
  onLanzado: () => void
}

const TIPOS: [string, string][] = [
  ['auto', 'Automático (la IA lo detecta)'],
  ['reaccion', 'Reacción'],
  ['podcast', 'Podcast / conversación'],
  ['stream', 'Stream'],
  ['tutorial', 'Tutorial'],
  ['general', 'General'],
  ['gameplay', 'Gameplay'],
  ['comedia', 'Comedia'],
  ['discurso', 'Discurso'],
  ['storytime', 'Storytime'],
]
const FORMATOS: [string, string][] = [
  ['borroso', 'Vertical con fondo borroso'],
  ['recorte', 'Vertical recortado al centro'],
  ['original', 'Original (sin cambiar)'],
]
const IDIOMAS: [string, string][] = [
  ['auto', 'Detectar automáticamente'],
  ['es', 'Español'],
  ['en', 'Inglés'],
  ['pt', 'Portugués'],
  ['fr', 'Francés'],
  ['de', 'Alemán'],
  ['it', 'Italiano'],
]

const CAMPO =
  'w-full rounded-md border border-line bg-raised px-2.5 py-1.5 text-sm text-white placeholder:text-muted disabled:opacity-50'

const tamano = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`

function minutos(texto: string, etiqueta: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) throw new Error(`${etiqueta}: escribe un número de minutos (por ejemplo 2 o 2.5)`)
  return n
}

function entero(texto: string, etiqueta: string, min: number, max: number): number {
  const n = Number.parseInt(texto, 10)
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${etiqueta}: escribe un número entre ${min} y ${max}`)
  return n
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xs font-medium uppercase tracking-wider text-muted">{titulo}</h3>
      {children}
    </section>
  )
}

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-muted">
      {etiqueta}
      {children}
    </label>
  )
}

function Segmentos<T extends string>({
  etiqueta,
  valor,
  opciones,
  onChange,
}: {
  etiqueta: string
  valor: T
  opciones: { id: T; texto: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="grid gap-1 rounded-lg bg-bg p-1 text-sm"
      style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}
    >
      {opciones.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={valor === o.id}
          onClick={() => onChange(o.id)}
          className={`press rounded-md px-2 py-1.5 ${valor === o.id ? 'bg-raised text-white' : 'text-muted hover:text-white'}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}

function Selector({
  etiqueta,
  valor,
  opciones,
  onChange,
}: {
  etiqueta: string
  valor: string
  opciones: [string, string][]
  onChange: (v: string) => void
}) {
  return (
    <Fila etiqueta={etiqueta}>
      <select value={valor} onChange={(e) => onChange(e.target.value)} className={CAMPO}>
        {opciones.map(([id, texto]) => (
          <option key={id} value={id}>
            {texto}
          </option>
        ))}
      </select>
    </Fila>
  )
}

function Casilla({ etiqueta, valor, onChange }: { etiqueta: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} />
      {etiqueta}
    </label>
  )
}

function Tramo({
  desde,
  hasta,
  onDesde,
  onHasta,
}: {
  desde: string
  hasta: string
  onDesde: (v: string) => void
  onHasta: (v: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Fila etiqueta="Desde el minuto">
        <input inputMode="decimal" value={desde} onChange={(e) => onDesde(e.target.value)} placeholder="0" className={CAMPO} />
      </Fila>
      <Fila etiqueta="Hasta el minuto">
        <input inputMode="decimal" value={hasta} onChange={(e) => onHasta(e.target.value)} placeholder="hasta el final" className={CAMPO} />
      </Fila>
    </div>
  )
}

export default function NuevoVideo({ onCerrar, onLanzado }: Props) {
  const dialogoRef = useRef<HTMLDialogElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const [origen, setOrigen] = useState<Origen>('subir')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [url, setUrl] = useState('')
  const [soloTramo, setSoloTramo] = useState(false)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [videos, setVideos] = useState<VideoLocal[] | null>(null)
  const [videoPc, setVideoPc] = useState('')

  const [modo, setModo] = useState<ModoProceso>('ia')
  const [tipo, setTipo] = useState('auto')
  const [duracion, setDuracion] = useState<Duracion>('auto')
  const [durMin, setDurMin] = useState('60')
  const [durMax, setDurMax] = useState('120')
  const [maxClips, setMaxClips] = useState('5')
  const [contexto, setContexto] = useState('')
  const [indicaciones, setIndicaciones] = useState('')
  const [rangos, setRangos] = useState<Rango[]>([{ ini: '', fin: '' }])
  const [nPartes, setNPartes] = useState('3')

  const [formato, setFormato] = useState('borroso')
  const [subtitulos, setSubtitulos] = useState(true)
  const [tituloVideo, setTituloVideo] = useState(false)
  const [idioma, setIdioma] = useState('auto')

  const [enviando, setEnviando] = useState(false)
  const [subida, setSubida] = useState<{ enviado: number; total: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const d = dialogoRef.current
    if (d && !d.open) d.showModal()
    return () => abortRef.current?.abort() // si se cierra a mitad de una subida, se corta
  }, [])

  // La lista de videos de la carpeta se pide solo cuando se necesita
  useEffect(() => {
    if (origen !== 'pc' || videos !== null) return
    listarVideos()
      .then(setVideos)
      .catch((e: unknown) => {
        setVideos([])
        setError(e instanceof Error ? e.message : 'No pude leer la carpeta de videos')
      })
  }, [origen, videos])

  const cerrar = () => dialogoRef.current?.close()

  const alSoltar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setArrastrando(false)
    const f = e.dataTransfer.files?.[0]
    if (f) setArchivo(f)
  }

  // Revisa todo antes de subir nada; el servidor vuelve a validar por su cuenta
  const construir = () => {
    if (origen === 'subir' && !archivo) throw new Error('Elige el archivo de video que quieres subir')
    if (origen === 'pc' && !videoPc) throw new Error('Elige uno de los videos de tu carpeta')
    if (origen === 'link' && !/^https?:\/\//i.test(url.trim())) throw new Error('El link debe empezar con http:// o https://')

    const usaTramo = origen === 'link' ? soloTramo : modo === 'partes'
    const desdeMin = usaTramo ? minutos(desde, 'Desde') : null
    const hastaMin = usaTramo ? minutos(hasta, 'Hasta') : null
    if (desdeMin !== null && hastaMin !== null && hastaMin <= desdeMin) {
      throw new Error('El minuto final debe ser mayor que el inicial')
    }
    if (origen === 'link' && soloTramo && desdeMin === null && hastaMin === null) {
      throw new Error('Indica desde y/o hasta qué minuto quieres el tramo')
    }

    const origenCuerpo: OrigenCuerpo = {
      tipo: origen === 'link' ? 'link' : 'archivo',
      archivo: null,
      url: origen === 'link' ? url.trim() : null,
      desde_min: desdeMin,
      hasta_min: hastaMin,
    }
    const resto: Record<string, unknown> = {
      modo,
      formato,
      subtitulos,
      idioma,
      titulo_en_video: tituloVideo,
    }

    if (modo === 'ia') {
      resto.tipo = tipo
      if (duracion === 'rango') {
        const a = Number(durMin.replace(',', '.'))
        const b = Number(durMax.replace(',', '.'))
        if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= a) {
          throw new Error('Duración: el máximo debe ser mayor que el mínimo (en segundos)')
        }
        resto.duracion = [a, b]
      } else {
        resto.duracion = duracion
      }
      resto.max_clips = entero(maxClips, 'Cantidad de clips', 1, 30)
      resto.contexto = contexto
      resto.indicaciones = indicaciones
    } else if (modo === 'rangos') {
      const llenos = rangos.filter((r) => r.ini.trim() || r.fin.trim())
      if (llenos.length === 0) throw new Error('Añade al menos un rango')
      if (llenos.some((r) => !r.ini.trim() || !r.fin.trim())) {
        throw new Error('Cada rango necesita inicio y fin (por ejemplo 05:12)')
      }
      resto.rangos = llenos.map((r) => [r.ini.trim(), r.fin.trim()])
    } else if (modo === 'partes') {
      resto.n_partes = entero(nPartes, 'Número de partes', 2, 50)
    }
    // modo 'completo': no se manda nada más, el servidor usa el video entero
    return { origenCuerpo, resto }
  }

  const empezar = async () => {
    setError('')
    let preparado: ReturnType<typeof construir>
    try {
      preparado = construir()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisa los datos')
      return
    }

    setEnviando(true)
    try {
      if (origen === 'subir' && archivo) {
        const control = new AbortController()
        abortRef.current = control
        const subido = await subirVideo(archivo, (enviado, total) => setSubida({ enviado, total }), control.signal)
        preparado.origenCuerpo.archivo = subido.nombre
      } else if (origen === 'pc') {
        preparado.origenCuerpo.archivo = videoPc
      }
      await procesarVideo({ origen: preparado.origenCuerpo, ...preparado.resto })
      onLanzado()
      cerrar()
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(e instanceof Error ? e.message : 'No se pudo empezar')
    } finally {
      abortRef.current = null
      setEnviando(false)
      setSubida(null)
    }
  }

  const cambiarRango = (i: number, cambios: Partial<Rango>) =>
    setRangos((prev) => prev.map((r, j) => (j === i ? { ...r, ...cambios } : r)))

  const pct = subida ? Math.round((subida.enviado / Math.max(subida.total, 1)) * 100) : 0

  return (
    <dialog
      ref={dialogoRef}
      onClose={onCerrar}
      aria-labelledby="titulo-nuevo-video"
      className="modal m-auto max-h-[calc(100dvh-2rem)] w-[min(720px,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-0 text-[#e6eaf0] backdrop:bg-black/60 open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
        <h2 id="titulo-nuevo-video" className="text-sm font-semibold">
          Nuevo video
        </h2>
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar"
          className="press rounded-md p-1.5 text-muted hover:bg-raised hover:text-white"
        >
          <X size={16} aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <fieldset disabled={enviando} className="flex min-w-0 flex-col gap-7 border-0 p-0">
          {/* 1. Origen */}
          <Seccion titulo="1 · ¿De dónde viene el video?">
            <Segmentos<Origen>
              etiqueta="Origen del video"
              valor={origen}
              onChange={setOrigen}
              opciones={[
                { id: 'subir', texto: 'Subir archivo' },
                { id: 'link', texto: 'Pegar link' },
                { id: 'pc', texto: 'Ya está en mi PC' },
              ]}
            />

            {origen === 'subir' && (
              <label
                onDragOver={(e) => {
                  e.preventDefault()
                  setArrastrando(true)
                }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={alSoltar}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center text-sm focus-within:border-accent ${
                  arrastrando ? 'border-accent bg-raised' : 'border-line hover:bg-raised'
                }`}
              >
                <Upload size={22} aria-hidden className="text-muted" />
                {archivo ? (
                  <>
                    <span className="max-w-full truncate font-medium">{archivo.name}</span>
                    <span className="tnum text-xs text-muted">{tamano(archivo.size)}</span>
                  </>
                ) : (
                  <>
                    <span>Arrastra un video aquí o haz clic para elegirlo</span>
                    <span className="text-xs text-muted">MP4, MOV, MKV, WEBM, AVI o M4V</span>
                  </>
                )}
                <input
                  type="file"
                  accept="video/*,.mkv"
                  className="sr-only"
                  onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
                />
              </label>
            )}

            {origen === 'link' && (
              <>
                <Fila etiqueta="Link del video">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=…"
                    className={CAMPO}
                  />
                </Fila>
                <Casilla etiqueta="Descargar solo un tramo (no el video completo)" valor={soloTramo} onChange={setSoloTramo} />
                {soloTramo && <Tramo desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} />}
                <p className="text-xs text-muted">Usa solo videos tuyos o con permiso de su dueño.</p>
              </>
            )}

            {origen === 'pc' &&
              (videos === null ? (
                <p className="text-sm text-muted">Leyendo la carpeta…</p>
              ) : videos.length === 0 ? (
                <p className="text-sm text-muted">
                  No hay videos en la carpeta <code>videos</code>.
                </p>
              ) : (
                <ul role="radiogroup" aria-label="Videos de tu carpeta" className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                  {videos.map((v) => (
                    <li key={v.nombre}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={videoPc === v.nombre}
                        onClick={() => setVideoPc(v.nombre)}
                        className={`press flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm ${
                          videoPc === v.nombre ? 'border-accent bg-raised' : 'border-line hover:bg-raised'
                        }`}
                      >
                        <span className="truncate">{v.nombre}</span>
                        <span className="tnum shrink-0 text-xs text-muted">{tamano(v.bytes)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </Seccion>

          {/* 2. Modo */}
          <Seccion titulo="2 · ¿Cómo quieres crear los clips?">
            <Segmentos<ModoProceso>
              etiqueta="Modo"
              valor={modo}
              onChange={setModo}
              opciones={[
                { id: 'ia', texto: 'La IA elige' },
                { id: 'rangos', texto: 'Por rangos' },
                { id: 'partes', texto: 'Dividir en partes' },
                { id: 'completo', texto: 'Usar tal cual' },
              ]}
            />
            <p className="text-xs text-muted">
              {modo === 'ia' && 'La IA transcribe el video, elige los mejores momentos y los corta.'}
              {modo === 'rangos' && 'Tú dices exactamente qué tramos cortar. La IA no elige nada.'}
              {modo === 'partes' && 'Divide el video (o un tramo) en partes iguales y en orden, para subirlas una tras otra.'}
              {modo === 'completo' &&
                'El video ya está cortado: se usa entero, de principio a fin, como un solo clip. No tienes que poner tiempos. Con subtítulos tarda según lo que dure el video.'}
            </p>

            {modo === 'ia' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Selector etiqueta="Tipo de video" valor={tipo} opciones={TIPOS} onChange={setTipo} />
                  <Fila etiqueta="Cantidad máxima de clips">
                    <input inputMode="numeric" value={maxClips} onChange={(e) => setMaxClips(e.target.value)} className={CAMPO} />
                  </Fila>
                </div>
                <Selector
                  etiqueta="Duración de los clips"
                  valor={duracion}
                  onChange={(v) => setDuracion(v as Duracion)}
                  opciones={[
                    ['auto', 'Automática'],
                    ['corto', 'Corto'],
                    ['medio', 'Medio'],
                    ['largo', 'Largo'],
                    ['rango', 'Rango propio (en segundos)'],
                  ]}
                />
                {duracion === 'rango' && (
                  <div className="grid grid-cols-2 gap-3">
                    <Fila etiqueta="Mínimo (segundos)">
                      <input inputMode="decimal" value={durMin} onChange={(e) => setDurMin(e.target.value)} className={CAMPO} />
                    </Fila>
                    <Fila etiqueta="Máximo (segundos)">
                      <input inputMode="decimal" value={durMax} onChange={(e) => setDurMax(e.target.value)} className={CAMPO} />
                    </Fila>
                  </div>
                )}
                <Fila etiqueta="Contexto del video (opcional)">
                  <textarea
                    rows={2}
                    value={contexto}
                    onChange={(e) => setContexto(e.target.value)}
                    placeholder="Ej.: Un youtuber reacciona a TikToks."
                    className={CAMPO}
                  />
                </Fila>
                <Fila etiqueta="Tus indicaciones (opcional)">
                  <textarea
                    rows={2}
                    value={indicaciones}
                    onChange={(e) => setIndicaciones(e.target.value)}
                    placeholder="Ej.: Prefiero los momentos donde se ríen mucho."
                    className={CAMPO}
                  />
                </Fila>
              </>
            )}

            {modo === 'rangos' && (
              <>
                {origen === 'link' && soloTramo && (
                  <p className="text-xs text-warn">Los tiempos cuentan desde el inicio del tramo que descargas.</p>
                )}
                <ul className="flex flex-col gap-2">
                  {rangos.map((r, i) => (
                    <li key={i} className="flex items-end gap-2">
                      <Fila etiqueta={i === 0 ? 'Inicio' : ''}>
                        <input
                          value={r.ini}
                          onChange={(e) => cambiarRango(i, { ini: e.target.value })}
                          placeholder="05:12"
                          aria-label={`Inicio del rango ${i + 1}`}
                          className={CAMPO}
                        />
                      </Fila>
                      <Fila etiqueta={i === 0 ? 'Fin' : ''}>
                        <input
                          value={r.fin}
                          onChange={(e) => cambiarRango(i, { fin: e.target.value })}
                          placeholder="06:00"
                          aria-label={`Fin del rango ${i + 1}`}
                          className={CAMPO}
                        />
                      </Fila>
                      <button
                        type="button"
                        onClick={() => setRangos((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev))}
                        disabled={rangos.length === 1}
                        aria-label={`Quitar el rango ${i + 1}`}
                        className="press mb-0.5 rounded-md p-2 text-muted hover:bg-raised hover:text-bad disabled:opacity-30"
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setRangos((prev) => [...prev, { ini: '', fin: '' }])}
                  className="press inline-flex items-center gap-1.5 self-start rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
                >
                  <Plus size={14} aria-hidden />
                  Añadir rango
                </button>
                <p className="text-xs text-muted">Formato: minutos:segundos (05:12) o horas:minutos:segundos (1:05:12).</p>
              </>
            )}

            {modo === 'partes' && (
              <>
                <Fila etiqueta="Número de partes">
                  <input inputMode="numeric" value={nPartes} onChange={(e) => setNPartes(e.target.value)} className={`${CAMPO} sm:w-40`} />
                </Fila>
                {origen !== 'link' && (
                  <>
                    <p className="text-xs text-muted">Tramo a dividir (opcional; vacío = el video entero):</p>
                    <Tramo desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} />
                  </>
                )}
              </>
            )}
          </Seccion>

          {/* 3. Formato y extras */}
          <Seccion titulo="3 · Formato y extras">
            <div className="grid grid-cols-2 gap-3">
              <Selector etiqueta="Formato del clip" valor={formato} opciones={FORMATOS} onChange={setFormato} />
              <Selector etiqueta="Idioma del video" valor={idioma} opciones={IDIOMAS} onChange={setIdioma} />
            </div>
            <Casilla etiqueta="Crear subtítulos" valor={subtitulos} onChange={setSubtitulos} />
            <Casilla etiqueta="Poner un título dentro del video" valor={tituloVideo} onChange={setTituloVideo} />
            {tituloVideo && modo !== 'ia' && (
              <p className="text-xs text-muted">
                Con rangos, partes o «usar tal cual» el título es el nombre del clip. Después lo puedes editar en la revisión.
              </p>
            )}
          </Seccion>
        </fieldset>
      </div>

      <footer className="flex shrink-0 items-center gap-3 border-t border-line px-5 py-3">
        <div className="min-w-0 flex-1">
          {subida ? (
            <div className="flex items-center gap-2 text-xs text-muted">
              <div
                role="progressbar"
                aria-label="Subida del video"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-raised"
              >
                <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <span className="tnum truncate">
                Subiendo {pct} % ({tamano(subida.enviado)} de {tamano(subida.total)})
              </span>
            </div>
          ) : (
            error && (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            )
          )}
        </div>
        <button
          type="button"
          onClick={cerrar}
          className="press rounded-md border border-line px-3 py-1.5 text-sm hover:bg-raised"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void empezar()}
          disabled={enviando}
          className="press rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-[#06101f] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviando ? (subida ? 'Subiendo…' : 'Enviando…') : 'Empezar'}
        </button>
      </footer>
    </dialog>
  )
}