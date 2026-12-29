/* Tipos e regras fixas do Nosso Time (Manual v17.2). Tudo determinístico, sem IA. */
import type { RepetirItem } from './repeticao'
import { contaEtapas, type Etapas } from './etapas'
import type { Sugestao } from './analiseMeta'
import type { Proxima } from './etapaTime'
import type { PedidoEtapas } from './pedirEtapas'
import type { PedidoPrazo } from './maisPrazo'
import type { ApresReuniaoG } from './apresReuniao'
import type { IndiceDoProjeto } from './indiceMeta'
import type { Gasto } from './financeiro'

/*
 * Perfis (regra do dono, 30/11/2026):
 *  - Gabinete do Prefeito (órgão fixo de toda prefeitura): Prefeito, Vice-prefeito e Gabinete do Prefeito.
 *    No modelo Governo: Governador, Vice-governador e Gabinete do Governador.
 *  - Secretarias (30/11, 01:13): Secretário, Gabinete do Secretário ('gabinete') e Servidor ('setor').
 *  'assessoria' continua valendo para quem já entrou antes, mas não é mais oferecida.
 */
export type Tipo = 'secretario' | 'gabinete' | 'assessoria' | 'setor' | 'prefeito' | 'vice_prefeito' | 'gabinete_prefeito'
export const TIPOS: { t: Tipo; nome: string }[] = [
  { t: 'secretario', nome: 'Secretário(a)' },
  { t: 'gabinete', nome: 'Gabinete do Secretário' },
  { t: 'assessoria', nome: 'Assessoria' },
  { t: 'setor', nome: 'Servidor(a)' },
]
/** Perfis fixos do Gabinete do Prefeito e das secretarias. */
export const PERFIS_GABINETE: Tipo[] = ['prefeito', 'vice_prefeito', 'gabinete_prefeito']
export const PERFIS_SECRETARIA: Tipo[] = ['secretario', 'gabinete', 'setor']
export const ehGabinetePrefeito = (t?: Tipo) => t === 'prefeito' || t === 'vice_prefeito' || t === 'gabinete_prefeito'
export const nomeTipo = (t: Tipo) => {
  const c = chefeMaior()
  if (t === 'prefeito') return `${c}(a)`
  if (t === 'vice_prefeito') return `Vice-${c.toLowerCase()}(a)`
  if (t === 'gabinete_prefeito') return `Gabinete do ${c}`
  return TIPOS.find((x) => x.t === t)?.nome ?? t
}
export const ehNucleo = (t?: Tipo) => t === 'secretario' || t === 'gabinete' || t === 'assessoria' || ehGabinetePrefeito(t)
/** Lembrete (dono 14/12): todo perfil cria o seu, inclusive Servidor(a) e os gabinetes. É pessoal: só quem criou vê. */
export const podeLembrete = (t?: Tipo) => ehNucleo(t) || t === 'setor'
/** Chefe que vê tudo do próprio órgão: Secretário, Prefeito e Vice. */
/** Topo da estrutura: Prefeito/Governador, Vices e o Gabinete deles (também o perfil antigo com a marca "prefeito"). */
export const ehTopo = (m: Pick<Membro, 'tipo'> & { prefeito?: boolean }) => ehGabinetePrefeito(m.tipo) || Boolean(m.prefeito)
/**
 * Super secretaria (dono, 08/12): a secretaria marcada no Time ADM como de governança/coordenação
 * (instituicoes/{inst}/config/governanca_org) tem os mesmos poderes do Governador/Prefeito. Vale para o Secretário e o
 * Gabinete do Secretário dela; o App liga com definirGovernanca quando a pessoa logada é uma delas.
 */
let GOVERNANCA = false
export const ehGovernanca = () => GOVERNANCA
export function definirGovernanca(sim: boolean) { GOVERNANCA = sim }
export const perfilGovernanca = (t?: Tipo) => t === 'secretario' || t === 'gabinete'
/** A pessoa LOGADA age como o topo? (Prefeito/Governador, Vice, Gabinete deles ou a super secretaria). */
export const euTopo = (eu: Pick<Membro, 'tipo'> & { prefeito?: boolean }) => ehTopo(eu) || GOVERNANCA
/**
 * Dono 27/12: "Só quem coloca meta é os chefes e na página específica" e "Só chefes criam, com exceção das super secretárias".
 * Criam meta: Secretário, Prefeito/Governador, Vice, a super secretaria (Secretário e Gabinete dela) e o dono. Só na página
 * Nova meta da Central (#painel/central/nova, src/telas/Plano.tsx) e na página Metas dos Dados públicos. Gabinetes, assessoria e
 * servidor não criam. As regras do banco (scripts/regras.mjs, criaMeta) e o servidor (functions/plano.js) seguram o mesmo.
 */
