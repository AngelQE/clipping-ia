import json
import os
import re
import shutil
import subprocess

from core.pausa import esperar_si_pausado
from core.transcripcion import liberar_modelo
from core.subtitulos import crear_ass
from core.ajustes import estilo_para_clips_nuevos, marca_para_clips_nuevos, normalizar_marca

FILTROS = {
    "original": None,
    "recorte": "crop=ih*9/16:ih,scale=1080:1920",
    "borroso": (
        "split[a][b];"
        "[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=25:5[bg];"
        "[b]scale=1080:-2[fg];"
        "[bg][fg]overlay=(W-w)/2:(H-h)/2"
    ),
}

_SIN_CAMBIO = object()


def normalizar_recorte(valor):
    """None/False/vacío -> None (el recorte centrado de siempre).
    dict -> {"x", "y", "zoom"}: x e y son el centro de la ventana 9:16 sobre el video original
    (en %, de 0 a 100); zoom 1 = la ventana más grande posible, 2 = el doble de cerca."""
    if not valor or not isinstance(valor, dict):
        return None

    def _num(clave, defecto, minimo, maximo):
        try:
            n = float(valor.get(clave, defecto))
        except (TypeError, ValueError):
            n = defecto
        return min(maximo, max(minimo, n))

    return {
        "x": round(_num("x", 50, 0, 100), 2),
        "y": round(_num("y", 50, 0, 100), 2),
        "zoom": round(_num("zoom", 1, 1, 4), 3),
    }


def _filtro_formato(formato, recorte_manual=None):
    """Filtro de ffmpeg del formato. En 'recorte' con recorte manual usa esa ventana."""
    if formato == "recorte" and recorte_manual:
        r = normalizar_recorte(recorte_manual)
        return (
            f"crop=w='ih*9/16/{r['zoom']}':h='ih/{r['zoom']}':"
            f"x='max(0,min(iw-ow,iw*{r['x']}/100-ow/2))':"
            f"y='max(0,min(ih-oh,ih*{r['y']}/100-oh/2))',"
            "scale=1080:1920"
        )
    return FILTROS.get(formato)


def _numero(d, clave, defecto, minimo, maximo):
    """d[clave] como número dentro de [minimo, maximo]; si no sirve, el valor por defecto."""
    try:
        n = float(d.get(clave, defecto))
    except (TypeError, ValueError):
        n = defecto
    return min(maximo, max(minimo, n))


def normalizar_efectos(lista):
    """Lista de bloques de efectos de un clip. Hoy solo existe el tipo "zoom":
    {"tipo": "zoom", "inicio": 2, "duracion": 3, "zoom": 1.4, "x": 50, "y": 50, "entrada": 0.5, "salida": 0.5}
    Los tiempos son segundos desde el inicio del clip; entrada/salida 0 = de golpe.
    Lo que no sirve se descarta y los números se llevan a rangos válidos."""
    if not isinstance(lista, list):
        return []
    bloques = []
    for b in lista:
        if not isinstance(b, dict) or b.get("tipo") != "zoom":
            continue
        duracion = _numero(b, "duracion", 2.0, 0.2, 600)
        entrada = _numero(b, "entrada", 0.4, 0, duracion)
        salida = _numero(b, "salida", 0.4, 0, duracion)
        if entrada + salida > duracion:  # si no caben, se reparte la duración
            factor = duracion / (entrada + salida)
            entrada, salida = entrada * factor, salida * factor
        bloques.append({
            "tipo": "zoom",
            "inicio": round(_numero(b, "inicio", 0, 0, 36000), 2),
            "duracion": round(duracion, 2),
            "zoom": round(_numero(b, "zoom", 1.3, 1, 4), 3),
            "x": round(_numero(b, "x", 50, 0, 100), 2),
            "y": round(_numero(b, "y", 50, 0, 100), 2),
            "entrada": round(entrada, 2),
            "salida": round(salida, 2),
        })
    return bloques


