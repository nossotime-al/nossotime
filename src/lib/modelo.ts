/* Tipos e regras fixas do Nosso Time (Manual v17.2). Tudo determinístico, sem IA. */

export type Tipo = 'secretario' | 'gabinete' | 'assessoria' | 'setor'
export const TIPOS: { t: Tipo; nome: string }[] = [
  { t: 'secretario', nome: 'Secretário(a)' },
  { t: 'gabinete', nome: 'Equipe de Gabinete' },
  { t: 'assessoria', nome: 'Assessoria' },
  { t: 'setor', nome: 'Setor' },
]
export const nomeTipo = (t: Tipo) => TIPOS.find((x) => x.t === t)?.nome ?? t
export const ehNucleo = (t?: Tipo) => t === 'secretario' || t === 'gabinete' || t === 'assessoria'

export type Membro = {
  id: string; nome: string; tipo: Tipo; setor_id?: string; setor_nome?: string
  adm?: boolean; dono?: boolean; ativo: boolean; criado_em?: number; convite?: string
  /** Modo Prefeitura: chefe do Gabinete da prefeitura aparece como "Prefeito". */
  prefeito?: boolean
}

/** Assinatura: "Secretário - Claydon", "Secretário - Orlando - Assessor", "Secretário - Benevaldo - Equipe de Gabinete". */
/** Governo do Estado (modelo 2 no Time ADM): funciona como o Modo Prefeitura, mas o chefe maior é o "Governador". */
let ESTADO = (() => { try { return localStorage.getItem('nt-estado') === '1' } catch { return false } })()
export const ehEstado = () => ESTADO
export function definirEsfera(estado: boolean) { ESTADO = estado; try { localStorage.setItem('nt-estado', estado ? '1' : '') } catch { /* */ } }
export const chefeMaior = () => (ESTADO ? 'Governador' : 'Prefeito')
export const nomeGoverno = () => (ESTADO ? 'Governo' : 'Prefeitura')

export function assinatura(m: Pick<Membro, 'nome' | 'tipo' | 'setor_nome'> & { prefeito?: boolean }): string {
  const p = (m.nome || '').trim().split(/\s+/)[0] || m.nome
  if (m.prefeito) { const c = chefeMaior(); return m.tipo === 'secretario' ? `${c} - ${p}` : m.tipo === 'assessoria' ? `Gabinete do ${c} - ${p} - Assessor` : `Gabinete do ${c} - ${p}` }
  if (m.tipo === 'secretario') return `Secretário - ${p}`
  if (m.tipo === 'assessoria') return `Secretário - ${p} - Assessor`
  if (m.tipo === 'gabinete') return `Secretário - ${p} - Equipe de Gabinete`
  return `${m.setor_nome || 'Setor'} - ${p}`
}

export type Nivel = 'normal' | 'media' | 'urgente'
export const NIVEIS: { n: Nivel; nome: string }[] = [
  { n: 'normal', nome: 'Normal' }, { n: 'media', nome: 'Média' }, { n: 'urgente', nome: 'Urgente' },
]
export type Formato = 'simples' | 'monitoramento' | 'obra'
export type Status = 'aberto' | 'andamento' | 'resolvido' | 'rejeitado' | 'cancelado'

export type Participante = { nome: string; papel: 'destino' | 'apoio'; adicionado_por: string; em: number; aceito?: boolean; concluiu?: boolean; justificativa?: string }
export type Anexo = { url: string; nome: string; tipo: string }
export type Registro = {
  id?: string; uid: string; nome: string; em: number
  tipo: 'comentario' | 'progresso' | 'validacao' | 'parte' | 'fechamento' | 'rejeicao' | 'cobranca' | 'apoio' | 'reaberto'
    | 'cancelamento' | 'edicao' | 'repasse' | 'monitorar' | 'inicio' | 'recusa_apoio'
  texto?: string; pct?: number; anexos?: Anexo[]; pendente?: boolean; validado_por?: string
}

export type Item = {
  id: string
  tipo: 'comando' | 'chamado'
  nivel: Nivel
  formato: Formato
  titulo: string
  descricao?: string
  prazo: number
  criador: string
  criador_nome: string
  criador_assinatura: string
  criado_em: number
  atualizado_em?: number
  status: Status
  participantes?: Record<string, Participante>
  responsavel?: string
  responsavel_nome?: string
  progresso?: number
  local?: string
  registros?: Record<string, Registro>
  fechamento?: { uid: string; nome: string; em: number; texto: string; anexos?: Anexo[] }
  rejeicao?: { uid: string; nome: string; em: number; texto: string }
  ultima_cobranca?: number
  cancelamento?: { uid: string; nome: string; em: number; texto: string }
  /** Quero Monitorar: quem do Núcleo acompanha o item sem ter criado. */
  monitores?: Record<string, string>
  /** Iniciar: quando alguém começou a atender (cronômetro). */
  iniciado_em?: number; iniciado_por?: string; iniciado_nome?: string
}

/** Painel do chefe: o que é DELE (comandos e monitoramentos que ele cria ou acompanha), separado dos chamados da equipe. */
export const doChefe = (i: Item, uid?: string) => i.tipo === 'comando' || i.formato !== 'simples' || Boolean(uid && i.monitores?.[uid])
export const fechado = (i: Item) => i.status === 'resolvido' || i.status === 'rejeitado' || i.status === 'cancelado'
export const atrasado = (i: Item, agora = Date.now()) => !fechado(i) && i.prazo < agora
export const nomeFormato = (i: Pick<Item, 'formato' | 'tipo'>) =>
  i.formato === 'obra' ? 'Monitoramento de Obras' : i.formato === 'monitoramento' ? 'Monitoramento' : i.tipo === 'comando' ? 'Comando' : 'Chamado'

