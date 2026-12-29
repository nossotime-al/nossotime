import type { Humor } from './humor'
import { AJUDA } from './ajuda'
import type { Aberto } from './abertos'
import type { Anotacao } from './anotacoes'
import type { Pendente } from './agente/regras'
import { manualDoApp } from './comoFazer'
import { MANUAL, textoDoManual } from './agente/manual'
import type { Conversa } from './dados'
import type { QuadroTimi } from './agente/dados'
import { PRAZO_PENTE } from './penteLugar'
import { seloFerias, type Ferias } from './ferias'
import type { Fixado } from './fixados'
import { andamento, assinatura, atrasado, cobrado, dia, ehNucleo, falta, fechado, nomesResponsaveis, nomeTipo, quando, rotuloItem, soAcompanha, type Item, type Membro, type Reuniao } from './modelo'

/*
 * Timi, o assessor da pessoa no celular (dono 26/12). Ele explica os botões com os textos do "?", responde sobre a vida da pessoa no app
 * e monta comando, reunião e lembrete; nada sai sem a pessoa tocar em Enviar.
 * Dono 26/12 23h24: "ele tem que saber toda a minha vida no app e me responder naquela conversa". Por isso vai junto da pergunta tudo o que
 * o app já mostra a esta pessoa (as regras do banco decidem) e NADA de outra: das reuniões, só as dela; das conversas, só com quem e se há
 * mensagem nova, nunca o texto. As contas são feitas aqui, pelo código, para o número que ele fala ser o mesmo da tela.
 */
export type VidaTimi = { eu: Membro; itens: Item[]; reunioes: Reuniao[]; membros: Membro[]; online: Set<string>; abertos: Aberto[]; /** Minhas anotações: só da pessoa; na tela grande só depois da senha */ anotacoes?: Anotacao[]; /** tela grande sem a senha dada: o Timi não lê nem conta */ anotacoesTrancadas?: boolean; conversas: Conversa[]; avisos: { frase: string; em: number; lido?: boolean; prazo?: boolean }[]; fixados: Fixado[]; ferias: Record<string, Ferias> }
export type PedidoTimi = { /** as páginas de dados que a pessoa vê: o apoio sabe o que o app tem para procurar */ dados?: string; ajuda: string; cargo: string; fatos: string; itens: { id: string; titulo: string; com: string; de: string; prazo: string; situacao: string; tipo: string; papel: string; mais: string }[]; reunioes: { id: string; linha: string }[]; lembretes: { id: string; linha: string }[]; anotacoes: { id: string; linha: string }[]; config: string }
const MAX = 160, MAX_REUNIOES = 40, DIA = 864e5
const curto = (t: unknown, n: number) => { const x = String(t ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x }

/** O que a pessoa é em cada cartão. */
export function papelNo(i: Item, uid: string): 'recebeu' | 'mandou' | 'acompanha' | 'da equipe' {
  if (i.criador === uid) return 'mandou'
  if (soAcompanha(i, uid) || i.monitores?.[uid]) return 'acompanha'
  return i.participantes?.[uid] || i.responsaveis?.[uid] || i.responsavel === uid ? 'recebeu' : 'da equipe'
}
/** O que é para a pessoa FAZER (dono 28/12): está com ela. O que ela mandou para outros é para ACOMPANHAR; o que ela mandou para si mesma, para fazer. */
export const paraFazer = (i: Item, uid: string) => !soAcompanha(i, uid) && (papelNo(i, uid) === 'recebeu' || (i.criador === uid && Boolean(i.participantes?.[uid] || i.responsaveis?.[uid] || i.responsavel === uid)))
export const paraAcompanhar = (i: Item, uid: string) => !paraFazer(i, uid) && papelNo(i, uid) !== 'da equipe'
export const quemMandouNome = (i: Item, uid: string) => (i.criador === uid ? 'a própria pessoa' : i.criador_assinatura || i.criador_nome || 'sem nome')
const comQuem = (i: Item) => nomesResponsaveis(i) || Object.values(i.participantes ?? {}).map((p) => p.nome).slice(0, 4).join(', ')
/** "Ana 3, Carlos 1": conta por nome, do maior para o menor. */
function porNome(l: string[]) {
  const c = new Map<string, number>(); for (const n of l) c.set(n || 'sem responsável', (c.get(n || 'sem responsável') ?? 0) + 1)
  return [...c].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, q]) => `${n} ${q}`).join('; ')
}
export const minhasReunioes = (l: Reuniao[], uid: string) => l.filter((r) => r.criador === uid || r.participantes?.[uid] || r.ata_de?.id === uid)
const RESPOSTA: Record<string, string> = { convidado: 'ainda não respondeu', pedido: 'pediu para participar', ciente: 'ciente', aceito: 'aceitou', recusado: 'recusou', participando: 'participando' }

