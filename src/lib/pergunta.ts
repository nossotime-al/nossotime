/*
 * A Central pergunta à equipe e avisa antes do atraso (dono 23/12). Quem cria a pergunta e o aviso é o robô
 * (functions/pergunta-projeto.js); aqui ficam as contas puras da tela (src/telas/PerguntaProjeto.tsx).
 */
import type { Item, PerguntaProjeto } from './modelo'
import type { Leitura } from './plano'

const DIA = 864e5, FUSO = 3 * 3600e3
const ABERTO = (i: Item) => i.status !== 'resolvido' && i.status !== 'cancelado' && i.status !== 'rejeitado'

/** A etapa perguntada ainda está por fazer? (alguém pode ter concluído antes da resposta) */
const etapaAberta = (i: Item, p: PerguntaProjeto) => {
  if (!p.etapa) return true
  const e = i.etapas?.cartoes?.[p.etapa.c]?.etapas?.[p.etapa.e]
  return Boolean(e) && !e?.feito
}
/** Perguntas que esperam a minha resposta, da mais antiga para a mais nova. */
export const perguntasPara = (itens: Item[], uid: string) => itens.filter((i) => ABERTO(i) && i.pergunta?.para?.[uid] != null && !i.pergunta.resposta && etapaAberta(i, i.pergunta))
  .sort((a, b) => a.pergunta!.em - b.pergunta!.em)
/** Avisos antes do atraso que ainda não vi; some sozinho quando o projeto volta ao ritmo ou o prazo passa. */
export const previasPara = (itens: Item[], uid: string, ler: (i: Item) => Leitura, agora = Date.now()) => itens.filter((i) => ABERTO(i) && i.previa?.para === uid && !i.previa.vista && i.prazo > agora && (ler(i).atraso ?? 0) > 0)
  .sort((a, b) => b.previa!.atraso - a.previa!.atraso)

/** "Quando fica pronta?": a sexta desta semana (se ainda falta) e a da próxima, às 18h de Maceió. */
export function quandoFica(agora = Date.now()): { t: string; em: number }[] {
  const d = new Date(agora - FUSO), sem = d.getUTCDay()
  const sexta = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((5 - sem + 7) % 7), 18) + FUSO
  if (sem >= 1 && sem <= 4) return [{ t: 'Esta semana', em: sexta }, { t: 'Semana que vem', em: sexta + 7 * DIA }]
  return [{ t: 'Semana que vem', em: sem === 5 ? sexta + 7 * DIA : sexta }]
}
/** Dia do calendário (AAAA-MM-DD) às 18h de Maceió; NaN se não for data. */
export const diaAs18 = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 18) + FUSO : NaN }

const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
/** O que o chefe lê no projeto da Central sobre a última pergunta. */
export function resumoPergunta(p?: PerguntaProjeto): string {
  if (!p) return ''
  const sobre = p.etapa ? `se a etapa "${p.etapa.texto}" terminou` : 'se o projeto andou', r = p.resposta
  if (!r) return `O Nosso Time perguntou a ${Object.values(p.para ?? {}).map((n) => n.split(' ')[0]).join(', ')} em ${dia(p.em)} ${sobre}. Ainda sem resposta.`
  const quem = `${r.nome.split(' ')[0]} respondeu em ${dia(r.em)}`
  if (r.tipo === 'sim') return `${quem}: ${p.etapa ? `a etapa "${p.etapa.texto}" terminou` : 'o projeto andou'}.`
  if (r.tipo === 'nao') return `${quem}: ainda não. Previsão: ${r.para ? dia(r.para) : 'sem data'}.`
  return `${quem} que tem um problema: ${r.texto ?? ''}`
}
