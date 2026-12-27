import { abrirNaFoto, filmeDoChamado, fotoClicavel } from '../../lib/filmeFotos'
import { useContext, useEffect, useState, type ReactNode } from 'react'
import { numBR } from '../../lib/numero'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../../lib/firebase'
import { atrasado, cargoChefe, chefeMaior, ehEstado, fechado, tituloChefe, type Item } from '../../lib/modelo'
import { cienciaDoItem } from '../../lib/ciencia'
import { faixa } from '../../lib/indice'
import { mesBanco } from '../../lib/banco'
import { mudarPainel, useMeuPainel } from '../../lib/meuPainel'
import { toque } from '../../lib/toque'
import { corNota, indice, notaDe } from '../../lib/notaVistoria'
import { abrirFilme, filmeDaVistoria, filmeDoFormulario, type Cena, type VisitaCompleta } from '../../lib/filmeVistoria'
import { modeloDe, type ModeloFormulario, type Resposta } from '../../lib/formulariosCatalogo'
import { useAgora, useBanco, useDosOrgaos, useIndicador, useMesAtras, type ItemOrg } from './dados'
import { PerguntarIA } from './ia'
import { Inteiro, Toca, useAbre, type LinhaAberta } from './Abrir'
import { LINHAS_NO_CARTAO, nomeCalmo, nomeNoCartao, semAcento, useCartaoLimpo } from '../../lib/cartaoLimpo'
import { Ajuda } from '../Ajuda'

/*
 * B3-10: os 54 cartões do banco do painel. Cada cartão devolve a frente, o verso (detalhe) e, quando tem,
 * o número principal, o anterior (seta), a série (mini gráfico) e a meta (selo). Os efeitos usam isso.
 */
export type Saida = { corpo: ReactNode; verso?: ReactNode; /** só no cartão aberto: o que ele não mostra fechado */ mais?: ReactNode; valor?: number; anterior?: number; serie?: number[]; meta?: { atual: number; alvo: number }; alerta?: boolean }