/**
 * Percentual do item (regra fixa):
 *  - com responsável nomeado: o último % validado pelo responsável;
 *  - sem responsável: partes concluídas ÷ número de pessoas no item;
 *  - simples: 0 aberto, 100 resolvido.
 */
export function percentual(i: Item): number {
  if (i.status === 'resolvido') return 100
  if (i.formato === 'simples') return 0
  if (i.responsavel) return Math.max(0, Math.min(100, i.progresso ?? 0))
  const ps = Object.values(i.participantes ?? {})
  if (!ps.length) return 0
  return Math.round((ps.filter((p) => p.concluiu).length / ps.length) * 100)
}

export type StatusConvidado = 'convidado' | 'pedido' | 'ciente' | 'aceito' | 'recusado' | 'participando'
export type Reuniao = {
  id: string; assunto: string; pauta?: string; quando: number; local?: string; link?: string
  criador: string; criador_nome: string; criador_tipo: Tipo; criada_em: number
  status: 'agendada' | 'ativa' | 'encerrada'
  participantes?: Record<string, { nome: string; status: StatusConvidado; justificativa?: string; em?: number }>
  ata?: { texto: string; link?: string; em: number; por: string }
}
/** Cartão vermelho = convocação do secretário (só Ciente). Amarelo = entre setores (Aceitar / Recusar). */
export const cartao = (r: Reuniao) => (r.criador_tipo === 'secretario' ? 'vermelho' : 'amarelo')

export type Convite = {
  hash: string; tipo: Tipo; setor_id?: string; nome_sugerido?: string; criado_por: string; criado_em: number; expira_em: number
  usado: boolean; revogado: boolean; usado_por?: string; usado_em?: number; master?: boolean; adm?: boolean
  /** Acesso junto ao Time Operação (timeoperacao.site). */
  op?: AcessoOp
  /** Módulos do Time Operação liberados junto (Inspeção, Abrir chamado, Resolver). */
  op_modulos?: ModulosOp
}
export type ModulosOp = { inspecao?: boolean; abrir?: boolean; resolver?: boolean }
export const MODULOS_OP: { m: keyof ModulosOp; ic: string; t: string }[] = [
  { m: 'inspecao', ic: '📝', t: 'Inspeção' }, { m: 'abrir', ic: '🛠️', t: 'Abrir chamado' }, { m: 'resolver', ic: '✅', t: 'Resolver chamados' },
]
export const nomeModulosOp = (x?: ModulosOp) => MODULOS_OP.filter((y) => x?.[y.m]).map((y) => y.t).join(' + ')
export type AcessoOp = 'chamados' | 'inspecao' | 'ambos'
export const ACESSOS_OP: { v: AcessoOp | ''; t: string }[] = [
  { v: '', t: 'Não' }, { v: 'chamados', t: 'Só Chamados' }, { v: 'inspecao', t: 'Só Inspeção' }, { v: 'ambos', t: 'Ambos (Chamados e Inspeção)' },
]
export type Setor = { id: string; nome: string; criado_por?: string; criado_em?: number }

/** Chave do setor = nome normalizado, para não duplicar ("Obras", "obras ", "OBRAS" são o mesmo). */
export function chaveSetor(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
}

export const par = (a: string, b: string) => [a, b].sort().join('_')

const FUSO = 'America/Maceio'
export const quando = (n?: number) => (n ? new Date(n).toLocaleString('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }) : '')
export const dia = (n?: number) => (n ? new Date(n).toLocaleDateString('pt-BR', { timeZone: FUSO }) : '')
export function falta(prazo: number, agora = Date.now()): string {
  const d = prazo - agora
  const abs = Math.abs(d)
  const h = Math.round(abs / 3600e3)
  const txt = h < 1 ? `${Math.max(1, Math.round(abs / 60e3))} min` : h < 48 ? `${h} h` : `${Math.round(h / 24)} dias`
  return d < 0 ? `atrasado há ${txt}` : `faltam ${txt}`
}
/** Para <input type="datetime-local"> no fuso de Maceió (UTC−3, sem horário de verão). */
export const paraCampo = (n: number) => new Date(n - 3 * 3600e3).toISOString().slice(0, 16)
export const doCampo = (s: string) => Date.parse(s + ':00-03:00')

/** Números vitais (regra fixa): em andamento, concluídas, urgentes abertos, % no prazo e atrasados. */
export function numeros(itens: Item[], agora = Date.now()) {
  const validos = itens.filter((i) => i.status !== 'cancelado')
  const abertos = validos.filter((i) => !fechado(i))
  const resolvidos = validos.filter((i) => i.status === 'resolvido')
  const atrasados = abertos.filter((i) => i.prazo < agora).length
  const noPrazo = resolvidos.filter((i) => (i.fechamento?.em ?? 0) <= i.prazo).length + (abertos.length - atrasados)
  const base = resolvidos.length + abertos.length
  return {
    andamento: abertos.length, concluidas: resolvidos.length, atrasados,
    urgentes: abertos.filter((i) => i.nivel === 'urgente').length,
    pct: base ? Math.round((noPrazo / base) * 100) : 100,
  }
}

/** Título do chefe: "Prefeito" no Modo Prefeitura, senão "Secretário". */
export const tituloChefe = (m?: { prefeito?: boolean }) => (m?.prefeito ? chefeMaior() : 'Secretário')
