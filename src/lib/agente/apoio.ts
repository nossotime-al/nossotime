import { ehPergunta } from './agenda'
import { base } from './ler'
import type { Entendido } from './regras'

/*
 * Quando o Timi passa a vez (dono 28/12: "quando o Timi não souber o que já foi treinado, automaticamente o Gemini, que já está ouvindo a
 * conversa, responde"). Primeiro sempre as regras, que são de graça e na hora. Vai para o apoio, no servidor, o que elas não entenderam, o termo
 * que elas só dizem onde fica (fraco) e a continuação de uma resposta que veio do apoio ("sim", "explica melhor").
 * Se o apoio não responder (sem internet, limite do mês), vale a resposta das regras, como antes.
 * O apoio só responde sobre o Nosso Time (dono 28/12 11h05); o resto ele recusa: functions/timi-memoria.js, NO_CONTEXTO.
 */
/** De onde veio a última fala do Timi: do apoio, e se terminou perguntando. '' = das regras. */
export type Vinha = '' | 'resposta' | 'pergunta'
export const vinhaDe = (texto: string): Vinha => (/\?\s*$/.test(texto) ? 'pergunta' : 'resposta')
/** O apoio mandou a pessoa procurar na tela: ele não enxerga os números. Quem tem é o Timi, que procura em todos os dados antes de mostrar essa
 *  resposta (dono 28/12 15h41: "mesmo com Gemini, estão errando"). A recusa vale: ele só recusa depois de ler a lista do que o app tem. */
export const SEM_O_DADO = 'Não achei esse dado entre os que o Nosso Time lê para você. Me diga o nome dele de outro jeito.'
export const desviou = (texto: string): boolean => !/^eu so respondo sobre o nosso time/.test(base(texto)) && /\b(?:dados publicos|pente.?fino)\b/.test(base(texto)) && /\b(?:menu|acess\w+|toque|abra|abrir|tela|consult\w+|pagina|opcao)\b/.test(base(texto))
/** O que procurar quando o apoio não respondeu: primeiro a pergunta como ele entendeu, depois como a pessoa disse. */
export const buscasDoApoio = (procurar: string | undefined, resposta: string, dito: string): string[] => {
  const p = (procurar ?? '').trim(), certa = !p ? '' : `${/\bpente.?fino\b|\bmetas?\b|\bdados publicos\b/.test(base(p)) ? '' : 'dados públicos: '}${p.replace(/\?*\s*$/, '?')}`
  return certa || desviou(resposta) ? [certa, dito].filter(Boolean) : []
}
const ERRADA = /\b(?:(?:ta|esta|foi|e|isso) (?:tudo )?errad[oa]|nao (?:e|foi|era) (?:isso|assim)|resposta errada|errou|voce se enganou|nao esta (?:certo|correto)|incorret[oa])\b/
/** "Está errado": o que ele tinha aprendido sai da memória e ele responde de novo. */
export const dizQueErrou = (dito: string) => ERRADA.test(base(dito)) && dito.length < 80
/** As regras responderam, mas quem deve responder é o apoio. */
export function passaAVez(r: Entendido, dito: string, vinha: Vinha): boolean {
  if (r.calma) return false
  if (vinha && dizQueErrou(dito)) return true
  if (r.fraco || r.duvida) return true
  if (!vinha || r.sei || r.j.formato === 'acao' || ehPergunta(dito)) return false
  // depois de uma pergunta do apoio, "com a Ana, às 15h" é a resposta dela, e não uma reunião nova; depois de uma resposta, só a fala solta continua nela
  return vinha === 'pergunta' || r.j.formato === 'resposta'
}
/** Pergunta de conceito ("o que é FUNDEB?", "qual a diferença entre..."): quem explica é o apoio, e não o quadro de números. */
export const pedeConceito = (dito: string) => /^(?:(?:oi|ola|timi|e|me|voce sabe)[ ,]+)*(?:o ?que (?:e|eh|sao|significa|quer dizer)|expli(?:ca|que)(?: o que (?:e|eh|sao))?|qual (?:e )?a diferenca|para que serve|pra que serve|defin\w+)\b(?!.*\b(?:meus?|minhas?|hoje|agora|numeros?|dados?|metas?|pente)\b)/.test(base(dito).trim())
