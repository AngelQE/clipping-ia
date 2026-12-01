"""Pausa global: con la pausa activa, el trabajo pesado se detiene en sus puntos de control
y la GPU queda libre. 'Seguir' lo reanuda."""
import threading

_corriendo = threading.Event()
_corriendo.set()  # activado = trabajando, desactivado = en pausa


def pausar() -> None:
    _corriendo.clear()


def seguir() -> None:
    _corriendo.set()


def hay_pausa() -> bool:
    return not _corriendo.is_set()


def esperar_si_pausado(cancelar=None, al_esperar=None) -> None:
    """Punto de control. Si hay pausa, se queda aquí hasta que pulses Seguir.
    cancelar: threading.Event opcional; si se activa, sale de la espera (el llamador decide qué hacer).
    al_esperar: función opcional que se llama UNA vez al empezar a esperar
                (sirve para avisar en pantalla o para soltar la GPU)."""
    avisado = False
    while not _corriendo.is_set():
        if cancelar is not None and cancelar.is_set():
            return
        if not avisado:
            avisado = True
            if al_esperar is not None:
                al_esperar()
        _corriendo.wait(0.5)