export const podeCriarMeta = (eu: { dono?: unknown; tipo?: Tipo } | null | undefined) => Boolean(eu) && (Boolean(eu!.dono) || ehChefe(eu!.tipo) || (GOVERNANCA && perfilGovernanca(eu!.tipo)))
export const SO_CHEFES_META = 'Quem cria meta são os chefes e a super secretaria.'
let CRIA_META = false
/** A pessoa LOGADA cria meta? (o App liga ao entrar, como a super secretaria) */
export const euCriaMeta = () => CRIA_META
export function definirCriaMeta(sim: boolean) { CRIA_META = sim }
/**
 * B2-09/B2-10 (dono, 06/12): ninguém marca nem escolhe como responsável o Prefeito/Governador, os Vices e os Gabinetes
 * deles (eles mandam para todos). Dono 25/12 ("fácil a busca para marcar alguém em tudo"): o próprio topo marca a equipe do seu Gabinete em tudo. O Secretário não tem @ para quem está abaixo dele nem para colegas: só o topo o alcança.
 * Dono 27/12 17h14: o Governador e o Prefeito marcam QUALQUER pessoa, de qualquer lugar e função (também o Vice); o Secretário, qualquer pessoa da secretaria dele. Mesma conta em scripts/regras.mjs e functions/muse-criar.js.
 */
export const podeMarcar = (eu: Pick<Membro, 'tipo'> & { prefeito?: boolean }, alvo: Pick<Membro, 'tipo'> & { prefeito?: boolean }) =>
  euTopo(eu) ? !ehChefeTopo(alvo) || (eu.tipo === 'prefeito' && alvo.tipo === 'vice_prefeito') : !ehTopo(alvo) && (alvo.tipo !== 'secretario' || eu.tipo === 'secretario')
/**
 * Dono 25/12 ("escolha quem vai cuidar do projeto, não tem opção"): na Central, o topo e o dono escolhem qualquer pessoa, inclusive a do
 * próprio Gabinete. Só ficam de fora o Prefeito/Governador e os Vices. Abaixo do topo vale o de sempre (podeMarcar). Mesma conta da regra do banco.
 */
export const podeCuidar = (eu: Pick<Membro, 'tipo' | 'dono'> & { prefeito?: boolean }, alvo: Pick<Membro, 'tipo'> & { prefeito?: boolean }) =>
  podeMarcar(eu, alvo) || (Boolean(eu.dono) && !ehChefeTopo(alvo))
/** Prefeito/Governador e Vices (sem o Gabinete deles). */
export const ehChefeTopo = (m: Pick<Membro, 'tipo'> & { prefeito?: boolean }) => m.tipo === 'prefeito' || m.tipo === 'vice_prefeito' || (Boolean(m.prefeito) && m.tipo === 'secretario')
/**
 * B2-11 a B2-14 (dono, 06/12): quem pode COMEÇAR uma conversa no chat. Prefeito/Governador e Vices falam com todos;
 * o Gabinete deles fala com qualquer pessoa da estrutura, menos com o próprio chefe; Secretário e Gabinete falam com
 * quem está abaixo. Ninguém começa conversa com Prefeito/Governador, Vices ou Secretário (B2-10). Conversa já
 * começada continua: dá para responder.
 */
export const podeIniciarChat = (eu: Pick<Membro, 'tipo'> & { prefeito?: boolean }, alvo: Pick<Membro, 'tipo'> & { prefeito?: boolean }) =>
  ehChefeTopo(eu) || (!ehChefeTopo(alvo) && (alvo.tipo !== 'secretario' || euTopo(eu)))
/**
 * Dono 27/12 22h28 e 22h32 ("você consegue ver qualquer usuário... mas você não consegue enviar"): na busca, todos acham qualquer
 * pessoa. Quem está acima (quem a pessoa não pode marcar: podeMarcar) aparece, mas não recebe tarefa, comando nem reunião de quem
 * está abaixo; ao tocar no nome, aparece o texto 2 que o dono aprovou. As regras do banco também recusam (scripts/regras.mjs).
 * O cadastro não diz se é Ele ou Ela: o texto fala "Essa pessoa", que serve para todos.
 */
export const textoAcima = (nome: string) => `Não é possível enviar demandas para ${nome} por aqui. Essa pessoa coordena sua área, e as tarefas, comandos e reuniões partem dela.`
/** Quem aparece na busca só para mostrar o aviso: ativo, não é o dono nem a própria pessoa, e não entra em `pode`. */
export const acimaDe = <T extends Pick<Membro, 'id' | 'ativo' | 'tipo'> & { dono?: boolean }>(lista: T[], eu: Pick<Membro, 'id'>, pode: (m: T) => boolean, ja: { id: string }[] = []) =>
  lista.filter((m) => m.ativo && !m.dono && m.id !== eu.id && !pode(m) && !ja.some((x) => x.id === m.id))
/**
 * Chat (dono 27/12 22h32 e 23h01): ninguém começa conversa com quem está acima. Quando o chefe manda mensagem, a pessoa ganha 3 respostas
 * por 24 horas; acabaram ou passou o prazo, só uma nova mensagem do chefe abre mais 3. Fica em chats/{par}/creditos/{uid} e
 * chats/{par}/desde/{uid} (hora do servidor da última mensagem do chefe); as regras do banco contam igual.
 */