const DIA = 864e5
const hoje0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }
const fimEm = (i: Item) => i.fechamento?.em ?? (i.status === 'resolvido' ? i.atualizado_em ?? i.criado_em : 0)
const noPrazo = (i: Item) => i.status === 'resolvido' && fimEm(i) <= i.prazo
const quem = (i: Item) => Object.values(i.responsaveis ?? {})[0] ?? i.responsavel_nome ?? ''
const respIds = (i: Item) => [...new Set([...Object.keys(i.responsaveis ?? {}), ...(i.responsavel ? [i.responsavel] : []), ...Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel === 'destino').map(([u]) => u)])]
const n0 = (v: number) => numBR(v)
const reais = (v: number) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 })
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Maceio' })
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })
const curto = (t: string, n = 34) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
export function falta(ms: number) {
  if (ms <= 0) return 'venceu'
  const d = Math.floor(ms / DIA), h = Math.floor((ms % DIA) / 36e5), m = Math.floor((ms % 36e5) / 6e4), s = Math.floor((ms % 6e4) / 1e3)
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min ${String(s).padStart(2, '0')}s`
}
const LIM = 5

/* ---------------- peças visuais ---------------- */
/** Número comprido ("R$ 612 mi") entra menor nos estilos em que o número fica dentro de um anel ou de um painel. */
const tamanho = (v: ReactNode) => { const n = typeof v === 'string' || typeof v === 'number' ? String(v).length : 0; return n > 5 ? 'g' : n > 4 ? 'm' : undefined }
/** f = o que abre ao tocar no número (as fotos das vistorias). Sem f, abre o que ele é (q) e o que está por trás dele (l). */
export type Num = { v: ReactNode; r: string; c?: string; f?: () => void; q?: string; l?: LinhaAberta[]; vazio?: string }
export function Nums({ l }: { l: Num[] }) {
  const abre = useAbre()
  const abrir = (x: Num) => x.f ?? (abre && (() => abre({ v: x.v, t: x.r, c: x.c, q: x.q, l: x.l, vazio: x.vazio })))
  return <div className="bk-nums">{l.map((x, k) => <div key={k} className={'bk-num ' + (x.c ?? '')} data-n={tamanho(x.v)} title={x.f && 'Ver as fotos'} {...toque(abrir(x))}><b>{x.v}</b><span>{x.r}</span></div>)}</div>
}
export function Lista(p: PropsLista) { return useContext(Inteiro) ? <ListaInteira {...p} /> : <Linhas {...p} /> }
type PropsLista = { l: LinhaAberta[]; vazio: string; abrir?: (x: { id?: string; org?: string }) => void; /** linhas que sempre foram botão ficam acesas; as que só ganharam o toque guardam a cara de antes */ acesa?: boolean; /** o que a lista é, no "Ver tudo" */ nome?: string }
function Linhas({ l, vazio, abrir, acesa, nome }: PropsLista) {
  const [mais, setMais] = useState(false), limpo = useCartaoLimpo(), inteiro = useContext(Inteiro), abre = useAbre()
  if (!l.length) return <p className="bk-vazio">{vazio}</p>
  const curta = limpo && !inteiro, v = inteiro ? l.slice(0, 500) : l.slice(0, curta ? LINHAS_NO_CARTAO : mais ? 10 : LIM)
  const doToque = (x: LinhaAberta) => x.f ?? (abrir && x.id ? () => abrir(x) : abre && (() => abre({ v: x.d, t: x.t, s: x.s, c: x.c, q: x.q, l: x.l })))
  return <>
    <div className="bk-lista">{v.map((x, k) => { const f = doToque(x); return (
      <button key={k} type="button" className={'bk-li ' + (x.c ?? '') + (acesa || (!x.f && abrir && x.id) ? '' : ' bk-calma')} disabled={!f} title={curta ? x.t : undefined} onClick={f}>
        <i />{inteiro && x.n && <u>{x.n}</u>}<span><b>{curta ? nomeNoCartao(x.t) : limpo ? nomeCalmo(x.t) : x.t}</b>{x.s && !curta && <small>{x.s}</small>}</span>{x.d && <em>{x.d}</em>}
      </button>) })}</div>
    {!inteiro && l.length > v.length && curta && <button type="button" className="bk-tudo" onClick={() => abre?.({ v: l.length, t: nome ?? 'Ver tudo', l })}>Ver tudo ({l.length})</button>}
    {!inteiro && !curta && l.length > LIM && <button type="button" className="bk-mais" onClick={() => setMais(!mais)}>{mais ? 'Mostrar menos' : `Ver mais (${Math.min(l.length, 10) - LIM})`}</button>}
    {!inteiro && !curta && mais && l.length > 10 && <p className="bk-dica">E mais {l.length - 10}.</p>}
  </>
}
/** A lista que fica atrás de um número, no cartão aberto. */
export const listaAberta = (l: LinhaAberta[], vazio: string) => <ListaInteira acesa l={l} vazio={vazio} />
const NOTAS: Record<string, string> = { 'Péssima': 'Péssimas', Regular: 'Regulares', Boa: 'Boas' }
/** A lista inteira tem número e busca; a de unidades por situação conta cada situação do 1 em diante (dono 24/12 15h12). */
function ListaInteira({ l, vazio, abrir }: PropsLista) {
  const [busca, setBusca] = useState('')
  if (!l.length) return <p className="bk-vazio">{vazio}</p>
  const porNota = l.every((x) => x.d && NOTAS[x.d]), n = new Map<string, number>()
  const com = l.map((x) => { const g = porNota ? x.d! : ''; n.set(g, (n.get(g) ?? 0) + 1); return { ...x, n: /^\d+º /.test(x.t) ? undefined : n.get(g) } })
  const v = busca.trim() ? com.filter((x) => semAcento(`${x.t} ${x.s ?? ''}`).includes(semAcento(busca.trim()))) : com
  const partes = porNota ? Object.keys(NOTAS).map((g) => ({ g, l: v.filter((x) => x.d === g) })).filter((x) => x.l.length) : [{ g: '', l: v }]
  return <>
    {l.length > 6 && <input type="search" className="abre-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" />}
    {!v.length && <p className="bk-vazio">Nada com esse nome.</p>}
    {partes.map((p) => <div key={p.g} className="abre-parte">{p.g && <h3 className={p.l[0].c}>{NOTAS[p.g]} <span>{p.l.length}</span></h3>}{p.l.length > 0 && <Linhas acesa vazio="" abrir={abrir} l={p.l} />}</div>)}
  </>
}
export function Barras({ l, cor = 'azul', rotulos = true }: { l: { r: string; v: number; f?: () => void; /** o nome inteiro */ t?: string; q?: string; l?: LinhaAberta[] }[]; cor?: string; rotulos?: boolean }) {
  const m = Math.max(1, ...l.map((x) => x.v)), abre = useAbre()
  return <div className={'bk-barras ' + cor}>{l.map((x, k) => <div key={k} title={`${x.t ?? x.r}: ${x.v}`} {...toque(x.f ?? (abre && (() => abre({ v: n0(x.v), t: x.t ?? x.r, c: cor, q: x.q, l: x.l }))))}><i style={{ height: `${Math.max(3, (x.v / m) * 100)}%` }}><span>{x.v || ''}</span></i>{rotulos && <small>{x.r}</small>}</div>)}</div>
}
export function Anel({ p, t, cor = 'azul', q, l }: { p: number; t?: string; cor?: string; q?: string; l?: LinhaAberta[] }) {
  return <Toca p={{ v: `${Math.round(p)}%`, t: t ?? '', c: cor, q, l }} className={'bk-anel ' + cor} style={{ ['--p' as string]: Math.max(0, Math.min(100, p)) }}><b>{Math.round(p)}%</b>{t && <small>{t}</small>}</Toca>
}
export function Barra({ p, alvo, t, q, l }: { p: number; alvo?: number; t: string; q?: string; l?: LinhaAberta[] }) {
  const cor = alvo == null || p >= alvo ? 'verde' : p >= alvo * 0.8 ? 'ouro' : 'verm', v = `${numBR(p, { maximumFractionDigits: 1 })}%`, abre = useAbre()
  return <div className="bk-meta" data-t={cor} {...toque(abre && (() => abre({ v, t, c: cor, q, l })))}><div><i style={{ width: `${Math.min(100, Math.max(0, p))}%` }} />{alvo != null && <u style={{ left: `${Math.min(100, alvo)}%` }} />}</div><p><b>{v}</b> {t}</p></div>
}
const Frase = ({ children }: { children: ReactNode }) => <p className="bk-frase">{children}</p>
export const Aguarda = ({ t = 'Os dados aparecem aqui depois da primeira coleta automática.' }: { t?: string }) => <p className="bk-vazio">{t}</p>

/* ---------------- ajudas de dados ---------------- */
function useComandos() {
  const b = useBanco()
  const atras = useMesAtras()
  const m = mesBanco(atras), ant = mesBanco(atras + 1)
  const its = b.todosItens.filter((i) => i.status !== 'cancelado')
  const doMes = (x: { ini: number; fim: number }) => its.filter((i) => i.prazo >= x.ini && i.prazo < x.fim && (fechado(i) || i.prazo < Date.now()))
  const taxa = (l: Item[]) => (l.length ? Math.round((l.filter(noPrazo).length / l.length) * 100) : 0)
  return { ...b, its, m, ant, atual: doMes(m), anterior: doMes(ant), taxa }
}
const abrirItem = (ir: (h: string) => void) => (x: { id?: string; org?: string }) => { if (x.id) ir(x.org && x.org !== '' ? `#item/${x.id}` : `#item/${x.id}`) }

/** Os comandos que estão atrás de um número: tocar num deles abre o comando. */
const linhasDe = (l: Item[], ir: (h: string) => void): LinhaAberta[] => [...l].sort((a, b) => a.prazo - b.prazo).map((i) => ({ t: i.titulo, s: quem(i), d: i.status === 'resolvido' ? `feito em ${dia(fimEm(i))}` : atrasado(i) ? 'atrasado' : dia(i.prazo), c: i.status === 'resolvido' ? (noPrazo(i) ? 'verde' : 'ouro') : atrasado(i) ? 'verm' : 'azul', id: i.id, f: () => ir('#item/' + i.id) }))

/* ---------------- Comandos e equipe ---------------- */
function Termometro(): Saida {
  const { atual, anterior, taxa, m, its, ir } = useComandos()
  const p = taxa(atual), a = taxa(anterior)
  const serie = Array.from({ length: 30 }, (_, k) => { const fim = Date.now() - (29 - k) * DIA; const l = its.filter((i) => i.prazo < fim && i.prazo >= fim - 30 * DIA && (fechado(i) || i.prazo < fim)); return taxa(l) })
  return {
    corpo: <><Anel p={p} t={`no prazo em ${m.nome}`} cor={p >= 80 ? 'verde' : p >= 60 ? 'ouro' : 'verm'} q={`De ${atual.length} comandos com prazo em ${m.nome}, ${atual.filter(noPrazo).length} foram entregues no prazo. No mês anterior foram ${a}%.`} l={linhasDe(atual, ir)} /><p className="bk-dica">{atual.length} comandos com prazo no mês · mês anterior: {a}%</p></>,
    verso: <Nums l={[{ v: atual.filter(noPrazo).length, r: 'no prazo', c: 'verde', l: linhasDe(atual.filter(noPrazo), ir) }, { v: atual.filter((i) => i.status === 'resolvido' && !noPrazo(i)).length, r: 'com atraso', c: 'ouro', l: linhasDe(atual.filter((i) => i.status === 'resolvido' && !noPrazo(i)), ir) }, { v: atual.filter((i) => !fechado(i)).length, r: 'vencidos', c: 'verm', l: linhasDe(atual.filter((i) => !fechado(i)), ir) }]} />,
    valor: p, anterior: a, serie, meta: { atual: p, alvo: 90 },
  }
}
function Placar(): Saida {
  const { its, ir } = useComandos()
  const h = hoje0()
  const abertos = its.filter((i) => i.criado_em >= h), fechados = its.filter((i) => i.status === 'resolvido' && fimEm(i) >= h), atr = its.filter((i) => atrasado(i))
  return { corpo: <Nums l={[{ v: abertos.length, r: 'abertos hoje', c: 'azul', q: 'Comandos criados hoje.', l: linhasDe(abertos, ir), vazio: 'Nenhum comando criado hoje.' }, { v: fechados.length, r: 'fechados hoje', c: 'verde', q: 'Comandos que a equipe entregou hoje.', l: linhasDe(fechados, ir), vazio: 'Nenhuma entrega hoje ainda.' }, { v: atr.length, r: 'atrasados', c: 'verm', q: 'Comandos que passaram do prazo e ainda não foram entregues.', l: linhasDe(atr, ir), vazio: 'Nada atrasado.' }]} />, valor: fechados.length, alerta: atr.length > 0 }
}
function Contagem(): Saida {
  const { its, ir } = useComandos()
  const agora = useAgora()
  const l = its.filter((i) => !fechado(i) && i.prazo >= agora).sort((a, b) => a.prazo - b.prazo)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Nenhum prazo pela frente." l={l.map((i) => ({ t: curto(i.titulo), s: quem(i), d: falta(i.prazo - agora), c: i.prazo - agora < DIA ? 'verm' : i.prazo - agora < 3 * DIA ? 'ouro' : 'azul', id: i.id }))} /> }
}
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
function Calor(): Saida {
  const { its, ir } = useComandos()
  const desde = Date.now() - 30 * DIA
  const g = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => [] as Item[]))
  for (const i of its) { const t = fimEm(i); if (i.status !== 'resolvido' || t < desde) continue; const d = new Date(t); const h = d.getHours(); if (h < 7 || h >= 19) continue; g[d.getDay()][Math.floor((h - 7) / 2)].push(i) }
  const max = Math.max(1, ...g.flat().map((x) => x.length))
  const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  return { corpo: <div className="bk-calor"><span /> {['7h', '9h', '11h', '13h', '15h', '17h'].map((x) => <small key={x}>{x}</small>)}{g.map((l, d) => <div key={d} className="bk-calor-l"><small>{dias[d]}</small>{l.map((v, k) => <Toca como="i" key={k} title={`${dias[d]} ${7 + k * 2}h: ${v.length}`} style={{ opacity: 0.12 + (v.length / max) * 0.88 }} p={{ v: v.length, t: `${v.length === 1 ? 'entrega' : 'entregas'} ${d === 0 || d === 6 ? 'no' : 'na'} ${DIAS[d]}, das ${7 + k * 2}h às ${9 + k * 2}h`, q: 'Comandos entregues neste dia e horário nos últimos 30 dias.', l: linhasDe(v, ir), vazio: 'Nenhuma entrega neste horário.' }} />)}</div>)}</div> }
}
function Sobrecarga(): Saida {
  const { its, todosMembros, ir } = useComandos()
  const c = new Map<string, number>()
  for (const i of its) if (!fechado(i)) for (const u of respIds(i)) c.set(u, (c.get(u) ?? 0) + 1)
  const med = c.size ? [...c.values()].reduce((a, b) => a + b, 0) / c.size : 0
  const l = [...c].filter(([, n]) => n > med && n > 1).sort((a, b) => b[1] - a[1]).map(([u, n]) => { const m = todosMembros.find((x) => x.id === u); return { t: m?.nome ?? 'Pessoa', s: m?.setor_nome ?? (m as { org_nome?: string } | undefined)?.org_nome, d: `${n} abertos`, c: n > med * 1.8 ? 'verm' : 'ouro', q: `A média da equipe é de ${numBR(med, { maximumFractionDigits: 1 })} comandos abertos por pessoa.`, l: linhasDe(its.filter((i) => !fechado(i) && respIds(i).includes(u)), ir) } })
  return { corpo: <><Lista vazio="Ninguém acima da média agora." l={l} /><p className="bk-dica">Média da equipe: {numBR(med, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} abertos por pessoa</p></>, alerta: l.length > 0 }
}
function Sumiu(): Saida {
  const { its, todosMembros, online, eu, ir } = useComandos()
  const ult = new Map<string, number>()
  for (const i of its) {
    for (const r of Object.values(i.registros ?? {})) ult.set(r.uid, Math.max(ult.get(r.uid) ?? 0, r.em))
    ult.set(i.criador, Math.max(ult.get(i.criador) ?? 0, i.criado_em))
  }
  const lim = Date.now() - 3 * DIA
  const l = todosMembros.filter((m) => m.id !== eu.id && !online.has(m.id) && (ult.get(m.id) ?? 0) < lim && respIds as unknown && its.some((i) => !fechado(i) && respIds(i).includes(m.id)))
    .map((m) => ({ t: m.nome, s: m.setor_nome, d: ult.get(m.id) ? `desde ${dia(ult.get(m.id)!)}` : 'sem ação', c: 'ouro', q: 'Está com comando aberto e não registra nada há 3 dias ou mais.', l: linhasDe(its.filter((i) => !fechado(i) && respIds(i).includes(m.id)), ir) }))
  return { corpo: <Lista vazio="Todo mundo com comando aberto se mexeu nos últimos 3 dias." l={l} />, alerta: l.length > 0 }
}
function Ciencia(): Saida {
  const { its, eu, ir } = useComandos()
  const l = its.filter((i) => i.criador === eu.id && !fechado(i)).map((i) => ({ i, c: cienciaDoItem(i) })).filter((x) => x.c.faltam.length)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Todos já deram ciência nos seus comandos." l={l.map(({ i, c }) => ({ t: curto(i.titulo), s: `falta ${c.faltam.slice(0, 2).map((n) => n.split(' ')[0]).join(', ')}${c.faltam.length > 2 ? ` +${c.faltam.length - 2}` : ''}`, d: `${c.deram.length} de ${c.total}`, c: 'ouro', id: i.id }))} /> }
}
function Cobrancas(): Saida {
  const { its, eu, ir } = useComandos()
  const agora = useAgora(60000)
  const l = its.flatMap((i) => Object.values(i.cobrancas ?? {}).filter((c) => c.uid === eu.id && !fechado(i)).map((c) => ({ i, c, faltam: Object.keys(c.para ?? {}).filter((u) => !c.vistas?.[u]) })))
    .filter((x) => x.faltam.length).sort((a, b) => a.c.em - b.c.em)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Todas as suas cobranças já foram vistas." l={l.map(({ i, c, faltam }) => ({ t: curto(i.titulo), s: `${faltam.length} sem ver`, d: `há ${falta(agora - c.em)}`, c: agora - c.em > 2 * 36e5 ? 'verm' : 'ouro', id: i.id }))} />, alerta: l.length > 0 }
}
function Gargalos(): Saida {
  const { its, todosMembros, ir } = useComandos()
  const c = new Map<string, Item[]>()
  for (const i of its) if (atrasado(i)) { const u = respIds(i)[0]; const m = todosMembros.find((x) => x.id === u); const k = (m as { org_nome?: string } | undefined)?.org_nome && !m?.setor_nome ? (m as { org_nome?: string }).org_nome! : m?.setor_nome ?? 'Sem setor'; c.set(k, [...(c.get(k) ?? []), i]) }
  const l = [...c].sort((a, b) => b[1].length - a[1].length).slice(0, 6)
  return { corpo: l.length ? <Barras cor="laranja" l={l.map(([r, v]) => ({ r: curto(r, 14), t: r, v: v.length, q: 'Comandos atrasados neste setor.', l: linhasDe(v, ir) }))} /> : <p className="bk-vazio">Nenhum comando atrasado agora.</p>, alerta: l.length > 0 }
}
function Linha(): Saida {
  const { its, m, ir } = useComandos()
  const dias = Math.min(31, Math.ceil((Math.min(Date.now(), m.fim) - m.ini) / DIA))
  const l = Array.from({ length: dias }, (_, k) => { const x = its.filter((i) => i.status === 'resolvido' && fimEm(i) >= m.ini + k * DIA && fimEm(i) < m.ini + (k + 1) * DIA); return { r: String(k + 1), t: `${x.length === 1 ? 'entrega' : 'entregas'} em ${k + 1} de ${m.nome}`, v: x.length, q: 'Comandos entregues neste dia.', l: linhasDe(x, ir) } })
  const tot = l.reduce((a, b) => a + b.v, 0)
  return { corpo: <><Barras l={l} rotulos={false} /><p className="bk-dica">{tot} entregas em {m.nome}</p></>, valor: tot, serie: l.map((x) => x.v) }
}
function Destaque(): Saida {
  const { its, todosMembros, ir } = useComandos()
  const desde = Date.now() - 7 * DIA
  const p = new Map<string, number>(), s = new Map<string, number>()
  for (const i of its) if (noPrazo(i) && fimEm(i) >= desde) for (const u of respIds(i).slice(0, 1)) { p.set(u, (p.get(u) ?? 0) + 1); const m = todosMembros.find((x) => x.id === u); if (m?.setor_nome) s.set(m.setor_nome, (s.get(m.setor_nome) ?? 0) + 1) }
  const [pu, pn] = [...p].sort((a, b) => b[1] - a[1])[0] ?? []
  const [sn, sv] = [...s].sort((a, b) => b[1] - a[1])[0] ?? []
  const m = todosMembros.find((x) => x.id === pu)
  if (!pu) return { corpo: <p className="bk-vazio">Ainda ninguém entregou no prazo nesta semana.</p> }
  return { corpo: <div className="bk-destaque"><i>{(m?.nome ?? '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}</i><p><b>{m?.nome}</b><small>{pn} entregas no prazo em 7 dias</small>{sn && <small>Setor destaque: <b>{sn}</b> ({sv})</small>}</p></div>, mais: <Lista vazio="" l={linhasDe(its.filter((i) => noPrazo(i) && fimEm(i) >= desde && respIds(i)[0] === pu), ir)} />, valor: pn }
}
function Previsao(): Saida {
  const { its } = useComandos()
  const abertos = its.filter((i) => !fechado(i) && i.prazo > Date.now()).length
  return { corpo: <PerguntarIA tipo="previsao" rotulo="Ver a previsão do time" dica={`${abertos} comandos em aberto com prazo pela frente.`} /> }
}

/* ---------------- Vistorias e Time em Campo ---------------- */
export type Vis = VisitaCompleta & { criado_em?: number; atualizado_em?: number }
type Ch = { unidade_nome: string; categoria_problema?: string; status: string; prazo: number; aberto_em?: number; resolvido_em?: number; reincidencias?: Record<string, unknown>; foto_antes?: { url?: string }; foto_depois?: { url?: string }; ambiente?: string }
export function useVistorias() {
  const vs = useDosOrgaos<Vis>('inspecoes')
  const us = useDosOrgaos<{ name?: string; district?: string; arquivada?: boolean }>('unidades')
  const nome = (v: { unit_id: number; org: string }) => us?.find((u) => u.org === v.org && u._id === String(v.unit_id))?.name || `Unidade ${v.unit_id}`
  const feitas = (vs ?? []).filter((v) => v.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
  const porUnidade = new Map<string, typeof feitas>()
  for (const v of feitas) { const k = v.org + '|' + v.unit_id; porUnidade.set(k, [...(porUnidade.get(k) ?? []), v]) }
  const { orgs } = useBanco()
  const filme = (v: VisOrg) => filmeDaVistoria(v, { org: v.org, id: v._id, nome: nome(v), sub: [us?.find((u) => u.org === v.org && u._id === String(v.unit_id))?.district, orgs.length > 1 ? v.org_nome : ''].filter(Boolean).join(' · ') })
  /** Abre as fotos destas visitas em tela cheia: numa visita, numa nota ou direto num ambiente. */
  const ver = (titulo: string, l: VisOrg[], em: { v?: VisOrg; nota?: string; cena?: (c: Cena) => boolean } = {}) => abrirFilme({ titulo, filmes: l.map(filme), chave: em.v ? `${em.v.org}|${em.v._id}` : undefined, nota: em.nota, cena: em.cena })
  return { vs, us, nome, feitas, porUnidade, filme, ver, pronto: vs !== null }
}
export type VisOrg = Vis & { org: string; org_nome: string; _id: string }
function UnidadesNota(): Saida {
  const { porUnidade, nome, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const ult = [...porUnidade.values()].map((l) => l[0])
  const c = { b: ult.filter((v) => indice(v) <= 20).length, r: ult.filter((v) => indice(v) > 20 && indice(v) <= 50).length, p: ult.filter((v) => indice(v) > 50).length }
  const tot = Math.max(1, ult.length)
  ult.sort((a, b) => indice(b) - indice(a))
  const piores = ult.filter((v) => indice(v) > 20)
  const parte = (n: number, cor: string, nota: string) => n > 0 && <i className={cor} style={{ flex: n }} title={`Ver as fotos: ${nota}`} {...toque(() => ver('Unidades por nota', ult, { nota }))}>{n}</i>
  return {
    corpo: <>{ult.length ? <div className="bk-semaf">{parte(c.b, 'verde', 'Boa')}{parte(c.r, 'ouro', 'Regular')}{parte(c.p, 'verm', 'Péssima')}</div> : null}
      <Lista vazio={ult.length ? 'Todas as unidades estão boas.' : 'Nenhuma vistoria concluída ainda.'} l={piores.map((v) => ({ t: nome(v), s: v.org_nome, d: notaDe(indice(v)), c: corNota(indice(v)), f: () => ver('Unidades por nota', ult, { v }) }))} /></>,
    valor: Math.round((c.b / tot) * 100), alerta: c.p > 0,
  }
}
function Mudou({ pior }: { pior: boolean }): Saida {
  const { porUnidade, nome, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const l = [...porUnidade.values()].filter((x) => x.length > 1).map((x) => ({ v: x[0], a: indice(x[1]), n: indice(x[0]) })).filter((x) => (pior ? x.n > x.a + 5 : x.n < x.a - 5)).sort((a, b) => (pior ? b.n - b.a - (a.n - a.a) : a.n - a.a - (b.n - b.a)))
  return { corpo: <Lista vazio={pior ? 'Nenhuma unidade piorou desde a vistoria anterior.' : 'Nenhuma unidade melhorou ainda.'} l={l.map((x) => ({ t: nome(x.v), s: x.v.org_nome, d: `${notaDe(x.a)} → ${notaDe(x.n)}`, c: pior ? 'verm' : 'verde', f: () => ver(pior ? 'Unidades que pioraram' : 'Unidades que melhoraram', l.map((y) => y.v), { v: x.v }) }))} />, alerta: pior && l.length > 0 }
}
function MapaVistorias(): Saida {
  const { feitas, pronto, nome, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const pts = feitas.filter((v) => v.chegada?.lat != null && v.chegada?.lng != null).slice(0, 200)
  if (!pts.length) return { corpo: <p className="bk-vazio">O mapa aparece com as vistorias novas (com GPS na chegada).</p> }
  const la = pts.map((p) => p.chegada!.lat!), ln = pts.map((p) => p.chegada!.lng!)
  const [a0, a1, b0, b1] = [Math.min(...la), Math.max(...la), Math.min(...ln), Math.max(...ln)]
  return { corpo: <div className="bk-mapa" onClick={() => ver('Mapa das vistorias', pts)}>{pts.map((p, k) => <i key={k} className={corNota(indice(p))} title={`${nome(p)} · ${notaDe(indice(p))}`} {...toque(() => ver('Mapa das vistorias', pts, { v: p }))} style={{ left: `${6 + ((p.chegada!.lng! - b0) / (b1 - b0 || 1)) * 88}%`, top: `${6 + (1 - (p.chegada!.lat! - a0) / (a1 - a0 || 1)) * 88}%` }} />)}</div> }
}
function Ambientes(): Saida {
  const { porUnidade, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const c = new Map<string, number>()
  const tipo = (n: string) => n.replace(/\s*\d+$/, '')
  for (const l of porUnidade.values()) for (const a of l[0].rooms ?? []) if (a.situacao === 'Péssimo') { const k = tipo(a.name); c.set(k, (c.get(k) ?? 0) + 1) }
  const abrir = (k: string) => ver(`Péssimos: ${k}`, [...porUnidade.values()].map((x) => x[0]).filter((v) => v.rooms?.some((a) => a.situacao === 'Péssimo' && tipo(a.name) === k)), { cena: (x) => x.situacao === 'Péssimo' && tipo(x.ambiente) === k })
  const l = [...c].sort((a, b) => b[1] - a[1]).slice(0, 6)
  return { corpo: l.length ? <Barras cor="verm" l={l.map(([r, v]) => ({ r: curto(r, 12), v, f: () => abrir(r) }))} /> : <p className="bk-vazio">Nenhum ambiente péssimo na última vistoria das unidades.</p>, alerta: l.length > 0 }
}
function SemVistoria(): Saida {
  const { us, porUnidade, pronto, ver } = useVistorias()
  if (!pronto || !us) return { corpo: <Aguarda t="Carregando as unidades…" /> }
  const ultima = (u: { org: string; _id: string }) => porUnidade.get(u.org + '|' + u._id)?.[0]
  const dias = (u: { org: string; _id: string }) => { const v = ultima(u); return v ? (Date.now() - new Date(v.inspected_on + 'T12:00:00').getTime()) / DIA : Infinity }
  const d = us.map((u) => ({ u, d: dias(u) }))
  const l = d.filter((x) => x.d > 30).sort((a, b) => b.d - a.d)
  const linhas = (y: typeof l): LinhaAberta[] => y.map((x) => ({ t: x.u.name ?? 'Unidade', s: x.u.org_nome, d: x.d === Infinity ? 'nunca' : `${Math.round(x.d)} dias`, c: 'verm', f: ultima(x.u) && (() => ver('Última vistoria', l.flatMap((y) => ultima(y.u) ?? []), { v: ultima(x.u) })) }))
  const faixaD = (de: number, ate: number) => l.filter((x) => x.d > de && x.d <= ate)
  const num = (y: typeof l, r: string, c: string, q: string): Num => ({ v: y.length, r, c, q, l: linhas(y), vazio: 'Nenhuma unidade nesta faixa.' })
  return {
    corpo: <Nums l={[num(faixaD(30, 60), '+30 dias', 'ouro', 'Unidades sem vistoria há mais de 30 dias.'), num(faixaD(60, 90), '+60 dias', 'laranja', 'Unidades sem vistoria há mais de 60 dias.'), num(faixaD(90, Infinity), '+90 dias ou nunca', 'verm', 'Unidades sem vistoria há mais de 90 dias, ou que nunca tiveram uma.')]} />,
    verso: <Lista vazio="Todas visitadas no último mês." l={linhas(l)} />,
    alerta: d.some((x) => x.d > 90),
  }
}
function useChamados() { return useDosOrgaos<Ch>('chamados') }
function Reincidentes(): Saida {
  const cs = useChamados()
  if (!cs) return { corpo: <Aguarda t="Carregando os chamados…" /> }
  const l = cs.filter((c) => Object.keys(c.reincidencias ?? {}).length).sort((a, b) => Object.keys(b.reincidencias ?? {}).length - Object.keys(a.reincidencias ?? {}).length)
  return { corpo: <Lista vazio="Nenhum chamado voltou a acontecer." l={l.map((c) => ({ t: `${c.categoria_problema ?? 'Problema'} · ${c.unidade_nome}`, s: c.ambiente, d: `${1 + Object.keys(c.reincidencias ?? {}).length}ª vez`, c: 'verm', q: 'O mesmo problema voltou a acontecer nesta unidade.', l: Object.values(c.reincidencias ?? {}).map((r, k) => ({ t: `${k + 2}ª vez`, s: typeof (r as { em?: number })?.em === 'number' ? `em ${dia((r as { em: number }).em)}` : undefined, c: 'verm' })) }))} />, alerta: l.length > 0 }
}
function AntesDepois(): Saida {
  const cs = useChamados()
  const [k, setK] = useState(0)
  const l = (cs ?? []).filter((c) => c.status === 'resolvido' && c.foto_antes?.url && c.foto_depois?.url).sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 10)
  useEffect(() => { if (l.length < 2) return; const i = setInterval(() => setK((x) => x + 1), 5000); return () => clearInterval(i) }, [l.length])
  if (!cs) return { corpo: <Aguarda t="Carregando os chamados…" /> }
  if (!l.length) return { corpo: <p className="bk-vazio">As fotos aparecem quando um chamado for resolvido com foto de antes e depois.</p> }
  const c = l[k % l.length]
  return { corpo: <><div className="bk-fotos" {...fotoClicavel('Ver o antes e o depois em tela cheia', () => abrirNaFoto('Antes e depois', l.map((x) => filmeDoChamado(x, `${x.org}|${x._id}`)), c.foto_antes!.url))}><figure><img src={c.foto_antes!.url} alt="Antes" loading="lazy" /><figcaption>ANTES</figcaption></figure><figure><img src={c.foto_depois!.url} alt="Depois" loading="lazy" /><figcaption>DEPOIS</figcaption></figure></div><p className="bk-dica">{c.unidade_nome} · {c.ambiente ?? ''} · {(k % l.length) + 1} de {l.length}</p></> }
}
function Conserto(): Saida {
  const cs = useChamados()
  if (!cs) return { corpo: <Aguarda t="Carregando os chamados…" /> }
  const g = new Map<string, Ch[]>(), levou = (c: Ch) => (c.resolvido_em! - c.aberto_em!) / DIA
  for (const c of cs) if (c.status === 'resolvido' && c.resolvido_em && c.aberto_em) { const k = c.categoria_problema ?? 'Outros'; g.set(k, [...(g.get(k) ?? []), c]) }
  const l = [...g].map(([k, v]) => ({ k, v, m: v.reduce((a, b) => a + levou(b), 0) / v.length, n: v.length })).sort((a, b) => b.m - a.m)
  return { corpo: <Lista vazio="Ainda não há chamados resolvidos." l={l.map((x) => ({ t: x.k, s: `${x.n} resolvidos`, d: `${numBR(x.m, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} dias`, c: x.m > 10 ? 'verm' : x.m > 5 ? 'ouro' : 'verde', q: 'Tempo médio entre abrir e resolver um chamado deste tipo.', l: x.v.map((c) => ({ t: c.unidade_nome, s: c.ambiente, d: `${numBR(levou(c), { maximumFractionDigits: 1 })} dias`, c: levou(c) > 10 ? 'verm' : levou(c) > 5 ? 'ouro' : 'verde' })) }))} /> }
}
function EmCampo(): Saida {
  const { vs, nome, ver } = useVistorias()
  const h = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
  if (!vs) return { corpo: <Aguarda t="Carregando…" /> }
  const l = vs.filter((v) => v.inspected_on === h)
  const pessoas = new Map<string, string[]>()
  for (const v of l) pessoas.set(v.inspector ?? 'Vistoriador', [...(pessoas.get(v.inspector ?? 'Vistoriador') ?? []), nome(v)])
  return { corpo: <><Nums l={[{ v: pessoas.size, r: 'na rua hoje', c: 'azul', q: 'Pessoas que fizeram vistoria hoje.' }, { v: l.length, r: 'vistorias hoje', c: 'verde', q: 'Vistorias feitas hoje.', f: l.length ? () => ver('Vistorias de hoje', l) : undefined }]} /><Lista vazio="Nenhuma vistoria hoje ainda." l={[...pessoas].map(([p, u]) => ({ t: p, s: u.slice(0, 2).join(', '), d: `${u.length}`, c: 'azul', f: () => ver(`${p} em campo hoje`, l.filter((v) => (v.inspector ?? 'Vistoriador') === p)) }))} /></> }
}
function Formularios(): Saida {
  const rs = useDosOrgaos<Record<string, { em: number; entrada?: { fora?: boolean } }>>('formularios_respostas')
  const mods = useDosOrgaos<ModeloFormulario>('formularios_modelos')
  const m = mesBanco()
  if (!rs) return { corpo: <Aguarda t="Carregando os formulários…" /> }
  const c = new Map<string, { n: number; f: number }>()
  for (const porForm of rs) { const n = Object.values(porForm).filter((r) => r && typeof r === 'object' && (r as { em: number }).em >= m.ini && (r as { em: number }).em < m.fim) as { em: number; entrada?: { fora?: boolean } }[]; if (!n.length) continue; const x = c.get(porForm._id) ?? { n: 0, f: 0 }; x.n += n.length; x.f += n.filter((r) => r.entrada?.fora).length; c.set(porForm._id, x) }
  const abrir = (id: string) => abrirFilme({ titulo: nomeF(id), filmes: rs.filter((p) => p._id === id).flatMap((p) => { const f = modeloDe(id, (mods ?? []).filter((x) => x.org === p.org).map((x) => ({ ...x, id: x._id }))); return f ? Object.entries(p).filter(([, r]) => r && typeof r === 'object' && (r as { em: number }).em >= m.ini && (r as { em: number }).em < m.fim).map(([k, r]) => filmeDoFormulario(f, { ...(r as unknown as Resposta), id: k }, { org: p.org, sub: p.org_nome })) : [] }) })
  const nomeF = (id: string) => id.replace(/[-_]/g, ' ').replace(/^./, (x) => x.toUpperCase())
  return { corpo: <Lista vazio={`Nenhuma visita de formulário em ${m.nome}.`} l={[...c].sort((a, b) => b[1].n - a[1].n).map(([id, x]) => ({ t: nomeF(id), d: `${x.n} visitas`, s: x.f ? `${x.f} fora da unidade` : undefined, c: x.f ? 'ouro' : 'azul', f: () => abrir(id) }))} /> }
}
function Fora(): Saida {
  const { feitas, nome, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando…" /> }
  const l = feitas.filter((v) => v.chegada?.fora)
  return { corpo: <Lista vazio="Todas as vistorias com foto dentro da unidade." l={l.map((v) => ({ t: nome(v), s: `${v.inspector ?? ''} · ${(v.inspected_on ?? '').split('-').reverse().join('/')}`, d: v.chegada?.distancia_m != null ? (v.chegada.distancia_m >= 1000 ? `${(v.chegada.distancia_m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(v.chegada.distancia_m)} m`) : 'fora', c: 'verm', f: () => ver('Vistorias fora da unidade', l, { v }) }))} />, alerta: l.length > 0 }
}

/* ---------------- Dados públicos ---------------- */
type Pni = { valor: number; ano: number }
type Minimos = { minimos?: { saude?: { aplicado: number } | null; educacao?: { aplicado: number } | null } }
type Rep = { anos?: number[]; por_ano?: Record<string, { total: number; saude_minimo?: number; educacao_minimo?: number; fundeb?: number }>; municipios?: { municipio: string; total: number }[]; convenios?: { total?: number; por_area?: Record<string, { total: number }> } }
type Emd = { total?: { empenhado: number; pago: number }; areas?: Record<string, { nome: string; empenhado: number; pago: number }> }
type Sinan = { acima?: string[]; doencas?: Record<string, { nome: string; acima?: boolean; total_ano?: number; media_ano_anterior?: number | null }> }
type ForaDaMedia = { fora_da_media?: string[]; causas_acima?: string[]; acima?: string[] }
const Q_VACINA = 'Cobertura de vacinação no ano: de cada 100 pessoas que deviam tomar as vacinas, quantas tomaram. A meta é 95%.'
const qMinimo = (area: string, p: number, alvo: number) => `De cada R$ 100 de impostos e transferências, ${numBR(p, { style: 'currency', currency: 'BRL' })} foram para a ${area}. A lei manda aplicar pelo menos R$ ${alvo}.`
function MetaReal(): Saida {
  const { area } = useBanco()
  const pn = useIndicador<Pni>('pni'), sc = useIndicador<Minimos>('siconfi')
  const l: { t: string; p: number; alvo: number; q: string }[] = []
  if (pn && (area == null || area === 'saude')) l.push({ t: 'Vacinação (meta 95%)', p: pn.valor, alvo: 95, q: Q_VACINA })
  if (sc?.minimos?.saude && (area == null || area === 'saude')) l.push({ t: 'Saúde: aplicado (mínimo 15%)', p: sc.minimos.saude.aplicado, alvo: 15, q: qMinimo('saúde', sc.minimos.saude.aplicado, 15) })
  if (sc?.minimos?.educacao && (area == null || area === 'educacao')) l.push({ t: 'Educação: aplicado (mínimo 25%)', p: sc.minimos.educacao.aplicado, alvo: 25, q: qMinimo('educação', sc.minimos.educacao.aplicado, 25) })
  if (!l.length) return { corpo: <Aguarda /> }
  const ok = l.filter((x) => x.p >= x.alvo).length
  return { corpo: <>{l.map((x) => <Barra key={x.t} p={x.p} alvo={x.alvo} t={x.t} q={x.q} />)}</>, meta: { atual: ok, alvo: l.length }, alerta: ok < l.length }
}
function Vizinhos(): Saida {
  const r = useIndicador<Rep>('repasses_estado'), lg = useIndicador<{ nome?: string }>('lugar')
  if (r === undefined) return { corpo: <Aguarda t="Carregando…" /> }
  const l = (r?.municipios ?? []).slice().sort((a, b) => b.total - a.total)
  if (!l.length) return { corpo: <Aguarda /> }
  const eu = (lg?.nome ?? '').toLowerCase().split(' (')[0]
  const meu = l.findIndex((x) => x.municipio.toLowerCase().includes(eu) && eu)
  const vis = [...l.slice(0, 4), ...(meu >= 4 ? [l[meu]] : [])]
  return { corpo: <><Barras cor="ouro" l={vis.map((x) => ({ r: curto(x.municipio, 11), t: `milhões de reais para ${x.municipio}`, v: Math.round(x.total / 1e6), q: `Quanto o Estado repassou no ano. É o ${l.indexOf(x) + 1}º maior repasse entre ${l.length} municípios.`, l: l.map((y, k) => ({ t: `${k + 1}º ${y.municipio}`, d: reais(y.total), c: y === x ? 'verde' : 'ouro' })) }))} /><p className="bk-dica">Repasses do Estado em milhões de reais{meu >= 0 ? ` · ${lg?.nome} está em ${meu + 1}º de ${l.length}` : ''}</p></> }
}
function FugiuMedia(): Saida {
  const sn = useIndicador<Sinan>('sinan'), sa = useIndicador<ForaDaMedia>('sia'), sh = useIndicador<ForaDaMedia>('sih'), so = useIndicador<ForaDaMedia>('sim'), nv = useIndicador<ForaDaMedia>('sinasc')
  const l = [
    ...(sn?.acima ?? []).map((k) => ({ t: k, s: 'Doenças (SINAN)' })),
    ...(sa?.fora_da_media ?? []).map((t) => ({ t, s: 'Atendimentos (SIA)' })),
    ...(sh?.causas_acima ?? []).map((t) => ({ t, s: 'Internações (SIH)' })),
    ...(so?.causas_acima ?? []).map((t) => ({ t, s: 'Óbitos (SIM)' })),
    ...(nv?.fora_da_media ?? []).map((t) => ({ t, s: 'Nascimentos (SINASC)' })),
  ].map((x) => ({ ...x, d: 'fora da média', c: 'verm', q: 'Na última coleta, este número saiu do que é normal para a cidade.' }))
  return { corpo: <Lista vazio="Nada fora da média na última coleta." l={l} />, valor: l.length, alerta: l.length > 0 }
}
function Vacina(): Saida {
  const pn = useIndicador<Pni>('pni')
  if (!pn) return { corpo: <Aguarda /> }
  return { corpo: <><Anel p={pn.valor} t={`cobertura ${pn.ano} · meta 95%`} cor={pn.valor >= 95 ? 'verde' : pn.valor >= 80 ? 'ouro' : 'verm'} q={Q_VACINA} /></>, valor: pn.valor, meta: { atual: pn.valor, alvo: 95 }, alerta: pn.valor < 95 }
}
function Escola(): Saida {
  const al = useIndicador<{ valor: number }>('alfabetizacao'), ed = useIndicador<{ cidade?: { rendimento?: { abandono?: number | null } | null; matriculas?: number | null; ideb?: { iniciais?: number } } }>('educacao_inep')
  if (!al && !ed) return { corpo: <Aguarda /> }
  return { corpo: <Nums l={[...(al ? [{ v: `${numBR(al.valor, { maximumFractionDigits: 1 })}%`, r: 'alfabetização', c: 'azul', q: 'Alfabetização na última medição oficial (IBGE).' }] : []), ...(ed?.cidade?.rendimento?.abandono != null ? [{ v: `${numBR(ed.cidade.rendimento.abandono)}%`, r: 'abandono', c: 'laranja', q: 'De cada 100 alunos, quantos deixaram a escola durante o ano (INEP).' }] : []), ...(ed?.cidade?.matriculas ? [{ v: n0(ed.cidade.matriculas), r: 'matrículas', c: 'verde', q: 'Alunos matriculados no último Censo Escolar (INEP).' }] : []), ...(ed?.cidade?.ideb?.iniciais ? [{ v: numBR(ed.cidade.ideb.iniciais), r: 'IDEB anos iniciais', c: 'ouro', q: 'Nota do 1º ao 5º ano, de 0 a 10 (INEP).' }] : [])].slice(0, 3)} /> }
}
function Doencas(): Saida {
  const sn = useIndicador<Sinan>('sinan')
  if (!sn) return { corpo: <Aguarda /> }
  const l = Object.values(sn.doencas ?? {}).filter((d) => d.total_ano != null).sort((a, b) => Number(Boolean(b.acima)) - Number(Boolean(a.acima)) || (b.total_ano ?? 0) - (a.total_ano ?? 0))
  return { corpo: <Lista vazio="Sem casos registrados." l={l.map((d) => ({ t: d.nome, s: d.media_ano_anterior != null ? `média do ano passado: ${n0(Math.round(d.media_ano_anterior))}` : undefined, d: `${n0(d.total_ano ?? 0)} casos`, c: d.acima ? 'verm' : 'azul', q: `Casos registrados no ano (SINAN). ${d.acima ? 'Está acima da média do ano passado.' : 'Está dentro da média do ano passado.'}` }))} />, alerta: l.some((d) => d.acima) }
}
function Dinheiro(): Saida {
  const r = useIndicador<Rep>('repasses_estado'), em = useIndicador<Emd>('emendas')
  const { area } = useBanco()
  if (!r && !em) return { corpo: <Aguarda /> }
  const ano = r?.anos?.[0]
  const emd = area ? em?.areas?.[area] : em?.total
  // dono 27/12: a secretaria vê só a parte dela; imposto repassado só tem parte por área na Saúde e na Educação
  const doAno = ano ? r?.por_ano?.[ano] : undefined
  const rep = !doAno ? undefined : !area ? doAno.total : area === 'saude' ? doAno.saude_minimo : area === 'educacao' ? (doAno.educacao_minimo ?? 0) + (doAno.fundeb ?? 0) : undefined
  const conv = area ? r?.convenios?.por_area?.[area]?.total : r?.convenios?.total
  if (area && !rep && !emd && !conv) return { corpo: <p className="bk-vazio">Nenhum repasse, emenda ou convênio desta secretaria na última coleta.</p> }
  return { corpo: <Nums l={[...(rep ? [{ v: reais(rep), r: `repasses ${ano}`, c: 'verde', q: area ? `Do que o Estado repassou em ${ano}, a parte que a lei separa para esta área.` : `O que o Estado repassou em ${ano}: a parte dos impostos que é da cidade.` }] : []), ...(emd ? [{ v: reais(emd.pago), r: 'emendas pagas', c: 'verde', q: `Emendas parlamentares já pagas. O total reservado (empenhado) é ${reais(emd.empenhado)}.` }] : []), ...(conv ? [{ v: reais(conv), r: 'convênios', c: 'azul', q: area ? 'Convênios com o Estado desta área.' : 'Total dos convênios com o Estado.' }] : [])]} /> }
}
function Parados(): Saida {
  const em = useIndicador<Emd>('emendas')
  const { area } = useBanco()
  if (!em) return { corpo: <Aguarda /> }
  const l = Object.entries(em.areas ?? {}).filter(([k]) => !area || k === area).map(([, a]) => ({ t: a.nome, d: reais(a.empenhado - a.pago), v: a.empenhado - a.pago })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
  return { corpo: <Lista vazio="Nenhuma emenda parada." l={l.map((x) => ({ ...x, s: 'empenhado e ainda não pago', c: 'ouro', q: 'Dinheiro de emenda já reservado para esta área e que ainda não foi pago.' }))} />, alerta: l.length > 0 }
}
function Minimo(): Saida {
  const sc = useIndicador<Minimos>('siconfi')
  const { area } = useBanco()
  if (!sc?.minimos) return { corpo: <Aguarda /> }
  const s = sc.minimos.saude, e = sc.minimos.educacao
  const l = [...(s && (!area || area === 'saude') ? [{ p: s.aplicado, alvo: 15, t: 'Saúde · mínimo 15%', q: qMinimo('saúde', s.aplicado, 15) }] : []), ...(e && (!area || area === 'educacao') ? [{ p: e.aplicado, alvo: 25, t: 'Educação · mínimo 25%', q: qMinimo('educação', e.aplicado, 25) }] : [])]
  if (!l.length) return { corpo: <Aguarda /> }
  return { corpo: <>{l.map((x) => <Barra key={x.t} p={x.p} alvo={x.alvo} t={x.t} q={x.q} />)}</>, meta: { atual: l.filter((x) => x.p >= x.alvo).length, alvo: l.length }, alerta: l.some((x) => x.p < x.alvo) }
}
function CadUnico(): Saida {
  const cu = useIndicador<{ ultimo?: { familias: number; pessoas: number; pobreza: number; extrema_pobreza: number; bolsa_familias: number; mes_rotulo?: string } }>('cadunico')
  const u = cu?.ultimo
  if (!u) return { corpo: <Aguarda /> }
  return { corpo: <><Barras cor="violeta" l={[{ r: 'Extrema pobreza', v: u.extrema_pobreza, q: 'Inscritos no Cadastro Único na faixa de extrema pobreza.' }, { r: 'Pobreza', v: u.pobreza, q: 'Inscritos no Cadastro Único na faixa de pobreza.' }, { r: 'Bolsa Família', v: u.bolsa_familias, q: 'Famílias que recebem o Bolsa Família.' }]} /><p className="bk-dica">{n0(u.familias)} famílias no CadÚnico{u.mes_rotulo ? ` · ${u.mes_rotulo}` : ''}</p></> }
}
function Leitos(): Saida {
  const lt = useIndicador<{ leitos?: { existentes: number; uti: number } }>('leitos'), sh = useIndicador<{ ultimo?: { internacoes: number | null; mes_rotulo?: string } }>('sih'), sa = useIndicador<{ grupos?: { ultimo: number }[] }>('sia')
  if (!lt && !sh && !sa) return { corpo: <Aguarda /> }
  const atend = (sa?.grupos ?? []).reduce((a, g) => a + (g.ultimo || 0), 0)
  return { corpo: <Nums l={[...(lt?.leitos ? [{ v: n0(lt.leitos.existentes), r: `leitos (${lt.leitos.uti} UTI)`, c: 'azul', q: 'Leitos de hospital registrados no cadastro nacional (CNES).' }] : []), ...(sh?.ultimo?.internacoes ? [{ v: n0(sh.ultimo.internacoes), r: 'internações no mês', c: 'azul', q: `Internações pelo SUS${sh.ultimo.mes_rotulo ? ` em ${sh.ultimo.mes_rotulo}` : ' no último mês publicado'}.` }] : []), ...(atend ? [{ v: atend >= 1e4 ? `${Math.round(atend / 1000)} mil` : n0(atend), r: 'atendimentos', c: 'verde', q: 'Atendimentos pagos pelo SUS no último mês publicado (SIA).' }] : [])]} /> }
}
function ResumoNumero(): Saida {
  const { area } = useBanco()
  const ops = [['pni', 'Vacinação'], ['sinan', 'Doenças'], ['siconfi', 'Contas'], ['emendas', 'Emendas'], ['repasses_estado', 'Repasses'], ['educacao_inep', 'Educação'], ['alfabetizacao', 'Alfabetização'], ['cadunico', 'Cadastro Único'], ['sih', 'Internações']]
    .filter(([f]) => area == null || ({ pni: 'saude', sinan: 'saude', sih: 'saude', educacao_inep: 'educacao', alfabetizacao: 'educacao', cadunico: 'assistencia-social' } as Record<string, string>)[f] == null || ({ pni: 'saude', sinan: 'saude', sih: 'saude', educacao_inep: 'educacao', alfabetizacao: 'educacao', cadunico: 'assistencia-social' } as Record<string, string>)[f] === area)
  const [f, setF] = useState(ops[0][0])
  return { corpo: <><select className="bk-sel" value={f} onChange={(e) => setF(e.target.value)} aria-label="Indicador">{ops.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><PerguntarIA tipo="numero" fonte={f} rotulo="Explicar este número" dica="Explica em poucas linhas." /></> }
}

/* ---------------- Agenda e reuniões ---------------- */
function useReunioes() { const b = useBanco(); return { ...b, minhas: b.reunioes.filter((r) => r.criador === b.eu.id || r.participantes?.[b.eu.id]) } }
function Proximo(): Saida {
  const { minhas, ir } = useReunioes()
  const agora = useAgora()
  const r = minhas.filter((x) => x.quando >= agora - 30 * 6e4 && x.status !== 'encerrada').sort((a, b) => a.quando - b.quando)[0]
  if (!r) return { corpo: <p className="bk-vazio">Nenhum compromisso marcado.</p> }
  return { corpo: <button type="button" className="bk-relogio" onClick={() => ir('#reuniao/' + r.id)}><b>{r.quando <= agora ? 'agora' : falta(r.quando - agora)}</b><span>{r.assunto}</span><small>{dia(r.quando)} às {hora(r.quando)}{r.local ? ` · ${r.local}` : ''}</small></button> }
}
function Semana(): Saida {
  const { minhas, ir } = useReunioes()
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  const dias = Array.from({ length: 5 }, (_, k) => d.getTime() + k * DIA)
  return { corpo: <div className="bk-semana">{dias.map((t, k) => { const l = minhas.filter((r) => r.quando >= t && r.quando < t + DIA).sort((a, b) => a.quando - b.quando); return <div key={k} className={t === hoje0() ? 'hoje' : ''}><small>{['SEG', 'TER', 'QUA', 'QUI', 'SEX'][k]} {dia(t)}</small>{l.slice(0, 3).map((r) => <button type="button" key={r.id} onClick={() => ir('#reuniao/' + r.id)} title={r.assunto}>{hora(r.quando)} {curto(r.assunto, 14)}</button>)}{l.length > 3 && <em>+{l.length - 3}</em>}</div> })}</div> }
}
function SemAta(): Saida {
  const { minhas, ir } = useReunioes()
  const l = minhas.filter((r) => r.quando < Date.now() - 2 * 36e5 && !r.ata).sort((a, b) => b.quando - a.quando)
  return { corpo: <Lista abrir={(x) => x.id && ir('#reuniao/' + x.id)} vazio="Todas as reuniões têm ata." l={l.map((r) => ({ t: r.assunto, d: `há ${Math.max(1, Math.round((Date.now() - r.quando) / DIA))} dia(s)`, c: 'ouro', id: r.id }))} /> }
}
function Decisoes(): Saida {
  const { todosItens, reunioes, ir } = useReunioes()
  const l = todosItens.filter((i) => /reuni[aã]o/i.test(i.descricao ?? '') || reunioes.some((r) => r.ata && i.criado_em >= r.quando && i.criado_em < r.quando + DIA && r.participantes?.[i.criador])).sort((a, b) => b.criado_em - a.criado_em)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Nenhum comando nasceu de reunião ainda." l={l.map((i) => ({ t: curto(i.titulo), s: quem(i), d: i.status === 'resolvido' ? 'feito' : `${i.progresso ?? 0}%`, c: i.status === 'resolvido' ? 'verde' : atrasado(i) ? 'verm' : 'azul', id: i.id }))} /> }
}
function TimeReunido(): Saida {
  const { reunioes, eu, ir } = useReunioes()
  const l = reunioes.filter((r) => r.criador !== eu.id && !r.participantes?.[eu.id] && r.quando >= hoje0() && r.status !== 'encerrada').sort((a, b) => a.quando - b.quando)
  return { corpo: <Lista abrir={(x) => x.id && ir('#reuniao/' + x.id)} vazio="A equipe não marcou reuniões entre si." l={l.map((r) => ({ t: r.assunto, s: r.criador_nome, d: `${dia(r.quando)} ${hora(r.quando)} · ${Object.keys(r.participantes ?? {}).length + 1} pessoas`, c: 'violeta', id: r.id }))} /> }
}
function Convites(): Saida {
  const { reunioes, eu, ir } = useReunioes()
  const meus = reunioes.filter((r) => r.participantes?.[eu.id]?.status === 'convidado' && r.quando > Date.now())
  const mandados = reunioes.filter((r) => r.criador === eu.id && r.quando > Date.now()).flatMap((r) => Object.values(r.participantes ?? {}).filter((p) => p.status === 'convidado').map((p) => ({ t: p.nome, s: r.assunto, d: dia(r.quando), c: 'azul', f: () => ir('#reuniao/' + r.id) })))
  return { corpo: <><Nums l={[{ v: meus.length, r: 'para você responder', c: 'ouro', q: 'Reuniões em que esperam a sua resposta.', l: meus.map((r) => ({ t: r.assunto, s: r.criador_nome, d: dia(r.quando), c: 'ouro', f: () => ir('#reuniao/' + r.id) })), vazio: 'Nenhum convite esperando você.' }, { v: mandados.length, r: 'seus convites sem resposta', c: 'azul', q: 'Pessoas que você convidou e ainda não responderam.', l: mandados, vazio: 'Todos já responderam.' }]} /><Lista abrir={(x) => x.id && ir('#reuniao/' + x.id)} vazio="" l={meus.map((r) => ({ t: r.assunto, s: r.criador_nome, d: dia(r.quando), c: 'ouro', id: r.id }))} /></> }
}

/* ---------------- Visão do chefe ---------------- */
function BomDia(): Saida {
  const { its, eu, ir } = useComandos()
  const sn = useIndicador<Sinan>('sinan')
  const h = hoje0()
  const lv = its.filter((i) => !fechado(i) && i.prazo >= h && i.prazo < h + DIA), la = its.filter((i) => atrasado(i)), lo = its.filter((i) => i.status === 'resolvido' && fimEm(i) >= h - DIA && fimEm(i) < h)
  const vencem = lv.length, atr = la.length, ontem = lo.length
  const doencas = (sn?.acima ?? []).length
  const hr = new Date().getHours()
  const sauda = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'
  const cargo = eu.tipo === 'secretario' ? 'Secretário(a)' : eu.tipo === 'vice_prefeito' ? `Vice-${chefeMaior().toLowerCase()}(a)` : eu.tipo === 'prefeito' ? cargoChefe() : tituloChefe(eu)
  return { corpo: <><Frase>{sauda}, {cargo}. Hoje {vencem === 1 ? 'vence 1 comando' : `vencem ${vencem} comandos`}, {atr === 1 ? 'há 1 atrasado' : `há ${atr} atrasados`} e ontem a equipe entregou {ontem}.{doencas ? ` ${doencas === 1 ? 'Uma doença está' : `${doencas} doenças estão`} acima da média.` : ''}</Frase>{atr > 0 && <button type="button" className="bk-link" onClick={() => ir('#caixa/abertos')}>Ver os atrasados<Ajuda chave="g1-ver-atrasados" /></button>}</>, mais: <Nums l={[{ v: vencem, r: 'vencem hoje', c: 'ouro', l: linhasDe(lv, ir) }, { v: atr, r: 'atrasados', c: 'verm', l: linhasDe(la, ir) }, { v: ontem, r: 'entregues ontem', c: 'verde', l: linhasDe(lo, ir) }]} />, alerta: atr > 0 }
}
function RankingSec(): Saida {
  const per = mesBanco(useMesAtras() + 1)
  const periodo = new Date(per.ini).toLocaleDateString('sv-SE').slice(0, 7)
  const { orgs } = useBanco()
  const [l, setL] = useState<{ org: string; nota: number; total: number }[] | null>(null)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indices_mensais/${periodo}`), (s) => {
    const v = (s.val() ?? {}) as Record<string, { nota: number | null; total: number }>
    setL(Object.entries(v).filter(([, x]) => x.nota != null).map(([org, x]) => ({ org, nota: x.nota as number, total: x.total })).sort((a, b) => b.nota - a.nota))
  }, () => setL([])), [periodo])
  const ROT = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }
  const COR = { otima: 'verde', boa: 'azul', media: 'ouro', atencao: 'verm' }
  if (!l) return { corpo: <Aguarda t="Carregando…" /> }
  return { corpo: <><Lista vazio={`O índice de ${per.nome} sai quando o mês fechar.`} l={l.map((x, k) => ({ t: `${k + 1}º ${orgs.find((o) => o.org === x.org)?.nome ?? x.org}`, s: `${x.total} demandas · nota ${Math.round(x.nota)}`, d: ROT[faixa(x.nota)], c: COR[faixa(x.nota)], q: `Índice de ${per.nome}: conta o que foi entregue no prazo, o que atrasou e o que ficou vencido.` }))} /><p className="bk-dica">Índice de {per.nome}</p></> }
}
function DoisMeses(): Saida {
  const { atual, anterior, taxa, m, ant, ir } = useComandos()
  const a = taxa(atual), b = taxa(anterior)
  return { corpo: <><div className="bk-cmp"><Toca p={{ v: `${b}%`, t: `no prazo em ${ant.nome}`, q: `${anterior.filter(noPrazo).length} de ${anterior.length} comandos entregues no prazo.`, l: linhasDe(anterior, ir) }}><span>{ant.nome}</span><b>{b}%</b><small>{anterior.length} comandos</small></Toca><Toca className={a >= b ? 'sobe' : 'cai'} p={{ v: `${a}%`, t: `no prazo em ${m.nome}`, c: a >= b ? 'verde' : 'verm', q: `${atual.filter(noPrazo).length} de ${atual.length} comandos entregues no prazo.`, l: linhasDe(atual, ir) }}><span>{m.nome}</span><b>{a}%</b><small>{atual.length} comandos</small></Toca></div><p className="bk-dica">Entregues no prazo · {a === b ? 'igual' : a > b ? `melhorou ${a - b} pontos` : `piorou ${b - a} pontos`}</p></>, valor: a, anterior: b }
}
function Risco(): Saida {
  const { its, ir } = useComandos()
  const { porUnidade, nome, ver } = useVistorias()
  const sn = useIndicador<Sinan>('sinan')
  const r: { t: string; s: string; p: number; id?: string; f?: () => void; q?: string }[] = []
  for (const i of its) if (atrasado(i)) r.push({ t: curto(i.titulo), s: `atrasado há ${Math.ceil((Date.now() - i.prazo) / DIA)} dias${i.nivel === 'urgente' ? ' · urgente' : ''}`, p: (Date.now() - i.prazo) / DIA + (i.nivel === 'urgente' ? 10 : 0), id: i.id })
  for (const l of porUnidade.values()) if (indice(l[0]) > 50) r.push({ t: nome(l[0]), s: 'unidade em situação péssima', p: indice(l[0]) / 8, f: () => ver('Unidades em situação péssima', [...porUnidade.values()].map((x) => x[0]).filter((v) => indice(v) > 50), { v: l[0] }) })
  for (const k of sn?.acima ?? []) r.push({ t: k, s: 'doença acima da média', p: 8, q: 'Os casos desta doença estão acima da média do ano passado (SINAN).' })
  const l = r.sort((a, b) => b.p - a.p).slice(0, 5)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Nada em risco agora." l={l.map((x, k) => ({ t: x.t, s: x.s, d: k < 2 ? 'alto' : 'médio', c: k < 2 ? 'verm' : 'ouro', id: x.id, f: x.f, q: x.q }))} />, alerta: l.length > 0 }
}
function Impacto(): Saida {
  const { its, m, ir } = useComandos()
  const cs = useChamados()
  const sa = useIndicador<{ grupos?: { ultimo: number }[]; mes_rotulo?: string }>('sia')
  const lr = its.filter((i) => i.status === 'resolvido' && fimEm(i) >= m.ini && fimEm(i) < m.fim), res = lr.length
  const lc = (cs ?? []).filter((c) => c.status === 'resolvido' && (c.resolvido_em ?? 0) >= m.ini && (c.resolvido_em ?? 0) < m.fim), ch = lc.length
  const atend = (sa?.grupos ?? []).reduce((a, g) => a + (g.ultimo || 0), 0)
  return { corpo: <><Nums l={[{ v: res + ch, r: 'resolvidos no mês', c: 'verde', q: `${res} comandos e ${ch} consertos resolvidos em ${m.nome}.`, l: [...linhasDe(lr, ir), ...lc.map((c) => ({ t: c.categoria_problema ?? 'Conserto', s: c.unidade_nome, d: `feito em ${dia(c.resolvido_em!)}`, c: 'verde' }))] }, ...(atend ? [{ v: atend >= 1e4 ? `${Math.round(atend / 1000)} mil` : n0(atend), r: `pessoas atendidas${sa?.mes_rotulo ? ` (${sa.mes_rotulo})` : ''}`, c: 'verde', q: 'Atendimentos pagos pelo SUS no último mês publicado (SIA).' }] : [])]} /><p className="bk-dica">{res} comandos e {ch} consertos resolvidos em {m.nome}{atend ? ' · atendimentos do SUS (SIA)' : ''}</p></>, valor: res + ch }
}
function Metas(): Saida {
  const { atual, taxa, m, ir } = useComandos()
  const cfg = useMeuPainel()
  const alvo = cfg.metas?.prazo ?? 90
  const p = taxa(atual)
  return { corpo: <><Barra p={p} alvo={alvo} t={`no prazo em ${m.nome} · meta ${alvo}%`} q={`${atual.filter(noPrazo).length} de ${atual.length} comandos entregues no prazo. ${p >= alvo ? 'Meta batida.' : `Faltam ${alvo - p} pontos para a sua meta.`}`} l={linhasDe(atual, ir)} /><p className="bk-dica">{p >= alvo ? 'Meta batida.' : `Faltam ${alvo - p} pontos.`}</p><label className="bk-metasel">Minha meta: <select value={alvo} onChange={(e) => mudarPainel((c) => ({ ...c, metas: { ...(c.metas ?? {}), prazo: Number(e.target.value) } }))}>{[70, 75, 80, 85, 90, 95, 100].map((v) => <option key={v} value={v}>{v}%</option>)}</select></label></>, valor: p, meta: { atual: p, alvo } }
}

/* ---------------- Por cargo ---------------- */
function Municipios(): Saida {
  const r = useIndicador<Rep>('repasses_estado')
  if (!r?.municipios?.length) return { corpo: <Aguarda /> }
  const l = r.municipios.slice().sort((a, b) => b.total - a.total)
  return { corpo: <Lista vazio="" l={l.map((x, k) => ({ t: `${k + 1}º ${x.municipio}`, d: reais(x.total), c: 'ouro', q: 'Quanto o Estado repassou para este município no ano.' }))} />, verso: <p className="bk-dica">{l.length} municípios · repasses do Estado no ano</p> }
}
function Secretarias(): Saida {
  const { todosItens, orgs, ir } = useBanco()
  const l = orgs.map((o) => { const its = todosItens.filter((i) => i.org === o.org && i.status !== 'cancelado'); const ab = its.filter((i) => !fechado(i)).length, at = its.filter((i) => atrasado(i)).length, ok = its.filter(noPrazo).length; return { t: o.nome, s: `${ab} abertos · ${ok} no prazo`, d: `${at} atrasados`, c: at > 3 ? 'verm' : at ? 'ouro' : 'verde', at, q: 'Os comandos desta secretaria que ainda não foram entregues.', l: linhasDe(its.filter((i) => !fechado(i)), ir) } }).sort((a, b) => b.at - a.at)
  return { corpo: <Lista vazio="Nenhuma secretaria ainda." l={l} /> }
}
function Mandei(): Saida {
  const { todosItens, eu, ir } = useBanco()
  const l = todosItens.filter((i: ItemOrg) => i.criador === eu.id && !fechado(i)).sort((a, b) => a.prazo - b.prazo)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio="Nenhum comando seu em aberto." l={l.map((i) => ({ t: curto(i.titulo), s: `${i.org_nome} · ${quem(i)}`, d: atrasado(i) ? 'atrasado' : dia(i.prazo), c: atrasado(i) ? 'verm' : 'azul', id: i.id }))} /> }
}
function Titular(): Saida {
  const { todosItens, todosMembros, eu, ir } = useBanco()
  const titulares = new Set(todosMembros.filter((m) => m.tipo === 'prefeito').map((m) => m.id))
  const l = todosItens.filter((i) => titulares.has(i.criador) && i.participantes?.[eu.id] && !fechado(i)).sort((a, b) => a.prazo - b.prazo)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio={`Nenhum comando do(a) ${cargoChefe()} para você em aberto.`} l={l.map((i) => ({ t: curto(i.titulo), s: `prazo ${dia(i.prazo)}`, d: atrasado(i) ? 'atrasado' : `${i.progresso ?? 0}%`, c: atrasado(i) ? 'verm' : 'azul', id: i.id }))} /> }
}
function Diretorias(): Saida {
  const { its, todosMembros, ir } = useComandos()
  const g = new Map<string, { a: number; at: number; ok: number; l: Item[] }>()
  for (const i of its) { const u = respIds(i)[0]; const s = todosMembros.find((m) => m.id === u)?.setor_nome; if (!s) continue; const x = g.get(s) ?? { a: 0, at: 0, ok: 0, l: [] }; if (!fechado(i)) { x.a++; x.l.push(i) } if (atrasado(i)) x.at++; if (noPrazo(i)) x.ok++; g.set(s, x) }
  const l = [...g].sort((a, b) => b[1].at - a[1].at)
  return { corpo: <Lista vazio="As diretorias aparecem quando os comandos tiverem responsável com setor." l={l.map(([s, x]) => ({ t: s, s: `${x.a} abertos · ${x.ok} entregues no prazo`, d: `${x.at} atrasados`, c: x.at > 3 ? 'verm' : x.at ? 'ouro' : 'verde', q: 'Os comandos desta diretoria que ainda não foram entregues.', l: linhasDe(x.l, ir) }))} /> }
}
function MeCobrou(): Saida {
  const { its, todosMembros, eu, ir } = useComandos()
  const topo = new Set(todosMembros.filter((m) => m.tipo === 'prefeito' || m.tipo === 'vice_prefeito' || m.tipo === 'gabinete_prefeito').map((m) => m.id))
  const l = its.filter((i) => !fechado(i)).flatMap((i) => Object.values(i.cobrancas ?? {}).filter((c) => c.para?.[eu.id] && (topo.has(c.uid) || /prefeit|governad/i.test(c.assinatura ?? ''))).map((c) => ({ i, c }))).sort((a, b) => b.c.em - a.c.em)
  return { corpo: <Lista abrir={abrirItem(ir)} vazio={`Nenhuma cobrança do(a) ${cargoChefe()} para você.`} l={l.map(({ i, c }) => ({ t: curto(i.titulo), s: `"${curto(c.texto, 40)}"`, d: c.vistas?.[eu.id] ? 'vista' : 'não vista', c: c.vistas?.[eu.id] ? 'azul' : 'verm', id: i.id }))} />, alerta: l.some(({ c }) => !c.vistas?.[eu.id]) }
}

export const CARTAO: Record<string, () => Saida> = {
  termometro: Termometro, placar: Placar, contagem: Contagem, calor: Calor, sobrecarga: Sobrecarga, sumiu: Sumiu, ciencia: Ciencia, cobrancas: Cobrancas,
  gargalos: Gargalos, linha: Linha, destaque: Destaque, previsao: Previsao,
  'unidades-nota': UnidadesNota, piorou: () => Mudou({ pior: true }), melhorou: () => Mudou({ pior: false }), 'mapa-vistorias': MapaVistorias, ambientes: Ambientes,
  'sem-vistoria': SemVistoria, reincidentes: Reincidentes, 'antes-depois': AntesDepois, conserto: Conserto, 'em-campo': EmCampo, formularios: Formularios, fora: Fora,
  'meta-real': MetaReal, vizinhos: Vizinhos, fugiu: FugiuMedia, vacina: Vacina, escola: Escola, doencas: Doencas, dinheiro: Dinheiro, parados: Parados, minimo: Minimo,
  cadunico: CadUnico, leitos: Leitos, 'resumo-numero': ResumoNumero,
  proximo: Proximo, semana: Semana, 'sem-ata': SemAta, decisoes: Decisoes, 'time-reunido': TimeReunido, convites: Convites,
  'bom-dia': BomDia, 'ranking-sec': RankingSec, 'dois-meses': DoisMeses, risco: Risco, impacto: Impacto, metas: Metas,
  municipios: Municipios, secretarias: Secretarias, mandei: Mandei, titular: Titular, diretorias: Diretorias, 'me-cobrou': MeCobrou,
}
/** Título do cartão conforme a esfera (Secretarias de Estado no governo). */
export const tituloCartao = (id: string, padrao: string) => (id === 'secretarias' && ehEstado() ? 'Secretarias de Estado lado a lado' : padrao)
