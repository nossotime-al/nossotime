import { useContext, useEffect, useState, type ReactNode } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST, ORG } from '../../lib/firebase'
import { contar, diasSemNovidade, ehMonitoramento, montarPauta, porQue, SEM_OBJETIVO, situacaoGrupo, situacaoProjeto, ultimaNovidade, type Objetivo } from '../../lib/arvore'
import { oQueAcontece, resultadosDe } from '../../lib/caminho'
import { darCiente, mudouDesdeVisto, NOME_ESTADO, ordemCentral, type CartaoCentral, type Estado } from '../../lib/central'
import { listaCartoes } from '../../lib/etapas'
import { rotaItem } from '../../lib/foraDoPlano'
import { lerObjetivo, lerPromessa, riscosDe, type ProjetoG, type Promessa, type RespostaRisco } from '../../lib/gestao'
import { itemDaCentral, partesDaCentral, type ItemBanco } from '../../lib/banco'
import { useResumo } from '../../lib/leituraDado'
import { useMeuPainel } from '../../lib/meuPainel'
import { numBR } from '../../lib/numero'
import { useGestaoViva } from '../gestaoViva'
import { contaMeta, fmt, fraseMeta, ORDEM, SIT, type Situacao } from '../Metas'
import { nomeQuem } from '../NaCentral'
import { Aguarda, Nums, type Saida } from './cartoes'
import { useBanco } from './dados'
import { Inteiro, useAbre, type LinhaAberta } from './Abrir'
import { LINHAS_NO_CARTAO, useCartaoLimpo } from '../../lib/cartaoLimpo'

/*
 * Cartões da Central da gestão no banco do painel (dono 23/12 19h46: "crie cartões que tem dentro da central para deixar no banco...
 * ser acompanhado dentro do painel, sem estar na tela central direto"). As contas são as da Central (gestaoViva.ts); nada é refeito aqui.
 * Fixos ("ce-…") e, para acompanhar uma coisa só, um cartão para cada objetivo ("ceo-"), projeto ("cep-"), meta ("cem-") e
 * número, comando ou reunião que a pessoa já acompanha ("cea-").
 */
