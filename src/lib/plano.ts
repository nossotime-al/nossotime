/*
 * Plano da gestão (pacotão item 9, peça 1; dono 21/12, desenho Cockpit escolhido): objetivo > programas > projetos.
 * Nada de função repetida (regra do dono): cada projeto É um Monitoramento que já existe no app, com as etapas e a prova
 * de sempre (src/lib/etapas.ts), e entra na Central pelo "Colocar na central". O que é novo aqui:
 *  - o objetivo e os programas, que juntam vários monitoramentos;
 *  - a proposta do plano inteiro, montada pelo Nosso Time (functions/plano.js) e aprovada pelo chefe;
 *  - o previsto x realizado pela data; o aviso de quantos dias o projeto vai atrasar no ritmo de hoje;
 *  - o orçamento previsto de cada projeto (o gasto do portal entra na peça 2).
 * Guardado em instituicoes/{inst}/orgaos/{org}/planos/{pid}; o projeto leva itens/{id}/plano = { pid, programa, inicio, orcamento }.
 */
import { onValue, push, ref, update, type Unsubscribe } from 'firebase/database'
import { auth, db, INST, ORG, limpo } from './firebase'
import { listaCartoes, type CartaoEtapas } from './etapas'
import { fechado, percentual, type Item, type Membro } from './modelo'
import { fraseDaMeta, type MetaDoPlano } from './metaCentral'
import type { Adiada, Conclusao, Fase } from './conclusao'

const DIA = 864e5
export type ProjetoProposto = { /** de onde o projeto veio: sugerido pelo Nosso Time ou montado pela equipe (dono 23/12: "não sei de onde veio") */ veio?: 'sugestao' | 'equipe'; formato?: 'monitoramento' | 'obra'; local?: string; titulo: string; responsavel?: string; por_que?: string; inicio: number; fim: number; orcamento?: number; cartoes: Record<string, CartaoEtapas> }
export type ProgramaProposto = { nome: string; projetos: ProjetoProposto[] }
export type Plano = {
  id: string; objetivo: string; prazo: number; por: string; em: number
  estado: 'montando' | 'proposta' | 'valendo' | 'erro' | 'arquivado' | 'concluida'; erro?: string
  proposta?: { programas: ProgramaProposto[] }
  /** depois de aprovado: programas com os itens (projetos) de cada um */
  programas?: Record<string, { nome: string; ordem: number; itens?: Record<string, true> }>
  aprovado_em?: number; aprovado_por?: string
  /** projeto criado na secretaria de quem cuida: item → secretaria (src/lib/foraDoPlano.ts) */
  fora?: Record<string, string>
  /** dados públicos ligados pelo "Pôr no Plano" da tela de dados (dono 22/12) */
  dados?: Record<string, DadoNoPlano>
  /** números que a pessoa disse que não têm ligação com este objetivo (Caminho da Central, dono 23/12): não voltam como pista */
  sem_ligacao?: Record<string, number>
  /** meta primeiro (dono 23/12): o número e aonde ele tem que chegar (src/lib/metaCentral.ts) */
  meta?: MetaDoPlano; /** o dado público principal */ indicador?: string
  /** sugestões pedidas para uma meta que já vale: aprovadas, entram nela e este rascunho é arquivado */
  para?: string
  /** como a meta terminou (dono 27/12, src/lib/conclusao.ts); só o chefe grava */
  /** dono 27/12: apagada pelo chefe; o servidor tira junto as reuniões dela (functions/apagar-junto.js) */
  apagada?: { em: number; por: string; nome?: string; levou?: { reunioes: number; comandos_da_ata_ficaram: number } }
  conclusao?: Conclusao; /** as fases que passaram, quando a meta continua (dono 27/12) */ fases?: Record<string, Fase>; /** "Ainda não, seguir medindo" */ adiada?: Adiada
}
export type DadoNoPlano = { nome: string; resumo?: string; em: number; /** de que leitura pronta ele vem: o valor de hoje se atualiza sozinho no Caminho */ quadro?: string; num?: string }
/** Um dado público que pode ser ligado a um objetivo. */
export type FonteDado = { id: string; nome: string; quadro?: string; num?: string }
/** O que o item guarda do plano. */
export type NoPlano = { pid: string; programa: string; inicio: number; orcamento?: number; fim_base?: number; veio?: 'sugestao' | 'equipe'; por_que?: string; pauta?: { em: number; por: string }
  /** Central da gestão: ligações confirmadas pelo chefe (src/lib/gestao.ts) */
  lei?: { acao: string; previsto?: number; confirmado_por?: string; em?: number }; convenio?: { numero: string; objeto?: string; valor?: number; liberado?: number; fim?: string; confirmado_por?: string; em?: number } }

