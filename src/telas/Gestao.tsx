/*
 * Central da gestão (#painel/central, tela grande). Dono 23/12 escolheu o Modelo A "Árvore da gestão": "igual a esse site
 * [Plataforma Target], sendo que melhorado, inteligente e moderno". Abas:
 *  - Metas: é por onde a Central abre. Cada linha é uma meta andando até o prazo (src/telas/CentralMetas.tsx); tocar entra no caminho dela
 *    (src/telas/CentralCaminho.tsx) e, dali, em cada projeto (src/telas/CentralProjeto.tsx). Voltar sai um passo, para o mesmo ponto;
 *  - Histórico: as metas concluídas, ano a ano, no ciclo de cada chefe (src/telas/CentralHistorico.tsx). Concluir é em src/telas/ConcluirMeta.tsx;
 *  - Gestão: todos os projetos em lista, cronograma, mês a mês e mapa, com tudo do projeto do lado (src/telas/CentralArvore.tsx);
 *  - Acompanho: o que a pessoa mandou "Colocar na central" (src/telas/CentralAcompanho.tsx);
 *  - Reunião: pauta pronta, apresentação e decisões cobradas (src/telas/CentralReuniao.tsx);
 *  - Relatórios: a folha na tela, PDF, Excel e envio (src/telas/CentralRelatorios.tsx).
 * Criar a meta e montar a gestão dela é em #painel/central/nova (src/telas/Plano.tsx), aberto pelo botão "Nova meta".
 * Os projetos são os Monitoramentos do Plano (src/lib/plano.ts); o dado público é o das Metas; as reuniões são as do app.
 * Sem gravação de voz (dono 22/12: "a central e o plano são de tela grande, tem que escrever").
 * Funciona sem internet: a última leitura fica guardada no aparelho e a tela avisa de quando é.
 * Os textos não falam em "IA": quem analisa é o Nosso Time. Contas em src/lib/gestao.ts e src/lib/arvore.ts (travas).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { onValue, ref, set, update, push } from 'firebase/database'
import { Icone } from '../icones'
import { rotaItem, useItensFora } from '../lib/foraDoPlano'
import { auth, db, INST, ORG, limpo } from '../lib/firebase'
import { anotarNucleo } from '../lib/dados'
import { chaveDoNumero, escutarPlanos, guardarMetaNova, porDadoNoPlano, tirarDadoDoPlano, type Plano as TPlano } from '../lib/plano'
import type { Item, Membro, Reuniao } from '../lib/modelo'
import {
  DIA, chaveAcao, corDaNota, indiceGestao, lerObjetivo, lerPromessa,
  projetosDe, riscosDe, sugerirConvenio, verbaParada,
  type Estado, type LigacaoConvenio, type LigacaoLei, type ProjetoG, type Promessa, type RespostaRisco,
} from '../lib/gestao'
import { diasSemNovidade, fraseTopo, montarArvore, semObjetivo, SEM_OBJETIVO, situacaoProjeto } from '../lib/arvore'
import { fraseCaminho, resultadosDe } from '../lib/caminho'
import { fraseChegada, fraseDaMeta, fraseMetas, lerMeta, numerosDoApp, type MetaDoPlano, type Numero } from '../lib/metaCentral'
import { useLeituras, useResumo } from '../lib/leituraDado'
import { mudouDesdeVisto } from '../lib/central'
import { ehChefe, fechado, monitorado, podeCriarMeta } from '../lib/modelo'
import { fraseDoMotivo, jaConcluida, motivoDeConcluir, pedeConclusao } from '../lib/conclusao'
import { useMeuPainel } from '../lib/meuPainel'
import { CentralArvore, ehVista, PainelDoProjeto, PainelObjetivo, type Vista } from './CentralArvore'
import { CentralAcompanho, projetoNaCentral } from './CentralAcompanho'
import { BotaoLayoutCentral, CenaMetas, useVistaCentral } from './inicio/CenaMetas'
import { CentralMetas, MudarMeta, type MetaNaTela } from './CentralMetas'
import { CentralCaminho, JanelaCentral } from './CentralCaminho'
import { CentralHistorico } from './CentralHistorico'
import { AnaliseMeta } from './AnaliseMeta'
import { ConcluirMeta } from './ConcluirMeta'
import { CentralProjeto } from './CentralProjeto'
import { CentralRelatorios } from './CentralRelatorios'
import { mudouMeta } from '../lib/metaVista'
import { useIndicadoresCentral } from './Central'
import { fmt, contaMeta, useMetas, type Indicador } from './Metas'
import { useIndicador } from './banco/dados'
import { PlanoTela, type MetaPronta } from './Plano'
import { fontesDados } from './DadosTela'
import { PorCima, TelaFixa } from './TelaFixa'
import { Ajuda } from './Ajuda'
import './gestao.css'
import './tela-fixa.css'
import './central-viva.css'

export type AbaGestao = 'metas' | 'gestao' | 'acompanho' | 'relatorios' | 'historico' | 'nova'
const ABAS: { k: AbaGestao; nome: string }[] = [
  { k: 'metas', nome: 'Metas' }, { k: 'gestao', nome: 'Gestão' }, { k: 'acompanho', nome: 'Acompanho' }, { k: 'relatorios', nome: 'Relatórios' }, { k: 'historico', nome: 'Histórico' },
]
const ehAba = (x: string | undefined): x is AbaGestao => x === 'nova' || ABAS.some((a) => a.k === x)
// endereços da Central de antes (avisos e links guardados): caem na parte nova que ficou no lugar
const ANTIGOS: Record<string, Vista> = { dinheiro: 'dinheiro', riscos: 'riscos', territorio: 'mapa' }
const NOME_E: Record<Estado, string> = { bom: 'No ritmo', reg: 'Atrasando', pes: 'Atrasado' }
const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const reais = (v: number) => (Math.abs(v) >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi` : Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
const base = (org = ORG) => `instituicoes/${INST}/orgaos/${org}`
const quem = (eu: Membro) => (eu.nome || '').trim().split(/\s+/)[0] || 'Você'

/* ------------------------------------------------------------------ endereço: #painel/central/{aba}/{vista ou cartão} */
type Endereco = { aba: AbaGestao; vista: Vista; cartao?: string; /** meta aberta (caminho) */ meta?: string; /** projeto aberto */ projeto?: string; /** a tela de concluir a meta */ concluir?: boolean; /** a análise do time sobre a meta */ analise?: boolean }
export function lerEndereco(hash = location.hash): Endereco {
  const p = hash.slice(1).split('/').map((x) => { try { return decodeURIComponent(x) } catch { return x } })
  const metas: Endereco = { aba: 'metas', vista: 'lista' }
  if (p[0] !== 'painel' || p[1] !== 'central') return metas
  if (p[2] === 'meta' && p[3]) return { ...metas, meta: p[3] }
  if (p[2] === 'concluir' && p[3]) return { ...metas, meta: p[3], concluir: true }
  if (p[2] === 'analise' && p[3]) return { ...metas, meta: p[3], analise: true }
  if (p[2] === 'historico') return { ...metas, aba: 'historico', meta: p[3] || undefined }
  if (p[2] === 'projeto' && p[3]) return { ...metas, projeto: p[3] }
  if (p[2] === 'nova' || p[2] === 'plano') return { ...metas, aba: 'nova', meta: p[3] || undefined }
  if (p[2] && p[2] in ANTIGOS) return { aba: 'gestao', vista: ANTIGOS[p[2]] }
  if (p[2] === 'gestao' && (p[3] === 'metas' || p[3] === 'caminho')) return metas // endereços de antes da Central viva
  const aba = ehAba(p[2]) ? p[2] : 'metas'
  return { aba, vista: aba === 'gestao' && ehVista(p[3]) ? p[3] : 'lista', cartao: aba === 'acompanho' && p[3] ? p[3] : undefined }
}
const irAba = (a: AbaGestao) => { location.hash = '#painel/central' + (a === 'metas' ? '' : '/' + a) }
const irMeta = (id: string) => { location.hash = `#painel/central/meta/${encodeURIComponent(id)}` }
const irConcluir = (id: string) => { location.hash = `#painel/central/concluir/${encodeURIComponent(id)}` }
const irAnalise = (id: string) => { location.hash = `#painel/central/analise/${encodeURIComponent(id)}` }
const irProjeto = (id: string) => { location.hash = `#painel/central/projeto/${encodeURIComponent(id)}` }
const irNova = (pid?: string) => { location.hash = '#painel/central/nova' + (pid ? '/' + encodeURIComponent(pid) : '') }

