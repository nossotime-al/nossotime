/*
 * A senha de Minhas anotações (dono 27/12 22h51): "coloque senha em tela grande pra guardar a privacidade, sem senha e celular".
 * Computador e tablet pedem a senha de 6 dígitos ao entrar e voltam a pedir depois de 2 minutos sem uso, como o Banco e o painel.
 * Fechada, nem a tela nem o Timi leem as anotações. No celular abrem direto.
 */
import { auth } from './firebase'
import { dispositivoAgora, type Dispositivo } from './bloqueio'
import { janelaDoPainel } from './senhaPainel'
import { pedirSenha } from '../telas/PedirSenha'

/* A senha da tela grande. Celular abre direto; computador e tablet pedem a senha ao entrar e voltam a pedir após 2 minutos sem uso. */
const janela = janelaDoPainel(() => Date.now(), () => auth.currentUser?.uid ?? '')
/** Pede senha neste aparelho? (o núcleo, testado pela trava) */
export const pedeSenhaNo = (d: Dispositivo) => d !== 'celular'
/** As anotações podem aparecer agora (na tela e para o Timi responder)? */
export const anotacoesLivres = () => !pedeSenhaNo(dispositivoAgora()) || janela.aberto()
/** Abrir Minhas anotações: no celular direto; na tela grande só com a senha (se não estiver liberada). */
export async function destrancarAnotacoes(): Promise<boolean> {
  if (!pedeSenhaNo(dispositivoAgora())) return true
  if (janela.aberto()) { janela.usou(); return true }
  const ok = await pedirSenha('Abrir Minhas anotações.')
  if (ok) janela.liberar()
  return ok
}
export const usouAnotacoes = () => janela.usou()
export const trancarAnotacoes = () => janela.bloquear()
