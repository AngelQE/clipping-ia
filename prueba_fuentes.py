"""Prueba de la tarea T4 (fuentes de letra) en el servidor. No usa ffmpeg ni videos.
Se ejecuta desde la carpeta del proyecto:   python prueba_fuentes.py [ruta\\a\\una\\fuente.ttf]
Si no das una fuente, usa C:\\Windows\\Fonts\\arial.ttf. No toca tu ajustes.json ni tus fuentes reales."""
import os
import shutil
import sys

from fastapi import HTTPException

import servidor
from core import ajustes, recursos
from core.cortador import _preparar_fuentes
from core.subtitulos import crear_ass, nombre_de_fuente

FUENTE = sys.argv[1] if len(sys.argv) > 1 else r"C:\Windows\Fonts\arial.ttf"
NOMBRE = "_prueba_t4.ttf"
AJUSTES_PRUEBA = os.path.join("cache", "ajustes_prueba.json")
RUTA_ASS = "cache/subs/prueba_t4.ass"
fallos = []


def comprobar(texto, condicion):
    print(("  OK     " if condicion else "  FALLA  ") + texto)
    if not condicion:
        fallos.append(texto)


def da_422(funcion, *args):
    try:
        funcion(*args)
    except HTTPException as e:
        return e.status_code == 422
    return False


def estilos_del_ass(ruta):
    """Lee el .ass y devuelve {"Default": fuente, "Titulo": fuente}."""
    salida = {}
    with open(ruta, encoding="utf-8") as f:
        for linea in f:
            if linea.startswith("Style:"):
                campos = linea.strip().split(",")
                salida[campos[0][len("Style:"):].strip()] = campos[1]
    return salida


if not os.path.isfile(FUENTE):
    sys.exit(f"No encuentro la fuente de prueba: {FUENTE}\n"
             "Da la ruta de un .ttf:  python prueba_fuentes.py C:\\ruta\\fuente.ttf")

os.makedirs(recursos.carpeta("fuentes"), exist_ok=True)
os.makedirs("cache/subs", exist_ok=True)
copia = os.path.join(recursos.carpeta("fuentes"), NOMBRE)
shutil.copy2(FUENTE, copia)
ajustes_reales = ajustes.RUTA
ajustes.RUTA = AJUSTES_PRUEBA  # el estilo predeterminado de la prueba va a otro archivo
familia = nombre_de_fuente(copia)
palabras = [{"inicio": 0.0, "fin": 0.5, "texto": "hola"}, {"inicio": 0.5, "fin": 1.0, "texto": "mundo"}]