export const RESPOSTAS_AO_CHEFE = 3
/** Na conversa, quem precisa de crédito para responder: quem não pode começar conversa com o outro, mas o outro pode com ele. */
export const respondeComCredito = (eu: Pick<Membro, 'tipo'> & { prefeito?: boolean }, outro: Pick<Membro, 'tipo'> & { prefeito?: boolean }) => !podeIniciarChat(eu, outro)
export const textoChatFechado = (nome: string) => `Não é possível iniciar conversa com ${nome} por aqui. Essa pessoa coordena sua área, e as conversas partem dela.`
export const textoRespostasAcabaram = (nome: string) => `Não há respostas liberadas para ${nome} agora. Quando essa pessoa enviar uma nova mensagem, você terá 3 respostas nas 24 horas seguintes.`
/** Dono 27/12 23h01: as 3 respostas valem por 24 horas, contadas da última mensagem do chefe; uma nova mensagem dele recomeça as 24 horas e o saldo volta a 3, sem somar. */
export const JANELA_RESPOSTAS = 24 * 3600e3
/** "hoje às 19:55", "amanhã às 19:55" */
export const quandoAte = (ate: number, agora = Date.now()) => {
  const d = new Date(ate), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dif = Math.round((dia(d) - dia(new Date(agora))) / 864e5)
  return `${dif <= 0 ? 'hoje' : dif === 1 ? 'amanhã' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${h}`
}
export const textoRespostasRestam = (n: number, ate: number) => `Você pode enviar mais ${n} ${n === 1 ? 'resposta' : 'respostas'} até ${quandoAte(ate)}.`
export const ehChefe = (t?: Tipo) => t === 'secretario' || t === 'prefeito' || t === 'vice_prefeito'
/** Quem tem a Central de monitoramento (a mesma regra do painel): dono, prefeito, vice, gabinetes e secretários. */
export const temCentral = (eu: { dono?: unknown; tipo?: string } | null | undefined) => Boolean(eu) && (Boolean(eu!.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu!.tipo ?? ''))
/**
 * Dono 27/12: "retire a função criar monitoramento do app para todos os perfis! Essa função virou meta".
 * Ninguém cria monitoramento nem obra solto (Criar, Por voz, Timi, conector). Projeto e obra só nascem dentro de uma meta,
 * na Central ("Novo" da Central e o Plano). A trava `Monitoramento virou meta` (scripts/travas.mjs) e as regras do banco seguram isso.
 */
export const virouMeta = (eu: { dono?: unknown; tipo?: string } | null | undefined) => (temCentral(eu)
  ? 'Monitoramento agora é meta. Crie a meta na Central, e os projetos dela nascem lá.'
  : 'Monitoramento agora faz parte das metas, e quem cria meta são os chefes, na Central.')

export type Membro = {
  id: string; nome: string; tipo: Tipo; setor_id?: string; setor_nome?: string
  /** B2-20: nome de usuário para o @ (sem o @). */
  usuario?: string
  adm?: boolean; dono?: boolean; ativo: boolean; criado_em?: number; convite?: string
  /** Acesso à TV da antessala (dado pelo ADM). */
  tv_antessala?: boolean
  /** B2-18: cuida da antessala do Prefeito/Governador (marcado no convite ou no Time ADM). */
  antessala?: boolean
  /** Chefes (secretário, prefeito, vice) cuja tela esta pessoa pode ver (item 12). */
  ve_telas_de?: string[]
  /** Modo Prefeitura: chefe do Gabinete da prefeitura aparece como "Prefeito". */
  prefeito?: boolean
  /** O dono (Time ADM) entrou sem ter perfil neste órgão. */
  visitante?: boolean
  /** B2-16: chefe do topo visitando uma secretaria; guarda o órgão do Gabinete para voltar. */
  visita?: string
}

/** Assinatura: "Secretário - Claydon", "Secretário - Orlando - Assessor", "Secretário - Benevaldo - Equipe de Gabinete". */
/** Governo do Estado (modelo 2 no Time ADM): funciona como o Modo Prefeitura, mas o chefe maior é o "Governador". */
// Dono 28/12 ("Prefeito(a) Paula" no Governo de Alagoas): a esfera é guardada por órgão, nunca uma só para o aparelho,
// e o app só abre depois de saber a esfera do órgão em uso (App.tsx). Antes ficava a do último cliente aberto neste aparelho.
let ESTADO = false
export const ehEstado = () => ESTADO
const chaveEsfera = (org: string) => `nt-estado:${org}`
export function esferaGuardada(org: string): boolean | null { try { const v = localStorage.getItem(chaveEsfera(org)); return v === null ? null : v === '1' } catch { return null } }
export function definirEsfera(estado: boolean, org: string) { ESTADO = estado; try { localStorage.setItem(chaveEsfera(org), estado ? '1' : '0'); localStorage.removeItem('nt-estado') } catch { /* */ } }
export const chefeMaior = () => (ESTADO ? 'Governador' : 'Prefeito')
/** B2-22 (dono, 06/12): ao mencionar a pessoa, sempre com (a): Prefeito(a), Governador(a), Secretário(a). */
export const cargoChefe = () => `${chefeMaior()}(a)`
export const nomeGoverno = () => (ESTADO ? 'Governo' : 'Prefeitura')

export function assinatura(m: Pick<Membro, 'nome' | 'tipo' | 'setor_nome'> & { prefeito?: boolean }): string {
  const p = (m.nome || '').trim().split(/\s+/)[0] || m.nome
  if (ehGabinetePrefeito(m.tipo)) return `${nomeTipo(m.tipo)} - ${p}`
  if (m.prefeito) { const c = chefeMaior(); return m.tipo === 'secretario' ? `${c}(a) - ${p}` : m.tipo === 'assessoria' ? `Gabinete do ${c} - ${p} - Assessor(a)` : `Gabinete do ${c} - ${p}` }
  if (m.tipo === 'secretario') return `Secretário(a) - ${p}`
  if (m.tipo === 'assessoria') return `Secretário(a) - ${p} - Assessor(a)`
  if (m.tipo === 'gabinete') return `Gabinete do Secretário - ${p}`
  return `${m.setor_nome || 'Setor'} - ${p}`
}

