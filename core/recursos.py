"""Biblioteca de recursos: marcas de agua, fuentes y videos de relleno que subes una vez y reutilizas."""
import os
import re

CARPETA = "recursos"
TIPOS = {
    "marcas": {".png", ".jpg", ".jpeg", ".webp"},
    "fuentes": {".ttf", ".otf"},
    "relleno": {".mp4", ".mov", ".mkv", ".webm", ".m4v"},
}
LIMITE_BYTES = {"marcas": 20 * 1024**2, "fuentes": 30 * 1024**2, "relleno": 4 * 1024**3}


def carpeta(tipo: str) -> str:
    return os.path.join(CARPETA, tipo)


def extension_valida(tipo: str, nombre: str) -> bool:
    return os.path.splitext(nombre)[1].lower() in TIPOS.get(tipo, set())


def ruta_de(tipo: str, nombre: str) -> str | None:
    """Ruta de un recurso, o None si el nombre no es seguro o el archivo no existe."""
    if tipo not in TIPOS or not nombre or nombre != os.path.basename(nombre) or nombre.startswith("."):
        return None
    if not extension_valida(tipo, nombre):
        return None
    ruta = os.path.join(carpeta(tipo), nombre)
    return ruta if os.path.isfile(ruta) else None


def listar(tipo: str) -> list[dict]:
    """Los recursos de un tipo, del más reciente al más antiguo."""
    if tipo not in TIPOS or not os.path.isdir(carpeta(tipo)):
        return []
    salida = []
    for nombre in os.listdir(carpeta(tipo)):
        ruta = os.path.join(carpeta(tipo), nombre)
        if os.path.isfile(ruta) and extension_valida(tipo, nombre) and not nombre.startswith("."):
            salida.append({"nombre": nombre, "bytes": os.path.getsize(ruta), "_t": os.path.getmtime(ruta)})
    salida.sort(key=lambda r: r["_t"], reverse=True)
    return [{"nombre": r["nombre"], "bytes": r["bytes"]} for r in salida]


def nombre_libre(tipo: str, nombre: str) -> str:
    """Nombre limpio que no pisa a ningún recurso existente (marca.png, marca_1.png, …)."""
    base, ext = os.path.splitext(os.path.basename(nombre))
    base = re.sub(r"[^\w\- ]", "", base).strip()[:60] or "recurso"
    ext = ext.lower()
    os.makedirs(carpeta(tipo), exist_ok=True)
    candidato, n = f"{base}{ext}", 1
    while os.path.exists(os.path.join(carpeta(tipo), candidato)):
        candidato = f"{base}_{n}{ext}"
        n += 1
    return candidato


def borrar(tipo: str, nombre: str) -> bool:
    ruta = ruta_de(tipo, nombre)
    if ruta is None:
        return False
    try:
        os.remove(ruta)
    except OSError:
        return False
    return True