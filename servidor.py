import glob
import json
import mimetypes
import os
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from functools import lru_cache
from typing import Literal
from urllib.parse import quote

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from core import recursos
from core.cortador import Cancelado, regenerar_clip
from core.subtitulos import ESTILO_DEFECTO
from procesos import router as router_procesos
from rutas_ajustes import router as router_ajustes
from rutas_recursos import router as router_recursos

CARPETA_SALIDA = "salida"

app = FastAPI(title="Clipping IA")
app.include_router(router_procesos)
app.include_router(router_ajustes)
app.include_router(router_recursos)


# --- Regeneración en segundo plano ---------------------------------------------------------

EJECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="render")  # un render a la vez
TRABAJOS_LOCK = threading.Lock()  # protege TRABAJOS y CANDADOS; las secciones críticas son muy cortas
CANDADOS: dict[str, threading.Lock] = {}  # un candado por clip, para leer/escribir su .json


class Trabajo:
    def __init__(self, clip_id: str, aprobar: bool):
        self.clip_id = clip_id
        self.aprobar = aprobar
        self.estado = "en_cola"  # en_cola | procesando | listo | error | cancelado
        self.mensaje = ""
        self.clip: dict | None = None
        self.evento = threading.Event()  # se activa para cancelar


TRABAJOS: dict[str, Trabajo] = {}


def _candado(clip_id: str) -> threading.Lock:
    with TRABAJOS_LOCK:
        return CANDADOS.setdefault(clip_id, threading.Lock())


def _info(t: Trabajo) -> dict:
    return {"id": t.clip_id, "estado": t.estado, "aprobar": t.aprobar, "mensaje": t.mensaje, "clip": t.clip}


# --- Utilidades ---------------------------------------------------------------------------


def _ruta_json(clip_id: str) -> str:
    """El id es el nombre del archivo sin extensión. Se rechazan barras y puntos al inicio
    para que nadie pueda salirse de la carpeta."""
    if not clip_id or "/" in clip_id or "\\" in clip_id or clip_id.startswith("."):
        raise HTTPException(status_code=400, detail="Identificador no válido")
    ruta = os.path.join(CARPETA_SALIDA, f"{clip_id}.json")
    if not os.path.isfile(ruta):
        raise HTTPException(status_code=404, detail="Clip no encontrado")
    return ruta


def _leer(ruta: str) -> dict:
    with open(ruta, encoding="utf-8") as f:
        return json.load(f)


def _escribir(ruta: str, d: dict) -> None:
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)


def _num(valor, defecto):
    return defecto if valor is None else valor


def _nombre_recurso(ruta) -> str | None:
    """Solo el nombre del archivo de una fuente guardada en el clip (o None si no tiene)."""
    return os.path.basename(str(ruta)) if ruta else None


def _nombre_fuente_valido(nombre) -> str | None:
    """Nombre de una fuente instalada, sin espacios de más. None = vacío.
    Se rechazan los caracteres que romperían el archivo de subtítulos (.ass)."""
    if nombre is None:
        return None
    if not isinstance(nombre, str) or any(c in nombre for c in ',{}\\\r\n'):
        raise HTTPException(status_code=422, detail="Nombre de fuente no válido")
    return nombre.strip() or None


def _resolver_fuente(nombre, ruta_guardada) -> str | None:
    """Ruta de la fuente propia que se guardará en el clip.
    nombre: archivo de recursos/fuentes que eligió la interfaz (None o "" = sin fuente propia).
    ruta_guardada: la ruta que el clip ya tenía guardada, o None.
    La interfaz nunca manda una ruta: el servidor la arma desde un nombre de tu biblioteca.
    Si el nombre no está en la biblioteca y tampoco es la fuente que el clip ya tenía, da error 422."""
    if nombre is None or nombre == "":
        return None
    if not isinstance(nombre, str):
        raise HTTPException(status_code=422, detail="Nombre de fuente no válido")
    if ruta_guardada and os.path.basename(str(ruta_guardada)) == nombre:
        return ruta_guardada  # no cambió: se respeta aunque venga de fuera de la biblioteca
    ruta = recursos.ruta_de("fuentes", nombre)
    if ruta is None:
        raise HTTPException(status_code=422, detail="Esa fuente no está en tu biblioteca")
    return ruta


@lru_cache(maxsize=32)
def _fps(ruta_video: str) -> float | None:
    """Cuadros por segundo reales del video, con ffprobe."""
    try:
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=avg_frame_rate", "-of", "csv=p=0", ruta_video],
            capture_output=True, text=True, timeout=15,
        )
        num, _, den = r.stdout.strip().split(",")[0].partition("/")
        valor = float(num) / float(den or 1)
        return round(valor, 3) if valor > 0 else None
    except (OSError, ValueError, ZeroDivisionError, subprocess.TimeoutExpired):
        return None


