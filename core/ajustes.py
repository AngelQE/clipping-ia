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