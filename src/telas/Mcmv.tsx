import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Minha Casa, Minha Vida (mapa da gestão, Habitação, 20/12): bases abertas do Ministério das Cidades
 * (functions/mcmv.js). Lê instituicoes_extensoes/{inst}/indicadores/mcmv.
 */
type Obra = { nome: string; cidade: string; modalidade: string; ano: number | null; uh: number; entregues: number; valor: number; desembolsado: number; termino: string | null; anos: number | null }
export type McmvDados = {
  base_de?: string; empreendimentos: number; contratadas: number; entregues: number; em_obra: number; distratadas: number; valor_contratado: number; desembolsado: number
  desde_2023: number; desde_2023_uh: number; nao_concluidos: number; atrasados_4_anos: number; andamento?: Obra[]; modalidades?: { nome: string; uh: number; entregues: number }[]
  cidades?: { nome: string; uh: number; entregues: number; em_obra: number }[]; financiadas_fgts?: { ano: number; uh: number; valor: number; subsidio: number }[]
  link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusMcmv(d: McmvDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.contratadas == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.entregues)} moradias entregues`
}

export function PainelMcmv({ d }: { d: McmvDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || d.contratadas == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Minha Casa, Minha Vida</b><small>Ministério das Cidades</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const obras = d.andamento ?? []
  const verObras = todas ? obras : obras.slice(0, 10)
  const cidades = d.cidades ?? []
  const maiorCid = Math.max(1, ...cidades.map((c) => c.uh))
  const fgts = d.financiadas_fgts ?? []
  const maiorFgts = Math.max(1, ...fgts.map((f) => f.uh))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Minha Casa, Minha Vida</b><small>moradias subsidiadas desde 2009{d.base_de ? `, base de ${d.base_de}` : ''}</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.contratadas)}</b><small>moradias contratadas em {n(d.empreendimentos)} empreendimentos</small></div>
        <div><b>{n(d.entregues)}</b><small>entregues ({d.contratadas ? numBR((d.entregues / d.contratadas) * 100, { maximumFractionDigits: 0 }) : 0}%)</small></div>
        <div><b>{n(d.em_obra)}</b><small>ainda por entregar, em {n(d.nao_concluidos)} empreendimentos</small></div>
        <div className={d.atrasados_4_anos ? 'ruim' : undefined}><b>{n(d.atrasados_4_anos)}</b><small>não concluídos contratados há 4 anos ou mais</small></div>
      </div>
      <ul className="dica">
        <li>Valor contratado: <b>{reais(d.valor_contratado)}</b>, já pago: <b>{reais(d.desembolsado)}</b></li>
        <li>Contratados de 2023 para cá (novo Minha Casa, Minha Vida): <b>{n(d.desde_2023)}</b> empreendimentos, <b>{n(d.desde_2023_uh)}</b> moradias</li>
        {d.distratadas > 0 && <li>Moradias canceladas (distratadas): <b>{n(d.distratadas)}</b></li>}
      </ul>
      {(d.modalidades ?? []).length > 0 && <>
        <p className="dp-sec">POR MODALIDADE</p>
        <ul className="dica">{(d.modalidades ?? []).map((m) => <li key={m.nome}>{m.nome}: <b>{n(m.uh)}</b> contratadas, {n(m.entregues)} entregues</li>)}</ul>
      </>}
      {obras.length > 0 && <>
        <p className="dp-sec">EMPREENDIMENTOS NÃO CONCLUÍDOS (DO MAIS ANTIGO)</p>
        <table className="tabela">
          <thead><tr><th>Empreendimento</th>{cidades.length > 0 && <th>Cidade</th>}<th>Contrato</th><th>Moradias</th><th>Entregues</th><th>Já pago</th></tr></thead>
          <tbody>{verObras.map((o, i) => (
            <tr key={`${o.nome}-${i}`}><td>{o.nome}</td>{cidades.length > 0 && <td>{o.cidade}</td>}<td>{o.ano ?? '-'}</td><td>{n(o.uh)}</td><td>{n(o.entregues)}</td><td>{reais(o.desembolsado)}</td></tr>
          ))}</tbody>
        </table>
        {obras.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver os ${obras.length}`}</button>}
      </>}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES COM MAIS MORADIAS</p>
        {cidades.map((c) => (
          <div key={c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{n(c.uh)}{c.em_obra ? <small> ({n(c.em_obra)} por entregar)</small> : null}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.uh / maiorCid) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {fgts.length > 0 && <>
        <p className="dp-sec">CASAS FINANCIADAS COM FGTS, POR ANO</p>
        {fgts.map((f) => (
          <div key={f.ano} className="dp-linha">
            <div className="dp-t"><span>{f.ano}</span><b>{n(f.uh)}<small> · {reais(f.valor)}</small></b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (f.uh / maiorFgts) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {d.link && <p className="dica"><a href={d.link} target="_blank" rel="noreferrer">Abrir as bases do Ministério das Cidades</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério das Cidades'} · a cada 3 meses</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
