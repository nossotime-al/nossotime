import type { PedidoTimi } from './timi'
import type { Local } from './posicao'
import {
  equalTo, get, increment, orderByChild, query, onChildAdded, onDisconnect, onValue, push, ref, remove, serverTimestamp, set, update, type Unsubscribe,
} from 'firebase/database'
import { deleteObject, ref as sref, uploadBytes, uploadBytesResumable } from 'firebase/storage'
import { auth, caminho, db, INST, limpo, no, noInst, ORG, storage } from './firebase'
import { enderecoSemChave } from './anexoSeguro'
import type { TextoAnalise } from './analiseMeta'
import { emEspelho } from './espelho'
import { AVISO_VIDEO, ehVideo } from './semVideo'
import { diasEntre, erroPedido, rotuloDias } from './maisPrazo'
import { erroFerias, type Ferias } from './ferias'
import { devolver, type Guardado } from './arquivo'
import { CORES_ASSUNTO, MAX_ASSUNTOS_ITEM, erroNomeAssunto, idsDoItem, limparNome, type Assunto, type CorAssunto } from './assuntos'
import { cartaoAprovado, erroEtapas, guardarPedidas, lerPedidas, type EtapaPedida, type PedidoEtapas } from './pedirEtapas'
import { contaEtapas, listaCartoes, MIN_PROVA, provaValida, type EtapaV, type Etapas, type Feito } from './etapas'
import { linkDaReuniao, linkDaSala } from './salaVideo'
import { guardarTelas, primeiraDaMeta, telasSozinho, type TelaReuniao } from './apresReuniao'
import { casaDoProjeto } from './responsaveis'
import { casas } from './casas'
import { financeiroDe, financeiroEntre } from './financeiro'
import { etapaCompleta, genteDo, mudancasDaTroca } from './etapaTime'
import { camposDaMudanca, dataPorExtenso, emOutroDia, mudouData, quemAvisar } from './reuniaoData'
import { pessoasDoItem, assinatura, fechado, chefeDoRadar, JANELA_RESPOSTAS, RESPOSTAS_AO_CHEFE, respondeComCredito, textoRespostasAcabaram, encerraProjeto, etapasQueFaltam, rotuloRadar, ehGabinetePrefeito, responsaveisDe, type Anexo, type Cobranca, type Diligencia, type Item, type Membro, type Registro, type RespostaPergunta, type Reuniao, par, quemFaz, type AssuntoPauta, type DecisaoDaAta } from './modelo'
import { daCentral, quemFazAtaJaEsta } from './ata'

/* ---------------------------------------------------------------- escutas */
const comId = <T,>(v: unknown): T[] => Object.entries((v ?? {}) as Record<string, object>).map(([id, x]) => ({ ...x, id }) as T)

/** Itens visíveis: o secretário (e o dono) veem tudo; os outros, só o que está na caixa deles. */
export function escutarItens(uid: string, tudo: boolean, f: (itens: Item[]) => void): Unsubscribe {
  // dono 27/12: projeto que mora em outra secretaria e tem a pessoa como responsável vem junto, com a pasta dele em `org`
  const fora = new Map<string, Item | undefined>(), deFora = new Map<string, Unsubscribe | undefined>()
  let daqui: Item[] = []
  const juntar = () => f([...daqui, ...[...fora.values()].filter((x): x is Item => Boolean(x)).filter((x) => !daqui.some((y) => y.id === x.id))])
  const pararFora = onValue(noInst('projetos_fora', uid), (s) => {
    const l = Object.entries((s.val() ?? {}) as Record<string, { org?: string }>).filter(([, x]) => x?.org && x.org !== ORG && /^[\w-]{1,80}$/.test(x.org))
    for (const [id, u] of deFora) if (u && !l.some(([k]) => k === id)) { u(); deFora.set(id, undefined); fora.set(id, undefined) }
    casas.clear(); for (const [id, x] of l) casas.set(id, x.org!)
    for (const [id, x] of l) if (!deFora.get(id)) deFora.set(id, onValue(noDe(x.org, 'itens', id), (v) => { fora.set(id, v.exists() ? { ...(v.val() as Item), id, org: x.org } : undefined); juntar() }, () => { fora.set(id, undefined); juntar() }))
    juntar()
  }, () => undefined)
  const fimFora = () => { pararFora(); deFora.forEach((u) => u?.()) }
  if (tudo) { const fim = onValue(no('itens'), (s) => { daqui = comId<Item>(s.val()); juntar() }); return () => { fim(); fimFora() } }
  const mapa = new Map<string, Item>()
  const escutas = new Map<string, Unsubscribe>()
  const emitir = () => { daqui = [...mapa.values()]; juntar() }
  const parar = onValue(no('caixa', uid), (s) => {
    const ids = new Set(Object.keys((s.val() ?? {}) as object))
    for (const [id, u] of escutas) if (!ids.has(id)) { u(); escutas.delete(id); mapa.delete(id) }
    for (const id of ids) if (!escutas.has(id)) {
      escutas.set(id, onValue(no('itens', id), (x) => { if (x.exists()) mapa.set(id, { ...(x.val() as Item), id }); else mapa.delete(id); emitir() }, () => { mapa.delete(id); emitir() }))
    }
    emitir()
  })
  return () => { parar(); escutas.forEach((u) => u()); fimFora() }
}
export const escutarMembros = (f: (m: Membro[]) => void) => onValue(no('membros'), (s) => f(comId<Membro>(s.val())))
export const escutarReunioes = (f: (r: Reuniao[]) => void) => onValue(no('reunioes'), (s) => f(comId<Reuniao>(s.val()).map(quemFazAtaJaEsta)))
export const escutarOnline = (f: (ids: Set<string>) => void) => onValue(no('online'), (s) => f(new Set(Object.keys((s.val() ?? {}) as object))))

/** Presença: marca "online" enquanto o app estiver aberto. */
export function marcarPresenca(uid: string, nome: string): Unsubscribe {
  // entrada do dono como outra pessoa (13/12): o app não faz isso sozinho em nome dela
  if (emEspelho()) return () => undefined
  const meu = no('online', uid)
  const pres = no('presenca', uid)
  const visto = () => { void set(pres, { online: true, visto_em: serverTimestamp() }).catch(() => undefined) }
  const parar = onValue(ref(db, '.info/connected'), (s) => {
    if (s.val() !== true) return
    void onDisconnect(meu).remove().then(() => set(meu, { nome, em: serverTimestamp() }))
    void onDisconnect(pres).update({ online: false, visto_em: serverTimestamp() }).then(visto).catch(() => undefined)
  })
  // "visto por último" para o Time ADM: a cada 2 min e quando o app volta para a tela
  const t = setInterval(visto, 120000)
  const ver = () => { if (document.visibilityState === 'visible') visto() }
  document.addEventListener('visibilitychange', ver)
  return () => { parar(); clearInterval(t); document.removeEventListener('visibilitychange', ver) }
}