/* ------------------------------------------------------------------ Voltar um passo e o zoom de uma tela para outra */
/** Por onde a pessoa passou dentro da Central: Voltar sai sempre para o ponto de onde ela veio. */
let trilha: string[] = [], empurrou = false
const fundo = (e: Endereco) => (e.projeto || e.concluir || e.analise ? 2 : e.meta || e.aba === 'nova' || e.cartao ? 1 : 0)
const naCentral = () => location.hash.startsWith('#painel/central')
function anotarPasso() {
  const h = location.hash, k = trilha.lastIndexOf(h)
  empurrou = k < 0
  trilha = k >= 0 ? trilha.slice(0, k + 1) : fundo(lerEndereco()) === 0 && trilha.length > 12 ? [h] : [...trilha, h]
}
function voltarUm(pai: string) {
  const antes = trilha[trilha.length - 2]
  if (antes && empurrou) history.back(); else location.hash = antes ?? pai
}
const parado = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
function useEndereco(): Endereco {
  const [end, setEnd] = useState(lerEndereco)
  useEffect(() => {
    let atual = lerEndereco(); anotarPasso()
    const f = () => {
      if (!naCentral()) return
      const novo = lerEndereco(), d = fundo(novo) - fundo(atual); atual = novo; anotarPasso()
      const doc = document as Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } }, r = document.documentElement
      if (!doc.startViewTransition || parado() || document.hidden) { setEnd(novo); return }
      r.dataset.gv = d > 0 ? 'dentro' : d < 0 ? 'fora' : 'lado'
      const v = doc.startViewTransition(() => flushSync(() => setEnd(novo)))
      void v.finished.catch(() => undefined).finally(() => { delete r.dataset.gv })
    }
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f)
  }, [])
  return end
}

/* ------------------------------------------------------------------ sem internet: guarda a última leitura no aparelho */
const CHAVE = () => `nt-gestao-${INST}-${ORG}`
type Guardado = { em: number; planos: TPlano[]; itens: Item[] }
function useSemInternet(planos: TPlano[] | null, itens: Item[]) {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b) } }, [])
  const guardado = useMemo<Guardado | null>(() => { try { return JSON.parse(localStorage.getItem(CHAVE()) || 'null') } catch { return null } }, [])
  useEffect(() => {
    if (!online || !planos || !planos.length) return
    const ids = new Set(planos.flatMap((p) => Object.values(p.programas ?? {}).flatMap((pr) => Object.keys(pr.itens ?? {}))))
    const t = setTimeout(() => { try { localStorage.setItem(CHAVE(), JSON.stringify({ em: Date.now(), planos, itens: itens.filter((i) => ids.has(i.id) || (monitorado(i) && !fechado(i))) })) } catch { /* aparelho sem espaço */ } }, 1500)
    return () => clearTimeout(t)
  }, [online, planos, itens])
  const usarGuardado = !online && Boolean(guardado) && (!planos || !planos.length || !itens.length)
  return { online, usarGuardado, guardado }
}

/* ------------------------------------------------------------------ dados gravados da gestão (riscos, promessas, índice) */
function useNo<T>(caminho: string) {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [caminho])
  return v
}

type Convenio = { numero: string; objeto: string; situacao: string; orgao: string; convenente: string; ministerio: string; valor: number; liberado: number; fim?: string; dias?: number }
type Siconfi = { periodo_rotulo?: string; areas?: Record<string, { nome: string; dotacao?: number; empenhado?: number; liquidado?: number; pago?: number; subfuncoes?: { nome: string; dotacao?: number; empenhado?: number; liquidado?: number }[] }> }
type ProgramaAberto = { nome?: string; programa?: string; orgao?: string; fim?: string; data_fim?: string; valor?: number; objeto?: string }

