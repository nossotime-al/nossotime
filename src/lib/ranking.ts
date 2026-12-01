/** Motor de ranking (Bloco 5). Regras: arquivo a cada 30 dias; ranking usa os últimos 3 meses arquivados;
 *  faixas Ótima / Boa / Média / Atenção (Atenção = ruim); o volume entra na conta para não comparar equipes de tamanhos muito diferentes.
 *  Os cortes e o peso do volume são CONFIGURAÇÃO (a confirmar com o dono). */

export type Faixa = 'otima' | 'boa' | 'media' | 'atencao'
export type ArquivoMes = { periodo: string; resolvidos: number; atrasados: number; total: number }

export const RANKING_CONFIG = {
  /** cortes do percentual de resolução (pontos de 0 a 100) — a confirmar */
  cortes: { otima: 90, boa: 75, media: 50 },
  /** volume de referência: abaixo dele, a taxa é reduzida pela pouca demanda (evita nota alta por poucos itens) */
  volumeReferencia: 30,
  /** meses arquivados usados no cálculo */
  meses: 3,
}

/** Soma os últimos `meses` arquivos (do mais recente) e calcula a pontuação de uma entidade. */
export function pontuar(arquivos: ArquivoMes[], config = RANKING_CONFIG) {
  const ult = [...arquivos].sort((a, b) => (a.periodo < b.periodo ? 1 : -1)).slice(0, config.meses)
  const total = ult.reduce((n, a) => n + a.total, 0)
  const resolvidos = ult.reduce((n, a) => n + a.resolvidos, 0)
  const atrasados = ult.reduce((n, a) => n + a.atrasados, 0)
  const taxa = total ? (resolvidos / total) * 100 : 0
  // peso do volume: quem tem pouca demanda não sobe para Ótima só por ter poucos itens
  const peso = Math.min(1, total / config.volumeReferencia)
  const pontos = Math.round(taxa * peso)
  return { total, resolvidos, atrasados, pontos, faixa: faixaDe(pontos, config) }
}

export function faixaDe(pontos: number, config = RANKING_CONFIG): Faixa {
  if (pontos >= config.cortes.otima) return 'otima'
  if (pontos >= config.cortes.boa) return 'boa'
  if (pontos >= config.cortes.media) return 'media'
  return 'atencao'
}

/** Ordena do melhor para o pior: faixa, depois pontos, depois volume. */
export function ranquear<T extends { pontos: number; total: number; faixa: Faixa }>(itens: T[]) {
  const ordem: Record<Faixa, number> = { otima: 0, boa: 1, media: 2, atencao: 3 }
  return [...itens].sort((a, b) => (ordem[a.faixa] - ordem[b.faixa]) || b.pontos - a.pontos || b.total - a.total)
}