/* ---------------------------------------------------------------- anexos (Storage) */
export async function enviarArquivo(pasta: string, arquivo: File): Promise<Anexo> {
  if (ehVideo(arquivo)) throw new Error(AVISO_VIDEO)
  if (arquivo.size > 15 * 1024 * 1024) throw new Error('Arquivo maior que 15 MB.')
  if (!/^image\//.test(arquivo.type) && arquivo.type !== 'application/pdf') throw new Error('Envie foto ou PDF.')
  const nome = `${Date.now()}-${arquivo.name.replace(/[^\w.-]+/g, '_').slice(-60)}`
  const r = sref(storage, `nossotime/${INST}/${ORG}/${pasta}/${nome}`)
  await uploadBytes(r, arquivo, { contentType: arquivo.type })
  return { url: enderecoSemChave(r.fullPath), nome: arquivo.name, tipo: arquivo.type } // sem chave: só abre pelo servidor (anexoSeguro)
}
export const enviarVarios = (pasta: string, arqs: File[]) => Promise.all(arqs.map((a) => enviarArquivo(pasta, a)))

/* ---------------------------------------------------------------- Comando / Chamado */
export const noDe = (org: string | undefined, ...p: (string | number)[]) => (org && org !== ORG ? ref(db, ['instituicoes', INST, 'orgaos', org, ...p].join('/')) : no(...p))
const caminhoDe = (org: string | undefined, ...p: (string | number)[]) => (org && org !== ORG ? ['instituicoes', INST, 'orgaos', org, ...p].join('/') : caminho(...p))

/** Onde a pessoa de outra secretaria encontra o projeto (dono 27/12). */
const indiceFora = (uid: string, item: string) => ['instituicoes', INST, 'projetos_fora', uid, item].join('/')
/** A pasta onde a pessoa recebe os avisos deste item: a dela, quando é de outra secretaria. */
const pastaDe = (item: Pick<Item, 'participantes' | 'org'>, uid: string, org = item.org) => item.participantes?.[uid]?.org ?? org

/** Avisa quem está no projeto, na pasta dela, venha o aviso de que secretaria vier (dono 27/12). */
export const avisarNoItem = (item: Item, uid: string, titulo: string, texto: string, urgente = false) => void avisar(uid, titulo, texto, item.id, urgente, undefined, pastaDe(item, uid), item.org || ORG)

/** Quem vai entrar num item; `org` = a secretaria da pessoa, quando ela não é da pasta em uso. */
type Convidado = Membro & { org?: string }
const casaDela = (item: Item, m: Convidado) => { const casa = item.org || ORG, dela = item.participantes?.[m.id]?.org || m.org || (membroDaqui(item, m) ? casa : ORG); return dela === casa ? undefined : dela }
/** Quem já está no item sem `org` é da pasta onde ele mora. */
const membroDaqui = (item: Item, m: Convidado) => Boolean(item.participantes?.[m.id]) || m.id === item.criador
/** Põe a pessoa no item e na lista dela: a caixa da pasta ou, vindo de outra secretaria, projetos_fora (dono 27/12 17h14: o Governador e o Prefeito marcam qualquer pessoa). */
const entraNoItem = (item: Item, eu: Membro, m: Convidado, mais: object, agora: number): [string, unknown][] => {
  // ids seguros (CodeQL: nada de chave montada com texto livre)
  if (![item.id, m.id].every((x) => /^[\w-]{1,128}$/.test(x))) throw new Error('Não deu para marcar esta pessoa.')
  const org = casaDela(item, m)
  return [
    [caminhoDe(item.org, 'itens', item.id, 'participantes', m.id), limpo({ nome: m.nome, adicionado_por: eu.id, em: agora, org, ...mais })],
    org ? [indiceFora(m.id, item.id), { org: item.org || ORG, em: agora }] : [caminhoDe(item.org, 'caixa', m.id, item.id), agora],
  ]
}
const avisarQuemEntra = (item: Item, m: Convidado, titulo: string, texto: string) => void avisar(m.id, titulo, texto, item.id, item.nivel === 'urgente', undefined, casaDela(item, m) ?? item.org, item.org || ORG)
/** Quem saiu do item não o vê mais na lista. */
const sairDaLista = (item: Item, uid: string) => update(ref(db), { [item.participantes?.[uid]?.org ? indiceFora(uid, item.id) : caminhoDe(item.org, 'caixa', uid, item.id)]: null }).catch(() => undefined)

type NovoItem = Pick<Item, 'tipo' | 'nivel' | 'formato' | 'titulo' | 'descricao' | 'prazo' | 'local' | 'medida' | 'pct_parte' | 'repetir' | 'assuntos' | 'da_reuniao'> & { responsaveis?: string[] }
/** org: B2-13, comando do topo criado direto na secretaria de quem recebe (sem org = o órgão em uso). */
export async function criarItem(eu: Membro, dados: NovoItem, destinos: Membro[], anexos: File[], org?: string, /** projeto da Central (dono 25/12): nasce sem etapas; os responsáveis e o chefe é que montam */ equipeMonta = false): Promise<string> {
  const fora = Boolean(org && org !== ORG)
  const id = push(noDe(org, 'itens')).key!
  const agora = Date.now()
  const participantes: Item['participantes'] = {}
  // `org` da pessoa quando ela não é da pasta onde o projeto mora
  const casa = org || ORG, deOutra = (m: Membro & { org?: string }) => ((m.org || ORG) !== casa ? m.org || ORG : undefined)
  for (const m of destinos) participantes[m.id] = limpo({ nome: m.nome, papel: 'destino' as const, adicionado_por: eu.id, em: agora, org: deOutra(m) })
  // vários responsáveis (ou nenhum); o primeiro fica também no campo antigo para as telas que mostram um nome só
  const resps = [eu, ...destinos].filter((m, k, l) => (dados.responsaveis ?? []).includes(m.id) && l.findIndex((x) => x.id === m.id) === k)
  const responsaveis = resps.length ? Object.fromEntries(resps.map((m) => [m.id, m.nome])) : undefined
  const { responsaveis: _r, ...resto } = dados; void _r
  const registros: Record<string, Registro> = {}
  const arqs = anexos.length ? await enviarVarios(`itens/${id}`, anexos) : []
  if (arqs.length) registros[push(no('x')).key!] = { uid: eu.id, nome: eu.nome, em: agora, tipo: 'comentario', texto: 'Anexos do pedido', anexos: arqs }
  const item: Omit<Item, 'id'> = {
    ...resto, criador: eu.id, criador_nome: eu.nome, criador_assinatura: assinatura(eu), criado_em: agora, atualizado_em: agora,
    status: 'aberto', participantes, responsaveis, responsavel: resps[0]?.id, responsavel_nome: resps.map((m) => m.nome).join(', ') || undefined,
    progresso: dados.formato === 'simples' || dados.medida === 'entrega' ? undefined : 0, registros,
    // sugestão 5: monitoramento nasce com as etapas pedidas à IA (a tela mostra que a IA está montando até o servidor responder)
    ...(dados.formato !== 'simples' && !equipeMonta ? { etapas: { ia: { estado: 'pedida' as const, em: agora } } } : {}),
  }
  const mud: Record<string, unknown> = { [caminhoDe(org, 'itens', id)]: limpo(item) }
  if (!fora) mud[caminho('caixa', eu.id, id)] = agora
  for (const m of destinos) { const o = deOutra(m); if (o) mud[indiceFora(m.id, id)] = { org: casa, em: agora }; else mud[caminhoDe(org, 'caixa', m.id, id)] = agora }
  // comando direto em outra secretaria: fica anotado para o "Meus comandos" de quem mandou
  if (fora) mud[['instituicoes', INST, 'comandos_enviados', eu.id, id].join('/')] = { org, titulo: dados.titulo, em: agora }
  await update(ref(db), mud)
  // aviso "Visualizei" (Bloco 4): cada pessoa marcada recebe um registro que pede o visto. Falha aqui não desfaz o item.
  if (destinos.length) {
    try {
      const av: Record<string, unknown> = {}
      for (const m of destinos) av[['instituicoes', INST, 'visualizacoes', m.id, id].join('/')] = limpo({ item_id: id, de_nome: eu.nome, texto: dados.titulo, em: agora })
      await update(ref(db), av)
    } catch { /* o aviso não chega, mas o item já foi criado */ }
  }
  // dono 28/12: com mais de uma pessoa, o aviso diz com quem está e quem é o responsável
  const comQuem = destinos.length > 1 ? pessoasDoItem(item) : ''
  for (const m of destinos) void avisar(m.id, dados.nivel === 'urgente' ? `URGENTE: ${dados.titulo}` : `${dados.tipo === 'comando' ? 'Novo Comando' : 'Nova Tarefa'}: ${dados.titulo}`, comQuem ? `${eu.nome} · ${comQuem}` : eu.nome, id, dados.nivel === 'urgente', undefined, deOutra(m) ?? org)
  return id
}

export async function registrar(item: Item, eu: Membro, r: Omit<Registro, 'uid' | 'nome' | 'em'>, extra: Record<string, unknown> = {}, org: string | undefined = item.org) {
  const k = push(noDe(org, 'itens', item.id, 'registros')).key!
  // sugestão 10: mexer num cartão guardado traz o histórico de volta na mesma gravação (se não der para ler, a marca fica)
  const volta = item.arquivado ? await lerArquivo(item.id, org).then((g) => (g ? devolver(item, g) : {}), () => ({})) : {}
  await update(noDe(org, 'itens', item.id), limpo({ ...volta, [`registros/${k}`]: { ...r, uid: eu.id, nome: eu.nome, em: Date.now() }, atualizado_em: Date.now(), ...extra }))
  return k
}
/** Sugestão 10: histórico guardado à parte de um cartão fechado há mais de 90 dias (null = nada guardado). */
export async function lerArquivo(id: string, org?: string): Promise<Guardado | null> {
  const s = await get(noDe(org, 'arquivo', id))
  if (!s.exists()) return null
  const v = s.val() as Guardado
  return { registros: v.registros, cobrancas: v.cobrancas }
}

/** Apoio ilimitado: quem está no item adiciona outros; quem aceita compartilha o prazo. */
export async function adicionarApoio(item: Item, eu: Membro, novos: Convidado[]) {
  const agora = Date.now()
  const mud: Record<string, unknown> = {}
  for (const m of novos) {
    Object.assign(mud, Object.fromEntries(entraNoItem(item, eu, m, { papel: 'apoio' }, agora)))
  }
  const k = push(no('x')).key!
  mud[caminhoDe(item.org, 'itens', item.id, 'registros', k)] = { uid: eu.id, nome: eu.nome, em: agora, tipo: 'apoio', texto: 'Apoio: ' + novos.map((m) => m.nome).join(', ') }
  mud[caminhoDe(item.org, 'itens', item.id, 'atualizado_em')] = agora
  await update(ref(db), mud)
  for (const m of novos) avisarQuemEntra(item, m, `Pedido de apoio: ${item.titulo}`, eu.nome)
}
export const aceitarApoio = (item: Item, eu: Membro) =>
  update(noDe(item.org, 'itens', item.id), { [`participantes/${eu.id}/aceito`]: true, status: item.status === 'aberto' ? 'andamento' : item.status, atualizado_em: Date.now() })

/** Iniciar: marca o começo do atendimento (o cronômetro conta a partir daqui). */
export async function iniciarItem(item: Item, eu: Membro) {
  await registrar(item, eu, { tipo: 'inicio', texto: 'Iniciou o atendimento' }, { status: 'andamento', iniciado_em: Date.now(), iniciado_por: eu.id, iniciado_nome: eu.nome })
  if (item.criador !== eu.id) avisarNoItem(item, item.criador, `Iniciado: ${item.titulo}`, eu.nome)
}
/** Recusar apoio: só com justificativa escrita; quem pediu é avisado. */
export async function recusarApoio(item: Item, eu: Membro, texto: string) {
  const t = texto.trim()
  if (!t) throw new Error('Escreva a justificativa para recusar o apoio.')
  await registrar(item, eu, { tipo: 'recusa_apoio', texto: t }, { [`participantes/${eu.id}/aceito`]: false, [`participantes/${eu.id}/justificativa`]: t })
  const quem = item.participantes?.[eu.id]?.adicionado_por
  for (const id of new Set([quem, item.criador].filter(Boolean) as string[])) if (id !== eu.id) avisarNoItem(item, id, `Apoio recusado: ${item.titulo}`, `${eu.nome}: ${t}`)
}

export async function fecharItem(item: Item, eu: Membro, texto: string, arquivos: File[], chefe = false) {
  if (item.formato !== 'simples' && !encerraProjeto(item, eu, chefe)) throw new Error('Só o chefe encerra o projeto.')
  const faltam = etapasQueFaltam(item)
  if (faltam && !chefe && item.criador !== eu.id) throw new Error(`Conclua antes ${faltam === 1 ? 'a etapa que falta' : `as ${faltam} etapas que faltam`}.`)
  if (!texto.trim()) throw new Error('Escreva como foi resolvido.')
  const anexos = arquivos.length ? await enviarVarios(`itens/${item.id}`, arquivos) : undefined
  await registrar(item, eu, { tipo: 'fechamento', texto: texto.trim(), anexos }, {
    status: 'resolvido', fechamento: { uid: eu.id, nome: eu.nome, em: Date.now(), texto: texto.trim(), anexos }, progresso: 100,
  })
  for (const id of [item.criador, ...Object.keys(item.monitores ?? {})]) if (id !== eu.id) avisarNoItem(item, id, `Resolvido: ${item.titulo}`, eu.nome)
  // quem pediu de outra secretaria (Time em Campo) vê o pedido como resolvido
  if (item.pedido_externo) await set(ref(db, caminhoPedido(item.pedido_externo)), { em: Date.now(), por: eu.nome }).catch(() => undefined)
}
export async function rejeitarItem(item: Item, eu: Membro, texto: string, chefe = false) {
  if (item.formato !== 'simples' && !encerraProjeto(item, eu, chefe)) throw new Error('Só o chefe encerra o projeto.')
  if (!texto.trim()) throw new Error('A justificativa é obrigatória para rejeitar.')
  await registrar(item, eu, { tipo: 'rejeicao', texto: texto.trim() }, { status: 'rejeitado', rejeicao: { uid: eu.id, nome: eu.nome, em: Date.now(), texto: texto.trim() } })
  for (const id of [item.criador, ...Object.keys(item.monitores ?? {})]) if (id !== eu.id) avisarNoItem(item, id, `Rejeitado: ${item.titulo}`, eu.nome)
}
export async function reabrirItem(item: Item, eu: Membro) {
  await registrar(item, eu, { tipo: 'reaberto', texto: 'Reaberto' }, { status: 'andamento', fechamento: null, rejeicao: null, cancelamento: null })
  if (item.pedido_externo && item.status === 'resolvido') await set(ref(db, caminhoPedido(item.pedido_externo)), null).catch(() => undefined)
}

/** Só para monitoramentos antigos, com um avanço em % ainda esperando a validação do responsável. */
export async function validarProgresso(item: Item, eu: Membro, regId: string, justificativa: string) {
  const r = item.registros?.[regId]
  if (!r || r.pct == null) return
  if (!justificativa.trim()) throw new Error('Escreva a justificativa da validação.')
  const total = r.inc != null ? Math.min(100, (item.progresso ?? 0) + r.inc) : r.pct
  await update(noDe(item.org, 'itens', item.id), { [`registros/${regId}/pendente`]: false, [`registros/${regId}/validado_por`]: eu.nome, progresso: total, atualizado_em: Date.now() })
  await registrar(item, eu, { tipo: 'validacao', pct: total, texto: justificativa.trim() })
}
/** Monitoramento ainda sem etapas: registra o que foi feito (descrição obrigatória) e anexo. */
export async function registrarEntrega(item: Item, eu: Membro, texto: string, fotos: File[], local?: Local) {
  if (!texto.trim()) throw new Error('Escreva o que foi feito.')
  const anexos = fotos.length ? await enviarVarios(`itens/${item.id}`, fotos) : undefined
  await registrar(item, eu, { tipo: 'entrega', texto: texto.trim(), anexos, local }, { status: item.status === 'aberto' ? 'andamento' : item.status })
  for (const id of [item.criador, ...Object.keys(item.monitores ?? {})]) if (id !== eu.id) avisarNoItem(item, id, `Novidade em: ${item.titulo}`, `${eu.nome}: ${texto.trim()}`)
}
/* ---------------------------------------------------------------- sugestão 5 (14/12): etapas do monitoramento
 * A IA do sistema monta os cartões e as etapas (functions/etapas.js). Uma etapa só se conclui com prova (texto ou foto):
 * o app confere aqui e as regras do banco conferem de novo. A % do monitoramento é a das etapas com prova.
 */
/** Pede à IA as etapas de um monitoramento (o item pode estar na secretaria de quem recebeu). */
/** Pacotão item 9 (dono 21/12): o Nosso Time monta a proposta do Plano da gestão a partir do objetivo. */
export const montarPlano = (objetivo: string, prazo: number, pid?: string) => chamarIA<{ pid: string; estado: string }>({ tipo: 'plano', objetivo, prazo, pid })
export const gerarEtapas = (item: string, org?: string) => chamarIA<{ estado: string }>({ tipo: 'etapas', item, org_item: org || ORG })
/** % das etapas depois de uma mudança (para gravar junto em progresso; a tela calcula das etapas). */
function pctDepois(item: Item, mudar: (e: Etapas) => void) {
  const e = JSON.parse(JSON.stringify(item.etapas ?? {})) as Etapas
  mudar(e)
  return contaEtapas(e).pct
}
/** Conclui uma etapa com a prova: texto de pelo menos MIN_PROVA letras ou foto. */
export async function concluirEtapa(item: Item, eu: Membro, et: EtapaV, texto: string, fotos: File[], local?: Local, extra: Record<string, unknown> = {}) {
  const t = texto.trim()
  // projeto da Central (dono 27/12): a tarefa tem dono, só ele conclui e sempre com a justificativa escrita
  if (et.de && et.de !== eu.id) throw new Error('Só quem é dono da tarefa conclui.')
  if (et.de && t.length < MIN_PROVA) throw new Error('Escreva como você concluiu a tarefa.')
  if (!provaValida({ texto: t, anexos: fotos.length ? [{ url: 'x', nome: 'x', tipo: 'x' }] : undefined }))
    throw new Error(`Para concluir a etapa, escreva o que foi feito (pelo menos ${MIN_PROVA} letras) ou anexe uma foto.`)
  const anexos = fotos.length ? await enviarVarios(`itens/${item.id}`, fotos) : undefined
  const feito: Feito = limpo({ uid: eu.id, nome: eu.nome, em: Date.now(), prova: { texto: t || undefined, anexos } })
  const caminhoEt = `etapas/cartoes/${et.cartao}/etapas/${et.id}`
  let passou = false
  const pct = pctDepois(item, (e) => { const c = e.cartoes?.[et.cartao], x = c?.etapas?.[et.id]; if (x) x.feito = feito; passou = Boolean(item.plano?.pid) && item.formato !== 'simples' && !c?.fechada && etapaCompleta(c, genteDo(item)) })
  await registrar(item, eu, { tipo: 'etapa', pct, texto: `${et.texto}${t ? ': ' + t : ''}`, anexos, local }, {
    [`${caminhoEt}/feito`]: feito, progresso: pct, status: item.status === 'aberto' ? 'andamento' : item.status, ...(passou ? { [`etapas/cartoes/${et.cartao}/fechada`]: { em: Date.now(), uid: eu.id } } : {}), ...extra,
  })
  // a última tarefa fechou a etapa: ela passa sozinha e todos dizem o que vão fazer na próxima
  if (passou) for (const id of new Set([...genteDo(item).map((p) => p.id), item.criador])) if (id !== eu.id) avisarNoItem(item, id, `Etapa concluída: ${item.titulo}`, `Todos concluíram “${item.etapas?.cartoes?.[et.cartao]?.titulo ?? 'a etapa'}”.${id === item.criador ? '' : ' Diga o que você vai fazer na próxima.'}`)
  // comando em etapas (dono 27/12): quem mandou acompanha cada etapa concluída
  if (item.formato === 'simples' && item.criador !== eu.id) {
    const c = contaEtapas(item.etapas), n = c.feitas + 1
    void avisar(item.criador, `${n >= c.total ? 'Todas as etapas feitas' : 'Etapa concluída'}: ${item.titulo}`, `${eu.nome}: ${et.texto} (${n} de ${c.total})`, item.id)
  }
}
/** Central (dono 23/12): resposta de um toque à pergunta do projeto parado. Atualiza o projeto, fica no histórico e avisa o chefe. */
export async function responderPergunta(item: Item, eu: Membro, r: { tipo: 'sim' | 'nao' | 'problema'; texto?: string; fotos?: File[]; para?: number }) {
  const p = item.pergunta, texto = (r.texto ?? '').trim(), fotos = r.fotos ?? []
  if (!p) return
  const resposta: RespostaPergunta = limpo({ uid: eu.id, nome: eu.nome, em: Date.now(), tipo: r.tipo, para: r.para, texto: texto || undefined })
  const extra = { 'pergunta/resposta': resposta }
  const et = p.etapa && listaCartoes(item.etapas).flatMap((c) => c.etapas).find((e) => e.cartao === p.etapa!.c && e.id === p.etapa!.e)
  const onde = p.etapa ? `na etapa "${p.etapa.texto}"` : 'no projeto'
  const andando = { status: item.status === 'aberto' ? 'andamento' : item.status, ...extra }
  let recado = ''
  if (r.tipo === 'nao') {
    if (!r.para || r.para <= Date.now()) throw new Error('Escolha uma data daqui para a frente.')
    const quando = new Date(r.para).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
    recado = `${p.etapa ? `A etapa "${p.etapa.texto}" ainda não terminou` : 'Sem avanço por enquanto'}. Previsão: ${quando}${r.para > item.prazo ? ', depois do prazo do projeto' : ''}.`
    await registrar(item, eu, { tipo: 'comentario', texto: recado }, andando)
  } else {
    if (!provaValida({ texto, anexos: fotos.length ? [{ url: 'x', nome: 'x', tipo: 'x' }] : undefined })) throw new Error(`Escreva pelo menos ${MIN_PROVA} letras ou mande uma foto.`)
    if (r.tipo === 'sim' && et) await concluirEtapa(item, eu, et, texto, fotos, undefined, extra)
    else {
      const anexos = fotos.length ? await enviarVarios(`itens/${item.id}`, fotos) : undefined
      await registrar(item, eu, { tipo: r.tipo === 'sim' ? 'entrega' : 'comentario', texto: r.tipo === 'sim' ? texto || 'Foto do avanço' : `Problema ${onde}: ${texto || 'veja a foto'}`, anexos }, andando)
    }
    recado = r.tipo === 'sim' ? `${p.etapa ? `Terminou a etapa "${p.etapa.texto}"` : 'O projeto andou'}${texto ? `: ${texto}` : '.'}` : `Tem um problema ${onde}: ${texto || 'veja a foto'}`
  }
  if (item.criador !== eu.id) void avisar(item.criador, `${r.tipo === 'problema' ? 'Problema' : 'Resposta da equipe'}: ${item.titulo}`, `${eu.nome}: ${recado}`, item.id, r.tipo === 'problema')
}
/** O chefe viu o aviso antes do atraso (com ou sem cobrança): não volta a abrir. */
export const verPrevia = (item: Item) => update(noDe(item.org, 'itens', item.id), { 'previa/vista': Date.now() })
/** Desfaz uma etapa concluída (a prova continua no histórico do cartão). */
export async function desfazerEtapa(item: Item, eu: Membro, et: EtapaV) {
  const pct = pctDepois(item, (e) => { const x = e.cartoes?.[et.cartao]?.etapas?.[et.id]; if (x) delete x.feito })
  await registrar(item, eu, { tipo: 'etapa_desfeita', pct, texto: et.texto }, { [`etapas/cartoes/${et.cartao}/etapas/${et.id}/feito`]: null, progresso: pct })
}
/** Põe uma etapa num cartão (sem cartão ainda: cria o cartão "Etapas"). */
export async function adicionarEtapa(item: Item, cartao: string, texto: string) {
  const t = texto.trim().slice(0, 200)
  if (!t) return
  const cs = listaCartoes(item.etapas)
  const mud: Record<string, unknown> = { atualizado_em: Date.now() }
  let cid = cartao
  if (!cid || !cs.some((c) => c.id === cid)) {
    cid = push(no('x')).key!
    // campo por campo: o banco recusa gravar o cartão e uma etapa dentro dele na mesma vez (a primeira etapa posta à mão nunca gravava)
    mud[`etapas/cartoes/${cid}/titulo`] = 'Etapas'; mud[`etapas/cartoes/${cid}/ordem`] = cs.length + 1
  }
  const ordem = (cs.find((c) => c.id === cid)?.etapas.reduce((m, e) => Math.max(m, e.ordem), 0) ?? 0) + 1
  mud[`etapas/cartoes/${cid}/etapas/${push(no('x')).key!}`] = { texto: t, ordem }
  const pct = pctDepois(item, (e) => { e.cartoes ??= {}; e.cartoes[cid] ??= { titulo: 'Etapas', ordem: 1 }; e.cartoes[cid].etapas = { ...e.cartoes[cid].etapas, novo: { texto: t, ordem } } })
  if (item.formato !== 'simples') mud.progresso = pct
  await update(noDe(item.org, 'itens', item.id), mud)
}
/** Tira uma etapa ainda sem prova (etapa com prova não sai: desfaça antes). */
export async function tirarEtapa(item: Item, et: EtapaV) {
  if (et.feito) throw new Error('Esta etapa já tem prova. Desfaça antes de tirar.')
  const pct = pctDepois(item, (e) => { delete e.cartoes?.[et.cartao]?.etapas?.[et.id] })
  await update(noDe(item.org, 'itens', item.id), { [`etapas/cartoes/${et.cartao}/etapas/${et.id}`]: null, progresso: pct, atualizado_em: Date.now() })
}
/** Dono 25/12: quem monta as etapas também muda a ordem. Sobe ou desce uma casa dentro do mesmo cartão. */
export async function moverEtapa(item: Item, et: EtapaV, para: -1 | 1) {
  const l = listaCartoes(item.etapas).find((c) => c.id === et.cartao)?.etapas ?? [], a = l.findIndex((e) => e.id === et.id), b = a + para
  if (a < 0 || !l[b]) return
  const nova = [...l]; [nova[a], nova[b]] = [nova[b], nova[a]]
  await update(noDe(item.org, 'itens', item.id), { ...Object.fromEntries(nova.map((e, k) => [`etapas/cartoes/${et.cartao}/etapas/${e.id}/ordem`, k + 1])), atualizado_em: Date.now() })
}
/** Tira todas para montar do zero. Só enquanto nenhuma tem prova (a prova nunca se perde). */
export async function recomecarEtapas(item: Item) {
  if (contaEtapas(item.etapas).feitas) throw new Error('Já há etapa concluída. Tire ou mude uma por uma.')
  await update(noDe(item.org, 'itens', item.id), { etapas: null, progresso: 0, atualizado_em: Date.now() })
}

/** Dono 24/12: o texto da etapa e o nome do cartão também se mudam (antes só dava para pôr e tirar). Etapa com prova não muda. */
export async function mudarTextoEtapa(item: Item, et: EtapaV, texto: string) {
  const t = texto.trim().slice(0, 200)
  if (!t || t === et.texto) return
  if (et.feito) throw new Error('Esta etapa já tem prova. Desfaça antes de mudar o texto.')
  await update(noDe(item.org, 'itens', item.id), { [`etapas/cartoes/${et.cartao}/etapas/${et.id}/texto`]: t, atualizado_em: Date.now() })
}
export async function mudarNomeCartao(item: Item, cartao: string, titulo: string) {
  const t = titulo.trim().slice(0, 80)
  if (t && item.etapas?.cartoes?.[cartao] && t !== item.etapas.cartoes[cartao].titulo) await update(noDe(item.org, 'itens', item.id), { [`etapas/cartoes/${cartao}/titulo`]: t, atualizado_em: Date.now() })
}

/** B2-27: só o chefe lê as diligências (lista do painel e do comando). */
export function escutarDiligencias(f: (l: (Diligencia & { id: string })[]) => void): Unsubscribe {
  return onValue(no('diligencias'), (s) => f(Object.entries((s.val() ?? {}) as Record<string, Diligencia>).map(([id, x]) => ({ ...x, id })).filter((x) => x.aberta).sort((a, b) => b.em - a.em)), () => f([]))
}
export function escutarDiligencia(id: string, f: (d: Diligencia | null) => void): Unsubscribe {
  return onValue(no('diligencias', id), (s) => f((s.val() as Diligencia | null) ?? null), () => f(null))
}
export const encerrarDiligencia = (id: string, eu: Membro) => update(no('diligencias', id), { aberta: false, encerrada_por: eu.nome, encerrada_em: Date.now() })
export async function concluirParte(item: Item, eu: Membro, texto: string, fotos: File[]) {
  if (!texto.trim()) throw new Error('Escreva a justificativa da sua parte.')
  const anexos = fotos.length ? await enviarVarios(`itens/${item.id}`, fotos) : undefined
  await registrar(item, eu, { tipo: 'parte', texto: texto.trim(), anexos }, {
    [`participantes/${eu.id}/concluiu`]: true, [`participantes/${eu.id}/justificativa`]: texto.trim(), status: item.status === 'aberto' ? 'andamento' : item.status,
  })
}
/** Radar do secretário: cobrança escrita de follow-up em item atrasado. */
/** Quem recebe a cobrança de uid: colega marcado (não criou e não é responsável) cobra só o responsável; o chefe e quem criou cobram quem faz. */
export function cobradosPor(item: Pick<Item, 'participantes' | 'criador' | 'formato' | 'pct_parte' | 'responsavel' | 'responsavel_nome' | 'responsaveis'>, uid: string, faz = quemFaz(item)): [string, string][] {
  const resp = Object.entries(responsaveisDe(item)), comResp = (item.formato === 'simples' || Boolean(item.pct_parte)) && resp.length > 0
  const colega = comResp && Boolean(item.participantes?.[uid]) && item.criador !== uid && !resp.some(([id]) => id === uid)
  return (colega ? resp.map(([id, nome]) => [id, nome || item.participantes?.[id]?.nome || ''] as [string, string]) : faz.map(([id, p]) => [id, p.nome] as [string, string])).filter(([id]) => id !== uid)
}
export async function cobrar(item: Item, eu: Membro, texto: string, org: string | undefined = item.org, /** dono 28/12: só estas pessoas (sem isso, todos os que cuidam) */ so?: string[]) {
  if (!texto.trim()) throw new Error('Escreva a cobrança.')
  // dono 27/12: demanda já resolvida não se cobra mais (o servidor também barra o aviso)
  if (fechado(item)) throw new Error('Isso já foi resolvido: não precisa mais cobrar.')
  // Cobrança séria (dono, 06/12): fica no item com para quem foi; cada um vê uma janela vermelha até dar retorno,
  // e quem cobrou vê a hora em que cada um viu. O celular recebe com prioridade alta e o servidor reenvia em 2 horas.
  const para: Record<string, string> = {}
  // dono 27/12: colega marcado no comando cobra o responsável (quem fecha); a cobrança vai só para ele
  for (const [id, nome] of cobradosPor(item, eu.id, quemFaz(item))) if (!so || so.includes(id)) para[id] = nome
  if (so && !Object.keys(para).length) throw new Error('Escolha quem você quer cobrar.')
  const n = Object.keys(item.cobrancas ?? {}).length + 1
  const cid = push(noDe(org, 'itens', item.id, 'cobrancas')).key!
  const c: Cobranca = { uid: eu.id, nome: eu.nome, assinatura: assinatura(eu), texto: texto.trim(), em: Date.now(), n, para }
  await registrar(item, eu, { tipo: 'cobranca', texto: texto.trim() }, { ultima_cobranca: c.em, [`cobrancas/${cid}`]: c }, org)
  for (const id of Object.keys(para)) void avisar(id, `COBRANÇA: ${item.titulo}`, `${eu.nome}${n > 1 ? ` (${n}ª vez)` : ''}: "${texto.trim()}"`, item.id, true, undefined, pastaDe(item, id, org))
}
/** Quem foi cobrado: "Vi a cobrança" ou resposta rápida (vai para o histórico e avisa quem cobrou). */
export async function verCobranca(item: Item, cid: string, eu: Membro, resposta?: string, org: string | undefined = item.org) {
  const r = resposta?.trim()
  const vista = limpo({ nome: eu.nome, em: Date.now(), resposta: r || undefined })
  if (r) await registrar(item, eu, { tipo: 'comentario', texto: `Resposta à cobrança: ${r}` }, { [`cobrancas/${cid}/vistas/${eu.id}`]: vista }, org)
  else await update(noDe(org, 'itens', item.id, 'cobrancas', cid, 'vistas', eu.id), vista)
  const c = item.cobrancas?.[cid]
  if (c && c.uid !== eu.id) void avisar(c.uid, `Retorno da cobrança: ${item.titulo}`, r ? `${eu.nome}: ${r}` : `${eu.nome} viu a cobrança.`, item.id, false, undefined, pastaDe(item, c.uid, org), org || ORG)
}
/** Cobranças que esperam retorno meu, mais antigas primeiro. */
export function cobrancasPendentes(itens: Item[], uid: string) {
  const l: { item: Item; cid: string; c: Cobranca }[] = []
  for (const i of itens) for (const [cid, c] of Object.entries(i.cobrancas ?? {})) if (c.para?.[uid] && !c.vistas?.[uid] && !fechado(i)) l.push({ item: i, cid, c })
  return l.sort((a, b) => a.c.em - b.c.em)
}
/* Cancelar, Editar e Repassar (Diretriz V15): só antes da conclusão, sempre com autor, data e motivo no histórico. */
const interessados = (item: Item, eu: Membro) =>
  [...new Set([item.criador, ...Object.keys(item.participantes ?? {}), ...Object.keys(item.monitores ?? {})])].filter((id) => id !== eu.id)

export async function cancelarItem(item: Item, eu: Membro, motivo: string) {
  if (motivo.trim().length < 5) throw new Error('Escreva o motivo do cancelamento.')
  await registrar(item, eu, { tipo: 'cancelamento', texto: motivo.trim() }, { status: 'cancelado', cancelamento: { uid: eu.id, nome: eu.nome, em: Date.now(), texto: motivo.trim() } })
  for (const id of interessados(item, eu)) avisarNoItem(item, id, `Cancelado: ${item.titulo}`, `${eu.nome}: ${motivo.trim()}`)
}

/** Sugestão 3 (14/12): para de repetir. O cartão continua; só o próximo não é mais criado. Fica no histórico. */
export async function pararRepeticao(item: Item, eu: Membro) {
  if (!item.repetir) return
  await registrar(item, eu, { tipo: 'edicao', texto: `Parou de repetir (${item.repetir.freq === 'semana' ? 'era toda semana' : 'era todo mês'})` }, { repetir: null })
}

export type Edicao = Partial<Pick<Item, 'titulo' | 'descricao' | 'nivel' | 'prazo'>>
export async function editarItem(item: Item, eu: Membro, novo: Edicao, motivo: string) {
  if (motivo.trim().length < 5) throw new Error('Escreva o motivo da edição.')
  if (novo.titulo != null && novo.titulo.trim().length < 3) throw new Error('O assunto ficou muito curto.')
  const nomes: Record<string, string> = { titulo: 'Assunto', descricao: 'Descrição', nivel: 'Nível', prazo: 'Prazo' }
  const mostra = (k: string, v: unknown) => (k === 'prazo' ? new Date(v as number).toLocaleDateString('pt-BR') : String(v ?? '—'))
  const mud = Object.entries(novo).filter(([k, v]) => v !== (item as Record<string, unknown>)[k])
  if (!mud.length) throw new Error('Nada mudou.')
  const resumo = mud.map(([k, v]) => `${nomes[k]}: ${mostra(k, (item as Record<string, unknown>)[k])} → ${mostra(k, v)}`).join('; ')
  await registrar(item, eu, { tipo: 'edicao', texto: `${resumo}. Motivo: ${motivo.trim()}` }, Object.fromEntries(mud))
  for (const id of interessados(item, eu)) avisarNoItem(item, id, `Editado: ${novo.titulo ?? item.titulo}`, `${eu.nome}: ${resumo}`)
}

/** Sugestão 6 (14/12): pedir mais prazo. Quem está no comando pede uma nova data com justificativa; quem mandou é avisado. */
export async function pedirPrazo(item: Item, eu: Membro, para: number, motivo: string) {
  const m = motivo.trim(), erro = erroPedido({ de: item.prazo, para, motivo: m })
  if (erro) throw new Error(erro)
  if (item.pedido_prazo) throw new Error('Já tem um pedido de prazo aguardando resposta.')
  const em = Date.now()
  await registrar(item, eu, { tipo: 'prazo_pedido', texto: m, de: item.prazo, para }, { pedido_prazo: { uid: eu.id, nome: eu.nome, em, de: item.prazo, para, motivo: m } })
  const dias = rotuloDias(diasEntre(item.prazo, para))
  if (item.criador !== eu.id) avisarNoItem(item, item.criador, `Pedido de mais prazo: ${item.titulo}`, `${eu.nome} pede +${dias} (até ${new Date(para).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}): ${m}`, item.nivel === 'urgente')
}
/** Quem mandou (ou o chefe / ADM) aprova ou nega. Aprovar muda o prazo; negar exige o motivo. Fica no histórico. */
export async function decidirPrazo(item: Item, eu: Membro, aprovar: boolean, texto: string) {
  const p = item.pedido_prazo, t = texto.trim()
  if (!p) throw new Error('Esse pedido já foi respondido.')
  if (!aprovar && t.length < 5) throw new Error('Escreva o motivo para negar.')
  await registrar(item, eu, { tipo: aprovar ? 'prazo_aprovado' : 'prazo_negado', ...(t ? { texto: t } : {}), de: p.de, para: p.para }, { pedido_prazo: null, ...(aprovar ? { prazo: p.para } : {}) })
  const data = new Date(p.para).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
  if (p.uid !== eu.id) avisarNoItem(item, p.uid, `${aprovar ? 'Prazo aprovado' : 'Prazo negado'}: ${item.titulo}`, aprovar ? `${eu.nome} aprovou o novo prazo: ${data}${t ? '. ' + t : ''}` : `${eu.nome} negou o pedido: ${t}`)
}
/** Quem pediu pode retirar o pedido enquanto ninguém respondeu. */
export async function retirarPedidoPrazo(item: Item, eu: Membro) {
  if (!item.pedido_prazo) return
  await registrar(item, eu, { tipo: 'prazo_retirado', texto: 'Retirou o pedido de mais prazo', de: item.pedido_prazo.de, para: item.pedido_prazo.para }, { pedido_prazo: null })
}
/** Dono 27/12: quem recebeu o comando pede para fazer em etapas; quem mandou é avisado. */
export async function pedirEtapas(item: Item, eu: Membro, lista: EtapaPedida[]) {
  const erro = erroEtapas(lista, item.prazo)
  if (erro) throw new Error(erro)
  if (item.formato !== 'simples' || contaEtapas(item.etapas).total) throw new Error('Este já anda por etapas.')
  if (item.pedido_etapas) throw new Error('Já tem um pedido de etapas aguardando resposta.')
  const pedido: PedidoEtapas = { uid: eu.id, nome: eu.nome, em: Date.now(), etapas: guardarPedidas(lista) }, l = lerPedidas(pedido)
  await registrar(item, eu, { tipo: 'etapas_pedidas', texto: textoDasPedidas(pedido) }, { pedido_etapas: pedido })
  if (item.criador !== eu.id) avisarNoItem(item, item.criador, `Pedido de etapas: ${item.titulo}`, `${eu.nome} pede para fazer em ${l.length} etapas: ${cabe(textoDasPedidas(pedido))}`, item.nivel === 'urgente')
}
/** "1. Medir (até 28/12); 2. Comprar": o pedido inteiro fica escrito no histórico, mesmo se for negado. */
const textoDasPedidas = (p: PedidoEtapas) => lerPedidas(p).map((e, k) => `${k + 1}. ${e.texto}${e.prazo ? ` (até ${new Date(e.prazo).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })})` : ''}`).join('; ')
/** No aviso cabe um resumo; a lista inteira está no pedido. */
const cabe = (t: string) => (t.length > 180 ? t.slice(0, 179).trimEnd() + '…' : t)
/** Quem mandou (ou o chefe / ADM) aprova ou nega. Aprovar põe as etapas no comando; negar exige o motivo. O prazo não muda. */
export async function decidirEtapas(item: Item, eu: Membro, aprovar: boolean, texto: string) {
  const p = item.pedido_etapas, t = texto.trim()
  if (!p) throw new Error('Esse pedido já foi respondido.')
  if (!aprovar && t.length < 5) throw new Error('Escreva o motivo para negar.')
  const n = lerPedidas(p).length, mud: Record<string, unknown> = { pedido_etapas: null }
  if (aprovar) { mud['etapas/cartoes/pedido'] = cartaoAprovado(p); mud.progresso = 0 }
  await registrar(item, eu, { tipo: aprovar ? 'etapas_aprovadas' : 'etapas_negadas', texto: [aprovar ? `${n} etapas` : '', t].filter(Boolean).join('. ') }, mud)
  if (p.uid !== eu.id) avisarNoItem(item, p.uid, `${aprovar ? 'Etapas aprovadas' : 'Etapas negadas'}: ${item.titulo}`, aprovar ? `${eu.nome} aprovou as ${n} etapas. ${t || 'Abra e conclua uma por uma'}` : `${eu.nome} negou o pedido: ${t}`)
}
/** Quem pediu pode retirar o pedido enquanto ninguém respondeu. */
export async function retirarPedidoEtapas(item: Item, eu: Membro) {
  if (item.pedido_etapas) await registrar(item, eu, { tipo: 'etapas_retiradas', texto: 'Retirou o pedido de etapas' }, { pedido_etapas: null })
}
/** Repassar: troca quem executa. O prazo original continua o mesmo (não zera). */
export async function repassarItem(item: Item, eu: Membro, de: string, para: Convidado, motivo: string) {
  if (motivo.trim().length < 5) throw new Error('Escreva o motivo do repasse.')
  if (item.participantes?.[para.id]) throw new Error(`${para.nome} já está neste item.`)
  const agora = Date.now()
  const antigo = item.participantes?.[de]
  const k = push(no('x')).key!
  const mud: Record<string, unknown> = {
    ...Object.fromEntries(entraNoItem(item, eu, para, { papel: antigo?.papel ?? 'destino' }, agora)),
    [caminhoDe(item.org, 'itens', item.id, 'registros', k)]: { uid: eu.id, nome: eu.nome, em: agora, tipo: 'repasse', texto: `Repassado de ${antigo?.nome ?? '—'} para ${para.nome} (prazo mantido). Motivo: ${motivo.trim()}` },
    [caminhoDe(item.org, 'itens', item.id, 'atualizado_em')]: agora,
  }
  if (antigo) mud[caminhoDe(item.org, 'itens', item.id, 'participantes', de)] = null
  const rs = responsaveisDe(item)
  if (rs[de]) {
    const novo = { ...rs, [para.id]: para.nome }; delete novo[de]
    mud[caminhoDe(item.org, 'itens', item.id, 'responsaveis')] = novo
    mud[caminhoDe(item.org, 'itens', item.id, 'responsavel')] = Object.keys(novo)[0]
    mud[caminhoDe(item.org, 'itens', item.id, 'responsavel_nome')] = Object.values(novo).join(', ')
    if (item.plano?.financeiro?.id === de) mud[caminhoDe(item.org, 'itens', item.id, 'plano/financeiro')] = { id: para.id, nome: para.nome }
  }
  await update(ref(db), mud)
  // quem saiu perde a caixa (a pessoa não acessa mais), mas o histórico guarda o repasse
  if (antigo && de !== item.criador) await sairDaLista(item, de)
  avisarQuemEntra(item, para, `Repassado para você: ${item.titulo}`, `${eu.nome}: ${motivo.trim()}`)
  for (const id of interessados(item, eu)) if (id !== para.id && id !== de) avisarNoItem(item, id, `Repassado: ${item.titulo}`, `${antigo?.nome ?? ''} → ${para.nome}`)
}

