import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Icone } from '../icones'
import type { Indicador } from './DadosPublicos'
import './dados-publicos.css'

/*
 * Tela "Dados públicos" (barra de APIs do Bloco 1), Modelo B "Quadros das fontes" escolhido pelo dono em 05/12/2026.
 * Cada fonte é um quadro clicável; a escolhida abre embaixo. Tem tela cheia. Rota: #dados/{fonte}.
 * Lê o que o motor de coleta guardou em instituicoes_extensoes/{inst}/indicadores (functions/coleta.js). Sem IA.
 * Emendas: o Secretário vê só as da área dele (Saúde vê Saúde...); Prefeito, Governador, Vice e Gabinete veem todas.
 */
type Lugar = { tipo?: 'municipio' | 'estado'; codigo?: string; nome?: string; uf?: string }
type Soma = { empenhado: number; liquidado: number; pago: number; quantidade: number }
type Emenda = { codigo: string; ano: number; autor: string; cargo?: string; area: string; subarea?: string; tipo?: string; empenhado: number; liquidado: number; pago: number }
type Emendas = { total?: Soma; areas?: Record<string, Soma & { nome: string; emendas?: Emenda[] }>; anos?: number[]; fonte?: string; coletado_em?: number }

const FONTES = [
  { id: 'ibge', nome: 'Dados do IBGE', icone: 'grafico' },
  { id: 'emendas', nome: 'Emendas parlamentares', icone: 'dinheiro' },
  { id: 'transparencia-al', nome: 'Transparência AL', icone: 'documento', breve: true },
  { id: 'mais', nome: 'Mais fontes', icone: 'mais', breve: true },
] as const

const pct = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const reais = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 })
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const sem = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Área (função de governo do Portal da Transparência) da secretaria, pelo nome: "SEMED Maceió" → educacao. */
export function areaDoOrgao(nome = ''): string | null {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}

function useNo<T>(caminho: string) {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [caminho])
  return v
}