def _filtro_zoom(efectos):
    """Fragmento de filtro de ffmpeg que aplica los bloques de zoom, o None si no hay ninguno.
    Cada bloque aporta (zoom - 1) multiplicado por una curva suave que sube de 0 a 1 en la entrada,
    se queda en 1 y baja a 0 en la salida. El video se duplica, la copia se agranda fotograma a fotograma
    y se pega desplazada para que el punto elegido (x, y) no se mueva."""
    bloques = normalizar_efectos(efectos)
    if not bloques:
        return None
    total, desp_x, desp_y = [], [], []
    for e in bloques:
        t0, d = e["inicio"], e["duracion"]
        a, b = max(e["entrada"], 0.001), max(e["salida"], 0.001)   # 0 = de golpe, sin dividir entre cero
        u = f"clip(min((t-{t0})/{a},({t0}+{d}-t)/{b}),0,1)"       # 0 fuera del tramo, 1 en el centro
        k = f"{e['zoom'] - 1:.4f}*({u}*{u}*(3-2*{u}))"             # (zoom - 1) con entrada y salida suaves
        total.append(k)
        desp_x.append(f"{e['x'] / 100:.4f}*{k}")
        desp_y.append(f"{e['y'] / 100:.4f}*{k}")
    z, zx, zy = "+".join(total), "+".join(desp_x), "+".join(desp_y)
    return (
        "split[za][zb];"
        f"[zb]scale=w='iw*(1+{z})':h='ih*(1+{z})':eval=frame[zz];"
        f"[za][zz]overlay=x='-W*({zx})':y='-H*({zy})':eval=frame"
    )


def normalizar_luces(lista):
    """Lista de bloques de luz de un clip (oscurecer, aclarar, contraste, color):
    {"inicio": 2, "duracion": 3, "brillo": -0.25, "contraste": 1, "saturacion": 1, "entrada": 0.4, "salida": 0.4}
    brillo: -1 a 1 (0 = igual; negativo oscurece, positivo aclara)
    contraste: 0 a 2 (1 = igual)
    saturacion: 0 a 3 (1 = igual; 0 = blanco y negro)
    Tiempos en segundos desde el inicio del clip; entrada/salida 0 = de golpe.
    Lo que no sirve se descarta y los números se llevan a rangos válidos."""
    if not isinstance(lista, list):
        return []
    bloques = []
    for b in lista:
        if not isinstance(b, dict):
            continue
        duracion = _numero(b, "duracion", 2.0, 0.2, 600)
        entrada = _numero(b, "entrada", 0.4, 0, duracion)
        salida = _numero(b, "salida", 0.4, 0, duracion)
        if entrada + salida > duracion:  # si no caben, se reparte la duración
            factor = duracion / (entrada + salida)
            entrada, salida = entrada * factor, salida * factor
        bloques.append({
            "inicio": round(_numero(b, "inicio", 0, 0, 36000), 2),
            "duracion": round(duracion, 2),
            "brillo": round(_numero(b, "brillo", 0, -1, 1), 3),
            "contraste": round(_numero(b, "contraste", 1, 0, 2), 3),
            "saturacion": round(_numero(b, "saturacion", 1, 0, 3), 3),
            "entrada": round(entrada, 2),
            "salida": round(salida, 2),
        })
    return bloques


def _filtro_luz(luces):
    """Fragmento de filtro de ffmpeg (eq) que aplica los bloques de luz, o None si no hay ninguno.
    Igual que el zoom: cada bloque aporta su cambio multiplicado por una curva suave (0 -> 1 -> 0)."""
    bloques = normalizar_luces(luces)
    if not bloques:
        return None
    brillo, contraste, saturacion = [], [], []
    for e in bloques:
        t0, d = e["inicio"], e["duracion"]
        a, b = max(e["entrada"], 0.001), max(e["salida"], 0.001)   # 0 = de golpe, sin dividir entre cero
        u = f"clip(min((t-{t0})/{a},({t0}+{d}-t)/{b}),0,1)"
        f = f"({u}*{u}*(3-2*{u}))"
        brillo.append(f"({e['brillo']:.4f}*{f})")
        contraste.append(f"({e['contraste'] - 1:.4f}*{f})")
        saturacion.append(f"({e['saturacion'] - 1:.4f}*{f})")
    b_expr, c_expr, s_expr = "+".join(brillo), "+".join(contraste), "+".join(saturacion)
    return f"eq=brightness='{b_expr}':contrast='1+{c_expr}':saturation='1+{s_expr}':eval=frame"


def formatear_tiempo(segundos):
    s = int(segundos)
    return f"{s // 60:02d}:{s % 60:02d}"


def a_segundos(valor):
    """Acepta 75, '75', '1:15' o '01:02:03' y devuelve segundos."""
    if isinstance(valor, (int, float)):
        return float(valor)
    segundos = 0.0
    for parte in str(valor).strip().split(":"):
        segundos = segundos * 60 + float(parte)
    return segundos


