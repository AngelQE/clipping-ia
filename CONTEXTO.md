# CONTEXTO — Clipping IA

Leído en GitHub: commit `c13327c` («v35?», 9-dic-2026). **SUPUESTO** = no confirmado. **No leído** = no lo he abierto.

## Qué hace y su flujo
Genera clips verticales (TikTok/Reels/Shorts) desde videos largos. Motor Python (FastAPI, puerto 8000) + web de revisión en React (Vite, puerto 5173, proxy `/api` y `/media`).
Video (subido, de `videos/` o link yt-dlp) → **modo ia:** Whisper (large-v3) transcribe → bge-m3 separa por temas → qwen3:8b (Ollama) elige momentos → ffmpeg corta → un `.json` + `.mp4` por clip en `salida/` → la web los revisa (aprobar/descartar/editar → regenera desde el original, sin retranscribir).
Otros modos: **rangos** (tiempos a mano), **partes** (N iguales), **completo** (video ya cortado = 1 clip; servidor hecho, **falta la interfaz**).

## Archivos (una línea)
- `servidor.py` API de clips · `procesos.py` API de videos nuevos y cola de 1 proceso · `rutas_ajustes.py` estilo/marca predeterminados y pausa · `rutas_recursos.py` biblioteca (marcas/fuentes/relleno)
- `main.py` ejemplo con `modo_manual` · `calificar.py` calificar clips por consola · `prueba_completo.py` prueba del modo completo · `ajustes.json` solo `estilo_sub`
- `core/`: `pipeline.py` flujo por video · `transcripcion.py` Whisper+caché · `segmentador.py` temas con embeddings · `selector.py` perfiles (9) y motor antiguo · `selector_unidades.py` motor por defecto · `cortador.py` render ffmpeg, regenerar, recorte, zoom, luz · `subtitulos.py` genera `.ass` · `descarga.py` yt-dlp · `llm.py` Ollama · `ajustes.py` ajustes.json · `pausa.py` pausa global · `recursos.py` biblioteca · `config.py` `TrabajoAuto`
- `frontend/src/`: `App.tsx` pantalla única · `api.ts` llamadas · `types.ts` tipos · `efectos.ts` bloques zoom/luz · `hooks/` useProcesos, usePausa · `components/` PreviewStage, Timeline(+PistaBloques), TituloPanel, EstiloPanel, MarcaPanel, EncuadrePanel, EfectosPanel, LuzPanel, NuevoVideo
- **No leídos:** `requirements.txt` (el conector falla), `corregir.py`, `core/core.py`, `prueba_*.py` (salvo completo), `PalabrasEditor.tsx`, `demo.ts`, `*Defecto.ts`, `main.tsx`, `index.css`, `frontend/README.md`. **`frontend/src/lib/` (num, time, useAncho) NO está en GitHub:** el `.gitignore` ignora `lib/`.

## Firmas importantes (recibe → devuelve)
- `procesar_video(ruta, tipo, contexto, formato, duracion, max_clips, motor, relleno_antes, relleno_despues, subtitulos, idioma, forzar, estilo_sub, titulo_en_video, avance, cancelar)` → lista de `.mp4` (`[]` si no hay voz)
- `cortar_clips(ruta_video, clips, carpeta_salida, formato, subtitulos, idioma, estilo_sub, margen=6.0, titulo_en_video, marca_agua)` → lista de `.mp4`. Cada clip: `{inicio, fin, titulo, ventana?, razon?, puntaje?, tipo?}`. No acepta `cancelar`.
- `regenerar_clip(ruta_json, correcciones, estilo_sub, inicio, fin, mover_inicio, mover_fin, titulo_en_video, marca_agua, recorte_manual, efectos, subtitulos, luces, cancelar)` → bool. «No tocar» = `_SIN_CAMBIO`; `False`/lista vacía = quitar.
- `_renderizar(ruta_video, inicio, fin, destino, formato, palabras, estilo_sub, n, titulo, cancelar, marca, recorte_manual, efectos, luces)` → bool. Cadena: formato → zoom → luz → ass (subtítulos+título) → marca.
- `transcribir(ruta, idioma, prompt)` → `(segmentos, idioma)` · `transcribir_palabras(ruta, inicio, fin, idioma, prompt, sensible, rellenar)` → palabras con tiempo relativo al tramo
- `elegir_momentos_por_unidades(segmentos, max_clips, tipo, contexto, duracion, relleno_antes, relleno_despues, sensibilidad, debug)` → `[{inicio, fin, titulo, razon, puntaje, corto, tipo}]`
- `crear_ass(palabras, ruta_ass, ancho, alto, estilo, titulo, duracion_clip)` → bool · `descargar(url, carpeta, desde_min, hasta_min, cookies_navegador)` → ruta o `None` · `pedir_json(prompt)` → dict
- API: `GET /api/clips`, `/api/clips/{id}/palabras`, `POST /api/clips/{id}/guardar|cancelar|estado`, `GET /api/trabajos`, `/media/fuente|clip/{id}` · `GET /api/videos`, `PUT /api/videos/subir`, `POST /api/procesar`, `GET /api/procesos`, `POST /api/procesos/{id}/cancelar` · `/api/ajustes/estilo-sub|marca`, `/api/pausa`, `/api/recursos/{tipo}`
- JSON de un clip: `archivo, video, inicio, fin, ventana, titulo, titulo_video, marca_agua, razon, puntaje, tipo, formato, idioma, estilo_sub, palabras, estado, estado_fecha, recorte_manual, efectos, luces, subtitulos` (los campos nuevos pueden faltar en clips viejos).

## Decisiones tomadas
- Modos manual y automático comparten proceso. Todo se previsualiza en el navegador sin renderizar; el `.mp4` manda. Render siempre en CPU (libx264); la GPU es de Whisper/Ollama (se turnan).
- Efectos = bloques con tiempo (segundos desde el inicio del clip), una pista por tipo, sin montarse (`ubicarEnPista`). Lo no enviado «no se toca».
- Desde la web **no** se acepta `archivo_fuente` (ruta de fuente). El título solo recibe `{visible, texto, x, y, tamano}`.
- Estilo/marca predeterminados en `ajustes.json`; cada clip nuevo guarda su estilo completo. Diseño para PC primero.
- Plan de producto: gratis para formar comunidad, **cerrado (no código abierto)**, nicho streamers; web en su dominio + motor local en cada PC. **Choque:** el `README.md` actual dice «código abierto» y MIT.
- Hardware: RTX 3050 6 GB, 12 GB RAM (según el documento anterior; **SUPUESTO** a confirmar).

## Qué falta (por prioridad)
1. Interfaz del modo «completo» en `NuevoVideo.tsx` (servidor ya hecho).
2. `.gitignore`: `lib/` → `/lib/` y subir `frontend/src/lib/`.
3. Limpiar el repo: 12 `.mp4` en `salida/` y 2 en `videos/` de otros creadores, `evaluaciones.jsonl`, `marca_prueba.png`; decidir público/cerrado y arreglar README/licencia.
4. Fuentes: subir y elegir fuente para título y subtítulos; después, varias cajas de texto en el video.
5. Descarga de Kick (qué falló: sin precisar).
6. Audios (pendiente decidir si suben archivos o hay biblioteca incluida).
7. Vista previa exacta (JASSUB), selector de formato por clip, elegir marca al procesar, `prefijo` de nombres de clip, regla «TikTok completo + reacción» en el perfil `reaccion`, borrar `core/core.py`.
8. Sin tareas aún: cuentas y publicación, metadatos, agentes (cazador/analista), composición/pantalla dividida, zoom con cara, montaje, voz, instalador y publicación.
