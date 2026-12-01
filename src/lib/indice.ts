/** Índice de Desempenho (Bloco 5), conforme a Especificação Matemática Oficial.
 *  Nota mensal 0–100 = entrega no prazo (50) + resolução total (30) + peso de volume por equipe (20).
 *  Nota trimestral = 0,50 × mês atual + 0,30 × mês -1 + 0,20 × mês -2 (ajustada se houver menos de 3 meses).
 *  Faixas: 85–100 Ótima · 70–84,9 Boa · 50–69,9 Média · abaixo de 50 Atenção. */

export type Dados = { total: number; noPrazo: number; comAtraso: number; pendentesVencidos: number; servidores: number }
export type MesFechado = { periodo: string; nota: number | null; resolvidosNoPrazo: number; pendentesVencidos: number }
export type Faixa = 'otima' | 'boa' | 'media' | 'atencao'

/** Carga média do órgão: média de (T / max(E,1)) entre as unidades com demanda. */
export function cargaMedia(unidades: Dados[]): number {
  const com = unidades.filter((u) => u.total > 0)
  if (!com.length) return 1
  return com.reduce((n, u) => n + u.total / Math.max(u.servidores, 1), 0) / com.length
}

/** Nota mensal (0–100). T = 0 devolve null (“Sem demanda no período”). */
export function notaMensal(d: Dados, cargaMedia_: number): number | null {
  if (d.total === 0) return null
  const entrega = (d.noPrazo / d.total) * 50
  const resolucao = ((d.noPrazo + 0.5 * d.comAtraso) / d.total) * 30
  const carga = d.total / Math.max(d.servidores, 1)
  const peso = Math.min(20, (carga / Math.max(cargaMedia_, 1)) * 15)
  return Math.min(100, entrega + resolucao + peso)
}

/** Nota trimestral: meses fechados do mais recente para o mais antigo (até 3). Pesos 0,50 / 0,30 / 0,20, reajustados se faltar mês. */
export function notaTrimestral(meses: MesFechado[]): number | null {
  const pesos = [0.5, 0.3, 0.2]
  const validos = [...meses].filter((m) => m.nota != null).sort((a, b) => (a.periodo < b.periodo ? 1 : -1)).slice(0, 3)
  if (!validos.length) return null
  const somaPesos = pesos.slice(0, validos.length).reduce((n, p) => n + p, 0)
  return validos.reduce((n, m, i) => n + (m.nota as number) * pesos[i], 0) / somaPesos
}

export function faixa(nota: number): Faixa {
  if (nota >= 85) return 'otima'
  if (nota >= 70) return 'boa'
  if (nota >= 50) return 'media'
  return 'atencao'
}

/** Ordem: nota trimestral; empate: mais resolvidos no prazo; depois menos pendentes vencidos. */
export function ranquear<T extends { nota: number; resolvidosNoPrazo: number; pendentesVencidos: number }>(itens: T[]): T[] {
  return [...itens].sort((a, b) => (b.nota - a.nota) || (b.resolvidosNoPrazo - a.resolvidosNoPrazo) || (a.pendentesVencidos - b.pendentesVencidos))
}

/** Fechamento de um mês (para a função agendada, que escreve com privilégio de administrador):
 *  devolve o registro que vai para instituicoes_extensoes/$inst/indices_mensais/$ano_mes/<unidade>. */
export function fecharMes(unidades: { id: string } & Dados, periodo: string, cargaMedia_: number) {
  const nota = notaMensal(unidades, cargaMedia_)
  return { periodo, nota, faixa: nota == null ? null : faixa(nota), resolvidosNoPrazo: unidades.noPrazo, pendentesVencidos: unidades.pendentesVencidos, total: unidades.total, fechado_em: Date.now() }
}
