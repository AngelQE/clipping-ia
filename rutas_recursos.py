import mimetypes
import os

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from core import recursos

router = APIRouter()


def _tipo(tipo: str) -> str:
    if tipo not in recursos.TIPOS:
        raise HTTPException(404, "Tipo de recurso desconocido")
    return tipo


def _es_imagen(cabecera: bytes) -> bool:
    """Comprueba los primeros bytes: PNG, JPEG o WebP. La extensión sola no basta."""
    return (
        cabecera.startswith(b"\x89PNG\r\n\x1a\n")
        or cabecera.startswith(b"\xff\xd8\xff")
        or (cabecera[:4] == b"RIFF" and cabecera[8:12] == b"WEBP")
    )


def _es_fuente(cabecera: bytes) -> bool:
    """Comprueba los primeros bytes de un .ttf/.otf (TrueType, OpenType con CFF o colección)."""
    return cabecera[:4] in (b"\x00\x01\x00\x00", b"OTTO", b"true", b"ttcf")


@router.get("/api/recursos/{tipo}")
def listar_recursos(tipo: str):
    return recursos.listar(_tipo(tipo))


@router.put("/api/recursos/{tipo}/subir", status_code=201)
async def subir_recurso(tipo: str, request: Request, nombre: str):
    """Recibe el archivo como cuerpo de la petición. Se guarda primero como .part."""
    _tipo(tipo)
    if not recursos.extension_valida(tipo, nombre):
        raise HTTPException(415, f"Formato no admitido. Usa: {', '.join(sorted(recursos.TIPOS[tipo]))}")

    final = recursos.nombre_libre(tipo, nombre)
    destino = os.path.join(recursos.carpeta(tipo), final)
    temporal, total, cabecera = destino + ".part", 0, b""
    limite = recursos.LIMITE_BYTES[tipo]
    try:
        with open(temporal, "wb") as f:
            async for trozo in request.stream():
                if len(cabecera) < 16:
                    cabecera += trozo[: 16 - len(cabecera)]
                total += len(trozo)
                if total > limite:
                    raise HTTPException(413, f"El archivo supera el límite de {limite // 1024**2} MB")
                f.write(trozo)
        if total == 0:
            raise HTTPException(422, "El archivo está vacío")
        if tipo == "marcas" and not _es_imagen(cabecera):
            raise HTTPException(422, "El archivo no parece una imagen PNG, JPG o WebP")
        if tipo == "fuentes" and not _es_fuente(cabecera):
            raise HTTPException(422, "El archivo no parece una fuente .ttf u .otf")
        os.replace(temporal, destino)
    except BaseException:
        try:
            os.remove(temporal)
        except OSError:
            pass
        raise
    return {"nombre": final, "bytes": total}


@router.delete("/api/recursos/{tipo}/{nombre}")
def borrar_recurso(tipo: str, nombre: str):
    if not recursos.borrar(_tipo(tipo), nombre):
        raise HTTPException(404, "Recurso no encontrado")
    return {"borrado": True}


@router.get("/media/recurso/{tipo}/{nombre}")
def ver_recurso(tipo: str, nombre: str):
    ruta = recursos.ruta_de(_tipo(tipo), nombre)
    if ruta is None:
        raise HTTPException(404, "Recurso no encontrado")
    return FileResponse(
        ruta,
        media_type=mimetypes.guess_type(ruta)[0] or "application/octet-stream",
        headers={"Cache-Control": "no-cache"},
    )