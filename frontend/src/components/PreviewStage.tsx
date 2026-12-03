import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { urlRecurso } from '../api'
import { clamp, redondear1 } from '../lib/num'
import type { EstiloSub, MarcaAgua, Palabra, TituloVideo } from '../types'

/** Lo que necesita la vista previa para dibujar los subtítulos (solo en la pestaña Subtítulos). */
export interface SubtitulosVista {
  estilo: EstiloSub
  palabras: Palabra[] | null // null = todavía cargando
  correcciones: Record<string, string>
  clipInicio: number
  clipFin: number
  onChange: (cambios: Partial<EstiloSub>) => void
}


/** La marca de agua en la vista previa: siempre se ve si está activa; solo se arrastra en la pestaña Marca. */
export interface MarcaVista {
  datos: MarcaAgua
  activa: boolean
  onChange: (cambios: Partial<MarcaAgua>) => void
}


interface Props {
  titulo: TituloVideo
  onChange: (cambios: Partial<TituloVideo>) => void
  zonasSeguras: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  videoSrc: string | null
  onVideoListo: (duracion: number) => void
  subtitulos?: SubtitulosVista | null
  marca?: MarcaVista | null
formato?: 'original' | 'recorte' | 'borroso'
}

const ANCHO_REF = 1080 // el ancho del video final
const GROSOR_BORDE = 6 // píxeles de contorno, en referencia 1080

const movimientos: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export default function PreviewStage({
  titulo,
  onChange,
  zonasSeguras,
  videoRef,
  videoSrc,
  onVideoListo,
  subtitulos,
  marca,
  formato,
}: Props) {
  const escenaRef = useRef<HTMLDivElement>(null)
  const desfase = useRef({ x: 0, y: 0 })
  const [arrastrando, setArrastrando] = useState(false)
  const [guiaCentro, setGuiaCentro] = useState(false)

  const aPorcentaje = (clientX: number, clientY: number) => {
    const r = escenaRef.current!.getBoundingClientRect()
    return {
      x: ((clientX - r.left) / r.width) * 100,
      y: ((clientY - r.top) / r.height) * 100,
    }
  }

  const alPresionar = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = aPorcentaje(e.clientX, e.clientY)
    desfase.current = { x: p.x - titulo.x, y: p.y - titulo.y }
    setArrastrando(true)
  }

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    if (!arrastrando) return
    const p = aPorcentaje(e.clientX, e.clientY)
    let x = clamp(p.x - desfase.current.x, 0, 100)
    const y = clamp(p.y - desfase.current.y, 0, 100)
    const centrado = Math.abs(x - 50) < 1.5 // imán al centro
    if (centrado) x = 50
    setGuiaCentro(centrado)
    onChange({ x: redondear1(x), y: redondear1(y) })
  }

  const alSoltar = () => {
    setArrastrando(false)
    setGuiaCentro(false)
  }

  // Alternativa al arrastre: flechas (Mayús = pasos grandes)
  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    const mov = movimientos[e.key]
    if (!mov) return
    e.preventDefault()
    const paso = e.shiftKey ? 5 : 0.5
    onChange({
      x: redondear1(clamp(titulo.x + mov[0] * paso, 0, 100)),
      y: redondear1(clamp(titulo.y + mov[1] * paso, 0, 100)),
    })
  }

  const trazo = `${((GROSOR_BORDE * 2) / ANCHO_REF) * 100}cqw`

  const llenaCuadro = formato === 'recorte' || formato === 'original'
  return (
    <div
      ref={escenaRef}
      className={`relative overflow-hidden rounded-xl border border-line bg-[radial-gradient(ellipse_at_top,#1d2735,#07090d)] @container ${
        formato === 'original' ? 'aspect-video max-h-full w-full' : 'aspect-9/16 h-full max-h-full max-w-full'
      }`}
    >
      {/* Dónde va el video: recorte = llena el cuadro; original = tal cual; borroso = centrado sobre el fondo */}
      <div
        className={
          llenaCuadro
            ? 'absolute inset-0 bg-black'
            : 'absolute inset-x-0 top-1/2 aspect-video -translate-y-1/2 bg-black'
        }
      >
        {videoSrc ? (
          <video
            ref={videoRef}
            src={videoSrc}
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => onVideoListo(e.currentTarget.duration)}
            className={`h-full w-full ${formato === 'recorte' ? 'object-cover' : 'object-contain'}`}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#222c3a] text-xs text-muted">
            Video (demostración)
          </div>
        )}
      </div>

      {zonasSeguras && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[8%] bg-bad/15" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] bg-bad/15" />
          <div className="pointer-events-none absolute bottom-[20%] right-0 top-[45%] w-[14%] bg-bad/15" />
        </>
      )}

      {guiaCentro && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-accent" />}

      <div
        role="group"
        tabIndex={0}
        aria-label="Título del video. Arrastra o usa las flechas del teclado para moverlo."
        data-arrastrando={arrastrando}
        onPointerDown={alPresionar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onKeyDown={alTeclear}
        className={`absolute max-w-[86%] touch-none select-none whitespace-pre-wrap wrap-break-word text-center font-bold leading-tight data-[arrastrando=true]:cursor-grabbing ${
          subtitulos || marca?.activa ? 'pointer-events-none' : 'cursor-grab'
        }`}
        style={{
          left: `${titulo.x}%`,
          top: `${titulo.y}%`,
          transform: 'translate(-50%, -50%)',
          fontSize: `${(titulo.tamano / ANCHO_REF) * 100}cqw`,
          color: '#fff',
          WebkitTextStroke: `${trazo} #000`,
          paintOrder: 'stroke fill',
          opacity: titulo.texto ? 1 : 0.4,
          display: titulo.visible ? undefined : 'none',
        }}
      >
        {titulo.texto || 'Escribe un título'}
      </div>

      {subtitulos && <SubtitulosPreview {...subtitulos} videoRef={videoRef} escenaRef={escenaRef} />}
      {marca && marca.datos.visible && marca.datos.archivo && (
        <MarcaPreview {...marca} escenaRef={escenaRef} />
      )}
    </div>
  )
}

