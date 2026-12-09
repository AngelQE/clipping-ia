"""Procesar videos desde la web: subir un archivo o pegar un link y generar clips en segundo plano."""
import os
import subprocess
import threading
import uuid
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Literal
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from core.pausa import esperar_si_pausado
from core.cortador import Cancelado, _nombre_seguro, a_segundos, cortar_clips
from core.descarga import descargar
from core.llm import liberar_ollama
from core.pipeline import procesar_video
from core.subtitulos import ESTILO_DEFECTO
from core.transcripcion import liberar_modelo

CARPETA_VIDEOS = "videos"
CARPETA_SALIDA = "salida"
EXTENSIONES = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
LIMITE_SUBIDA = 8 * 1024**3  # 8 GB
DURACIONES = {"corto", "medio", "largo", "auto"}
MAX_HISTORIAL = 20

router = APIRouter()

# Un proceso pesado a la vez (Whisper + Ollama usan la GPU). Es independiente de la cola de regeneración.
EJECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="proceso")
LOCK = threading.Lock()


class Proceso:
    def __init__(self, nombre: str):
        self.id = uuid.uuid4().hex[:8]
        self.nombre = nombre
        self.estado = "en_cola"  # en_cola | procesando | listo | error | cancelado
        self.mensaje = "En cola"
        self.clips: list[str] = []  # ids de los clips creados (nombre del archivo sin extensión)
        self.creado = datetime.now().isoformat(timespec="seconds")
        self.cancelar = threading.Event()

    def info(self) -> dict:
        return {"id": self.id, "nombre": self.nombre, "estado": self.estado,
                "mensaje": self.mensaje, "clips": self.clips, "creado": self.creado}


PROCESOS: dict[str, Proceso] = {}


# --- Modelos de entrada -------------------------------------------------------------------


class Origen(BaseModel):
    tipo: Literal["archivo", "link"]
    archivo: str | None = None          # nombre de un video que ya está en la carpeta videos
    url: str | None = None
    desde_min: float | None = Field(None, ge=0)   # tramo en minutos (None = sin límite)
    hasta_min: float | None = Field(None, ge=0)


class ProcesarEntrada(BaseModel):
    origen: Origen
    modo: Literal["ia", "rangos", "partes", "completo"] = "ia"
    formato: Literal["original", "recorte", "borroso"] = "borroso"
    subtitulos: bool = True
    idioma: str | None = None            # None o "auto" = detectar
    titulo_en_video: bool = False
    estiloSub: dict | None = None
    # modo "ia"
    tipo: str = "auto"
    duracion: str | list[float] = "auto"  # "corto" | "medio" | "largo" | "auto" | [mínimo, máximo] en segundos
    max_clips: int = Field(5, ge=1, le=30)
    contexto: str = Field("", max_length=2000)
    indicaciones: str = Field("", max_length=2000)  # tus indicaciones; se suman al contexto
    # modo "rangos": [["05:12", "06:00"], ...]
    rangos: list[tuple[str, str]] = []
    # modo "partes"
    n_partes: int = Field(2, ge=2, le=50)


