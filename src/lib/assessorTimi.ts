/*
 * O Timi puxa a conversa (dono 27/12 9h57): "ele vai conversar com você quando você abrir... olha, hoje tem atividade. Quando você passar numa
 * demanda atrasada, vai falar o que está atrasado, vai criar preocupação... um verdadeiro assessor de inteligência".
 * Só regras, sem custo: olha o que é da própria pessoa e a tela em que ela está, e diz uma coisa por vez. Nada para dizer, fica calado.
 */
import { humorDoAviso, type Humor } from './humor'
import { extenso, maiuscula } from './inicio'
import { lerPedidas } from './pedirEtapas'
import { atrasado, cobrado, cobreiDesde, dia, encerraProjeto, fechado, responsaveisDe, type Item, type Membro, type Reuniao } from './modelo'
import type { Notificacao } from './notificacoes'
import { minhasReunioes, papelNo } from './timi'
import type { Fazer, PodeAqui } from './fazerAqui'

export type BotaoDaFala = { nome: string; /** vai para esta tela */ ir?: string; /** abre a cobrança deste comando */ cobrar?: string; /** leva a pergunta para a conversa */ pergunta?: string; /** a lição do dia: mostrar onde fica, ou dizer que já sabe */ licao?: 'ver' | 'sei'; /** abre o passo na tela da demanda (fechar, pedir mais prazo) */ fazer?: Fazer }
export type FalaDoTimi = { /** a mesma situação não se repete */ id: string; titulo: string; texto: string; humor: Humor; /** a fala do dia, ao abrir */ abertura?: boolean; botoes: BotaoDaFala[] }
export type Situacao = { eu: Membro; itens: Item[]; reunioes: Reuniao[]; /** os que chegaram com o app aberto e ainda não foram lidos */ avisos?: Notificacao[]; /** conversas do Chat com mensagem sem ler; só na tela grande, que não tem mais a barra com o Chat */ mensagens?: { outro: string; nome: string; em: number }[]; rota: string; arg?: string; agora?: number; /** acabou de abrir o app */ abriu?: boolean; /** a lição de hoje, só na tela grande: no celular ela já está no Painel */ licao?: { id: string; nome: string }; /** o que a tela da demanda aberta deixa fazer ali */ podeAqui?: PodeAqui | null }