/** As contas prontas: o Timi só lê, não soma. */
export function resumoDaVida(v: VidaTimi, agora = Date.now()): string {
  const uid = v.eu.id, abertos = v.itens.filter((i) => !fechado(i)), de = (p: string) => abertos.filter((i) => papelNo(i, uid) === p)
  const conta = (l: Item[]) => `${l.length} em aberto: ${l.filter((i) => atrasado(i, agora)).length} atrasados, ${l.filter((i) => !atrasado(i, agora) && dia(i.prazo) === dia(agora)).length} vencem hoje, ${l.filter((i) => i.nivel === 'urgente').length} urgentes`
  const recebidos = de('recebeu'), mandados = de('mandou'), acompanha = de('acompanha'), equipe = de('da equipe')
  const feitos = v.itens.filter((i) => i.status === 'resolvido' && (i.fechamento?.em ?? 0) > agora - 30 * DIA)
  const cobrancas = v.itens.flatMap((i) => (fechado(i) ? [] : Object.values(i.cobrancas ?? {}).filter((c) => c.para?.[uid] && !c.vistas?.[uid]).map((c) => `${c.assinatura || c.nome} cobrou "${curto(i.titulo, 80)}" em ${quando(c.em)}: ${curto(c.texto, 120)}`)))
  const minhas = minhasReunioes(v.reunioes, uid), proximas = minhas.filter((r) => r.status !== 'encerrada' && r.quando > agora - 2 * 3600e3)
  const lembretes = v.abertos.filter((a) => !a.resolvido_em).sort((a, b) => a.data - b.data), novas = v.conversas.filter((c) => !c.lida)
  const fix = v.fixados.filter((a) => !a.retirado_em), chefes = v.membros.filter((m) => m.ativo && ehNucleo(m.tipo) && m.id !== uid)
  const l = (t: string, x: string[], n = 20) => (x.length ? `${t}:\n${x.slice(0, n).map((y) => '- ' + y).join('\n')}` : `${t}: nenhum`)
  return [
    `Nome: ${v.eu.nome}${v.eu.setor_nome ? `. Setor: ${v.eu.setor_nome}` : ''}`,
    `RECEBEU (comandos e tarefas que estão com a pessoa): ${conta(recebidos)}.${recebidos.length ? ` Quem mandou: ${porNome(recebidos.map((i) => quemMandouNome(i, uid)))}.` : ''} Sem ciência dela: ${recebidos.filter((i) => !i.ciencias?.[uid]).length}.`,
    `MANDOU (os que a pessoa criou): ${conta(mandados)}.${mandados.length ? ` Com quem estão: ${porNome(mandados.map(comQuem))}.` : ''}`,
    `ACOMPANHA: ${conta(acompanha)}.`,
    equipe.length ? `DA EQUIPE (a pessoa vê, mas não são dela): ${conta(equipe)}. Com quem estão: ${porNome(equipe.map(comQuem))}.` : '',
    `CONCLUÍDOS nos últimos 30 dias: ${feitos.filter((i) => papelNo(i, uid) === 'recebeu').length} que recebeu, ${feitos.filter((i) => papelNo(i, uid) === 'mandou').length} que mandou. Nos últimos 7 dias: ${feitos.filter((i) => papelNo(i, uid) === 'recebeu' && i.fechamento!.em > agora - 7 * DIA).length} que recebeu, ${feitos.filter((i) => papelNo(i, uid) === 'mandou' && i.fechamento!.em > agora - 7 * DIA).length} que mandou.`,
    l('COBRANÇAS esperando resposta da pessoa', cobrancas),
    `REUNIÕES da pessoa: ${proximas.length} pela frente, ${proximas.filter((r) => dia(r.quando) === dia(agora)).length} hoje, ${proximas.filter((r) => r.participantes?.[uid]?.status === 'convidado').length} esperando a resposta dela, ${minhas.length} no total. Atas para ela fazer: ${minhas.filter((r) => r.ata_de?.id === uid && r.status !== 'encerrada').length}.`,
    l(`LEMBRETES em aberto (${lembretes.length})`, lembretes.map((a) => `${curto(a.titulo, 100)}, para ${dia(a.data)}`)),
    v.anotacoesTrancadas ? 'ANOTAÇÕES: trancadas nesta tela grande (abrem com a senha em Minhas anotações). Não diga quantas nem o que são.' : `ANOTAÇÕES guardadas: ${(v.anotacoes ?? []).length}${(v.anotacoes ?? []).length ? `, a última em ${quando(Math.max(...v.anotacoes!.map((a) => a.em)))}` : ''}.`,
    l(`CONVERSAS do chat (${novas.length} com mensagem nova; o texto só no Chat)`, [...novas, ...v.conversas.filter((c) => c.lida)].map((c) => `${c.nome}, última em ${quando(c.em)}${c.lida ? '' : ', mensagem nova'}`), 12),
    l('ÚLTIMOS AVISOS que chegaram', [...v.avisos].sort((a, b) => b.em - a.em).map((a) => `${a.prazo ? 'hoje' : quando(a.em)}: ${curto(a.frase, 140)}${a.lido ? '' : ' (não lido)'}`), 15),
    l('COMUNICADOS no ar', fix.map((a) => `${curto(a.titulo, 90)}: ${curto(a.texto, 160)} (de ${a.por_cargo || a.por_nome})`), 6),
    `FÉRIAS: ${seloFerias(v.ferias[uid], agora) || 'a pessoa não tem férias marcadas'}. ${v.membros.filter((m) => m.id !== uid && seloFerias(v.ferias[m.id], agora)).slice(0, 12).map((m) => `${m.nome}: ${seloFerias(v.ferias[m.id], agora)}`).join('; ')}`,
    l('CHEFES E GABINETE', chefes.map((m) => `${m.nome}, ${nomeTipo(m.tipo)}`), 15),
    `ONLINE agora: ${v.membros.filter((m) => m.ativo && m.id !== uid && v.online.has(m.id)).map((m) => m.nome).slice(0, 25).join(', ') || 'ninguém'}`,
  ].filter(Boolean).join('\n')
}

