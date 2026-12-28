import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Turismo (mapa da gestão, Economia e população, 20/12): prestadores no Cadastur, dados abertos do Ministério do
 * Turismo (functions/cadastur.js). Lê instituicoes_extensoes/{inst}/indicadores/cadastur.
 */
type Atividade = { id: string; nome: string; total: number; anterior: number | null; brasil: number; periodo: string }
export type CadasturDados = {
  total: number; total_anterior: number | null; comparavel: number | null; variacao: number | null; atividades?: Atividade[]
  hospedagem?: { estabelecimentos: number; quartos: number; leitos: number; tipos?: { nome: string; total: number }[]; leitos_estado: number } | null
  cidades?: { nome: string; total: number }[]; posicao_no_estado: number | null; cidades_no_estado: number
  ano: number; trimestre: number; aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v?: number | null) => (v == null ? '-' : numBR(v, { maximumFractionDigits: 0 }))
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusCadastur(d: CadasturDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${int(d.total)} cadastrados`
}

export function PainelCadastur({ d }: { d: CadasturDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Turismo: prestadores cadastrados</b><small>Cadastur, Ministério do Turismo</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const ativ = (d.atividades ?? []).filter((a) => a.total > 0)
  const maior = Math.max(1, ...ativ.map((a) => a.total))
  const cidades = d.cidades ?? []
  const maiorCid = Math.max(1, ...cidades.map((c) => c.total))
  const h = d.hospedagem
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Turismo: prestadores cadastrados</b><small>Cadastur, {d.periodo_rotulo}</small></div>
      <div className="dp-kpis">
        <div><b>{int(d.total)}</b><small>cadastrados no Cadastur</small></div>
        {d.variacao != null && <div><b className={`dp-var ${d.variacao >= 0 ? 'bom' : 'ruim'}`}>{um(d.variacao)}</b><small>contra o mesmo trimestre do ano anterior ({int(d.total_anterior)})</small></div>}
        {h && <div><b>{int(h.leitos)}</b><small>leitos em {int(h.estabelecimentos)} hotéis e pousadas ({int(h.quartos)} quartos)</small></div>}
        {d.posicao_no_estado != null && <div><b>{d.posicao_no_estado}º</b><small>de {d.cidades_no_estado} cidades do estado com cadastro</small></div>}
      </div>
      <p className="dp-sec">POR ATIVIDADE</p>
      {ativ.map((a) => (
        <div key={a.id} className="dp-linha">
          <div className="dp-t"><span>{a.nome}{a.anterior != null && a.anterior !== a.total ? ` (${a.total > a.anterior ? '+' : ''}${int(a.total - a.anterior)} em 1 ano)` : ''}</span><b>{int(a.total)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (a.total / maior) * 100)}%` }} /></div>
        </div>
      ))}
      {h && (h.tipos ?? []).length > 0 && <>
        <p className="dp-sec">HOSPEDAGEM POR TIPO</p>
        <ul className="dica">{(h.tipos ?? []).map((t) => <li key={t.nome}>{t.nome}: <b>{int(t.total)}</b></li>)}</ul>
      </>}
      {cidades.length > 1 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS CADASTRADOS</p>
        <VerTodos lista={cidades} primeiros={10} nome="cidades" art="a">{(vis) => vis.map((c) => (
          <div key={c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{int(c.total)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.total / maiorCid) * 100)}%` }} /></div>
          </div>
        ))}</VerTodos>
      </>}
      <p className="dica">O cadastro é obrigatório para hotéis, agências, guias, transportadoras, organizadores de eventos, parques e acampamentos; para restaurantes e outros é opcional. Quem não se cadastrou não aparece.</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Cadastur'} · a cada trimestre</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
