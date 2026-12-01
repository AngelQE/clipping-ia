import type { Clip, EstiloSub, Estado, Palabra, Trabajo } from './types'

export type EstadoProceso = 'en_cola' | 'procesando' | 'listo' | 'error' | 'cancelado'

/** Un video que se está procesando (o ya se procesó) en el servidor. */
export interface ProcesoVideo {
  id: string
  nombre: string
  estado: EstadoProceso
  mensaje: string
  clips: string[]
  creado: string
}

export interface VideoLocal {
  nombre: string
  bytes: number
}

/** El "detail" de un error de FastAPI puede ser texto o una lista de errores de validación. */
function textoDeError(detalle: unknown): string {
  if (typeof detalle === 'string') return detalle
  if (Array.isArray(detalle)) {
    return detalle
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
      .join(' · ')
  }
  return ''
}

async function pedir<T>(url: string, opciones?: RequestInit): Promise<T> {
  const r = await fetch(url, opciones)
  if (!r.ok) {
    let detalle = ''
    try {
      detalle = textoDeError((await r.json()).detail)
    } catch {
      // la respuesta no traía un JSON con el motivo
    }
    throw new Error(detalle || `Error ${r.status}`)
  }
  return r.json() as Promise<T>
}

const POST_JSON = (cuerpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
})

const enc = encodeURIComponent

// El servidor ya guardó las correcciones al regenerar: en la interfaz empiezan vacías
const normalizar = (c: Clip): Clip => ({ ...c, correcciones: {} })

export const listarClips = () => pedir<Clip[]>('/api/clips').then((lista) => lista.map(normalizar))

/** Pone el clip en la cola de regeneración. Con aprobar=true se aprueba al terminar bien. */
export const guardarClip = (clip: Clip, aprobar: boolean) =>
  pedir<Trabajo>(
    `/api/clips/${enc(clip.id)}/guardar`,
    POST_JSON({
      inicio: clip.inicio,
      fin: clip.fin,
      tituloVideo: clip.tituloVideo,
      estiloSub: clip.estiloSub,
      correcciones: clip.correcciones,
      aprobar,
    }),
  )

export const listarTrabajos = () =>
  pedir<Trabajo[]>('/api/trabajos').then((lista) =>
    lista.map((t) => (t.clip ? { ...t, clip: normalizar(t.clip) } : t)),
  )

export const listarPalabras = (id: string) => pedir<Palabra[]>(`/api/clips/${enc(id)}/palabras`)

export const cancelarTrabajo = (id: string) =>
  pedir<{ cancelado: boolean }>(`/api/clips/${enc(id)}/cancelar`, { method: 'POST' })

export const cambiarEstado = (id: string, estado: Estado) =>
  pedir<Clip>(`/api/clips/${enc(id)}/estado`, POST_JSON({ estado }))

// --- Procesar videos nuevos (procesos.py) ---

export const listarVideos = () => pedir<VideoLocal[]>('/api/videos')

export const procesarVideo = (cuerpo: unknown) => pedir<ProcesoVideo>('/api/procesar', POST_JSON(cuerpo))

export const listarProcesos = () => pedir<ProcesoVideo[]>('/api/procesos')

export const cancelarProceso = (id: string) =>
  pedir<{ cancelado: boolean }>(`/api/procesos/${enc(id)}/cancelar`, { method: 'POST' })

/** Sube un archivo con barra de progreso (fetch no informa del avance de una subida, XMLHttpRequest sí). */
export function subirVideo(
  archivo: File,
  alAvanzar: (enviado: number, total: number) => void,
  senal?: AbortSignal,
): Promise<VideoLocal> {
  return new Promise((ok, fallo) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', `/api/videos/subir?nombre=${enc(archivo.name)}`)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) alAvanzar(e.loaded, e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        ok(JSON.parse(xhr.responseText) as VideoLocal)
        return
      }
      let detalle = ''
      try {
        detalle = textoDeError(JSON.parse(xhr.responseText).detail)
      } catch {
        // sin motivo en la respuesta
      }
      fallo(new Error(detalle || `Error ${xhr.status}`))
    }
    xhr.onerror = () => fallo(new Error('Se perdió la conexión con el servidor'))
    xhr.onabort = () => fallo(new DOMException('Subida cancelada', 'AbortError'))
    senal?.addEventListener('abort', () => xhr.abort())
    xhr.send(archivo)
  })
}

// --- Estilo predeterminado de los subtítulos (ajustes.json en el servidor) ---

export const cargarEstiloPredeterminado = () => pedir<EstiloSub>('/api/ajustes/estilo-sub')

export const guardarEstiloPredeterminado = (estilo: EstiloSub) =>
  pedir<EstiloSub>('/api/ajustes/estilo-sub', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(estilo),
  })

export const restaurarEstiloPredeterminado = () =>
  pedir<EstiloSub>('/api/ajustes/estilo-sub', { method: 'DELETE' })

// --- Pausa (para que la GPU descanse) ---

export const estadoPausa = () => pedir<{ en_pausa: boolean }>('/api/pausa')

export const ponerPausa = (en_pausa: boolean) => pedir<{ en_pausa: boolean }>('/api/pausa', POST_JSON({ en_pausa }))