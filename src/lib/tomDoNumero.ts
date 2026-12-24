/*
 * A cor de um número (dono 24/12 9h20: "todos os números que tiver ruim, seja nos dados públicos, na central, no pente fino... tem que
 * aparecer ruim, com a cor, não com cor branca"). Uma regra só para o app inteiro, na ordem:
 *  1. o que a leitura do dado já concluiu (abaixo da meta, acima do limite);
 *  2. o parâmetro oficial, para os números mais conhecidos;
 *  3. a comparação com os outros estados ou capitais;
 *  4. palavras que já dizem que é problema (pendências, atrasados, vencidos, paralisadas), quando não é zero;
 *  5. o rumo: piorou desde a última vez.
 * Número que só informa (142 escolas, 957 mil habitantes) não é bom nem ruim e fica na cor do texto. Sem imports de execução: a trava roda direto.
 */
import type { Curta, NumeroLido } from './leituraDado'

export type Tom = '' | 'ruim' | 'atencao' | 'bom'
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const primeiro = (t: string) => { const m = t.match(/-?\d[\d.]*(?:,\d+)?/); return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null }
const cor = (t?: Curta['tom'] | NumeroLido['situacao']): Tom => (t && t !== 'neutro' ? t : '')

/** [nome, bom a partir de, ruim abaixo de]; com "cai", o contrário: [nome, bom até, ruim acima de]. */
const OFICIAIS: { nome: RegExp; pct?: boolean; bom: number; ruim: number; cai?: true }[] = [
  // metas do IDEB (PNE)
  { nome: /ideb.*(iniciais|1.? ao 5)/, bom: 6, ruim: 5.5 }, { nome: /ideb.*(finais|6.? ao 9)/, bom: 5.5, ruim: 5 }, { nome: /ideb.*medio/, bom: 5.2, ruim: 4.7 },
  // Programa Nacional de Imunizações: 90% nas duas primeiras, 95% nas outras
  { nome: /^(bcg|rotavirus)\b/, pct: true, bom: 90, ruim: 80 }, { nome: /^(penta(valente)?|poliomielite|polio|pneumococica|meningococica|triplice viral|hepatite [ab]|febre amarela|varicela)\b/, pct: true, bom: 95, ruim: 80 },
  // Constituição e Fundeb: 25% em ensino, 70% para os profissionais da educação
  { nome: /(aplicad|minimo|gasto).*(ensino|educacao)/, pct: true, bom: 25, ruim: 25 }, { nome: /fundeb.*(profissionais|salario|remuneracao)/, pct: true, bom: 70, ruim: 70 },
  // Marco Legal do Saneamento: 99% com água, 90% com esgoto, perda de água até 25%
  { nome: /perda.*agua|agua.*perd/, pct: true, bom: 25, ruim: 40, cai: true }, { nome: /(populacao|atendid|cobertura|com ).*esgoto|esgoto.*(coletad|tratad|atendid)/, pct: true, bom: 90, ruim: 60 }, { nome: /(populacao|atendid|cobertura|com ).*agua (encanada|tratada)|agua.*(atendid|cobertura)/, pct: true, bom: 99, ruim: 85 },
  { nome: /(vagas|lotacao|ocupacao).*(presidi|prisiona)|ocupadas nos presidios/, pct: true, bom: 100, ruim: 100, cai: true },
]
const PROBLEMA = /\b(pendencias?|pendentes?|atrasad[oa]s?|vencid[oa]s?|paralisad[oa]s?|parad[oa]s|irregular(es|idades?)?|inadimplentes?|inadimplencia|nao cumprid[oa]s?|reprovad[oa]s? nas contas)\b/

export function tomDoNumero(n: { nome: string; valor: string; escrito?: Tom; lido?: Pick<NumeroLido, 'situacao' | 'compara' | 'curta'> | null }): Tom {
  const { lido } = n, v = primeiro(n.valor), nome = semAcento(n.nome)
  const jaLido = cor(lido?.situacao) || n.escrito
  if (jaLido) return jaLido
  if (v != null) {
    const o = OFICIAIS.find((x) => x.nome.test(nome) && (!x.pct || n.valor.includes('%')) && (x.pct || v <= 10))
    if (o) return o.cai ? (v <= o.bom ? 'bom' : v > o.ruim ? 'ruim' : 'atencao') : v >= o.bom ? 'bom' : v < o.ruim ? 'ruim' : 'atencao'
  }
  const comparado = cor(lido?.compara?.tom)
  if (comparado) return comparado
  if (v != null && v > 0 && PROBLEMA.test(nome)) return 'ruim'
  return cor(lido?.curta?.tom)
}
/** Comandos no prazo: 90% ou mais é bom; menos de 70% é ruim. */
export const tomDoPrazo = (pct: number): Exclude<Tom, ''> => (pct >= 90 ? 'bom' : pct >= 70 ? 'atencao' : 'ruim')
