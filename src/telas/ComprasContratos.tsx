/*
 * Sugestão 24 (dono escolheu a opção A, 14/12): compras e contratos do cliente no PNCP, por secretaria.
 * Números no alto (contratado em 12 meses, contratos, vencem em 60 dias), duas abas (contratos por secretaria e compras
 * abertas), cada secretaria uma barra que abre os contratos dela ali mesmo, e cada contrato ou compra abre uma folha com
 * tudo e o botão para a página oficial no PNCP.
 * Lê o que functions/pncp.js guarda em instituicoes_extensoes/{inst}/indicadores/compras_pncp.
 * O secretário vê só a pasta dele (mesma régua de area de App.tsx); Prefeito, Governador e Gabinete veem tudo.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

export type ContratoPncp = { id: string; objeto?: string; fornecedor?: string; valor?: number; assinado?: string; fim?: string; tipo?: string; link?: string; obra?: boolean }
export type CompraPncp = { id: string; sec?: string; sec_nome?: string; area?: string | null; objeto?: string; modalidade?: string; estimado?: number; propostas_ate?: string; situacao?: string; link?: string }
export type SecretariaPncp = { nome?: string; area?: string | null; total?: number; quantos?: number; vencem_60?: number; obras?: number; obras_total?: number; contratos?: ContratoPncp[] }
export type ComprasPncp = {
  total?: { valor?: number; quantos?: number; vencem_60?: number }; secretarias?: Record<string, SecretariaPncp>; compras?: CompraPncp[]
  coletado_em?: number; fonte?: string; erro?: string; aviso?: string; parcial?: boolean
}

const DIA = 864e5
const reais = (v = 0, curto = true) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: curto && Math.abs(v) >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: curto && Math.abs(v) >= 1e5 ? 1 : 0 })
const quando = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(iso + 'T12:00:00') : NaN)
const data = (iso?: string) => { const t = quando(iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: new Date(t).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }).replace('.', '') : 'sem data' }
const dias = (iso?: string) => { const t = quando(iso); return Number.isFinite(t) ? Math.round((t - Date.now()) / DIA) : Infinity }
const faltam = (iso?: string) => { const n = dias(iso); return !Number.isFinite(n) ? '' : n < 0 ? 'já terminou' : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias` }
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
/** Só o endereço oficial do PNCP vira botão (o servidor já monta assim; aqui confere de novo). */
const linkOk = (u?: string) => Boolean(u && /^https:\/\/pncp\.gov\.br\/app\/(contratos|editais)\/\d{14}\/\d{4}\/\d+$/.test(u))
// cores do tema escolhido (regra das cores escolhidas: nada de cor fixa); cada área com a sua, as outras misturadas
const mix = (a: string, b: string, p = 55) => `color-mix(in srgb, var(--${a}) ${p}%, var(--${b}))`
const CORES: Record<string, string> = { saude: 'var(--ok)', educacao: 'var(--acento)', 'assistencia-social': 'var(--ouro)', urbanismo: mix('ouro', 'alerta'), saneamento: mix('acento', 'ok'),
  transporte: mix('acento', 'texto', 60), cultura: mix('alerta', 'acento'), 'desporto-e-lazer': mix('ok', 'ouro'), agricultura: mix('ok', 'texto', 65), 'gestao-ambiental': mix('ok', 'acento', 40), 'seguranca-publica': mix('alerta', 'texto', 70) }
const RESTO = ['var(--suave)', mix('acento', 'ouro', 45), mix('ok', 'alerta', 35), mix('acento', 'suave', 50), mix('ouro', 'texto', 55)]
/** Sigla da pílula: a que vem no nome ("... - Semed" → SEMED); Saúde é SMS (regra do dono); sem sigla, o nome curto. */
function siglaDe(nome = '', area?: string | null) {
  const m = nome.match(/\s[-–]\s*([A-Za-zÀ-ú]{2,9})\s*$/)
  if (m) return m[1].toUpperCase()
  if (area === 'saude' && /secretaria/i.test(nome)) return 'SMS'
  return curto(nome).split(' ')[0].toUpperCase().slice(0, 12)
}
/** Nome sem o começo repetido ("Secretaria Municipal de", "Fundo Municipal de") e sem a sigla no fim. */
function curto(nome = '') {
  const s = nome.replace(/\s[-–]\s*[A-Za-zÀ-ú]{2,9}\s*$/, '').replace(/^(secretaria|fundo|superintend[eê]ncia|autarquia)\s+(municipal|estadual|de estado)?\s*(de|da|do|das|dos)?\s+/i, '').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : nome
}

