from fastapi import APIRouter
from pydantic import BaseModel, Field

from core.ajustes import borrar_estilo_predeterminado, estilo_predeterminado, guardar_estilo_predeterminado

router = APIRouter()

COLOR = r"^#[0-9a-fA-F]{6}$"


class EstiloEntrada(BaseModel):
    """Se valida todo: un color o un número raros no deben llegar nunca al archivo de subtítulos."""
    fuente: str = Field(min_length=1, max_length=80)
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
    return guardar_estilo_predeterminado(datos.model_dump())


@router.delete("/api/ajustes/estilo-sub")
def restaurar_estilo():
    return borrar_estilo_predeterminado()