/**
 * Central: escolhe ou troca quem cuida de um projeto, uma ou várias pessoas (dono 23/12 e 25/12). O responsável é sempre outra pessoa, nunca quem criou.
 * Quem sai deixa de ver o projeto, como no repasse. `org` = a secretaria da pessoa, quando ela não é desta pasta: o projeto passa a morar
 * lá (com o mesmo id), porque é lá que ela trabalha, e a meta continua contando com ele (planos/{pid}/fora).
 */
export async function definirResponsaveis(item: Item, eu: Membro, ms: (Pick<Membro, 'id' | 'nome'> & { org?: string })[], /** dono 28/12: qual deles lança os gastos; sem isso, continua quem já é */ fin?: string) {
  if (!ms.length) throw new Error('Escolha quem vai cuidar do projeto.')
  if (ms.some((m) => m.id === item.criador)) throw new Error('O responsável precisa ser outra pessoa, não quem criou o projeto.')
  const agora = Date.now(), antes = responsaveisDe(item), fica = new Set(ms.map((m) => m.id)), nomes = ms.map((m) => m.nome).join(', ')
  const saem = Object.keys(antes).filter((id) => !fica.has(id) && id !== item.criador && item.participantes?.[id]), entram = ms.filter((m) => !antes[m.id])
  const reg = { uid: eu.id, nome: eu.nome, em: agora, tipo: 'repasse', texto: `${ms.length === 1 ? 'Responsável' : 'Responsáveis'} pelo projeto: ${nomes}${saem.length ? ` (antes: ${Object.values(antes).filter(Boolean).join(', ')})` : ''}` }
  // o projeto da meta tem sempre um responsável financeiro, e ele é um dos responsáveis
  const caixa = item.plano?.pid ? financeiroEntre(ms, fin ?? financeiroDe(item)?.id) : null, financeiro = caixa && { id: caixa.id, nome: caixa.nome }
  if (item.plano?.pid && !financeiro) throw new Error('Escolha qual dos responsáveis lança os gastos do projeto.')
  const resp = { responsaveis: Object.fromEntries(ms.map((m) => [m.id, m.nome])), responsavel: ms[0].id, responsavel_nome: nomes }
  // dono 27/12 13h18: quem entra no lugar de quem saiu herda as tarefas abertas dele; o que já foi concluído continua no nome de quem fez
  const herda = Object.assign({}, ...saem.map((id, k) => mudancasDaTroca(item, id, entram[k]?.id))) as Record<string, unknown>
  // todos de uma secretaria só, e ninguém entregou nada ainda: o projeto passa a morar lá. Misturado, ele fica onde está
  const nova = casaDoProjeto(ms, item.org || ORG), muda = Boolean(nova) && !item.org && item.criador === eu.id && Boolean(item.plano?.pid) && !Object.keys(herda).length && !listaCartoes(item.etapas).some((c) => c.feitas > 0)
  const casa = muda ? nova : item.org || ORG, deOutra = (m: { org?: string }) => ((m.org || ORG) !== casa ? m.org || ORG : undefined)
  const parte = (m: { nome: string; org?: string }) => limpo({ nome: m.nome, papel: 'destino', adicionado_por: eu.id, em: agora, org: deOutra(m) })
  if (muda) await mudarDeCasa(item, eu, nova, { ...resp, plano: { ...item.plano!, financeiro: financeiro! }, participantes: Object.fromEntries(ms.map((m) => [m.id, parte(m)])) }, reg)
  else {
    const c = (...p: string[]) => caminhoDe(item.org, 'itens', item.id, ...p)
    const mud: Record<string, unknown> = { [c('atualizado_em')]: agora, [c('registros', push(no('x')).key!)]: reg }
    for (const [k, v] of Object.entries({ ...resp, ...(financeiro ? { 'plano/financeiro': financeiro } : {}), ...herda })) mud[c(k)] = v
    for (const m of ms) { if (deOutra(m)) mud[indiceFora(m.id, item.id)] = { org: casa, em: agora }; else mud[caminhoDe(item.org, 'caixa', m.id, item.id)] = agora; if (item.participantes?.[m.id]?.papel !== 'destino') mud[c('participantes', m.id)] = parte(m) }
    for (const id of saem) mud[c('participantes', id)] = null
    await update(ref(db), mud)
    for (const id of saem) await sairDaLista(item, id)
  }
  for (const id of saem) void avisar(id, item.titulo, `${eu.nome} passou este projeto para ${nomes}.`, undefined, false, undefined, pastaDe(item, id))
  for (const m of entram) void avisar(m.id, item.titulo, `Você é ${ms.length === 1 ? 'o responsável, escolhido' : 'um dos responsáveis, na escolha feita'} por ${eu.nome}. ${saem.length && entram.length ? 'As tarefas abertas de quem saiu agora são suas.' : 'Abra o projeto e ponha as suas tarefas na etapa.'}`, item.id, false, undefined, deOutra(m) ?? casa)
}
/** O projeto vai para a secretaria de quem vai cuidar, inteiro e com o mesmo id. Só enquanto ninguém entregou etapa: a prova fica presa a quem a mandou. */
async function mudarDeCasa(item: Item, eu: Membro, org: string, quem: { participantes: Record<string, object>; responsaveis: Record<string, string>; responsavel: string; responsavel_nome: string; plano: NonNullable<Item['plano']> }, reg: object) {
  const pid = item.plano?.pid
  if (item.criador !== eu.id || !pid || item.org) throw new Error('Só quem criou o projeto pode passar para outra secretaria.')
  if (listaCartoes(item.etapas).some((c) => c.feitas > 0)) throw new Error('Este projeto já tem etapa entregue aqui. Escolha alguém desta equipe.')
  const agora = Date.now(), { id, org: _o, ...resto } = item as Item & { org?: string }; void _o
  const deFora = Object.keys(item.participantes ?? {}).filter((uid) => item.participantes![uid].org)
  await update(ref(db), {
    ...Object.fromEntries(deFora.map((uid) => [indiceFora(uid, id), null])),
    [caminhoDe(org, 'itens', id)]: limpo({ ...resto, ...quem, monitores: undefined, radar: undefined, ciencias: undefined, cobrancas: undefined, ultima_cobranca: undefined, pedido_prazo: undefined, pedido_etapas: undefined, atualizado_em: agora, registros: { ...resto.registros, [push(no('x')).key!]: reg } }),
    ...Object.fromEntries(Object.keys(quem.participantes).map((uid) => [caminhoDe(org, 'caixa', uid, id), agora])), [['instituicoes', INST, 'comandos_enviados', eu.id, id].join('/')]: { org, titulo: item.titulo, em: agora },
    [caminho('planos', pid, 'fora', id)]: org, [caminho('itens', id)]: null, [caminho('caixa', eu.id, id)]: null,
  })
}