// --- Subtítulos arrastrables -------------------------------------------------------------

const MUESTRA = ['Así', 'se', 'verán', 'los', 'subtítulos', 'en', 'tu', 'clip']
const cqw = (n: number) => `${(n / ANCHO_REF) * 100}cqw`

interface PalabraVista {
  inicio: number
  fin: number
  texto: string // ya limpio (y en mayúsculas si corresponde)
  crudo: string // con su puntuación, para saber dónde termina una frase
}

/** Igual que _limpiar del servidor: quita la puntuación final y aplica mayúsculas. */
const limpiar = (texto: string, mayusculas: boolean) => {
  const t = texto.trim().replace(/[.,;:]+$/, '')
  return mayusculas ? t.toUpperCase() : t
}

/** Igual que _agrupar del servidor: cortan las pausas, los finales de frase y el largo. */
function agrupar(palabras: PalabraVista[], maxPalabras: number, maxChars: number, pausa = 0.6): PalabraVista[][] {
  const grupos: PalabraVista[][] = []
  let actual: PalabraVista[] = []
  for (const p of palabras) {
    if (actual.length > 0) {
      const ultima = actual[actual.length - 1]
      const hayPausa = p.inicio - ultima.fin > pausa
      const finFrase = /[.?!]$/.test(ultima.crudo)
      const largo = [...actual, p].map((w) => w.texto).join(' ').length
      if (hayPausa || finFrase || actual.length >= maxPalabras || largo > maxChars) {
        grupos.push(actual)
        actual = []
      }
    }
    actual.push(p)
  }
  if (actual.length > 0) grupos.push(actual)
  return grupos
}