export function SalaGestao({ eu, itens, reunioes, ir, area, podeMetas, nomeOrg, membros, topo = false }: { eu: Membro; itens: Item[]; reunioes: Reuniao[]; ir: (h: string) => void; area: string | null; podeMetas: boolean; nomeOrg: string; membros?: Membro[]; /** vê todas as secretarias (Governador, Prefeito e o gabinete deles) */ topo?: boolean }) {
  const end = useEndereco()
  const [planosVivos, setPlanos] = useState<TPlano[] | null>(null)
  useEffect(() => escutarPlanos(setPlanos), [])
  const sem = useSemInternet(planosVivos, itens)
  const planos = sem.usarGuardado ? sem.guardado!.planos : planosVivos
  // projetos que moram na secretaria de quem cuida (o topo escolheu um secretário) entram na conta da Central
  const deFora = useItensFora(topo ? planosVivos : null)
  const itensUsados = useMemo(() => (sem.usarGuardado ? sem.guardado!.itens : deFora.length ? [...itens, ...deFora] : itens), [sem.usarGuardado, sem.guardado, itens, deFora])
  const agora = Date.now()
  // dono 23/12 16h49: tudo que é monitorado vem sozinho para cá; o que não tem objetivo entra no grupo "Sem objetivo"
  const soltos = useMemo(() => (planos ? semObjetivo(planos, itensUsados) : null), [planos, itensUsados])
  const planosVivosCom = useMemo(() => [...(planos ?? []), ...(soltos ? [soltos] : [])], [planos, soltos])
  const projs = useMemo(() => projetosDe(planosVivosCom, itensUsados, agora), [planosVivosCom, itensUsados]) // eslint-disable-line react-hooks/exhaustive-deps
  const ind = useIndicadoresCentral(area), paginasDaArea = useMemo(() => fontesDados(area).map((f) => f.id as string), [area])
  const metas = useMetas()
  const respostas = useNo<Record<string, RespostaRisco>>(`${base()}/riscos`) ?? {}
  const promessasNo = useNo<Record<string, Omit<Promessa, 'id'>>>(`${base()}/promessas`)
  const promessas = useMemo(() => Object.entries(promessasNo ?? {}).filter(([, p]) => p && !p.tirada_em).map(([id, p]) => ({ ...p, id })), [promessasNo])
  // resultado: o caminho da meta (Metas) de cada dado público ligado a um objetivo
  const resultados = useMemo(() => (planos ?? []).filter((p) => p.estado === 'valendo').flatMap((p) => {
    const id = (p as TPlano & { indicador?: string }).indicador; const i = ind.find((x) => x.id === id); const m = id ? metas?.[id] : undefined
    return i && m ? [contaMeta(m, i.atual, i.sentido).p] : []
  }), [planos, ind, metas])
  const indice = indiceGestao(projs, resultados)
  // o índice de cada dia fica guardado para comparar com a semana passada (gravado por quem abre a central)
  const historico = useNo<Record<string, number>>(`${base()}/gestao_indice`)
  useEffect(() => {
    if (!indice || sem.usarGuardado) return
    const dia = new Date().toISOString().slice(0, 10)
    if (historico && historico[dia] === indice.valor) return
    void update(ref(db, `${base()}/gestao_indice`), { [dia]: indice.valor }).catch(() => undefined)
  }, [indice?.valor, historico, sem.usarGuardado]) // eslint-disable-line react-hooks/exhaustive-deps
  const semana = useMemo(() => {
    if (!historico || !indice) return null
    const alvo = new Date(Date.now() - 7 * DIA).toISOString().slice(0, 10)
    const dias = Object.keys(historico).filter((d) => d <= alvo).sort()
    return dias.length ? indice.valor - historico[dias[dias.length - 1]] : null
  }, [historico, indice])

  const aba = end.aba
  const meu = useMeuPainel()
  const arv = useMemo(() => montarArvore(planosVivosCom, projs), [planosVivosCom, projs])
  const frase = useMemo(() => fraseTopo(arv, projs), [arv, projs])
  const resumo = useResumo(area)
  const rs = useMemo(() => resultadosDe(resumo ?? [], area), [resumo, area])
  const podeMeta = topo || podeMetas ? 'todas' as const : eu.tipo === 'secretario' && area ? 'pasta' as const : null
  const extras: ExtrasPlano = { projs, ind, metas, promessas, podeMetas, quem: quem(eu), comMeta: [...Object.keys(metas ?? {}), ...(planos ?? []).flatMap((p) => (p.estado === 'valendo' && p.meta?.k ? [p.meta.k] : []))] }
  // todas as metas: as que têm gestão e as dos Dados públicos que ainda não têm (dono 23/12: "meta primeiro, gestão depois")
  const doApp = useMemo(() => numerosDoApp(itensUsados), [itensUsados])
  // a meta criada a partir de um número lido na tela do dado se atualiza com a leitura dele
  const kLidos = useMemo(() => (planos ?? []).flatMap((p) => (p.estado === 'valendo' && p.meta?.k?.startsWith('lido:') ? [p.meta.k] : [])), [planos])
  const lidos = useLeituras(kLidos.map((k) => k.split(':')[1]))
  const numeros = useMemo(() => [...ind, ...doApp, ...kLidos.flatMap((k): Numero[] => { const [, q, ...id] = k.split(':'), l = lidos[q], n = l?.numeros?.find((x) => x.id === id.join(':') || x.alias?.includes(id.join(':'))); return n ? [{ id: k, nome: n.nome, curto: n.nome, grupo: '', fonte: l!.fonte, u: n.u === '%' ? '%' : '', casas: n.casas ?? 0, sentido: n.bom === 'cai' ? 'descer' : 'subir', atual: n.valor }] : [] })], [ind, doApp, kLidos, lidos])
  const lista = useMemo<MetaNaTela[]>(() => {
    const com = arv.filter((o) => o.p.id !== SEM_OBJETIVO), usados = new Set(com.flatMap((o) => [o.p.indicador, o.p.meta?.de === 'publico' ? o.p.meta.k : undefined]).filter(Boolean))
    const publicas = ind.filter((i) => metas?.[i.id] && !usados.has(i.id) && !jaConcluida(planos ?? [], i.id, metas[i.id].em ?? metas[i.id].desde)).map((i) => ({ p: { id: '_ind_' + i.id, objetivo: i.nome, prazo: new Date(metas![i.id].ate, 11, 31, 18).getTime(), por: '', em: metas![i.id].desde, estado: 'valendo', indicador: i.id } as TPlano, ps: [], programas: [] }))
    return [...com, ...publicas].map((o) => ({ o, m: lerMeta(o.p, o.ps, numeros, metas) }))
  }, [arv, ind, metas, numeros, planos])
  // dono 27/12: a meta que bateu o número, terminou os projetos ou venceu espera o chefe concluir
  const chefe = ehChefe(eu.tipo)
  // dono 27/12: só os chefes e a super secretaria criam meta
  const criaMeta = podeCriarMeta(eu)
  const prontas = useMemo(() => (chefe ? lista.flatMap(({ o, m }) => { const motivo = motivoDeConcluir(m, o.ps.map((x) => x.i.status)); return pedeConclusao(motivo, o.p.adiada) ? [{ id: o.p.id, frase: fraseDoMotivo(motivo!, m.titulo.replace(/\.$/, '')) }] : [] }) : []), [chefe, lista])
  // o aviso da aba conta também as metas que mudaram desde o último Ciente
  const mudaram = Object.values(meu.central ?? {}).filter((c) => mudouDesdeVisto(c) && !projetoNaCentral(c, itensUsados)).length + lista.filter(({ m }) => mudouMeta(m, meu.metasVistas?.[m.id])).length
  const projeto = end.projeto ? projs.find((x) => x.i.id === end.projeto) : undefined
  const solta = arv.find((o) => o.p.id === SEM_OBJETIVO)
  const aberta = end.aba === 'metas' && end.meta ? lista.find((x) => x.o.p.id === end.meta) ?? (end.meta === SEM_OBJETIVO && solta ? { o: solta, m: lerMeta(solta.p, solta.ps, numeros, metas) } : undefined) : undefined
  // aviso antigo de uma meta que já foi concluída: abre como ela terminou
  const jaFoi = end.aba === 'metas' && end.meta && !aberta && planos?.some((p) => p.id === end.meta && p.estado === 'concluida') ? end.meta : null
  useEffect(() => { if (jaFoi) location.replace(`#painel/central/historico/${encodeURIComponent(jaFoi)}`) }, [jaFoi])
  const vistaMetas = useVistaCentral()
  const [simulando, setSimulando] = useState<string | null>(null)
  const aoSimular = useCallback((t: string | null) => setSimulando(t), [])
  const [historia, setHistoria] = useState<[string, string] | null>(null), aoFrase = useCallback((f: [string, string] | null) => setHistoria(f), [])
  const [pedido, setPedido] = useState<string | null>(null)
  const [escolhendo, setEscolhendo] = useState(false)
  const [mudando, setMudando] = useState(false), [vendo, setVendo] = useState(false)
  useEffect(() => { setMudando(false); setVendo(false) }, [end])
  const esperando = (planos ?? []).filter((p) => p.estado === 'proposta')
  const entrar = (id: string, em?: { x: number; y: number }) => { const r = document.documentElement.style; r.setProperty('--zx', `${em ? Math.round((em.x / innerWidth) * 100) : 50}%`); r.setProperty('--zy', `${em ? Math.round((em.y / innerHeight) * 100) : 50}%`); irMeta(id) }
  // meta dos Dados públicos sem gestão: a gestão nasce com o mesmo número, a mesma meta e o mesmo prazo
  const [erro, setErro] = useState('')
  const montar = async (x: MetaNaTela) => {
    if (!x.o.p.id.startsWith('_ind_')) { if (x.o.p.id !== SEM_OBJETIVO || criaMeta) irNova(x.o.p.id === SEM_OBJETIVO ? undefined : x.o.p.id); return }
    if (!criaMeta) return
    const i = ind.find((y) => y.id === x.o.p.indicador), mt = i && metas?.[i.id]; if (!i || !mt) return
    setErro('')
    const m: MetaDoPlano = { de: 'publico', k: i.id, nome: i.nome, u: i.u, casas: i.casas, sentido: mt.meta < mt.base ? 'descer' : 'subir', base: mt.base, meta: mt.meta, desde: mt.desde }
    try { irNova(await guardarMetaNova(fraseDaMeta(m), x.o.p.prazo, m)) } catch { setErro('Não deu para começar a gestão agora. Tente de novo.') }
  }
  /** A meta feita aqui sobre um dado público aparece também nas Metas dos Dados públicos, para quem pode pôr meta nele. */
  const porMetaPublica = async (k: string, m: MetaPronta) => {
    const uid = auth.currentUser?.uid; if (!uid || !podeMeta || !criaMeta || (podeMeta === 'pasta' && metas?.[k] && metas[k].org !== ORG)) return
    if (podeMeta === 'pasta') await anotarNucleo(uid)
    await set(ref(db, `instituicoes_extensoes/${INST}/metas/${k}`), { meta: m.meta.meta, ate: new Date(m.prazo).getFullYear(), base: m.meta.base, desde: m.meta.desde, por: uid, em: Date.now(), ...(podeMeta === 'pasta' ? { org: ORG } : metas?.[k]?.org ? { org: metas[k].org } : {}) })
  }
  const lendo = planos === null && !sem.usarGuardado
  const pai = end.projeto ? `#painel/central/meta/${encodeURIComponent(projeto?.plano.id ?? '')}` : end.cartao ? '#painel/central/acompanho' : '#painel/central'
  const pedeVoltar = Boolean(end.meta || end.projeto || end.cartao) && aba !== 'nova' && aba !== 'historico'
  const fora = projeto ? projs.filter((y) => y.plano.id === projeto.plano.id && situacaoProjeto(y).e !== 'bom').sort((a, b) => (b.l.atraso ?? 0) - (a.l.atraso ?? 0))[0] : undefined
  const [titulo, apoio] = lendo ? ['Lendo a gestão…', ''] : projeto ? [projeto.i.titulo, projeto.plano.id === SEM_OBJETIVO ? 'Ainda não ajuda nenhuma meta.' : `Meta: ${projeto.plano.objetivo}`]
    : aberta ? (aberta.o.p.id === SEM_OBJETIVO ? [fraseCaminho(aberta.o).titulo, fraseCaminho(aberta.o).apoio] : [simulando ?? fraseChegada(aberta.m), `${aberta.m.titulo.replace(/\.$/, '')}.${aberta.o.ps.length ? ` ${fraseCaminho(aberta.o).titulo}` : ''}`])
    : aba === 'acompanho' ? ['O que eu acompanho', 'Suas metas entram sozinhas. O que mudou pisca até você dar ciente.'] : aba === 'relatorios' ? ['Relatórios', 'Veja na tela, baixe ou envie para quem acompanha.'] : aba === 'historico' ? (historia ?? ['Histórico', ''])
    : aba === 'metas' ? [fraseMetas(lista.map((x) => x.m)), lista.length ? (vistaMetas ? 'Escolha uma meta e entre nela.' : 'Toque numa meta para entrar nela. O pontilhado é a conta do ritmo de hoje.') : 'Primeiro a meta. Depois, o que fazer para chegar lá.'] : [frase.titulo, null]
  const sumiu = !lendo && ((end.aba === 'metas' && end.meta && !aberta) || (end.projeto && !projeto))
  return (
    <TelaFixa className="gs ca gv" data-tela="central-gestao">
      {aba !== 'nova' && <header className="ca-topo">
        <div className={pedeVoltar ? 'gv-com-voltar' : ''}>
          {pedeVoltar && <button type="button" className="gv-voltar" onClick={() => voltarUm(pai)} aria-label="Voltar um passo"><Icone n="voltar" t={18} />Voltar</button>}
          <span><h1 key={titulo}>{titulo}</h1>
          <p>{apoio ?? <>{frase.apoio}{frase.alvo && <> <button type="button" onClick={() => { setPedido(frase.alvo!.i.id); irAba('gestao') }}>Comece por {frase.alvo.i.titulo}.</button></>}{semana != null && semana !== 0 && ` ${semana > 0 ? 'Melhorou' : 'Piorou'} na última semana.`}</>}</p>
          {!sem.online && <em className="gs-chip gs-chip-off" role="status" title="A última leitura fica guardada no aparelho">{sem.guardado ? `sem internet · dados de ${hora(sem.guardado.em)}` : 'sem internet'}</em>}</span>
        </div>
        <nav className="gs-abas" role="tablist" aria-label="Partes da central">
          {ABAS.map((a) => { const on = aba === a.k; return <button key={a.k} type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => irAba(a.k)}>{a.nome}{a.k === 'acompanho' && mudaram > 0 && <i aria-label={`${mudaram} ${mudaram === 1 ? 'mudou' : 'mudaram'}`}>{mudaram}</i>}</button> })}
        </nav>
        {/* dono 24/12 9h36: em Gestão, Acompanho, Reunião, Relatórios e dentro da meta e do projeto também */}
        <BotaoLayoutCentral />
        <div className="ca-criar" role="group" aria-label="Criar na central">
          {aba === 'acompanho' ? <button type="button" aria-haspopup="dialog" onClick={() => { if (end.cartao) irAba('acompanho'); setEscolhendo(true) }}><Icone n="olho" t={18} />Acompanhar algo<Ajuda chave="g3-acompanhar" /></button>
            : criaMeta && <button type="button" onClick={() => irNova()}><Icone n="mais" t={18} />Nova meta<Ajuda chave="g3-nova-meta" /></button>}
        </div>
      </header>}
      {esperando.length > 0 && aba === 'metas' && !end.meta && !end.projeto && <div className="gs-espera-aviso" role="note"><span>{esperando.length === 1 ? `Os projetos de “${esperando[0].objetivo}” esperam a sua aprovação.` : `${esperando.length} metas têm projetos esperando a sua aprovação.`}</span><button type="button" className="gs-prim" onClick={() => irNova(esperando[0].para ?? esperando[0].id)}>Ver as sugestões<Ajuda chave="g3-ver-sugestoes" /></button></div>}
      {prontas.length > 0 && aba === 'metas' && !end.meta && !end.projeto && <div className="gs-espera-aviso" role="note"><span>{prontas[0].frase}{prontas.length > 1 && ` Mais ${prontas.length - 1} ${prontas.length === 2 ? 'espera' : 'esperam'} a sua confirmação.`}</span><button type="button" className="gs-prim" onClick={() => irConcluir(prontas[0].id)}>Concluir a meta</button></div>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-corpo">
      {aba === 'acompanho' ? <CentralAcompanho metas={lendo ? [] : lista} abrirMeta={irMeta} eu={eu} aberto={end.cartao} itens={itensUsados} reunioes={reunioes} ind={ind} ir={ir} podeMetas={podeMetas} quem={quem(eu)} escolhendo={escolhendo} setEscolhendo={setEscolhendo} />
        : lendo ? <p className="gs-mut gs-vazio">Carregando…</p>
        : aba === 'nova' ? <PlanoTela key={end.meta ?? 'nova'} area={area} eu={eu} membros={membros ?? []} topo={topo} planos={planos ?? []} numeros={ind} paginas={paginasDaArea} doApp={doApp} pid={end.meta} porMetaPublica={porMetaPublica} abrir={(id) => location.replace(`#painel/central/meta/${encodeURIComponent(id)}`)} sair={() => voltarUm('#painel/central')} />
        : aba === 'gestao' ? <CentralArvore eu={eu} planos={planosVivosCom} projs={projs} reunioes={reunioes} membros={membros ?? []} ir={ir} extras={extras} respostas={respostas} vista={end.vista} topo={topo} alvo={frase.alvo?.i.id} pedido={pedido} atendido={() => setPedido(null)} arv={arv} abrirMeta={irMeta} abrirProjeto={irProjeto} />
        : aba === 'relatorios' ? <CentralRelatorios eu={eu} membros={membros ?? []} topo={topo} projs={projs} metas={lista} extras={extras} promessas={promessas} nomeOrg={nomeOrg} />
        : aba === 'historico' ? <CentralHistorico eu={eu} planos={planos ?? []} topo={topo} nomeOrg={nomeOrg} aberta={end.meta} abrir={(id) => { location.hash = `#painel/central/historico/${encodeURIComponent(id)}` }} sair={() => voltarUm('#painel/central/historico')} irMeta={irMeta} aoFrase={aoFrase} />
        : sumiu ? <div className="gs-vazio-c"><Icone n="alvo" t={30} /><b>{end.projeto ? 'Este projeto não está mais aqui.' : 'Esta meta não está mais aqui.'}</b><button type="button" className="gs-sec" onClick={() => irAba('metas')}>Ver todas as metas</button></div>
        : projeto ? <CentralProjeto key={projeto.i.id} x={projeto} eu={eu} reunioes={reunioes} ir={ir} maisPesa={fora === projeto && diasSemNovidade(projeto) >= 0 && projeto.plano.id !== SEM_OBJETIVO}
            painel={<PainelDoProjeto x={projeto} planos={planosVivosCom} irmaos={projs.filter((z) => z.plano.id === projeto.plano.id)} eu={eu} membros={membros ?? []} extras={extras} resposta={respostas[projeto.i.id]} ir={ir} />} />
        : aberta && end.analise && aberta.o.p.id !== SEM_OBJETIVO ? <AnaliseMeta key={'a' + aberta.o.p.id} x={aberta} eu={eu} extras={extras} numeros={numeros} chefe={chefe} sair={() => voltarUm(`#painel/central/meta/${encodeURIComponent(aberta.o.p.id)}`)} />
        : aberta ? <CentralCaminho key={aberta.o.p.id} eu={eu} o={aberta.o} m={aberta.m} projs={projs} rs={rs} extras={extras} area={area} membros={membros ?? []} ir={ir} abrirProjeto={irProjeto} abrirObjetivo={() => setVendo(true)} irLista={() => irAba('gestao')} montar={() => void montar(aberta)} mudar={() => setMudando(true)} aoSimular={aoSimular} fases={Object.keys(aberta.o.p.fases ?? {}).length} verFases={() => { location.hash = `#painel/central/historico/${encodeURIComponent(aberta.o.p.id + '~f' + Object.keys(aberta.o.p.fases ?? {}).length)}` }} analisar={aberta.o.p.id !== SEM_OBJETIVO ? () => irAnalise(aberta.o.p.id) : undefined} concluir={chefe && prontas.some((x) => x.id === aberta.o.p.id) ? () => irConcluir(aberta.o.p.id) : undefined} />
        : vistaMetas && lista.length ? <CenaMetas vista={vistaMetas} metas={lista} soltos={solta?.ps.length ?? 0} abrir={entrar} irSoltos={() => irMeta(SEM_OBJETIVO)} />
        : <CentralMetas metas={lista} soltos={solta?.ps.length ?? 0} abrir={entrar} nova={criaMeta ? () => irNova() : undefined} irSoltos={() => irMeta(SEM_OBJETIVO)} />}
      </div>
      {mudando && aberta && <MudarMeta p={aberta.o.p} m={aberta.m} extras={extras} pode={podeMeta} ir={ir} fechar={() => setMudando(false)} />}
      {vendo && aberta && (aberta.o.p.id.startsWith('_ind_') ? <MudarMeta p={aberta.o.p} m={aberta.m} extras={extras} pode={podeMeta} ir={ir} fechar={() => setVendo(false)} />
        : <JanelaCentral larga titulo={aberta.o.p.objetivo} fechar={() => setVendo(false)}><PainelObjetivo o={aberta.o} eu={eu} extras={extras} ir={ir} escolher={irProjeto} concluir={chefe ? () => irConcluir(aberta.o.p.id) : undefined} /></JanelaCentral>)}
      {end.concluir && aberta && chefe && aberta.o.p.id !== SEM_OBJETIVO && <ConcluirMeta analisar={() => irAnalise(aberta.o.p.id)} key={'c' + aberta.o.p.id} x={aberta} eu={eu} membros={membros ?? []} porMetaPublica={porMetaPublica} continuou={(pid) => location.replace(`#painel/central/meta/${encodeURIComponent(pid)}`)} extras={extras} numeros={numeros} sair={() => voltarUm(`#painel/central/meta/${encodeURIComponent(aberta.o.p.id)}`)} pronto={(pid) => location.replace(`#painel/central/historico/${encodeURIComponent(pid)}`)} />}
    </TelaFixa>
  )
}