const noPlanos = (org = ORG) => ref(db, `instituicoes/${INST}/orgaos/${org}/planos`)
export function escutarPlanos(f: (l: Plano[]) => void): Unsubscribe {
  return onValue(noPlanos(), (s) => {
    const v = (s.val() ?? {}) as Record<string, Omit<Plano, 'id'>>
    f(Object.entries(v).filter(([, p]) => p && typeof p.objetivo === 'string').map(([id, p]) => ({ ...p, id })).sort((a, b) => b.em - a.em))
  }, () => f([]))
}

/* ------------------------------------------------------------------ contas (puras, conferidas pela trava) */

/** % que já deveria estar feito pela data (0 a 100). */
export function previsto(inicio: number, fim: number, agora = Date.now()): number {
  if (!(fim > inicio)) return agora >= fim ? 100 : 0
  return Math.max(0, Math.min(100, Math.round(((agora - inicio) / (fim - inicio)) * 100)))
}
/** % feito do projeto: as etapas com prova (ou o % do monitoramento quando não há etapas). */
export function realizado(i: Item): number {
  if (i.status === 'resolvido') return 100
  const cs = listaCartoes(i.etapas)
  const total = cs.reduce((s, c) => s + c.etapas.length, 0)
  if (total) return Math.round((cs.reduce((s, c) => s + c.feitas, 0) / total) * 100)
  return percentual(i)
}
/**
 * Dias de atraso previstos no ritmo de hoje (0 = termina no prazo). null = cedo demais para dizer.
 * Ritmo = % feito por dia desde o início; a data prevista de fim é quando o ritmo chega a 100%.
 */
export function atrasoPrevisto(feito: number, inicio: number, fim: number, agora = Date.now()): number | null {
  if (feito >= 100) return 0
  const passou = agora - inicio
  if (passou < 3 * DIA) return null
  if (feito <= 0) return agora > inicio + 0.15 * (fim - inicio) ? Math.ceil((fim - inicio) / DIA) : null
  const fimPrevisto = inicio + passou * (100 / feito)
  return Math.max(0, Math.ceil((fimPrevisto - fim) / DIA))
}
export type Leitura = { feito: number; previsto: number; atraso: number | null; e: 'bom' | 'reg' | 'pes' }
/** Situação do projeto: Péssimo se atrasado ou com atraso previsto acima de 7 dias; Regular se vai atrasar; Bom se está no ritmo. */
export function lerProjeto(i: Item, agora = Date.now()): Leitura {
  const ini = i.plano?.inicio ?? i.criado_em
  const feito = realizado(i)
  const prev = previsto(ini, i.prazo, agora)
  if (i.status === 'resolvido') return { feito: 100, previsto: prev, atraso: 0, e: 'bom' }
  const atraso = fechado(i) ? null : atrasoPrevisto(feito, ini, i.prazo, agora)
  const e = !fechado(i) && i.prazo < agora ? 'pes' : atraso != null && atraso > 7 ? 'pes' : atraso != null && atraso > 0 ? 'reg' : 'bom'
  return { feito, previsto: prev, atraso, e }
}

/* ------------------------------------------------------------------ gravar */

/** Aprova a proposta: cada projeto vira um Monitoramento (com as fases e etapas propostas, sem montar de novo), o plano
 *  passa a valer e cada projeto entra na Central de quem aprovou. Devolve os ids dos itens criados. */
