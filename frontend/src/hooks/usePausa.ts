import { useCallback, useEffect, useState } from 'react'
import { estadoPausa, ponerPausa } from '../api'

/** Estado de la pausa del servidor. Se vuelve a consultar al volver a la pestaña, por si cambió. */
export function usePausa(habilitado: boolean) {
  const [enPausa, setEnPausa] = useState(false)
  const [ocupada, setOcupada] = useState(false)

  useEffect(() => {
    if (!habilitado) return
    const consultar = () => {
      estadoPausa()
        .then((r) => setEnPausa(r.en_pausa))
        .catch(() => {})
    }
    consultar()
    window.addEventListener('focus', consultar)
    return () => window.removeEventListener('focus', consultar)
  }, [habilitado])

  // Si falla, el error llega a quien la llama para mostrarlo
  const alternar = useCallback(async () => {
    setOcupada(true)
    try {
      const r = await ponerPausa(!enPausa)
      setEnPausa(r.en_pausa)
    } finally {
      setOcupada(false)
    }
  }, [enPausa])

  return { enPausa, ocupada, alternar }
}