def _preparar(e: ProcesarEntrada) -> dict:
    """Valida y normaliza lo que mandó la interfaz. Cualquier problema se informa antes de encolar."""
    o = e.origen
    if o.tipo == "archivo":
        nombre = o.archivo or ""
        if (not nombre or nombre != os.path.basename(nombre)
                or os.path.splitext(nombre)[1].lower() not in EXTENSIONES):
            raise HTTPException(422, "Archivo no válido")
        if not os.path.isfile(os.path.join(CARPETA_VIDEOS, nombre)):
            raise HTTPException(404, "No encuentro ese video en la carpeta videos")
    else:
        u = urlparse(o.url or "")
        if u.scheme not in ("http", "https") or not u.netloc:
            raise HTTPException(422, "El link debe empezar con http:// o https://")

    if o.desde_min is not None and o.hasta_min is not None and o.hasta_min <= o.desde_min:
        raise HTTPException(422, "El minuto final debe ser mayor que el inicial")
    if e.modo == "ia" and o.tipo == "archivo" and (o.desde_min is not None or o.hasta_min is not None):
        raise HTTPException(
            422, "Con un archivo propio, el tramo solo funciona al dividir en partes. "
                 "Para la IA usa el video completo o un link con tramo.")
    if e.modo == "completo" and o.tipo == "archivo" and (o.desde_min is not None or o.hasta_min is not None):
        raise HTTPException(422, "Con «usar tal cual» el video se usa entero: no pongas tramo.")

    tipo = e.tipo.strip().lower() or "auto"   # "Largo" y "largo" son lo mismo

    if isinstance(e.duracion, str):
        duracion = e.duracion.strip().lower()
        if duracion not in DURACIONES:
            raise HTTPException(422, "La duración debe ser corto, medio, largo, auto o un rango [mín, máx]")
    else:
        if len(e.duracion) != 2 or not 0 < e.duracion[0] < e.duracion[1]:
            raise HTTPException(422, "El rango de duración debe ser [mínimo, máximo] en segundos")
        duracion = (float(e.duracion[0]), float(e.duracion[1]))

    idioma = None if not e.idioma or e.idioma.strip().lower() == "auto" else e.idioma.strip().lower()
    if idioma is not None and not re.fullmatch(r"[a-z]{2}", idioma):
        raise HTTPException(422, "El idioma debe ser un código de dos letras, por ejemplo es o en")

    rangos = []
    if e.modo == "rangos":
        if not e.rangos:
            raise HTTPException(422, "Indica al menos un rango")
        for ini, fin in e.rangos:
            try:
                a, b = a_segundos(ini), a_segundos(fin)
            except ValueError:
                raise HTTPException(422, f"Tiempo no válido: {ini} - {fin}")
            if b - a < 1:
                raise HTTPException(422, f"El rango {ini} - {fin} debe durar al menos 1 segundo")
            rangos.append((a, b))

    estilo = {k: v for k, v in (e.estiloSub or {}).items() if k in ESTILO_DEFECTO and k != "archivo_fuente"}
    indicaciones = e.indicaciones.strip()
    contexto = e.contexto.strip()
    if indicaciones:
        contexto = f"{contexto} Indicaciones del usuario: {indicaciones}".strip()

    return {"tipo": tipo, "duracion": duracion, "idioma": idioma, "rangos": rangos,
            "estilo": estilo or None, "contexto": contexto}


# --- Trabajo en segundo plano -------------------------------------------------------------


def _duracion_video(ruta: str) -> float:
    try:
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ruta],
            capture_output=True, text=True, timeout=30,
        )
        return float(r.stdout.strip())
    except (OSError, ValueError, subprocess.TimeoutExpired):
        raise RuntimeError("No pude leer la duración del video")


def _titulo_libre(base: str) -> str:
    """Título que no pisa a un clip ya creado (los clips se guardan como 01_<título>)."""
    corto = _nombre_seguro(base)[:40].strip() or "clip"
    titulo, n = corto, 2
    while os.path.exists(os.path.join(CARPETA_SALIDA, f"01_{titulo}.json")):
        titulo = f"{corto} ({n})"
        n += 1
    return titulo