/* ------------------------------------------------------------------ painel do projeto no Plano (lei, dinheiro de fora, promessa, indicador) */
export type ExtrasPlano = { projs: ProjetoG[]; ind: Indicador[]; metas: ReturnType<typeof useMetas>; promessas: Promessa[]; podeMetas: boolean; quem: string; /** números que já são meta de alguém: aparecem primeiro */ comMeta?: string[] }

/** Ligações do projeto selecionado (cada uma sugerida pelo Nosso Time e confirmada por quem decide). */
export function PainelProjeto({ x, extras }: { x: ProjetoG; extras: ExtrasPlano }) {
  const sc = useIndicador<Siconfi>('siconfi')
  const cv = useIndicador<{ lista?: Convenio[] }>('convenios_federais')
  const [ligando, setLigando] = useState<'lei' | 'conv' | 'prom' | null>(null)
  const caminho = `${base(x.i.org)}/itens/${x.i.id}/plano`
  const opcoesLei = useMemo(() => Object.entries(sc?.areas ?? {}).flatMap(([k, a]) => [
    { k, nome: a.nome, dotacao: a.dotacao, empenhado: a.empenhado },
    ...(a.subfuncoes ?? []).map((s) => ({ k, nome: `${a.nome} · ${s.nome}`, dotacao: s.dotacao, empenhado: s.empenhado })),
  ]), [sc])
  const lerLei = (l: LigacaoLei) => opcoesLei.find((o) => chaveAcao(o.nome) === chaveAcao(l.acao))
  const ligarLei = (o: (typeof opcoesLei)[number] | null) => { void update(ref(db, caminho), { lei: o ? limpo({ acao: o.nome, previsto: o.dotacao, confirmado_por: extras.quem, em: Date.now() }) : null }); setLigando(null) }
  const lista = cv?.lista ?? []
  const sug = !x.conv ? sugerirConvenio(x.i.titulo + ' ' + x.plano.objetivo, lista) : null
  const ligarConv = (c: Convenio | null) => { void update(ref(db, caminho), { convenio: c ? limpo({ numero: c.numero, objeto: c.objeto.slice(0, 200), valor: c.valor, liberado: c.liberado, fim: c.fim, confirmado_por: extras.quem, em: Date.now() }) as LigacaoConvenio : null }); setLigando(null) }
  const convVivo = x.conv ? lista.find((c) => c.numero === x.conv!.numero) : undefined
  const prom = extras.promessas.filter((p) => p.itens?.[x.i.id])
  const lei = x.lei ? lerLei(x.lei) : undefined
  return (
    <div className="gs-pp">
      <div className={'gs-lig ' + (x.lei ? (lei && lei.dotacao && (lei.empenhado ?? 0) / lei.dotacao < 0.1 ? 'pes' : 'bom') : 'neutro')}>
        <p className="gs-rot2">NA LEI DO ORÇAMENTO (LOA)</p>
        {x.lei ? <>
          <b>{x.lei.acao}</b>
          {lei ? <span>Previsto na lei: {lei.dotacao ? reais(lei.dotacao) : '—'} · já reservado (empenhado): {lei.empenhado != null ? reais(lei.empenhado) : '—'}{lei.dotacao && lei.empenhado != null ? ` (${pct(lei.empenhado, lei.dotacao)}%)` : ''}</span> : <span>O valor aparece na próxima leitura das contas (Siconfi).</span>}
          <small>{sc?.periodo_rotulo ? `Contas até ${sc.periodo_rotulo}. ` : ''}Ligado por {x.lei.confirmado_por}.</small>
          <button type="button" className="gs-link" onClick={() => setLigando('lei')}>Trocar</button>
        </> : <>
          <span>Ligue o projeto à área do orçamento para ver o previsto na lei e o gasto.</span>
          <button type="button" className="gs-sec" onClick={() => setLigando('lei')}>Ligar à lei</button>
        </>}
        {ligando === 'lei' && <Escolher titulo="Área e subárea do orçamento" opcoes={opcoesLei.map((o) => ({ id: o.nome, t: o.nome, s: o.dotacao ? `previsto ${reais(o.dotacao)}` : '' }))} vazio="As contas do orçamento aparecem depois da coleta do Siconfi." escolher={(id) => ligarLei(opcoesLei.find((o) => o.nome === id) ?? null)} tirar={x.lei ? () => ligarLei(null) : undefined} fechar={() => setLigando(null)} />}
      </div>

      <div className={'gs-lig ' + (x.conv ? (verbaParada({ valor: convVivo?.valor ?? x.conv.valor ?? 0, liberado: convVivo?.liberado ?? x.conv.liberado ?? 0, dias: convVivo?.dias }) ? 'reg' : 'bom') : 'neutro')}>
        <p className="gs-rot2">DINHEIRO DE FORA</p>
        {x.conv ? <>
          <b>Convênio {x.conv.numero}</b>
          <span>{reais(convVivo?.valor ?? x.conv.valor ?? 0)} aprovados · {reais(convVivo?.liberado ?? x.conv.liberado ?? 0)} liberados</span>
          {(convVivo?.fim ?? x.conv.fim) && <small>Prazo para usar: {convVivo?.fim ?? x.conv.fim}{convVivo?.dias != null ? ` (${convVivo.dias} dias)` : ''}.</small>}
          <button type="button" className="gs-link" onClick={() => setLigando('conv')}>Trocar</button>
        </> : <>
          {sug ? <span>O Nosso Time achou um convênio que parece deste projeto: <b>{sug.numero}</b>, {sug.objeto.slice(0, 90)}{sug.objeto.length > 90 ? '…' : ''}</span> : <span>Nenhum convênio ligado.</span>}
          <div className="gs-acoes">{sug && <button type="button" className="gs-prim" onClick={() => ligarConv(sug)}>Confirmar</button>}<button type="button" className="gs-sec" onClick={() => setLigando('conv')}>Escolher convênio</button></div>
        </>}
        {ligando === 'conv' && <Escolher titulo="Convênios do cliente" opcoes={lista.map((c) => ({ id: c.numero, t: `${c.numero} · ${c.ministerio || c.orgao}`, s: `${reais(c.valor)} · ${c.objeto.slice(0, 80)}` }))} vazio="Os convênios aparecem depois da coleta dos Recursos federais." escolher={(id) => ligarConv(lista.find((c) => c.numero === id) ?? null)} tirar={x.conv ? () => ligarConv(null) : undefined} fechar={() => setLigando(null)} />}
      </div>

      <div className={'gs-lig ' + (prom.length ? 'bom' : 'neutro')}>
        <p className="gs-rot2">PROMESSA DA GESTÃO</p>
        {prom.length ? prom.map((p) => { const l = lerPromessa(p, extras.projs); return <div key={p.id} className="gs-prom-l"><b>“{p.texto}”</b><span>{l.pct != null ? `${l.pct}% entregue em ${l.n} ${l.n === 1 ? 'projeto' : 'projetos'}` : ''} · {p.fonte}</span></div> }) : <span>Nenhuma promessa ligada.</span>}
        <button type="button" className="gs-sec" onClick={() => setLigando('prom')}>{prom.length ? 'Mudar' : 'Ligar a uma promessa'}</button>
        {ligando === 'prom' && <Escolher titulo="Promessas da gestão" opcoes={extras.promessas.map((p) => ({ id: p.id, t: p.texto, s: p.fonte, marcado: Boolean(p.itens?.[x.i.id]) }))} vazio="Ainda não há promessas. Cadastre em Relatórios, no quadro Promessas da gestão." escolher={(id) => { const p = extras.promessas.find((y) => y.id === id); if (p) void update(ref(db, `${base()}/promessas/${id}/itens`), { [x.i.id]: p.itens?.[x.i.id] ? null : true }) }} fechar={() => setLigando(null)} multiplo />}
      </div>
    </div>
  )
}

