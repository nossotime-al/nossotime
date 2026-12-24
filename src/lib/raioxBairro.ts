/*
 * Raio-X do bairro e "Onde agir primeiro" (dono 24/12, Modelo A). Junta três dados oficiais que o robô já traz: mortes violentas
 * por bairro (SSP-AL), moradores e estrutura de cada bairro (Observatório da Cidade, Prefeitura). Aqui só se faz conta: nenhum
 * número é inventado, e o que não veio não aparece.
 */
export type MortesBairros = { mes_ref?: string; periodo_rotulo?: string; mes_rotulo?: string; bairros_cidades?: { chave: string; nome: string; bairros?: { chave: string; nome: string; mes: number; ano: number }[] }[] } | null | undefined
export type MoradoresBairros = { bairros?: { nome: string; chave: string; total: number }[]; fonte?: string } | null | undefined
export type ServicoId = 'saude' | 'assistencia' | 'escolas' | 'pracas'
export type EstruturaBairros = { bairros?: ({ nome: string; chave: string; projetos?: number; areninhas?: number } & Partial<Record<ServicoId, number>>)[] } | null | undefined

/** Na ordem em que o motivo é escolhido: saúde e assistência antes de praça. */
export const SERVICOS: { id: ServicoId; um: string; varios: string }[] = [
  { id: 'saude', um: 'unidade de saúde', varios: 'unidades de saúde' }, { id: 'assistencia', um: 'unidade de assistência', varios: 'unidades de assistência' },
  { id: 'escolas', um: 'escola pública', varios: 'escolas públicas' }, { id: 'pracas', um: 'praça', varios: 'praças' },
]
/** Bairro pequeno fica fora da ordem: uma morte a mais já mudaria tudo. */
export const MIN_MORADORES = 5000
/** "Bem acima" (mortes) e "bem menos" (serviço): uma vez e meia a média da cidade. */
export const BEM_ACIMA = 1.5

export type ServicoLido = { id: ServicoId; n: number; nome: string; /** moradores para cada um */ porUm: number | null; cidade: number; falta: boolean }
export type BairroLido = { chave: string; nome: string; moradores: number; mortes: number; /** quantas vezes a média da cidade, por morador */ vezes: number; servicos: ServicoLido[]; motivo: string; projetos: number }
export type RaioxBairros = { cidade: string; meses: number; periodo: string; bairros: BairroLido[]; primeiro: BairroLido[] }

const br = (n: number, casas = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas })
export const vezesTxt = (v: number) => (v >= 1.75 && v < 1.95 ? 'quase o dobro da média da cidade' : v >= 1.95 && v < 2.1 ? 'o dobro da média da cidade' : `${br(v, 1)} ${v < 2 ? 'vez' : 'vezes'} a média da cidade`)
export const mortesTxt = (n: number, meses: number) => `${br(n)} ${n === 1 ? 'morte violenta' : 'mortes violentas'} em ${meses} ${meses === 1 ? 'mês' : 'meses'}`

/** null quando falta um dos três dados. */
export function raioxBairros(m: MortesBairros, p: MoradoresBairros, e: EstruturaBairros): RaioxBairros | null {
  const c = m?.bairros_cidades?.find((x) => x.chave === 'maceio')
  const meses = Number(m?.mes_ref?.slice(5, 7))
  if (!c?.bairros?.length || !p?.bairros?.length || !e?.bairros?.length || !meses) return null
  const mortes = new Map(c.bairros.map((b) => [b.chave, b.ano])), tem = new Map(e.bairros.map((b) => [b.chave, b]))
  const lista = p.bairros.filter((b) => b.total > 0)
  const gente = lista.reduce((t, b) => t + b.total, 0), taxa = c.bairros.reduce((t, b) => t + b.ano, 0) / gente
  // planilha que não abriu na coleta não vira "nenhuma": o serviço sai da conta
  const servicos = SERVICOS.map((s) => ({ ...s, total: e.bairros!.reduce((t, b) => t + (b[s.id] ?? 0), 0) })).filter((s) => s.total > 0)
  const bairros = lista.map((b): BairroLido => {
    const x = tem.get(b.chave), n = mortes.get(b.chave) ?? 0
    const lidos = servicos.map((s): ServicoLido => {
      const q = x?.[s.id] ?? 0, cidade = Math.round(gente / s.total), porUm = q ? Math.round(b.total / q) : null
      return { id: s.id, n: q, nome: q === 1 ? s.um : s.varios, porUm, cidade, falta: porUm == null || porUm > BEM_ACIMA * cidade }
    })
    const vezes = taxa ? n / b.total / taxa : 0
    const f = lidos.find((s) => s.falta), nome = f && SERVICOS.find((s) => s.id === f.id)!
    const lacuna = !f || !nome ? '' : f.n ? ` Só uma ${nome.um} para cada ${br(f.porUm!)} moradores.` : ` Nenhuma ${nome.um} na lista da Prefeitura.`
    return { chave: b.chave, nome: b.nome, moradores: b.total, mortes: n, vezes, servicos: lidos, projetos: x?.projetos ?? 0, motivo: `${n ? `${mortesTxt(n, meses)}${n > 1 && b.total >= MIN_MORADORES ? `, ${vezesTxt(vezes)}` : ''}` : `Nenhuma ${mortesTxt(1, meses).slice(2)}`}.${lacuna}` }
  })
  // uma morte só não põe bairro na frente
  const primeiro = bairros.filter((b) => b.moradores >= MIN_MORADORES && b.mortes >= 2 && b.vezes >= BEM_ACIMA).sort((a, b) => b.mortes - a.mortes || b.vezes - a.vezes).slice(0, 5)
  return { cidade: c.nome, meses, periodo: m!.periodo_rotulo ?? '', bairros: bairros.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), primeiro }
}
