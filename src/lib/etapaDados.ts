/*
 * Gravações da etapa com as tarefas de cada responsável (dono 27/12 13h18, modelo A). As contas ficam em src/lib/etapaTime.ts e as
 * regras do banco (scripts/regras.mjs, `etapas` e `proxima`) conferem de novo quem pode o quê.
 */
import { push, update } from 'firebase/database'
import { limpo, no, ORG } from './firebase'
import { avisarNoItem, criarReuniao, definirResponsaveis, enviarVarios, escreverProxima, noDe, registrar } from './dados'
import { contaEtapas, MIN_PROVA, type EtapaV, type Etapas } from './etapas'
import { financeiroDe } from './financeiro'
import { erroDaProposta, etapaCompleta, faltaAprovar, genteDo, guardarTarefas, lerTarefas, montarSozinho, tarefasDoTexto, virarEtapa, type Pessoinha, type Proxima, type TarefaNova } from './etapaTime'
import { podeMarcar, responsaveisDe, type Item, type Membro } from './modelo'

type Lista = Omit<TarefaNova, 'ordem'>[]
const aqui = (item: Item) => noDe(item.org, 'itens', item.id)
const nova = () => push(no('x')).key!
/** Os outros da equipe e quem criou o projeto. */
const avisarTime = (item: Item, eu: Membro, titulo: string, texto: string, chefe = false) => {
  for (const id of new Set([...genteDo(item).map((p) => p.id), ...(chefe ? [item.criador] : [])])) if (id !== eu.id) avisarNoItem(item, id, `${titulo}: ${item.titulo}`, texto)
}
function pctCom(item: Item, mudar: (e: Etapas) => void) {
  const e = JSON.parse(JSON.stringify(item.etapas ?? {})) as Etapas
  mudar(e)
  return contaEtapas(e).pct
}
const andando = (item: Item) => ({ status: item.status === 'aberto' ? 'andamento' : item.status })

/** Escreve ou anexa na própria tarefa, quantas vezes quiser. Fica dentro da etapa, nunca solto no projeto. */
export async function anotarTarefa(item: Item, eu: Membro, t: EtapaV, texto: string, fotos: File[]) {
  const txt = texto.trim().slice(0, 2000)
  if (!txt && !fotos.length) throw new Error('Escreva alguma coisa ou escolha uma foto.')
  const anexos = fotos.length ? await enviarVarios(`itens/${item.id}`, fotos) : undefined
  await registrar(item, eu, { tipo: 'etapa_nota', texto: `“${t.texto}”${txt ? `: ${txt}` : ''}${anexos ? ` (${anexos.length === 1 ? '1 anexo' : `${anexos.length} anexos`} na etapa)` : ''}` }, {
    [`etapas/cartoes/${t.cartao}/etapas/${t.id}/notas/${nova()}`]: limpo({ uid: eu.id, nome: eu.nome, em: Date.now(), texto: txt || undefined, anexos }), ...andando(item),
  })
}
/** Põe as minhas tarefas na etapa de agora, uma por linha. */
export async function porTarefas(item: Item, eu: Membro, cartao: string, texto: string, de = eu.id) {
  const l = tarefasDoTexto(texto), c = item.etapas?.cartoes?.[cartao]
  if (!l.length) throw new Error('Escreva pelo menos uma tarefa.')
  if (!c || c.fechada) throw new Error('Esta etapa já passou.')
  const ordem = Math.max(0, ...Object.values(c.etapas ?? {}).map((e) => e.ordem)), novas = Object.fromEntries(l.map((t, k) => [nova(), { texto: t, ordem: ordem + k + 1, de, criado_por: eu.id }]))
  await update(aqui(item), { ...Object.fromEntries(Object.entries(novas).map(([k, v]) => [`etapas/cartoes/${cartao}/etapas/${k}`, v])), progresso: pctCom(item, (e) => { Object.assign(e.cartoes![cartao].etapas ??= {}, novas) }), atualizado_em: Date.now() })
}