def _ejecutar(p: Proceso, e: ProcesarEntrada, c: dict) -> None:
    # Si hay pausa, el proceso espera su turno aquí: sigue "en cola" y se puede cancelar
    esperar_si_pausado(p.cancelar, lambda: setattr(p, "mensaje", "En pausa (la GPU descansa)"))
    with LOCK:
        if p.cancelar.is_set():  # se canceló mientras esperaba en la cola
            p.estado, p.mensaje = "cancelado", "Cancelado antes de empezar"
            return
        p.estado, p.mensaje = "procesando", "Empezando…"

    def decir(texto: str) -> None:
        p.mensaje = texto

    def revisar(siguiente: str = "") -> None:
        """Punto de control entre pasos: espera si hay pausa y sale si se canceló."""
        aviso = "En pausa (la GPU descansa)" + (f". Seguirá con: {siguiente}" if siguiente else "")
        esperar_si_pausado(p.cancelar, lambda: decir(aviso))
        if p.cancelar.is_set():
            raise Cancelado()

    try:
        o = e.origen
        if o.tipo == "link":
            decir("Descargando el video…")
            ruta = descargar(o.url, CARPETA_VIDEOS, o.desde_min, o.hasta_min)
            if not ruta:
                raise RuntimeError("No se pudo descargar el video (mira el mensaje en la consola del servidor)")
            revisar("Procesando el video…")
        else:
            ruta = os.path.join(CARPETA_VIDEOS, o.archivo)
        base = os.path.splitext(os.path.basename(ruta))[0]
        titulo_video = True if e.titulo_en_video else None

        if e.modo == "ia":
            archivos = procesar_video(
                ruta, tipo=c["tipo"], contexto=c["contexto"], formato=e.formato,
                duracion=c["duracion"], max_clips=e.max_clips, subtitulos=e.subtitulos,
                idioma=c["idioma"], estilo_sub=c["estilo"], titulo_en_video=titulo_video,
                avance=decir, cancelar=p.cancelar,
            )
        elif e.modo == "completo":
            # El video ya está cortado: un solo clip de principio a fin, sin tiempos a mano
            total = _duracion_video(ruta)
            if total < 1:
                raise RuntimeError("El video dura menos de 1 segundo")
            revisar("Creando el clip…")
            decir("Transcribiendo y creando el clip…" if e.subtitulos else "Creando el clip…")
            clips = [{"inicio": 0.0, "fin": total, "titulo": _titulo_libre(base),
                      "ventana": [0.0, total]}]
            archivos = cortar_clips(ruta, clips, formato=e.formato, subtitulos=e.subtitulos,
                                    idioma=c["idioma"], estilo_sub=c["estilo"],
                                    titulo_en_video=titulo_video, margen=0.0)
            if e.subtitulos:
                liberar_modelo()
        else:
            if e.modo == "partes":
                total = _duracion_video(ruta)
                # Un link ya se descargó recortado: se divide todo el archivo. En un archivo propio se usa el tramo.
                ini = 0.0 if o.tipo == "link" else (o.desde_min or 0.0) * 60
                fin = total if (o.tipo == "link" or o.hasta_min is None) else min(o.hasta_min * 60, total)
                if fin - ini < e.n_partes:
                    raise RuntimeError("El tramo es demasiado corto para dividirlo en tantas partes")
                largo = (fin - ini) / e.n_partes
                clips = [{"inicio": ini + i * largo, "fin": ini + (i + 1) * largo,
                          "titulo": f"{base} parte {i + 1} de {e.n_partes}"} for i in range(e.n_partes)]
            else:
                clips = [{"inicio": a, "fin": b, "titulo": f"{base} rango {i}"}
                         for i, (a, b) in enumerate(c["rangos"], 1)]
            revisar("Cortando los clips…")
            decir("Cortando los clips…")
            archivos = cortar_clips(ruta, clips, formato=e.formato, subtitulos=e.subtitulos,
                                    idioma=c["idioma"], estilo_sub=c["estilo"],
                                    titulo_en_video=titulo_video)
            if e.subtitulos:
                liberar_modelo()

        p.clips = [os.path.splitext(os.path.basename(a))[0] for a in archivos]
        if p.clips:
            p.estado, p.mensaje = "listo", f"Listo: {len(p.clips)} clips"
        else:
            p.estado, p.mensaje = "error", "No salió ningún clip (¿el video no tiene voz?)"
    except Cancelado:
        p.estado, p.mensaje = "cancelado", "Cancelado"
    except Exception as ex:  # cualquier fallo se informa a la interfaz
        p.estado, p.mensaje = "error", str(ex) or "Error inesperado"
    finally:
        # Si algo falló a medias, no se deja la GPU ocupada
        for liberar in (liberar_ollama, liberar_modelo):
            try:
                liberar()
            except Exception:
                pass


