import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Cobertura do solo e desmatamento (mapa da gestão, Obras e cidade, 20/12): MapBiomas, Coleção 11
 * (functions/mapbiomas.js). Lê instituicoes_extensoes/{inst}/indicadores/mapbiomas.
 */
type Cobertura = {
  ano: number; primeiro_ano: number; area_ha: number; natural_ha: number; natural_pct: number | null; natural_inicio_ha: number
  urbano_ha: number; urbano_inicio_ha: number; agro_ha: number; classes?: { nome: string; ha: number; pct: number }[]
  serie?: { ano: number; natural: number; urbano: number; agro: number }[]
}
type AnoDesm = { ano: number; total: number; primaria: number; secundaria: number }
type Desmatamento = AnoDesm & { anterior: AnoDesm; serie?: AnoDesm[]; soma_10_anos: number; classes?: { nome: string; ha: number }[]; posicao?: number | null }
type Lugar = { cobertura: Cobertura | null; desmatamento: Desmatamento | null }
export type MapbiomasDados = {
  estado?: Lugar | null; cidade?: Lugar | null; cidades_desmatamento?: { codigo: string; nome: string; total: number }[]; cidades_estado?: number; aviso?: string
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const um = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 1 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

function Desm({ d, onde, total }: { d: Desmatamento; onde: string; total?: number }) {
  const caiu = d.total < d.anterior.total
  const max = Math.max(...(d.serie ?? []).map((s) => s.total), 1)
  return (
    <>
      <div className="dp-kpis">
        <div><b>{um(d.total)} ha</b><small>de vegetação nativa perdida {onde} em {d.ano}<small className={`dp-var ${caiu ? 'bom' : d.total > d.anterior.total ? 'ruim' : ''}`}> ({um(d.anterior.total)} ha em {d.anterior.ano})</small></small></div>
        <div><b>{um(d.primaria)} ha</b><small>em mata que nunca tinha sido derrubada (primária)</small></div>
        <div><b>{int(d.soma_10_anos)} ha</b><small>perdidos nos últimos 10 anos</small></div>
        {d.posicao && total ? <div><b>{d.posicao}ª</b><small>de {total} cidades do estado que mais desmataram em {d.ano}</small></div> : null}
      </div>
      {(d.serie ?? []).map((s) => (
        <div key={s.ano} className="dp-linha">
          <div className="dp-t"><span>{s.ano}</span><b>{um(s.total)} ha · primária {um(s.primaria)} · secundária {um(s.secundaria)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.total * 100) / max)}%` }} /></div>
        </div>
      ))}
    </>
  )
}

function Cob({ c, onde }: { c: Cobertura; onde: string }) {
  return (
    <>
      <div className="dp-kpis">
        <div><b>{um(c.natural_pct)}%</b><small>{onde} ainda com vegetação nativa em {c.ano} ({int(c.natural_ha)} ha; eram {int(c.natural_inicio_ha)} ha em {c.primeiro_ano})</small></div>
        <div><b>{int(c.urbano_ha)} ha</b><small>de área urbana (eram {int(c.urbano_inicio_ha)} ha em {c.primeiro_ano})</small></div>
        <div><b>{int(c.agro_ha)} ha</b><small>de agropecuária (pasto, cana, lavouras e mosaico)</small></div>
        <div><b>{int(c.area_ha)} ha</b><small>de área total</small></div>
      </div>
      <table className="tabela">
        <tbody>
          {(c.classes ?? []).map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{int(x.ha)} ha</td><td>{um(x.pct)}%</td></tr>)}
        </tbody>
      </table>
      <p className="dp-sec">COMO MUDOU (HECTARES)</p>
      <table className="tabela">
        <tbody>
          {(c.serie ?? []).map((s) => <tr key={s.ano}><td>{s.ano}</td><td>nativa {int(s.natural)}</td><td>urbana {int(s.urbano)}</td><td>agropecuária {int(s.agro)}</td></tr>)}
        </tbody>
      </table>
    </>
  )
}

export function statusMapbiomas(d: MapbiomasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  const l = d?.cidade ?? d?.estado
  if (!d || !l || (!l.cobertura && !l.desmatamento)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return l.desmatamento ? `${um(l.desmatamento.total)} ha desmatados em ${l.desmatamento.ano}` : `${um(l.cobertura?.natural_pct)}% com vegetação nativa`
}

export function PainelMapbiomas({ d }: { d: MapbiomasDados | null | undefined }) {
  if (d === undefined) return null
  const e = d?.estado, c = d?.cidade
  if (!d || !e || (!e.cobertura && !e.desmatamento)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Cobertura do solo e desmatamento</b><small>MapBiomas</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Cobertura do solo e desmatamento</b><small>mapas de satélite do MapBiomas, de 1985 até o último ano</small></div>
      {c?.desmatamento && <><p className="dp-sec">DESMATAMENTO NA CIDADE</p><Desm d={c.desmatamento} onde="na cidade" total={d.cidades_estado} /></>}
      {c?.cobertura && <><p className="dp-sec">O CHÃO DA CIDADE</p><Cob c={c.cobertura} onde="da cidade" /></>}
      {e.desmatamento && <><p className="dp-sec">DESMATAMENTO NO ESTADO</p><Desm d={e.desmatamento} onde="no estado" /></>}
      {(d.cidades_desmatamento ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES QUE MAIS DESMATARAM ({e.desmatamento?.ano})</p>
        <VerTodos lista={(d.cidades_desmatamento ?? [])} primeiros={10} nome="cidades" art="a">{(vis) => <table className="tabela">
          <tbody>
            {vis.map((x, i) => <tr key={x.codigo}><td>{i + 1}ª</td><td>{x.nome}</td><td>{um(x.total)} ha</td></tr>)}
          </tbody>
        </table>}</VerTodos>
      </>}
      {e.cobertura && <><p className="dp-sec">O CHÃO DO ESTADO</p><Cob c={e.cobertura} onde="do estado" /></>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'MapBiomas'} · anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