export async function aprovarPlano(p: Plano, eu: Membro, programas: ProgramaProposto[], criar: (titulo: string, descricao: string, prazo: number, ordem: number, j: ProjetoProposto) => Promise<{ id: string; org?: string }>, /** a meta que já vale e recebe estes projetos */ alvo?: Plano): Promise<string[]> {
  const agora = Date.now()
  const progs: NonNullable<Plano['programas']> = {}
  const ids: string[] = []
  const mud: Record<string, unknown> = {}, fora: Record<string, string> = {}
  const pid = alvo?.id ?? p.id, objetivo = alvo?.objetivo ?? p.objetivo, ja = Object.entries(alvo?.programas ?? {})
  let k = Math.max(0, ...ja.map(([, g]) => g.ordem ?? 0))
  for (const pr of programas) {
    // grupo com o mesmo nome recebe o projeto novo, sem repetir o grupo
    const igual = ja.find(([, g]) => g.nome.trim().toLowerCase() === pr.nome.trim().toLowerCase())?.[0]
    if (!igual) k++
    let prid = igual ?? 'p' + k
    while (!igual && alvo?.programas?.[prid]) prid += 'n'
    progs[prid] = { nome: igual ? alvo!.programas![igual].nome : pr.nome, ordem: igual ? alvo!.programas![igual].ordem : k, itens: { ...(igual ? alvo!.programas![igual].itens : {}) } }
    for (const j of pr.projetos) {
      const desc = [`Meta: ${objetivo}`, `Programa: ${pr.nome}`, j.responsavel ? `Responsável: ${j.responsavel}` : '', j.por_que ?? ''].filter(Boolean).join('\n')
      const { id, org } = await criar(j.titulo, desc, j.fim, ids.length, j)
      ids.push(id)
      progs[prid].itens![id] = true
      const b = `instituicoes/${INST}/orgaos/${org || ORG}/itens/${id}`
      if (org && org !== ORG) fora[id] = org
      // fim_base = linha de base do Gantt da Central (o prazo aprovado; se o prazo mudar depois, a barra clara mostra o de antes)
      mud[`${b}/plano`] = limpo({ pid, programa: prid, inicio: Math.min(j.inicio, j.fim - DIA), orcamento: j.orcamento, fim_base: j.fim, veio: j.veio, por_que: j.por_que?.slice(0, 300) })
      if (Object.keys(j.cartoes).length) mud[`${b}/etapas`] = { cartoes: j.cartoes, ia: { estado: 'pronto', em: agora, por: eu.id } }
    }
  }
  const bp = `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}`
  if (alvo) for (const [prid, g] of Object.entries(progs)) mud[`${bp}/programas/${prid}`] = g
  else mud[`${bp}/programas`] = progs
  if (Object.keys(fora).length && !alvo) mud[`${bp}/fora`] = fora
  if (alvo) { for (const [id, org] of Object.entries(fora)) mud[`${bp}/fora/${id}`] = org; if (p.id !== pid) mud[`instituicoes/${INST}/orgaos/${ORG}/planos/${p.id}/estado`] = 'arquivado' }
  mud[`${bp}/estado`] = 'valendo'
  mud[`${bp}/aprovado_em`] = agora
  mud[`${bp}/aprovado_por`] = eu.id
  await update(ref(db), mud)
  return ids
}
/**
 * Dono 21/12 (item 9): um monitoramento solto (gestão do dia a dia) pode entrar num objetivo do Plano, na criação ou depois.
 * Não perde nada: o início continua sendo quando ele foi criado, então o previsto x realizado conta desde o começo.
 */
/** Grupo da meta que ainda não tem nenhum projeto. */
const SEM_GRUPO = 'projetos'
export async function ligarAoPlano(item: { id: string; criado_em: number; prazo?: number }, pid: string, programa: string) {
  const b = `instituicoes/${INST}/orgaos/${ORG}`
  // meta guardada sem projeto ainda: o grupo nasce com o primeiro
  if (programa === SEM_GRUPO) await update(ref(db, `${b}/planos/${pid}/programas/${SEM_GRUPO}`), { nome: 'Projetos', ordem: 0 })
  await update(ref(db), {
    [`${b}/itens/${item.id}/plano`]: limpo({ pid, programa, inicio: item.criado_em, fim_base: item.prazo }),
    [`${b}/planos/${pid}/programas/${programa}/itens/${item.id}`]: true,
  })
}
/** Opções "Objetivo · Programa" dos planos valendo, para escolher onde o monitoramento entra. */
export function destinosNoPlano(planos: Plano[]): { pid: string; programa: string; rotulo: string }[] {
  return planos.filter((p) => p.estado === 'valendo').flatMap((p) => !Object.keys(p.programas ?? {}).length ? [{ pid: p.id, programa: SEM_GRUPO, rotulo: p.objetivo }] : Object.entries(p.programas!)
    .sort((a, b) => a[1].ordem - b[1].ordem).map(([k, pr]) => ({ pid: p.id, programa: k, rotulo: `${p.objetivo} · ${pr.nome}` })))
}
export async function arquivarPlano(p: Plano) {
  await update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${p.id}`), { estado: 'arquivado' })
}
/** Dono 27/12: apagar a meta leva junto o que era dela. A marca "apagada" faz o servidor (functions/apagar-junto.js)
 *  mandar as reuniões da meta para a lixeira e tirar os avisos delas, em qualquer app e aparelho. */
export async function apagarMeta(p: Pick<Plano, 'id'>) {
  const u = auth.currentUser
  await update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${p.id}`), { estado: 'arquivado', apagada: { em: Date.now(), por: u?.uid ?? '', nome: (u?.displayName ?? '').slice(0, 120) } })
}
export const novoPid = () => push(noPlanos()).key!
export const souEu = () => auth.currentUser?.uid ?? ''