export function Escolher({ titulo, opcoes, vazio, escolher, tirar, fechar, multiplo }: { titulo: string; opcoes: { id: string; t: string; s?: string; marcado?: boolean }[]; vazio: string; escolher: (id: string) => void; tirar?: () => void; fechar: () => void; multiplo?: boolean }) {
  const [q, setQ] = useState('')
  const t = chaveAcao(q)
  const l = opcoes.filter((o) => !t || chaveAcao(o.t + ' ' + (o.s ?? '')).includes(t)).slice(0, 40)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { caixa.current?.querySelector('input')?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [fechar])
  return (
    <PorCima><div className="gs-fundo" onClick={fechar}>
      <div className="gs-janela" role="dialog" aria-modal="true" aria-label={titulo} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <div className="gs-cab"><h2>{titulo}</h2><button type="button" className="gs-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <input className="gs-campo" placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar" />
        <div className="gs-lista">
          {!opcoes.length && <p className="gs-mut">{vazio}</p>}
          {l.map((o) => <button key={o.id} type="button" className={o.marcado ? 'on' : ''} aria-pressed={multiplo ? Boolean(o.marcado) : undefined} onClick={() => { escolher(o.id); if (!multiplo) fechar() }}><b>{o.t}</b>{o.s && <small>{o.s}</small>}</button>)}
        </div>
        <div className="gs-acoes">{tirar && <button type="button" className="gs-sec" onClick={() => { tirar(); fechar() }}>Desligar</button>}<button type="button" className="gs-prim" onClick={fechar}>{multiplo ? 'Pronto' : 'Fechar'}</button></div>
      </div>
    </div></PorCima>
  )
}

