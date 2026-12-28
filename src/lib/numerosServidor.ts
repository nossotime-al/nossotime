/*
 * O que o servidor precisa saber ler dos Dados públicos e do aplicativo para acompanhar o índice de cada meta (dono 28/12). São as mesmas
 * contas da tela: node scripts/gerar-numeros-servidor.mjs junta tudo em functions/numeros-meta.gerado.js, e a trava confere que está em dia.
 */
export { caminhosDosNumeros, numerosDe } from './numerosMeta'
export { numerosDoApp } from './metaCentral'
export { indicadoresDeMeta } from '../telas/Metas'
