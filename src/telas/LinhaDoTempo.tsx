import { useEffect, useMemo, useState } from 'react'
import { Icone } from '../icones'
import { escutarItemFora } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { diaCurto, type NumeroLido, type PorQue } from '../lib/leituraDado'
import { encerrarCobranca, linkDaCobranca, type EstadoCobranca, type MinhaCobranca } from '../lib/cobrancasDado'
import { numBR } from '../lib/numero'
import type { Item } from '../lib/modelo'
import './linha-do-tempo.css'

/*
 * Modelo A "Linha do tempo única" (dono 23/12): o número e o que mudou junto com ele, alinhados mês a mês, com o dia da cobrança.
 * Pista não é prova: a tela nunca diz a causa como certa. A conta é do servidor (functions/porque.js).
 */
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const curto = (p: string) => (p.length === 4 ? p : `${MES[Number(p.slice(5)) - 1]}/${p.slice(2, 4)}`)
const escrever = (v: number | null | undefined, u?: string, casas?: number) => (v == null ? 'sem dado' : u === 'R$' ? numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : numBR(v, { maximumFractionDigits: casas ?? (u === '%' || u === 'nota' ? 1 : 0) }) + (u === '%' ? '%' : ''))

const FORCA = { forte: ['elo', 'Pista forte'], media: ['elo', 'Pista média'], nao: ['igual', 'Não explica'] } as const
export const ESTADO: Record<EstadoCobranca, [string, string]> = { melhorou: ['visto', 'Melhorou'], igual: ['igual', 'Não mudou'], mudou: ['trocar', 'Mudou'], piorou: ['fechar', 'Piorou'], esperando: ['relogio', 'Esperando'] }
export function Selo({ e }: { e: EstadoCobranca }) { return <span className={'lt-selo ' + e}><Icone n={ESTADO[e][0]} t={14} />{ESTADO[e][1]}</span> }

/** Onde o dia da cobrança cai na linha: 0 a 100, ou null quando está fora dela. */
function posicao(ps: string[], dia?: string): number | null {
  if (!dia || ps.length < 2) return null
  const t = (p: string) => (p.length === 4 ? Number(p) : Number(p.slice(0, 4)) * 12 + Number(p.slice(5)) - 1)
  const d = ps[0].length === 4 ? Number(dia.slice(0, 4)) + Number(dia.slice(5, 7)) / 12 : Number(dia.slice(0, 4)) * 12 + Number(dia.slice(5, 7)) - 1 + Number(dia.slice(8)) / 31
  for (let i = 1; i < ps.length; i++) if (d >= t(ps[i - 1]) && d <= t(ps[i])) return ((i - 1 + (d - t(ps[i - 1])) / (t(ps[i]) - t(ps[i - 1]))) / (ps.length - 1)) * 100
  return null
}

function Faixa({ nome, sub, v: guardado, q, k, setK, cobrou, mostra, legenda, apagada }: { nome: string; sub: React.ReactNode; v: (number | null)[]; q: PorQue; k: number | null; setK: (k: number | null) => void; cobrou: number | null; mostra: string; legenda: string; apagada?: boolean }) {
  // o banco não guarda o mês vazio: volta a lista inteira, com o buraco no lugar
  const v = q.ps.map((_, j) => guardado?.[j] ?? null)
  const n = q.ps.length, bons = v.filter((x): x is number => x != null)
  const min = Math.min(...bons), max = Math.max(...bons), meio = (min + max) / 2
  // número que quase não muda fica reto: sem escala mínima, uma variação de 1% pareceria uma queda
  const faixa = Math.max(max - min, Math.abs(meio) * 0.1) || 1
  const x = (i: number) => (i / (n - 1)) * 100, y = (a: number) => 50 - ((a - meio) / faixa) * 80
  const mover = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setK(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / (r.width || 1)) * (n - 1))))) }
  const de = q.ps.indexOf(q.de), ate = q.ps.indexOf(q.ate), i = k ?? null
  return (
    <div className={'lt-fx' + (apagada ? ' apagada' : '')}>
      <div className="lt-nome"><b>{nome}</b>{sub}</div>
      <div className="lt-plot" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setK(null)} role="img" aria-label={`${nome}: ${q.ps.map((p, j) => (v[j] == null ? '' : `${curto(p)} ${numBR(v[j]!, { maximumFractionDigits: 1 })}`)).filter(Boolean).join(', ')}`}>
        <span className="lt-queda" style={{ left: `${x(de)}%`, width: `${x(ate) - x(de)}%` }} />
        {cobrou != null && <span className="lt-cobrou" style={{ left: `${cobrou}%` }} />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={v.map((a, j) => (a == null ? '' : `${x(j)},${y(a)}`)).filter(Boolean).join(' ')} vectorEffect="non-scaling-stroke" /></svg>
        {i != null && v[i] != null && <i style={{ left: `${x(i)}%`, top: `${y(v[i]!)}%` }} />}
      </div>
      <div className="lt-val"><b>{mostra}</b><small>{legenda}</small></div>
    </div>
  )
}

