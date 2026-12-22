/*
 * Dono 22/12: o dado público abre na tela toda, sem a contagem das páginas. "Voltar" leva para a tela de onde a pessoa veio e,
 * se ela escolheu o dado na lista ("4 a 28"), a lista abre de novo, para escolher outro sem procurar o botão.
 */
let escolhida: number | null = null
let reabrir: number | null = null
export const escolheuNaLista = (faixa: number) => { escolhida = faixa }
export const vaiVoltar = () => { reabrir = escolhida; escolhida = null }
export const vaiSair = () => { reabrir = null; escolhida = null }
export const pegarListaParaReabrir = () => { const f = reabrir; reabrir = null; return f }