export type Nivel = 'normal' | 'media' | 'urgente'
export const NIVEIS: { n: Nivel; nome: string }[] = [
  { n: 'normal', nome: 'Normal' }, { n: 'media', nome: 'Média' }, { n: 'urgente', nome: 'Urgente' },
]
export type Formato = 'simples' | 'monitoramento' | 'obra'
export type Status = 'aberto' | 'andamento' | 'resolvido' | 'rejeitado' | 'cancelado'

export type Participante = { nome: string; papel: 'destino' | 'apoio' | /** dono 25/12: vê cada passo, recebe os avisos e comenta; não marca etapa nem é cobrado */ 'acompanha'; adicionado_por: string; em: number; via?: 'arroba'; parte_pct?: number; aceito?: boolean; concluiu?: boolean; justificativa?: string
  /** sugestão 7: entrou no lugar de quem estava de férias (o servidor põe sozinho) */
  substitui?: string; substitui_nome?: string
  /** dono 27/12: a pessoa é de outra secretaria (o projeto mora numa pasta só; ela abre pelo índice projetos_fora) */
  org?: string }
export type Anexo = { url: string; nome: string; tipo: string }
export type Registro = {
  id?: string; uid: string; nome: string; em: number
  tipo: 'comentario' | 'progresso' | 'validacao' | 'parte' | 'fechamento' | 'rejeicao' | 'cobranca' | 'apoio' | 'reaberto'
    | 'cancelamento' | 'edicao' | 'repasse' | 'monitorar' | 'inicio' | 'recusa_apoio' | 'entrega' | 'parte_pct' | 'etapa' | 'etapa_desfeita'
    | 'prazo_pedido' | 'prazo_aprovado' | 'prazo_negado' | 'prazo_retirado' | 'substituto'
    | 'etapas_pedidas' | 'etapas_aprovadas' | 'etapas_negadas' | 'etapas_retiradas'
    /** projeto da Central: o que a pessoa escreveu ou anexou na sua tarefa, e a etapa que começou (src/lib/etapaDados.ts) */ | 'etapa_nota' | 'etapa_nova'
    /** o índice da meta mudou, ou a equipe escolheu quem alimenta (functions/indice-meta.js) */ | 'indice'
  texto?: string; pct?: number; /** avanço informado (ex.: +10) */ inc?: number; anexos?: Anexo[]; pendente?: boolean; validado_por?: string
  /** sugestão 6: pedido de mais prazo (prazo de antes e o pedido) */
  de?: number; para?: number
  /** obra (dono 21/12): localização do aparelho de quem atualizou */
  local?: { lat: number; lng: number; prec: number; em: number }
}