export function OQueAconteceuJunto({ n, q, dia }: { n: NumeroLido; q: PorQue; /** dia da cobrança */ dia?: string }) {
  const [k, setK] = useState<number | null>(null)
  const cobrou = posicao(q.ps, dia), pistas = q.pistas ?? [], ult = q.ps.length - 1, i = k ?? ult
  return (
    <div className="ld-c lt-junto">
      <h3>O que aconteceu junto</h3>
      <p className="lt-frase">{q.frase} <em>{q.junto}</em></p>
      <p className="lt-leg"><span><i className="q" />Período da piora</span>{cobrou != null && <span><i className="c" />Você cobrou, {diaCurto(dia!)}</span>}</p>
      <Faixa nome={n.nome} sub={n.meta_mostra ? <small>meta de {n.meta_mostra}</small> : null} v={q.v} q={q} k={k} setK={setK} cobrou={cobrou} mostra={escrever(q.v[i], n.u, n.casas)} legenda={curto(q.ps[i])} />
      {pistas.map((p) => <Faixa key={p.quadro + p.id} nome={p.nome} sub={<><span className={'lt-selo f-' + p.forca}><Icone n={FORCA[p.forca][0]} t={13} />{FORCA[p.forca][1]}</span><small>{p.diz}</small></>} v={p.v} q={q} k={k} setK={setK} cobrou={cobrou} mostra={escrever(p.v[i], p.u, p.casas)} legenda={curto(q.ps[i])} apagada={p.forca === 'nao'} />)}
      <div className="lt-eixo"><span>{curto(q.ps[0])}</span><span>{curto(q.ps[ult])}</span></div>
      {pistas.some((p) => p.forca !== 'nao') && <p className="ld-dica">Pista não é prova: os números andaram juntos. Quem confirma a causa é a equipe.</p>}
    </div>
  )
}

/** O último recado de quem recebeu a cobrança, ou o prazo dela. */
function Resposta({ c }: { c: MinhaCobranca }) {
  const [i, setI] = useState<Item | null | undefined>(undefined)
  useEffect(() => escutarItemFora(c.org || ORG, c.item, setI), [c.org, c.item])
  if (!i) return null
  const r = Object.values(i.registros ?? {}).filter((x) => x.uid !== i.criador && x.texto).sort((a, b) => b.em - a.em)[0]
  const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  if (r) return <p className="ld-dica">{r.nome} respondeu em {dia(r.em)}: "{(r.texto ?? '').slice(0, 180)}{(r.texto ?? '').length > 180 ? '…' : ''}"</p>
  return <p className="ld-dica">{i.status === 'resolvido' ? `${c.quem} concluiu, sem deixar recado.` : i.prazo < Date.now() ? `Sem resposta. O prazo era ${dia(i.prazo)}.` : `Ainda sem resposta. O prazo é ${dia(i.prazo)}.`}</p>
}

export function DeuResultado({ c, ir, cobrar, placar }: { c: MinhaCobranca; ir: (h: string) => void; /** abre o número com a cobrança nova pronta */ cobrar?: () => void; /** já está na página Minhas cobranças */ placar?: boolean }) {
  const [erro, setErro] = useState('')
  const { r } = c
  return (
    <div className={'ld-c lt-res ' + r.estado}>
      <h3>A sua cobrança deu resultado?</h3>
      <p className="lt-num"><b>{c.nome}</b><Selo e={r.estado} /></p>
      {r.de && r.para ? <p className="lt-depara"><span>de {r.de} para</span> <b>{r.para}</b></p> : <p className="lt-depara"><span>na cobrança</span> <b>{c.mostra0}</b></p>}
      <p className="lt-diz">{r.frase}{r.ritmo ? ` ${r.ritmo}` : ''}{r.meta ? ` ${r.meta}` : ''}</p>
      <p className="ld-dica">Você cobrou {c.quem} em {diaCurto(c.dia)}.</p>
      <Resposta c={c} />
      {erro && <p className="ld-erro" role="alert">{erro}</p>}
      <div className="ld-bts">
        {cobrar && r.estado !== 'esperando' && <button className="ld-bt" onClick={cobrar}>{r.meta?.startsWith('Ainda') ? 'Cobrar o que falta' : 'Cobrar de novo'}</button>}
        <button className="ld-bt sec" onClick={() => ir(linkDaCobranca(c))}>Ver a cobrança</button>
        {!c.encerrada_em && r.estado !== 'esperando' && <button className="ld-bt sec" onClick={() => { setErro(''); void encerrarCobranca(c.item).catch(() => setErro('Não deu para encerrar. Tente de novo.')) }}>Encerrar</button>}
      </div>
      {!placar && <button className="lt-link" onClick={() => ir('#cobrancas')}>Ver minhas cobranças<Icone n="seta" t={15} /></button>}
    </div>
  )
}

/** Dentro do dado: o que aconteceu junto e, se já cobrou, o resultado. Sem piora nem cobrança, não ocupa a tela. */
export function LinhaDoTempo({ quadro, numeros, porque, cobrancas, ir, abrir }: { quadro: string; numeros: NumeroLido[]; porque?: Record<string, PorQue>; cobrancas: MinhaCobranca[] | undefined; ir: (h: string) => void; abrir: (n: NumeroLido) => void }) {
  const c = useMemo(() => cobrancas?.find((x) => x.quadro === quadro && !x.encerrada_em), [cobrancas, quadro])
  const n = (c && numeros.find((x) => x.id === c.numero)) ?? numeros.find((x) => porque?.[x.id] && (x.situacao === 'ruim' || x.situacao === 'atencao')) ?? numeros.find((x) => porque?.[x.id])
  const q = n && porque?.[n.id]
  if (!q && !c) return null
  return (
    <div className={'lt' + (q && c ? ' dois' : '')}>
      {q && <OQueAconteceuJunto n={n} q={q} dia={c?.dia} />}
      {c && <DeuResultado c={c} ir={ir} cobrar={n ? () => abrir(n) : undefined} />}
    </div>
  )
}
