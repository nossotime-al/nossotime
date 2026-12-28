import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Preços agrícolas e cana (mapa da gestão, Agricultura, 20/12): arquivos abertos da Conab (functions/conab.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/conab_agro.
 */
type Preco = { produto: string; classificacao: string; nivel: string; mes: number; valor: number; var_mes: number | null; base: number | null; var_base: number | null }
type Safra = { safra: string; area_mil_ha: number | null; cana_mil_t: number | null; acucar_mil_t: number | null; etanol_mil_l: number | null; atr_kg_t?: number | null }
export type ConabDados = {
  precos?: { ultimo_mes: number | null; varejo?: Preco[]; produtor?: Preco[]; atacado?: Preco[] }
  cana?: { serie?: Safra[]; levantamento?: (Safra & { numero: number }) | null }
  uf?: string; aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : `R$ ${numBR(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const mi = (v?: number | null, d = 1) => (v == null ? '-' : numBR(v, { minimumFractionDigits: d, maximumFractionDigits: d }))
const mes = (m?: number | null) => (m ? `${String(m % 100).padStart(2, '0')}/${Math.floor(m / 100)}` : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusConab(d: ConabDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.precos) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `preços de ${mes(d.precos.ultimo_mes)}`
}

function Tabela({ titulo, l }: { titulo: string; l: Preco[] }) {
  if (!l.length) return null
  return <>
    <p className="dp-sec">{titulo}</p>
    <table className="tabela">
      <tbody>
        {l.map((p) => (
          <tr key={`${p.produto}-${p.classificacao}`}>
            <td>{p.produto}{p.classificacao ? ` (${p.classificacao})` : ''}</td>
            <td>{reais(p.valor)}</td>
            <td>{p.var_mes != null && <b className={`dp-var ${p.var_mes > 0 ? 'ruim' : 'bom'}`}>{um(p.var_mes)} no mês</b>}</td>
            <td>{p.var_base != null && <span>{um(p.var_base)} desde {mes(p.base)}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
}

export function PainelConab({ d }: { d: ConabDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.precos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Preços agrícolas e cana</b><small>Conab</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const p = d.precos
  const varejo = p.varejo ?? []
  const subiram = varejo.filter((x) => (x.var_base ?? 0) > 0).length
  const serie = d.cana?.serie ?? []
  const lev = d.cana?.levantamento
  const maior = Math.max(1, ...serie.map((s) => s.cana_mil_t ?? 0))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Preços agrícolas e cana</b><small>Conab, preços de {mes(p.ultimo_mes)}</small></div>
      <div className="dp-kpis">
        <div><b>{varejo.length}</b><small>produtos com preço no varejo</small></div>
        {varejo.length > 0 && <div><b>{subiram} de {varejo.length}</b><small>ficaram mais caros no período</small></div>}
        {lev && <div><b>{mi(lev.cana_mil_t ? lev.cana_mil_t / 1000 : null)} mi t</b><small>de cana previstas na safra {lev.safra} em {d.uf} ({lev.numero}º levantamento)</small></div>}
        {lev && <div><b>{mi(lev.acucar_mil_t ? lev.acucar_mil_t / 1000 : null, 2)} mi t</b><small>de açúcar e {mi(lev.etanol_mil_l ? lev.etanol_mil_l / 1e6 : null, 2)} bi de litros de etanol</small></div>}
      </div>
      <Tabela titulo="VAREJO (O QUE A POPULAÇÃO PAGA)" l={varejo} />
      <Tabela titulo="O QUE O PRODUTOR RECEBE" l={p.produtor ?? []} />
      <Tabela titulo="ATACADO" l={p.atacado ?? []} />
      {serie.length > 1 && <>
        <p className="dp-sec">CANA-DE-AÇÚCAR EM {d.uf} POR SAFRA (MIL TONELADAS)</p>
        {serie.map((s) => (
          <div key={s.safra} className="dp-linha">
            <div className="dp-t"><span>{s.safra}: {mi(s.area_mil_ha)} mil ha, açúcar {mi(s.acucar_mil_t)} mil t</span><b>{mi(s.cana_mil_t, 0)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((s.cana_mil_t ?? 0) / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      <p className="dica">Preços em reais por quilo (ou pela unidade que a Conab pesquisa, como ovos e frutas). A última safra é previsão e muda a cada levantamento.</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Conab'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