const DIA = 864e5, HORA = 36e5
const primeiro = (n?: string) => (n ?? '').trim().split(/\s+/)[0] || 'A pessoa'
const hora = (n: number) => new Date(n).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: 'numeric', minute: '2-digit' })
const horaDoDia = (n: number) => Number(new Date(n).toLocaleString('en-US', { timeZone: 'America/Maceio', hour: 'numeric', hourCycle: 'h23' }))
const cumprimento = (n: number) => { const h = horaDoDia(n); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
const lista = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`)
export const quantoAtrasou = (i: Pick<Item, 'prazo'>, agora: number) => { const p = agora - i.prazo; if (p < DIA) { const h = Math.max(1, Math.round(p / HORA)); return `${h} ${h === 1 ? 'hora' : 'horas'}` } const d = Math.round(p / DIA); return `${d} ${d === 1 ? 'dia' : 'dias'}` }

/** Só o que é da pessoa: o que está com ela e o que ela mandou. O que só acompanha, ou é da equipe, não vira preocupação dela. */
const meus = (s: Situacao) => s.itens.filter((i) => !fechado(i) && i.prazo && ['recebeu', 'mandou'].includes(papelNo(i, s.eu.id)))
const deHoje = (s: Situacao, agora: number) => minhasReunioes(s.reunioes, s.eu.id).filter((r) => r.status !== 'encerrada' && r.participantes?.[s.eu.id]?.status !== 'recusado' && dia(r.quando) === dia(agora) && r.quando > agora - HORA / 2).sort((a, b) => a.quando - b.quando)

/** Quem recebeu pediu mais prazo ou para fazer em etapas, e a resposta é de quem mandou: o mais antigo primeiro. */
const pedidosPara = (s: Situacao) => s.itens.filter((i) => !fechado(i) && papelNo(i, s.eu.id) === 'mandou').flatMap((i) => [i.pedido_etapas && { i, em: i.pedido_etapas.em, nome: primeiro(i.pedido_etapas.nome), quer: 'para fazer em etapas' }, i.pedido_prazo && { i, em: i.pedido_prazo.em, nome: primeiro(i.pedido_prazo.nome), quer: 'mais prazo' }]).filter((p) => p != null).sort((a, b) => a.em - b.em)

/** Ao abrir: o dia da pessoa em uma fala. */
function aoAbrir(s: Situacao, agora: number): FalaDoTimi {
  const abertos = meus(s), atrs = abertos.filter((i) => atrasado(i, agora)).sort((a, b) => a.prazo - b.prazo), vencem = abertos.filter((i) => !atrasado(i, agora) && dia(i.prazo) === dia(agora)), reu = deHoje(s, agora), pede = pedidosPara(s)
  const partes: string[] = [], pior = atrs[0]
  if (reu.length) partes.push(reu.length === 1 ? `Hoje tem reunião às ${hora(reu[0].quando)}.` : `Hoje tem ${extenso(reu.length, 'f')} reuniões, a primeira às ${hora(reu[0].quando)}.`)
  if (vencem.length) partes.push(vencem.length === 1 ? `${vencem[0].titulo} vence hoje.` : `${maiuscula(extenso(vencem.length))} demandas vencem hoje.`)
  if (pior) partes.push(`${atrs.length === 1 ? 'O que me preocupa' : `Me preocupam ${extenso(atrs.length, 'f')} demandas atrasadas. A pior`}: ${pior.titulo}, ${quantoAtrasou(pior, agora)}${atrs.length === 1 ? ' de atraso' : ''}.`)
  if (pede.length) partes.push(pede.length === 1 ? `${pede[0].nome} pediu ${pede[0].quer}: ${pede[0].i.titulo}. Falta a sua resposta.` : `${maiuscula(extenso(pede.length))} pedidos esperam a sua resposta.`)
  if (!partes.length) partes.push('Nada atrasado e nada vence hoje. Estou aqui se precisar.')
  const botoes: BotaoDaFala[] = []
  if (pede.length) botoes.push(pede.length === 1 ? { nome: 'Responder o pedido', ir: '#item/' + pede[0].i.id } : { nome: 'Ver os pedidos', pergunta: 'O que espera por mim?' })
  if (pior) botoes.push({ nome: atrs.length > 1 ? 'Ver as atrasadas' : 'Ver a atrasada', ir: atrs.length > 1 ? '#caixa/atrasados' : '#item/' + pior.id })
  else if (vencem.length) botoes.push({ nome: 'Ver o que vence', ir: vencem.length > 1 ? '#caixa/abertos' : '#item/' + vencem[0].id })
  if (reu.length) botoes.push({ nome: 'Ver a reunião', ir: '#reuniao/' + reu[0].id })
  // de manhã, de tarde e de noite: quem abre o app três vezes na mesma manhã ouve o dia uma vez só
  return { abertura: true, id: `abrir-${dia(agora)}-${cumprimento(agora)}`, titulo: `${cumprimento(agora)}, ${primeiro(s.eu.nome)}.`, texto: partes.join(' '), humor: pior ? 'ruim' : vencem.length || reu.length || pede.length ? 'neutro' : 'bom', botoes }
}

/** Dono 27/12: só oferece o que a tela deixa fazer ali; nada liberado, nenhum botão (e nenhuma pergunta sem botão). */
function fazerAqui(s: Situacao, i: Item): BotaoDaFala[] {
  const p = s.podeAqui?.id === i.id ? s.podeAqui : null; if (!p) return []
  return [...(p.fechar ? [{ nome: i.formato === 'simples' ? 'Fechar agora' : 'Concluir agora', fazer: 'fechar' as const }] : []), ...(p.prazo ? [{ nome: 'Pedir mais prazo', fazer: 'prazo' as const }] : [])]
}

/** Entrou em uma demanda: atrasada preocupa, perto do prazo avisa, resolvida alegra. */
function naDemanda(s: Situacao, agora: number): FalaDoTimi | null {
  const i = s.itens.find((x) => x.id === s.arg); if (!i) return null
  const papel = papelNo(i, s.eu.id), nomes = Object.entries(responsaveisDe(i)).filter(([id]) => id !== s.eu.id).map(([, n]) => primeiro(n)), quem = lista(nomes.slice(0, 2)), minha = papel === 'recebeu'
  if (i.status === 'resolvido') return (i.fechamento?.em ?? 0) > agora - 7 * DIA && papel !== 'da equipe' ? { id: `feito-${i.id}`, titulo: 'Esta foi resolvida.', texto: `${i.fechamento?.uid === s.eu.id ? 'Você' : primeiro(i.fechamento?.nome)} fechou ${i.fechamento!.em > i.prazo ? `com ${quantoAtrasou(i, i.fechamento!.em)} de atraso` : 'dentro do prazo'}.`, humor: 'bom', botoes: [] } : null
  if (fechado(i) || !i.prazo || !['recebeu', 'mandou'].includes(papel)) return null
  if (!minha && i.pedido_etapas) { const l = lerPedidas(i.pedido_etapas); return { id: `pede-etapas-${i.id}-${i.pedido_etapas.em}`, titulo: `${primeiro(i.pedido_etapas.nome)} pede para fazer em ${extenso(l.length, 'f')} etapas.`, texto: `Começa por "${l[0]?.texto}". Leia a lista e aprove ou negue aqui no cartão.`, humor: 'neutro', botoes: [] } }
  if (!minha && i.pedido_prazo) return { id: `pede-prazo-${i.id}-${i.pedido_prazo.em}`, titulo: `${primeiro(i.pedido_prazo.nome)} pede mais prazo.`, texto: 'Falta a sua resposta: aprove ou negue aqui no cartão.', humor: 'neutro', botoes: [] }
  // já cobrou hoje: não oferece cobrar de novo no mesmo dia (dono 29/12)
  const cobra = !minha && nomes.length > 0 && encerraProjeto(i, s.eu) && !cobreiDesde(i, s.eu.id, agora), c = cobrado(i), falta = quem && !Object.keys(i.ciencias ?? {}).some((u) => responsaveisDe(i)[u])
  if (atrasado(i, agora)) {
    const t = quantoAtrasou(i, agora)
    if (minha) return { id: `atraso-${i.id}-${dia(agora)}`, titulo: `Isto está com você, ${t} atrasado.`, texto: `${primeiro(i.criador_nome)} está esperando. Se não der para entregar agora, peça mais prazo e diga o motivo.`, humor: 'ruim', botoes: [{ nome: 'O que eu faço?', pergunta: `Me ajude com "${i.titulo}"` }] }
    const porque = [c ? `Você já cobrou ${c.n === 1 ? 'uma vez' : `${extenso(c.n, 'f')} vezes`} e continua parado.` : 'Ninguém cobrou ainda.', falta ? `${quem} nem confirmou que viu.` : ''].filter(Boolean).join(' ')
    return { id: `atraso-${i.id}-${dia(agora)}`, titulo: `Isto me preocupa: ${t} de atraso.`, texto: `${quem ? `Está com ${quem}. ` : 'Está sem responsável. '}${porque}`, humor: 'ruim', botoes: [...(cobra ? [{ nome: `Cobrar ${nomes[0]}`, cobrar: i.id }] : [])] }
  }
  const resta = i.prazo - agora
  if (dia(i.prazo) === dia(agora) || resta < 2 * DIA) return { id: `perto-${i.id}-${dia(agora)}`, titulo: dia(i.prazo) === dia(agora) ? `Vence hoje, às ${hora(i.prazo)}.` : dia(i.prazo) === dia(agora + DIA) ? 'Vence amanhã.' : 'Faltam 2 dias.', texto: minha ? 'Ainda dá tempo.' : `Está com ${quem || 'ninguém ainda'}.${falta ? ` ${quem} ainda não confirmou que viu.` : ''}`, humor: 'neutro', botoes: minha ? fazerAqui(s, i) : cobra ? [{ nome: `Perguntar a ${nomes[0]}`, cobrar: i.id }] : [] }
  return null
}

/** Reunião chegando: vale em qualquer tela. */
function reuniaoPerto(s: Situacao, agora: number): FalaDoTimi | null {
  const r = deHoje(s, agora).find((x) => x.quando > agora && x.quando - agora <= HORA / 2); if (!r || (s.rota === 'reuniao' && s.arg === r.id)) return null
  const m = Math.max(1, Math.round((r.quando - agora) / 6e4))
  return { id: `reuniao-${r.id}-${r.quando}`, titulo: `Sua reunião começa em ${m} ${m === 1 ? 'minuto' : 'minutos'}.`, texto: `${r.assunto}${r.local ? `, ${r.local}` : ''}.`, humor: 'neutro', botoes: [{ nome: 'Abrir a reunião', ir: '#reuniao/' + r.id }] }
}

/** Chegou aviso com o app aberto: ele conta na hora, com a cara da notícia. */
function avisoNovo(s: Situacao): FalaDoTimi | null {
  const n = (s.avisos ?? []).filter((a) => !a.prazo && !(s.rota === 'item' && a.item === s.arg) && !(s.rota === 'reuniao' && a.reuniao === s.arg)).sort((a, b) => b.em - a.em)[0]; if (!n) return null
  const humor = humorDoAviso(n), alvo = n.item ? '#item/' + n.item : n.reuniao ? '#reuniao/' + n.reuniao : ''
  return { id: `aviso-${n.id}`, titulo: humor === 'ruim' ? 'Olhe isto.' : humor === 'bom' ? 'Notícia boa.' : 'Chegou agora.', texto: `${n.frase}.`, humor, botoes: alvo ? [{ nome: 'Ver', ir: alvo }] : [] }
}

/** Nas listas: o que pede a pessoa ali. */
function naLista(s: Situacao, agora: number): FalaDoTimi | null {
  if (s.rota === 'reunioes') {
    const l = minhasReunioes(s.reunioes, s.eu.id).filter((r) => r.participantes?.[s.eu.id]?.status === 'convidado' && r.quando > agora && r.status !== 'encerrada').sort((a, b) => a.quando - b.quando)
    return l.length ? { id: `convites-${l.map((r) => r.id).join()}`, titulo: l.length === 1 ? 'Um convite espera a sua resposta.' : `${maiuscula(extenso(l.length))} convites esperam a sua resposta.`, texto: `${primeiro(l[0].criador_nome)} chamou você para ${l[0].assunto}, ${dia(l[0].quando) === dia(agora) ? 'hoje' : `dia ${dia(l[0].quando).slice(0, 5)}`}, às ${hora(l[0].quando)}.`, humor: 'neutro', botoes: [{ nome: 'Responder', ir: '#reuniao/' + l[0].id }] } : null
  }
  if (s.rota !== 'caixa') return null
  // uma pessoa segurando várias: é isso que um assessor repara
  const conta = new Map<string, { nome: string; l: Item[] }>()
  for (const i of meus(s)) if (atrasado(i, agora) && papelNo(i, s.eu.id) === 'mandou') for (const [u, nome] of Object.entries(responsaveisDe(i))) if (u !== s.eu.id) conta.set(u, { nome, l: [...(conta.get(u)?.l ?? []), i] })
  const [u, x] = [...conta].sort((a, b) => b[1].l.length - a[1].l.length)[0] ?? []
  if (!u || !x || x.l.length < 2) return null
  const velha = [...x.l].sort((a, b) => a.prazo - b.prazo)[0]
  return { id: `acumulo-${u}-${x.l.length}-${dia(agora)}`, titulo: `${primeiro(x.nome)} está segurando ${extenso(x.l.length, 'f')} demandas.`, texto: `A mais antiga é ${velha.titulo}, ${quantoAtrasou(velha, agora)} de atraso.`, humor: 'ruim', botoes: [{ nome: `Cobrar ${primeiro(x.nome)}`, cobrar: velha.id }] }
}

/** Mensagem sem ler no Chat: diz de quem é, nunca o texto. */
function mensagemNova(s: Situacao): FalaDoTimi | null {
  const l = s.rota === 'chat' ? [] : [...(s.mensagens ?? [])].sort((a, b) => b.em - a.em), n = l[0]; if (!n) return null
  const nomes = l.slice(0, 3).map((x) => primeiro(x.nome))
  return { id: `chat-${n.outro}-${n.em}`, titulo: l.length === 1 ? 'Mensagem nova no Chat.' : `${maiuscula(extenso(l.length, 'f'))} conversas sem ler.`, texto: l.length > 3 ? `A última é de ${nomes[0]}.` : `De ${lista(nomes)}.`, humor: 'neutro', botoes: [{ nome: 'Abrir', ir: l.length === 1 ? '#chat/' + n.outro : '#chat' }] }
}

/** Sem nada urgente para dizer, ele oferece a lição do dia. */
const aLicao = (s: Situacao, agora: number): FalaDoTimi | null => s.licao && (!s.rota || s.rota === 'painel') ? { id: `licao-${s.licao.id}-${dia(agora)}`, titulo: 'Posso ensinar uma coisa?', texto: `${s.licao.nome}. Leva 10 segundos.`, humor: 'bom', botoes: [{ nome: 'Mostrar', licao: 'ver' }, { nome: 'Já sei', licao: 'sei' }] } : null

/** O que o Timi tem a dizer agora. Uma coisa só, a mais importante; null é ficar calado. */
export function falaDoTimi(s: Situacao, ditas: ReadonlySet<string>): FalaDoTimi | null {
  const agora = s.agora ?? Date.now()
  const l = [reuniaoPerto(s, agora), avisoNovo(s), s.rota === 'item' ? naDemanda(s, agora) : null, naLista(s, agora), s.abriu ? aoAbrir(s, agora) : null, mensagemNova(s), aLicao(s, agora)]
  return l.find((f): f is FalaDoTimi => Boolean(f && !ditas.has(f.id))) ?? null
}