export type Cobranca = { uid: string; nome: string; assinatura?: string; texto: string; em: number; n: number; para: Record<string, string>; vistas?: Record<string, { nome: string; em: number; resposta?: string }>; reenviada?: number }
export type RespostaPergunta = { uid: string; nome: string; em: number; tipo: 'sim' | 'nao' | 'problema'; para?: number; texto?: string }
export type PerguntaProjeto = { em: number; dias: number; para: Record<string, string>; etapa?: { c: string; e: string; texto: string }; resposta?: RespostaPergunta }
export type PreviaAtraso = { em: number; atraso: number; feito: number; previsto: number; para: string; vista?: number }
export type Item = {
  id: string
  /** Só na tela, nunca gravado: projeto do Plano que mora em outra secretaria (src/lib/foraDoPlano.ts). */
  org?: string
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
  /** Vários responsáveis (uid → nome). Vazio = sem responsável. */
  responsaveis?: Record<string, string>
  /** Monitoramento/Obra: 'pct' = com porcentagem (padrão); 'entrega' = sem porcentagem (entregas com descrição e anexo). */
  medida?: 'pct' | 'entrega'
  progresso?: number
  /** B2-27 (dono, 06/12): % por parte. Cada participante informa a parte dele; quem decide o % do projeto é o responsável. */
  pct_parte?: boolean
  local?: string
  /** Plano da gestão (pacotão item 9): o monitoramento é um projeto do plano (src/lib/plano.ts). */
  plano?: { pid: string; programa: string; inicio: number; orcamento?: number; fim_base?: number; veio?: 'sugestao' | 'equipe'; por_que?: string; /** dono 28/12: um dos responsáveis, quem lança os gastos (src/lib/financeiro.ts) */ financeiro?: { id: string; nome: string } }
  /** Dono 28/12: o índice da meta e a linha do tempo dele (src/lib/indiceMeta.ts). Só o servidor grava. */
  indice?: IndiceDoProjeto
  /** Dono 28/12: quanto o projeto já custou, lançado pelo responsável financeiro. */
  gastos?: Record<string, Gasto>
  /** Central, aba Reunião (dono 23/12): este comando é uma decisão da reunião de monitoramento. */
  da_reuniao?: { id?: string; assunto?: string; em: number; sobre?: string }
  /** Sugestão 3 (14/12): comando/tarefa que se repete. O robô (functions/repeticoes.js) cria o próximo em `proxima` e passa a regra para ele. */
  repetir?: RepetirItem
  /** Sugestão 5 (14/12): cartões e etapas do monitoramento, montados pela IA; cada etapa só se conclui com prova (src/lib/etapas.ts). */
  etapas?: Etapas
  /** Projeto da Central: a próxima etapa, esperando a aprovação de todos ou a ata da reunião (src/lib/etapaTime.ts). */
  proxima?: Proxima
  /** o que o chefe mandou da análise da meta (dono 27/12, src/lib/analiseMeta.ts) */
  sugestoes?: Record<string, Sugestao>
  /** Sugestão 6 (14/12): pedido de mais prazo aguardando quem mandou (src/lib/maisPrazo.ts). Só um por vez. */
  pedido_prazo?: PedidoPrazo
  /** Dono 27/12: quem recebeu o comando pediu para fazer em etapas e espera a resposta (src/lib/pedirEtapas.ts). Só um por vez. */
  pedido_etapas?: PedidoEtapas
  /** Sugestão 9 (14/12): assuntos do cartão (ids da lista da secretaria, no máximo 3; src/lib/assuntos.ts). */
  assuntos?: Record<string, true>
  /** Sugestão 10 (14/12): fechado há mais de 90 dias, com o histórico guardado à parte (src/lib/arquivo.ts). Só o robô marca. */
  arquivado?: { em: number; fechado_em: number; entregas?: number }
  /** Cartão anterior da repetição (o robô grava). */
  repeticao_anterior?: string
  registros?: Record<string, Registro>
  fechamento?: { uid: string; nome: string; em: number; texto: string; anexos?: Anexo[] }
  rejeicao?: { uid: string; nome: string; em: number; texto: string }
  ultima_cobranca?: number
  /** Central (dono 23/12): pergunta ao responsável do projeto parado e aviso ao chefe antes do atraso (src/lib/pergunta.ts). Só o robô cria. */
  pergunta?: PerguntaProjeto
  previa?: PreviaAtraso
  /** Cobrança séria (dono, 06/12): cada cobrança com para quem foi e quando cada um viu/respondeu. */
  cobrancas?: Record<string, Cobranca>
  cancelamento?: { uid: string; nome: string; em: number; texto: string }
  /** Quero Monitorar: quem do Núcleo acompanha o item sem ter criado. */
  monitores?: Record<string, string>
  /** Chamado aceito de um pedido de outra secretaria: onde está o pedido de origem. */
  pedido_externo?: { org: string; id: string }
  /** B2-26: chefes que puseram o item no radar (uid → "Prefeito(a) João"). */
  radar?: Record<string, string>
  /** B2-04: ciência (carimbo de que viu, não é iniciar): uid → nome e hora. O chefe vê no cartão. */
  ciencias?: Record<string, { nome: string; em: number; via?: 'whatsapp' }>
  /** Iniciar: quando alguém começou a atender (cronômetro). */
  iniciado_em?: number; iniciado_por?: string; iniciado_nome?: string
}

/** Painel do chefe: o que é DELE (comandos e monitoramentos que ele cria ou acompanha), separado dos chamados da equipe. */
/** B2-26 (dono, 06/12): radar só dos chefes (Prefeito(a)/Governador(a), Vice e Secretário(a)). */
export const chefeDoRadar = (m: Pick<Membro, 'tipo' | 'nome'> & { prefeito?: boolean }) =>
  m.tipo === 'prefeito' || m.tipo === 'vice_prefeito' || m.tipo === 'secretario' || Boolean(m.prefeito)
export const rotuloRadar = (m: Pick<Membro, 'tipo' | 'nome'> & { prefeito?: boolean }) =>
  `${m.prefeito && m.tipo === 'secretario' ? cargoChefe() : nomeTipo(m.tipo)} ${(m.nome || '').trim().split(/\s+/)[0]}`
export const noRadar = (i: Item) => !['resolvido', 'rejeitado', 'cancelado'].includes(i.status) && Object.keys(i.radar ?? {}).length > 0
/** B2-27: diligência de auditoria (só o chefe vê): o responsável marcou menos do que os participantes declararam. */
export type Diligencia = { titulo: string; criador: string; responsavel: string; responsavel_nome: string; pct_responsavel: number; partes: Record<string, { nome: string; pct: number }>; em: number; aberta: boolean; encerrada_por?: string; encerrada_em?: number; /** avaliação inicial da IA (Gemini), só auxílio */ ia?: { texto: string; em: number; modelo?: string; por?: string; /** dono 24/12: o chefe mudou o texto; o original fica guardado */ original?: string; editado?: { por: string; nome: string; em: number } } }
export const doChefe = (i: Item, uid?: string) => i.tipo === 'comando' || i.formato !== 'simples' || Boolean(uid && i.monitores?.[uid])
/** Dono 23/12 16h49: monitoramento e obra moram na Central; o painel, a lista e os cartões de quem tem Central contam só comandos. */
export const monitorado = (i: Pick<Item, 'formato'>) => i.formato !== 'simples'
export const fechado = (i: Item) => i.status === 'resolvido' || i.status === 'rejeitado' || i.status === 'cancelado'
export const atrasado = (i: Item, agora = Date.now()) => !fechado(i) && i.prazo < agora
/**
 * Selo de cobrado (dono, 21/12): quantas vezes o cartão aberto já foi cobrado e quando foi a última.
 * Conta as cobranças do cartão (cobrancas) e as antigas que só ficaram no histórico (registros tipo cobranca); vale o maior.
 * Cartão fechado ou nunca cobrado: null (sem selo). Vale para todos os perfis.
 */
