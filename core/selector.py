from core.llm import pedir_json

REGLAS_COMUNES = """- El clip debe entenderse por sí solo, sin haber visto el resto del video.
- Debe empezar en una frase fuerte y completa (nunca con "y", "pero", "entonces" ni con un "eso" que se refiere a algo anterior) y terminar en una frase completa, de preferencia un remate, un chiste o una conclusión.
- Evita saludos, despedidas, pedir suscripciones o likes, patrocinios y tiempos muertos.
- "titulo": un gancho de máximo 8 palabras, como lo escribiría un creador de TikTok. No una descripción."""

PERFILES = {
    "general": {
        "descripcion": "Video con una o varias personas hablando, sin formato especial.",
        "duracion": (20, 60),
        "exigir": [],
        "reglas": (
            "- Estructura ideal: GANCHO (pregunta, afirmación polémica, historia o dato sorprendente) "
            "-> desarrollo -> REMATE o cierre.\n"
            "- Prefiere ideas completas con emoción, humor, conflicto o sorpresa."
        ),
    },
    "reaccion": {
        "descripcion": (
            "Un creador (youtuber, streamer o grupo) ve o escucha contenido ajeno -TikToks, videos, "
            "noticias, tráilers, música- y reacciona con emoción, burla, crítica o comentario. "
            "La reacción es lo central; el contenido ajeno se muestra para que se entienda a qué reacciona."
        ),
        "duracion": (30, 90),
        "exigir": ["incluye_contenido_original", "incluye_reaccion"],
        "reglas": (
            "- Un buen clip tiene tres partes en este orden: (1) PLANTEAMIENTO: el contenido original, "
            "lo que se cuenta o se muestra; (2) REACCIÓN: sorpresa, risa, indignación, burla o un "
            "comentario ingenioso del creador; (3) REMATE: un chiste, una conclusión o la frase más fuerte.\n"
            "- REGLA PRINCIPAL, UNIDAD COMPLETA: un clip es UN contenido ajeno (un TikTok o un video corto) "
            "ENTERO, desde su primera palabra hasta su final, más la reacción principal del creador justo "
            "después. Nunca empieces a mitad de un TikTok y nunca incluyas ni un trozo del TikTok siguiente. "
            "Si esta regla choca con otra sobre cómo empezar o terminar el clip, esta manda.\n"
            "- Cómo ubicar los límites: el TikTok empieza cuando el creador presenta o deja correr un contenido "
            "nuevo (cambio de tema, de voces o de estilo; frases como 'a ver este', 'siguiente', 'mira') y "
            "termina cuando ese contenido acaba. La reacción principal es el primer comentario fuerte del "
            "creador sobre él (risa, burla, opinión) y el clip termina cuando ese comentario acaba, antes de "
            "que empiece otro contenido ajeno.\n"
            "- Si el creador corta el TikTok en partes y reacciona después de cada parte, todas las partes del "
            "MISMO TikTok forman una sola unidad: el clip empieza en la primera parte y termina en la reacción "
            "principal después de la última. Nunca elijas una parte suelta si necesitas las anteriores para "
            "entenderla.\n"
            "- La duración no es rígida: el clip dura lo que haga falta para que se entienda completo. Si un "
            "TikTok con todas sus partes es demasiado largo, prefiere otro más corto antes que cortarlo por "
            "la mitad.\n"
            "- Es OBLIGATORIO que el clip incluya el contenido original Y la reacción juntos. Nunca elijas "
            "solo el contenido ajeno sin que el creador reaccione, ni solo comentarios sin que se entienda "
            "a qué reaccionan. Si el contenido original no se oye en la transcripción, el creador suele "
            "describirlo (\"mira, el tipo...\", \"dice que...\"): eso cuenta como contenido original.\n"
            "- Pistas del CONTENIDO ORIGINAL: una historia o narración en tercera persona, frases largas "
            "y seguidas con otro estilo (locución, guion), situaciones que se exponen sin opinión, "
            "diálogos de personas ajenas al creador.\n"
            "- Pistas de la REACCIÓN (en cualquier idioma): interjecciones (\"no puede ser\", \"¿qué?\", "
            "\"no way\", \"what?!\", \"oh my god\", \"bro\", \"haha\"), preguntas retóricas, opiniones en primera "
            "persona (\"yo creo\", \"I think\", \"that's crazy\"), burlas, comparaciones, comentarios dirigidos a "
            "la audiencia o al chat. Ojo: la transcripción a veces omite risas y gritos.\n"
            "- Los mejores clips: reacción intensa y auténtica, comentario muy gracioso, o un contraste "
            "fuerte entre lo absurdo del original y la reacción.\n"
            "- Evita: que el creador hable de otros temas (saludos, suscripciones, patrocinios), lectura "
            "del chat sin gracia, repeticiones, y clips que empiecen a mitad de un TikTok, que terminen antes "
            "de la reacción principal o que incluyan parte del TikTok siguiente."
        ),
        "ejemplo": (
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):\n"
            "[200] Ahora este: un señor construye un barco con botellas de plástico\n"
            "[208] dice que lleva tres meses juntando botellas y que va a cruzar el río con eso\n"
            "[221] Que no necesita motor, que con la corriente le alcanza, que ya lo calculó todo\n"
            "[234] Espera, espera, ¿con eso? ¿Y no se hunde?\n"
            "[238] No puede ser, o sea, ni siquiera le puso un remo. Jajaja\n"
            "[246] Bro, a ver, ¿y si se moja la mochila qué? Esto es lo más absurdo que he visto hoy\n"
            "[262] y lo mejor es que el tipo sigue convencido de que va a llegar\n"
            "[270] Siguiente video: una señora intenta cruzar una calle con una escalera\n"
            "Respuesta esperada:\n"
            '{"clips": [{"inicio": 200, "fin": 266, "titulo": "Cruza el río en un barco de botellas", '
            '"razon": "Planteamiento claro del barco, reacción de incredulidad y remate gracioso", '
            '"puntaje": 9, "incluye_contenido_original": true, "incluye_reaccion": true}]}'
        ),
    },
    "podcast": {
        "descripcion": (
            "Programa de conversación en audio o video, por episodios: entrevista (un anfitrión con uno o más "
            "invitados), conversación entre co-anfitriones, mesa redonda o panel moderado, o monólogo de un solo "
            "anfitrión. El formato puede mezclarse dentro del mismo episodio."
        ),
        "duracion": (30, 90),
        "exigir": ["incluye_pregunta_o_contexto"],
        "reglas": (
            "- El formato puede cambiar dentro del mismo episodio (monólogo de apertura y luego entrevista, por "
            "ejemplo): deduce por el contenido quién es el anfitrión y quién el invitado.\n"
            "- Según el formato, lo que más se presta a un clip: en una entrevista, la respuesta o anécdota del "
            "invitado, porque ahí está el contenido; en una conversación entre co-anfitriones o un panel, el "
            "intercambio con más chispa o un desacuerdo; en un monólogo, una idea completa con una opinión fuerte.\n"
            "- Estructura ideal: PREGUNTA o provocación -> respuesta, anécdota u opinión fuerte -> REMATE "
            "(frase memorable, chiste o conclusión).\n"
            "- Es OBLIGATORIO incluir la pregunta o el contexto mínimo que provoca el momento; sin eso, la "
            "respuesta no se entiende sola.\n"
            "- Pistas de la PREGUNTA: el anfitrión pregunta (\"¿cómo fue...?\", \"cuéntame...\", \"¿por qué...?\") "
            "o, en un panel, el moderador cede la palabra o plantea el tema.\n"
            "- Evita lo que depende de algo dicho antes (\"como te decía\", \"eso que mencionamos\") y los chistes "
            "internos o referencias que solo entienden los oyentes habituales del programa.\n"
            "- Prefiere anécdotas con inicio, nudo y desenlace, opiniones polémicas, confesiones, datos "
            "sorprendentes y desacuerdos entre los participantes.\n"
            "- Evita presentaciones del invitado, publicidad, saludos, despedidas, pedir calificaciones del "
            "programa y charla de relleno."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[310] ¿Y cómo fue que dejaste tu trabajo para dedicarte a esto?",
            "[316] Fue de la peor manera. Un lunes mi jefe me dice que mi puesto ya no existe",
            "[330] Yo llevaba ocho años ahí, tenía hasta mi taza con mi nombre",
            "[341] Salí con una caja en las manos y me senté en el carro sin saber a dónde ir",
            '[355] Llamé a mi mamá y le dije "me despidieron", y ella me dice: "por fin"',
            "[362] Resulta que todos sabían que yo era infeliz menos yo",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 310, "fin": 372, "titulo": "Todos sabían que era infeliz menos yo", '
            '"razon": "Pregunta clara, anécdota con giro y remate memorable", '
            '"puntaje": 9, "incluye_pregunta_o_contexto": true}]}',
        ]),
    },
    "stream": {
        "descripcion": (
            "Transmisión en vivo de un streamer (juegos, 'Just Chatting', 'IRL' o eventos), con chat, donaciones y "
            "suscripciones en directo y sin edición posterior. Lo central es la personalidad del streamer y su "
            "interacción con el chat. Si el streamer sobre todo ve y comenta contenido ajeno, es más bien 'reaccion'."
        ),
        "duracion": (20, 60),
        "exigir": ["se_entiende_sin_ver_la_pantalla"],
        "reglas": (
            "- En un directo no hay edición: hay mucho tiempo muerto, y los buenos momentos son picos de "
            "emoción: gritos, risas, sustos, jugadas épicas, fallos graciosos, frustración exagerada.\n"
            "- El chat es parte del espectáculo: sirven los momentos en que el streamer responde al chat, "
            "bromea con él o reacciona con gracia a una donación, una suscripción o una raid.\n"
            "- En 'Just Chatting' o 'IRL' el contenido es la conversación: busca anécdotas, opiniones fuertes "
            "y comentarios sobre noticias o polémicas del momento.\n"
            "- Estructura ideal: PREPARACIÓN (qué intenta hacer o qué pasa) -> MOMENTO CLAVE -> REACCIÓN del streamer.\n"
            "- Es OBLIGATORIO que se entienda qué ocurrió sin ver la pantalla: si el streamer no lo dice con "
            "palabras, el momento es débil. Fíate de lo que dice, no de lo que supones que pasa.\n"
            "- Pistas de un buen momento: exclamaciones, subida de tono, risa, palabras al chat "
            "(\"chat, miren\", \"no me lo creo\"), silencios cortos seguidos de un estallido.\n"
            "- Evita tiempos muertos, pantallas de carga, lectura de chat o de alertas sin gracia, agradecimientos "
            "repetidos por cada suscripción, silencios y charla técnica."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[1500] A ver, a ver, este salto lo hago a la primera",
            "[1506] Tres, dos, uno... no, no, no, NO",
            "[1511] ¡Me caí! ¡Me caí otra vez! ¡Es la décima vez!",
            '[1519] Chat, dejen de poner "skill issue", estoy sufriendo',
            "[1527] Ya, ya, me rindo... ¿qué? ¿Me llegaron cinco subs por esto? Los quiero",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 1500, "fin": 1532, "titulo": "Diez caídas seguidas y el chat se ríe", '
            '"razon": "Preparación clara, frustración creciente, reacción al chat y remate con la suscripción", '
            '"puntaje": 8, "se_entiende_sin_ver_la_pantalla": true}]}',
        ]),
    },
    "tutorial": {
        "descripcion": (
            "Video que enseña algo: un tutorial paso a paso (estilo 'sígueme') o una explicación de un concepto o idea. "
            "El objetivo es que quien lo ve aprenda y gane confianza para hacerlo por su cuenta."
        ),
        "duracion": (30, 90),
        "exigir": ["incluye_resultado_o_conclusion"],
        "reglas": (
            "- Un clip de tutorial enseña UNA sola cosa completa: un consejo, un truco o un paso con su porqué. "
            "No una lista de pasos ni media explicación.\n"
            "- Estructura ideal: PROBLEMA o pregunta (\"¿cómo...?\", \"el error más común es...\") -> EXPLICACIÓN "
            "en pocos pasos, diciendo para qué sirve cada uno -> RESULTADO o conclusión.\n"
            "- Es OBLIGATORIO que el clip llegue al resultado o a la conclusión: nunca termines en medio de un "
            "paso. Si el resultado solo se ve en pantalla, el creador debe nombrarlo.\n"
            "- Si el video explica un concepto en vez de pasos, el clip debe tener la idea central y un ejemplo, "
            "comparación o analogía que la haga entendible.\n"
            "- Prefiere explicaciones con un dato concreto, un ejemplo, un error común o un antes y después.\n"
            "- Pistas de un buen clip: \"el error más común\", \"el truco es\", \"lo que nadie te dice\", "
            "\"por eso\", \"así queda\".\n"
            "- Evita introducciones, \"antes de empezar\", requisitos previos, pedir suscripciones, pasos a medias "
            "y instrucciones que solo se entienden mirando la pantalla (\"haz clic aquí\")."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[90] El error más común al hacer pan en casa es abrir el horno para ver cómo va",
            "[98] Cada vez que lo abres se escapa el vapor, y sin vapor la corteza no se forma",
            "[110] Entonces lo que haces es poner una bandeja con agua caliente abajo antes de meter el pan",
            "[122] Y no lo abras en los primeros veinte minutos, aunque te mueras de ganas",
            "[131] Con eso la corteza queda crujiente y el pan sube el doble",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 90, "fin": 138, "titulo": "El error que arruina tu pan casero", '
            '"razon": "Un solo problema, el porqué, la solución concreta y el resultado", '
            '"puntaje": 8, "incluye_resultado_o_conclusion": true}]}',
        ]),
    },
    "gameplay": {
        "descripcion": (
            "Partida de un videojuego grabada con comentarios del jugador (estilo Let's Play): su experiencia "
            "subjetiva, con humor, ironía o crítica, más que una guía objetiva. Puede incluir su cámara. "
            "A diferencia de un directo, suele ser una experiencia más cuidada, donde el jugador ya conoce "
            "el juego lo suficiente para comentarlo bien."
        ),
        "duracion": (20, 60),
        "exigir": ["incluye_comentario_del_jugador"],
        "reglas": (
            "- Lo valioso es la experiencia y la personalidad del jugador, no la guía del juego: busca humor, "
            "ironía, críticas, frustración, sorpresa y comentarios ingeniosos. Una explicación objetiva de cómo "
            "avanzar en el juego NO es un buen clip.\n"
            "- Estructura ideal: PREPARACIÓN (el objetivo o el reto que enfrenta) -> MOMENTO CLAVE (victoria, "
            "derrota, fallo, susto, jugada increíble o giro) -> REACCIÓN del jugador.\n"
            "- Es OBLIGATORIO que el clip incluya el comentario del jugador: sin su voz y su opinión es solo "
            "una partida.\n"
            "- El clip debe entenderse sin conocer el juego: el jugador debe decir o dejar claro qué pasa.\n"
            "- La transcripción no recoge la acción en silencio: si el jugador calla, el momento puede perderse. "
            "Fíate de las exclamaciones y de los comentarios.\n"
            "- Pistas de un buen momento: exclamaciones, insultos cariñosos al juego, ironía (\"claro, "
            "perfecto, genial\"), narrar el plan y que salga mal, o comentarios dirigidos a la audiencia.\n"
            "- Evita silencios largos, explicaciones de menús o configuración, repeticiones del mismo intento "
            "sin gracia y charla técnica sobre el juego."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[800] Okay, el jefe tiene tres barras de vida y yo tengo una poción. Va a salir perfecto",
            "[808] Esquivo, esquivo, ataco... ¿por qué me pegó si estaba lejos?",
            "[815] ¡No puede ser! Estaba a un golpe, a UN golpe",
            "[822] Este juego me odia, lo juro, es personal",
            "[829] Y ahora que lo pienso, la poción la dejé en el otro nivel. Qué genio",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 800, "fin": 836, "titulo": "A un golpe del jefe y sin poción", '
            '"razon": "Plan optimista, derrota por poco, reacción exagerada y remate de autocrítica", '
            '"puntaje": 8, "incluye_comentario_del_jugador": true}]}',
        ]),
    },
    "comedia": {
        "descripcion": (
            "Comedia en vivo (stand-up) o monólogo humorístico donde el comediante se dirige directo al público "
            "con chistes, 'bits', anécdotas y observaciones."
        ),
        "duracion": (30, 90),
        "exigir": ["incluye_planteamiento", "incluye_remate"],
        "reglas": (
            "- Un chiste se compone de planteamiento (premisa y preparación) y remate (la sorpresa que rompe lo "
            "esperado y cambia el sentido del planteamiento), a veces con una extensión que añade otra risa. "
            "El clip DEBE incluir el planteamiento completo y el remate: nunca solo el remate.\n"
            "- Es OBLIGATORIO que el clip incluya ambos. Si el planteamiento queda antes del tramo elegido, "
            "mueve el inicio hacia atrás hasta donde empieza la premisa.\n"
            "- Un chiste de una línea (one-liner) trae planteamiento y remate juntos; una anécdota graciosa "
            "los reparte en inicio, giro y final, y suele llevar exageración.\n"
            "- Un 'bit' son varios chistes ligados sobre un mismo tema: elige el bit entero si cabe, y que el "
            "clip termine en su mayor remate.\n"
            "- La regla de tres (dos elementos normales y un tercero que rompe el patrón) es una estructura "
            "muy común de remate: si la ves, incluye los tres elementos.\n"
            "- Un 'callback' es una referencia a un chiste anterior: úsalo solo si el clip incluye el chiste "
            "original o se entiende por sí solo.\n"
            "- Las pausas son parte del timing: no cortes justo antes del remate ni justo después de la pausa. "
            "La transcripción no recoge las risas del público: una pausa o un cambio de tema suele marcar "
            "que ahí hubo remate.\n"
            "- Evita presentaciones del comediante, interacción con el público sin gracia y chistes que dependen "
            "de otros anteriores."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[45] Mi mamá me manda audios de cuatro minutos",
            '[52] Y todos empiezan igual: "hijo, no es nada urgente"',
            "[58] Y yo, que soy un ingenuo, los escucho",
            "[63] Primero la vecina, después el precio del pan, después un tío que no conozco",
            '[72] Minuto tres: "ah, por cierto, se incendió la cocina"',
            "[78] Mamá, ¡ESO era lo urgente! ¡Eso va primero!",
            '[84] "No quería preocuparte"... ¡me mandaste cuatro minutos de audio!',
            "Respuesta esperada:",
            '{"clips": [{"inicio": 45, "fin": 90, "titulo": "Los audios de mi mamá: nada urgente", '
            '"razon": "Premisa clara, escalada de detalles y remate que rompe la expectativa", '
            '"puntaje": 9, "incluye_planteamiento": true, "incluye_remate": true}]}',
        ]),
    },
    "discurso": {
        "descripcion": (
            "Discurso, charla, conferencia o 'pep talk' pensado para motivar o inspirar a la audiencia, "
            "normalmente con historias personales, enseñanzas y una invitación a actuar."
        ),
        "duracion": (30, 90),
        "exigir": ["incluye_idea_central"],
        "reglas": (
            "- Estructura ideal: HISTORIA o situación -> ENSEÑANZA o idea central -> FRASE memorable o llamado "
            "a la acción.\n"
            "- Las historias en primera persona, con un momento de quiebre o un fracaso superado, son el corazón "
            "del discurso: prefiere las que se entienden completas.\n"
            "- Es OBLIGATORIO que el clip incluya la idea central del orador, no solo la anécdota ni solo la "
            "frase final.\n"
            "- Un buen clip da algo concreto que hacer o pensar, no solo emoción: una idea clara, una frase "
            "citable o un cambio de perspectiva.\n"
            "- Pistas de un buen momento: reconoce una dificultad real, nombra valores compartidos, usa un "
            "\"nosotros\" o un \"tú\" que interpela a la audiencia, o cierra con un llamado a la acción.\n"
            "- Los discursos suelen cerrar volviendo a la imagen o frase con que abrieron: si el clip cabe "
            "completo, incluye esa vuelta; si no, elige un fragmento que no la necesite.\n"
            "- Evita agradecimientos, presentaciones del orador, chistes internos del evento y partes que "
            "dependen de lo dicho antes."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[400] Cuando tenía veinte años reprobé tres materias y mi papá no me habló en un mes",
            "[411] Me senté en la banca de la facultad convencido de que mi vida se había acabado",
            '[422] Y un conserje, el señor Raúl, me dice: "joven, el que se cae y se levanta es el que sabe el camino"',
            "[435] Yo no lo entendí entonces. Lo entendí años después",
            "[443] Fracasar no es lo contrario de avanzar, es parte de la ruta",
            "[450] Así que si hoy están cayéndose, no se detengan: ya están aprendiendo el camino",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 400, "fin": 458, "titulo": "Reprobé tres materias y esto me dijeron", '
            '"razon": "Historia personal, enseñanza clara y llamado final memorable", '
            '"puntaje": 9, "incluye_idea_central": true}]}',
        ]),
    },
    "storytime": {
        "descripcion": (
            "Alguien cuenta una historia propia o ajena (anécdota, 'storytime' o relato) con inicio, "
            "desarrollo y final."
        ),
        "duracion": (45, 120),
        "exigir": ["incluye_climax"],
        "reglas": (
            "- Estructura de una historia: EXPOSICIÓN (contexto y personajes) -> ACCIÓN ASCENDENTE (tensión "
            "creciente, complicaciones) -> CLÍMAX (el giro o el punto de mayor tensión, que puede ser una "
            "revelación o una decisión y no solo acción) -> ACCIÓN DESCENDENTE y DESENLACE (cómo termina).\n"
            "- Es OBLIGATORIO que el clip llegue al clímax y, de preferencia, al desenlace. Nunca termines "
            "antes del giro.\n"
            "- Empieza en el gancho: una frase que genere curiosidad, aunque haya que recortar contexto largo. "
            "Pero la exposición mínima (quién, dónde, qué quería) debe quedar para que el giro se entienda.\n"
            "- Pistas del clímax: \"y entonces\", \"de repente\", \"y ahí fue cuando\", \"no vas a creer lo que "
            "pasó\", un cambio brusco de tono o una revelación.\n"
            "- Termina en el desenlace o en el remate de la historia; si hay una frase final que cierra el "
            "círculo, inclúyela.\n"
            "- Evita historias que se cortan a la mitad, digresiones largas y aclaraciones que rompen el ritmo."
        ),
        "ejemplo": "\n".join([
            "EJEMPLO (inventado, solo para mostrar el formato; no copies sus datos):",
            "[30] Fui a la boda de mi primo, llego tarde y el salón estaba lleno",
            "[39] Me siento en una mesa, saludo a todos, como la entrada, bailo un rato",
            '[52] Y empiezo a notar que nadie me habla de mi primo, solo de "los novios", y yo no conocía a ninguno',
            "[63] Le pregunto a una señora: ¿usted de parte de quién viene?",
            '[69] Y me dice: "de la novia, ¿y tú?" y yo: "del novio... Esteban"',
            '[76] Y ella: "aquí el novio se llama Marcos"',
            "[82] Llevaba una hora en la boda equivocada. Mi primo se casaba en el salón de al lado",
            "[90] Salí corriendo y llegué justo para el brindis, con un plato de comida ajena en la mano",
            "Respuesta esperada:",
            '{"clips": [{"inicio": 30, "fin": 98, "titulo": "Una hora en la boda equivocada", '
            '"razon": "Exposición breve, tensión creciente, giro claro y desenlace gracioso", '
            '"puntaje": 9, "incluye_climax": true}]}',
        ]),
    },
}