/* ------------------------------------------------------------------ a próxima etapa */
const comeco = (item: Item, eu: Membro, jeito: Proxima['jeito']) => ({ 'proxima/jeito': jeito, ...(item.proxima ? {} : { 'proxima/em': Date.now(), 'proxima/por': eu.id, 'proxima/por_nome': eu.nome }) })
const versaoNova = (p?: Proxima) => Math.max(Date.now(), (p?.versao ?? 0) + 1)
/** O que eu vou fazer na próxima etapa. O último a escrever já recebe o texto montado. Devolve true quando a proposta saiu. */
export async function dizerIdeia(item: Item, eu: Membro, texto: string): Promise<boolean> {
  const t = texto.trim().slice(0, 1000)
  if (t.length < 3) throw new Error('Escreva o que você vai fazer.')
  const ideias = { ...item.proxima?.ideias, [eu.id]: { texto: t, em: Date.now() } }
  await update(aqui(item), { ...comeco(item, eu, 'sugestao'), [`proxima/ideias/${eu.id}`]: ideias[eu.id], atualizado_em: Date.now() })
  const faltam = genteDo(item).filter((p) => !ideias[p.id])
  if (!item.proxima) avisarTime(item, eu, 'Próxima etapa', `${eu.nome} já disse o que vai fazer. Abra o projeto e diga a sua parte.`)
  if (faltam.length) return false
  await montarProposta({ ...item, proxima: { ...(item.proxima ?? { jeito: 'sugestao', em: 0, por: eu.id, por_nome: eu.nome }), ideias } }, eu)
  return true
}
/** Escreve o assunto e as tarefas com o que cada um disse; sem resposta na hora, monta com as palavras de cada um. */
export async function montarProposta(item: Item, eu: Membro) {
  const gente = genteDo(item), feito = await escreverProxima(item.id, item.org).catch(() => null)
  const sozinho = montarSozinho(gente, item.proxima?.ideias), l = feito?.tarefas?.length ? feito.tarefas.filter((t) => gente.some((p) => p.id === t.de)) : []
  // ninguém fica sem tarefa: quem o texto esqueceu entra com o que escreveu
  const tarefas = [...l, ...sozinho.tarefas.filter((t) => !l.some((x) => x.de === t.de))]
  await gravarProposta(item, (l.length && feito?.titulo) || sozinho.titulo, tarefas)
  avisarTime(item, eu, 'Próxima etapa pronta', 'Leia, mude o que quiser e aprove. Vale quando todos aprovarem.')
}
const gravarProposta = (item: Item, titulo: string, tarefas: Lista, extra: Record<string, unknown> = {}) => {
  const versao = versaoNova(item.proxima)
  return update(aqui(item), { 'proxima/versao': versao, 'proxima/titulo': titulo.trim().slice(0, 80), 'proxima/tarefas': guardarTarefas(tarefas), 'proxima/aprovou': null, 'proxima/nao': null, atualizado_em: Date.now(), ...extra })
}
/** Muda a proposta. O texto novo precisa do aprovo de todos de novo; quem mudou já aprova o que escreveu. */
export async function mudarProposta(item: Item, eu: Membro, titulo: string, tarefas: Lista) {
  const gente = genteDo(item), falta = erroDaProposta(titulo, tarefas, gente)
  if (falta) throw new Error(falta)
  const versao = versaoNova(item.proxima), souEu = gente.some((p) => p.id === eu.id)
  await update(aqui(item), {
    ...comeco(item, eu, item.proxima?.jeito ?? 'sugestao'), 'proxima/versao': versao, 'proxima/titulo': titulo.trim().slice(0, 80), 'proxima/tarefas': guardarTarefas(tarefas),
    'proxima/aprovou': souEu ? { [eu.id]: versao } : null, 'proxima/nao': null, atualizado_em: Date.now(),
  })
  if (item.proxima?.jeito !== 'reuniao') avisarTime(item, eu, 'A próxima etapa mudou', `${eu.nome} mudou o texto. Leia e aprove de novo.`)
}
/** Aprova a versão que está na tela. O último aprovo já começa a etapa. Devolve true quando ela começou. */
export async function aprovarProposta(item: Item, eu: Membro): Promise<boolean> {
  const p = item.proxima
  if (!p?.versao) return false
  if (!faltaAprovar(p, genteDo(item)).some((g) => g.id !== eu.id)) { await comecarEtapa(item, eu, p); return true }
  await update(aqui(item), { [`proxima/aprovou/${eu.id}`]: p.versao, ...(p.nao?.uid === eu.id ? { 'proxima/nao': null } : {}) })
  return false
}
export async function naoAprovar(item: Item, eu: Membro, motivo: string) {
  const m = motivo.trim().slice(0, 500)
  if (m.length < MIN_PROVA) throw new Error('Escreva o que precisa mudar.')
  await update(aqui(item), { 'proxima/nao': { uid: eu.id, nome: eu.nome, motivo: m, em: Date.now() }, [`proxima/aprovou/${eu.id}`]: null })
  avisarTime(item, eu, 'A próxima etapa não foi aprovada', `${eu.nome}: ${m}`)
}
/** A proposta vira a etapa. O nome dela no banco sai da versão: duas pessoas ao mesmo tempo começam a mesma etapa, nunca duas. */
export async function comecarEtapa(item: Item, eu: Membro, p: Proxima) {
  const falta = erroDaProposta(p.titulo ?? '', lerTarefas(p), genteDo(item))
  if (falta) throw new Error(falta)
  const cartoes = item.etapas?.cartoes ?? {}, id = 'n' + (p.versao ?? Date.now()), ordem = Math.max(0, ...Object.values(cartoes).map((c) => c.ordem)) + 1, card = limpo(virarEtapa(p, ordem))
  // etapa antiga que terminou antes desta: fica fechada, para trocar alguém não abrir de novo
  const fechar = Object.fromEntries(Object.entries(cartoes).filter(([, c]) => !c.fechada && etapaCompleta(c, genteDo(item))).map(([c]) => [`etapas/cartoes/${c}/fechada`, { em: Date.now(), uid: eu.id }]))
  await registrar(item, eu, { tipo: 'etapa_nova', texto: `${card.titulo}${p.jeito === 'reuniao' ? ', definida em reunião' : genteDo(item).length > 1 ? ', aprovada por todos' : ''}` }, {
    ...fechar, [`etapas/cartoes/${id}`]: card, 'etapas/fim': null, proxima: null, progresso: pctCom(item, (e) => { (e.cartoes ??= {})[id] = card; delete e.fim }), ...andando(item),
  })
  avisarTime(item, eu, 'Começou uma etapa', `“${card.titulo}”. As suas tarefas já estão no projeto.`, true)
}
/** Responsável único: escreve a etapa e ela já começa. */
export const comecarSozinho = (item: Item, eu: Membro, titulo: string, tarefas: Lista) =>
  comecarEtapa(item, eu, { jeito: 'sugestao', em: Date.now(), por: eu.id, por_nome: eu.nome, versao: versaoNova(item.proxima), titulo, tarefas: guardarTarefas(tarefas) })