def _a_clip(clip_id: str, d: dict) -> dict:
    """Convierte el .json de un clip a lo que usa la interfaz."""
    inicio, fin = d["inicio"], d["fin"]
    ventana = d.get("ventana") or [max(0.0, inicio - 6), fin + 6]
    t = d.get("titulo_video") or {}
    m = d.get("marca_agua") or {}
    r = d.get("recorte_manual") or {}
    return {
        "id": clip_id,
        "titulo": d.get("titulo", clip_id),
        "tipo": d.get("tipo") or "?",
        "estado": d.get("estado", "pendiente"),
        "inicio": inicio,
        "fin": fin,
        "ventana": ventana,
        "puntaje": d.get("puntaje") or 0,
        "razon": d.get("razon", ""),
        "estiloSub": {
            **ESTILO_DEFECTO,
            **(d.get("estilo_sub") or {}),
            "fuente_recurso": _nombre_recurso((d.get("estilo_sub") or {}).get("archivo_fuente")),
        },
        "fps": _fps(d["video"]) if d.get("video") else None,
        "videoUrl": f"/media/fuente/{quote(clip_id)}",
        "formato": d.get("formato", "borroso"),
        "tituloVideo": {
            "visible": bool(t),
            "texto": t.get("texto") or d.get("titulo", ""),
            "x": _num(t.get("x"), 50),
            "y": _num(t.get("y"), 16),
            "tamano": _num(t.get("tamano"), 64),
            "fuente": t.get("fuente") or None,
            "fuente_recurso": _nombre_recurso(t.get("archivo_fuente")),
        },
        "marcaAgua": {
            "visible": bool(m),
            "archivo": m.get("archivo", ""),
            "x": _num(m.get("x"), 82.0),
            "y": _num(m.get("y"), 12.0),
            "escala": _num(m.get("escala"), 18.0),
            "opacidad": _num(m.get("opacidad"), 0.8),
        },
        "recorteManual": {
            "activo": bool(r),
            "x": _num(r.get("x"), 50.0),
            "y": _num(r.get("y"), 50.0),
            "zoom": _num(r.get("zoom"), 1.0),
        },
        "efectos": d.get("efectos") or [],
        "subtitulos": bool(d.get("subtitulos", True)),
        "luces": d.get("luces") or [],
    }

# --- Modelos de entrada -------------------------------------------------------------------


class TituloEntrada(BaseModel):
    visible: bool = True
    texto: str = ""
    x: float = 50.0
    y: float = 16.0
    tamano: float = 64.0
    fuente: str | None = Field(None, max_length=80)  # nombre de una fuente instalada; None = la de los subtítulos
    fuente_recurso: str | None = Field(None, max_length=120)  # nombre de un archivo de tu biblioteca de fuentes


class MarcaEntrada(BaseModel):
    visible: bool = True
    archivo: str = Field("", max_length=120)
    x: float = Field(82.0, ge=0, le=100)
    y: float = Field(12.0, ge=0, le=100)
    escala: float = Field(18.0, ge=2, le=100)
    opacidad: float = Field(0.8, ge=0, le=1)


class RecorteEntrada(BaseModel):
    activo: bool = False
    x: float = Field(50.0, ge=0, le=100)
    y: float = Field(50.0, ge=0, le=100)
    zoom: float = Field(1.0, ge=1, le=4)


class EfectoEntrada(BaseModel):
    tipo: Literal["zoom"] = "zoom"
    inicio: float = Field(0.0, ge=0, le=36000)
    duracion: float = Field(2.0, ge=0.2, le=600)
    zoom: float = Field(1.3, ge=1, le=4)
    x: float = Field(50.0, ge=0, le=100)
    y: float = Field(50.0, ge=0, le=100)
    entrada: float = Field(0.4, ge=0, le=600)
    salida: float = Field(0.4, ge=0, le=600)


class LuzEntrada(BaseModel):
    inicio: float = Field(0.0, ge=0, le=36000)
    duracion: float = Field(2.0, ge=0.2, le=600)
    brillo: float = Field(0.0, ge=-1, le=1)
    contraste: float = Field(1.0, ge=0, le=2)
    saturacion: float = Field(1.0, ge=0, le=3)
    entrada: float = Field(0.4, ge=0, le=600)
    salida: float = Field(0.4, ge=0, le=600)