export function cobrado(i: Pick<Item, 'status' | 'cobrancas' | 'registros' | 'ultima_cobranca'>): { n: number; ultima: number } | null {
  if (fechado(i as Item)) return null
  const cs = Object.values(i.cobrancas ?? {})
  const rs = Object.values(i.registros ?? {}).filter((r) => r.tipo === 'cobranca')
  const n = Math.max(cs.length, rs.length)
  if (!n && !i.ultima_cobranca) return null
  const ultima = Math.max(i.ultima_cobranca ?? 0, ...cs.map((c) => c.em ?? 0), ...rs.map((r) => r.em ?? 0))
  return { n: Math.max(1, n), ultima }
}
/**
 * Dono 29/12: "quando você manda a cobrança aquele cartão não sai e ainda fica como se tivesse ainda pra cobrar" (cobrado 8 vezes).
 * Esta pessoa já cobrou este cartão no dia `desde` (Maceió) ou depois? Então o aviso daquele dia já foi atendido: sai da conversa do Timi, do
 * "sem resposta" e do número do sino. Conta só a cobrança dela; a de outro dia, antes do aviso, não vale. Trava: scripts/testar-fechar-timi.mjs.
 */
export function cobreiDesde(i: Pick<Item, 'cobrancas' | 'registros'>, uid: string, desde = Date.now()): boolean {
  const d = (n: number) => new Date(n).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' }), dia0 = d(desde)
  return Object.values(i.cobrancas ?? {}).some((c) => c.uid === uid && d(c.em) >= dia0) || Object.values(i.registros ?? {}).some((r) => r.tipo === 'cobranca' && r.uid === uid && d(r.em) >= dia0)
}
/** B2-07 (dono): monitoramento (de obra ou não) mandado por chefe entra para o time como comando: "Comando · Monitoramento". */
export const rotuloItem = (i: Pick<Item, 'formato' | 'tipo'>) =>
  i.tipo === 'comando' && i.formato !== 'simples' ? `Comando · ${i.formato === 'obra' ? 'Obra' : 'Monitoramento'}` : nomeFormato(i)
/** Etiqueta curta para os cartões do painel: "OBRA · 2 de 5 etapas"; vazio no comando simples. */
export const etiquetaFormato = (i: Item) => (i.formato === 'simples' ? '' : `${i.formato === 'obra' ? 'OBRA' : 'MONITORAMENTO'} · ${andamento(i)}`)
export const nomeFormato = (i: Pick<Item, 'formato' | 'tipo'>) =>
  i.formato === 'obra' ? 'Monitoramento de Obras' : i.formato === 'monitoramento' ? 'Monitoramento' : i.tipo === 'comando' ? 'Comando' : 'Tarefa'

/** Quem trabalha no item: todos os que estão nele, menos quem só acompanha (dono 25/12). */
export const quemFaz = (i: Pick<Item, 'participantes'>) => Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel !== 'acompanha')
export const quemAcompanha = (i: Pick<Item, 'participantes'>) => Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel === 'acompanha')
export const soAcompanha = (i: Pick<Item, 'participantes'>, uid: string) => i.participantes?.[uid]?.papel === 'acompanha'
/** Dono 25/12: "só quem criou apaga". Projeto da Central não sai pela mão de mais ninguém. */
export const apagaProjeto = (i: Pick<Item, 'criador'>, uid: string) => i.criador === uid
/** Responsáveis do item (aceita o formato antigo, de um só). */
export function responsaveisDe(i: Pick<Item, 'responsavel' | 'responsavel_nome' | 'responsaveis'>): Record<string, string> {
  if (i.responsaveis && Object.keys(i.responsaveis).length) return i.responsaveis
  return i.responsavel ? { [i.responsavel]: i.responsavel_nome ?? '' } : {}
}
/** Dono 23/12: "quando ele coloca um prazo, só quem vai encerrar aquilo é o chefe". Vale para projeto e obra. */
export const encerraProjeto = (i: Pick<Item, 'criador'>, eu: Pick<Membro, 'id' | 'tipo' | 'adm' | 'dono'>, chefe = false) => chefe || i.criador === eu.id || ehChefe(eu.tipo) || Boolean(eu.adm || eu.dono)
export const ehResponsavel = (i: Item, uid: string) => Boolean(responsaveisDe(i)[uid])
export const temResponsavel = (i: Item) => Object.keys(responsaveisDe(i)).length > 0
/** Dono 27/12: "quando eu mando um comando para a pessoa, a responsabilidade é dela". No comando, quem fecha é quem recebeu: com responsável, só ele;
 *  sem responsável, quem foi marcado (quem só acompanha, não). Quem mandou só fecha o comando que ficou com ele mesmo (sem ninguém marcado); senão cobra ou comenta.
 *  A mesma regra está nas regras do banco (scripts/regras.mjs), para não ter outro caminho. */