try:
    print(f"Fuente de prueba: {FUENTE} (familia: {familia})")

    print("\n1) crear_ass: la fuente llega al archivo de subtitulos")
    crear_ass(palabras, RUTA_ASS, 1080, 1920, {"archivo_fuente": copia}, {"texto": "Titulo"}, 5)
    e = estilos_del_ass(RUTA_ASS)
    comprobar("los subtitulos usan la fuente subida", e["Default"] == familia)
    comprobar("el titulo, sin fuente propia, usa la de los subtitulos", e["Titulo"] == familia)
    crear_ass(palabras, RUTA_ASS, 1080, 1920, {"archivo_fuente": copia}, {"texto": "Titulo", "fuente": "Impact"}, 5)
    comprobar("titulo con una fuente del sistema (Impact)", estilos_del_ass(RUTA_ASS)["Titulo"] == "Impact")
    crear_ass(palabras, RUTA_ASS, 1080, 1920, {"fuente": "Georgia"}, {"texto": "Titulo", "archivo_fuente": copia}, 5)
    e = estilos_del_ass(RUTA_ASS)
    comprobar("titulo con fuente subida y subtitulos con otra (Georgia)", e["Titulo"] == familia and e["Default"] == "Georgia")

    print("\n2) _a_clip: clips viejos y nuevos")
    viejo = {"inicio": 0, "fin": 10, "titulo": "viejo",
             "titulo_video": {"texto": "Hola", "x": 50, "y": 16, "tamano": 64},
             "estilo_sub": {"fuente": "Arial", "tamano": 56}}
    c = servidor._a_clip("viejo", viejo)
    comprobar("clip viejo: titulo sin fuente propia",
              c["tituloVideo"]["fuente"] is None and c["tituloVideo"]["fuente_recurso"] is None)
    comprobar("clip viejo: subtitulos sin fuente de la biblioteca", c["estiloSub"]["fuente_recurso"] is None)
    comprobar("clip viejo: lo demas sigue igual", c["tituloVideo"]["texto"] == "Hola" and c["estiloSub"]["tamano"] == 56)
    nuevo = {**viejo, "titulo_video": {**viejo["titulo_video"], "archivo_fuente": copia},
             "estilo_sub": {"fuente": "Arial", "archivo_fuente": copia}}
    c = servidor._a_clip("nuevo", nuevo)
    comprobar("clip nuevo: la web recibe el nombre del archivo, en titulo y en subtitulos",
              c["tituloVideo"]["fuente_recurso"] == NOMBRE and c["estiloSub"]["fuente_recurso"] == NOMBRE)

    print("\n3) _resolver_fuente y nombres de fuente")
    comprobar("nombre de la biblioteca -> su ruta",
              servidor._resolver_fuente(NOMBRE, None) == recursos.ruta_de("fuentes", NOMBRE))
    comprobar("vacio o None -> sin fuente propia",
              servidor._resolver_fuente("", copia) is None and servidor._resolver_fuente(None, None) is None)
    comprobar("el mismo nombre que el clip ya tenia se respeta",
              servidor._resolver_fuente("Otra.ttf", r"C:\viejas\Otra.ttf") == r"C:\viejas\Otra.ttf")
    comprobar("nombre que no existe -> error 422", da_422(servidor._resolver_fuente, "no_existe.ttf", None))
    comprobar("nombre con ruta -> error 422", da_422(servidor._resolver_fuente, "..\\..\\algo.ttf", None))
    comprobar("nombre de fuente con coma -> error 422", da_422(servidor._nombre_fuente_valido, "Arial,Bold"))
    comprobar("nombre de fuente normal se acepta", servidor._nombre_fuente_valido(" Impact ") == "Impact")

    print("\n4) Estilo predeterminado con fuente de la biblioteca (archivo de prueba, no tu ajustes.json)")
    base = ajustes.estilo_predeterminado()
    comprobar("de fabrica no hay fuente de la biblioteca", base["fuente_recurso"] is None)
    ajustes.guardar_estilo_predeterminado({**base, "fuente_recurso": NOMBRE})
    comprobar("se recuerda la fuente", ajustes.estilo_predeterminado()["fuente_recurso"] == NOMBRE)
    estilo_nuevo = ajustes.estilo_para_clips_nuevos(None)
    comprobar("clip nuevo: guarda la ruta como archivo_fuente",
              estilo_nuevo.get("archivo_fuente") == recursos.ruta_de("fuentes", NOMBRE)
              and "fuente_recurso" not in estilo_nuevo)
    comprobar("si se pide otra fuente por nombre, gana lo pedido",
              "archivo_fuente" not in ajustes.estilo_para_clips_nuevos({"fuente": "Impact"}))
    ajustes.guardar_estilo_predeterminado({**base, "fuente_recurso": "no_existe.ttf"})
    comprobar("una fuente que no existe se ignora", ajustes.estilo_predeterminado()["fuente_recurso"] is None)
    ajustes.borrar_estilo_predeterminado()

    print("\n5) _preparar_fuentes")
    _preparar_fuentes({"archivo_fuente": copia}, None)
    comprobar("una fuente que existe se copia a la carpeta fuentes", os.path.isfile(os.path.join("fuentes", NOMBRE)))
    try:
        carpeta = _preparar_fuentes({"archivo_fuente": os.path.join("recursos", "fuentes", "_borrada_t4.ttf")}, None)
        comprobar("una fuente que ya no existe no hace fallar", carpeta == "fuentes")
    except Exception as ex:
        comprobar(f"una fuente que ya no existe no hace fallar ({ex})", False)
finally:
    ajustes.RUTA = ajustes_reales
    for ruta in (copia, os.path.join("fuentes", NOMBRE), RUTA_ASS, AJUSTES_PRUEBA, AJUSTES_PRUEBA + ".tmp"):
        try:
            os.remove(ruta)
        except OSError:
            pass

print()
if fallos:
    print(f"FALLARON {len(fallos)} comprobaciones")
    sys.exit(1)
print("Todo OK")