/** Marca a reunião que define a próxima etapa. Vale o que ficar na ata, sem pedir o aprovo de cada um. */
export async function definirEmReuniao(item: Item, eu: Membro, quando: number, local: string, membros: Membro[]) {
  if (!(quando > Date.now())) throw new Error('Escolha um dia e uma hora daqui para a frente.')
  const gente = genteDo(item), daqui = membros.filter((m) => m.id !== eu.id && gente.some((p) => p.id === m.id))
  // dono 27/12 22h29: quem marca a reunião é o chefe para o subordinado (o banco também recusa)
  const acima = daqui.find((m) => !podeMarcar(eu, m))
  if (acima) throw new Error(`Quem marca esta reunião é ${acima.nome}, que coordena a sua área. Ou escolham a próxima etapa por sugestão, aqui no projeto.`)
  const id = await criarReuniao(eu, { assunto: `Próxima etapa: ${item.titulo}`.slice(0, 120), pauta: 'Definir o tema da próxima etapa e a tarefa de cada responsável.', quando, local: local.trim() || undefined, ...(item.plano?.pid && !item.org ? { meta: item.plano.pid } : {}) }, daqui)
  await update(aqui(item), { ...comeco(item, eu, 'reuniao'), 'proxima/reuniao': `${ORG}/${id}`, atualizado_em: Date.now() })
  avisarTime(item, eu, 'A próxima etapa será definida em reunião', `${new Date(quando).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}${local.trim() ? `, ${local.trim()}` : ''}.`)
}
/** Lê a ata e escreve a proposta. */
export async function usarAta(item: Item) {
  const f = await escreverProxima(item.id, item.org)
  await gravarProposta(item, f.titulo, f.tarefas)
}
/** Volta da reunião para a sugestão no projeto. */
export const voltarASugestao = (item: Item) => update(aqui(item), { 'proxima/jeito': 'sugestao', 'proxima/reuniao': null, 'proxima/versao': null, 'proxima/titulo': null, 'proxima/tarefas': null, 'proxima/aprovou': null, 'proxima/nao': null })

/** A equipe diz que não há mais etapa. O projeto espera o chefe encerrar. */
export async function dizerQueTerminou(item: Item, eu: Membro) {
  const fim = { em: Date.now(), uid: eu.id, nome: eu.nome }
  await registrar(item, eu, { tipo: 'comentario', texto: 'Terminamos todas as etapas do projeto.' }, { 'etapas/fim': fim, proxima: null, progresso: pctCom(item, (e) => { e.fim = fim }) })
  avisarNoItem(item, item.criador, `Projeto pronto para encerrar: ${item.titulo}`, `${eu.nome} disse que todas as etapas terminaram. Confira e encerre, ou peça mais uma etapa.`)
}
export const maisUmaEtapa = (item: Item) => update(aqui(item), { 'etapas/fim': null, progresso: pctCom(item, (e) => { delete e.fim }), atualizado_em: Date.now() })

/* ------------------------------------------------------------------ trocar integrante */
/** `entra` fica no lugar de `sai` e herda as tarefas abertas. */
export async function trocarIntegrante(item: Item, eu: Membro, sai: string, entra: Pessoinha & { org?: string }) {
  const ms = Object.entries(responsaveisDe(item)).filter(([id]) => id !== item.criador).map(([id, nome]) => (id === sai ? entra : { id, nome, org: item.participantes?.[id]?.org ?? item.org }))
  // quem lança os gastos saiu: quem entra no lugar herda também essa parte
  await definirResponsaveis(item, eu, ms, financeiroDe(item)?.id === sai ? entra.id : undefined)
}