function maisDoItem(i: Item, papel: string) {
  const r = Object.values(i.registros ?? {}).sort((a, b) => b.em - a.em)[0], c = cobrado(i), f = i.fechamento
  return [
    `enviado em ${quando(i.criado_em)}`, i.formato !== 'simples' ? andamento(i) : '', i.iniciado_nome ? `começou: ${i.iniciado_nome}` : '', c ? `cobrado ${c.n} vez(es)` : '', i.pedido_prazo ? `${i.pedido_prazo.nome} pediu mais prazo, para ${quando(i.pedido_prazo.para)}${i.pedido_prazo.motivo ? `, motivo: ${curto(i.pedido_prazo.motivo, 110)}` : ', sem dizer o motivo'}` : '',
    r?.texto ? `último registro em ${quando(r.em)}, ${r.nome}: ${curto(r.texto, 110)}` : '', f ? `fechado em ${quando(f.em)} por ${f.nome}: ${curto(f.texto, 110)}` : '',
    papel !== 'da equipe' && i.descricao ? `pedido: ${curto(i.descricao, 160)}` : '',
  ].filter(Boolean).join('. ')
}

/** Tudo o que o app tem e como se usa, para o apoio ler antes de responder (dono 28/12 15h46: "manda pra ele decorar... e cada atualização uma cópia vai
 *  pra ele também"). Sai do próprio código do app: função nova no manual ou botão novo na ajuda já vai junto. Trava em scripts/testar-apoio-timi.mjs. */
const cadaFuncao = (tipo?: Membro['tipo']) => `CADA FUNÇÃO DO APP\n${MANUAL.map((f) => `${f.nome}: ${textoDoManual(f, tipo)}`).join('\n')}\n`
export const tudoDoApp = (v: { eu: Pick<Membro, 'tipo'> }) =>
  `COMO FAZER\n${manualDoApp(v.eu.tipo)}\nO QUE É CADA BOTÃO\n` + Object.entries(AJUDA).map(([k, t]) => `${k}: ${t}`).join('\n') + `\n${cadaFuncao(v.eu.tipo)}`
