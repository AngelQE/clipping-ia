"""Ajustes que se conservan entre sesiones. Por ahora: el estilo predeterminado de los subtítulos."""
import json
import os
import threading

from core.subtitulos import ESTILO_DEFECTO

RUTA = "ajustes.json"
_LOCK = threading.Lock()
# La ruta de una fuente propia no forma parte del predeterminado
CLAVES = [k for k in ESTILO_DEFECTO if k != "archivo_fuente"]


def _leer() -> dict:
    try:
        with open(RUTA, encoding="utf-8") as f:
            datos = json.load(f)
        return datos if isinstance(datos, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _escribir(datos: dict) -> None:
    # Se escribe en un temporal y luego se reemplaza: un corte a mitad no daña el archivo
    temporal = RUTA + ".tmp"
    with open(temporal, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)
    os.replace(temporal, RUTA)


def estilo_predeterminado() -> dict:
    """El estilo de fábrica con lo que guardaste encima."""
    guardado = _leer().get("estilo_sub")
    guardado = guardado if isinstance(guardado, dict) else {}
    base = {k: ESTILO_DEFECTO[k] for k in CLAVES}
    return {**base, **{k: v for k, v in guardado.items() if k in CLAVES}}


def guardar_estilo_predeterminado(estilo: dict) -> dict:
    limpio = {k: estilo[k] for k in CLAVES if k in estilo}
    with _LOCK:
        datos = _leer()
        datos["estilo_sub"] = limpio
        _escribir(datos)
    return estilo_predeterminado()


def borrar_estilo_predeterminado() -> dict:
    """Vuelve a los valores de fábrica."""
    with _LOCK:
        datos = _leer()
        datos.pop("estilo_sub", None)
        _escribir(datos)
    return estilo_predeterminado()


def estilo_para_clips_nuevos(estilo_sub: dict | None) -> dict:
    """Estilo completo de un clip nuevo: fábrica < tu predeterminado < lo que pidas en esa llamada.
    Se guarda completo en el .json del clip, así un cambio posterior del predeterminado no lo altera."""
    return {**estilo_predeterminado(), **(estilo_sub or {})}

# --- Marca de agua predeterminada (opcional: por defecto no hay ninguna) ---

MARCA_BASE = {"x": 82.0, "y": 12.0, "escala": 18.0, "opacidad": 0.8}


def normalizar_marca(marca) -> dict | None:
    """None si no hay marca. Si la hay, siempre con todos sus campos y solo el nombre del archivo."""
    if not isinstance(marca, dict) or not marca.get("archivo"):
        return None
    return {
        "archivo": os.path.basename(str(marca["archivo"])),
        **{k: marca.get(k, v) for k, v in MARCA_BASE.items()},
    }


def marca_predeterminada() -> dict | None:
    return normalizar_marca(_leer().get("marca_agua"))


def guardar_marca_predeterminada(marca: dict) -> dict | None:
    limpia = normalizar_marca(marca)
    with _LOCK:
        datos = _leer()
        if limpia:
            datos["marca_agua"] = limpia
        else:
            datos.pop("marca_agua", None)
        _escribir(datos)
    return marca_predeterminada()


def borrar_marca_predeterminada() -> None:
    with _LOCK:
        datos = _leer()
        datos.pop("marca_agua", None)
        _escribir(datos)


def marca_para_clips_nuevos(marca):
    """None = usa tu marca predeterminada (si la hay) | False = sin marca | dict = esa marca."""
    if marca is False:
        return None
    if marca is None:
        return marca_predeterminada()
    return normalizar_marca(marca)