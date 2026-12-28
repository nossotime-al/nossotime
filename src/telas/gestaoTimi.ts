import { get, ref, type Unsubscribe } from 'firebase/database'
import { assuntoDe, EXPLICA_PENTE, leiturasDe, perguntaOQueEPente, responderMetas, responderPente, type Assunto, type PenteLido, type RespostaGestao, type Resto } from '../lib/agente/dados'
import { mostrarResto, paginaInteira, pedeOResto, responderQualquerDado } from '../lib/agente/detalhes'
import { montarArvore, semObjetivo, SEM_OBJETIVO } from '../lib/arvore'
import { escutarItemFora } from '../lib/dados'
import { meuNumero } from '../lib/donoDoAssunto'
import { db, INST } from '../lib/firebase'
import { paresFora } from '../lib/foraDoPlano'
import { projetosDe } from '../lib/gestao'
import type { ItemResumo, Leitura } from '../lib/leituraDado'
import { lerMeta, numerosDoApp, type LeituraMeta, type Numero } from '../lib/metaCentral'
import type { Item } from '../lib/modelo'
import { caminhosDosNumeros, numerosDe } from '../lib/numerosMeta'
import { escutarPlanos, type Plano } from '../lib/plano'
import { fontesDados } from './DadosTela'
import { jaConcluida } from '../lib/conclusao'
import { daPasta, indicadoresDeMeta, type DadosMetas, type MetaSalva } from './Metas'
import { abrirPenteComSenha, frase } from './PenteFino'

/*
 * O Timi lê os dados públicos, as metas e o pente-fino na hora da pergunta (dono 27/12 2h10: "ele tem que saber responder tudo
 * atualizado"). Vem das mesmas leituras das telas, só do que a pessoa já pode abrir: secretário(a), só a pasta dele(a). As respostas são
 * montadas em src/lib/agente/dados.ts, sem IA. O pente-fino só abre com a senha de 6 dígitos e a resposta não fica guardada em lugar nenhum.
 */
export type GestaoTimi = { /** null = vê tudo (Governador, Prefeito, gabinetes) */ area: string | null; topo: boolean; inst: string; org: string }
export type FalaGestao = RespostaGestao & { assunto: Assunto; /** veio do pente-fino: não vai para o histórico e some em 12 minutos */ reservado?: boolean }

const EXT = `instituicoes_extensoes/${INST}`
/** O valor de agora no banco. Sem internet ou sem permissão em 9 segundos, segue sem ele: o Timi diz que não conseguiu ler. */
const ler = <T,>(c: string): Promise<T | null> => Promise.race([get(ref(db, `${EXT}/${c}`)).then((s) => s.val() as T | null, () => null), new Promise<null>((ok) => setTimeout(() => ok(null), 9000))])
const primeira = <T,>(escuta: (f: (v: T) => void) => Unsubscribe, vazio: T): Promise<T> => new Promise((ok) => {
  let parar: Unsubscribe | undefined, fim = false
  const pronto = (v: T) => { if (fim) return; fim = true; clearTimeout(t); ok(v); parar?.() }, t = setTimeout(() => pronto(vazio), 5000)
  parar = escuta(pronto); if (fim) parar()
})