/** El grupo que se vería en el instante t y qué palabra está sonando (-1 si no se resalta ninguna). */
function grupoVisible(grupos: PalabraVista[][], t: number, resaltar: boolean) {
  for (let g = 0; g < grupos.length; g++) {
    const grupo = grupos[g]
    const siguiente = grupos[g + 1]?.[0].inicio
    const inicio = grupo[0].inicio
    let fin = grupo[grupo.length - 1].fin + 0.2
    if (siguiente !== undefined) fin = Math.min(fin, siguiente)
    if (t >= inicio && t < Math.max(fin, inicio + 0.1)) {
      let actual = -1
      if (resaltar) {
        for (let i = 0; i < grupo.length; i++) if (grupo[i].inicio <= t) actual = i
      }
      return { palabras: grupo, actual }
    }
  }
  return null
}

function SubtitulosPreview({
  estilo,
  palabras,
  correcciones,
  clipInicio,
  clipFin,
  onChange,
  videoRef,
  escenaRef,
}: SubtitulosVista & { videoRef: RefObject<HTMLVideoElement | null>; escenaRef: RefObject<HTMLDivElement | null> }) {
  const [estado, setEstado] = useState({ t: 0, pausado: true })
  const [arrastrando, setArrastrando] = useState(false)
  const desfase = useRef(0)

  // Sigue el tiempo del video; solo vuelve a dibujar cuando algo cambia
  useEffect(() => {
    let id = 0
    const bucle = () => {
      const v = videoRef.current
      const t = v ? v.currentTime : 0
      const pausado = v ? v.paused : true
      setEstado((prev) => (prev.t === t && prev.pausado === pausado ? prev : { t, pausado }))
      id = requestAnimationFrame(bucle)
    }
    id = requestAnimationFrame(bucle)
    return () => cancelAnimationFrame(id)
  }, [videoRef])

  const tam = Math.max(20, Math.floor(estilo.tamano))
  const maxChars = Math.floor(Math.max(14, Math.min(28, (ANCHO_REF * 0.88) / (tam * 0.62))))

  const grupos = useMemo(() => {
    if (!palabras) return null
    const dentro: PalabraVista[] = []
    for (const p of palabras) {
      if (p.fin <= clipInicio || p.inicio >= clipFin) continue // solo las palabras que caen dentro del clip
      const crudo = (correcciones[String(p.i)] ?? p.texto).trim()
      const texto = limpiar(crudo, estilo.mayusculas)
      if (texto) dentro.push({ inicio: p.inicio, fin: p.fin, texto, crudo })
    }
    return agrupar(dentro, Math.max(1, Math.round(estilo.max_palabras)), maxChars)
  }, [palabras, correcciones, clipInicio, clipFin, estilo.mayusculas, estilo.max_palabras, maxChars])

  const bajoPorcentaje = (clientY: number) => {
    const r = escenaRef.current!.getBoundingClientRect()
    return 100 - ((clientY - r.top) / r.height) * 100
  }

  const alPresionar = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    desfase.current = bajoPorcentaje(e.clientY) - estilo.posicion
    setArrastrando(true)
  }

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    if (!arrastrando) return
    onChange({ posicion: clamp(Math.round(bajoPorcentaje(e.clientY) - desfase.current), 0, 80) })
  }

  const alSoltar = () => setArrastrando(false)

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const paso = e.shiftKey ? 5 : 1
    onChange({ posicion: clamp(estilo.posicion + (e.key === 'ArrowUp' ? paso : -paso), 0, 80) })
  }

  const visto = grupos ? grupoVisible(grupos, estado.t, estilo.resaltar) : null
  const sinPalabras = !grupos || grupos.length === 0
  // La muestra aparece al pausar (para poder arrastrar) o cuando no hay palabras; al reproducir, en silencio no hay nada
  const esMuestra = !visto && (estado.pausado || sinPalabras)

  let frase: string[]
  let actual: number
  if (visto) {
    frase = visto.palabras.map((p) => p.texto)
    actual = visto.actual
  } else if (esMuestra) {
    frase = MUESTRA.slice(0, Math.max(1, Math.round(estilo.max_palabras))).map((w) =>
      estilo.mayusculas ? w.toUpperCase() : w,
    )
    actual = estilo.resaltar ? Math.min(1, frase.length - 1) : -1
  } else {
    return null
  }

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label="Subtítulos. Arrastra hacia arriba o abajo, o usa las flechas arriba y abajo para moverlos."
      data-arrastrando={arrastrando}
      onPointerDown={alPresionar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      onKeyDown={alTeclear}
      className="absolute inset-x-[6%] cursor-grab touch-none select-none whitespace-nowrap text-center leading-tight data-[arrastrando=true]:cursor-grabbing"
      style={{
        bottom: `${estilo.posicion}%`,
        fontFamily: estilo.fuente,
        fontSize: cqw(estilo.tamano),
        fontWeight: estilo.negrita ? 700 : 400,
        color: estilo.color_texto,
        WebkitTextStroke: `${cqw(estilo.grosor_borde * 2)} ${estilo.color_borde}`,
        paintOrder: 'stroke fill',
        opacity: esMuestra ? 0.65 : 1,
      }}
    >
      {frase.map((p, i) => (
        <span key={i} style={{ color: i === actual ? estilo.color_resaltado : undefined }}>
          {p}
          {i < frase.length - 1 ? ' ' : ''}
        </span>
      ))}
    </div>
  )
}

