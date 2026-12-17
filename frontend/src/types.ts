export type Estado = 'pendiente' | 'aprobado' | 'descartado'

export interface TituloVideo {
  visible: boolean // si el título se muestra dentro del video
  texto: string
  x: number // % del ancho: centro del título
  y: number // % del alto: centro del título
  tamano: number // píxeles en un video de 1080 de ancho (igual que en el backend)
  fuente?: string | null // nombre de una fuente instalada; null = la misma que los subtítulos
  fuente_recurso?: string | null // archivo de tu biblioteca de fuentes; si hay uno, manda sobre "fuente"
}

export interface MarcaAgua {
  visible: boolean // si la marca se muestra dentro del video
  archivo: string // nombre de la imagen en tu biblioteca de marcas (vacío = ninguna)
  x: number // % del ancho: centro de la marca
  y: number // % del alto: centro de la marca
  escala: number // % del ancho del video
  opacidad: number // 0 (invisible) a 1 (sólida)
}

export interface RecorteManual {
  activo: boolean // si se usa un recorte manual (si no, el recorte centrado de siempre)
  x: number // % del ancho del video original: centro de la ventana vertical
  y: number // % del alto del video original: centro de la ventana
  zoom: number // 1 = la ventana más grande posible; 2 = el doble de cerca (máximo 4)
}

/** Un bloque de efecto sobre la línea de tiempo del clip. Hoy solo existe el zoom. */
export interface Efecto {
  tipo: 'zoom'
  inicio: number // segundos desde el inicio del clip
  duracion: number // segundos
  zoom: number // 1.4 = 40 % más cerca (máximo 4)
  x: number // % del cuadro: punto hacia el que se acerca
  y: number
  entrada: number // segundos que tarda en acercarse (0 = de golpe)
  salida: number // segundos que tarda en volver (0 = de golpe)
}

/** Un bloque de luz sobre la línea de tiempo del clip: oscurecer, aclarar, contraste y color. */
export interface Luz {
  inicio: number // segundos desde el inicio del clip
  duracion: number // segundos
  brillo: number // -1 a 1 (0 = igual; negativo oscurece, positivo aclara)
  contraste: number // 0 a 2 (1 = igual)
  saturacion: number // 0 a 3 (1 = igual; 0 = blanco y negro)
  entrada: number // segundos que tarda en llegar al efecto completo (0 = de golpe)
  salida: number // segundos que tarda en volver (0 = de golpe)
}

export interface EstiloSub {
  fuente: string
  fuente_recurso?: string | null // archivo de tu biblioteca de fuentes; si hay uno, manda sobre "fuente"
  tamano: number
  color_texto: string
  color_resaltado: string
  color_borde: string
  grosor_borde: number
  negrita: boolean
  mayusculas: boolean
  resaltar: boolean
  max_palabras: number
  posicion: number // % de la altura, desde abajo
}

export interface Palabra {
  i: number // posición en la lista de palabras del clip
  inicio: number
  fin: number
  texto: string
}

export interface Clip {
  id: string
  titulo: string
  tipo: string
  estado: Estado
  inicio: number // segundos del video original
  fin: number
  ventana: [number, number] // rango del video con datos disponibles (la ventana de seguridad)
  puntaje: number
  razon: string
  fps?: number | null // cuadros por segundo reales, si el servidor los conoce
  videoUrl: string // vacío en la demostración
  tituloVideo: TituloVideo
  marcaAgua?: MarcaAgua
  formato?: 'original' | 'recorte' | 'borroso'
  recorteManual?: RecorteManual
  efectos?: Efecto[]
  luces?: Luz[]
  subtitulos?: boolean // si los subtítulos van quemados en el video (por defecto sí)
  estiloSub: EstiloSub
  correcciones: Record<string, string> // palabras corregidas aún sin guardar: posición -> texto nuevo
}

export type EstadoTrabajo = 'en_cola' | 'procesando' | 'listo' | 'error' | 'cancelado'

export interface Trabajo {
  id: string
  estado: EstadoTrabajo
  aprobar: boolean // si el clip se aprueba al terminar
  mensaje: string
  clip: Clip | null // el clip ya regenerado, cuando termina bien
}