async function lerDados(area: string | null) {
  const tudo = (await ler<Record<string, unknown>>('indicadores_leitura')) ?? {}, { resumo, ...quadros } = tudo as { resumo?: { itens?: Record<string, ItemResumo> } } & Record<string, Leitura>
  return { fontes: fontesDados(area), leituras: leiturasDe(quadros, area), resumo: Object.values(resumo?.itens ?? {}).filter((i) => meuNumero(i, area)) }
}
// a coleta inteira de uma fonte: fica 10 minutos na memória, porque a pessoa costuma perguntar mais de uma coisa do mesmo dado
const lidas = new Map<string, { em: number; v: Promise<unknown> }>()
function lerFonte(f: string): Promise<unknown> {
  const x = lidas.get(f); if (x && Date.now() - x.em < 10 * 60e3) return x.v
  const v = ler(`indicadores/${f}`); void v.then((y) => { if (y != null) lidas.set(f, { em: Date.now(), v }) }) // falhou: não guarda, e a próxima pergunta lê de novo
  return v
}
let resto: Resto | undefined, ultima = ''
/** A mesma conta da Central (src/telas/Gestao.tsx): metas com gestão e metas dos Dados públicos. */
async function lerMetas({ area, topo }: GestaoTimi, itens: Item[]): Promise<LeituraMeta[]> {
  const [planos, tipo, salvas, alfa, sc, ed, pn] = await Promise.all([primeira<Plano[]>(escutarPlanos, []), ler<string>('indicadores/lugar/tipo'), ler<Record<string, MetaSalva>>('metas'),
    ler<DadosMetas['alfa']>('indicadores/alfabetizacao'), ler<DadosMetas['sc']>('indicadores/siconfi'), ler<DadosMetas['ed']>('indicadores/educacao_inep'), ler<DadosMetas['pn']>('indicadores/pni')])
  const governo = tipo === 'estado', valendo = planos.filter((p) => p.estado === 'valendo'), lido = [...new Set(valendo.flatMap((p) => (p.meta?.k?.startsWith('lido:') ? [p.meta.k] : [])))]
  const [nums, lidos, fora] = await Promise.all([
    Promise.all(caminhosDosNumeros(governo).map(async (c) => [c, await ler(`indicadores/${c}`)] as const)).then((l) => numerosDe(governo, Object.fromEntries(l))),
    Promise.all([...new Set(lido.map((k) => k.split(':')[1]))].map(async (q) => [q, await ler<Leitura>(`indicadores_leitura/${q}`)] as const)).then((l) => Object.fromEntries(l)),
    topo ? Promise.all(paresFora(planos).map(([id, org]) => primeira<Item | null>((f) => escutarItemFora(org, id, f), null).then((i) => i && { ...i, org }))) : [],
  ])
  const metas = Object.fromEntries(Object.entries(salvas ?? {}).filter(([, m]) => m && typeof m.meta === 'number' && !m.tirada_em)), todos = [...itens, ...fora.flatMap((i) => (i ? [i] : []))]
  const ind = indicadoresDeMeta({ alfa, sc, ed, pn, nums }).filter((i) => daPasta(i, area)), soltos = semObjetivo(planos, todos), vivos = [...planos, ...(soltos ? [soltos] : [])]
  const numeros: Numero[] = [...ind, ...numerosDoApp(todos), ...lido.flatMap((k): Numero[] => { const [, q, ...r] = k.split(':'), id = r.join(':'), l = lidos[q], n = l?.numeros?.find((x) => x.id === id || x.alias?.includes(id)); return n ? [{ id: k, nome: n.nome, curto: n.nome, grupo: '', fonte: l!.fonte, u: n.u === '%' ? '%' : '', casas: n.casas ?? 0, sentido: n.bom === 'cai' ? 'descer' : 'subir', atual: n.valor }] : [] })]
  const com = montarArvore(vivos, projetosDe(vivos, todos)).filter((o) => o.p.id !== SEM_OBJETIVO), usados = new Set(com.flatMap((o) => [o.p.indicador, o.p.meta?.de === 'publico' ? o.p.meta.k : undefined]).filter(Boolean))
  const publicas = ind.filter((i) => metas[i.id] && !usados.has(i.id) && !jaConcluida(planos, i.id, metas[i.id].em ?? metas[i.id].desde)).map((i) => ({ p: { id: '_ind_' + i.id, objetivo: i.nome, prazo: new Date(metas[i.id].ate, 11, 31, 18).getTime(), por: '', em: metas[i.id].desde, estado: 'valendo', indicador: i.id } as Plano, ps: [] }))
  return [...com, ...publicas].map((o) => lerMeta(o.p, o.ps, numeros, metas))
}

/** A última resposta de dado público ainda tem linhas para mostrar: a conversa põe o botão "Ver mais". */
export const temResto = () => Boolean(resto)

/** null = a pergunta não é sobre a gestão: o agente de regras responde. `semOutra` = o agente de regras não entendeu a frase: vale procurar em todos os dados. */
export async function responderGestao(dito: string, g: GestaoTimi, itens: Item[], antes?: Assunto, semOutra = false): Promise<FalaGestao | null> {
  const pedido = async (claro: boolean, fundo: boolean) => { const [dados, tipo, nome] = await Promise.all([lerDados(g.area), lerFonte('lugar/tipo'), lerFonte('lugar/nome')]); return { dados: { ...dados, lugar: { tipo: String(tipo ?? ''), nome: String(nome ?? '') } }, area: g.area, claro, fundo, estado: tipo === 'estado', ler: lerFonte } }
  if (antes === 'dados' && pedeOResto(dito)) {
    const r = resto ? mostrarResto(resto) : ultima ? await paginaInteira(ultima, await pedido(true, false)) : null
    if (r) { resto = r.resto; ultima = ''; return { assunto: 'dados', ...r } }
  }
  if (perguntaOQueEPente(dito)) return { assunto: 'pente', ...EXPLICA_PENTE }
  const a = assuntoDe(dito, antes); if (!a) return null
  if (a.assunto === 'pente') {
    const d = await abrirPenteComSenha(g.inst, g.org)
    return d ? { assunto: 'pente', reservado: true, ...responderPente(dito, d as PenteLido, Date.now(), frase) } : { assunto: 'pente', texto: 'Sem a senha, o pente-fino continua fechado.', abrir: '' }
  }
  if (a.assunto === 'metas') { const r = responderMetas(dito, await lerMetas(g, itens)); if (r) return { assunto: 'metas', ...r } }
  const r = await responderQualquerDado(dito, await pedido(a.claro, semOutra && a.pergunta))
  ultima = r?.abrir.split('dados:')[1] ?? ''
  resto = r?.resto
  return r && { assunto: 'dados', ...r }
}
