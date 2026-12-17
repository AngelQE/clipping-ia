from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from core.pausa import hay_pausa, pausar, seguir
from core.ajustes import borrar_estilo_predeterminado, estilo_predeterminado, guardar_estilo_predeterminado
from core import recursos
from core.ajustes import borrar_marca_predeterminada, guardar_marca_predeterminada, marca_predeterminada

router = APIRouter()

COLOR = r"^#[0-9a-fA-F]{6}$"


class EstiloEntrada(BaseModel):
    """Se valida todo: un color o un número raros no deben llegar nunca al archivo de subtítulos."""
    fuente: str = Field(min_length=1, max_length=80, pattern=r"^[^,{}\\\r\n]+$")  # sin caracteres que rompan el .ass
    fuente_recurso: str | None = Field(None, max_length=120)  # nombre de una fuente de tu biblioteca (o None)
    tamano: float = Field(ge=20, le=160)
    color_texto: str = Field(pattern=COLOR)
    color_resaltado: str = Field(pattern=COLOR)
    color_borde: str = Field(pattern=COLOR)
    grosor_borde: float = Field(ge=0, le=20)
    negrita: bool
    mayusculas: bool
    resaltar: bool
    max_palabras: int = Field(ge=1, le=8)
    posicion: float = Field(ge=0, le=90)


@router.get("/api/ajustes/estilo-sub")
def leer_estilo():
    return estilo_predeterminado()


@router.put("/api/ajustes/estilo-sub")
def guardar_estilo(datos: EstiloEntrada):
    if datos.fuente_recurso and recursos.ruta_de("fuentes", datos.fuente_recurso) is None:
        raise HTTPException(422, "Esa fuente no está en tu biblioteca")
    return guardar_estilo_predeterminado(datos.model_dump())

@router.delete("/api/ajustes/estilo-sub")
def restaurar_estilo():
    return borrar_estilo_predeterminado()

class PausaEntrada(BaseModel):
    en_pausa: bool


@router.get("/api/pausa")
def leer_pausa():
    return {"en_pausa": hay_pausa()}


@router.post("/api/pausa")
def cambiar_pausa(datos: PausaEntrada):
    if datos.en_pausa:
        pausar()
    else:
        seguir()
    return {"en_pausa": hay_pausa()}

class MarcaEntrada(BaseModel):
    archivo: str = Field(min_length=1, max_length=120)
    x: float = Field(ge=0, le=100)
    y: float = Field(ge=0, le=100)
    escala: float = Field(ge=2, le=100)
    opacidad: float = Field(ge=0, le=1)


@router.get("/api/ajustes/marca")
def leer_marca():
    return {"marca": marca_predeterminada()}


@router.put("/api/ajustes/marca")
def guardar_marca(datos: MarcaEntrada):
    if recursos.ruta_de("marcas", datos.archivo) is None:
        raise HTTPException(422, "Esa imagen no está en tu biblioteca de marcas")
    return {"marca": guardar_marca_predeterminada(datos.model_dump())}


@router.delete("/api/ajustes/marca")
def quitar_marca():
    borrar_marca_predeterminada()
    return {"marca": None}