// --- Marca de agua arrastrable ---------------------------------------------------------------

function MarcaPreview({
  datos,
  activa,
  onChange,
  escenaRef,
}: MarcaVista & { escenaRef: RefObject<HTMLDivElement | null> }) {
  const desfase = useRef({ x: 0, y: 0 })
  const [arrastrando, setArrastrando] = useState(false)
  const [guiaCentro, setGuiaCentro] = useState(false)

  const aPorcentaje = (clientX: number, clientY: number) => {
    const r = escenaRef.current!.getBoundingClientRect()
    return {
      x: ((clientX - r.left) / r.width) * 100,
      y: ((clientY - r.top) / r.height) * 100,
    }
  }

  const alPresionar = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = aPorcentaje(e.clientX, e.clientY)
    desfase.current = { x: p.x - datos.x, y: p.y - datos.y }
    setArrastrando(true)
  }

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    if (!arrastrando) return
    const p = aPorcentaje(e.clientX, e.clientY)
    let x = clamp(p.x - desfase.current.x, 0, 100)
    const y = clamp(p.y - desfase.current.y, 0, 100)
    const centrado = Math.abs(x - 50) < 1.5 // imán al centro
    if (centrado) x = 50
    setGuiaCentro(centrado)
    onChange({ x: redondear1(x), y: redondear1(y) })
  }

  const alSoltar = () => {
    setArrastrando(false)
    setGuiaCentro(false)
  }

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    const mov = movimientos[e.key]
    if (!mov) return
    e.preventDefault()
    const paso = e.shiftKey ? 5 : 0.5
    onChange({
      x: redondear1(clamp(datos.x + mov[0] * paso, 0, 100)),
      y: redondear1(clamp(datos.y + mov[1] * paso, 0, 100)),
    })
  }

  return (
    <>
      {guiaCentro && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-accent" />}
      <div
        role="group"
        tabIndex={activa ? 0 : -1}
        aria-label="Marca de agua. Arrastra o usa las flechas del teclado para moverla."
        data-arrastrando={arrastrando}
        onPointerDown={activa ? alPresionar : undefined}
        onPointerMove={activa ? alMover : undefined}
        onPointerUp={activa ? alSoltar : undefined}
        onPointerCancel={activa ? alSoltar : undefined}
        onKeyDown={activa ? alTeclear : undefined}
        className={`absolute touch-none select-none ${
          activa
            ? 'cursor-grab outline-1 outline-dashed outline-accent/70 data-[arrastrando=true]:cursor-grabbing'
            : 'pointer-events-none'
        }`}
        style={{
          left: `${datos.x}%`,
          top: `${datos.y}%`,
          width: `${datos.escala}%`,
          transform: 'translate(-50%, -50%)',
          opacity: datos.opacidad,
        }}
      >
        <img src={urlRecurso('marcas', datos.archivo)} alt="" draggable={false} className="block h-auto w-full" />
      </div>
    </>
  )
}