/** Quero Monitorar (Núcleo): acompanha o item e recebe os avisos dele, mesmo sem ter criado. */
export async function monitorar(item: Item, eu: Membro, ligar: boolean) {
  const agora = Date.now()
  const k = push(no('x')).key!
  await update(ref(db), {
    [caminhoDe(item.org, 'itens', item.id, 'monitores', eu.id)]: ligar ? eu.nome : null,
    [caminhoDe(item.org, 'itens', item.id, 'registros', k)]: { uid: eu.id, nome: eu.nome, em: agora, tipo: 'monitorar', texto: ligar ? 'Passou a monitorar' : 'Deixou de monitorar' },
    [caminho('caixa', eu.id, item.id)]: ligar ? agora : null,
    // B2-26: chefe no radar fica fixado no cartão até parar de monitorar
    ...(chefeDoRadar(eu) ? { [caminhoDe(item.org, 'itens', item.id, 'radar', eu.id)]: ligar ? rotuloRadar(eu) : null } : {}),
  })
  // B2-26: quem está no comando recebe "Esta tarefa está no radar do(a) Prefeito(a) João"
  if (ligar && chefeDoRadar(eu)) {
    const quem = [...new Set([item.criador, ...Object.keys(item.participantes ?? {})])].filter((id) => id !== eu.id)
    for (const id of quem) avisarNoItem(item, id, `Esta tarefa está no radar do(a) ${rotuloRadar(eu)}: ${item.titulo}`, eu.nome, item.nivel === 'urgente')
  }
}

export const comentar = async (item: Item, eu: Membro, texto: string, anexos?: Anexo[], marcados: Convidado[] = []) => {
  await registrar(item, eu, { tipo: 'comentario', texto, anexos })
  if (marcados.length) await marcarPeloArroba(item, eu, marcados, texto)
}
/**
 * B2-21 (dono, 06/12): quem é marcado pelo @ num comentário entra no comando (se ainda não estava), recebe o alerta
 * e o comando fica no painel dele (caixa) até ser resolvido. Quem já estava só recebe o alerta.
 */