def _nombre_seguro(texto):
    texto = re.sub(r'[\\/*?:"<>|]', "", texto).strip()
    return texto[:50] or "clip"


def _normalizar(texto):
    return re.sub(r"[^\w]", "", texto.lower())


def _config_titulo(valor, texto_generado):
    """None/False -> sin título | True -> el título generado | 'texto' -> ese texto |
    dict -> estilo (con 'texto' opcional)."""
    if not valor:
        return None
    generado = "" if str(texto_generado).startswith("manual_") else texto_generado
    if valor is True:
        return {"texto": generado}
    if isinstance(valor, str):
        return {"texto": valor}
    if isinstance(valor, dict):
        cfg = dict(valor)
        cfg.setdefault("texto", generado)
        return cfg
    return None


def _resolucion_salida(ruta_video, formato):
    """Tamaño del video final, para dimensionar los subtítulos."""
    if formato in ("recorte", "borroso"):
        return 1080, 1920
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-of", "csv=p=0", ruta_video],
        capture_output=True, text=True,
    )
    try:
        ancho, alto = (int(x) for x in r.stdout.strip().split(",")[:2])
        return ancho, alto
    except ValueError:
        return 1920, 1080


def _preparar_fuentes(estilo_sub, titulo):
    """Copia las fuentes propias a la carpeta 'fuentes' y devuelve esa carpeta (o None).
    Si un archivo de fuente ya no existe, se avisa y se sigue: el texto usará otra fuente."""
    archivos = [a for a in ((estilo_sub or {}).get("archivo_fuente"),
                            (titulo or {}).get("archivo_fuente")) if a]
    if not archivos:
        return None
    os.makedirs("fuentes", exist_ok=True)
    for archivo in archivos:
        destino = os.path.join("fuentes", os.path.basename(archivo))
        if os.path.abspath(archivo) == os.path.abspath(destino):
            continue
        if os.path.isfile(archivo):
            # Se copia si no estaba o si cambió (por ejemplo, borraste una fuente y subiste otra con el mismo nombre)
            if not os.path.exists(destino) or os.path.getsize(destino) != os.path.getsize(archivo):
                shutil.copy2(archivo, destino)
        elif not os.path.exists(destino):
            print(f"[Cortador] No encuentro la fuente '{archivo}': el texto usará otra fuente.")
    return "fuentes"


def _palabras_del_tramo(palabras_abs, inicio, fin):
    """Palabras (con tiempo del video original) que caen dentro del clip, con tiempo relativo al clip."""
    salida = []
    for p in palabras_abs:
        if p["fin"] <= inicio or p["inicio"] >= fin:
            continue
        salida.append({
            "inicio": round(max(p["inicio"], inicio) - inicio, 2),
            "fin": round(min(p["fin"], fin) - inicio, 2),
            "texto": p["texto"],
        })
    return salida

class Cancelado(Exception):
    """La persona canceló la operación mientras se generaba el clip."""


def _borrar(ruta):
    try:
        os.remove(ruta)
    except OSError:
        pass


def _ruta_marca(marca):
    """Ruta segura de la imagen de la marca dentro de recursos/marcas, o None si no existe."""
    if not marca or not marca.get("archivo"):
        return None
    nombre = os.path.basename(marca["archivo"])
    ruta = os.path.join("recursos", "marcas", nombre)
    if os.path.isfile(ruta):
        return ruta
    print(f"[Cortador] No encuentro la marca de agua '{nombre}': el clip se hace sin marca.")
    return None