/* ------------------------------------------------------------------ simular "e se" e resumo (dono 21/12: "Incluir as duas") */

export type ProjetoSim = { id: string; titulo: string; inicio: number; prazo: number; feito: number }
/** Data em que o projeto termina no ritmo de hoje (null = cedo demais para dizer). */
export function fimNoRitmo(x: Pick<ProjetoSim, 'inicio' | 'prazo' | 'feito'>, agora = Date.now()): number | null {
  if (x.feito >= 100) return agora
  const passou = agora - x.inicio
  if (passou < 3 * DIA || x.feito <= 0) return null
  return x.inicio + passou * (100 / x.feito)
}
/**
 * Simulação: com os prazos mudados (sem gravar), quanto cada projeto passa a atrasar e quando o objetivo fica pronto.
 * O objetivo fica pronto quando o último projeto termina; "folga" é quanto sobra (ou falta, se negativo) até o prazo dele.
 */
export function simular(lista: ProjetoSim[], prazoObjetivo: number, mudancas: Record<string, number>, agora = Date.now()) {
  const projetos = lista.map((x) => {
    const prazo = mudancas[x.id] ?? x.prazo
    const fim = fimNoRitmo({ ...x, prazo }, agora)
    const atraso = fim == null ? null : Math.max(0, Math.ceil((fim - prazo) / DIA))
    return { ...x, prazo, fim, atraso, foraDoObjetivo: prazo > prazoObjetivo }
  })
  const fins = projetos.map((x) => Math.max(x.prazo, x.fim ?? x.prazo))
  const pronto = fins.length ? Math.max(...fins) : agora
  return { projetos, pronto, folga: Math.round((prazoObjetivo - pronto) / DIA) }
}

const dataBr = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
/** Resumo para a reunião: a situação do plano em três frases (texto do Nosso Time). Sem nome de cargo: serve a qualquer cliente. */
export function resumoPlano(objetivo: string, prazo: number, l: { titulo: string; feito: number; previsto: number; atraso: number | null; e: 'bom' | 'reg' | 'pes' }[], proxima?: { texto: string; projeto: string }, agora = Date.now()): string[] {
  if (!l.length) return [`A meta "${objetivo}" ainda não tem projetos valendo.`]
  const feito = Math.round(l.reduce((s, x) => s + x.feito, 0) / l.length), prev = Math.round(l.reduce((s, x) => s + x.previsto, 0) / l.length)
  const dias = Math.max(0, Math.ceil((prazo - agora) / DIA))
  const f1 = `A meta "${objetivo}" está com ${feito}% feito, contra ${prev}% previsto para hoje, e faltam ${dias} ${dias === 1 ? 'dia' : 'dias'} para o prazo (${dataBr(prazo)}).`
  const fora = l.filter((x) => x.e !== 'bom').sort((a, b) => (b.atraso ?? 0) - (a.atraso ?? 0))
  const f2 = fora.length
    ? `${l.length - fora.length} de ${l.length} projetos ${l.length - fora.length === 1 ? 'está' : 'estão'} no ritmo; o mais atrasado é ${fora[0].titulo}${fora[0].atraso ? `, que atrasa ${fora[0].atraso} ${fora[0].atraso === 1 ? 'dia' : 'dias'} no ritmo de hoje` : ''}.`
    : `Os ${l.length} projetos estão no ritmo para terminar no prazo.`
  const f3 = proxima ? `A próxima entrega é "${proxima.texto}", no projeto ${proxima.projeto}.` : 'Todas as etapas cadastradas já foram entregues.'
  return [f1, f2, f3]
}

