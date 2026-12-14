import { pedirSenha } from '../telas/PedirSenha'
import { pedirAoServidor } from './pin'
import { INST } from './firebase'
import { perfilDoPainel } from './meuPainel'

/*
 * "Configurar ação padrão" pede a senha de 6 dígitos (dono 14/12: "hoje qualquer pessoa que clicar ali muda tudo").
 * Desde 14/12 ("Sim para o banco com senha") quem confere a senha E volta o painel ao padrão é o servidor
 * (função senhaSeis, functions/senha.js): o aparelho só manda a senha digitada. Quem ainda não tem senha cria ali mesmo.
 * As telas chamam só estas duas; voltarPadrao/voltarPadraoSala direto ficam proibidas pela trava (scripts/travas.mjs).
 */
export async function voltarPadraoComSenha() {
  await pedirSenha('Configurar ação padrão: o painel volta à tela padrão (ordem, tamanhos e blocos tirados). O que você adicionou continua.',
    (pin) => pedirAoServidor({ acao: 'padrao', pin, inst: INST, perfil: perfilDoPainel() }))
}
export async function voltarPadraoSalaComSenha() {
  await pedirSenha('Configurar ação padrão da Sala: todos os espaços da Sala voltam ao padrão.',
    (pin) => pedirAoServidor({ acao: 'padraoSala', pin }))
}