export function fechaOComando(i: Item, uid: string): boolean {
  if (temResponsavel(i)) return ehResponsavel(i, uid)
  const p = i.participantes?.[uid]
  if (p) return p.papel !== 'acompanha'
  return i.criador === uid && !Object.keys(i.participantes ?? {}).length
}
/** Cobrar: quando venceu ou vence hoje (dono 27/12: no dia do prazo, quem mandou vê Cobrar ou Comentar). */
export const hojeOuAtrasado = (i: Pick<Item, 'prazo'>, agora = Date.now()) => i.prazo < agora || dia(i.prazo) === dia(agora)
export const nomesResponsaveis = (i: Item) => Object.values(responsaveisDe(i)).filter(Boolean).join(', ')
/** Dono 28/12: "quando você marca duas pessoas num comando, tem que aparecer que o comando está com duas pessoas, sendo que uma é responsável".
 *  Quem mais trabalha no item além do responsável (quem só acompanha fica de fora): "Rita Lima", "Rita Lima e Caio Reis", "Rita Lima, Caio Reis e mais 2". */
export function outrosDoItem(i: Pick<Item, 'participantes' | 'responsavel' | 'responsavel_nome' | 'responsaveis'>, curto = false): string {
  const r = responsaveisDe(i), nome = (n: string) => (curto ? n.trim().split(/\s+/)[0] : n.trim())
  if (!Object.keys(r).length) return ''
  const l = quemFaz(i).filter(([id]) => !r[id]).map(([, p]) => nome(p.nome ?? '')).filter(Boolean)
  const v = l.length > 3 ? [...l.slice(0, 2), `mais ${l.length - 2}`] : l
  return v.length < 2 ? v[0] ?? '' : `${v.slice(0, -1).join(', ')} e ${v[v.length - 1]}`
}
/** Todos do item, com o responsável marcado: "Ana Souza (responsável) e Rita Lima". Só o responsável, quando não há outros. */
export function pessoasDoItem(i: Pick<Item, 'participantes' | 'responsavel' | 'responsavel_nome' | 'responsaveis'>, curto = false): string {
  const r = Object.values(responsaveisDe(i)).filter(Boolean).map((n) => (curto ? n.trim().split(/\s+/)[0] : n)), o = outrosDoItem(i, curto)
  if (!r.length) return ''
  return o ? `${r.join(', ')} (${r.length > 1 ? 'responsáveis' : 'responsável'}) e ${o}` : r.join(', ')
}
/** Monitoramento/Obra sem porcentagem: andamento por entregas. */
export const semPct = (i: Pick<Item, 'formato' | 'medida'>) => i.formato !== 'simples' && i.medida === 'entrega'
// sugestão 10: cartão guardado conta as entregas que o robô anotou ao guardar o histórico
export const entregas = (i: Item) => Math.max(i.arquivado?.entregas ?? 0, Object.values(i.registros ?? {}).filter((r) => r.tipo === 'entrega').length)
/** Texto curto do andamento: "2 de 5 etapas" ou "3 registros". Dono 23/12: nada de porcentagem na tela. */
export function andamento(i: Item): string {
  if (i.status === 'resolvido') return 'concluído'
  const e = contaEtapas(i.etapas)
  if (e.total) return `${e.feitas} de ${e.total} ${e.total === 1 ? 'etapa' : 'etapas'}`
  const n = Math.max(entregas(i), Object.values(i.registros ?? {}).filter((r) => ['entrega', 'progresso', 'parte_pct', 'parte'].includes(r.tipo)).length)
  return n ? `${n} ${n === 1 ? 'registro' : 'registros'}` : 'sem registros'
}
/** Mostra "2 de 5 etapas" no cartão: monitoramento, obra e, desde 27/12, o comando que o chefe aprovou em etapas. */
export const mostraAndamento = (i: Item) => i.formato !== 'simples' || contaEtapas(i.etapas).total > 0
/** Comando em etapas (dono 27/12): quantas faltam. Quem recebeu só fecha com todas feitas; quem mandou e o chefe fecham quando quiserem. */
export const etapasQueFaltam = (i: Item) => { if (i.formato !== 'simples') return 0; const c = contaEtapas(i.etapas); return c.total - c.feitas }
/** Já andou? (alguma etapa ou registro) */
export const jaAndou = (i: Item) => percentual(i) > 0 || (!contaEtapas(i.etapas).total && andamento(i) !== 'sem registros')

/**
 * Percentual do item (regra fixa):
 *  - novo modelo (com porcentagem): soma dos avanços informados pelos responsáveis (ou por todos, se não houver responsável);
 *  - antigo com responsável: o último % validado; antigo sem responsável: partes concluídas ÷ pessoas;
 *  - sem porcentagem: 0 até concluir; simples: 0 aberto, 100 resolvido.
 */
export function percentual(i: Item): number {
  if (i.status === 'resolvido') return 100
  if (i.formato === 'simples' || semPct(i)) return 0
  // sugestão 5: monitoramento com etapas: a % é das etapas concluídas com prova (sobe sozinha)
  if (contaEtapas(i.etapas).total > 0) return contaEtapas(i.etapas).pct
  if (i.medida === 'pct' || i.responsavel) return Math.max(0, Math.min(100, i.progresso ?? 0))
  const ps = quemFaz(i).map(([, p]) => p)
  if (!ps.length) return 0
  return Math.round((ps.filter((p) => p.concluiu).length / ps.length) * 100)
}

