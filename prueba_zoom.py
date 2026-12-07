from core.cortador import regenerar_clip

# Cambia esto por el JSON de un clip de la carpeta salida. Tiene que durar más de 9 segundos.
RUTA = "salida/01_¿Qué haces con un Toyota ¡Poderes mentales!.json"

regenerar_clip(RUTA, efectos=[
    # Zoom suave: empieza a los 2 s, dura 3 s, llega a 1.4× hacia un punto algo alto y vuelve.
    {"tipo": "zoom", "inicio": 2, "duracion": 3, "zoom": 1.4, "x": 50, "y": 40, "entrada": 0.5, "salida": 0.5},
    # Zoom de golpe: a los 7 s, dura 1.5 s, hacia la izquierda; entrada y salida 0 = salta y vuelve de golpe.
    {"tipo": "zoom", "inicio": 7, "duracion": 1.5, "zoom": 1.5, "x": 30, "y": 50, "entrada": 0, "salida": 0},
])