def _recortar_historial() -> None:
    """Conserva los procesos activos y los últimos terminados. Se llama con LOCK tomado."""
    terminados = [k for k, p in PROCESOS.items() if p.estado not in ("en_cola", "procesando")]
    for k in terminados[:-MAX_HISTORIAL]:
        del PROCESOS[k]


# --- API ----------------------------------------------------------------------------------


@router.get("/api/videos")
def listar_videos():
    """Los videos que ya están en la carpeta videos, del más reciente al más antiguo."""
    if not os.path.isdir(CARPETA_VIDEOS):
        return []
    salida = []
    for nombre in os.listdir(CARPETA_VIDEOS):
        ruta = os.path.join(CARPETA_VIDEOS, nombre)
        if os.path.isfile(ruta) and os.path.splitext(nombre)[1].lower() in EXTENSIONES:
            salida.append({"nombre": nombre, "bytes": os.path.getsize(ruta), "_t": os.path.getmtime(ruta)})
    salida.sort(key=lambda v: v["_t"], reverse=True)
    return [{"nombre": v["nombre"], "bytes": v["bytes"]} for v in salida]


@router.put("/api/videos/subir", status_code=201)
async def subir_video(request: Request, nombre: str):
    """Recibe el archivo como cuerpo de la petición (sin multipart). Se guarda primero como .part."""
    base, ext = os.path.splitext(os.path.basename(nombre))
    ext = ext.lower()
    if ext not in EXTENSIONES:
        raise HTTPException(415, f"Formato no admitido. Usa: {', '.join(sorted(EXTENSIONES))}")
    base = re.sub(r"[^\w\- ]", "", base).strip()[:60] or "video"

    os.makedirs(CARPETA_VIDEOS, exist_ok=True)
    destino, n = os.path.join(CARPETA_VIDEOS, f"{base}{ext}"), 1
    while os.path.exists(destino):  # nunca se pisa un video existente
        destino = os.path.join(CARPETA_VIDEOS, f"{base}_{n}{ext}")
        n += 1

    temporal, total = destino + ".part", 0
    try:
        with open(temporal, "wb") as f:
            async for trozo in request.stream():
                total += len(trozo)
                if total > LIMITE_SUBIDA:
                    raise HTTPException(413, "El archivo supera los 8 GB")
                f.write(trozo)
        if total == 0:
            raise HTTPException(422, "El archivo está vacío")
        os.replace(temporal, destino)
    except BaseException:
        try:
            os.remove(temporal)
        except OSError:
            pass
        raise
    return {"nombre": os.path.basename(destino), "bytes": total}


@router.post("/api/procesar", status_code=202)
def procesar(datos: ProcesarEntrada):
    """Valida y pone el proceso en la cola. El avance se consulta en /api/procesos."""
    c = _preparar(datos)
    o = datos.origen
    p = Proceso(o.archivo if o.tipo == "archivo" else o.url)
    with LOCK:
        PROCESOS[p.id] = p
        _recortar_historial()
    EJECUTOR.submit(_ejecutar, p, datos, c)
    return p.info()


@router.get("/api/procesos")
def listar_procesos():
    with LOCK:
        return [p.info() for p in PROCESOS.values()]


@router.post("/api/procesos/{proceso_id}/cancelar")
def cancelar_proceso(proceso_id: str):
    """En cola: se cancela al instante. En marcha: se nota al terminar la etapa actual."""
    with LOCK:
        p = PROCESOS.get(proceso_id)
        if p is None:
            raise HTTPException(404, "Proceso no encontrado")
        if p.estado not in ("en_cola", "procesando"):
            return {"cancelado": False}
        p.cancelar.set()
        if p.estado == "en_cola":
            p.estado, p.mensaje = "cancelado", "Cancelado"
        else:
            p.mensaje = "Cancelando… (termina la etapa en curso)"
    return {"cancelado": True}