export type StatusConvidado = 'convidado' | 'pedido' | 'ciente' | 'aceito' | 'recusado' | 'participando'
/** Dono 27/12: a reunião é presencial, online ou os dois (src/lib/salaVideo.ts). */
export type ModoReuniao = 'presencial' | 'online' | 'dois'
export type Reuniao = {
  modo?: ModoReuniao
  id: string; assunto: string; pauta?: string; quando: number; local?: string; link?: string; anexos?: Anexo[]
  criador: string; criador_nome: string; criador_tipo: Tipo; criada_em: number
  status: 'agendada' | 'ativa' | 'encerrada'
  participantes?: Record<string, { nome: string; status: StatusConvidado; justificativa?: string; em?: number }>
  ata?: { texto: string; link?: string; em: number; por: string; /** o que foi decidido: quem chamou a reunião manda cada uma como comando */ decisoes?: DecisaoDaAta[] }
  /** dono 25/12: quem faz a ata, escolhido por quem chamou a reunião; pode gravar a ata, as fotos e os documentos */
  ata_de?: { id: string; nome: string }
  /** quem está na sala de vídeo agora: pessoa, aparelho */
  na_sala?: Record<string, Record<string, { nome: string; de?: string; em: number }>>
  /** Central, meta primeiro (dono 23/12): de que meta é a reunião e a pauta que o chefe arrumou (projeto do app ou assunto escrito) */
  meta?: string; assuntos?: AssuntoPauta[]
  /** dono 28/12: a apresentação desta reunião da meta, escrita pelo Nosso Time e mudada por quem quiser (src/lib/apresReuniao.ts) */ apresentacao?: ApresReuniaoG
  /** dono 27/12: o modelo da apresentação desta reunião (src/lib/slidesReuniao.ts) */ apres?: string
  /** dono 27/12: quem ficou com a ata pediu para o chefe escolher outra pessoa */ ata_troca?: { id: string; nome: string; motivo?: string; em: number }
  /** dono 27/12: a data foi mudada depois de marcada; qual era, quem mudou e quando */
  data_mudou?: { de: number; por: string; em: number }
}
export type DecisaoDaAta = { t: string; quem?: string; quem_nome?: string; prazo?: number; /** o comando que nasceu dela */ item?: string; /** quem chamou resolveu não mandar */ fora?: boolean }
export type AssuntoPauta = { item?: string; t?: string; /** dono 27/12: quem preenche a pauta diz o que precisa ser decidido e quem conduz */ ponto?: string; quem?: string }
/** Cartão vermelho = convocação do secretário (só Ciente). Amarelo = entre setores (Aceitar / Recusar). */
export const cartao = (r: Reuniao) => (r.criador_tipo === 'secretario' ? 'vermelho' : 'amarelo')

export type Convite = {
  hash: string; tipo: Tipo; setor_id?: string; nome_sugerido?: string; criado_por: string; criado_em: number; expira_em: number
  usado: boolean; revogado: boolean; usado_por?: string; usado_em?: number; master?: boolean; adm?: boolean
  /** B2-18: quem aceitar cuida da antessala do Prefeito/Governador. */
  antessala?: boolean
  /** B2-23: servidor entra sem setor (o ADM coloca depois). */
  sem_setor?: boolean
  /** Acesso junto ao Time em Campo (timeemcampo.site). */
  op?: AcessoOp
  /** Módulos do Time em Campo liberados junto (Inspeção, Abrir chamado, Resolver). */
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
/** ativo === false: setor desligado pelo Time ADM (B3-13, organograma): não aparece no cadastro nem para escolher. */
export type Setor = { id: string; nome: string; criado_por?: string; criado_em?: number; ativo?: boolean }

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
/** Prazo escrito no texto ("15/01/2027" ou "15/01") vira data, às 18h de Maceió. Sem data legível, ou já passada, null: o formulário fica com o padrão dele.
 *  Dono 27/12: o "Virar comando" da reunião punha o prazo só no texto e o campo ficava em 2 dias. */
export function prazoDoTexto(p: string, agora = Date.now()): number | null {
  const m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(p || ''); if (!m) return null
  const d = Number(m[1]), mes = Number(m[2]); if (d < 1 || d > 31 || mes < 1 || mes > 12) return null
  const anoHoje = Number(new Date(agora - 3 * 3600e3).toISOString().slice(0, 4)), em = (a: number) => Date.parse(`${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}T18:00:00-03:00`)
  let t = m[3] ? em(Number(m[3].length === 2 ? '20' + m[3] : m[3])) : em(anoHoje)
  if (!m[3] && t < agora - 30 * 864e5) t = em(anoHoje + 1)
  return Number.isFinite(t) && t > agora ? t : null
}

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

/** Dono 28/12: a saudação usa o cargo da própria pessoa. Gabinete, assessoria e servidor não ganham o título do chefe. */
export const cargoDaPessoa = (m?: { prefeito?: boolean; tipo?: Tipo }) => (!m ? '' : m.tipo === 'prefeito' || (Boolean(m.prefeito) && m.tipo === 'secretario') ? cargoChefe() : m.tipo === 'vice_prefeito' ? nomeTipo('vice_prefeito') : m.tipo === 'secretario' ? 'Secretário(a)' : '')
/** Título do chefe: "Prefeito" no Modo Prefeitura, senão "Secretário". */
export const tituloChefe = (m?: { prefeito?: boolean; tipo?: Tipo }) => (m?.tipo === 'vice_prefeito' ? nomeTipo('vice_prefeito') : m?.prefeito || ehGabinetePrefeito(m?.tipo) ? cargoChefe() : 'Secretário(a)')
/** No celular o prazo aparece grande e por extenso: "terça, 29 de dezembro" */
export const diaGrande = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', '').replace(/^./, (x) => x.toUpperCase())