class GuardarEntrada(BaseModel):
    inicio: float
    fin: float
    tituloVideo: TituloEntrada
    aprobar: bool = False  # si es True, el clip se aprueba al terminar de regenerarse
    estiloSub: dict | None = None
    correcciones: dict[str, str] = {}
    marcaAgua: MarcaEntrada | None = None  # si no se manda, la marca del clip no se toca
    recorteManual: RecorteEntrada | None = None  # si no se manda, el recorte del clip no se toca
    efectos: list[EfectoEntrada] | None = None  # si no se manda, los efectos del clip no se tocan
    subtitulos: bool | None = None  # si no se manda, no se toca (False = sin subtítulos)
    luces: list[LuzEntrada] | None = None  # si no se manda, la luz del clip no se toca

class EstadoEntrada(BaseModel):
    estado: Literal["pendiente", "aprobado", "descartado"]


# --- Trabajo en segundo plano -------------------------------------------------------------


def _ejecutar(trabajo: Trabajo, ruta: str, datos: GuardarEntrada, titulo, estilo, correcciones, extra) -> None:
    """Corre en el hilo de render: regenera el clip y, si se pidió, lo aprueba al terminar."""
    with TRABAJOS_LOCK:
        if trabajo.evento.is_set():  # se canceló mientras esperaba en la cola
            trabajo.estado = "cancelado"
            return
        trabajo.estado = "procesando"

    try:
        with _candado(trabajo.clip_id):
            ok = regenerar_clip(
                ruta,
                correcciones=correcciones or None,
                estilo_sub=estilo or None,
                inicio=datos.inicio,
                fin=datos.fin,
                titulo_en_video=titulo,
                cancelar=trabajo.evento,
                **extra,
            )
            if not ok:
                trabajo.estado = "error"
                trabajo.mensaje = "No se pudo regenerar el clip (revisa la consola del servidor)"
                return
            d = _leer(ruta)
            if trabajo.aprobar:
                d["estado"] = "aprobado"
                d["estado_fecha"] = datetime.now().isoformat(timespec="seconds")
            elif d.get("estado") == "aprobado":
                d["estado"] = "pendiente"  # si cambió, lo aprobado ya no es lo que hay
            _escribir(ruta, d)
            trabajo.clip = _a_clip(trabajo.clip_id, d)
            trabajo.estado = "listo"
    except Cancelado:
        trabajo.estado = "cancelado"
    except Exception as e:  # cualquier fallo se informa a la interfaz
        trabajo.estado = "error"
        trabajo.mensaje = f"Error inesperado: {e}"


# --- API ----------------------------------------------------------------------------------


@app.get("/api/clips")
def listar_clips():
    clips = []
    for ruta in sorted(glob.glob(os.path.join(CARPETA_SALIDA, "*.json"))):
        try:
            d = _leer(ruta)
        except (OSError, json.JSONDecodeError):
            continue
        if "inicio" not in d or "fin" not in d or "video" not in d:
            continue
        clips.append(_a_clip(os.path.splitext(os.path.basename(ruta))[0], d))
    return clips


@app.get("/api/clips/{clip_id}/palabras")
def palabras_del_clip(clip_id: str):
    d = _leer(_ruta_json(clip_id))
    return [
        {"i": i, "inicio": p["inicio"], "fin": p["fin"], "texto": p["texto"]}
        for i, p in enumerate(d.get("palabras") or [])
    ]