const COR: Record<Estado, string> = { bom: 'verde', reg: 'ouro', pes: 'verm' }
const DO_SIT: Record<Situacao, Estado> = { atras: 'pes', rumo: 'bom', ok: 'bom', sem: 'reg' }
const reais = (v: number) => numBR(v, { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 })
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'America/Maceio' }).replace('.', '')
const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`
const SEM = 'Ainda não há projetos na Central.'

function useG() { const b = useBanco(); return { ...useGestaoViva(b.todas, b.itensCentral, b.area), ir: b.ir, eu: b.eu, area: b.area, reunioes: b.reunioes } }
function useNo<T>(sub: string): T | null | undefined {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, `instituicoes/${INST}/orgaos/${ORG}/${sub}`), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [sub])
  return v
}

type L = { k: string; t: string; s?: ReactNode; d?: ReactNode; e: Estado; /** feito e onde devia estar, de 0 a 100 */ p?: [number, number]; tocar?: () => void; /** sem outra tela para abrir: o que ela é e o que está por trás */ q?: string; l?: LinhaAberta[]; botao?: ReactNode }
/** Lista dos cartões da Central: o nome aparece inteiro e o risco na barra é onde devia estar hoje. */
function Linhas({ l, vazio, max = 5 }: { l: L[]; vazio: string; max?: number }) {
  const [mais, setMais] = useState(false), limpo = useCartaoLimpo(), inteiro = useContext(Inteiro), abre = useAbre()
  if (!l.length) return <p className="bk-vazio">{vazio}</p>
  const curta = limpo && !inteiro, v = l.slice(0, inteiro ? 200 : curta ? LINHAS_NO_CARTAO : mais ? 20 : max)
  return <>
    <div className="bk-ce">{v.map((x) => {
      const dentro = <><span className="bk-ce-t"><b>{x.t}</b>{x.d && <em>{x.d}</em>}</span>{x.p && <span className="bk-ce-p" aria-hidden="true"><i style={{ width: `${Math.max(2, Math.min(100, x.p[0]))}%` }} /><u style={{ left: `${Math.min(99, Math.max(0, x.p[1]))}%` }} /></span>}{x.s && !curta && <small>{x.s}</small>}</>
      const tocar = x.tocar ?? (abre && (() => abre({ v: x.d, t: x.t, s: typeof x.s === 'string' ? x.s : undefined, c: COR[x.e], q: x.q, l: x.l })))
      return <div key={x.k} className={'bk-ce-l ' + COR[x.e]}>{tocar ? <button type="button" onClick={tocar}>{dentro}</button> : <div>{dentro}</div>}{x.botao}</div>
    })}</div>
    {curta && l.length > v.length && <button type="button" className="bk-tudo" onClick={() => abre?.({ v: l.length, t: 'Ver tudo', l: l.map(emLinha) })}>Ver tudo ({l.length})</button>}
    {!inteiro && !curta && l.length > max && <button type="button" className="bk-mais" onClick={() => setMais(!mais)}>{mais ? 'Mostrar menos' : `Ver mais (${Math.min(l.length, 20) - max})`}</button>}
    {!inteiro && !curta && mais && l.length > 20 && <p className="bk-dica">E mais {l.length - 20}.</p>}
  </>
}
const texto = (x: ReactNode) => (typeof x === 'string' || typeof x === 'number' ? String(x) : undefined)
const emLinha = (x: L): LinhaAberta => ({ t: x.t, s: texto(x.s), d: texto(x.d), c: COR[x.e], f: x.tocar, q: x.q, l: x.l })
const doProjeto = (x: ProjetoG, ir: (h: string) => void, s?: ReactNode): L => { const z = situacaoProjeto(x); return { k: x.i.id, t: x.i.titulo, d: z.t, e: z.e, p: [x.l.feito, x.l.previsto], s: s ?? (x.i.responsavel_nome || 'sem responsável'), tocar: () => ir(rotaItem(x.i)) } }
const piorPrimeiro = (a: ProjetoG, b: ProjetoG) => (b.l.atraso ?? 0) - (a.l.atraso ?? 0) || (b.l.previsto - b.l.feito) - (a.l.previsto - a.l.feito)
const aberto = (x: ProjetoG) => situacaoProjeto(x).t !== 'Entregue'
const Lendo = () => <Aguarda t="Lendo a Central…" />

/* ---------------- fixos ---------------- */
function Situacao_(): Saida {
  const g = useG(), n = contar(g.projs), dos = (e: Estado) => g.projs.filter((x) => situacaoProjeto(x).e === e).sort(piorPrimeiro).map((x) => emLinha(doProjeto(x, g.ir)))
  if (g.lendo) return { corpo: <Lendo /> }
  if (!g.projs.length) return { corpo: <Aguarda t={SEM} /> }
  return { valor: n.ritmo, alerta: n.atrasado > 0, corpo: <><p className="bk-frase">{g.frase.titulo} {n.todos === 1 ? 'É 1 projeto.' : `São ${n.todos} projetos.`}</p>
    <Nums l={[{ v: n.ritmo, r: 'no ritmo', c: 'verde', q: 'Projetos que estão onde deviam estar hoje.', l: dos('bom') }, { v: n.atrasando, r: 'atrasando', c: 'ouro', q: 'Projetos que começaram a ficar para trás do que foi planejado.', l: dos('reg') }, { v: n.atrasado, r: n.atrasado === 1 ? 'atrasado' : 'atrasados', c: 'verm', q: 'Projetos longe do que deviam ter feito até hoje, ou com o prazo vencido.', l: dos('pes') }]} />
    {g.frase.alvo && <button type="button" className="bk-link" onClick={() => g.ir(rotaItem(g.frase.alvo!.i))}>Comece por {g.frase.alvo.i.titulo}</button>}</> }
}
const linhaObjetivo = (o: Objetivo, ir: (h: string) => void): L => { const l = lerObjetivo(o.ps), s = situacaoGrupo(o.ps), falta = Math.ceil((o.p.prazo - Date.now()) / 864e5); return { k: o.p.id, t: o.p.objetivo, d: s.t, e: s.e, p: [l.feito, l.previsto], s: `${o.ps.length} ${o.ps.length === 1 ? 'projeto' : 'projetos'}${falta > 0 ? `, faltam ${dias(falta)}` : ', prazo passou'}`, tocar: o.ps.length ? () => ir(rotaItem([...o.ps].sort(piorPrimeiro)[0].i)) : undefined } }
function Objetivos(): Saida {
  const g = useG(), l = g.arvore.filter((o) => o.p.id !== SEM_OBJETIVO)
  return { corpo: g.lendo ? <Lendo /> : <Linhas vazio="Ainda não há metas." l={l.map((o) => linhaObjetivo(o, g.ir))} /> }
}
function Atrasados(): Saida {
  const g = useG(), l = g.projs.filter((x) => situacaoProjeto(x).e !== 'bom').sort(piorPrimeiro)
  return { valor: l.length, alerta: l.length > 0, corpo: g.lendo ? <Lendo /> : <Linhas vazio={g.projs.length ? 'Todos os projetos estão no ritmo.' : SEM} l={l.map((x) => doProjeto(x, g.ir))} /> }
}
function Fazer(): Saida {
  const g = useG()
  return { valor: g.decisoes.length, corpo: g.lendo ? <Lendo /> : <Linhas vazio={g.projs.length ? 'Nada pede decisão sua hoje.' : SEM} l={g.decisoes.map((d) => ({ k: d.x.i.id, t: d.titulo, s: d.porque, e: situacaoProjeto(d.x).e, tocar: () => g.ir(rotaItem(d.x.i)) }))} /> }
}
function Parados(): Saida {
  const g = useG(), l = g.projs.filter((x) => aberto(x) && diasSemNovidade(x) > 7).sort((a, b) => ultimaNovidade(a) - ultimaNovidade(b))
  return { valor: l.length, alerta: l.length > 0, corpo: g.lendo ? <Lendo /> : <Linhas vazio={g.projs.length ? 'Todos os projetos tiveram novidade nos últimos 7 dias.' : SEM} l={l.map((x) => ({ ...doProjeto(x, g.ir), p: undefined, d: `há ${dias(diasSemNovidade(x))}` }))} /> }
}
function Entregas(): Saida {
  const g = useG(), l = g.projs.filter(aberto).flatMap((x) => { const e = listaCartoes(x.i.etapas).flatMap((c) => c.etapas).find((y) => !y.feito); return e ? [{ x, e }] : [] }).sort((a, b) => a.x.i.prazo - b.x.i.prazo)
  return { corpo: g.lendo ? <Lendo /> : <Linhas vazio={g.projs.length ? 'Nenhuma etapa esperando.' : SEM} l={l.map(({ x, e }) => ({ k: x.i.id, t: e.texto, s: `${x.i.titulo} · ${x.i.responsavel_nome || 'sem responsável'}`, d: `prazo ${dia(x.i.prazo)}`, e: situacaoProjeto(x).e, tocar: () => g.ir(rotaItem(x.i)) }))} /> }
}
function MetasGestao(): Saida {
  const g = useG(), l = g.ind.flatMap((i) => { const m = g.metas?.[i.id]; return m ? [{ i, m, c: contaMeta(m, i.atual, i.sentido) }] : [] }).sort((a, b) => ORDEM[a.c.sit] - ORDEM[b.c.sit])
  return { valor: l.filter((x) => x.c.sit !== 'atras').length, alerta: l.some((x) => x.c.sit === 'atras'), corpo: <Linhas vazio="Nenhuma meta ainda. Elas são criadas na Central, em Novo, Meta." l={l.map(({ i, m, c }) => ({ k: i.id, t: i.nome, d: SIT[c.sit], e: DO_SIT[c.sit], p: [c.p * 100, c.tempo * 100], s: `hoje ${i.atual != null ? fmt(i, i.atual) : 'sem dado'}, meta ${fmt(i, m.meta)} até ${m.ate}`, tocar: () => g.ir('#dados/' + i.painel) }))} /> }
}
function Pioraram(): Saida {
  const g = useG(), resumo = useResumo(g.area), l = resultadosDe(resumo ?? [], g.area)
  return { valor: l.length, corpo: <Linhas vazio="Nenhum número público piorou na última leitura." l={l.map((r) => { const a = oQueAcontece(r, g.projs)[0]; return { k: r.k, t: r.nome, d: r.mostra, e: r.ruim ? 'pes' : 'reg', s: <>{r.forte}{a && <><br />{a.por === 'confirmada' ? 'Em andamento' : 'Pista'}: {a.x.i.titulo}</>}</>, tocar: () => g.ir('#dados/' + r.pagina) } })} /> }
}
function Acompanho(): Saida {
  const { central } = useMeuPainel(), b = useBanco()
  // projeto e obra já aparecem nos outros cartões; aqui fica o que a pessoa mandou acompanhar
  const l = Object.values(central ?? {}).filter((c) => !(c.tipo === 'item' && b.itensCentral.some((i) => i.id === c.ref && i.formato !== 'simples'))).sort((x, y) => Number(mudouDesdeVisto(y)) - Number(mudouDesdeVisto(x)) || ordemCentral(x, y))
  const mud = l.filter(mudouDesdeVisto).length
  return { valor: mud, alerta: mud > 0, corpo: <Linhas vazio="Você ainda não acompanha nada. Toque num dado público e escolha Colocar na central." l={l.map((c) => ({ k: c.id, t: c.nome, d: c.ultimo?.txt ?? 'aguardando', e: c.ultimo?.e ?? 'reg', s: mudouDesdeVisto(c) ? `Mudou: era ${c.visto?.txt}` : `${NOME_ESTADO[c.ultimo?.e ?? 'reg']} · ${c.origem}`, tocar: () => b.ir(origem(c)), botao: mudouDesdeVisto(c) ? <Ciente c={c} /> : undefined }))} /> }
}
const origem = (c: CartaoCentral) => (c.tipo === 'dado' && c.painel ? '#dados/' + c.painel : c.tipo === 'item' ? '#item/' + c.ref : c.tipo === 'reuniao' ? '#reuniao/' + c.ref : '#painel/central/acompanho/' + c.id)
function Ciente({ c }: { c: CartaoCentral }) { const { eu } = useBanco(); return <button type="button" className="bk-ce-ok" onClick={() => darCiente(c.id, nomeQuem(eu.nome))} aria-label={`Dar ciente em ${c.nome}`}>Ciente</button> }
function Riscos(): Saida {
  const g = useG(), resp = useNo<Record<string, RespostaRisco>>('riscos'), l = riscosDe(g.projs).filter((r) => !resp?.[r.x.i.id])
  return { valor: l.length, alerta: l.length > 0, corpo: g.lendo || resp === undefined ? <Lendo /> : <Linhas vazio={g.projs.length ? 'Nenhum risco sem resposta.' : SEM} l={l.map((r) => ({ k: r.x.i.id, t: r.x.i.titulo, s: `Se nada mudar: ${r.motivo}`, d: `risco ${r.nota >= 15 ? 'alto' : r.nota >= 8 ? 'médio' : 'baixo'}`, e: r.nota >= 15 ? 'pes' : 'reg', tocar: () => g.ir('#painel/central/gestao/riscos') }))} /> }
}
function Dinheiro(): Saida {
  const g = useG(), soma = (ps: ProjetoG[]) => ps.reduce((s, x) => s + (x.orc ?? 0), 0), conv = g.projs.filter((x) => x.conv), falta = conv.reduce((s, x) => s + Math.max(0, (x.conv!.valor ?? 0) - (x.conv!.liberado ?? 0)), 0), tot = soma(g.projs)
  const l = g.arvore.map((o) => ({ o, v: soma(o.ps) })).filter((x) => x.v).sort((a, b) => b.v - a.v)
  if (g.lendo) return { corpo: <Lendo /> }
  if (!tot && !conv.length) return { corpo: <Aguarda t={g.projs.length ? 'Nenhum projeto tem valor informado ainda.' : SEM} /> }
  return { valor: tot, corpo: <><Nums l={[{ v: tot ? reais(tot) : '—', r: 'previsto nos projetos', c: 'azul', q: 'Soma do valor informado em cada projeto.', l: g.projs.filter((x) => x.orc).sort((a, b) => (b.orc ?? 0) - (a.orc ?? 0)).map((x) => ({ ...emLinha(doProjeto(x, g.ir)), d: reais(x.orc!) })) }, { v: conv.length ? reais(falta) : '—', r: 'de convênio a liberar', c: 'ouro', q: 'O que ainda falta entrar dos convênios ligados aos projetos.', l: conv.map((x) => ({ ...emLinha(doProjeto(x, g.ir)), d: reais(Math.max(0, (x.conv!.valor ?? 0) - (x.conv!.liberado ?? 0))) })), vazio: 'Nenhum projeto com convênio.' }]} />
    <Linhas vazio="" l={l.map(({ o, v }) => { const r = lerObjetivo(o.ps); return { k: o.p.id, t: o.p.objetivo, d: reais(v), s: `${r.feito}% feito`, e: situacaoGrupo(o.ps).e, q: 'Soma do valor dos projetos desta meta.', l: o.ps.map((x) => ({ ...emLinha(doProjeto(x, g.ir)), d: x.orc ? reais(x.orc) : 'sem valor' })) } })} /></> }
}
function Promessas(): Saida {
  const g = useG(), no = useNo<Record<string, Omit<Promessa, 'id'>>>('promessas')
  const l = Object.entries(no ?? {}).filter(([, p]) => p && !p.tirada_em).map(([id, p]) => { const x = { ...p, id }; return { x, r: lerPromessa(x, g.projs) } }).sort((a, b) => (a.r.pct ?? -1) - (b.r.pct ?? -1))
  return { corpo: g.lendo || no === undefined ? <Lendo /> : <Linhas vazio="Nenhuma promessa cadastrada. Elas são cadastradas na Central, em Relatórios." l={l.map(({ x, r }) => ({ k: x.id, t: x.texto, d: r.pct != null ? `${r.pct}% entregue` : 'sem projeto', s: x.fonte, e: r.pct == null || r.pct < 35 ? 'pes' : r.pct < 70 ? 'reg' : 'bom', p: r.pct != null ? [r.pct, 100] : undefined, q: r.pct != null ? 'Quanto já foi entregue pelos projetos ligados a esta promessa.' : 'Nenhum projeto está ligado a esta promessa.' }))} /> }
}
function Pauta(): Saida {
  const g = useG(), d0 = new Date().setHours(0, 0, 0, 0), rs = g.reunioes.filter(ehMonitoramento)
  const prox = rs.filter((r) => r.status !== 'encerrada' && (r.status === 'ativa' || r.quando >= d0)).sort((a, b) => a.quando - b.quando)[0], ult = rs.filter((r) => r.status === 'encerrada').sort((a, b) => b.quando - a.quando)[0]
  const l = montarPauta(g.projs, riscosDe(g.projs), ult?.quando ?? 0)
  return { valor: l.length, corpo: g.lendo ? <Lendo /> : <><p className="bk-frase">{prox ? `${new Date(prox.quando).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Maceio' })}, ${new Date(prox.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })}` : 'Sem reunião marcada.'}</p>
    <Linhas vazio={g.projs.length ? 'Nada na pauta: todos os projetos estão no ritmo.' : SEM} l={l.map((x) => doProjeto(x, g.ir, porQue(x).causa))} /></> }
}
function Responsaveis(): Saida {
  const g = useG(), m = new Map<string, ProjetoG[]>()
  for (const x of g.projs.filter(aberto)) { const k = x.i.responsavel_nome || 'Sem responsável'; m.set(k, [...(m.get(k) ?? []), x]) }
  const l = [...m].map(([nome, ps]) => ({ nome, ps, fora: ps.filter((x) => situacaoProjeto(x).e !== 'bom').sort(piorPrimeiro) })).sort((a, b) => b.fora.length - a.fora.length || b.ps.length - a.ps.length)
  return { corpo: g.lendo ? <Lendo /> : <Linhas vazio={SEM} l={l.map((x) => ({ k: x.nome, t: x.nome, d: x.fora.length ? `${x.fora.length} fora do ritmo` : 'tudo no ritmo', s: `${x.ps.length} ${x.ps.length === 1 ? 'projeto' : 'projetos'}${x.fora[0] ? `, o mais atrasado é ${x.fora[0].i.titulo}` : ''}`, e: x.fora.length ? situacaoGrupo(x.fora).e : 'bom', tocar: () => g.ir(rotaItem((x.fora[0] ?? x.ps[0]).i)) }))} /> }
}