export function DadosTela({ fonte, ir, area, nomeOrg }: { fonte: string; ir: (h: string) => void; area: string | null; nomeOrg: string }) {
  const base = `instituicoes_extensoes/${INST}/indicadores`
  const lugar = useNo<Lugar>(`${base}/lugar`)
  const alfa = useNo<Indicador>(`${base}/alfabetizacao`)
  const em = useNo<Emendas>(`${base}/emendas`)
  const [cheia, setCheia] = useState(false)
  const atual = FONTES.some((f) => f.id === fonte && !('breve' in f)) ? fonte : 'ibge'
  const alternarCheia = () => {
    const doc = document as Document & { webkitExitFullscreen?: () => void }
    if (!cheia) void document.documentElement.requestFullscreen?.().catch(() => undefined)
    else if (document.fullscreenElement) void (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
    setCheia(!cheia)
  }
  useEffect(() => { const f = () => { if (!document.fullscreenElement) setCheia(false) }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  const minhas = area ? (em?.areas?.[area] ?? null) : null
  const statusDe = (id: string) => {
    if (id === 'ibge') return alfa ? `1 dado · ${dia(alfa.coletado_em)}` : 'aguardando coleta'
    if (id === 'emendas') { const t = area ? minhas : em?.total; return em ? (t ? reais(t.empenhado) : 'nenhuma') : 'aguardando coleta' }
    return 'em breve'
  }
  const local = lugar?.nome ? `${lugar.nome}${lugar.tipo === 'municipio' && lugar.uf ? ' · ' + lugar.uf : ''}` : nomeOrg
  return (
    <div className={'dp-tela' + (cheia ? ' cheia' : '')}>
      <div className="dp-cab">
        <button className="dp-bt" onClick={() => { if (cheia) alternarCheia(); ir('#painel') }} aria-label="Voltar ao painel"><Icone n="voltar" t={19} /></button>
        <div className="dp-cab-t"><b>Dados públicos</b><span>{local.toUpperCase()}</span></div>
        <button className="dp-bt" onClick={alternarCheia} aria-label={cheia ? 'Sair da tela cheia' : 'Tela cheia'}><Icone n={cheia ? 'tela-normal' : 'tela-cheia'} t={19} /></button>
      </div>
      <div className="dp-grade">
        {FONTES.map((f) => {
          const breve = 'breve' in f
          return (
            <button key={f.id} className={'dp-quadro' + (f.id === atual ? ' on' : '') + (breve ? ' off' : '')} disabled={breve} onClick={() => ir('#dados/' + f.id)}>
              <Icone n={f.icone} t={22} />
              <span><b>{f.nome}</b><small>{statusDe(f.id)}</small></span>
            </button>
          )
        })}
      </div>
      {atual === 'ibge' && <PainelIbge lugar={lugar} alfa={alfa} />}
      {atual === 'emendas' && <PainelEmendas em={em} area={area} local={lugar?.nome || nomeOrg} />}
    </div>
  )
}

function Barras({ linhas, u = '%', max = 100 }: { linhas: { nome: string; valor: number; aqui?: boolean; texto?: string }[]; u?: string; max?: number }) {
  return <>{linhas.map((l) => (
    <div key={l.nome} className={'dp-linha' + (l.aqui ? ' aqui' : '')}>
      <div className="dp-t"><span>{l.nome}</span><b>{l.texto ?? pct(l.valor) + u}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, (l.valor / (max || 1)) * 100))}%` }} /></div>
    </div>
  ))}</>
}
const Data = ({ em, fonte }: { em?: number; fonte?: string }) => <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(em)} · {fonte}</span></p>
const UFS: Record<string, string> = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }

function PainelIbge({ lugar, alfa }: { lugar: Lugar | null | undefined; alfa: Indicador | null | undefined }) {
  if (alfa === undefined) return null
  const nome = lugar?.nome || (alfa?.local_nome ?? '').replace(/\s*\([A-Z]{2}\)$/, '')
  const est = alfa?.comparar?.estado, br = alfa?.comparar?.brasil
  const uf = UFS[alfa?.comparar?.estado_nome ?? ''] ?? 'o estado'
  const frase = alfa ? `Em ${nome}, ${pct(alfa.valor).replace(/,0$/, '')} de cada 100 pessoas com 15 anos ou mais sabem ler e escrever.` +
    (est != null ? ` É ${alfa.valor >= est ? 'mais' : 'menos'} que ${uf}` : '') + (br != null ? `${est != null ? ' e' : ' É'} ${alfa.valor >= br ? 'mais' : 'menos'} que o Brasil.` : est != null ? '.' : '') : ''
  return (
    <section className="bloco dp-card dp-pagina">
      {lugar?.nome && <div className="dp-lugar"><b>{lugar.nome}</b><span>{lugar.tipo === 'estado' ? 'Estado' : UFS[lugar.uf ?? ''] ?? lugar.uf} · código IBGE {lugar.codigo}</span></div>}
      <p className="dp-sec">DADOS DO IBGE · EDUCAÇÃO</p>
      <div className="dp-tit"><b>Alfabetização</b><small>15 anos ou mais, comparado</small></div>
      {!alfa && <p className="dica">O dado aparece aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {alfa && <>
        <Barras linhas={[{ nome: nome || 'Aqui', valor: alfa.valor, aqui: true }, ...(est != null ? [{ nome: UFS[alfa.comparar?.estado_nome ?? ''] ?? 'Estado', valor: est }] : []), ...(br != null ? [{ nome: 'Brasil', valor: br }] : [])]} />
        <p className="dp-frase">{frase}</p>
        <Data em={alfa.coletado_em} fonte={alfa.fonte} />
      </>}
      <p className="dp-breve"><Icone n="mais" t={16} /><span>População, PIB e outros dados do IBGE entram aqui depois.</span></p>
    </section>
  )
}

function PainelEmendas({ em, area, local }: { em: Emendas | null | undefined; area: string | null; local: string }) {
  const [filtro, setFiltro] = useState<string>('todas')
  if (em === undefined) return null
  const areas = Object.entries(em?.areas ?? {}).sort(([, a], [, b]) => b.empenhado - a.empenhado)
  const escolha = area ?? filtro
  const vistas = escolha === 'todas' ? areas : areas.filter(([k]) => k === escolha)
  const soma = vistas.reduce((t, [, a]) => ({ empenhado: t.empenhado + a.empenhado, liquidado: t.liquidado + a.liquidado, pago: t.pago + a.pago, quantidade: t.quantidade + a.quantidade }), { empenhado: 0, liquidado: 0, pago: 0, quantidade: 0 })
  const lista = vistas.flatMap(([, a]) => a.emendas ?? []).sort((a, b) => b.empenhado - a.empenhado)
  const porAutor = new Map<string, { autor: string; cargo?: string; empenhado: number; pago: number; n: number }>()
  for (const e of lista) { const x = porAutor.get(e.autor) ?? { autor: e.autor, cargo: e.cargo, empenhado: 0, pago: 0, n: 0 }; x.empenhado += e.empenhado; x.pago += e.pago; x.n++; porAutor.set(e.autor, x) }
  const nomeArea = area ? (em?.areas?.[area]?.nome ?? 'da sua área') : null
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">EMENDAS ENVIADAS PARA {local.toUpperCase()}{em?.anos?.length ? ` · ${[...em.anos].sort().join(' e ')}` : ''}</p>
      <div className="dp-tit"><b>{nomeArea ? `Emendas de ${nomeArea}` : 'Emendas parlamentares'}</b><small>deputados federais e senadores, por área</small></div>
      {!em && <p className="dica">As emendas aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {em && !area && areas.length > 1 && (
        <div className="dp-chips">
          <button className={filtro === 'todas' ? 'on' : ''} onClick={() => setFiltro('todas')}>Todas</button>
          {areas.map(([k, a]) => <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{a.nome}</button>)}
        </div>
      )}
      {em && <>
        <Barras u="" max={soma.empenhado} linhas={[
          { nome: 'Empenhado (reservado)', valor: soma.empenhado, aqui: true, texto: reais(soma.empenhado) },
          { nome: 'Liquidado (serviço entregue)', valor: soma.liquidado, texto: reais(soma.liquidado) },
          { nome: 'Pago', valor: soma.pago, texto: reais(soma.pago) },
        ]} />
        {!lista.length && <p className="dica">Nenhuma emenda {nomeArea ? `de ${nomeArea} ` : ''}com destino a {local} nos anos coletados.</p>}
        {porAutor.size > 0 && <><p className="dp-sec">QUEM ENVIOU</p>
          {[...porAutor.values()].sort((a, b) => b.empenhado - a.empenhado).map((a) => (
            <div key={a.autor} className="dp-item"><span><b>{a.autor}</b><small>{a.cargo ?? 'Parlamentar'} · {a.n} {a.n === 1 ? 'emenda' : 'emendas'}</small></span><span className="dp-v"><b>{reais(a.empenhado)}</b><small>pago {reais(a.pago)}</small></span></div>
          ))}</>}
        {lista.length > 0 && <><p className="dp-sec">EMENDAS</p>
          {lista.slice(0, 30).map((e) => (
            <div key={e.codigo} className="dp-item"><span><b>{e.subarea || e.area}</b><small>{e.autor} · {e.ano}{!area && escolha === 'todas' ? ' · ' + e.area : ''}</small></span><span className="dp-v"><b>{reais(e.empenhado)}</b><small>pago {reais(e.pago)}</small></span></div>
          ))}</>}
        <Data em={em.coletado_em} fonte={em.fonte} />
      </>}
    </section>
  )
}
