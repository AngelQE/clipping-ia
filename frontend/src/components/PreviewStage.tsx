import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject, WheelEvent } from 'react'
import { cargarFuenteRecurso, familiaCss, urlRecurso } from '../api'
import { luzEn, zoomEn } from '../efectos'
import { clamp, redondear1 } from '../lib/num'
import type { Efecto, EstiloSub, Luz, MarcaAgua, Palabra, RecorteManual, TituloVideo } from '../types'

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

/** El recorte manual en la vista previa: siempre se ve si está activo; solo se mueve en la pestaña Encuadre. */
export interface EncuadreVista {
  datos: RecorteManual
  activa: boolean
  onChange: (cambios: Partial<RecorteManual>) => void
}

/** Los bloques de efectos en la vista previa: el zoom se ve siempre; el punto se elige solo en la pestaña Efectos. */
export interface EfectosVista {
  lista: Efecto[]
  luces: Luz[]
  clipInicio: number // segundo del video original donde empieza el clip (los efectos cuentan desde ahí)
  elegirPunto: boolean
  punto: { x: number; y: number } | null
  onElegirPunto: (x: number, y: number) => void
}

interface Props {
  titulo: TituloVideo
  onChange: (cambios: Partial<TituloVideo>) => void
  zonasSeguras: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  videoSrc: string | null
  onVideoListo: (duracion: number) => void
  subtitulos?: SubtitulosVista | null
  fuenteSub?: { fuente: string; recurso?: string | null } // fuente de los subtítulos: el título la usa si no tiene la suya
  marca?: MarcaVista | null
  encuadre?: EncuadreVista | null
  efectos?: EfectosVista | null
  formato?: 'original' | 'recorte' | 'borroso'
}

const ANCHO_REF = 1080 // el ancho del video final
const GROSOR_BORDE = 6 // píxeles de contorno, en referencia 1080

const ZOOM_MAX = 4
const RECORTE_BASE: RecorteManual = { activo: true, x: 50, y: 50, zoom: 1 }

/** Lo que se está viendo ahora: el recorte activo, o el centrado de siempre si no hay uno. */
const recorteActual = (r: RecorteManual): RecorteManual => (r.activo ? r : RECORTE_BASE)

/** Dónde queda el video dentro del cuadro vertical (todo en % del cuadro, que siempre es 9:16).
 *  Es la misma cuenta que hace el filtro "crop" del servidor: la ventana nunca se sale del video. */