/* ---------------- uma coisa só ---------------- */
const Sumiu = ({ t }: { t: string }) => <p className="bk-vazio">{t} Pode tirar este cartão.</p>
function UmObjetivo(id: string): Saida {
  const g = useG(), o = g.arvore.find((x) => x.p.id === id)
  if (g.lendo) return { corpo: <Lendo /> }
  if (!o) return { corpo: <Sumiu t="Esta meta não está mais na Central." /> }
  const l = lerObjetivo(o.ps), s = situacaoGrupo(o.ps), falta = Math.ceil((o.p.prazo - Date.now()) / 864e5)
  return { valor: l.feito, alerta: s.e === 'pes', corpo: <><Nums l={[{ v: `${l.feito}%`, r: 'feito', c: COR[s.e], q: 'Quanto os projetos desta meta já andaram.' }, { v: `${l.previsto}%`, r: 'devia estar', q: 'Onde a meta devia estar hoje, pelo prazo combinado.' }, { v: Math.max(0, falta), r: falta === 1 ? 'dia para o prazo' : 'dias para o prazo', q: `O prazo é ${dia(o.p.prazo)}.` }]} />
    <Linhas vazio="Ainda não há projetos nesta meta." l={[...o.ps].sort(piorPrimeiro).map((x) => doProjeto(x, g.ir))} /></> }
}
function UmProjeto(id: string): Saida {
  const g = useG(), x = g.projs.find((y) => y.i.id === id)
  if (g.lendo) return { corpo: <Lendo /> }
  if (!x) return { corpo: <Sumiu t="Este projeto não está mais na Central." /> }
  const s = situacaoProjeto(x), pq = porQue(x), e = listaCartoes(x.i.etapas).flatMap((c) => c.etapas).find((y) => !y.feito)
  return { valor: x.l.feito, alerta: s.e === 'pes', corpo: <><Linhas vazio="" l={[{ ...doProjeto(x, g.ir), t: s.t, d: `${x.l.feito}% feito`, s: `${x.i.responsavel_nome || 'sem responsável'} · prazo ${dia(x.i.prazo)}` }]} />
    <p className="bk-frase">{pq.causa} {pq.seNada}</p>{e && <p className="bk-dica">Próxima etapa: {e.texto}</p>}</> }
}
function UmaMeta(id: string): Saida {
  const g = useG(), i = g.ind.find((x) => x.id === id), m = g.metas?.[id]
  if (g.metas === undefined || !i) return { corpo: <Lendo /> }
  if (!m) return { corpo: <Sumiu t="Esta meta foi tirada." /> }
  const c = contaMeta(m, i.atual, i.sentido), e = DO_SIT[c.sit]
  return { valor: i.atual ?? undefined, alerta: c.sit === 'atras', corpo: <><Nums l={[{ v: i.atual != null ? fmt(i, i.atual) : '—', r: 'hoje', c: COR[e], q: fraseMeta(i, m) }, { v: fmt(i, m.meta), r: `meta até ${m.ate}`, q: fraseMeta(i, m) }]} />
    <Linhas vazio="" l={[{ k: id, t: SIT[c.sit], s: fraseMeta(i, m), e, p: [c.p * 100, c.tempo * 100], tocar: () => g.ir('#dados/' + i.painel) }]} /></> }
}
function UmAcompanhado(id: string): Saida {
  const { central } = useMeuPainel(), { ir } = useBanco(), c = central?.[id]
  if (!c) return { corpo: <Sumiu t="Você não acompanha mais este número." /> }
  const e = c.ultimo?.e ?? 'reg', mudou = mudouDesdeVisto(c), ps = (c.pontos ?? []).map((p) => p.v), ant = ps.length > 1 ? ps[ps.length - 2] : undefined
  return { valor: c.ultimo?.v ?? undefined, anterior: ant, serie: ps.slice(-24), alerta: e === 'pes', corpo: <><Nums l={[{ v: c.ultimo?.txt ?? '—', r: NOME_ESTADO[e], c: COR[e], q: `${c.nome}. ${c.origem}${c.ultimo ? `, lido em ${dia(c.ultimo.em)}` : ''}.` }]} />
    <Linhas vazio="" l={[{ k: c.id, t: mudou ? `Mudou: era ${c.visto?.txt}` : 'Sem mudança desde a última vez que você viu', s: `${c.origem}${c.ultimo ? ` · ${dia(c.ultimo.em)}` : ''}`, e, tocar: () => ir(origem(c)), botao: mudou ? <Ciente c={c} /> : undefined }]} /></> }
}

