# CONTEXTO — Clipping IA

Leído en GitHub: commit `1ab0297` («Contexto proyecto», 10-dic-2026). **SUPUESTO** = no confirmado. **No leído** = no lo he abierto.

## Qué hace y su flujo
Genera clips verticales (TikTok/Reels/Shorts) desde videos largos. Motor Python (FastAPI, puerto 8000) + web de revisión en React (Vite, puerto 5173, proxy `/api` y `/media`).
Video (subido, de `videos/` o link yt-dlp) → **modo ia:** Whisper (large-v3) transcribe → bge-m3 separa por temas → qwen3:8b (Ollama) elige momentos → ffmpeg corta → un `.json` + `.mp4` por clip en `salida/` → la web los revisa (aprobar/descartar/editar → regenera desde el original, sin retranscribir).
Otros modos: **rangos** (tiempos a mano), **partes** (N iguales), **completo** (video ya cortado = 1 clip; servidor e interfaz hechos).

## Archivos (una línea)
- `servidor.py` API de clips · `procesos.py` API de videos nuevos y cola de 1 proceso · `rutas_ajustes.py` estilo/marca predeterminados y pausa · `rutas_recursos.py` biblioteca (marcas/fuentes/relleno)
- `main.py` ejemplo con `modo_manual` · `calificar.py` calificar clips por consola · `prueba_completo.py` prueba del modo completo · `ajustes.json` solo `estilo_sub`
- `core/`: `pipeline.py` flujo por video · `transcripcion.py` Whisper+caché · `segmentador.py` temas con embeddings · `selector.py` perfiles (9) y motor antiguo · `selector_unidades.py` motor por defecto · `cortador.py` render ffmpeg, regenerar, recorte, zoom, luz · `subtitulos.py` genera `.ass` · `descarga.py` yt-dlp · `llm.py` Ollama · `ajustes.py` ajustes.json · `pausa.py` pausa global · `recursos.py` biblioteca · `config.py` `TrabajoAuto`
- `frontend/src/`: `App.tsx` pantalla única · `api.ts` llamadas · `types.ts` tipos · `efectos.ts` bloques zoom/luz · `hooks/` useProcesos, usePausa · `components/` PreviewStage, Timeline(+PistaBloques), TituloPanel, EstiloPanel, MarcaPanel, EncuadrePanel, EfectosPanel, LuzPanel, NuevoVideo
- Leídos después: `core/core.py` (copia sin uso de `pedir_json`; nadie la importa), `corregir.py`, `prueba_descarga.py` (link fijo dentro del archivo), `prueba_unidades.py` (solo muestra temas), `demo.ts` (datos de ejemplo del botón «demo», usa `TituloVideo`), `estiloDefecto.ts`, `index.css`.
- **No leídos:** `requirements.txt` (el conector falla), `PalabrasEditor.tsx`, `marcaDefecto.ts`, `recorteDefecto.ts`, `main.tsx`, `frontend/README.md`, otros `prueba_*.py`. **`frontend/src/lib/` (num, time, useAncho) NO está en GitHub:** el `.gitignore` ignora `lib/`.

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
1. T2 · `.gitignore`: `lib/` → `/lib/` y subir `frontend/src/lib/` (lo hace el usuario).
2. En paralelo: T3 Kick (qué falló: sin precisar) · T8a regla «TikTok completo + reacción» en el perfil `reaccion` · T4 fuentes (subir y elegir, título y subtítulos).
3. T5 · varias cajas de texto en el video (después de T4).
4. T6a/T6b · audios (pendiente decidir si suben archivos o hay biblioteca incluida).
5. Menores: `prefijo` de nombres de clip (T8b), elegir marca al procesar (T8e), comentarios guía de `App.tsx` (T8d), borrar `core/core.py` (nadie lo usa), selector de formato por clip, vista previa exacta (JASSUB).
6. T7 · al final: limpiar el repo (12 `.mp4` en `salida/`, 2 en `videos/`, `evaluaciones.jsonl`, `marca_prueba.png`), decidir público/cerrado y arreglar README/licencia.
7. Sin tareas aún: cuentas y publicación, metadatos, agentes (cazador/analista), composición/pantalla dividida, zoom con cara, montaje, voz, instalador y publicación.