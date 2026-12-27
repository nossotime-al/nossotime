import { useEffect, useState } from 'react'
import { useMeuPainel } from './meuPainel'
import { telaDeCelular } from './layoutInicio'

/* Bloqueio de tela (pedido do dono, 02/12): mexer nos blocos (arrastar, mudar altura, virar página
   deslizando) só onde a pessoa liberar. Padrão: celular e tablet travados, computador liberado.
   No celular o painel fica sempre na arrumação normal, uma coluna, bonito e responsivo. */
export type Dispositivo = 'celular' | 'tablet' | 'computador'
export const PADRAO_BLOQUEIO: Record<Dispositivo, boolean> = { celular: true, tablet: true, computador: false }

export function dispositivoAgora(): Dispositivo {
  const w = window.innerWidth
  // dono 26/12 22h38: deitar o celular não muda de aparelho. Continua celular, na Órbita
  if (telaDeCelular()) return 'celular'
  const toque = window.matchMedia?.('(pointer: coarse)').matches
  if (toque && w < 1280) return 'tablet'
  return 'computador'
}

export function useDispositivo(): Dispositivo {
  const [d, setD] = useState(dispositivoAgora)
  useEffect(() => { const f = () => setD(dispositivoAgora()); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  return d
}

/** true = neste aparelho não dá para mexer na arrumação da tela */
export function useTravado(): { travado: boolean; disp: Dispositivo } {
  const cfg = useMeuPainel()
  const disp = useDispositivo()
  // B3-20 (dono 06/12): no celular não existe opção de bloqueio; a tela do celular já é própria (sempre travada)
  return { travado: disp === 'celular' ? true : cfg.bloqueio?.[disp] ?? PADRAO_BLOQUEIO[disp], disp }
}
