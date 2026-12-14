import { pedirSenha } from '../telas/PedirSenha'
import { voltarPadrao, voltarPadraoSala } from './meuPainel'

/*
 * "Configurar ação padrão" pede a senha de 6 dígitos (dono 14/12: "hoje qualquer pessoa que clicar ali muda tudo").
 * É a mesma senha dos 3 apps (pins/{uid}); quem ainda não tem cria ali mesmo, digitando duas vezes.
 * As telas chamam só estas duas; voltarPadrao/voltarPadraoSala direto ficam proibidas pela trava (scripts/travas.mjs).
 */
export async function voltarPadraoComSenha() {
  if (await pedirSenha('Configurar ação padrão: o painel volta à tela padrão (ordem, tamanhos e blocos tirados). O que você adicionou continua.')) voltarPadrao()
}
export async function voltarPadraoSalaComSenha() {
  if (await pedirSenha('Configurar ação padrão da Sala: todos os espaços da Sala voltam ao padrão.')) voltarPadraoSala()
}
