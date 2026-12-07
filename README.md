# Clipping IA

Herramienta de código abierto que convierte videos largos en clips verticales para TikTok, Reels y Shorts. Transcribe el audio, usa un modelo de lenguaje local para elegir los mejores momentos, y te deja revisar y ajustar cada clip desde una interfaz web.

> ⚠️ **Estado del proyecto:** en desarrollo activo. Algunas funciones pueden cambiar o no estar terminadas.

<!-- TODO: agrega aquí una captura o GIF de la interfaz (por ejemplo docs/demo.gif) -->

## ¿Qué hace?

- **Entrada:** sube un archivo (`.mp4`, `.mov`, `.mkv`, `.webm`, `.avi`, `.m4v`, hasta 8 GB) o pega un enlace. Los enlaces se descargan con `yt-dlp`, completos o solo un tramo (desde el minuto X hasta el Y).
- **Tres modos de corte:**
  - **IA:** transcribe el video, lo divide por temas y un modelo de lenguaje elige los momentos con más potencial (puntaje del 1 al 10, solo se conservan los buenos).
  - **Partes:** divide el video (o un tramo) en *N* partes iguales.
  - **Rangos:** tú indicas los minutos exactos de cada clip.
- **Formato de salida:** `original`, `recorte` o `borroso` (fondo borroso detrás del video).
- **Subtítulos** generados con Whisper, con estilo personalizable (fuente, tamaño, colores, borde, palabra resaltada, posición) y corrección manual de palabras.
- **Título dentro del video**, **marca de agua** y **recorte manual** (posición y zoom), todos ajustables.
- **Editor de clips:** cambia el inicio y fin, regenera el clip, y márcalo como *aprobado* o *descartado*.
- **Detección de idioma** automática o a elegir.
- **Cola de trabajos en segundo plano**, con cancelación y pausa para liberar la GPU.

## Cómo funciona

```
Video ─► Transcripción (faster-whisper) ─► Segmentación por temas ─► Selección de momentos (Ollama)
      ─► Corte y render (FFmpeg) con subtítulos / título / marca de agua ─► Revisión en la interfaz web
```

Whisper y Ollama se cargan de uno en uno y liberan la GPU entre etapas, para funcionar en tarjetas de poca memoria.

## Requisitos

- **Python** 3.10 o superior <!-- TODO: confirma la versión mínima -->
- **Node.js** (para la interfaz web)
- **[FFmpeg](https://ffmpeg.org/download.html)** (incluye `ffprobe`) disponible en el PATH
- **[Ollama](https://ollama.com/)** con el modelo `qwen3:8b`:
  ```bash
  ollama pull qwen3:8b
  ```
  Puedes usar otro modelo con la variable de entorno `OLLAMA_MODELO`.
- **GPU NVIDIA con CUDA** recomendada para Whisper (`large-v3`). Si no hay GPU, usa la CPU con el modelo `small`, que es más lento y menos preciso.
- *(Opcional)* [Deno](https://deno.com/), si `yt-dlp` lo pide para descargar de YouTube.

<!-- TODO: confirma el hardware mínimo / con el que lo has probado (por ejemplo, GPU de 6 GB de VRAM) y los sistemas operativos probados -->

## Instalación

```bash
git clone https://github.com/AngelQE/clipping-ia.git
cd clipping-ia

# Entorno virtual (opcional pero recomendado)
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux / macOS
source .venv/bin/activate

# Dependencias del backend
pip install -r requirements.txt

# Dependencias de la interfaz
cd frontend
npm install
cd ..
```

## Uso

Necesitas dos terminales (y Ollama en ejecución).

**1. Backend** (desde la raíz del proyecto):

```bash
uvicorn servidor:app --port 8000
```

**2. Interfaz web** (desde la carpeta `frontend`):

```bash
npm run dev
```

Abre la dirección que muestra Vite (normalmente <http://localhost:5173>). La interfaz se comunica con el backend en el puerto 8000. Además, Vite expone la app en tu red local, así que puedes abrirla desde el celular usando la IP de tu PC.

Los clips generados se guardan en `salida/`, los videos descargados o subidos en `videos/`, y las transcripciones en `cache/` para no repetir el trabajo.

### Uso desde Python (sin interfaz)

También puedes llamar al pipeline directamente, como en `main.py`:

```python
from core.pipeline import modo_manual

archivos = modo_manual(
    "videos/mi_video.mp4",
    duracion="largo",        # "corto" | "medio" | "largo" | "auto"
    subtitulos=True,
    titulo_en_video={"texto": "Mi título", "duracion": 8, "tamano": 72},
)
print(archivos)
```

## Estructura del proyecto

```
clipping-ia/
├── core/                 # Lógica principal
│   ├── pipeline.py       #   Flujo completo de un video
│   ├── transcripcion.py  #   Whisper (faster-whisper)
│   ├── segmentador.py    #   División del video por temas
│   ├── selector*.py      #   Elección de los mejores momentos con IA
│   ├── cortador.py       #   Corte y render con FFmpeg
│   ├── subtitulos.py     #   Subtítulos y estilos
│   ├── descarga.py       #   Descarga con yt-dlp
│   └── llm.py            #   Conexión con Ollama
├── frontend/             # Interfaz web (React + Vite + Tailwind)
├── recursos/marcas/      # Marcas de agua
├── servidor.py           # API (FastAPI)
├── procesos.py           # Procesamiento en segundo plano
├── rutas_ajustes.py      # Rutas de ajustes
├── rutas_recursos.py     # Rutas de recursos (marcas de agua)
├── ajustes.json          # Ajustes de subtítulos por defecto
├── main.py               # Ejemplo de uso desde Python
└── prueba_*.py           # Scripts de prueba de cada componente
```

## Configuración

Los ajustes de estilo de los subtítulos se guardan en `ajustes.json`, y se pueden cambiar desde la interfaz.

## Hoja de ruta

- [ ] **Modo automático:** buscar videos por nicho, descargarlos y procesarlos sin intervención
- [ ] Más pruebas automatizadas
- [ ] Mejorar y documentar los perfiles de contenido
<!-- TODO: edita esta lista con lo que de verdad planeas -->

## Contribuir

¡Las contribuciones son bienvenidas!

1. Haz un fork del repositorio.
2. Crea una rama: `git checkout -b mi-mejora`
3. Haz tus cambios y commitea: `git commit -m "Describe tu cambio"`
4. Sube la rama: `git push origin mi-mejora`
5. Abre un Pull Request.

Si encuentras un error o tienes una idea, abre un [issue](https://github.com/AngelQE/clipping-ia/issues).

## Licencia

Distribuido bajo la licencia **MIT**. Consulta el archivo `LICENSE` para más información.
<!-- TODO: crear el archivo LICENSE en el repo -->

## Autor

Creado por [AngelQE](https://github.com/AngelQE).