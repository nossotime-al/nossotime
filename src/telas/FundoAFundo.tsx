import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Fundo a fundo (mapa da gestão, Dinheiro que chega, 20/12): planos de ação do Transferegov por programa
 * (functions/fundo-a-fundo.js). Lê instituicoes_extensoes/{inst}/indicadores/fundo_a_fundo.
 */
type Programa = { programa: string; ano: number | null; orgao: string; planos: number; valor: number; ativos: number; saldo_conta: number | null }
type Plano = { codigo: string; programa: string; quem: string; situacao: string; fim: string; valor: number; saldo_conta: number | null; objetivo: string }
export type FundoDados = {
  planos: number; ativos: number; valor: number; valor_ativos: number; saldo_conta: number | null
  situacoes?: { nome: string; n: number }[]; programas?: Programa[]; em_vigencia?: Plano[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const reais = (v?: number | null) => {
  const x = v ?? 0
  if (x >= 1e9) return `R$ ${um(x / 1e9)} bi`
  if (x >= 1e6) return `R$ ${um(x / 1e6)} mi`
  return `R$ ${numBR(Math.round(x / 1000), undefined, '0')} mil`
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const data = (s?: string) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '-')

export function statusFundo(d: FundoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.planos == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${d.ativos} planos em vigência · ${reais(d.valor_ativos)}`
}

export function PainelFundo({ d }: { d: FundoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.planos == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Fundo a fundo</b><small>Transferegov</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const progs = d.programas ?? []
  const maior = Math.max(1, ...progs.map((p) => p.valor))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Fundo a fundo por programa</b><small>dinheiro federal direto no fundo da área</small></div>
      <div className="dp-kpis">
        <div><b>{d.ativos}</b><small>planos em vigência ({reais(d.valor_ativos)})</small></div>
        <div><b>{d.planos}</b><small>planos desde 2020 ({reais(d.valor)})</small></div>
        <div><b>{d.saldo_conta == null ? 'sem informação' : reais(d.saldo_conta)}</b><small>saldo em conta dos planos em vigência</small></div>
      </div>
      {!!d.situacoes?.length && <p className="dica">Situação dos planos: {d.situacoes.map((s) => `${s.nome} ${s.n}`).join(' · ')}.</p>}
      <p className="dp-sec">POR PROGRAMA</p>
      {progs.map((p, i) => (
        <div key={i} className="dp-linha">
          <div className="dp-t"><span>{p.programa}{p.orgao ? ` (${p.orgao})` : ''}</span><b>{reais(p.valor)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (p.valor / maior) * 100)}%` }} /></div>
          <small className="dp-doenca-r">{p.planos} plano(s){p.ativos ? ` · ${p.ativos} em vigência` : ' · encerrado'}{p.saldo_conta != null ? ` · saldo ${reais(p.saldo_conta)}` : ''}</small>
        </div>
      ))}
      {!!d.em_vigencia?.length && <>
        <p className="dp-sec">PLANOS EM VIGÊNCIA</p>
        {d.em_vigencia.map((p) => (
          <div key={p.codigo} className="dp-linha">
            <div className="dp-t"><span>{p.quem}: {p.programa}</span><b>{reais(p.valor)}</b></div>
            <small className="dp-doenca-r">{p.situacao} · vale até {data(p.fim)}{p.objetivo ? ` · ${p.objetivo}` : ''}</small>
          </div>
        ))}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Transferegov'} · atualiza nos dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
