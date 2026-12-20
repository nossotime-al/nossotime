import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { EnviarBoletim } from './CvliBairros'

/*
 * Tempo para abrir empresa (mapa da gestão, Economia, 20/12): boletim quadrimestral do Mapa de Empresas (governo federal).
 * O site tem trava contra robôs: quem vê a página baixa o PDF e envia pelo botão; o robô (functions/mapa-empresas.js) lê.
 * Lê instituicoes_extensoes/{inst}/indicadores/tempo_abertura.
 */
type Tempo = { nome?: string; uf?: string; posicao?: number | null; viabilidade_h?: number | null; registro_h?: number | null; total_h?: number | null; total_texto?: string; variacao_pct?: number | null }
type Mov = { ativas?: number | null; abertas?: number | null; fechadas?: number | null; saldo?: number | null }
export type TempoAberturaDados = {
  quadrimestre?: string; rotulo?: string
  cidade?: (Tempo & { capitais?: number }) | null; capital_do_estado?: Tempo | null
  estado?: (Tempo & { estados?: number; movimento?: Mov | null }) | null
  brasil?: (Tempo & { movimento?: Mov | null }) | null
  mais_rapidas?: Tempo[]; estados_ranking?: Tempo[]
  serie?: { quadrimestre: string; rotulo: string; cidade_h?: number | null; estado_h?: number | null; brasil_h?: number | null }[]
  aviso?: string | null; link?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const LINK = 'https://www.gov.br/empresas-e-negocios/pt-br/mapa-de-empresas'
const ENVIO = {
  pasta: 'boletins_mapa_empresas', quadro: 'abertura', link: LINK, foraTxt: '',
  pedir: 'O site do Mapa de Empresas não deixa robô baixar. A cada quadrimestre, baixe o boletim no site e envie o PDF aqui: o robô lê sozinho e o número vale para todos.',
  baixar: '1. Baixar o boletim no site do Mapa de Empresas', errado: 'Envie o PDF do boletim do Mapa de Empresas.',
}
const n = (v?: number | null) => (v == null ? '-' : numBR(v))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
/** 37 → "1 dia e 13 horas" */
export function tempoTexto(h?: number | null) {
  if (h == null) return '-'
  if (h < 1) return `${Math.round(h * 60)} minutos`
  const d = Math.floor(h / 24), r = Math.round(h - d * 24)
  const hs = r ? `${r} hora${r > 1 ? 's' : ''}` : ''
  if (!d) return hs
  return `${d} dia${d > 1 ? 's' : ''}${hs ? ` e ${hs}` : ''}`
}
function Variacao({ v }: { v?: number | null }) {
  if (v == null) return null
  return <small className={`dp-var ${v <= 0 ? 'bom' : 'ruim'}`}> {v > 0 ? '+' : ''}{numBR(v, { maximumFractionDigits: 1 })}% no quadrimestre</small>
}

export function statusTempoAbertura(d: TempoAberturaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return 'aguardando o boletim'
  const t = d.cidade ?? d.estado
  return `${tempoTexto(t.total_h)} para abrir empresa`
}

export function PainelTempoAbertura({ d }: { d: TempoAberturaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Tempo para abrir empresa</b><small>Mapa de Empresas</small></div>
        <p className="dica">Os números aparecem aqui depois que o primeiro boletim for enviado.</p>
        <EnviarBoletim siteFora={false} envio={ENVIO} />
      </section>
    )
  }
  const principal = d.cidade ?? d.estado
  const quem = d.cidade ? `${d.cidade.posicao ?? '-'}ª de ${d.cidade.capitais ?? 27} capitais` : `${d.estado.posicao ?? '-'}º de ${d.estado.estados ?? 27} estados`
  const ranking = d.estados_ranking ?? []
  const maior = Math.max(1, ...ranking.map((e) => e.total_h ?? 0))
  const mov = d.estado.movimento
  const serie = d.serie ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Tempo para abrir empresa</b><small>{d.rotulo} · boletim do Mapa de Empresas</small></div>
      <div className="dp-kpis">
        <div><b>{tempoTexto(principal.total_h)}</b><small>{d.cidade ? d.cidade.nome : d.estado.nome}: {quem}<Variacao v={principal.variacao_pct} /></small></div>
        {d.cidade && <div><b>{tempoTexto(d.estado.total_h)}</b><small>{d.estado.nome}: {d.estado.posicao ?? '-'}º de {d.estado.estados ?? 27} estados</small></div>}
        <div><b>{tempoTexto(d.brasil?.total_h)}</b><small>média do Brasil</small></div>
        <div><b>{tempoTexto(principal.viabilidade_h)} + {tempoTexto(principal.registro_h)}</b><small>viabilidade (prefeitura) + registro (Junta Comercial)</small></div>
      </div>
      {d.aviso && <p className="dica">{d.aviso}{d.capital_do_estado ? ` A capital, ${d.capital_do_estado.nome}, leva ${tempoTexto(d.capital_do_estado.total_h)}.` : ''}</p>}
      {mov && <>
        <p className="dp-sec">EMPRESAS NO ESTADO NO QUADRIMESTRE</p>
        <div className="dp-kpis">
          <div><b>{n(mov.abertas)}</b><small>abertas</small></div>
          <div><b>{n(mov.fechadas)}</b><small>fechadas</small></div>
          <div><b className={`dp-var ${(mov.saldo ?? 0) >= 0 ? 'bom' : 'ruim'}`}>{(mov.saldo ?? 0) >= 0 ? '+' : ''}{n(mov.saldo)}</b><small>saldo</small></div>
          <div><b>{n(mov.ativas)}</b><small>ativas</small></div>
        </div>
      </>}
      {serie.length > 1 && <>
        <p className="dp-sec">BOLETIM A BOLETIM</p>
        <table className="tabela">
          <tbody>
            {serie.map((s) => <tr key={s.quadrimestre}><td>{s.rotulo}</td>{d.cidade && <td>{tempoTexto(s.cidade_h)} na cidade</td>}<td>{tempoTexto(s.estado_h)} no estado</td><td>{tempoTexto(s.brasil_h)} no Brasil</td></tr>)}
          </tbody>
        </table>
      </>}
      {(d.mais_rapidas ?? []).length > 0 && <>
        <p className="dp-sec">CAPITAIS MAIS RÁPIDAS</p>
        <table className="tabela">
          <tbody>
            {(d.mais_rapidas ?? []).map((c) => <tr key={`${c.nome}${c.uf}`}><td>{c.posicao ?? ''}ª</td><td>{c.nome}/{c.uf}</td><td>{tempoTexto(c.total_h)}</td></tr>)}
          </tbody>
        </table>
      </>}
      {ranking.length > 0 && <>
        <p className="dp-sec">ESTADOS, DO MAIS RÁPIDO AO MAIS LENTO</p>
        {ranking.map((e) => (
          <div key={e.uf} className="dp-linha">
            <div className="dp-t"><span>{e.nome}{e.uf === d.estado?.uf ? ' (este estado)' : ''}</span><b>{tempoTexto(e.total_h)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((e.total_h ?? 0) / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      <EnviarBoletim siteFora={false} envio={ENVIO} />
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Mapa de Empresas'} · boletim quadrimestral</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
