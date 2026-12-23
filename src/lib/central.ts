import { mudarPainel, novoId, type ConfigPainel } from './meuPainel'
import { andamento, atrasado, fechado, percentual, semPct, type Item, type Reuniao } from './modelo'
import type { Indicador } from '../telas/Metas'
import { lerProjeto } from './plano'
import type { NumeroLido } from './leituraDado'

/*
 * Central de monitoramento (dono 21/12, Modelo B: três colunas Péssimo, Regular e Bom).
 * Cada chefe põe na central o que quiser acompanhar: dado público, comando/monitoramento e reunião (ata).
 * Cada cartão guarda TODO o histórico (valores, mudanças de estado, ciente, fixar, metas e comandos gerados)
 * e PISCA quando o dado muda, até a pessoa tocar em Ciente. Cartão fixado fica no topo da coluna.
 * Fica no painel da pessoa (paineis/{uid}.central), a mesma regra do banco que o painel já usa.
 */
export type Estado = 'bom' | 'reg' | 'pes'
/** dono 21/12 (19h42): TUDO pode ir para a central. pente = achado do pente-fino (contrato ou tipo de gasto); tela = cartão do Banco do painel (dados, gastos, despesas). */
export type TipoCentral = 'dado' | 'item' | 'reuniao' | 'pente' | 'tela'
export type Leitura = { v: number | null; txt: string; e: Estado; ref?: string }
export type EventoCentral = { em: number; t: 'entrou' | 'valor' | 'estado' | 'ciente' | 'fixou' | 'desfixou' | 'faixa' | 'meta' | 'comando'; txt: string; v?: number | null; e?: Estado }
export type Faixa = { bom: number; pes: number }
export type CartaoCentral = {
  id: string; tipo: TipoCentral; ref: string; nome: string; origem: string; em: number; por?: string
  fixado?: number
  /** dados: unidade, casas e se melhorar é subir ou descer */
  u?: string; casas?: number; sentido?: 'subir' | 'descer'; faixa?: Faixa; entrada?: number | null
  ultimo?: Leitura & { em: number }
  visto?: Leitura & { em: number }
  /** dado público: página de onde o número veio */ painel?: string
  /** pontos do gráfico (um por mudança de valor) */
  pontos?: { em: number; v: number; e: Estado }[]
  eventos?: EventoCentral[]
}
export const MAX_EVENTOS = 400
export const MAX_PONTOS = 400
export const NOME_ESTADO: Record<Estado, string> = { bom: 'Bom', reg: 'Regular', pes: 'Péssimo' }
export const NOME_TIPO: Record<TipoCentral, string> = { dado: 'Dados públicos', item: 'Monitoramento', reuniao: 'Ata da reunião', pente: 'Pente-fino', tela: 'Cartão do painel' }
/** Quem tem a Central de monitoramento (a mesma regra do painel): dono, prefeito, vice, gabinetes e secretários. */
export const temCentral = (eu: { dono?: unknown; tipo?: string } | null | undefined) => Boolean(eu) && (Boolean(eu!.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu!.tipo ?? ''))

/* ------------------------------------------------------------------ estados */