/** Os números que o objetivo quer melhorar: uma lista só, e este é o único lugar de ligar e desligar à mão (dono 23/12 19h42). O primeiro é o das Metas. */
export function NumerosDoObjetivo({ p, extras, ir }: { p: TPlano; extras: ExtrasPlano; ir: (h: string) => void }) {
  const id = (p as TPlano & { indicador?: string }).indicador, dados = p.dados ?? {}
  const [escolher, setEscolher] = useState(false)
  const [erro, setErro] = useState('')
  const guardar = (f: Promise<unknown>) => { setErro(''); void f.catch(() => setErro('Não deu para guardar agora. Tente de novo.')) }
  const principal = (nid: string | null) => update(ref(db, `${base()}/planos/${p.id}`), { indicador: nid })
  const doDado = (k: string) => extras.ind.find((x) => chaveDoNumero(x) === k)
  const ligar = (nid: string) => { const i = extras.ind.find((x) => x.id === nid); if (i) guardar(id ? porDadoNoPlano(p.id, { id: chaveDoNumero(i), nome: i.nome }, i.atual != null ? fmt(i, i.atual) : null) : principal(nid)) }
  // dono 23/12 21h57: as metas já criadas vêm primeiro
  const ehMeta = (x: Indicador) => Boolean(extras.comMeta?.includes(x.id) || extras.metas?.[x.id])
  const lista = [
    ...extras.ind.filter((x) => x.id === id).map((i) => ({ k: i.id, i, nome: i.nome, fonte: i.painel, valor: '', tirar: () => principal(null) })),
    ...Object.entries(dados).sort((x, y) => y[1].em - x[1].em).map(([k, d]) => ({ k, i: doDado(k), nome: d.nome, fonte: k.split('__')[0], valor: d.resumo ? `${d.resumo} · em ${dataCurta(d.em)}` : '', tirar: () => tirarDadoDoPlano(p.id, k) })),
  ]
  return (
    <section className="gs-card gs-ind" aria-label="Números que esta meta quer melhorar">
      <p className="gs-rot">NÚMEROS QUE ESTA META QUER MELHORAR</p>
      {!lista.length && <p className="gs-mut">Nenhum ainda. Ligue um número público e ele aparece no fim do caminho, sempre em dia.</p>}
      <div className="gs-dados">
        {lista.map(({ k, i, nome, fonte, valor, tirar }) => { const m = i && extras.metas?.[i.id], c = i && m ? contaMeta(m, i.atual, i.sentido) : null; return (
          <div key={k} className="gs-dado"><span><b>{nome}</b><small>{i ? `hoje ${i.atual != null ? fmt(i, i.atual) : 'sem dado'}${m ? ` · meta ${fmt(i, m.meta)} até ${m.ate}` : ''}` : valor}{c ? <em className={c.sit === 'atras' ? 'gs-ruim' : ''}> · {c.sit === 'ok' ? 'meta alcançada' : c.sit === 'rumo' ? 'no rumo' : c.sit === 'atras' ? 'atrasada' : 'sem dado'}</em> : null}</small></span>
            <button type="button" className="gs-link" onClick={() => ir('#dados/' + fonte)}>Abrir</button>
            <button type="button" className="gs-link" onClick={() => guardar(tirar())}>Desligar</button></div>) })}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="button" className="gs-sec" onClick={() => setEscolher(true)}><Icone n="mais" t={15} />Ligar um número</button>
      {escolher && <Escolher titulo="Que número esta meta quer melhorar?" opcoes={extras.ind.filter((x) => x.id !== id && !dados[chaveDoNumero(x)]).sort((a, b) => Number(ehMeta(b)) - Number(ehMeta(a))).map((x) => ({ id: x.id, t: x.nome, s: `${ehMeta(x) ? 'Já é meta · ' : ''}${x.grupo} · ${x.fonte}${x.atual != null ? ' · hoje ' + fmt(x, x.atual) : ''}` }))} vazio="Os números aparecem depois da primeira coleta dos dados públicos." escolher={ligar} fechar={() => setEscolher(false)} />}
    </section>
  )
}