/** Dono 22/12: "é bom pôr no dado público a opção de pôr no plano". Liga um quadro dos dados públicos a um objetivo da pasta. */
export async function porDadoNoPlano(pid: string, fonte: FonteDado, resumo?: string | null) {
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(fonte.id)) throw new Error('Dado inválido.')
  await update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}/dados`), { [fonte.id]: limpo({ nome: fonte.nome.slice(0, 120), resumo: resumo ? resumo.slice(0, 160) : null, em: Date.now(), quadro: fonte.quadro, num: fonte.num }) })
}
/** Chave, dentro do objetivo, de um número das Metas (src/telas/Metas.tsx). */
export const chaveDoNumero = (i: { id: string; painel: string }) => `${i.painel}__m_${i.id}`.slice(0, 60)
export const tirarDadoDoPlano = (pid: string, id: string) => update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}/dados`), { [id]: null })
/** Caminho da Central (dono 23/12): a pessoa confirma ou descarta a ligação de um resultado com o objetivo. */
export const semLigacao = (pid: string, id: string) => update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}/sem_ligacao`), { [id]: Date.now() })

/** Quem vem do dado público ou de um projeto novo cai direto na meta certa. */
export const abrirCaminhoEm = (pid: string) => { location.hash = '#painel/central/meta/' + encodeURIComponent(pid) }

/* ------------------------------------------------------------------ meta primeiro (dono 23/12 21h57) */
/** Guarda só a meta. Ela já vale e já aparece na Central; a gestão (projetos, quem cuida, reuniões) pode vir depois. */
export async function guardarMetaNova(objetivo: string, prazo: number, meta: MetaDoPlano): Promise<string> {
  const pid = novoPid(), agora = Date.now(), por = souEu()
  await update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}`), limpo({ objetivo: objetivo.slice(0, 300), prazo, por, em: agora, estado: 'valendo', aprovado_em: agora, aprovado_por: por, meta, indicador: meta.de === 'publico' && !meta.k?.includes(':') ? meta.k : undefined }))
  return pid
}
export const mudarMeta = (pid: string, campos: Record<string, unknown>) => update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}`), campos)
/** Meta escrita à mão: a pessoa informa o número novo e o histórico fica guardado. */
export const informarNumero = (pid: string, v: number, quem: string) => { const em = Date.now(); return mudarMeta(pid, { 'meta/atual': v, 'meta/atual_em': em, 'meta/atual_por': quem, [`meta/leituras/${em}`]: { v, em, por: quem } }) }
/** A obra criada pelo formulário (também no celular) vira uma meta: 100% das fases até o prazo. */
export async function metaDaObra(item: { id: string; criado_em: number; prazo: number }, nome: string, local?: string, dinheiro?: number) {
  const meta: MetaDoPlano = { de: 'obra', nome: nome.slice(0, 120), u: '%', casas: 0, sentido: 'subir', base: 0, meta: 100, desde: Date.now(), local: local || undefined, dinheiro }
  await ligarAoPlano(item, await guardarMetaNova(fraseDaMeta(meta), item.prazo, meta), SEM_GRUPO)
}

/* ------------------------------------------------------------------ concluir (dono 27/12: "O Nosso Time avisa e o chefe confirma") */
const semIndefinido = (c: Conclusao): Conclusao => limpo({ ...c, texto: c.texto.trim().slice(0, 1500), fotos: c.fotos ?? {} }) as Conclusao
/** Guarda como a meta terminou. Ela sai das metas em andamento e entra no histórico; os projetos ainda abertos continuam na Central, em "Sem meta". */
export const concluirMeta = (pid: string, c: Conclusao, org = ORG) => update(ref(db, `instituicoes/${INST}/orgaos/${org}/planos/${pid}`), { estado: 'concluida', conclusao: semIndefinido(c), adiada: null })
export const mudarConclusao = (pid: string, c: Conclusao, org = ORG, /** qual fase que passou; vazio = como a meta terminou */ fase?: string) => update(ref(db, `instituicoes/${INST}/orgaos/${org}/planos/${pid}`), { [fase ? `fases/${fase}` : 'conclusao']: semIndefinido(c) })
/** Volta a valer, com o mesmo número, o mesmo prazo e os mesmos projetos. */
export const reabrirMeta = (pid: string, org = ORG) => update(ref(db, `instituicoes/${INST}/orgaos/${org}/planos/${pid}`), { estado: 'valendo', conclusao: null })
export const seguirMedindo = (pid: string, a: Adiada) => mudarMeta(pid, { adiada: a })
/** A meta continua numa fase nova; as mudanças vêm de novaFase (src/lib/conclusao.ts). `limpo` tira o que está vazio, mas o null (apagar) fica. */
export const abrirFase = (pid: string, mud: Record<string, unknown>) => mudarMeta(pid, limpo(mud))