export function contextoTimi(v: VidaTimi, config = '', agora = Date.now()): PedidoTimi {
  const uid = v.eu.id, dela = (i: Item) => (papelNo(i, uid) === 'da equipe' ? 1 : 0)
  const abertos = v.itens.filter((i) => !fechado(i)).sort((a, b) => dela(a) - dela(b) || a.prazo - b.prazo)
  const fechados = v.itens.filter(fechado).sort((a, b) => dela(a) - dela(b) || (b.fechamento?.em ?? b.prazo) - (a.fechamento?.em ?? a.prazo)).slice(0, 40)
  const minhas = minhasReunioes(v.reunioes, uid), adiante = minhas.filter((r) => r.quando > agora - 2 * 3600e3).sort((a, b) => a.quando - b.quando).slice(0, MAX_REUNIOES - 15), antigas = minhas.filter((r) => !adiante.includes(r)).sort((a, b) => b.quando - a.quando)
  return {
    cargo: assinatura(v.eu),
    ajuda: tudoDoApp(v),
    fatos: resumoDaVida(v, agora), config,
    lembretes: v.abertos.filter((a) => !a.resolvido_em).slice(0, 40).map((a) => ({ id: a.id, linha: `${curto(a.titulo, 120)} | ${dia(a.data)}` })),
    anotacoes: v.anotacoesTrancadas ? [] : [...(v.anotacoes ?? [])].sort((a, b) => b.em - a.em).slice(0, 40).map((a) => ({ id: a.id, linha: `${quando(a.em)} | ${a.fixada ? 'fixada | ' : ''}${curto(a.texto, 300)}` })),
    itens: [...abertos.slice(0, MAX - fechados.length), ...fechados].map((i) => {
      const papel = papelNo(i, uid)
      return { id: i.id, titulo: i.titulo, tipo: rotuloItem(i), papel, com: comQuem(i), de: quemMandouNome(i, uid), prazo: quando(i.prazo), mais: maisDoItem(i, papel),
        situacao: fechado(i) ? i.status : (atrasado(i, agora) ? '' : 'em dia, ') + falta(i.prazo, agora) + (i.nivel === 'urgente' ? ', urgente' : '') }
    }),
    reunioes: [...adiante, ...antigas].slice(0, MAX_REUNIOES).map((r) => ({
      id: r.id, linha: [curto(r.assunto, 110), quando(r.quando), r.local || (r.link ? 'online' : 'sem local'), `chamada por ${r.criador === uid ? 'a própria pessoa' : r.criador_nome}`,
        r.participantes?.[uid] ? `a pessoa: ${RESPOSTA[r.participantes[uid].status] ?? r.participantes[uid].status}` : '', r.ata_de?.id === uid ? 'a pessoa faz a ata' : '', r.status,
        `participam: ${Object.entries(r.participantes ?? {}).filter(([k]) => k !== uid).map(([, p]) => `${p.nome} (${RESPOSTA[p.status] ?? p.status})`).slice(0, 12).join(', ') || '-'}`,
        r.pauta ? `pauta: ${curto(r.pauta, 160)}` : '', r.ata?.texto ? `ata: ${curto(r.ata.texto, 220)}` : ''].filter(Boolean).join(' | '),
    })),
  }
}
/** As telas que o Timi pode abrir (mesmas chaves de functions/timi.js). "formulario" abre o de sempre, campo por campo. */
export const TELAS_TIMI: Record<string, [string, string]> = {
  painel: ['Abrir o Painel', '#painel'], demandas: ['Abrir Demandas', '#caixa/abertos'], atrasados: ['Ver os atrasados', '#caixa/atrasados'], reunioes: ['Abrir Reuniões', '#reunioes'],
  chat: ['Abrir o Chat', '#chat'], anotacoes: ['Abrir Minhas anotações', '#anotacoes'], termo: ['Abrir o termo de uso', '#termo'], configuracoes: ['Abrir Configurações', '#ajustes'], formulario: ['Preencher o formulário', ''],
}
/** A página que o botão da resposta abre. Dado público leva o endereço junto: "dados:emendas". */
export function telaDoTimi(abrir?: string): [string, string] | null {
  if (!abrir) return null
  const [k, id] = abrir.split(/:(.*)/)
  if (k === 'dados') return id ? ['Abrir a página do dado', `#dados/${id}`] : ['Abrir Dados públicos', '#dados']
  if (k === 'pente') return ['Abrir o pente-fino', '#pentefino']
  return TELAS_TIMI[abrir] ?? null
}
/** Do "?" de um botão, ou do treino, para a conversa com o Timi. */
const PERGUNTA = 'timi_pergunta', TREINO = 'timi_treino'
const levar = (k: string) => { try { const v = sessionStorage.getItem(k) ?? ''; sessionStorage.removeItem(k); return v } catch { return '' } }
const por = (k: string, v: string) => { try { sessionStorage.setItem(k, v) } catch { /* sem armazenamento: abre a conversa vazia */ } }
/** Na tela grande a conversa abre do lado, sem trocar de tela. */
export const guardarPergunta = (texto: string) => por(PERGUNTA, texto)
export const perguntarAoTimi = (texto: string) => { guardarPergunta(texto); location.hash = '#novo' }
export const treinarComTimi = () => { por(TREINO, '1'); location.hash = '#novo' }
export const chegouPergunta = () => levar(PERGUNTA)
export const chegouTreino = () => levar(TREINO) === '1'