type Sec = SecretariaPncp & { id: string; cor: string; sigla: string }
type Item = { tipo: 'contrato'; c: ContratoPncp; s: Sec } | { tipo: 'compra'; c: CompraPncp; s: Sec }

const Pilula = ({ s }: { s: Sec }) => <span className="cc-pil" style={{ ['--c' as string]: s.cor }} title={s.nome}>{s.sigla}</span>

/** Folha com o contrato ou a compra inteira; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ item, fechar, local }: { item: Item; fechar: () => void; local: string }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fecharRef = useRef(fechar)
  fecharRef.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current() }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); antes?.focus?.() }
  }, [])
  const { s } = item
  const titulo = item.c.objeto || 'Sem descrição no PNCP'
  let vig = 0
  if (item.tipo === 'contrato') {
    const a = quando(item.c.assinado), f = quando(item.c.fim)
    vig = Number.isFinite(a) && Number.isFinite(f) && f > a ? Math.max(0, Math.min(1, (Date.now() - a) / (f - a))) : 0
  }
  const urg = item.tipo === 'contrato' ? dias(item.c.fim) <= 30 : dias(item.c.propostas_ate) <= 3
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha" role="dialog" aria-modal="true" aria-labelledby="cc-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><Pilula s={s} /><small>{item.tipo === 'contrato' ? `Contrato${item.c.tipo && item.c.tipo !== 'Contrato' ? ' · ' + item.c.tipo : ''}` : `Compra aberta${item.c.modalidade ? ' · ' + item.c.modalidade : ''}`}</small><button className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="cc-folha-t">{titulo}</h2>
        {item.tipo === 'contrato' ? <>
          <div className="cc-dois"><span><small>Empresa</small><b>{item.c.fornecedor || 'não informada'}</b></span><span><small>Valor</small><b>{reais(item.c.valor, false)}</b></span></div>
          {item.c.fim && <>
            <p className="cc-rot">Vigência</p>
            <div className={'cc-vig' + (urg ? ' urg' : '')} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(vig * 100)} aria-label="Quanto da vigência já passou"><i style={{ width: `${vig * 100}%` }} /></div>
            <div className="cc-vig-t"><small>{item.c.assinado ? `Assinado em ${data(item.c.assinado)}` : ''}</small><small className={urg ? 'urg' : ''}>Termina {faltam(item.c.fim)}, {data(item.c.fim)}</small></div>
          </>}
        </> : <>
          <div className="cc-dois"><span><small>Valor estimado</small><b>{item.c.estimado ? reais(item.c.estimado, false) : 'sigiloso ou não informado'}</b></span><span><small>Propostas até</small><b className={urg ? 'urg' : ''}>{item.c.propostas_ate ? `${data(item.c.propostas_ate)}, ${faltam(item.c.propostas_ate)}` : 'sem data'}</b></span></div>
          <p className="cc-situ"><i aria-hidden="true" />{item.c.situacao || 'Recebendo propostas'}</p>
        </>}
        <p className="cc-quem">{s.nome} · {local}</p>
        {linkOk(item.c.link)
          ? <a className="primario cc-pncp" href={item.c.link} target="_blank" rel="noopener noreferrer"><span>Ver no PNCP, com os documentos</span><Icone n="seta" t={16} /></a>
          : <p className="dica">Este item veio sem o endereço da página oficial no PNCP.</p>}
      </div>
    </div>
  )
}

function LinhaContrato({ c, abrir }: { c: ContratoPncp; abrir: () => void }) {
  const urg = dias(c.fim) <= 30
  return (
    <button className="cc-linha" onClick={abrir}>
      <span className="cc-linha-t"><b>{c.objeto || 'Sem descrição no PNCP'}</b><small>{c.fornecedor || 'empresa não informada'}</small></span>
      <span className="cc-linha-v"><b>{reais(c.valor)}</b><small className={urg ? 'urg' : ''}>{c.fim ? `até ${data(c.fim)}` : 'sem prazo'}</small></span>
    </button>
  )
}

/** Secretaria aberta: os 10 maiores, e "ver todos" quando tem mais. */
function ListaSec({ s, abrir }: { s: Sec; abrir: (c: ContratoPncp) => void }) {
  const [todos, setTodos] = useState(false)
  const l = s.contratos ?? []
  const ver = todos ? l : l.slice(0, 10)
  return (
    <div className="cc-a-lista" id={`cc-sec-${s.id}`}>
      {ver.map((c) => <LinhaContrato key={c.id} c={c} abrir={() => abrir(c)} />)}
      {l.length > 10 && !todos && <button className="dp-bt cc-mais" onClick={() => setTodos(true)}>Ver todos os {l.length}</button>}
      {(s.quantos ?? 0) > l.length && (todos || l.length <= 10) && <p className="dica">Aqui estão os {l.length} maiores de {s.quantos}. O total da secretaria conta todos.</p>}
    </div>
  )
}