export async function marcarPeloArroba(item: Item, eu: Membro, marcados: Convidado[], texto: string, org: string | undefined = item.org) {
  item = { ...item, org }
  const agora = Date.now()
  const mud = new Map<string, unknown>()
  // ids seguros (CodeQL: nada de chave montada com texto livre)
  const idOk = (x: string) => /^[\w-]{1,128}$/.test(x)
  if (!idOk(item.id)) return
  const novos = marcados.filter((m) => idOk(m.id) && m.id !== eu.id && m.id !== item.criador && !Object.prototype.hasOwnProperty.call(item.participantes ?? {}, m.id))
  for (const m of novos) {
    for (const [k, v] of entraNoItem(item, eu, m, { papel: 'destino', via: 'arroba' }, agora)) mud.set(k, v)
  }
  if (novos.length) {
    mud.set(caminhoDe(org, 'itens', item.id, 'registros', push(noDe(org, 'x')).key!), { uid: eu.id, nome: eu.nome, em: agora, tipo: 'apoio', texto: 'Marcou pelo @: ' + novos.map((m) => m.nome).join(', ') })
    await update(ref(db), Object.fromEntries(mud))
  }
  for (const m of marcados) if (m.id !== eu.id) avisarQuemEntra(item, m, `${eu.nome} marcou você: ${item.titulo}`, texto.slice(0, 200))
}
/* Lixeira (Diretriz V15): excluir manda para a lixeira. Fica 30 dias e o ADM pode restaurar; depois o servidor apaga de vez (functions/lixeira.js). */
export type NaLixeira = { id: string; tipo: 'item' | 'reuniao'; titulo: string; dados: Record<string, unknown>; excluido_por: string; excluido_nome: string; excluido_em: number }
const euMesmo = () => ({ uid: auth.currentUser?.uid ?? '', nome: auth.currentUser?.displayName ?? '' })
export const excluirItem = async (item: Item) => {
  const { id, ...dados } = item
  const quem = euMesmo()
  const mud: Record<string, unknown> = {
    [caminho('lixeira', `item_${id}`)]: limpo({ tipo: 'item', titulo: item.titulo, dados, excluido_por: quem.uid, excluido_nome: quem.nome, excluido_em: Date.now() }),
    [caminho('itens', id)]: null, [caminho('caixa', item.criador, id)]: null,
  }
  await update(ref(db), mud)
}
export const escutarLixeira = (f: (l: NaLixeira[]) => void) =>
  onValue(no('lixeira'), (s) => f(comId<NaLixeira>(s.val()).filter((x) => x.excluido_em > Date.now() - 30 * 864e5).sort((a, b) => b.excluido_em - a.excluido_em)), () => f([]))
export async function restaurar(x: NaLixeira) {
  const id = x.id.replace(/^(item|reuniao)_/, '')
  const mud: Record<string, unknown> = { [caminho('lixeira', x.id)]: null }
  if (x.tipo === 'item') {
    const it = x.dados as unknown as Item
    mud[caminho('itens', id)] = x.dados
    for (const u of [it.criador, ...Object.keys(it.participantes ?? {}), ...Object.keys(it.monitores ?? {})]) mud[caminho('caixa', u, id)] = Date.now()
  } else mud[caminho('reunioes', id)] = x.dados
  await update(ref(db), mud)
}
export const apagarDeVez = (x: NaLixeira) => remove(no('lixeira', x.id))

/* ---------------------------------------------------------------- reuniões */
// dono 28/12: a mesma reunião (mesmo assunto, mesma hora, mesma pessoa) não é criada duas vezes por toque repetido
const criadasAgora = new Map<string, { id: string; em: number }>()
export async function criarReuniao(eu: Membro, r: Pick<Reuniao, 'assunto' | 'pauta' | 'quando' | 'local' | 'link' | 'meta' | 'ata_de' | 'modo' | 'assuntos'>, convidados: Membro[], /** reuniões seguintes de uma série: sem um aviso para cada uma */ quieta = false) {
  const chave = `${eu.id}|${r.assunto}|${r.quando}`, ja = criadasAgora.get(chave)
  if (ja && Date.now() - ja.em < 10 * 60_000) return ja.id
  const id = push(no('reunioes')).key!
  const participantes: Reuniao['participantes'] = {}
  for (const m of convidados) participantes[m.id] = { nome: m.nome, status: 'convidado' }
  // dono 27/12: quem o chefe marca para fazer a ata já faz parte da reunião, sem precisar aceitar
  if (r.ata_de) participantes[r.ata_de.id] = { nome: r.ata_de.nome, status: 'participando' }
  await set(no('reunioes', id), limpo({ ...r, link: linkDaReuniao(r.modo, r.link, linkDaSala(INST, ORG, id)), criador: eu.id, criador_nome: eu.nome, criador_tipo: eu.tipo, criada_em: Date.now(), status: 'agendada', participantes }))
  criadasAgora.set(chave, { id, em: Date.now() })
  const verm = eu.tipo === 'secretario'
  if (!quieta) for (const m of convidados) if (m.id !== r.ata_de?.id) void avisar(m.id, verm ? `Convocação do(a) Secretário(a): ${r.assunto}` : `Convite de reunião: ${r.assunto}`, eu.nome, undefined, verm, id)
  if (!quieta && r.ata_de) avisarDaAta(eu, r.ata_de.id, r, id)
  // dono 28/12: marcou a reunião da meta, a apresentação dela já fica pronta. Não segura a tela; se não sair agora, sai ao abrir a reunião.
  // As seguintes da série esperam a vez: falam do que já tiver sido feito até lá
  if (r.meta && !quieta) void montarApres({ ...r, id, criador: eu.id, criador_nome: eu.nome, criador_tipo: eu.tipo, criada_em: Date.now(), status: 'agendada', participantes }, eu, []).catch(() => undefined)
  return id
}
const avisarDaAta = (eu: Membro, uid: string, r: Pick<Reuniao, 'assunto' | 'quando' | 'meta'>, id: string) =>
  void avisar(uid, `${daCentral(r) ? 'Você preenche a pauta e faz a ata' : 'Você faz a ata'}: ${r.assunto}`, `Você já está na reunião. Escolha de ${eu.nome}. Reunião em ${new Date(r.quando).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Dá para falar, escrever e mandar fotos e documentos.`, undefined, false, id)
/** Dono 25/12: quem chamou a reunião escolhe quem faz a ata (ou troca). A pessoa é avisada e a ata aparece na tela dela. */
export async function escolherQuemFazAta(r: Reuniao, eu: Membro, m: Membro | null, /** a pauta que o Nosso Time montou, para a pessoa já começar com ela */ pronta?: AssuntoPauta[]) {
  await update(no('reunioes', r.id), { ata_de: m ? { id: m.id, nome: m.nome } : null, ata_troca: null, ...(m && !r.assuntos && pronta?.length ? { assuntos: pronta } : {}), ...(m ? { [`participantes/${m.id}`]: { nome: m.nome, status: 'participando' } } : {}) })
  if (m && m.id !== r.ata_de?.id) avisarDaAta(eu, m.id, r, r.id)
}
/** Dono 27/12: "pode pedir substituição ou passar para outra pessoa". Passar: a outra já entra na reunião e quem chamou é avisado. */
export async function passarAta(r: Reuniao, eu: Membro, m: Membro) {
  await update(no('reunioes', r.id), { ata_de: { id: m.id, nome: m.nome }, ata_troca: null, [`participantes/${m.id}`]: { nome: m.nome, status: 'participando' }, [`participantes/${eu.id}`]: { nome: eu.nome, status: 'participando', em: Date.now() } }) // quem passou continua na reunião
  avisarDaAta(eu, m.id, r, r.id)
  if (r.criador !== eu.id && r.criador !== m.id) void avisar(r.criador, `A ata passou para ${m.nome}`, `${eu.nome} passou a ata de “${r.assunto}”. ${m.nome} já está na reunião.`, undefined, false, r.id)
}
/** Pedir substituição: quem chamou escolhe outra pessoa ou mantém. Até lá a ata continua com quem pediu. */
export async function pedirTrocaDaAta(r: Reuniao, eu: Membro, motivo: string) {
  const por = motivo.trim().slice(0, 299).replace(/([^.!?])$/, '$1.')
  await update(no('reunioes', r.id), { ata_troca: limpo({ id: eu.id, nome: eu.nome, motivo: por || undefined, em: Date.now() }) })
  void avisar(r.criador, `${eu.nome} pediu substituição na ata`, `Reunião “${r.assunto}”.${por ? ` Motivo: ${por}` : ''} Abra e escolha quem faz.`, undefined, true, r.id)
}
export const tirarPedidoDeTroca = (id: string) => update(no('reunioes', id), { ata_troca: null })
/** A pauta de quem preenche (ou de quem chamou): a lista inteira. */
export const guardarPauta = (id: string, l: AssuntoPauta[]) => update(no('reunioes', id), { assuntos: l.length ? l.map((a) => limpo(a)) : [{ t: '' }] })
/** A ata pronta, por quem ficou de fazer: grava, encerra a reunião e avisa quem chamou. */
export async function enviarAta(r: Reuniao, eu: Membro, a: { texto: string; link?: string; decisoes: DecisaoDaAta[]; arquivos: File[] }) {
  if (!a.texto.trim()) throw new Error('Escreva o resumo da reunião.')
  const novos = a.arquivos.length ? await enviarVarios('reunioes', a.arquivos) : []
  await update(no('reunioes', r.id), {
    ata: limpo({ texto: a.texto.trim(), link: a.link?.trim() || undefined, em: Date.now(), por: eu.nome, decisoes: a.decisoes.length ? a.decisoes : undefined }),
    ...(novos.length ? { anexos: [...(r.anexos ?? []), ...novos] } : {}), status: 'encerrada',
  })
  const n = a.decisoes.length
  if (r.criador !== eu.id) void avisar(r.criador, `Ata pronta: ${r.assunto}`, `${eu.nome} fez a ata.${n ? ` ${n === 1 ? 'Uma decisão espera' : `${n} decisões esperam`} você mandar.` : ''}`, undefined, false, r.id)
}
export const mudarReuniao = (id: string, campos: Record<string, unknown>) => update(no('reunioes', id), limpo(campos))
/** Dono 27/12: mudou a data, todos ficam cientes. Grava a observação, pede a resposta de novo e avisa cada um. Data igual: só grava o resto. */
export async function remarcarReuniao(r: Reuniao, eu: Pick<Membro, 'id' | 'nome'>, para: number, campos: Record<string, unknown> = {}) {
  if (!mudouData(r.quando, para)) return mudarReuniao(r.id, { ...campos, quando: r.quando })
  await mudarReuniao(r.id, { ...campos, ...camposDaMudanca(r, eu, para, Date.now()) })
  for (const uid of quemAvisar(r, eu.id)) void avisar(uid, `Mudou a data: ${r.assunto}`, `Era ${dataPorExtenso(r.quando)}. Agora é ${dataPorExtenso(para)}. Quem mudou: ${eu.nome}. Abra e responda de novo.`, undefined, r.criador_tipo === 'secretario', r.id)
}
/** Iniciar no dia marcado só abre a reunião. Em outro dia, a data passa a ser a de agora e todos são avisados na hora. */
export async function iniciarReuniao(r: Reuniao, eu: Pick<Membro, 'id' | 'nome'>) {
  const agora = Date.now()
  if (!emOutroDia(r, agora)) return mudarReuniao(r.id, { status: 'ativa' })
  await mudarReuniao(r.id, { status: 'ativa', ...camposDaMudanca(r, eu, agora, agora) })
  for (const uid of quemAvisar(r, eu.id)) void avisar(uid, `Começou hoje: ${r.assunto}`, `Estava marcada para ${dataPorExtenso(r.quando)} e ${eu.nome} iniciou agora. Abra e responda de novo.`, undefined, true, r.id)
}
export const responderReuniao = (id: string, eu: Membro, status: string, justificativa = '') =>
  set(no('reunioes', id, 'participantes', eu.id), limpo({ nome: eu.nome, status, justificativa: justificativa.trim() || undefined, em: Date.now() }))
export async function excluirReuniao(id: string) {
  const r = (await get(no('reunioes', id))).val() as Record<string, unknown> | null
  if (!r) return
  const quem = euMesmo()
  await update(ref(db), {
    [caminho('lixeira', `reuniao_${id}`)]: limpo({ tipo: 'reuniao', titulo: r.assunto, dados: r, excluido_por: quem.uid, excluido_nome: quem.nome, excluido_em: Date.now() }),
    [caminho('reunioes', id)]: null,
  })
}

/* ---------------------------------------------------------------- chat privado 1 a 1 */
/*
 * O chat fica no órgão de quem conversa. Conversa do Prefeito (Gabinete do Prefeito) com um Secretário
 * fica no órgão do Secretário: o Prefeito lê e grava lá (as regras liberam para o Gabinete da instituição).
 */
export type Conversa = { par: string; outro: string; nome: string; ultimo: string; em: number; lida: boolean; org?: string }
export const escutarConversas = (uid: string, f: (c: Conversa[]) => void, org?: string) => emEspelho() ? (f([]), () => undefined) :
  // dono 27/12 19h06: no "Entrar como" o chat da pessoa fica fechado (as regras também barram)
  // 11/12: entrada sem "outro" é sobra (só o "lida" gravado numa conversa que não existia): não é conversa
  onValue(noDe(org, 'conversas', uid), (s) => f(Object.entries((s.val() ?? {}) as Record<string, Omit<Conversa, 'par'>>).filter(([, v]) => v && v.outro).map(([k, v]) => ({ ...v, par: k, org })).sort((a, b) => b.em - a.em)), () => f([]))
export type Msg = { id: string; de: string; texto: string; em: number; anexo?: Anexo }
export const escutarMensagens = (p: string, f: (m: Msg[]) => void, org?: string) => emEspelho() ? (f([]), () => undefined) :
  onValue(noDe(org, 'chats', p, 'msgs'), (s) => f(comId<Msg>(s.val()).sort((a, b) => a.em - b.em)), () => f([]))