const FIXOS: Record<string, () => Saida> = {
  'ce-situacao': Situacao_, 'ce-fazer': Fazer, 'ce-objetivos': Objetivos, 'ce-atrasados': Atrasados, 'ce-parados': Parados, 'ce-entregas': Entregas, 'ce-responsaveis': Responsaveis,
  'ce-metas': MetasGestao, 'ce-pioraram': Pioraram, 'ce-acompanho': Acompanho, 'ce-riscos': Riscos, 'ce-dinheiro': Dinheiro, 'ce-promessas': Promessas, 'ce-pauta': Pauta,
}
const DE_UM: Record<string, (id: string) => Saida> = { ceo: UmObjetivo, cep: UmProjeto, cem: UmaMeta, cea: UmAcompanhado }
export function cartaoDaCentral(id: string): (() => Saida) | undefined {
  const p = partesDaCentral(id)
  return FIXOS[id] ?? (p ? () => DE_UM[p.tipo](p.id) : undefined)
}

/** O que a pessoa pode acompanhar num cartão só, para a aba "Central" do banco. */
export function useUmPorUm(): { lendo: boolean; grupos: { nome: string; l: ItemBanco[]; vazio: string }[] } {
  const g = useG(), { central } = useMeuPainel()
  return { lendo: g.lendo, grupos: [
    { nome: 'Um cartão para cada número que você acompanha', vazio: 'Toque num dado público e escolha Colocar na central, Só acompanhar.', l: Object.values(central ?? {}).filter((c) => c.tipo !== 'tela' && !g.projs.some((x) => x.i.id === c.ref)).map((c) => itemDaCentral('cea', c.id, c.nome, `${c.origem}: ${c.ultimo?.txt ?? 'aguardando'}.`)) },
    { nome: 'Um cartão para cada meta', vazio: 'Nenhuma meta criada.', l: g.ind.filter((i) => g.metas?.[i.id]).map((i) => itemDaCentral('cem', i.id, `Meta: ${i.nome}`, `Hoje ${i.atual != null ? fmt(i, i.atual) : 'sem dado'}, meta ${fmt(i, g.metas![i.id].meta)} até ${g.metas![i.id].ate}.`)) },
    { nome: 'Um cartão para cada meta', vazio: 'Nenhuma meta ainda.', l: g.arvore.filter((o) => o.p.id !== SEM_OBJETIVO).map((o) => itemDaCentral('ceo', o.p.id, o.p.objetivo, `${o.ps.length} ${o.ps.length === 1 ? 'projeto' : 'projetos'}, com o que está feito e o que devia estar.`)) },
    { nome: 'Um cartão para cada projeto', vazio: 'Nenhum projeto na Central.', l: g.projs.filter(aberto).map((x) => itemDaCentral('cep', x.i.id, x.i.titulo, `${x.i.responsavel_nome || 'Sem responsável'}, ${x.l.feito}% feito.`)) },
  ] }
}