export function statusCompras(d: ComprasPncp | null | undefined, area: string | null) {
  if (d === undefined) return 'carregando'
  if (!d || !d.secretarias) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const secs = Object.values(d.secretarias).filter((s) => !area || s.area === area)
  const n = secs.reduce((t, s) => t + (s.quantos || 0), 0)
  const abertas = (d.compras ?? []).filter((c) => !area || c.area === area).length
  return `${n} contrato${n === 1 ? '' : 's'} · ${abertas} compra${abertas === 1 ? '' : 's'} aberta${abertas === 1 ? '' : 's'}`
}

export function PainelCompras({ d, area, governo, local }: { d: ComprasPncp | null | undefined; area: string | null; governo: boolean; local: string }) {
  const [aba, setAba] = useState<'contratos' | 'compras' | 'obras'>('contratos')
  const [aberta, setAberta] = useState<string | null>(null)
  const [item, setItem] = useState<Item | null>(null)
  const quem = governo ? 'o Governo' : 'a Prefeitura'
  const secs = useMemo<Sec[]>(() => {
    let i = 0
    return Object.entries(d?.secretarias ?? {})
      .filter(([, s]) => s && (!area || s.area === area))
      .map(([id, s]) => ({ ...s, id, cor: (s.area && CORES[s.area]) || RESTO[i++ % RESTO.length], sigla: siglaDe(s.nome, s.area) }))
      .sort((a, b) => (b.total || 0) - (a.total || 0))
  }, [d, area])
  const compras = useMemo(() => (d?.compras ?? []).filter((c) => c && (!area || c.area === area)), [d, area])
  // a maior secretaria já vem aberta (uma vez)
  useEffect(() => { if (aberta === null && secs[0] && (secs[0].quantos || 0) > 0) setAberta(secs[0].id) }, [secs, aberta])
  if (d === undefined) return null
  if (!d || !d.secretarias) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Compras e contratos</b><small>o que {quem} publicou no PNCP</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Portal Nacional de Contratações Públicas não deu certo desta vez. Tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'Os contratos e as compras aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const comContrato = secs.filter((s) => (s.quantos || 0) > 0)
  const valor = comContrato.reduce((t, s) => t + (s.total || 0), 0)
  const quantos = comContrato.reduce((t, s) => t + (s.quantos || 0), 0)
  const vencem = comContrato.reduce((t, s) => t + (s.vencem_60 || 0), 0)
  const max = Math.max(1, ...comContrato.map((s) => s.total || 0))
  // mapa da gestão (21/12): contratos de obra (categoria Obras ou Serviços de Engenharia no PNCP)
  const nObras = comContrato.reduce((t, s) => t + (s.obras || 0), 0)
  const vObras = comContrato.reduce((t, s) => t + (s.obras_total || 0), 0)
  const obras = comContrato.flatMap((s) => (s.contratos ?? []).filter((c) => c && c.obra).map((c) => ({ c, s }))).sort((a, b) => (b.c.valor || 0) - (a.c.valor || 0))
  const secDaCompra = (c: CompraPncp): Sec => secs.find((s) => s.id === c.sec) ?? { id: c.sec || 'x', nome: c.sec_nome || 'Outros órgãos', area: c.area, cor: (c.area && CORES[c.area]) || RESTO[0], sigla: siglaDe(c.sec_nome, c.area) }
  return (
    <section className="bloco dp-card dp-pagina cc-a">
      <div className="dp-tit"><b>Compras e contratos</b><small>{area ? 'só a sua pasta, ' : ''}o que {quem} publicou no PNCP nos últimos 12 meses</small></div>
      <div className="cc-kpis">
        <span><small>Contratado em 12 meses</small><b>{reais(valor)}</b></span>
        <span><small>Contratos</small><b>{numBR(quantos)}</b></span>
        <span className={vencem ? 'urg' : ''}><small>Vencem em 60 dias</small><b>{numBR(vencem)}</b></span>
      </div>
      <div className="dp-chips cc-abas" role="tablist" aria-label="Ver">
        <button role="tab" id="cc-aba-contratos" aria-controls="cc-painel" aria-selected={aba === 'contratos'} className={aba === 'contratos' ? 'on' : ''} onClick={() => setAba('contratos')}>Contratos por secretaria</button>
        <button role="tab" id="cc-aba-compras" aria-controls="cc-painel" aria-selected={aba === 'compras'} className={aba === 'compras' ? 'on' : ''} onClick={() => setAba('compras')}>Compras abertas · {compras.length}</button>
        <button role="tab" id="cc-aba-obras" aria-controls="cc-painel" aria-selected={aba === 'obras'} className={aba === 'obras' ? 'on' : ''} onClick={() => setAba('obras')}>Obras · {numBR(nObras)}</button>
      </div>
      <div id="cc-painel" role="tabpanel" aria-labelledby={`cc-aba-${aba}`}>
        {aba === 'obras' ? (
          obras.length ? <>
            <p className="dica">{numBR(nObras)} contrato{nObras === 1 ? '' : 's'} de obra e serviço de engenharia em 12 meses, {reais(vObras)} no total.</p>
            <div className="cc-a-lista solta">{obras.map(({ c, s }) => (
              <button key={c.id} className="cc-linha" onClick={() => setItem({ tipo: 'contrato', c, s })}>
                <span className="cc-linha-t"><Pilula s={s} /><b>{c.objeto || 'Sem descrição no PNCP'}</b><small>{[c.fornecedor, c.assinado ? `assinado em ${data(c.assinado)}` : ''].filter(Boolean).join(' · ')}</small></span>
                <span className="cc-linha-v"><b>{reais(c.valor)}</b><small>{c.fim ? `termina ${faltam(c.fim)}` : ''}</small></span>
              </button>
            ))}</div>
          </> : <p className="dica">{area ? 'Nenhum contrato de obra da sua pasta' : 'Nenhum contrato de obra'} publicado no PNCP nos últimos 12 meses.</p>
        ) : aba === 'contratos' ? (
          comContrato.length ? <div className="cc-a-secs">
            {comContrato.map((s) => (
              <div key={s.id} className={'cc-a-sec' + (aberta === s.id ? ' on' : '')}>
                <button className="cc-a-sec-b" aria-expanded={aberta === s.id} aria-controls={`cc-sec-${s.id}`} onClick={() => setAberta(aberta === s.id ? '' : s.id)}>
                  <span className="cc-a-sec-t"><Pilula s={s} /><b>{curto(s.nome)}</b><small>{s.quantos} contrato{s.quantos === 1 ? '' : 's'}{s.vencem_60 ? ` · ${s.vencem_60} vence${s.vencem_60 === 1 ? '' : 'm'} logo` : ''}</small></span>
                  <b className="cc-a-sec-v">{reais(s.total)}</b>
                  <span className="cc-barra" style={{ ['--c' as string]: s.cor }}><i style={{ width: `${((s.total || 0) / max) * 100}%` }} /></span>
                </button>
                {aberta === s.id && <ListaSec s={s} abrir={(c) => setItem({ tipo: 'contrato', c, s })} />}
              </div>
            ))}
          </div> : <p className="dica">{area ? 'Nenhum contrato da sua pasta' : `Nenhum contrato d${governo ? 'o Governo' : 'a Prefeitura'}`} publicado no PNCP nos últimos 12 meses.</p>
        ) : (
          compras.length ? <div className="cc-a-lista solta">{compras.map((p) => {
            const s = secDaCompra(p)
            return (
              <button key={p.id} className="cc-linha" onClick={() => setItem({ tipo: 'compra', c: p, s })}>
                <span className="cc-linha-t"><Pilula s={s} /><b>{p.objeto || 'Sem descrição no PNCP'}</b><small>{[p.modalidade, p.estimado ? `estimado ${reais(p.estimado)}` : ''].filter(Boolean).join(' · ')}</small></span>
                <span className="cc-linha-v"><b className={dias(p.propostas_ate) <= 3 ? 'urg' : ''}>{faltam(p.propostas_ate) || 'sem data'}</b><small>{p.propostas_ate ? `propostas até ${data(p.propostas_ate)}` : ''}</small></span>
              </button>
            )
          })}</div> : <p className="dica">{area ? 'Nenhuma compra da sua pasta' : 'Nenhuma compra'} recebendo propostas agora.</p>
        )}
      </div>
      {d.parcial && !d.erro && <p className="dica">O PNCP demorou na última busca; parte dos contratos entra na próxima coleta.</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(d.coletado_em)} · {d.fonte || 'Portal Nacional de Contratações Públicas (PNCP)'}</span></p>
      <Desatualizado d={d} />
      {item && <Folha item={item} fechar={() => setItem(null)} local={governo ? 'Governo do Estado' : `Prefeitura de ${local}`} />}
    </section>
  )
}