/** Promessas da gestão (dono 21/12 "faça 1, 2, 3, 5"): cada uma ligada aos projetos que a cumprem, com o % entregue. */
export function PromessasGestao({ extras }: { extras: ExtrasPlano }) {
  const [texto, setTexto] = useState('')
  const [fonte, setFonte] = useState('')
  const [aberto, setAberto] = useState(false)
  const salvar = () => { const t = texto.trim(); if (t.length < 6) return; void push(ref(db, `${base()}/promessas`), limpo({ texto: t.slice(0, 240), fonte: fonte.trim().slice(0, 120) || 'plano de governo', por: extras.quem, em: Date.now() })); setTexto(''); setFonte('') }
  const l = extras.promessas.map((p) => ({ p, r: lerPromessa(p, extras.projs) })).sort((a, b) => (a.r.pct ?? -1) - (b.r.pct ?? -1))
  return (
    <section className="gs-card gs-prom" aria-label="Promessas da gestão">
      <div className="gs-cab"><p className="gs-rot">PROMESSAS DA GESTÃO</p><button type="button" className="gs-link" onClick={() => setAberto((v) => !v)}>{aberto ? 'Fechar' : 'Cadastrar promessa'}</button></div>
      {aberto && <form className="gs-prom-f" onSubmit={(e) => { e.preventDefault(); salvar() }}>
        <input className="gs-campo" placeholder="A promessa, como foi dita" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={240} aria-label="Promessa" />
        <input className="gs-campo" placeholder="Onde foi dita (plano de governo, discurso de posse…)" value={fonte} onChange={(e) => setFonte(e.target.value)} maxLength={120} aria-label="Onde foi dita" />
        <button type="submit" className="gs-prim" disabled={texto.trim().length < 6}>Guardar</button>
      </form>}
      {!l.length && !aberto && <p className="gs-mut">Cadastre as promessas do plano de governo registrado na eleição. Cada projeto pode cumprir uma ou mais, e o % entregue vem sozinho dos projetos.</p>}
      <div className="gs-prom-l">
        {l.map(({ p, r }) => <div key={p.id} className="gs-prom-i">
          <b>“{p.texto}”</b><small>{p.fonte} · {r.n ? `${r.n} ${r.n === 1 ? 'projeto' : 'projetos'}` : 'nenhum projeto ligado ainda'}</small>
          <span className="gs-trilha"><i className={r.pct == null ? '' : r.pct >= 70 ? 't-rumo' : r.pct >= 35 ? 't-sem' : 't-atras'} style={{ width: `${Math.max(2, r.pct ?? 0)}%` }} /></span>
          <em>{r.pct != null ? `${r.pct}% entregue` : '—'}</em>
          <button type="button" className="gs-x" aria-label={`Tirar a promessa ${p.texto}`} onClick={() => void update(ref(db, `${base()}/promessas/${p.id}`), { tirada_em: Date.now() })}><Icone n="fechar" t={14} /></button>
        </div>)}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Dinheiro */
export function Dinheiro({ projs, planos, eu, ir, abrirObjetivo }: { abrirObjetivo: (id: string) => void; projs: ProjetoG[]; planos: TPlano[]; eu: Membro; ir: (h: string) => void }) {
  const sc = useIndicador<Siconfi>('siconfi')
  const cv = useIndicador<{ lista?: Convenio[]; coletado_em?: number }>('convenios_federais')
  const pa = useIndicador<{ lista?: ProgramaAberto[]; programas?: ProgramaAberto[] }>('programas_abertos')
  const objs = planos.filter((p) => p.estado === 'valendo').map((p) => {
    const ps = projs.filter((x) => x.plano.id === p.id)
    const leis = [...new Map(ps.filter((x) => x.lei).map((x) => [chaveAcao(x.lei!.acao), x.lei!])).values()]
    const areas = leis.map((l) => {
      const [a, s] = l.acao.split(' · ')
      const ar = Object.values(sc?.areas ?? {}).find((y) => chaveAcao(y.nome) === chaveAcao(a))
      const sub = s ? ar?.subfuncoes?.find((y) => chaveAcao(y.nome) === chaveAcao(s)) : undefined
      return sub ?? ar
    }).filter(Boolean) as { dotacao?: number; empenhado?: number; liquidado?: number }[]
    return { p, ps, orc: ps.reduce((s, x) => s + (x.orc ?? 0), 0), feito: lerObjetivo(ps).feito, lei: areas.reduce((s, a) => s + (a.dotacao ?? 0), 0), emp: areas.reduce((s, a) => s + (a.empenhado ?? 0), 0), liq: areas.reduce((s, a) => s + (a.liquidado ?? 0), 0), ligados: ps.filter((x) => x.lei).length }
  })
  const tot = { orc: objs.reduce((s, o) => s + o.orc, 0), lei: objs.reduce((s, o) => s + o.lei, 0), emp: objs.reduce((s, o) => s + o.emp, 0), liq: objs.reduce((s, o) => s + o.liq, 0) }
  const ligados = projs.filter((x) => x.conv)
  const lista = cv?.lista ?? []
  const fora = ligados.map((x) => ({ x, c: lista.find((c) => c.numero === x.conv!.numero) ?? ({ numero: x.conv!.numero, objeto: x.conv!.objeto ?? '', valor: x.conv!.valor ?? 0, liberado: x.conv!.liberado ?? 0, fim: x.conv!.fim } as Convenio) }))
  const somaFora = fora.reduce((s, y) => s + Math.max(0, y.c.valor - y.c.liberado), 0)
  const sugestoes = projs.filter((x) => !x.conv).map((x) => ({ x, c: sugerirConvenio(x.i.titulo + ' ' + x.plano.objetivo, lista) })).filter((y) => y.c).slice(0, 3)
  const parados = lista.filter((c) => verbaParada(c)).sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999)).slice(0, 3)
  const abertos = (pa?.lista ?? pa?.programas ?? []).slice(0, 3)
  const mx = Math.max(1, ...objs.map((o) => Math.max(o.lei, o.orc)))
  return (
    <div className="gs-din">
      <section className="gs-card" aria-label="Orçamento da lei e gasto por objetivo">
        <p className="gs-rot">ORÇAMENTO DA LEI X GASTO, POR OBJETIVO</p>
        <div className="gs-tres">
          <div><small>previsto na lei (áreas ligadas)</small><b>{tot.lei ? reais(tot.lei) : '—'}</b></div>
          <div><small>já reservado (empenhado)</small><b className="gs-acento">{tot.emp ? reais(tot.emp) : '—'}</b></div>
          <div><small>orçamento previsto dos projetos</small><b className="gs-ouro">{tot.orc ? reais(tot.orc) : '—'}</b></div>
        </div>
        <span className="gs-leg"><i className="gs-l-lei" />previsto na lei <i className="gs-l-emp" />já reservado <i className="gs-l-orc" />previsto nos projetos</span>
        {objs.map((o) => (
          <button key={o.p.id} type="button" className="gs-din-l" onClick={() => abrirObjetivo(o.p.id)}>
            <span><b>{o.p.objetivo}</b><small>{o.ligados ? `${o.ligados} de ${o.ps.length} projetos ligados à lei` : 'nenhum projeto ligado à lei ainda'} · {o.feito}% feito</small></span>
            <span className="gs-barras">
              {o.lei > 0 && <span className="gs-b-lei" style={{ width: `${(o.lei / mx) * 100}%` }}><i className="gs-b-emp" style={{ width: `${pct(o.emp, o.lei)}%` }} /></span>}
              {o.orc > 0 && <span className="gs-b-orc" style={{ width: `${(o.orc / mx) * 100}%` }} />}
            </span>
            <em className={o.lei && pct(o.emp, o.lei) - o.feito > 20 ? 'gs-ruim' : ''}>{o.lei ? `${pct(o.emp, o.lei)}% da lei já reservado` : o.orc ? reais(o.orc) : '—'}</em>
          </button>
        ))}
        <p className="gs-mut gs-nota">A lei e o gasto vêm das contas públicas do cliente (Siconfi{sc?.periodo_rotulo ? `, até ${sc.periodo_rotulo}` : ''}). Cada projeto é ligado à sua área do orçamento no próprio projeto, em Dinheiro.</p>
      </section>
      <section className="gs-card" aria-label="Dinheiro de fora">
        <p className="gs-rot">DINHEIRO DE FORA QUE PODE PAGAR OS PROJETOS</p>
        <p className="gs-grande gs-bom">{somaFora ? reais(somaFora) : '—'}</p>
        <p className="gs-mut">{ligados.length ? `ainda a liberar nos ${ligados.length} convênios ligados aos projetos` : 'Ligue os convênios aos projetos no próprio projeto, em Dinheiro.'}</p>
        {fora.map(({ x, c }) => { const parado = verbaParada(c); return (
          <button key={x.i.id} type="button" className={'gs-conv' + (parado ? ' reg' : '')} onClick={() => ir(rotaItem(x.i))}>
            <span><b>Convênio {c.numero}{c.ministerio ? ` · ${c.ministerio}` : ''}</b><small>paga: {x.i.titulo}</small>{parado && <small className="gs-ouro">Quase nada liberado{c.fim ? `; prazo para usar: ${c.fim}` : ''}.</small>}</span>
            <span className="gs-dir"><b>{reais(c.valor)}</b><i className={'gs-tag ' + (parado ? 'gs-tag-reg' : 'gs-tag-ok')}>{parado ? 'verba parada' : `liberado ${pct(c.liberado, c.valor)}%`}</i></span>
          </button>) })}
        {sugestoes.length > 0 && <div className="gs-sug"><p className="gs-rot2">O NOSSO TIME ACHOU CONVÊNIOS QUE PARECEM DOS PROJETOS</p>
          {sugestoes.map(({ x, c }) => <div key={x.i.id} className="gs-sug-l"><span><b>{c!.numero}</b> para <b>{x.i.titulo}</b><small>{c!.objeto.slice(0, 110)}</small></span>
            <button type="button" className="gs-prim" onClick={() => void update(ref(db, `${base(x.i.org)}/itens/${x.i.id}/plano`), { convenio: limpo({ numero: c!.numero, objeto: c!.objeto.slice(0, 200), valor: c!.valor, liberado: c!.liberado, fim: c!.fim, confirmado_por: quem(eu), em: Date.now() }) })}>Confirmar</button></div>)}
        </div>}
        {parados.length > 0 && <div className="gs-sug"><p className="gs-rot2">VERBA PARADA NO CLIENTE</p>
          {parados.map((c) => <p key={c.numero} className="gs-mut">{c.numero} · {reais(c.valor - c.liberado)} sem liberar{c.dias != null ? ` · termina em ${c.dias} dias` : ''}</p>)}
        </div>}
        {abertos.length > 0 && <div className="gs-sug gs-novo"><p className="gs-rot2">DINHEIRO NOVO: PROGRAMAS FEDERAIS ABERTOS</p>
          {abertos.map((a, k) => <p key={k}>{a.nome ?? a.programa}{a.orgao ? ` · ${a.orgao}` : ''}{a.fim ?? a.data_fim ? ` · até ${a.fim ?? a.data_fim}` : ''}</p>)}
          <button type="button" className="gs-link" onClick={() => ir('#dados/programas')}>Ver todos</button>
        </div>}
        <button type="button" className="gs-prim gs-larga" onClick={() => ir('#dados/convenios')}>Ver todos os convênios</button>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Riscos */
export function Riscos({ projs, respostas, eu, membros, ir }: { projs: ProjetoG[]; respostas: Record<string, RespostaRisco>; eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const rs = riscosDe(projs)
  const [editando, setEditando] = useState<string | null>(null)
  const [txt, setTxt] = useState('')
  const [resp, setResp] = useState('')
  const [ate, setAte] = useState('')
  const abrir = (id: string) => { const r = respostas[id]; setEditando(id); setTxt(r?.resposta ?? ''); setResp(r?.responsavel ?? ''); setAte(r?.ate ? new Date(r.ate).toISOString().slice(0, 10) : '') }
  const guardar = () => { if (!editando || txt.trim().length < 3) return; void update(ref(db, `${base()}/riscos/${editando}`), limpo({ resposta: txt.trim().slice(0, 240), responsavel: resp.trim().slice(0, 80) || undefined, ate: ate ? new Date(ate + 'T12:00:00').getTime() : undefined, por: quem(eu), em: Date.now() })); setEditando(null) }
  if (!rs.length) return <section className="gs-card gs-vazio-c"><Icone n="alvo" t={30} /><b>Nenhum risco aberto</b><span className="gs-mut">Todos os projetos estão no ritmo. Quando um sair do ritmo, ele aparece aqui sozinho, com a chance e o estrago.</span></section>
  return (
    <div className="gs-ris">
      <section className="gs-card" aria-label="Riscos abertos">
        <p className="gs-rot">RISCOS ABERTOS, DO MAIOR PARA O MENOR</p>
        {rs.map((r, k) => { const a = respostas[r.x.i.id]; return (
          <div key={r.x.i.id} id={'gs-r-' + r.x.i.id} className="gs-risco">
            <span className={'gs-num c-' + corDaNota(r.nota)}>{k + 1}</span>
            <div>
              <b>{r.x.i.titulo}</b>
              <small>se acontecer: {r.motivo}</small>
              {a ? <p className="gs-resp">resposta: {a.resposta}{a.responsavel ? ` · ${a.responsavel}` : ''}{a.ate ? ` · até ${dataCurta(a.ate)}` : ''}</p> : <p className="gs-resp gs-ouro">sem resposta definida</p>}
              <div className="gs-acoes"><button type="button" className="gs-link" onClick={() => abrir(r.x.i.id)}>{a ? 'Mudar a resposta' : 'Definir a resposta'}</button><button type="button" className="gs-link" onClick={() => ir(rotaItem(r.x.i))}>Abrir o projeto</button></div>
              {editando === r.x.i.id && <form className="gs-resp-f" onSubmit={(e) => { e.preventDefault(); guardar() }}>
                <input className="gs-campo" placeholder="O que vai ser feito" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={240} aria-label="Resposta ao risco" />
                <input className="gs-campo" placeholder="Responsável" list="gs-membros" value={resp} onChange={(e) => setResp(e.target.value)} maxLength={80} aria-label="Responsável" />
                <datalist id="gs-membros">{membros.slice(0, 200).map((m) => <option key={m.id} value={m.nome} />)}</datalist>
                <input className="gs-campo" type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até quando" />
                <button type="submit" className="gs-prim" disabled={txt.trim().length < 3}>Guardar</button><button type="button" className="gs-sec" onClick={() => setEditando(null)}>Cancelar</button>
              </form>}
            </div>
          </div>) })}
      </section>
      <section className="gs-card" aria-label="Matriz de riscos">
        <div className="gs-cab"><p className="gs-rot">CHANCE E ESTRAGO DE CADA RISCO</p><span className="gs-mut">montada pelo Nosso Time a partir do ritmo</span></div>
        <div className="gs-mat" role="grid" aria-label="Chance de acontecer por estrago na meta">
          <span className="gs-mat-y">chance de acontecer ↑</span>
          {[5, 4, 3, 2, 1].map((ch) => [1, 2, 3, 4, 5].map((im) => {
            const aqui = rs.map((r, k) => ({ r, k })).filter(({ r }) => r.chance === ch && r.impacto === im)
            return <div key={ch + '-' + im} role="gridcell" className={'gs-cel c-' + corDaNota(ch * im)}>{aqui.map(({ r, k }) => <button key={r.x.i.id} type="button" className={'gs-ponto c-' + corDaNota(r.nota)} onClick={() => { const el = document.getElementById('gs-r-' + r.x.i.id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.querySelector('button')?.focus({ preventScroll: true }) }} aria-label={`Risco ${k + 1}: ${r.x.i.titulo}`}>{k + 1}</button>)}</div>
          }))}
          <span className="gs-mat-x">estrago na meta →</span>
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Território: mapa do estado (malha do IBGE) com as obras e as fotos com localização */
type Geo = { features: { properties: { codarea: string }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } }[] }
const malhas: Record<string, Promise<Geo | null>> = {}
const CHAVE_MALHA = (uf: string) => `nt-malha-${uf}`
const malha = (uf: string) => (malhas[uf] ||= (async () => {
  try { const g = localStorage.getItem(CHAVE_MALHA(uf)); if (g) return JSON.parse(g) as Geo } catch { /* sem guardado */ }
  try {
    const r = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/estados/${uf}?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=minima`)
    if (!r.ok) return null
    const g = (await r.json()) as Geo
    try { localStorage.setItem(CHAVE_MALHA(uf), JSON.stringify(g)) } catch { /* aparelho sem espaço */ }
    return g
  } catch { return null }
})())
type Ponto = { x: ProjetoG; lat: number; lng: number; em: number; foto?: string; quem: string }
export function Territorio({ projs, ir, escolher }: { projs: ProjetoG[]; ir: (h: string) => void; /** na Central, tocar no mapa abre o projeto do lado */ escolher?: (id: string) => void }) {
  const abrir = (id: string) => { setSel(id); escolher?.(id) }
  const [geo, setGeo] = useState<Geo | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  useEffect(() => { let vivo = true; void malha('27').then((g) => { if (vivo) setGeo(g) }); return () => { vivo = false } }, [])
  const agora = Date.now()
  const pontos: Ponto[] = projs.flatMap((x) => {
    const rs = Object.values(x.i.registros ?? {}).filter((r) => r.local && Number.isFinite(r.local.lat)).sort((a, b) => b.em - a.em)
    if (!rs.length) return []
    const r = rs[0]
    const foto = rs.flatMap((g) => (g.anexos ?? []).filter((a) => a.tipo?.startsWith('image/'))).at(0)?.url
    return [{ x, lat: r.local!.lat, lng: r.local!.lng, em: r.em, foto, quem: r.nome }]
  })
  const semFoto = (p: Ponto) => agora - p.em > 15 * DIA
  const des = useMemo(() => {
    if (!geo?.features?.length) return null
    const aneis = (g: Geo['features'][number]['geometry']) => (g.type === 'Polygon' ? (g.coordinates as number[][][]) : (g.coordinates as number[][][][]).flat())
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const f of geo.features) for (const a of aneis(f.geometry)) for (const [x, y] of a) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180)
    const L = 900, esc = L / Math.max((x1 - x0) * k, y1 - y0)
    const P = (lng: number, lat: number) => [(lng - x0) * k * esc, (y1 - lat) * esc] as const
    return { w: (x1 - x0) * k * esc, h: (y1 - y0) * esc, P, partes: geo.features.map((f) => ({ cod: String(f.properties.codarea), d: aneis(f.geometry).map((a) => 'M' + a.map(([x, y]) => { const [px, py] = P(x, y); return `${px.toFixed(1)},${py.toFixed(1)}` }).join('L') + 'Z').join('') })) }
  }, [geo])
  const fotos = pontos.filter((p) => p.foto || semFoto(p)).sort((a, b) => Number(semFoto(b)) - Number(semFoto(a)) || b.em - a.em).slice(0, 4)
  const s = pontos.find((p) => p.x.i.id === sel)
  return (
    <div className="gs-ter">
      <section className="gs-card" aria-label="Obras e projetos no estado">
        <div className="gs-cab"><p className="gs-rot">OBRAS E PROJETOS NO MAPA</p><span className="gs-mut">{pontos.length} com localização · onde o técnico mandou a última atualização</span></div>
        {!des ? <p className="gs-mut gs-vazio">O mapa do estado aparece quando o IBGE responder. As fotos continuam na lista.</p> : (
          <svg className="gs-mapa" viewBox={`-6 -6 ${des.w + 12} ${des.h + 12}`} role="img" aria-label={`Mapa com ${pontos.length} obras`}>
            {des.partes.map((p) => <path key={p.cod} d={p.d} className="gs-mun" />)}
            {pontos.map((p) => { const [x, y] = des.P(p.lng, p.lat); const c = semFoto(p) ? 'pes' : p.x.l.e; return (
              <g key={p.x.i.id} className={'gs-pin c-' + c + (sel === p.x.i.id ? ' on' : '')} transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`} tabIndex={0} role="button" aria-label={`${p.x.i.titulo}: ${NOME_E[p.x.l.e]}${semFoto(p) ? ', sem foto há mais de 15 dias' : ''}`}
                onClick={() => abrir(p.x.i.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(p.x.i.id) } }}>
                {c === 'pes' && <circle r={16} className="gs-pin-halo" />}<circle r={8} /><circle r={3} className="gs-pin-c" />
              </g>) })}
          </svg>
        )}
        {s && <div className="gs-sel"><b>{s.x.i.titulo}</b><span>{s.x.programa} · {s.x.l.feito}% feito · última atualização {dataCurta(s.em)} por {s.quem}</span><button type="button" className="gs-link" onClick={() => ir(rotaItem(s.x.i))}>Abrir o projeto</button></div>}
        <span className="gs-leg"><i className="gs-c-bom" />no ritmo <i className="gs-c-reg" />atrasando <i className="gs-c-pes" />atrasado ou sem foto há 15 dias</span>
      </section>
      <section className="gs-card" aria-label="Últimas fotos com localização">
        <p className="gs-rot">ÚLTIMAS FOTOS DOS TÉCNICOS, COM LOCAL E HORA</p>
        {!fotos.length && <p className="gs-mut">As fotos aparecem aqui quando os técnicos atualizarem as obras pelo celular. Cada atualização leva a localização do aparelho.</p>}
        {fotos.map((p) => <button key={p.x.i.id} type="button" className="gs-foto" onClick={() => (escolher ? abrir(p.x.i.id) : ir(rotaItem(p.x.i)))}>
          {p.foto ? <img src={p.foto} alt={`Foto de ${p.x.i.titulo}`} loading="lazy" /> : <span className="gs-foto-v">sem foto nova</span>}
          <span><b>{p.x.i.titulo}</b><small>{p.quem} · {dataCurta(p.em)} {hora(p.em)}</small><i className={'gs-tag ' + (semFoto(p) ? 'gs-tag-pes' : p.x.l.e === 'bom' ? 'gs-tag-ok' : 'gs-tag-reg')}>{semFoto(p) ? `sem foto há ${Math.floor((agora - p.em) / DIA)} dias` : p.x.l.atraso ? `atrasa ${p.x.l.atraso} dias` : 'em dia'}</i></span>
        </button>)}
      </section>
    </div>
  )
}