/** Faixas de partida conhecidas (lei ou meta nacional); o resto parte do valor do dia em que entrou. */
export function faixaPadrao(i: Pick<Indicador, 'id' | 'sentido' | 'atual'>): Faixa {
  if (i.id.startsWith('vacina_')) return { bom: 95, pes: 80 }
  if (i.id === 'aplicado_saude') return { bom: 16, pes: 15 }
  if (i.id === 'aplicado_ensino') return { bom: 26, pes: 25 }
  if (i.id === 'fundeb_salarios') return { bom: 72, pes: 70 }
  if (i.id === 'pessoal') return { bom: 48.6, pes: 51.3 }
  const a = i.atual ?? 0
  const passo = Math.abs(a) * 0.05 || 1
  return i.sentido === 'subir' ? { bom: a, pes: +(a - passo).toFixed(2) } : { bom: a, pes: +(a + passo).toFixed(2) }
}
/** subir: bom se chegou no "bom", péssimo se ficou abaixo do "péssimo". descer: o contrário. */
export function estadoDoValor(v: number, f: Faixa, sentido: 'subir' | 'descer'): Estado {
  if (sentido === 'subir') return v >= f.bom ? 'bom' : v < f.pes ? 'pes' : 'reg'
  return v <= f.bom ? 'bom' : v > f.pes ? 'pes' : 'reg'
}
const fmt = (v: number, u = '', casas = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + u
export const textoValor = (c: Pick<CartaoCentral, 'u' | 'casas'>, v: number) => fmt(v, c.u ?? '', c.casas ?? 1)

const DIA = 86400e3
/** Comando/monitoramento: resolvido ou em dia = bom; prazo em até 2 dias sem estar perto do fim = regular; atrasado = péssimo. */
export function lerItem(i: Item | undefined, agora = Date.now()): Leitura {
  if (!i) return { v: null, txt: 'não encontrado', e: 'reg' }
  if (i.status === 'resolvido') return { v: 100, txt: 'Concluído', e: 'bom' }
  if (i.status === 'cancelado' || i.status === 'rejeitado') return { v: null, txt: i.status === 'cancelado' ? 'Cancelado' : 'Recusado', e: 'reg' }
  // Plano da gestão (dono 21/12): o projeto muda de coluna sozinho pelo ritmo contra o prazo, antes de atrasar
  if (i.plano || i.formato !== 'simples') { const p = lerProjeto(i, agora); return { v: p.feito, txt: andamento(i) + (p.atraso ? ` · atrasa ${p.atraso} ${p.atraso === 1 ? 'dia' : 'dias'}` : ''), e: p.e } }
  const pct = i.formato !== 'simples' && !semPct(i) ? percentual(i) : null
  const txt = pct != null ? `${pct}%` : fechado(i) ? 'Fechado' : 'Em andamento'
  if (atrasado(i, agora)) return { v: pct, txt, e: 'pes' }
  const perto = i.prazo - agora < 2 * DIA
  return { v: pct, txt, e: perto && (pct == null || pct < 80) ? 'reg' : i.nivel === 'urgente' && (pct ?? 0) < 50 ? 'reg' : 'bom' }
}
/** Reunião: encerrada com ata = bom; sem ata há mais de 2 dias = péssimo; marcada com recusa ou ainda sem ata = regular. */
export function lerReuniao(r: Reuniao | undefined, agora = Date.now()): Leitura {
  if (!r) return { v: null, txt: 'não encontrada', e: 'reg' }
  const ps = Object.values(r.participantes ?? {})
  const sim = ps.filter((p) => p.status === 'aceito' || p.status === 'participando' || p.status === 'ciente').length
  if (r.status === 'encerrada') {
    if (r.ata?.texto) return { v: 1, txt: 'Ata registrada', e: 'bom' }
    return { v: 0, txt: 'Sem ata', e: agora - r.quando > 2 * DIA ? 'pes' : 'reg' }
  }
  const recusas = ps.filter((p) => p.status === 'recusado').length
  const txt = ps.length ? `${sim} de ${ps.length} confirmados` : r.status === 'ativa' ? 'Acontecendo agora' : 'Marcada'
  return { v: ps.length ? sim : null, txt, e: recusas > 0 || (r.quando - agora < DIA && ps.length > 0 && sim < ps.length) ? 'reg' : 'bom' }
}
/** Pente-fino: grave = péssimo, atenção = regular, sem indício = bom. Os dados são exclusivos: a leitura fica a do dia em que entrou. */
export function lerPente(nivel: 'grave' | 'atencao' | 'ok', txt: string): Leitura {
  return { v: null, txt, e: nivel === 'grave' ? 'pes' : nivel === 'atencao' ? 'reg' : 'bom' }
}
/** Cartão do painel: com alerta = péssimo; sem alerta = bom. O valor do cartão vira o número do histórico. */
export function lerTela(s: { valor?: number; alerta?: boolean } | null | undefined): Leitura {
  if (!s) return { v: null, txt: 'aguardando', e: 'reg' }
  const txt = s.valor != null ? s.valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + (s.alerta ? ' · com alerta' : '') : s.alerta ? 'Com alerta' : 'Sem alerta'
  return { v: s.valor ?? null, txt, e: s.alerta ? 'pes' : 'bom' }
}
export function lerDado(c: CartaoCentral, i: Indicador | undefined): Leitura {
  if (!i || i.atual == null) return { v: null, txt: 'aguardando coleta', e: c.ultimo?.e ?? 'reg' }
  const f = c.faixa ?? faixaPadrao(i)
  return { v: i.atual, txt: textoValor(c, i.atual), e: estadoDoValor(i.atual, f, c.sentido ?? i.sentido) }
}

/**
 * Dono 23/12: "cada dado que a gente clicar tem que ter a opção pôr na central". Três jeitos de um número se manter em dia:
 *  - número das Metas: a referência é o id dele, como sempre foi;
 *  - número com leitura pronta do servidor: "lido:{quadro}:{id}", o vigia do painel lê a leitura nova;
 *  - qualquer outra linha: "linha:{página}:{linha}", atualiza quando a pessoa abre a página do dado.
 */
export const refLido = (quadro: string, id: string) => `lido:${quadro}:${id}`
export const refLinha = (pagina: string, chave: string) => `linha:${pagina}:${chave}`.slice(0, 200)
export const partesLido = (r: string) => { const m = /^lido:([^:]+):(.+)$/.exec(r); return m ? { quadro: m[1], id: m[2] } : null }
const DA_SITUACAO: Record<NumeroLido['situacao'], Estado> = { ruim: 'pes', atencao: 'reg', neutro: 'reg', bom: 'bom' }
export const lerLido = (n: NumeroLido): Leitura => ({ v: n.valor, txt: n.mostra, e: DA_SITUACAO[n.situacao] })

/* ------------------------------------------------------------------ gravar */

const evento = (c: CartaoCentral, e: EventoCentral): CartaoCentral => ({ ...c, eventos: [e, ...(c.eventos ?? [])].slice(0, MAX_EVENTOS) })
const mudarCentral = (f: (x: Record<string, CartaoCentral>) => Record<string, CartaoCentral>) => mudarPainel((c: ConfigPainel) => ({ ...c, central: f({ ...(c.central ?? {}) }) }))
export const jaNaCentral = (central: Record<string, CartaoCentral> | undefined, tipo: TipoCentral, ref: string) => Object.values(central ?? {}).find((c) => c.tipo === tipo && c.ref === ref)

export function colocarNaCentral(base: Omit<CartaoCentral, 'id' | 'em' | 'eventos' | 'pontos' | 'ultimo' | 'visto'>, l: Leitura, por: string): string {
  const id = 'ct' + novoId()
  const agora = Date.now()
  const ult = { ...l, em: agora }
  mudarCentral((x) => {
    if (jaNaCentral(x, base.tipo, base.ref)) return x
    x[id] = { ...base, id, em: agora, por, entrada: l.v, ultimo: ult, visto: ult, pontos: l.v != null ? [{ em: agora, v: l.v, e: l.e }] : [], eventos: [{ em: agora, t: 'entrou', txt: `Entrou na central · ${por} · valor de partida ${l.txt} (${NOME_ESTADO[l.e]})`, v: l.v, e: l.e }] }
    return x
  })
  return id
}
/** Leitura nova: grava o ponto, a mudança de valor e a de estado. O cartão passa a piscar (visto fica para trás). */
export function registrarLeituras(central: Record<string, CartaoCentral> | undefined, leituras: Record<string, Leitura>) {
  const mudou = Object.entries(leituras).filter(([id, l]) => { const c = central?.[id]; return c && (c.ultimo?.txt !== l.txt || c.ultimo?.e !== l.e) })
  if (!mudou.length) return
  const agora = Date.now()
  mudarCentral((x) => {
    for (const [id, l] of mudou) {
      let c = x[id]; if (!c) continue
      const antes = c.ultimo
      if (antes?.txt !== l.txt) c = evento(c, { em: agora, t: 'valor', txt: antes ? `Mudou de ${antes.txt} para ${l.txt}` : `Ficou em ${l.txt}`, v: l.v, e: l.e })
      if (antes && antes.e !== l.e) c = evento(c, { em: agora, t: 'estado', txt: `Passou de ${NOME_ESTADO[antes.e]} para ${NOME_ESTADO[l.e]}`, v: l.v, e: l.e })
      if (l.v != null) c = { ...c, pontos: [...(c.pontos ?? []), { em: agora, v: l.v, e: l.e }].slice(-MAX_PONTOS) }
      x[id] = { ...c, ultimo: { ...l, em: agora } }
    }
    return x
  })
}
export const mudouDesdeVisto = (c: CartaoCentral) => Boolean(c.ultimo && c.visto && (c.ultimo.txt !== c.visto.txt || c.ultimo.e !== c.visto.e))
export function darCiente(id: string, por: string) {
  mudarCentral((x) => { const c = x[id]; if (!c?.ultimo) return x; x[id] = evento({ ...c, visto: { ...c.ultimo } }, { em: Date.now(), t: 'ciente', txt: `${por} deu ciente (${c.ultimo.txt}, ${NOME_ESTADO[c.ultimo.e]})` }); return x })
}
export function alternarFixado(id: string, por: string) {
  mudarCentral((x) => { const c = x[id]; if (!c) return x; const fix = !c.fixado; x[id] = evento({ ...c, fixado: fix ? Date.now() : undefined }, { em: Date.now(), t: fix ? 'fixou' : 'desfixou', txt: fix ? `Fixado na central por ${por}` : `Tirado do topo por ${por}` }); return x })
}
export function mudarFaixa(id: string, f: Faixa, sentido: 'subir' | 'descer', c0: CartaoCentral) {
  mudarCentral((x) => { const c = x[id]; if (!c) return x; x[id] = evento({ ...c, faixa: f, sentido }, { em: Date.now(), t: 'faixa', txt: `Faixas novas: Bom ${sentido === 'subir' ? 'a partir de' : 'até'} ${textoValor(c0, f.bom)}, Péssimo ${sentido === 'subir' ? 'abaixo de' : 'acima de'} ${textoValor(c0, f.pes)}` }); return x })
}
export function anotarNaCentral(id: string, t: EventoCentral['t'], txt: string) {
  mudarCentral((x) => { const c = x[id]; if (!c) return x; x[id] = evento(c, { em: Date.now(), t, txt }); return x })
}
export function tirarDaCentral(id: string) {
  mudarCentral((x) => { delete x[id]; return x })
}

/** Ordem dentro da coluna: fixados primeiro (o mais antigo fixado em cima), depois o que mudou, depois o mais novo. */
export function ordemCentral(a: CartaoCentral, b: CartaoCentral) {
  return Number(Boolean(b.fixado)) - Number(Boolean(a.fixado)) || (a.fixado ?? 0) - (b.fixado ?? 0) || Number(mudouDesdeVisto(b)) - Number(mudouDesdeVisto(a)) || (b.ultimo?.em ?? 0) - (a.ultimo?.em ?? 0)
}

/** Tempo em cada estado, a partir dos pontos do histórico (dias). */
export function diasPorEstado(c: CartaoCentral, agora = Date.now()): Record<Estado, number> {
  const r: Record<Estado, number> = { bom: 0, reg: 0, pes: 0 }
  const ps = c.pontos ?? []
  ps.forEach((p, k) => { const fim = ps[k + 1]?.em ?? agora; r[p.e] += Math.max(0, fim - p.em) / DIA })
  return r
}

/** Histórico em planilha (CSV, abre no Excel). */
export function csvHistorico(c: CartaoCentral) {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  const linhas = [['Quando', 'O que aconteceu', 'Valor', 'Estado'].join(';'),
    ...[...(c.eventos ?? [])].reverse().map((e) => [new Date(e.em).toLocaleString('pt-BR'), q(e.txt), e.v != null ? String(e.v).replace('.', ',') : '', e.e ? NOME_ESTADO[e.e] : ''].join(';'))]
  return '\uFEFF' + linhas.join('\n')
}