export type Fala = { /** quem dá é a tela, ao pôr na conversa (src/lib/conversaTimi.ts) */ id?: string; em?: number; /** foi treino: não fica no histórico */ treino?: boolean; /** veio do pente-fino: nunca vai para o histórico, não se copia e some da tela em 12 minutos */ reservado?: boolean; /** número grande e linhas no lugar do texto corrido */ quadro?: QuadroTimi; de: 'eu' | 'timi'; texto: string; itens?: string[]; abrir?: string; montou?: boolean; /** virou feito: a linha verde no lugar do formulário */ feito?: boolean; /** o aviso que chegou: ele conta e a pessoa responde ali */ aviso?: { /** a cara do Timi ao contar */ humor?: Humor; id: string; item?: string; reuniao?: string; /** "o prazo vence hoje": oferece fechar e pedir prazo */ prazo?: boolean } }
/** O banco não guarda lista vazia: a resposta de um número só (sem linhas) voltava do histórico sem o campo, e a tela do Timi não abria (dono 27/12 12h57). */
/** Os cartões da última resposta, para "abre o primeiro". Se ela veio em duas falas (fazer e acompanhar), valem os das duas, na ordem da tela. */
export function ultimosDitos(falas: Fala[]): string[] {
  let k = falas.length - 1; while (k >= 0 && !(falas[k].de === 'timi' && falas[k].itens?.length)) k--
  if (k < 0) return []
  const antes = falas[k].texto.startsWith('Para você acompanhar:') && falas[k - 1]?.de === 'timi' && !falas[k - 1].aviso ? falas[k - 1].itens ?? [] : []
  return [...antes, ...falas[k].itens!]
}
export const falaInteira = (f: Fala): Fala => (f.quadro ? { ...f, quadro: { ...f.quadro, linhas: f.quadro.linhas ?? [] } } : f)
const FECHOU = 'O pente-fino fechou. Pergunte de novo para abrir com a senha.'
/** Passados os 12 minutos do pente-fino, a resposta some da tela e da memória. */
export const fecharReservadas = (l: Fala[], agora = Date.now()): Fala[] => (l.some((f) => f.reservado && f.texto !== FECHOU && agora - (f.em ?? 0) >= PRAZO_PENTE) ? l.map((f) => (f.reservado && f.texto !== FECHOU && agora - (f.em ?? 0) >= PRAZO_PENTE ? { ...f, texto: FECHOU, itens: [], quadro: undefined } : f)) : l)
/** O que está na tela, para abrir na hora ao voltar de um cartão. O histórico inteiro fica no banco (conversaTimi.ts). */
type Guardada = { uid: string; falas: Fala[]; antes: string; /** o que ele consultou por último, para a lista continuar abrindo */ vida?: VidaTimi; /** o agente de regras perguntou e espera a resposta */ pendente?: Pendente }
let guardada: Guardada = { uid: '', falas: [], antes: '' }
export const lerConversa = (uid: string): Guardada => (guardada.uid === uid ? guardada : { uid, falas: [], antes: '' })
export const guardarConversa = (uid: string, falas: Fala[], antes: string, vida?: VidaTimi, pendente?: Pendente) => { guardada = { uid, falas, antes, vida, pendente } }