DURACIONES = {
    "corto": (15, 30),
    "medio": (30, 60),
    "largo": (60, 120),
    "auto": (15, 120),
}


def resolver_duracion(duracion, perfil):
    """None -> la del perfil | 'corto'/'medio'/'largo'/'auto' | (min, max) en segundos."""
    if duracion is None:
        return PERFILES[perfil]["duracion"]
    if isinstance(duracion, str):
        clave = duracion.strip().lower()
        if clave not in DURACIONES:
            print(f"[Selector] La duración '{duracion}' no existe (opciones: {', '.join(DURACIONES)}). "
                  f"Uso la del perfil.")
            return PERFILES[perfil]["duracion"]
        return DURACIONES[clave]
    d_min, d_max = duracion
    return (float(d_min), float(d_max))

def _trozos(segmentos, duracion=600, solape=60):
    """Divide la transcripción en bloques de ~10 min con 1 min de solape."""
    if not segmentos:
        return []
    fin_total = segmentos[-1]["fin"]
    trozos, inicio = [], 0
    while inicio < fin_total:
        fin = inicio + duracion
        parte = [s for s in segmentos if inicio <= s["inicio"] < fin]
        if parte:
            trozos.append(parte)
        inicio = fin - solape
    return trozos


def detectar_tipo(segmentos):
    """Mini agente analista: mira tres muestras del video y decide de qué tipo es."""
    n = len(segmentos)
    if n == 0:
        return "general"
    puntos = [0, n // 2, max(0, n - 15)]
    muestra = "\n---\n".join(
        " ".join(s["texto"] for s in segmentos[p:p + 15]) for p in puntos
    )
    opciones = "\n".join(f'- "{k}": {v["descripcion"]}' for k, v in PERFILES.items())
    prompt = f"""Clasifica este video según su transcripción (tres fragmentos del inicio, medio y final).

Tipos posibles:
{opciones}

Responde SOLO con JSON: {{"tipo": "uno_de_los_tipos"}}

FRAGMENTOS:
{muestra}"""
    try:
        tipo = pedir_json(prompt).get("tipo", "general")
    except Exception:
        return "general"
    return tipo if tipo in PERFILES else "general"


def _prompt(parte, perfil, contexto, d_min, d_max, auto=False):
    p = PERFILES[perfil]
    texto = "\n".join(f"[{int(s['inicio'])}] {s['texto']}" for s in parte)
    extra_json = "".join(f', "{k}": true' for k in p["exigir"])
    extra_ctx = f"\nCONTEXTO DEL VIDEO (dado por el usuario): {contexto}\n" if contexto else ""
    ejemplo = f"\n{p['ejemplo']}\n" if p.get("ejemplo") else ""
    if auto:
        linea_duracion = (
            f"- Duración: la que necesite cada idea para entenderse completa, entre "
            f"{d_min:.0f} y {d_max:.0f} segundos. No rellenes ni cortes la idea a la mitad."
        )
    else:
        linea_duracion = f"- Duración ideal entre {d_min:.0f} y {d_max:.0f} segundos."
    return f"""Eres un editor experto en clips virales para TikTok, Reels y Shorts.
Tipo de video: {perfil} - {p["descripcion"]}
{extra_ctx}
Abajo está la transcripción. Cada línea empieza con el segundo en que se dice.
La transcripción mezcla todas las voces: tú debes deducir por el contenido quién habla y qué es qué.

Elige hasta 3 fragmentos que funcionen solos como clip, con estas reglas:
{linea_duracion}
- Si el momento clave es corto, márcalo igual: el sistema le añadirá el contexto necesario antes y después.
{p["reglas"]}
{REGLAS_COMUNES}
- Si no hay nada realmente bueno, devuelve una lista vacía. Es mejor pocos clips buenos que muchos regulares.
{ejemplo}
Puntaje de 1 a 10: 9-10 es excelente, 7-8 es bueno, menos de 7 no lo incluyas.
Escribe primero "razon" (por qué funciona) y después el puntaje.

Responde SOLO con JSON con esta forma:
{{"clips": [{{"inicio": 0, "fin": 0, "titulo": "...", "razon": "...", "puntaje": 1{extra_json}}}]}}
"inicio" y "fin" son segundos tomados de la transcripción.

TRANSCRIPCIÓN:
{texto}"""


def _ajustar(clip, segmentos):
    """Pega el inicio y el fin a los límites reales de las frases."""
    inicios = [s["inicio"] for s in segmentos]
    fines = [s["fin"] for s in segmentos]
    clip["inicio"] = min(inicios, key=lambda t: abs(t - clip["inicio"]))
    clip["fin"] = min(fines, key=lambda t: abs(t - clip["fin"]))
    return clip


def _es_verdadero(valor):
    return valor is True or str(valor).strip().lower() == "true"

def _leer_puntaje(c):
    """Lee el puntaje aunque el modelo escriba mal la clave (ej: 'punt,aje')."""
    for k, v in c.items():
        if str(k).replace(",", "").replace(" ", "").lower().startswith("punt"):
            try:
                return float(v)
            except (TypeError, ValueError):
                return 0.0
    return 0.0


def _expandir(clip, segmentos, d_min, d_max):
    """Si el clip es corto le suma contexto (60% antes, 40% después);
    si es largo lo recorta. Luego pega los bordes a los límites de las frases."""
    fin_video = segmentos[-1]["fin"]
    inicio, fin = clip["inicio"], clip["fin"]
    duracion = fin - inicio

    if duracion < d_min:
        faltan = d_min - duracion
        inicio_nuevo = inicio - faltan * 0.6
        fin_nuevo = fin + faltan * 0.4
        # Si nos pasamos del inicio o del final del video, compensamos del otro lado
        if inicio_nuevo < 0:
            fin_nuevo += -inicio_nuevo
            inicio_nuevo = 0
        if fin_nuevo > fin_video:
            inicio_nuevo = max(0, inicio_nuevo - (fin_nuevo - fin_video))
            fin_nuevo = fin_video
        inicio, fin = inicio_nuevo, fin_nuevo
    elif duracion > d_max:
        fin = inicio + d_max

    clip["inicio"], clip["fin"] = inicio, fin
    return _ajustar(clip, segmentos)

def elegir_momentos(segmentos, max_clips=5, tipo="auto", contexto="", duracion=None, debug=True):
    if tipo == "auto":
        tipo = detectar_tipo(segmentos)
    if tipo not in PERFILES:
        tipo = "general"

    d_min, d_max = resolver_duracion(duracion, tipo)
    auto = isinstance(duracion, str) and duracion.strip().lower() == "auto"
    p = PERFILES[tipo]
    print(f"[Selector] Tipo: {tipo} | duración: {d_min:.0f}-{d_max:.0f}s | {len(segmentos)} segmentos")
    candidatos = []

    for n, parte in enumerate(_trozos(segmentos), 1):
        try:
            respuesta = pedir_json(_prompt(parte, tipo, contexto, d_min, d_max, auto))
        except Exception as e:
            print(f"[Bloque {n}] Error: {e}")
            continue
        if debug:
            print(f"[Bloque {n}] Respuesta cruda: {respuesta}")

        lista = respuesta.get("clips", []) if isinstance(respuesta, dict) else respuesta
        for c in lista:
            try:
                faltan = [k for k in p["exigir"] if not _es_verdadero(c.get(k))]
                if faltan:
                    if debug:
                        print(f"   descartado (no cumple {faltan}): {c.get('titulo')}")
                    continue
                clip = {
                    "inicio": float(c["inicio"]),
                    "fin": float(c["fin"]),
                    "titulo": str(c.get("titulo", "")),
                    "razon": str(c.get("razon", "")),
                    "puntaje": _leer_puntaje(c),
                }
            except (KeyError, ValueError, TypeError, AttributeError):
                if debug:
                    print(f"   descartado (formato inválido): {c}")
                continue

            if clip["puntaje"] < 7:
                if debug:
                    print(f"   descartado (puntaje {clip['puntaje']} < 7): {clip['titulo']}")
                continue

            duracion_modelo = clip["fin"] - clip["inicio"]
            clip = _expandir(clip, segmentos, d_min, d_max)
            duracion_final = clip["fin"] - clip["inicio"]
            if debug and abs(duracion_final - duracion_modelo) > 1:
                print(f"   ajustado {duracion_modelo:.0f}s -> {duracion_final:.0f}s: {clip['titulo']}")

            if duracion_final < d_min * 0.7:
                if debug:
                    print(f"   descartado (quedó de {duracion_final:.0f}s): {clip['titulo']}")
                continue
            # Marca los que quedaron bajo la duración preferente, para la pantalla de aprobación
            clip["corto"] = duracion_final < d_min
            candidatos.append(clip)

    candidatos.sort(key=lambda c: c["puntaje"], reverse=True)
    elegidos = []
    for c in candidatos:
        if all(c["fin"] <= e["inicio"] or c["inicio"] >= e["fin"] for e in elegidos):
            elegidos.append(c)
    return sorted(elegidos[:max_clips], key=lambda c: c["inicio"])