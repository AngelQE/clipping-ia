"""Prueba del modo «completo»: usa un video ya cortado tal cual, sin inicio ni final a mano.
Antes: arranca el servidor en otra terminal (uvicorn servidor:app --reload --port 8000).
Uso:  python prueba_completo.py Javi.mp4            (sin subtítulos: rápido)
      python prueba_completo.py Javi.mp4 --subtitulos   (transcribe con Whisper)"""
import sys
import time

import requests

SERVIDOR = "http://127.0.0.1:8000"
args = [a for a in sys.argv[1:] if not a.startswith("--")]
VIDEO = args[0] if args else "Javi.mp4"   # nombre de un video de la carpeta videos
SUBTITULOS = "--subtitulos" in sys.argv

r = requests.post(f"{SERVIDOR}/api/procesar", json={
    "origen": {"tipo": "archivo", "archivo": VIDEO},
    "modo": "completo",
    "formato": "borroso",
    "subtitulos": SUBTITULOS,
    "titulo_en_video": False,
}, timeout=30)
print("Respuesta:", r.status_code, r.text)
if r.status_code != 202:
    sys.exit(1)

id_proceso = r.json()["id"]
while True:
    time.sleep(1.5)
    lista = requests.get(f"{SERVIDOR}/api/procesos", timeout=30).json()
    p = next((x for x in lista if x["id"] == id_proceso), None)
    if p is None:
        sys.exit("El proceso desapareció de la lista")
    print(f"  {p['estado']}: {p['mensaje']}")
    if p["estado"] not in ("en_cola", "procesando"):
        break

if p["estado"] != "listo":
    sys.exit(1)
for c in requests.get(f"{SERVIDOR}/api/clips", timeout=30).json():
    if c["id"] in p["clips"]:
        print(f"Clip «{c['id']}»: inicio {c['inicio']}, fin {c['fin']}, ventana {c['ventana']}")