from core.cortador import regenerar_clip

# Cambia esto por el JSON de un clip de la carpeta salida. Tiene que durar más de 9 segundos.
RUTA = "salida/NOMBRE_DEL_CLIP.json"

regenerar_clip(RUTA, luces=[
    # Oscurece suave entre los 2 s y los 5 s.
    {"inicio": 2, "duracion": 3, "brillo": -0.3, "contraste": 1.1, "saturacion": 1, "entrada": 0.5, "salida": 0.5},
    # Blanco y negro de golpe entre los 7 s y los 8.5 s.
    {"inicio": 7, "duracion": 1.5, "brillo": 0, "contraste": 1, "saturacion": 0, "entrada": 0, "salida": 0},
])