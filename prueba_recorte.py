from core.cortador import regenerar_clip

# Cambia esto por el JSON de un clip de la carpeta salida. OJO: el clip se vuelve a crear
# y queda en formato "recorte", así que usa uno con el que puedas probar sin problema.
RUTA = "salida/04_Superman no puede salvar a nadie.json"

# x=25: la ventana se corre hacia la izquierda. zoom=1.5: se acerca un poco.
regenerar_clip(RUTA, recorte_manual={"x": 0, "y": 150, "zoom": -3.5})