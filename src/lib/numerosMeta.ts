import { useEffect, useMemo, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from './firebase'

/*
 * Metas para todos os assuntos dos Dados públicos (dono 23/12, "Pode fazer"). Antes só Educação, vacinas e Contas.
 * Cada linha diz onde o número já mora nas coletas (indicadores/{no}); lê só aquele número, nunca o quadro inteiro.
 * Só entra número que serve de meta: taxa, nota ou total de 12 meses fechados. Contagem do ano pela metade fica de fora,
 * porque zera em janeiro e a meta pareceria alcançada; Censo também, porque só muda a cada dez anos.
 */
export type NumeroMeta = {
  id: string; areas: string[] | null; grupo: string; fonte: string; painel: string; nome: string; curto: string
  /** 'un' = contagem, com o nome da coisa em coisa; 'R$' = reais; '' = nota ou índice */
  u: '%' | '' | 'un' | 'R$'; coisa?: [string, string]; casas: number; sentido: 'subir' | 'descer'
  /** caminho do número: um só, ou um para a cidade e outro para o estado (null = não vale para aquele governo) */
  no: string | [cidade: string | null, estado: string | null]
  /** conta feita sobre o que veio do banco; null = ainda sem dado */
  conta?: (v: unknown) => number | null
  /** passa de 100% de verdade (ocupação de presídio) */
  livre?: boolean
}
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
/** soma dos 12 últimos meses; menos de 12 meses lidos não vira número */
export const soma12 = (v: unknown) => { const l = (Array.isArray(v) ? v : []).slice(-12); return l.length === 12 && l.every((x) => num(x) != null) ? (l as number[]).reduce((s, x) => s + x, 0) : null }
const saldo12 = (v: unknown) => soma12((Array.isArray(v) ? v : []).map((m) => obj(m).saldo))
/** último ano fechado da série */
const anoFechado = (k: string) => (v: unknown) => num(obj((Array.isArray(v) ? v : []).filter((a) => obj(a).completo === true).pop())[k])
const parte = (a: string, b: string) => (v: unknown) => { const x = num(obj(v)[a]), t = num(obj(v)[b]); return x != null && t ? Math.round((x / t) * 1000) / 10 : null }
const daLista = (id: string) => (v: unknown) => num(obj((Array.isArray(v) ? v : []).find((i) => obj(i).id === id)).valor)
const seg = ['seguranca-publica'], san = ['saneamento', 'urbanismo'], trab = ['trabalho'], soc = ['assistencia-social']
const mortes: [string, string] = ['morte', 'mortes']

export const NUMEROS_META: NumeroMeta[] = [
  // Saúde
  { id: 'prenatal7', areas: ['saude'], grupo: 'Saúde', fonte: 'SINASC', painel: 'datasus2', nome: 'Mães com 7 ou mais consultas de pré-natal', curto: 'Pré-natal completo', u: '%', casas: 1, sentido: 'subir', no: 'sinasc/ultimo/prenatal7_pct' },
  { id: 'baixo_peso', areas: ['saude'], grupo: 'Saúde', fonte: 'SINASC', painel: 'datasus2', nome: 'Bebês que nascem com baixo peso', curto: 'Baixo peso ao nascer', u: '%', casas: 1, sentido: 'descer', no: 'sinasc/ultimo/baixo_peso_pct' },
  { id: 'prematuros', areas: ['saude'], grupo: 'Saúde', fonte: 'SINASC', painel: 'datasus2', nome: 'Bebês que nascem antes do tempo', curto: 'Prematuros', u: '%', casas: 1, sentido: 'descer', no: 'sinasc/ultimo/prematuros_pct' },
  { id: 'mamografias', areas: ['saude'], grupo: 'Saúde', fonte: 'SISCAN', painel: 'datasus2', nome: 'Mamografias feitas em 12 meses', curto: 'Mamografias', u: 'un', coisa: ['exame', 'exames'], casas: 0, sentido: 'subir', no: 'siscan/exames/mamografia/ultimos12' },
  { id: 'preventivos', areas: ['saude'], grupo: 'Saúde', fonte: 'SISCAN', painel: 'datasus2', nome: 'Preventivos do colo do útero em 12 meses', curto: 'Preventivos', u: 'un', coisa: ['exame', 'exames'], casas: 0, sentido: 'subir', no: 'siscan/exames/citologia/ultimos12' },
  // Educação
  { id: 'crianca_alfabetizada', areas: ['educacao'], grupo: 'Educação', fonte: 'INEP', painel: 'aprendizagem', nome: 'Crianças alfabetizadas no 2º ano', curto: 'Criança alfabetizada', u: '%', casas: 1, sentido: 'subir', no: 'educacao_aprendizagem/alfabetizacao/alfabetizados' },
  { id: 'saeb_5_portugues', areas: ['educacao'], grupo: 'Educação', fonte: 'SAEB', painel: 'aprendizagem', nome: 'SAEB do 5º ano em Português', curto: 'SAEB 5º Português', u: '', casas: 1, sentido: 'subir', no: 'educacao_aprendizagem/saeb/notas/5_LP' },
  { id: 'saeb_5_matematica', areas: ['educacao'], grupo: 'Educação', fonte: 'SAEB', painel: 'aprendizagem', nome: 'SAEB do 5º ano em Matemática', curto: 'SAEB 5º Matemática', u: '', casas: 1, sentido: 'subir', no: 'educacao_aprendizagem/saeb/notas/5_MT' },
  { id: 'enem_media', areas: ['educacao'], grupo: 'Educação', fonte: 'INEP', painel: 'enem', nome: 'Média do ENEM', curto: 'ENEM', u: '', casas: 1, sentido: 'subir', no: ['enem_escolas/cidade/media', 'enem_escolas/estado/media'] },
  // Assistência social
  { id: 'extrema_pobreza', areas: soc, grupo: 'Assistência social', fonte: 'CadÚnico', painel: 'assistencia', nome: 'Pessoas em extrema pobreza no CadÚnico', curto: 'Extrema pobreza', u: 'un', coisa: ['pessoa', 'pessoas'], casas: 0, sentido: 'descer', no: 'cadunico/ultimo', conta: (v) => (obj(v).medida === 'pessoas' ? num(obj(v).extrema_pobreza) : null) },
  { id: 'convivencia', areas: soc, grupo: 'Assistência social', fonte: 'SUAS', painel: 'convivencia', nome: 'Pessoas no serviço de convivência dos CRAS', curto: 'Serviço de convivência', u: 'un', coisa: ['pessoa', 'pessoas'], casas: 0, sentido: 'subir', no: 'convivencia_scfv/total' },
  // Segurança
  { id: 'mortes_violentas', areas: seg, grupo: 'Segurança', fonte: 'Sinesp', painel: 'seguranca', nome: 'Mortes violentas em 12 meses', curto: 'Mortes violentas', u: 'un', coisa: mortes, casas: 0, sentido: 'descer', no: 'seguranca_sinesp/ind/cvli', conta: soma12 },
  { id: 'feminicidios', areas: seg, grupo: 'Segurança', fonte: 'Sinesp', painel: 'seguranca', nome: 'Feminicídios em 12 meses', curto: 'Feminicídios', u: 'un', coisa: mortes, casas: 0, sentido: 'descer', no: 'seguranca_sinesp/ind/feminicidio', conta: soma12 },
  { id: 'roubo_veiculos', areas: seg, grupo: 'Segurança', fonte: 'Sinesp', painel: 'seguranca', nome: 'Roubos de veículos em 12 meses', curto: 'Roubo de veículos', u: 'un', coisa: ['roubo', 'roubos'], casas: 0, sentido: 'descer', no: [null, 'seguranca_sinesp/ind/roubo_veic'], conta: soma12 },
  { id: 'homicidios_taxa', areas: seg, grupo: 'Segurança', fonte: 'DATASUS', painel: 'homicidios', nome: 'Homicídios por 100 mil habitantes', curto: 'Taxa de homicídios', u: '', casas: 1, sentido: 'descer', no: 'homicidios/taxa' },
  { id: 'presidios_ocupacao', areas: seg, grupo: 'Segurança', fonte: 'SENAPPEN', painel: 'presidios', nome: 'Ocupação dos presídios', curto: 'Ocupação dos presídios', u: '%', casas: 1, sentido: 'descer', no: [null, 'presidios/ocupacao'], livre: true },
  // Mobilidade
  { id: 'transito_taxa', areas: ['transporte', 'seguranca-publica'], grupo: 'Mobilidade', fonte: 'DATASUS', painel: 'transito', nome: 'Mortes no trânsito por 100 mil habitantes', curto: 'Mortes no trânsito', u: '', casas: 1, sentido: 'descer', no: 'transito_obitos/taxa' },
  { id: 'rodovias_mortes', areas: ['transporte', 'seguranca-publica'], grupo: 'Mobilidade', fonte: 'PRF', painel: 'rodovias', nome: 'Mortes nas rodovias federais no último ano fechado', curto: 'Mortes nas BRs', u: 'un', coisa: mortes, casas: 0, sentido: 'descer', no: ['acidentes_prf/cidade/serie', 'acidentes_prf/estado/serie'], conta: anoFechado('mortos') },
  // Obras e cidade
  { id: 'obras_paradas', areas: null, grupo: 'Obras e cidade', fonte: 'Obrasgov', painel: 'obras', nome: 'Obras federais paradas', curto: 'Obras paradas', u: 'un', coisa: ['obra', 'obras'], casas: 0, sentido: 'descer', no: 'obras_federais/total/paradas' },
  { id: 'desmatamento', areas: ['gestao-ambiental', 'agricultura', 'urbanismo'], grupo: 'Obras e cidade', fonte: 'MapBiomas', painel: 'mapbiomas', nome: 'Área desmatada no ano', curto: 'Desmatamento', u: 'un', coisa: ['hectare', 'hectares'], casas: 0, sentido: 'descer', no: ['mapbiomas/cidade/desmatamento/total', 'mapbiomas/estado/desmatamento/total'] },
  // Habitação
  { id: 'casas_entregues', areas: ['urbanismo', 'assistencia-social'], grupo: 'Habitação', fonte: 'Minha Casa', painel: 'mcmv', nome: 'Casas entregues no Minha Casa, Minha Vida', curto: 'Casas entregues', u: 'un', coisa: ['casa', 'casas'], casas: 0, sentido: 'subir', no: 'mcmv/entregues' },
  // Saneamento
  { id: 'agua_rede', areas: san, grupo: 'Saneamento', fonte: 'SINISA', painel: 'aguaesgoto', nome: 'População com água da rede', curto: 'Água da rede', u: '%', casas: 1, sentido: 'subir', no: 'sinisa_agua_esgoto/agua_total' },
  { id: 'esgoto_rede', areas: san, grupo: 'Saneamento', fonte: 'SINISA', painel: 'aguaesgoto', nome: 'População com esgoto na rede', curto: 'Esgoto na rede', u: '%', casas: 1, sentido: 'subir', no: 'sinisa_agua_esgoto/esgoto_total' },
  { id: 'agua_perdida', areas: san, grupo: 'Saneamento', fonte: 'SINISA', painel: 'aguaesgoto', nome: 'Água tratada que se perde no caminho', curto: 'Perda de água', u: '%', casas: 1, sentido: 'descer', no: 'sinisa_agua_esgoto/perdas' },
  { id: 'agua_fora_padrao', areas: ['saneamento', 'saude'], grupo: 'Saneamento', fonte: 'Sisagua', painel: 'agua', nome: 'Amostras de água de beber fora do padrão', curto: 'Água fora do padrão', u: '%', casas: 1, sentido: 'descer', no: 'sisagua/fora_pct' },
  { id: 'coleta_lixo', areas: san, grupo: 'Saneamento', fonte: 'SINISA', painel: 'lixo', nome: 'População com coleta de lixo', curto: 'Coleta de lixo', u: '%', casas: 1, sentido: 'subir', no: 'sinisa_residuos/coleta_total' },
  { id: 'coleta_seletiva', areas: san, grupo: 'Saneamento', fonte: 'SINISA', painel: 'lixo', nome: 'População com coleta seletiva', curto: 'Coleta seletiva', u: '%', casas: 1, sentido: 'subir', no: 'sinisa_residuos/coleta_seletiva' },
  { id: 'praias_improprias', areas: ['saneamento', 'gestao-ambiental', 'saude'], grupo: 'Saneamento', fonte: 'IMA', painel: 'praias', nome: 'Pontos de praia impróprios para banho', curto: 'Praias impróprias', u: '%', casas: 1, sentido: 'descer', no: ['balneabilidade/cidade', 'balneabilidade/estado'], conta: parte('improprios', 'pontos') },
  // Economia
  { id: 'emprego_saldo', areas: trab, grupo: 'Economia', fonte: 'Caged', painel: 'emprego', nome: 'Vagas com carteira criadas em 12 meses', curto: 'Vagas criadas', u: 'un', coisa: ['vaga', 'vagas'], casas: 0, sentido: 'subir', no: 'emprego_caged/meses', conta: saldo12 },
  { id: 'desemprego', areas: trab, grupo: 'Economia', fonte: 'IBGE', painel: 'desemprego', nome: 'Desemprego do trimestre', curto: 'Desemprego', u: '%', casas: 1, sentido: 'descer', no: 'desemprego_pnad/taxa' },
  { id: 'abrir_empresa', areas: trab, grupo: 'Economia', fonte: 'Redesim', painel: 'abertura', nome: 'Tempo para abrir uma empresa', curto: 'Abrir empresa', u: 'un', coisa: ['hora', 'horas'], casas: 0, sentido: 'descer', no: ['tempo_abertura/cidade/total_h', 'tempo_abertura/estado/total_h'] },
  { id: 'empresas_ativas', areas: trab, grupo: 'Economia', fonte: 'Receita Federal', painel: 'empresascnpj', nome: 'Empresas ativas', curto: 'Empresas ativas', u: 'un', coisa: ['empresa', 'empresas'], casas: 0, sentido: 'subir', no: 'empresas_cnpj/ativas' },
  { id: 'turismo_cadastrados', areas: trab, grupo: 'Economia', fonte: 'Cadastur', painel: 'turismo', nome: 'Hotéis, agências e guias no Cadastur', curto: 'Cadastur', u: 'un', coisa: ['cadastro', 'cadastros'], casas: 0, sentido: 'subir', no: 'cadastur/total' },
  // Contas
  { id: 'cauc_pendencias', areas: null, grupo: 'Contas', fonte: 'Tesouro', painel: 'cauc', nome: 'Pendências no CAUC', curto: 'Pendências no CAUC', u: 'un', coisa: ['pendência', 'pendências'], casas: 0, sentido: 'descer', no: 'cauc/pendentes' },
  { id: 'arrecadacao_habitante', areas: null, grupo: 'Contas', fonte: 'Siconfi', painel: 'arrecadacao', nome: 'Arrecadação própria por habitante em 12 meses', curto: 'Arrecadação por habitante', u: 'R$', casas: 0, sentido: 'subir', no: 'arrecadacao_propria/por_habitante' },
  { id: 'divida_receita', areas: null, grupo: 'Contas', fonte: 'Siconfi', painel: 'contasmandato', nome: 'Dívida em relação à receita', curto: 'Dívida sobre a receita', u: '%', casas: 1, sentido: 'descer', no: 'contas_mandato/divida/pct_dcl_rcl', livre: true },
  { id: 'transparencia', areas: null, grupo: 'Contas', fonte: 'PNTP', painel: 'transparencia', nome: 'Índice de transparência do portal', curto: 'Transparência', u: '%', casas: 1, sentido: 'subir', no: ['transparencia_pntp/prefeitura/indice', 'transparencia_pntp/governo/indice'] },
  { id: 'ifgf', areas: null, grupo: 'Contas', fonte: 'Firjan', painel: 'ifgf', nome: 'Índice Firjan de gestão fiscal (0 a 1)', curto: 'Gestão fiscal', u: '', casas: 2, sentido: 'subir', no: ['ifgf/ifgf', null] },
]
/** Vigitel: só para a prefeitura da capital, que é quem a pesquisa entrevista. */
const FATORES_META: NumeroMeta[] = [['obesid_i', 'Adultos com obesidade', 'Obesidade'], ['hart', 'Adultos com pressão alta', 'Pressão alta'], ['fumante', 'Adultos que fumam', 'Fumantes']]
  .map(([k, nome, curto]) => ({ id: 'vigitel_' + k, areas: ['saude'], grupo: 'Saúde', fonte: 'Vigitel', painel: 'vigitel', nome, curto, u: '%' as const, casas: 1, sentido: 'descer' as const, no: ['vigitel/indicadores', null] as [string, null], conta: daLista(k) }))

/** O caminho do número para este governo (null = este número não é dele). */
export const caminhoDe = (n: NumeroMeta, governo: boolean) => (typeof n.no === 'string' ? n.no : n.no[governo ? 1 : 0])

const TODOS = [...NUMEROS_META, ...FATORES_META]
const valorDe = (n: NumeroMeta, bruto: unknown) => (n.conta ? n.conta(bruto) : num(bruto))
export type NumeroLido = NumeroMeta & { atual: number | null }
/** Os números deste governo com o valor de hoje. lidos = o que veio do banco em cada caminho. */
export const numerosDe = (governo: boolean, lidos: Record<string, unknown>): NumeroLido[] =>
  TODOS.flatMap((n) => { const c = caminhoDe(n, governo); return c ? [{ ...n, atual: valorDe(n, lidos[c]) }] : [] })

/** Onde estão, no banco, os números que podem virar meta. */
export const caminhosDosNumeros = (governo: boolean) => [...new Set(TODOS.map((n) => caminhoDe(n, governo)).filter((c): c is string => Boolean(c)))]
/** Lê das coletas só os números que podem virar meta. Vazio até saber se é cidade ou estado. */
export function useNumerosMeta(): NumeroLido[] {
  const [tipo, setTipo] = useState<string | null | undefined>(undefined)
  const [lidos, setLidos] = useState<Record<string, unknown>>({})
  const base = `instituicoes_extensoes/${INST}/indicadores`
  useEffect(() => onValue(ref(db, `${base}/lugar/tipo`), (s) => setTipo(s.val()), () => setTipo(null)), [base])
  const governo = tipo === 'estado'
  useEffect(() => {
    if (tipo === undefined) return
    const parar = caminhosDosNumeros(governo).map((c) => onValue(ref(db, `${base}/${c}`), (s) => setLidos((v) => ({ ...v, [c]: s.val() })), () => undefined))
    return () => parar.forEach((f) => f())
  }, [base, tipo, governo])
  return useMemo(() => (tipo === undefined ? [] : numerosDe(governo, lidos)), [tipo, governo, lidos])
}