@app.post("/api/clips/{clip_id}/guardar", status_code=202)
def guardar_clip(clip_id: str, datos: GuardarEntrada):
    """Pone el clip en la cola de regeneración y responde enseguida. El avance se consulta en /api/trabajos."""
    ruta = _ruta_json(clip_id)
    if datos.fin - datos.inicio < 1:
        raise HTTPException(status_code=422, detail="El clip debe durar al menos 1 segundo")

    try:
        actual = _leer(ruta)  # para saber qué fuentes propias tenía ya el clip
    except (OSError, json.JSONDecodeError):
        actual = {}

    t = datos.tituloVideo
    if t.visible and t.texto.strip():
        titulo = {"texto": t.texto, "x": t.x, "y": t.y, "tamano": t.tamano}
        fuente_titulo = _nombre_fuente_valido(t.fuente)
        if fuente_titulo:
            titulo["fuente"] = fuente_titulo
        archivo_titulo = _resolver_fuente(t.fuente_recurso, (actual.get("titulo_video") or {}).get("archivo_fuente"))
        if archivo_titulo:
            titulo["archivo_fuente"] = archivo_titulo
    else:
        titulo = False

    # Solo se aceptan opciones de estilo conocidas. La ruta de una fuente NUNCA llega desde la interfaz:
    # la arma el servidor a partir del nombre de un archivo de tu biblioteca (fuente_recurso)
    entrada = datos.estiloSub or {}
    estilo = {k: v for k, v in entrada.items() if k in ESTILO_DEFECTO and k != "archivo_fuente"}
    if "fuente" in estilo:
        estilo["fuente"] = _nombre_fuente_valido(estilo["fuente"]) or ESTILO_DEFECTO["fuente"]
    if "fuente_recurso" in entrada:  # si no llega, la fuente del clip no se toca
        guardada = (actual.get("estilo_sub") or {}).get("archivo_fuente")
        estilo["archivo_fuente"] = _resolver_fuente(entrada["fuente_recurso"], guardada)
    correcciones = {int(k): v for k, v in datos.correcciones.items() if k.isdigit() and v.strip()}
    extra = {}
    m = datos.marcaAgua
    if m is not None:
        extra["marca_agua"] = (
            {"archivo": m.archivo, "x": m.x, "y": m.y, "escala": m.escala, "opacidad": m.opacidad}
            if m.visible and m.archivo
            else False  # False = quitar la marca
        )
    r = datos.recorteManual
    if r is not None:
        extra["recorte_manual"] = {"x": r.x, "y": r.y, "zoom": r.zoom} if r.activo else False  # False = recorte centrado
    if datos.efectos is not None:
        extra["efectos"] = [
            {"tipo": e.tipo, "inicio": e.inicio, "duracion": e.duracion, "zoom": e.zoom,
             "x": e.x, "y": e.y, "entrada": e.entrada, "salida": e.salida}
            for e in datos.efectos
        ]  # lista vacía = quitar todos los efectos
    if datos.subtitulos is not None:
        extra["subtitulos"] = datos.subtitulos
    if datos.luces is not None:
        extra["luces"] = [
            {"inicio": b.inicio, "duracion": b.duracion, "brillo": b.brillo, "contraste": b.contraste,
             "saturacion": b.saturacion, "entrada": b.entrada, "salida": b.salida}
            for b in datos.luces
        ]  # lista vacía = quitar toda la luz

    with TRABAJOS_LOCK:
        previo = TRABAJOS.get(clip_id)
        if previo and previo.estado in ("en_cola", "procesando"):
            raise HTTPException(status_code=409, detail="Este clip ya se está procesando")
        trabajo = Trabajo(clip_id, datos.aprobar)
        TRABAJOS[clip_id] = trabajo

    EJECUTOR.submit(_ejecutar, trabajo, ruta, datos, titulo, estilo, correcciones, extra)
    return _info(trabajo)


@app.get("/api/trabajos")
def listar_trabajos():
    """Trabajos activos y los que acaban de terminar. Cada resultado final se entrega una sola vez."""
    with TRABAJOS_LOCK:
        salida = [_info(t) for t in TRABAJOS.values()]
        for clave in [k for k, t in TRABAJOS.items() if t.estado in ("listo", "error", "cancelado")]:
            del TRABAJOS[clave]
    return salida


@app.post("/api/clips/{clip_id}/cancelar")
def cancelar_trabajo(clip_id: str):
    """Cancela un trabajo en cola (al instante) o en proceso (se detiene ffmpeg)."""
    with TRABAJOS_LOCK:
        t = TRABAJOS.get(clip_id)
        if t is None or t.estado not in ("en_cola", "procesando"):
            return {"cancelado": False}
        t.evento.set()
        if t.estado == "en_cola":
            t.estado = "cancelado"
    return {"cancelado": True}


@app.post("/api/clips/{clip_id}/estado")
def cambiar_estado(clip_id: str, datos: EstadoEntrada):
    ruta = _ruta_json(clip_id)
    with TRABAJOS_LOCK:
        t = TRABAJOS.get(clip_id)
        if t is not None and t.estado in ("en_cola", "procesando"):
            raise HTTPException(status_code=409, detail="El clip se está regenerando")
    with _candado(clip_id):
        d = _leer(ruta)
        d["estado"] = datos.estado
        d["estado_fecha"] = datetime.now().isoformat(timespec="seconds")
        _escribir(ruta, d)
    return _a_clip(clip_id, d)


@app.get("/media/fuente/{clip_id}")
def video_fuente(clip_id: str):
    ruta = _leer(_ruta_json(clip_id)).get("video")
    if not ruta or not os.path.isfile(ruta):
        raise HTTPException(status_code=404, detail="No encuentro el video original")
    return FileResponse(ruta, media_type=mimetypes.guess_type(ruta)[0] or "video/mp4")


@app.get("/media/clip/{clip_id}")
def video_clip(clip_id: str):
    ruta = _leer(_ruta_json(clip_id)).get("archivo")
    if not ruta or not os.path.isfile(ruta):
        raise HTTPException(status_code=404, detail="No encuentro el clip")
    return FileResponse(ruta, media_type="video/mp4", headers={"Cache-Control": "no-cache"})