function geometriaRecorte(r: RecorteManual, aspecto: number) {
  const ancho = r.zoom * aspecto * (16 / 9) * 100 // ancho del video
  const alto = r.zoom * 100 // alto del video
  const izq = clamp((ancho * r.x) / 100 - 50, 0, Math.max(0, ancho - 100)) // cuánto se corre a la izquierda
  const arriba = clamp((alto * r.y) / 100 - 50, 0, Math.max(0, alto - 100)) // cuánto se corre hacia arriba
  return { ancho, alto, izq, arriba }
}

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
  fuenteSub,
  marca,
  encuadre,
  efectos,
  formato,
}: Props) {
  const escenaRef = useRef<HTMLDivElement>(null)
  const desfase = useRef({ x: 0, y: 0 })
  const [arrastrando, setArrastrando] = useState(false)
  const [guiaCentro, setGuiaCentro] = useState(false)
  const [aspecto, setAspecto] = useState<number | null>(null) // ancho / alto del video original

  // Las fuentes propias se cargan en el navegador para que la vista previa las dibuje (aproximado)
  const recursoTitulo = titulo.fuente_recurso ?? null
  const recursoSub = fuenteSub?.recurso ?? null
  useEffect(() => {
    for (const nombre of [recursoTitulo, recursoSub]) if (nombre) void cargarFuenteRecurso(nombre)
  }, [recursoTitulo, recursoSub])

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

  // Si hay recorte manual activo, dónde se dibuja el video (si no, queda el recorte centrado de siempre)
  const geo =
    formato === 'recorte' && encuadre?.datos.activo && aspecto
      ? geometriaRecorte(encuadre.datos, aspecto)
      : null

  // Encuadre: clic = centrar ahí · arrastrar = mover el video · rueda = zoom hacia el cursor
  const agarre = useRef<{ x: number; y: number; izq: number; arriba: number; movido: boolean } | null>(null)

  const alPresionarEncuadre = (e: PointerEvent<HTMLDivElement>) => {
    if (!encuadre || !aspecto) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const g = geometriaRecorte(recorteActual(encuadre.datos), aspecto)
    agarre.current = { x: e.clientX, y: e.clientY, izq: g.izq, arriba: g.arriba, movido: false }
  }

  const alMoverEncuadre = (e: PointerEvent<HTMLDivElement>) => {
    const a = agarre.current
    if (!a || !encuadre || !aspecto) return
    if (!a.movido && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 4) return // todavía es un clic
    a.movido = true
    const r = escenaRef.current!.getBoundingClientRect()
    const actual = recorteActual(encuadre.datos)
    const g = geometriaRecorte(actual, aspecto)
    // Agarras el video y se va con el ratón, así que la ventana se mueve al revés
    const izq = clamp(a.izq - ((e.clientX - a.x) / r.width) * 100, 0, Math.max(0, g.ancho - 100))
    const arriba = clamp(a.arriba - ((e.clientY - a.y) / r.height) * 100, 0, Math.max(0, g.alto - 100))
    encuadre.onChange({
      activo: true,
      zoom: actual.zoom,
      x: redondear1(clamp(((izq + 50) / g.ancho) * 100, 0, 100)),
      y: redondear1(clamp(((arriba + 50) / g.alto) * 100, 0, 100)),
    })
  }

  const alSoltarEncuadre = (e: PointerEvent<HTMLDivElement>) => {
    const a = agarre.current
    agarre.current = null
    if (!a || a.movido || !encuadre || !aspecto) return
    // Un clic sin arrastrar: centra el recorte en ese punto del video
    const actual = recorteActual(encuadre.datos)
    const g = geometriaRecorte(actual, aspecto)
    const p = aPorcentaje(e.clientX, e.clientY)
    encuadre.onChange({
      activo: true,
      zoom: actual.zoom,
      x: redondear1(clamp(((p.x + g.izq) / g.ancho) * 100, 0, 100)),
      y: redondear1(clamp(((p.y + g.arriba) / g.alto) * 100, 0, 100)),
    })
  }

  const alRuedaEncuadre = (e: WheelEvent<HTMLDivElement>) => {
    if (!encuadre || !aspecto) return
    const actual = recorteActual(encuadre.datos)
    const zoom = Math.round(clamp(actual.zoom * Math.exp(-e.deltaY * 0.0015), 1, ZOOM_MAX) * 100) / 100
    if (zoom === actual.zoom) return
    const g = geometriaRecorte(actual, aspecto)
    const p = aPorcentaje(e.clientX, e.clientY)
    // El punto del video que está bajo el cursor se queda ahí mientras cambia el zoom
    const vx = ((p.x + g.izq) / g.ancho) * 100
    const vy = ((p.y + g.arriba) / g.alto) * 100
    const g2 = geometriaRecorte({ ...actual, zoom }, aspecto)
    encuadre.onChange({
      activo: true,
      zoom,
      x: redondear1(clamp((((vx / 100) * g2.ancho - p.x + 50) / g2.ancho) * 100, 0, 100)),
      y: redondear1(clamp((((vy / 100) * g2.alto - p.y + 50) / g2.alto) * 100, 0, 100)),
    })
  }

  // Zoom por tramos en vivo: sigue el tiempo del video y mueve toda la capa del video.
  // Mientras se mueve el encuadre se apaga, para no mezclar las dos cuentas.
  const capaRef = useRef<HTMLDivElement>(null)
  const zoomActual = useRef({ z: 1, dx: 0, dy: 0 })
  const listaZoom = efectos?.lista
  const listaLuz = efectos?.luces
  const clipInicio = efectos?.clipInicio ?? 0
  const encuadreActivo = !!encuadre?.activa

  useEffect(() => {
    const capa = capaRef.current
    if (!capa) return
    const hayZoom = !!listaZoom && listaZoom.length > 0 && !encuadreActivo
    const hayLuz = !!listaLuz && listaLuz.length > 0
    if (!hayZoom && !hayLuz) {
      capa.style.transform = ''
      capa.style.filter = ''
      zoomActual.current = { z: 1, dx: 0, dy: 0 }
      return
    }
    let id = 0
    const bucle = () => {
      const t = (videoRef.current?.currentTime ?? 0) - clipInicio
      const zm = hayZoom && listaZoom ? zoomEn(listaZoom, t) : { z: 1, dx: 0, dy: 0 }
      zoomActual.current = zm
      capa.style.transform = zm.z > 1.0005 ? `translate(${-zm.dx * 100}%, ${-zm.dy * 100}%) scale(${zm.z})` : ''
      // La luz de la vista previa es aproximada: el color final lo decide ffmpeg al regenerar
      const lz = hayLuz && listaLuz ? luzEn(listaLuz, t) : null
      const cambia =
        !!lz &&
        (Math.abs(lz.brillo) > 0.002 || Math.abs(lz.contraste - 1) > 0.002 || Math.abs(lz.saturacion - 1) > 0.002)
      capa.style.filter =
        lz && cambia ? `brightness(${1 + lz.brillo}) contrast(${lz.contraste}) saturate(${lz.saturacion})` : ''
      id = requestAnimationFrame(bucle)
    }
    id = requestAnimationFrame(bucle)
    return () => cancelAnimationFrame(id)
  }, [listaZoom, listaLuz, clipInicio, encuadreActivo, videoRef])

  // Elegir hacia dónde se acerca el zoom: clic o arrastre en la vista previa
  const alElegirPunto = (e: PointerEvent<HTMLDivElement>) => {
    if (!efectos) return
    const p = aPorcentaje(e.clientX, e.clientY)
    const { z, dx, dy } = zoomActual.current
    // Si el video está acercado en este instante, se elige el punto del video que se ve bajo el cursor
    efectos.onElegirPunto(
      redondear1(clamp(((p.x / 100 + dx) / z) * 100, 0, 100)),
      redondear1(clamp(((p.y / 100 + dy) / z) * 100, 0, 100)),
    )
  }

  return (
    <div
      ref={escenaRef}
      className={`relative overflow-hidden rounded-xl border border-line bg-[radial-gradient(ellipse_at_top,#1d2735,#07090d)] @container ${
        formato === 'original' ? 'aspect-video max-h-full w-full' : 'aspect-9/16 h-full max-h-full max-w-full'
      }`}
    >
      {/* Esta capa se acerca y se aleja con los bloques de zoom; el título, los subtítulos y la marca quedan fuera y no se mueven */}
      <div ref={capaRef} className="absolute inset-0 origin-top-left will-change-transform">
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
            onLoadedMetadata={(e) => {
              onVideoListo(e.currentTarget.duration)
              const { videoWidth, videoHeight } = e.currentTarget
              if (videoWidth && videoHeight) setAspecto(videoWidth / videoHeight)
            }}
            className={
              geo
                ? 'absolute max-w-none'
                : `h-full w-full ${formato === 'recorte' ? 'object-cover' : 'object-contain'}`
            }
            style={
              geo
                ? { left: `${-geo.izq}%`, top: `${-geo.arriba}%`, width: `${geo.ancho}%`, height: `${geo.alto}%` }
                : undefined
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#222c3a] text-xs text-muted">
            Video (demostración)
          </div>
        )}
      </div>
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
          subtitulos || marca?.activa || encuadre?.activa || efectos?.elegirPunto ? 'pointer-events-none' : 'cursor-grab'
        }`}
        style={{
          left: `${titulo.x}%`,
          top: `${titulo.y}%`,
          transform: 'translate(-50%, -50%)',
          fontSize: `${(titulo.tamano / ANCHO_REF) * 100}cqw`,
          fontFamily:
            familiaCss(titulo.fuente, titulo.fuente_recurso) ?? familiaCss(fuenteSub?.fuente, fuenteSub?.recurso),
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

      {encuadre?.activa && !!aspecto && (
        <div
          role="group"
          aria-label="Encuadre. Haz clic para centrar, arrastra para mover y usa la rueda del ratón para el zoom."
          onPointerDown={alPresionarEncuadre}
          onPointerMove={alMoverEncuadre}
          onPointerUp={alSoltarEncuadre}
          onPointerCancel={() => {
            agarre.current = null
          }}
          onWheel={alRuedaEncuadre}
          className="absolute inset-0 cursor-grab touch-none select-none outline-1 -outline-offset-1 outline-dashed outline-accent/70 active:cursor-grabbing"
        />
      )}

      {efectos?.elegirPunto && (
        <>
          <div
            role="group"
            aria-label="Elegir hacia dónde se acerca el zoom. Haz clic o arrastra en la vista previa."
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              alElegirPunto(e)
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) alElegirPunto(e)
            }}
            className="absolute inset-0 cursor-crosshair touch-none select-none outline-1 -outline-offset-1 outline-dashed outline-accent/70"
          />
          {efectos.punto && (
            <div
              aria-hidden
              className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent shadow-[0_0_0_1px_#000]"
              style={{ left: `${efectos.punto.x}%`, top: `${efectos.punto.y}%` }}
            />
          )}
        </>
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
        fontFamily: familiaCss(estilo.fuente, estilo.fuente_recurso),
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