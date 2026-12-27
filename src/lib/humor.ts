/*
 * A cara do Timi conforme a notícia (dono 27/12 1h23): "notificação ruim, cara de preocupado, notificação boa, expressão feliz e assim por
 * diante, conforme a interação daquele momento". Olha só o começo do aviso (o que aconteceu), nunca o nome do cartão, que a pessoa escreve.
 */
import type { Notificacao } from './notificacoes'

export type Humor = 'bom' | 'ruim' | 'neutro'
const sem = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const BOM = /^retorno da cobranca|^resolvid|^entrega\b|parabens|aprovad|aceit|confirm|reconhecida|liberado|alcancad|voltou para a media|voltaram para a media|tudo em dia|receita nova|ata pronta|^iniciado|melhor/
const RUIM = /cobranca|^urgente|rejeitad|cancelad|recusad|negad|atras|pendencia|impedida|sem prestacao|acima da media|abaixo d|passou d|paralisad|risco|piorou|caiu|cairam|falta |vence|restos a pagar/

export function humorDoAviso(n: Pick<Notificacao, 'titulo' | 'tipo' | 'prazo' | 'urgente' | 'item' | 'reuniao'>): Humor {
  if (n.prazo) return 'ruim'
  if (n.tipo === 'progresso' || n.tipo === 'concluido') return 'bom'
  const t = sem(String(n.titulo ?? '')), x = n.item || n.reuniao ? t.split(':')[0] : t
  return BOM.test(x) ? 'bom' : RUIM.test(x) || n.urgente ? 'ruim' : 'neutro'
}
/** Vários de uma vez: a notícia ruim aparece primeiro. */
export const humorDe = (l: Parameters<typeof humorDoAviso>[0][]): Humor => { const h = l.map(humorDoAviso); return h.includes('ruim') ? 'ruim' : h.includes('neutro') || !h.length ? 'neutro' : 'bom' }
/** O que ele acabou de responder: atraso e cobrança preocupam; "nada atrasado" e o que foi resolvido alegram. */
export function humorDaResposta(texto: string): Humor {
  const t = sem(texto)
  if (/^(?:nada (?:atrasad|urgente|esperando|vence)|ninguem esta atrasad|nenhuma cobranca|sim\.|sim,|resolvido em|.{0,30}nao tem nada atrasad)/.test(t)) return 'bom'
  return /\batrasad[oa]s?\b|\bcobrancas? espera|\bcobrou "/.test(t) ? 'ruim' : 'neutro'
}
