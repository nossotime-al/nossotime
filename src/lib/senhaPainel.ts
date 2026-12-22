import { useEffect } from 'react'
import { auth } from './firebase'
import { pedirSenha } from '../telas/PedirSenha'

/*
 * Dono 22/12 (17h25): a senha de 6 dígitos é para ENTRAR no Banco e no "Adicionar ao painel". Lá dentro (e no painel),
 * pôr e tirar não pedem senha. O bloqueio volta sozinho só depois de 2 minutos sem uso (a pessoa pode estar configurando):
 * cada toque, tecla ou rolagem no Banco, no "Adicionar ao painel", na lixeira ou no painel em edição renova os 2 minutos.
 * Vale para todos os perfis que têm o Banco e o "Adicionar ao painel" (é o mesmo componente para todos).
 */
export const PARADO_MS = 2 * 60_000

/** Núcleo sem tela (testado pela trava): relógio e "quem está entrando" vêm de fora. */
export function janelaDoPainel(relogio: () => number, quem: () => string, parado = PARADO_MS) {
  let livre: { uid: string; ate: number } | null = null
  const aberto = () => Boolean(livre && quem() && livre.uid === quem() && relogio() < livre.ate)
  return {
    aberto,
    /** Uso dentro do Banco/painel: renova os 2 minutos, só se ainda estiver liberado (passou do tempo, fica bloqueado). */
    usou: () => { if (aberto()) livre!.ate = relogio() + parado },
    /** Senha certa: libera por 2 minutos a partir de agora. */
    liberar: () => { livre = { uid: quem(), ate: relogio() + parado } },
    bloquear: () => { livre = null },
  }
}

const janela = janelaDoPainel(() => Date.now(), () => auth.currentUser?.uid ?? '')

/** Entrar no Banco / "Adicionar ao painel", ou pôr e tirar lá dentro: só pede a senha se estiver bloqueado (2 min parado). */
export async function senhaDoPainel(motivo: string): Promise<boolean> {
  if (janela.aberto()) { janela.usou(); return true }
  const ok = await pedirSenha(motivo)
  if (ok) janela.liberar()
  return ok
}

/** Enquanto o Banco, o "Adicionar ao painel", a lixeira ou o painel em edição estão abertos, qualquer uso renova os 2 minutos. */
export function useUsoDoPainel(ativo = true) {
  useEffect(() => {
    if (!ativo) return
    const f = () => janela.usou()
    const ev = ['pointerdown', 'keydown', 'wheel', 'input', 'touchstart'] as const
    ev.forEach((e) => addEventListener(e, f, { capture: true, passive: true }))
    return () => ev.forEach((e) => removeEventListener(e, f, { capture: true }))
  }, [ativo])
}