/** Anexo do chat (foto, PDF ou áudio): fica numa pasta que só as duas pessoas da conversa leem. */
export async function enviarAnexoChat(p: string, arquivo: Blob, nome: string, org?: string): Promise<Anexo> {
  if (arquivo.size > 15 * 1024 * 1024) throw new Error('Arquivo maior que 15 MB.')
  if (ehVideo({ type: arquivo.type, name: nome })) throw new Error(AVISO_VIDEO)
  const tipo = arquivo.type || 'application/octet-stream'
  if (!/^(image|audio)\//.test(tipo) && tipo !== 'application/pdf') throw new Error('Envie foto, PDF ou áudio.')
  const r = sref(storage, `nossotime/${INST}/${org || ORG}/chats/${p}/${Date.now()}-${nome.replace(/[^\w.-]+/g, '_').slice(-60)}`)
  await uploadBytes(r, arquivo, { contentType: tipo })
  return { url: enderecoSemChave(r.fullPath), nome, tipo } // sem chave: só as duas pessoas da conversa, pelo servidor
}
/** Dono 27/12 22h32 e 23h01: as respostas que restam a quem está abaixo nesta conversa e até quando valem (null: nenhuma aberta). */
export type Respostas = { n: number; ate: number } | null
const lerRespostas = (v: { creditos?: Record<string, unknown>; desde?: Record<string, unknown> } | null, uid: string): Respostas => {
  const n = v?.creditos?.[uid], d = v?.desde?.[uid]
  return typeof n === 'number' && typeof d === 'number' ? { n, ate: d + JANELA_RESPOSTAS } : null
}
export const escutarRespostas = (p: string, uid: string, f: (r: Respostas) => void, org?: string) => {
  if (emEspelho()) { f(null); return () => undefined }
  let c: unknown = null, d: unknown = null
  const junta = () => f(lerRespostas({ creditos: { [uid]: c }, desde: { [uid]: d } }, uid))
  const a = onValue(noDe(org, 'chats', p, 'creditos', uid), (s) => { c = s.val(); junta() }, () => { c = null; junta() })
  const b = onValue(noDe(org, 'chats', p, 'desde', uid), (s) => { d = s.val(); junta() }, () => { d = null; junta() })
  return () => { a(); b() }
}
/** Dá para responder agora? Tem resposta e as 24 horas não passaram. */
export const respostaLiberada = (r: Respostas, agora = Date.now()) => Boolean(r && r.n >= 1 && agora < r.ate)
/**
 * Dono 27/12 22h32 e 23h01: quem está abaixo gasta 1 das respostas que restam na mesma gravação, dentro das 24 horas (as regras do banco
 * conferem); quem está acima, ao mandar mensagem, abre 3 respostas por 24 horas para a outra pessoa, contadas na hora do servidor.
 * Sem o cargo do outro, nada muda aqui.
 */
export async function enviarMensagem(eu: Membro, outro: Pick<Membro, 'id' | 'nome'> & Partial<Pick<Membro, 'tipo' | 'prefeito'>>, texto: string, anexo?: Anexo, org?: string) {
  const comCargo = outro.tipo ? { tipo: outro.tipo, prefeito: outro.prefeito } : null
  const gasta = comCargo && respondeComCredito(eu, comCargo), abre = comCargo && !gasta && respondeComCredito(comCargo, eu)
  const conta = gasta ? await Promise.all(['creditos', 'desde'].map((k) => get(noDe(org, 'chats', par(eu.id, outro.id), k, eu.id)).then((x) => x.val(), () => null))) : null
  const resta = conta ? lerRespostas({ creditos: { [eu.id]: conta[0] }, desde: { [eu.id]: conta[1] } }, eu.id) : null
  if (gasta && !respostaLiberada(resta)) throw new Error(textoRespostasAcabaram(outro.nome))
  const p = par(eu.id, outro.id)
  const em = Date.now()
  const k = push(noDe(org, 'chats', p, 'msgs')).key!
  const curto = texto ? texto.slice(0, 80) : anexo?.tipo.startsWith('audio/') ? '🎤 Áudio' : anexo?.tipo.startsWith('image/') ? '📷 Foto' : '📎 Anexo'
  await update(ref(db), limpo({
    [caminhoDe(org, 'chats', p, 'msgs', k)]: { de: eu.id, texto, em, anexo },
    [caminhoDe(org, 'conversas', eu.id, p)]: { outro: outro.id, nome: outro.nome, ultimo: curto, em, lida: true },
    [caminhoDe(org, 'conversas', outro.id, p)]: { outro: eu.id, nome: eu.nome, ultimo: curto, em, lida: false },
    ...(gasta && resta ? { [caminhoDe(org, 'chats', p, 'creditos', eu.id)]: resta.n - 1 } : {}),
    // a hora do servidor ({ '.sv': 'timestamp' }) passa inteira pelo limpo
    ...(abre ? { [caminhoDe(org, 'chats', p, 'creditos', outro.id)]: RESPOSTAS_AO_CHEFE, [caminhoDe(org, 'chats', p, 'desde', outro.id)]: serverTimestamp() } : {}),
  }))
  // só contagem e horário (sem texto nem nomes), para a auditoria do Time ADM
  void update(noDe(org, 'chats_meta', p), { qtd: increment(1), em: serverTimestamp() }).catch(() => undefined)
}
export const marcarLida = (uid: string, p: string, org?: string) => emEspelho() ? Promise.resolve() : set(noDe(org, 'conversas', uid, p, 'lida'), true).catch(() => undefined)

/* ---------------------------------------------------------------- férias e substituto (sugestão 7, 14/12) */
/** Todas as férias marcadas no órgão (para o selo ao lado do nome e para a própria pessoa). */
export const escutarFerias = (f: (m: Record<string, Ferias>) => void) =>
  onValue(no('ferias'), (s) => f((s.val() ?? {}) as Record<string, Ferias>), () => f({}))
/** Marca ou muda as férias: a partir do primeiro dia, o servidor manda ao substituto o que chegar (functions/ferias.js). */
export async function salvarFerias(eu: Membro, f: { de: number; ate: number; substituto: string; substituto_nome: string }) {
  const erro = erroFerias(f, eu.id)
  if (erro) throw new Error(erro)
  await set(no('ferias', eu.id), { de: f.de, ate: f.ate, substituto: f.substituto, substituto_nome: f.substituto_nome.trim().slice(0, 120), por: eu.id, em: Date.now() })
}
/** "Voltei antes" ou "Desmarcar": as férias terminam agora (nada é apagado; fica registrado quem encerrou). */
export async function encerrarFerias(eu: Membro, f: Ferias) {
  const agora = Date.now()
  await update(no('ferias', eu.id), { de: Math.min(f.de, agora - 1000), ate: Math.min(f.ate, agora), por: eu.id, em: agora })
}

/* ---------------------------------------------------------------- avisos entre pessoas */
/* ---------------------------------------------------------------- sugestão 9 (14/12): assuntos nos cartões */
export const escutarAssuntos = (f: (l: Assunto[]) => void) =>
  onValue(no('assuntos'), (s) => f(comId<Assunto>(s.val())), () => f([]))
/** Cria um assunto na lista da secretaria e devolve o id (nunca se apaga; só se arquiva). */
export async function criarAssunto(eu: Membro, nome: string, cor: CorAssunto, existentes: Assunto[]): Promise<string> {
  const erro = erroNomeAssunto(nome, existentes)
  if (erro) throw new Error(erro)
  if (!CORES_ASSUNTO.includes(cor)) throw new Error('Escolha uma cor.')
  const r = push(no('assuntos'))
  await set(r, { nome: limparNome(nome), cor, criado_por: eu.id, em: Date.now() })
  return r.key!
}
/** Troca os assuntos do cartão (até 3) e deixa no histórico quem mudou e para quais. */
export async function mudarAssuntosItem(item: Item, eu: Membro, ids: string[], todos: Assunto[]) {
  const validos = [...new Set(ids)].filter((id) => todos.some((a) => a.id === id && !a.arquivado)).slice(0, MAX_ASSUNTOS_ITEM)
  const antes = idsDoItem(item)
  if (validos.length === antes.length && validos.every((id) => antes.includes(id))) return
  const nomes = validos.map((id) => todos.find((a) => a.id === id)!.nome)
  await registrar(item, eu, { tipo: 'edicao', texto: nomes.length ? `Assuntos: ${nomes.join(', ')}` : 'Tirou os assuntos' },
    { assuntos: validos.length ? Object.fromEntries(validos.map((id) => [id, true])) : null })
}

export type Aviso = { id: string; titulo: string; texto: string; item?: string; reuniao?: string; urgente?: boolean; em: number }
export function avisar(uid: string, titulo: string, texto: string, item?: string, urgente?: boolean, reuniao?: string, org?: string, /** a pasta do projeto, quando ele junta pessoas de secretarias diferentes */ casa?: string) {
  return push(noDe(org, 'avisos', uid), limpo({ titulo, texto, item, item_org: item ? casa : undefined, reuniao, urgente: urgente || undefined, em: Date.now() })).catch(() => undefined)
}
export function escutarAvisos(uid: string, f: (a: Aviso) => void): Unsubscribe {
  const inicio = Date.now() - 5000
  return onChildAdded(no('avisos', uid), (s) => { const a = { ...(s.val() as Aviso), id: s.key! }; if (a.em >= inicio) f(a) })
}
export async function limparAvisosAntigos(uid: string) {
  if (emEspelho()) return // entrada do dono como outra pessoa: não apaga nada dela
  const s = await get(no('avisos', uid))
  const velhos = Object.entries((s.val() ?? {}) as Record<string, Aviso>).filter(([, a]) => a.em < Date.now() - 7 * 864e5)
  if (velhos.length) await update(no('avisos', uid), Object.fromEntries(velhos.map(([k]) => [k, null])))
}
export const euId = () => auth.currentUser?.uid ?? ''

/* ---------------------------------------------------------------- Modo Prefeitura (painel único) e Sala de Comando */
/** Secretarias da prefeitura (lista mantida pelo Time ADM em instituicoes/{inst}/config/orgaos). */
/** O Gabinete do Prefeito (órgão fixo) não entra na lista de secretarias. */
export const escutarSecretarias = (f: (l: { org: string; nome: string }[]) => void) =>
  onValue(ref(db, `instituicoes/${INST}/config`), (s) => {
    const c = (s.val() ?? {}) as { orgaos?: Record<string, string>; gabinete_org?: string }
    f(Object.entries(c.orgaos ?? {}).filter(([org]) => org !== c.gabinete_org).map(([org, nome]) => ({ org, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
  }, () => f([]))
/** B2-18: esta pessoa cuida da antessala do chefe? (instituicoes/{inst}/antessala/{uid}, gravado no convite ou no Time ADM) */
export const escutarMinhaAntessala = (uid: string, f: (sim: boolean) => void) =>
  onValue(ref(db, `instituicoes/${INST}/antessala/${uid}`), (s) => f(s.exists()), () => f(false))
/** B2-18: quem cuida da antessala (só o Gabinete do chefe e o dono leem a lista toda). */
export const escutarAntessala = (f: (l: { id: string; nome: string; org: string }[]) => void) =>
  onValue(ref(db, `instituicoes/${INST}/antessala`), (s) => f(Object.entries((s.val() ?? {}) as Record<string, { nome?: string; org?: string }>).map(([id, x]) => ({ id, nome: x.nome || 'Sem nome', org: x.org || '' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))), () => f([]))
/** Qual órgão é o Gabinete do Prefeito desta instituição (o Time ADM grava). */
export const escutarOrgGabinete = (f: (org: string) => void) =>
  onValue(ref(db, `instituicoes/${INST}/config/gabinete_org`), (s) => f((s.val() as string) || ''), () => f(''))
/** Super secretaria (dono, 08/12): órgão com os mesmos poderes do Governador/Prefeito (o Time ADM grava). */
export const escutarOrgGovernanca = (f: (org: string) => void) =>
  onValue(ref(db, `instituicoes/${INST}/config/governanca_org`), (s) => f((s.val() as string) || ''), () => f(''))
/**
 * Quem entrou como Prefeito, Vice ou Gabinete do Prefeito pelo convite do órgão Gabinete passa a ver
 * todas as secretarias (as regras só aceitam se a pessoa for membro ativo desse órgão com um desses perfis).
 */
export async function garantirGabinete(eu: Membro, governanca = false) {
  if ((!ehGabinetePrefeito(eu.tipo) && !governanca) || eu.dono) return
  const r = ref(db, `instituicoes/${INST}/gabinete/${eu.id}`)
  const s = await get(r).catch(() => null)
  if (s?.val() !== true) await set(r, true).catch(() => undefined)
}
/** Secretários de todas as secretarias (chat do Prefeito: só eles aparecem). */
export type SecretarioInst = Membro & { org: string; org_nome: string }
export function escutarSecretariosDe(secs: { org: string; nome: string }[], f: (l: SecretarioInst[], online: Set<string>) => void): Unsubscribe {
  const porOrg: Record<string, SecretarioInst[]> = {}
  const onl: Record<string, Set<string>> = {}
  const emite = () => f(Object.values(porOrg).flat().sort((a, b) => a.org_nome.localeCompare(b.org_nome, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')), new Set(Object.values(onl).flatMap((x) => [...x])))
  const fins = secs.flatMap((s) => [
    onValue(ref(db, `instituicoes/${INST}/orgaos/${s.org}/membros`), (v) => {
      porOrg[s.org] = comId<Membro>(v.val()).filter((m) => m.ativo && m.tipo === 'secretario' && !m.dono).map((m) => ({ ...m, org: s.org, org_nome: s.nome }))
      emite()
    }, () => { porOrg[s.org] = []; emite() }),
    onValue(ref(db, `instituicoes/${INST}/orgaos/${s.org}/online`), (v) => { onl[s.org] = new Set(Object.keys((v.val() ?? {}) as object)); emite() }, () => undefined),
  ])
  return () => fins.forEach((x) => x())
}
/** B2-11/B2-14: todas as pessoas ativas de todas as secretarias (chat do Prefeito/Governador, Vices e Gabinete deles). */
export function escutarPessoasDe(secs: { org: string; nome: string }[], f: (l: SecretarioInst[], online: Set<string>) => void): Unsubscribe {
  const porOrg = new Map<string, SecretarioInst[]>()
  const onl = new Map<string, Set<string>>()
  const emite = () => f([...porOrg.values()].flat(), new Set([...onl.values()].flatMap((x) => [...x])))
  const fins = secs.filter((s) => /^[\w-]{1,128}$/.test(s.org)).flatMap((s) => [
    onValue(ref(db, `instituicoes/${INST}/orgaos/${s.org}/membros`), (v) => {
      porOrg.set(s.org, comId<Membro>(v.val()).filter((m) => m.ativo && !m.dono).map((m) => ({ ...m, org: s.org, org_nome: s.nome })))
      emite()
    }, () => { porOrg.set(s.org, []); emite() }),
    onValue(ref(db, `instituicoes/${INST}/orgaos/${s.org}/online`), (v) => { onl.set(s.org, new Set(Object.keys((v.val() ?? {}) as object))); emite() }, () => undefined),
  ])
  return () => fins.forEach((x) => x())
}
/** Gabinete da prefeitura: vê todas as secretarias (só o dono marca). */
export const escutarSouGabinete = (uid: string, f: (sim: boolean) => void) =>
  onValue(ref(db, `instituicoes/${INST}/gabinete/${uid}`), (s) => f(s.val() === true), () => f(false))
export const marcarGabinete = (uid: string, sim: boolean) => set(ref(db, `instituicoes/${INST}/gabinete/${uid}`), sim ? true : null)
/** Itens de outra secretaria (só leitura; as regras liberam para o Gabinete e para o Secretário dela). */
export const escutarItensDe = (org: string, f: (l: Item[] | null) => void) =>
  onValue(ref(db, `instituicoes/${INST}/orgaos/${org}/itens`), (s) => f(comId<Item>(s.val())), () => f(null))

/** B2-13: comandos que eu (topo) mandei direto para outras secretarias, ao vivo, com a secretaria de cada um. */
export function escutarComandosFora(uid: string, secs: { org: string; nome: string }[], f: (l: (Item & { org: string; org_nome: string })[]) => void): Unsubscribe {
  const por: Record<string, (Item & { org: string; org_nome: string })[]> = {}
  const emite = () => f(Object.values(por).flat())
  // só os meus (índice "criador" nas regras): não baixa a secretaria inteira
  const fins = secs.filter((s) => s.org !== ORG).map((s) => onValue(query(ref(db, `instituicoes/${INST}/orgaos/${s.org}/itens`), orderByChild('criador'), equalTo(uid)), (v) => {
    por[s.org] = comId<Item>(v.val()).filter((i) => i.criador === uid).map((i) => ({ ...i, org: s.org, org_nome: s.nome })); emite()
  }, () => { por[s.org] = []; emite() }))
  return () => fins.forEach((x) => x())
}
export const escutarItemFora = (org: string, id: string, f: (i: Item | null) => void) =>
  onValue(ref(db, `instituicoes/${INST}/orgaos/${org}/itens/${id}`), (s) => f(s.exists() ? { ...(s.val() as Item), id } : null), () => f(null))

/* ---------------------------------------------------------------- B2-15: ver a tela de um chefe (concedido pelo Time ADM) */
export type AcessoTela = { chefe: string; nome: string; tipo: Membro['tipo']; org: string; org_nome?: string; por?: string; em?: number }
export const escutarAcessoTelas = (uid: string, f: (l: AcessoTela[]) => void): Unsubscribe =>
  onValue(ref(db, `instituicoes/${INST}/acesso_telas/${uid}`), (s) => f(Object.entries((s.val() ?? {}) as Record<string, Omit<AcessoTela, 'chefe'>>).map(([chefe, v]) => ({ ...v, chefe }))), () => f([]))
export const escutarQuemVeMinhaTela = (uid: string, f: (l: { uid: string; nome: string }[]) => void): Unsubscribe =>
  onValue(ref(db, `instituicoes/${INST}/telas_compartilhadas/${uid}`), (s) => f(Object.entries((s.val() ?? {}) as Record<string, { nome: string }>).map(([u, v]) => ({ uid: u, nome: v.nome }))), () => f([]))
/** Comandos que o chefe criou em todos os órgãos (busca por criador; as regras liberam para quem pode ver a tela dele). */
export function escutarItensDoChefe(chefe: string, orgs: { org: string; nome: string }[], f: (l: (Item & { org: string; org_nome: string })[]) => void): Unsubscribe {
  const por: Record<string, (Item & { org: string; org_nome: string })[]> = {}
  const fins = orgs.map((o) => onValue(query(ref(db, `instituicoes/${INST}/orgaos/${o.org}/itens`), orderByChild('criador'), equalTo(chefe)), (v) => {
    por[o.org] = comId<Item>(v.val()).filter((i) => i.criador === chefe).map((i) => ({ ...i, org: o.org, org_nome: o.nome })); f(Object.values(por).flat())
  }, () => { por[o.org] = []; f(Object.values(por).flat()) }))
  return () => fins.forEach((x) => x())
}

/* ---------------------------------------------------------------- Modo Prefeitura: chamado para outra secretaria */
export type PedidoExterno = {
  id: string; titulo: string; descricao?: string; nivel: Item['nivel']; prazo: number
  criador: string; criador_nome: string; criador_assinatura: string; de_org: string; de_nome: string; criado_em: number
  status: 'novo' | 'aceito' | 'recusado' | 'cancelado' | 'fechado'; resposta?: string; respondido_por?: string; respondido_em?: number; item_id?: string
  // pedido feito numa vistoria do Time em Campo: fotos da vistoria e o aviso de resolvido que volta para quem pediu
  origem?: 'timeemcampo'; fotos?: string[]; resolvido?: { em: number; por: string }
  // pedido nos dois secretários e nas pessoas marcadas (dono, 11/12): aos cuidados de quem, quem está marcado (de qual lado),
  // cobranças e fechamento pelos dois secretários, e quem monitora
  para?: string; para_nome?: string; dest_nome?: string
  marcados?: Record<string, { nome: string; lado: 'origem' | 'destino'; por: string; em: number }>
  cobrancas?: Record<string, { por: string; em: number; uid: string; texto?: string }>
  fechado?: { por: string; em: number; uid: string; texto?: string }
  monitores?: Record<string, string>
}
/** Pedido com a secretaria que recebeu (onde ele mora no banco). */
export type PedidoNoBanco = PedidoExterno & { dest: string }
/** Pedido ainda em aberto: ninguém fechou, recusou ou cancelou, e o Chamado de lá não foi resolvido. */
export const pedidoAberto = (p: PedidoExterno) => (p.status === 'novo' || p.status === 'aceito') && !p.resolvido && !p.fechado
/** Chamado que nasceu de um pedido de outra secretaria: ao fechar ou reabrir, o pedido de lá fica sabendo. */
const caminhoPedido = (x: NonNullable<Item['pedido_externo']>) => `instituicoes/${INST}/orgaos/${x.org}/pedidos_externos/${x.id}/resolvido`
/** Quem abre escolhe a secretaria que vai resolver: o pedido cai na entrada dela. */
export async function enviarParaSecretaria(eu: Membro, dest: string, deNome: string, d: { titulo: string; descricao?: string; nivel: Item['nivel']; prazo: number }) {
  const id = push(ref(db, `instituicoes/${INST}/orgaos/${dest}/pedidos_externos`)).key!
  await set(ref(db, `instituicoes/${INST}/orgaos/${dest}/pedidos_externos/${id}`), limpo({
    ...d, criador: eu.id, criador_nome: eu.nome, criador_assinatura: assinatura(eu), de_org: ORG, de_nome: deNome, criado_em: Date.now(), status: 'novo',
  }))
  await set(no('pedidos_enviados', eu.id, id), { dest, titulo: d.titulo, em: Date.now() })
  return id
}
export const escutarPedidosExternos = (f: (l: PedidoExterno[]) => void) =>
  onValue(no('pedidos_externos'), (s) => f(comId<PedidoExterno>(s.val()).sort((a, b) => b.criado_em - a.criado_em)), () => f([]))
/** Aceitar: vira um Chamado normal desta secretaria, para mim. */
export async function aceitarPedido(p: PedidoExterno, eu: Membro) {
  const itemId = await criarItem(eu, { tipo: 'chamado', nivel: p.nivel, formato: 'simples', titulo: p.titulo, descricao: `${p.descricao ? p.descricao + '\n\n' : ''}Pedido de ${p.criador_assinatura} (${p.de_nome}).`, prazo: p.prazo }, [eu], [])
  await update(no('pedidos_externos', p.id), { status: 'aceito', respondido_por: eu.nome, respondido_em: Date.now(), item_id: itemId })
  // o Chamado guarda de onde veio (para avisar quando fechar) e, se veio de uma vistoria, as fotos dela. Falha aqui não desfaz o aceite.
  try {
    const mud: Record<string, unknown> = { pedido_externo: { org: ORG, id: p.id } }
    const fotos = (p.fotos ?? []).filter((u) => typeof u === 'string' && u.startsWith('https://'))
    if (fotos.length) mud[`registros/${push(no('x')).key!}`] = { uid: eu.id, nome: eu.nome, em: Date.now(), tipo: 'comentario', texto: 'Fotos da vistoria', anexos: fotos.map((url, i) => ({ url, nome: `Foto ${i + 1} da vistoria.jpg`, tipo: 'image/jpeg' })) }
    await update(no('itens', itemId), mud)
  } catch { /* o Chamado já existe; só não guarda o vínculo */ }
  return itemId
}
export async function recusarPedido(p: PedidoExterno, eu: Membro, texto: string) {
  if (!texto.trim()) throw new Error('A justificativa é obrigatória para recusar.')
  await update(no('pedidos_externos', p.id), { status: 'recusado', resposta: texto.trim(), respondido_por: eu.nome, respondido_em: Date.now() })
}
const refPedido = (p: { dest: string; id: string }, ...resto: string[]) => ref(db, ['instituicoes', INST, 'orgaos', p.dest, 'pedidos_externos', p.id, ...resto].join('/'))
/** Lista de pedidos a partir de um índice ({id: {org|dest}}), cada um ouvido onde mora. */
function escutarPorIndice(indice: ReturnType<typeof ref>, destDe: (v: Record<string, unknown>) => unknown, f: (l: PedidoNoBanco[]) => void) {
  const fins = new Map<string, () => void>()
  const atual = new Map<string, PedidoNoBanco>()
  const emitir = () => f([...atual.values()].sort((a, b) => b.criado_em - a.criado_em))
  const fimLista = onValue(indice, (s) => {
    const lista = new Map(Object.entries((s.val() ?? {}) as Record<string, Record<string, unknown>>).map(([id, v]) => [id, destDe(v)])
      .filter((x): x is [string, string] => typeof x[1] === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(x[1])))
    for (const [id, fim] of fins) if (!lista.has(id)) { fim(); fins.delete(id); atual.delete(id) }
    for (const [id, dest] of lista) if (!fins.has(id)) fins.set(id, onValue(refPedido({ dest, id }), (q) => {
      if (q.exists()) atual.set(id, { ...(q.val() as PedidoExterno), id, dest }); else atual.delete(id)
      emitir()
    }, () => { atual.delete(id); emitir() }))
    emitir()
  }, () => f([]))
  return () => { fimLista(); fins.forEach((x) => x()) }
}
/** Pedidos em que eu fui marcado(a), nas duas secretarias. */
export const escutarPedidosMarcados = (uid: string, f: (l: PedidoNoBanco[]) => void) =>
  escutarPorIndice(noInst('pedidos_marcados', uid), (v) => v.org, f)
/** Pedidos que saíram desta secretaria (o núcleo daqui acompanha). */
export const escutarPedidosSaida = (f: (l: PedidoNoBanco[]) => void) => escutarPorIndice(no('pedidos_saida'), (v) => v.dest, f)
/** O núcleo se anota na instituição para ver as pessoas das outras secretarias ao marcar alguém num pedido. */
export const anotarNucleo = (uid: string) => set(noInst('nucleos', uid), { org: ORG }).catch(() => undefined)
/** Pessoas ativas de uma secretaria (para marcar num pedido). */
export async function pessoasDe(org: string, nomeOrg: string): Promise<(Membro & { org: string; org_nome: string })[]> {
  const s = await get(ref(db, `instituicoes/${INST}/orgaos/${org}/membros`))
  return comId<Membro>(s.val()).filter((m) => m.ativo && !m.dono).map((m) => ({ ...m, org, org_nome: nomeOrg }))
}
/** Aviso de um pedido entre secretarias para quem está marcado nele (as regras conferem o pedido e o lado). */
function avisarDoPedido(p: PedidoNoBanco, uid: string, titulo: string, texto: string, urgente?: boolean) {
  const org = p.marcados?.[uid]?.lado === 'origem' ? p.de_org : p.dest
  return push(ref(db, `instituicoes/${INST}/orgaos/${org}/avisos/${uid}`), limpo({ titulo, texto, urgente: urgente || undefined, pedido: p.id, pedido_org: p.dest, em: Date.now() })).catch(() => undefined)
}
/** Os dois secretários marcam pessoas das duas secretarias; cada uma passa a ver o pedido e recebe um aviso. */
export async function marcarNoPedido(p: PedidoNoBanco, eu: Membro, pessoas: { id: string; nome: string; org: string }[]) {
  const novos = pessoas.filter((x) => !p.marcados?.[x.id])
  if (!novos.length) return
  const em = Date.now()
  await update(refPedido(p), Object.fromEntries(novos.map((x) => [`marcados/${x.id}`, { nome: x.nome, lado: x.org === p.de_org ? 'origem' : 'destino', por: eu.nome, em }])))
  const marcados = { ...p.marcados, ...Object.fromEntries(novos.map((x) => [x.id, { nome: x.nome, lado: (x.org === p.de_org ? 'origem' : 'destino') as 'origem' | 'destino', por: eu.nome, em }])) }
  for (const x of novos) {
    await set(noInst('pedidos_marcados', x.id, p.id), { org: p.dest }).catch(() => undefined)
    void avisarDoPedido({ ...p, marcados }, x.id, `Pedido entre secretarias: ${p.titulo}`, `${eu.nome} marcou você num pedido de ${p.de_nome}.`)
  }
}
/** Tirar uma pessoa do pedido: ela deixa de ver. */
export async function desmarcarNoPedido(p: PedidoNoBanco, uid: string) {
  await set(refPedido(p, 'marcados', uid), null)
  await set(noInst('pedidos_marcados', uid, p.id), null).catch(() => undefined)
}
/** Cobrar a resolução: fica no pedido e chega com urgência a quem está marcado. */
export async function cobrarPedido(p: PedidoNoBanco, eu: Membro, texto: string) {
  const t = texto.trim()
  await set(push(refPedido(p, 'cobrancas')), limpo({ por: eu.nome, em: Date.now(), uid: eu.id, texto: t || undefined }))
  const n = Object.keys(p.cobrancas ?? {}).length + 1
  for (const uid of Object.keys(p.marcados ?? {})) if (uid !== eu.id) void avisarDoPedido(p, uid, `COBRANÇA: ${p.titulo}`, `${eu.nome}${n > 1 ? ` (${n}ª vez)` : ''}${t ? `: "${t}"` : ' cobrou a resolução.'}`, true)
}
/** Fechar o pedido (os dois secretários): sai das listas de todos e quem está marcado fica sabendo. */
export async function fecharPedido(p: PedidoNoBanco, eu: Membro, texto: string) {
  const t = texto.trim()
  await update(refPedido(p), { status: 'fechado', fechado: limpo({ por: eu.nome, em: Date.now(), uid: eu.id, texto: t || undefined }) })
  for (const uid of Object.keys(p.marcados ?? {})) if (uid !== eu.id) void avisarDoPedido(p, uid, `Pedido fechado: ${p.titulo}`, `${eu.nome}${t ? `: ${t}` : ' fechou o pedido.'}`)
}
/** Monitorar: o pedido sobe para as prioridades do painel de quem monitora. */
export const monitorarPedido = (p: PedidoNoBanco, eu: Membro, ligar: boolean) => set(refPedido(p, 'monitores', eu.id), ligar ? eu.nome : null)

/** Meus pedidos para outras secretarias, com a situação de lá. */
export function escutarMeusPedidos(uid: string, f: (l: (PedidoExterno & { dest: string })[]) => void) {
  const fins: (() => void)[] = []
  const atual = new Map<string, PedidoExterno & { dest: string }>()
  const fimLista = onValue(no('pedidos_enviados', uid), (s) => {
    fins.splice(0).forEach((x) => x()); atual.clear()
    const lista = Object.entries((s.val() ?? {}) as Record<string, { dest: string; em: number }>).sort(([, a], [, b]) => b.em - a.em).slice(0, 20)
    if (!lista.length) f([])
    for (const [id, x] of lista) fins.push(onValue(ref(db, `instituicoes/${INST}/orgaos/${x.dest}/pedidos_externos/${id}`), (q) => {
      if (q.exists()) atual.set(id, { ...(q.val() as PedidoExterno), id, dest: x.dest }); else atual.delete(id)
      f([...atual.values()].sort((a, b) => b.criado_em - a.criado_em))
    }, () => undefined))
  }, () => f([]))
  return () => { fimLista(); fins.forEach((x) => x()) }
}

/** IA do app (Gemini, functions/ia.js): o servidor monta o texto com os dados do banco e confere o limite do cliente. */
const URL_IA = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/ia'
/** A próxima etapa do projeto escrita com o que cada um disse, ou com a ata (functions/proxima-etapa.js). Devolve o texto; quem grava é o app. */
export const escreverProxima = (item: string, org?: string) => chamarIA<{ titulo: string; tarefas: { de: string; texto: string }[] }>({ tipo: 'proxima_etapa', item, org_item: org || ORG })
/** A análise do time sobre a meta, ou a resposta a uma pergunta do chefe (functions/analise-meta.js). Não grava: quem grava é src/lib/analiseDados.ts. */
export const escreverAnalise = (pid: string, contas: object | null) => chamarIA<TextoAnalise>({ tipo: 'analise_meta', id: pid, contas })
export const perguntarDaMeta = (pid: string, contas: object | null, pergunta: string) => chamarIA<{ resposta: string }>({ tipo: 'analise_meta', id: pid, contas, pergunta })
/** O rascunho da palavra de abertura do livro da gestão (functions/livro-gestao.js). Não grava: o chefe lê, muda e guarda. */
export const escreverPalavra = (periodo: string, metas: { org: string; id: string; fase?: string }[]) => chamarIA<{ palavra: string }>({ tipo: 'livro_gestao', periodo, metas })
/** Uma frase curta para cada meta do filme (functions/filme-do-ano.js). Não grava: o chefe lê, muda e guarda. */
export const escreverFrases = (periodo: string, metas: { org: string; id: string; fase?: string }[]) => chamarIA<{ frases: Record<string, string> }>({ tipo: 'filme_ano', periodo, metas })
/* A apresentação de cada reunião da meta (functions/apres-reuniao.js escreve; aqui se guarda). */
export const guardarApres = (r: Pick<Reuniao, 'id' | 'apresentacao'>, eu: Membro, telas: Record<string, TelaReuniao>, x: { mudou?: boolean; primeira?: boolean }) =>
  update(no('reunioes', r.id), { apresentacao: limpo({ em: x.mudou ? r.apresentacao?.em ?? Date.now() : Date.now(), mudou: x.mudou ? Date.now() : undefined, por: eu.id, nome: eu.nome.slice(0, 120), primeira: x.primeira ?? r.apresentacao?.primeira, telas }) })
const montando: Record<string, Promise<void> | undefined> = {}
/** Escreve e guarda. Se não der para escrever agora, fica a versão simples com o que está nas metas: nenhuma reunião fica sem apresentação. */
export function montarApres(r: Reuniao, eu: Membro, todas: Reuniao[], d: Omit<Parameters<typeof telasSozinho>[0], 'assunto' | 'quando' | 'primeira'> = {}): Promise<void> {
  const ja = montando[r.id]
  if (ja) return ja
  const p = (async () => {
    const f = await chamarIA<{ telas: TelaReuniao[]; primeira: boolean }>({ tipo: 'apres_reuniao', id: r.id }).catch((e) => { if (!d.meta) throw e; return null }), primeira = f?.primeira ?? primeiraDaMeta(r, todas)
    await guardarApres(r, eu, guardarTelas(f?.telas ?? telasSozinho({ ...d, assunto: r.assunto, quando: r.quando, primeira })), { primeira })
  })().finally(() => { montando[r.id] = undefined })
  montando[r.id] = p
  return p
}
/* O índice da meta (functions/indice-meta.js): o servidor confere quem pode, grava na meta e em cada projeto dela e avisa todos. */
type DoIndice = { item: Pick<Item, 'id' | 'org'> } | { pid: string }
const ondeIndice = (x: DoIndice) => ('item' in x ? { item: x.item.id, org_item: x.item.org || ORG } : { id: x.pid })
export const ligarIndice = (x: DoIndice) => chamarIA<{ ok: true }>({ tipo: 'indice_meta', op: 'ligar', ...ondeIndice(x) })
export const escolherQuemAlimenta = (item: Item, quem: string) => chamarIA<{ ok: true }>({ tipo: 'indice_meta', op: 'quem', quem, ...ondeIndice({ item }) })
export const informarIndice = (x: DoIndice & { v: number }) => chamarIA<{ ok: true }>({ tipo: 'indice_meta', op: 'informar', v: x.v, ...ondeIndice(x) })
async function chamarIA<T>(corpo: Record<string, unknown>): Promise<T> {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Entre de novo no app.')
  const r = await fetch(URL_IA, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...corpo, inst: INST, org: ORG }) })
  const j = (await r.json().catch(() => ({}))) as T & { erro?: string }
  if (!r.ok) throw new Error(j.erro || 'Não foi possível gerar a análise agora. Tente de novo em instantes.')
  return j
}
export async function pedirIA(tipo: 'auditoria', item: string): Promise<string> {
  const j = await chamarIA<{ texto?: string }>({ tipo, item })
  if (!j.texto) throw new Error('Não foi possível gerar a análise agora. Tente de novo em instantes.')
  return j.texto
}
/** B3-20: "Veja a nossa análise" (dossiê de um quadro) e "Reunião com o time de técnicos". */
export const pedirAnalise = (quadro: string, escopo: string) => chamarIA<{ id: string }>({ tipo: 'analise', quadro, escopo })
/** Modelo A dos dados públicos (dono 23/12): "Pergunte a este dado". Responde só com os números do quadro e a fonte. */
export type RespostaDado = { pergunta: string; resposta: string; fonte: string; tem_dado: boolean }
export const perguntarAoDado = (quadro: string, escopo: string, p: { texto?: string; audio?: { mime: string; b64: string }; antes?: { pergunta: string; resposta: string }[] }) =>
  chamarIA<RespostaDado>({ tipo: 'pergunta', quadro, escopo, ...p })
export const pedirReuniao = (quadro: string, id: string, escopo: string) => chamarIA<Record<string, unknown>>({ tipo: 'reuniao', quadro, id, escopo })
/** B3-10: IA dos cartões e botões do banco do painel (previsão de atraso, explicar um número, pauta, explicar a página). */
export async function pedirIABanco(pedido: 'previsao' | 'numero' | 'pauta' | 'explicar', fonte?: string, nova = false): Promise<RespostaPainel> {
  // corte de gasto (dono 22/12): sem "nova", o servidor devolve a resposta feita hoje no mesmo órgão
  const j = await chamarIA<Partial<RespostaPainel>>({ tipo: 'banco', pedido, fonte, ...(nova ? { nova: true } : {}) })
  if (!j.texto) throw new Error('Não foi possível gerar a análise agora. Tente de novo em instantes.')
  return { texto: j.texto, editado: j.editado }
}
/** Central (dono 23/12): pergunta escrita sobre a gestão; o servidor responde só com o que está no banco. */
export async function perguntarCentral(pergunta: string): Promise<RespostaPainel> {
  const j = await chamarIA<Partial<RespostaPainel>>({ tipo: 'banco', pedido: 'perguntar', pergunta: pergunta.trim().slice(0, 300) })
  if (!j.texto) throw new Error('Não foi possível responder agora. Tente de novo em instantes.')
  return { texto: j.texto, editado: j.editado }
}
/** Comando por voz (dono 08/12, Modelo C): a IA entende a fala/texto/fotos e devolve o comando montado. Quem cria é o app. */
export type ComandoMontado = {
  transcricao: string; formato: 'simples' | 'monitoramento' | 'obra' | 'reuniao' | 'lembrete' | /** Minhas anotações (dono 27/12): só para guardar */ 'anotacao'; pessoas: string[]; responsavel: string; titulo: string; descricao: string; prazo: number
  nivel: 'normal' | 'media' | 'urgente'; local: string; duvida: string
  /** 14/12: reunião sem dia ou sem participantes volta com uma pergunta; link da reunião online; prioridade do lembrete */
  pergunta?: string; link?: string; /** "videochamada com o Marcos": sem link ainda, já entra como online */ modo?: 'online'; prioridade?: 'baixa' | 'normal' | 'alta' | 'urgente'
}
/** Timi (dono 26/12): pergunta sobre o app ou sobre os comandos volta como resposta, com os cartões que ele achou e a tela que ajuda. */
export type RespostaTimi = { formato: 'resposta'; transcricao: string; resposta: string; itens: string[]; abrir: string; /** o apoio entendeu a pergunta e pede para o app buscar o número: dado público, pente-fino ou meta */ procurar?: string }
/** Timi (dono 26/12 23h26): o que ele entendeu que é para FAZER. O formulário e a permissão ficam em src/lib/acoesTimi.ts. */
export type AcaoTimi = { formato: 'acao'; transcricao: string; resposta: string; acao: string; itens: string[]; pessoas: string[]; titulo: string; descricao: string; prazo: number; nivel: Item['nivel']; local: string; valor: string }
type CorpoVoz = { antes?: string; texto: string; audio?: { mime: string; b64: string }; fotos: { mime: string; b64: string }[]; documentos: { mime: 'application/pdf'; b64: string; nome: string }[]; pessoas: { id: string; nome: string; cargo: string; setor?: string; secretaria?: string; usuario?: string }[]; pode_obra: boolean; nome_tipo: string }
export const montarComandoVoz = (corpo: CorpoVoz) => chamarIA<ComandoMontado>({ tipo: 'comando_voz', ...corpo })
/** Dono 27/12: o agente de regras (src/lib/agente) é o titular. O servidor escreve a fala ("ouvi") e atende o que ele não soube (dono 28/12): primeiro o que o Timi já aprendeu, depois o Gemini (ou a Meta, se ligada no Time ADM). */
export type ParaOAgente = { formato: 'ouvi' | 'desligado'; transcricao: string }
export const pedirAoTimi = (corpo: CorpoVoz & { timi: PedidoTimi; /** continua a resposta anterior do apoio: não vale para a memória */ seguida?: boolean; /** a pergunta cuja resposta estava errada: sai da memória */ errada?: string }) => chamarIA<ComandoMontado | RespostaTimi | AcaoTimi | ParaOAgente>({ tipo: 'comando_voz', agente: true, ...corpo })
/** Os jeitos de pedir já aprendidos que parecem com a frase, que vai sem os nomes (jeitoNovo.ts). Dia, cartão e texto continuam nela só para comparar. */
export const jeitosParecidos = (molde: string) => chamarIA<{ jeitos: { de: string; faz: string }[] }>({ tipo: 'timi_jeito', molde }).then((r) => r.jeitos ?? [])
/** Guarda um jeito novo de pedir, ou tira o que foi entendido errado. Falhar aqui nunca atrapalha a pessoa. */
export const ensinarJeito = (jeito: { de: string; faz: string }, tirar = false) => chamarIA<{ ok: boolean }>({ tipo: 'timi_jeito', ...jeito, tirar }).catch(() => undefined)
/** O placar do Timi (dono 28/12): quantas perguntas ele resolveu sozinho e quantas ficaram sem resposta. Só números (src/lib/placarTimi.ts). */
export const contarNoPlacar = (somas: { sozinho: number; nao: number }) => chamarIA<{ ok: boolean }>({ tipo: 'timi_conta', somas })
/** Dono 25/12: a ata falada. O Nosso Time ouve e devolve o resumo e as decisões; quem faz a ata confere e muda antes de mandar. */
export type AtaMontada = { transcricao: string; resumo: string; decisoes: DecisaoDaAta[] }
/** Gravação feita em gravador ou celular (dono 25/12). O tipo sai do nome: cada aparelho dá um tipo diferente para o mesmo arquivo. */
const TIPO_AUDIO: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' }
export const GRAVACAO_MB = 300
const finalDe = (f: File) => f.name.toLowerCase().split('.').pop() ?? ''
export const problemaDaGravacao = (f: File) => (!TIPO_AUDIO[finalDe(f)] ? 'Envie a gravação em MP3, M4A ou WAV.' : f.size >= GRAVACAO_MB * 1024 * 1024 ? `A gravação passa de ${GRAVACAO_MB} MB. Envie em MP3, que fica bem menor.` : f.size < 1000 ? 'Esta gravação está vazia.' : '')
const lugarDaGravacao = (nome: string) => sref(storage, `nossotime/${INST}/${ORG}/gravacoes/${auth.currentUser?.uid}/${nome}`)
export async function enviarGravacao(f: File, andou: (pct: number) => void): Promise<string> {
  const nome = `${Date.now()}-gravacao.${finalDe(f)}`, t = uploadBytesResumable(lugarDaGravacao(nome), f, { contentType: TIPO_AUDIO[finalDe(f)] })
  t.on('state_changed', (s) => andou(Math.round((s.bytesTransferred / s.totalBytes) * 100)))
  await t
  return nome
}
export const apagarGravacao = (nome: string) => deleteObject(lugarDaGravacao(nome)).catch(() => undefined)
/** Ouvir uma reunião leva minutos. Se a internet cair, pede de novo o mesmo arquivo: o servidor devolve a ata que já saiu. */
export async function montarAtaGravacao(reuniao: string, corpo: { texto: string; gravacao: string }): Promise<AtaMontada> {
  for (let vez = 0; ; vez++) {
    try {
      const j = await chamarIA<AtaMontada & { erro?: string }>({ tipo: 'ata_voz', reuniao, ...corpo })
      if (j.erro) throw new Error(j.erro)
      if (typeof j.resumo === 'string') return j
      if (vez >= 4) throw new Error('A internet caiu antes de a ata ficar pronta. Toque de novo em “Escrever a ata”.')
    } catch (e) { if (!(e instanceof TypeError) || vez >= 4) throw e instanceof TypeError ? new Error('A internet caiu antes de a ata ficar pronta. Toque de novo em “Escrever a ata”.') : e }
    await new Promise((ok) => setTimeout(ok, 4000))
  }
}
export const montarAtaVoz = (reuniao: string, corpo: { texto: string; audio?: { mime: string; b64: string } }) =>
  chamarIA<AtaMontada>({ tipo: 'ata_voz', reuniao, ...corpo })
/** Dono 27/12: a pauta falada. Volta cada assunto, com o que decidir e quem conduz; a pessoa confere antes de guardar. */
export const montarPautaVoz = (reuniao: string, audio: { mime: string; b64: string }) => chamarIA<{ assuntos?: (AssuntoPauta & { /** o assunto que já estava na pauta */ n?: number })[] }>({ tipo: 'ata_voz', parte: 'pauta', reuniao, texto: '', audio })
/** Dono 24/12: editar o que o Nosso Time escreveu. O servidor guarda o original e quem mudou; não refaz a análise. */
export type Editado = { por: string; nome: string; em: number }
export type AcaoEditar = 'salvar' | 'original' | 'apagar'
export const editarAnalise = (parte: 'analise' | 'reuniao', acao: AcaoEditar, onde: { quadro: string; escopo: string; id: string }, dados?: unknown) =>
  chamarIA<{ ok: true }>({ tipo: 'editar', parte, acao, ...onde, ...(dados ? { dados } : {}) })
export type RespostaPainel = { texto: string; editado?: Editado }
export const editarResposta = (acao: AcaoEditar, qual: { pedido: string; fonte?: string; pergunta?: string }, texto?: string) =>
  chamarIA<Partial<RespostaPainel>>({ tipo: 'editar', parte: 'resposta', acao, ...qual, texto })
/** Avaliação do time numa diligência: só quem já podia gravar a diligência (o chefe) muda. O original fica guardado. */
export async function editarAvaliacao(id: string, eu: Membro, ia: NonNullable<Diligencia['ia']>, acao: AcaoEditar, texto?: string) {
  if (acao === 'apagar') return update(no('diligencias', id), { ia: null })
  const { original, editado: _e, ...resto } = ia
  if (acao === 'original') return update(no('diligencias', id), { ia: { ...resto, texto: original ?? ia.texto } })
  const t = (texto ?? '').trim().slice(0, 6000)
  if (!t) throw new Error('Não dá para salvar em branco. Se não quer este texto, use Apagar.')
  return update(no('diligencias', id), { ia: { ...resto, texto: t, original: original ?? ia.texto, editado: { por: eu.id, nome: eu.nome, em: Date.now() } } })
}