def _renderizar(ruta_video, inicio, fin, destino, formato, palabras=None, estilo_sub=None,
                n=0, titulo=None, cancelar=None, marca=None, recorte_manual=None, efectos=None, luces=None):
    """Corta un clip con ffmpeg, con subtítulos, título y/o marca de agua quemados
    (tiempos de las palabras relativos al clip).
    Escribe primero en un archivo temporal y solo si todo sale bien reemplaza el clip anterior:
    un fallo o una cancelación nunca dañan el clip que ya existe.
    marca: None o {"archivo", "x", "y", "escala", "opacidad"} (x e y en %, escala en % del ancho).
    cancelar: un threading.Event. Si se activa, se detiene ffmpeg y se lanza Cancelado."""
    vf = _filtro_formato(formato, recorte_manual)
    zoom = _filtro_zoom(efectos)   # solo mueve el video: subtítulos, título y marca quedan fijos
    if zoom:
        vf = f"{vf},{zoom}" if vf else zoom
    luz = _filtro_luz(luces)   # igual: solo cambia la imagen del video
    if luz:
        vf = f"{vf},{luz}" if vf else luz
    if palabras or titulo:
        os.makedirs("cache/subs", exist_ok=True)
        ancho, alto = _resolucion_salida(ruta_video, formato)
        ruta_ass = f"cache/subs/sub_{n:02d}.ass"   # ruta relativa con "/" para que ffmpeg no se confunda en Windows
        if crear_ass(palabras or [], ruta_ass, ancho, alto, estilo_sub, titulo, fin - inicio):
            filtro_ass = f"ass={ruta_ass}"
            carpeta_fuentes = _preparar_fuentes(estilo_sub, titulo)
            if carpeta_fuentes:
                filtro_ass += f":fontsdir={carpeta_fuentes}"
            vf = f"{vf},{filtro_ass}" if vf else filtro_ass

    ruta_marca = _ruta_marca(marca)

    temporal = os.path.splitext(destino)[0] + ".tmp.mp4"
    comando = ["ffmpeg", "-y", "-ss", f"{inicio:.3f}", "-i", ruta_video]
    if ruta_marca:
        comando += ["-i", ruta_marca]
    comando += ["-t", f"{fin - inicio:.3f}"]

    if ruta_marca:
        # Dos entradas: el video (0) y la imagen (1). La imagen se escala, se hace transparente y se superpone
        ancho_video, _ = _resolucion_salida(ruta_video, formato)
        ancho_marca = max(16, int(ancho_video * float(marca.get("escala", 18)) / 100))
        ancho_marca -= ancho_marca % 2
        opacidad = min(1.0, max(0.0, float(marca.get("opacidad", 0.8))))
        x, y = float(marca.get("x", 82)), float(marca.get("y", 12))
        base = f"[0:v]{vf}[base]" if vf else "[0:v]null[base]"
        grafo = (
            f"{base};"
            f"[1:v]format=rgba,scale={ancho_marca}:-2,colorchannelmixer=aa={opacidad:.3f}[wm];"
            f"[base][wm]overlay=x=W*{x:.2f}/100-w/2:y=H*{y:.2f}/100-h/2[salida]"
        )
        comando += ["-filter_complex", grafo, "-map", "[salida]", "-map", "0:a?"]
    elif vf:
        comando += ["-vf", vf]

    comando += ["-c:v", "libx264", "-preset", "fast", "-crf", "20",
                "-c:a", "aac", "-loglevel", "error", temporal]

    proc = subprocess.Popen(comando, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    while True:
        try:
            _, errores = proc.communicate(timeout=0.2)
            break
        except subprocess.TimeoutExpired:
            if cancelar is not None and cancelar.is_set():
                proc.kill()
                proc.communicate()
                _borrar(temporal)
                raise Cancelado()

    if cancelar is not None and cancelar.is_set():
        _borrar(temporal)
        raise Cancelado()
    if proc.returncode != 0:
        print(f"[Cortador] Error: {errores.decode(errors='ignore')}")
        _borrar(temporal)
        return False
    try:
        os.replace(temporal, destino)
    except OSError as e:
        print(f"[Cortador] No pude reemplazar {destino} ({e}). ¿Lo tienes abierto en un reproductor?")
        _borrar(temporal)
        return False
    return True


def _informe_cobertura(n, palabras, duracion):
    """Avisa de tramos largos sin subtítulos, para saber si falta voz por transcribir."""
    if not palabras:
        print(f"[Subtítulos] Clip {n}: 0 palabras detectadas")
        return
    huecos, previo = [], 0.0
    for p in palabras:
        if p["inicio"] - previo > 3.0:
            huecos.append((previo, p["inicio"]))
        previo = max(previo, p["fin"])
    if duracion - previo > 3.0:
        huecos.append((previo, duracion))
    texto = ", ".join(f"{a:.0f}s-{b:.0f}s" for a, b in huecos) or "ninguno"
    print(f"[Subtítulos] Clip {n}: {len(palabras)} palabras | tramos sin texto (más de 3 s): {texto}")


def _guardar_datos(ruta_json, datos):
    with open(ruta_json, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)

def _soltar_gpu() -> None:
    try:
        liberar_modelo()
    except Exception:
        pass


def cortar_clips(ruta_video, clips, carpeta_salida="salida", formato="borroso",
                 subtitulos=False, idioma=None, estilo_sub=None, margen=6.0,
                 titulo_en_video=None, marca_agua=None):
    """Corta cada clip. formato: original | recorte | borroso.
    margen: segundos de ventana de seguridad antes y después de cada clip (se transcriben una sola vez).
    titulo_en_video: None | True (título generado) | "texto" | {estilo...}"""
    os.makedirs(carpeta_salida, exist_ok=True)
    estilo_sub = estilo_para_clips_nuevos(estilo_sub)  # el clip guarda su estilo completo, no solo lo que cambiaste
    marca_cfg = marca_para_clips_nuevos(marca_agua)  # None = tu marca predeterminada; False = sin marca
    if subtitulos:
        from core.transcripcion import transcribir_palabras  # import tardío: carga Whisper solo si hace falta

    archivos = []
    for i, c in enumerate(clips, 1):
        esperar_si_pausado(None, _soltar_gpu)  # en pausa suelta la GPU; Whisper se recarga solo al seguir
        destino = os.path.join(carpeta_salida, f"{i:02d}_{_nombre_seguro(c['titulo'])}.mp4")
        palabras_abs, ventana, palabras_clip = [], None, None
        titulo_cfg = _config_titulo(titulo_en_video, c["titulo"])

        if subtitulos:
            v_ini = max(0.0, c["inicio"] - margen)
            v_fin = c["fin"] + margen
            relativas = transcribir_palabras(ruta_video, v_ini, v_fin, idioma)
            palabras_abs = [
                {"inicio": round(p["inicio"] + v_ini, 2), "fin": round(p["fin"] + v_ini, 2), "texto": p["texto"]}
                for p in relativas
            ]
            ventana = [round(v_ini, 3), round(v_fin, 3)]
            palabras_clip = _palabras_del_tramo(palabras_abs, c["inicio"], c["fin"])
            _informe_cobertura(i, palabras_clip, c["fin"] - c["inicio"])

        if c.get("ventana"):   # un clip puede traer su ventana (video ya cortado: [0, duración])
            ventana = [round(c["ventana"][0], 3), round(c["ventana"][1], 3)]

        if not _renderizar(ruta_video, c["inicio"], c["fin"], destino, formato,
                           palabras_clip, estilo_sub, i, titulo_cfg, marca=marca_cfg):
            continue

        _guardar_datos(os.path.splitext(destino)[0] + ".json", {
            "archivo": destino,
            "video": os.path.abspath(ruta_video),
            "inicio": round(c["inicio"], 3),
            "fin": round(c["fin"], 3),
            "ventana": ventana,              # rango con palabras disponibles (tiempos del video original)
            "titulo": c["titulo"],
            "titulo_video": titulo_cfg,      # título que se muestra dentro del video (o None)
            "marca_agua": marca_cfg,         # imagen de recursos/marcas y dónde va (o None)
            "razon": c.get("razon", ""),
            "puntaje": c.get("puntaje"),
            "tipo": c.get("tipo"),
            "formato": formato,
            "idioma": idioma,
            "estilo_sub": estilo_sub or {},
            "palabras": palabras_abs,        # tiempos del video original
        })
        archivos.append(destino)
    return archivos


def mostrar_palabras(ruta_json):
    """Imprime las palabras de un clip con su número. El * marca las que están dentro del clip."""
    with open(ruta_json, encoding="utf-8") as f:
        datos = json.load(f)
    for i, p in enumerate(datos.get("palabras", [])):
        dentro = "*" if datos["inicio"] <= p["inicio"] < datos["fin"] else " "
        print(f"{i:4d} {dentro} {p['inicio']:8.2f}s  {p['texto']}")


def regenerar_clip(ruta_json, correcciones=None, estilo_sub=None, inicio=None, fin=None,
                   mover_inicio=0.0, mover_fin=0.0, titulo_en_video=_SIN_CAMBIO, marca_agua=_SIN_CAMBIO,
                   recorte_manual=_SIN_CAMBIO, efectos=_SIN_CAMBIO, subtitulos=_SIN_CAMBIO,
                   luces=_SIN_CAMBIO, cancelar=None):
    """Vuelve a crear un clip desde el video original, sin transcribir de nuevo.
    correcciones: {12: "palabra correcta"} (por número) o {"palabra mala": "palabra buena"}.
    estilo_sub: solo lo que quieras cambiar, por ejemplo {"tamano": 48}.
    titulo_en_video: "texto nuevo", True (el generado), {estilo...} o False (quitarlo).
    Tiempos: inicio/fin (segundos del video original) o mover_inicio/mover_fin.
      mover_inicio=-1.5 empieza 1.5 s antes; mover_fin=+2 termina 2 s después.
    Con subtítulos solo se puede mover dentro de la ventana de seguridad del clip."""
    with open(ruta_json, encoding="utf-8") as f:
        datos = json.load(f)
    if "ventana" not in datos:
        print("[Cortador] Este clip se creó con una versión anterior. Vuelve a generarlo.")
        return False

    palabras = datos.get("palabras") or []
    for clave, nuevo in (correcciones or {}).items():
        if isinstance(clave, int):
            if 0 <= clave < len(palabras):
                palabras[clave]["texto"] = nuevo
        else:
            buscada = _normalizar(clave)
            for p in palabras:
                if _normalizar(p["texto"]) == buscada:
                    p["texto"] = nuevo

    if estilo_sub:
        datos["estilo_sub"] = {**datos.get("estilo_sub", {}), **estilo_sub}
    if titulo_en_video is not _SIN_CAMBIO:
        datos["titulo_video"] = _config_titulo(titulo_en_video, datos["titulo"])
    if marca_agua is not _SIN_CAMBIO:
        datos["marca_agua"] = normalizar_marca(marca_agua)  # False o vacío = quitarla
    if recorte_manual is not _SIN_CAMBIO:
        datos["recorte_manual"] = normalizar_recorte(recorte_manual)  # False o vacío = recorte centrado
        if datos["recorte_manual"]:
            datos["formato"] = "recorte"   # un recorte manual solo tiene sentido en formato "recorte"
    if efectos is not _SIN_CAMBIO:
        datos["efectos"] = normalizar_efectos(efectos)  # lista vacía = quitar todos los efectos
    if subtitulos is not _SIN_CAMBIO:
        datos["subtitulos"] = bool(subtitulos)  # False = sin subtítulos (las palabras se conservan)
    if luces is not _SIN_CAMBIO:
        datos["luces"] = normalizar_luces(luces)  # lista vacía = quitar toda la luz

    nuevo_inicio = inicio if inicio is not None else datos["inicio"] + mover_inicio
    nuevo_fin = fin if fin is not None else datos["fin"] + mover_fin
    if datos["ventana"] and palabras:
        v_ini, v_fin = datos["ventana"]
        if nuevo_inicio < v_ini or nuevo_fin > v_fin:
            print(f"[Cortador] Fuera de la ventana de seguridad ({v_ini:.1f}s a {v_fin:.1f}s): se ajusta al límite.")
            nuevo_inicio, nuevo_fin = max(nuevo_inicio, v_ini), min(nuevo_fin, v_fin)
    nuevo_inicio = max(0.0, nuevo_inicio)
    if nuevo_fin - nuevo_inicio < 1.0:
        print("[Cortador] El clip quedaría de menos de 1 segundo; no se cambia nada.")
        return False

    con_subtitulos = datos.get("subtitulos", True)   # los clips antiguos no tienen esta marca: llevan subtítulos
    palabras_clip = _palabras_del_tramo(palabras, nuevo_inicio, nuevo_fin) if palabras and con_subtitulos else None
    ok = _renderizar(datos["video"], nuevo_inicio, nuevo_fin, datos["archivo"], datos["formato"],
                     palabras_clip, datos.get("estilo_sub"), n=0, titulo=datos.get("titulo_video"),
                     marca=datos.get("marca_agua"), cancelar=cancelar,
                     recorte_manual=datos.get("recorte_manual"), efectos=datos.get("efectos"),
                     luces=datos.get("luces"))
    if ok:
        datos["inicio"], datos["fin"], datos["palabras"] = round(nuevo_inicio, 3), round(nuevo_fin, 3), palabras
        _guardar_datos(ruta_json, datos)
        print(f"[Cortador] Clip regenerado: {datos['archivo']} ({nuevo_inicio:.2f}s a {nuevo_fin:.2f}s)")
    return ok