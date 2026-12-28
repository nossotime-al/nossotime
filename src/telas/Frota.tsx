import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Frota de veículos (mapa da gestão, Mobilidade, 20/12): planilha mensal da Senatran lida pelo robô de arquivos
 * (functions/frota.js). Prefeitura: a cidade. Governo: o estado e as cidades. Lê instituicoes_extensoes/{inst}/indicadores/frota_veiculos.
 */
export type FrotaDados = {
  total: number; mes: string; grupos: { carros: number; motos: number; onibus: number; caminhoes: number }; pct_motos: number | null; por_mil_habitantes: number | null
  ano_anterior?: { total: number; cresceu: number; pct: number } | null; cidades?: { nome: string; total: number; motos: number }[]
  url?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const doGov = (u?: string) => !!u && /^https:\/\/www\.gov\.br\/transportes\//.test(u)

export function statusFrota(d: FrotaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.total) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.total)} veículos · ${d.mes}`
}

export function PainelFrota({ d }: { d: FrotaDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || !d.total) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Frota de veículos</b><small>Senatran, planilha de cada mês</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const g = d.grupos
  const cidades = d.cidades ?? []
  const vis = todas ? cidades : cidades.slice(0, 10)
  const maior = Math.max(1, ...cidades.map((c) => c.total))
  const tipos: [string, number][] = [['Carros, caminhonetes e utilitários', g.carros], ['Motos', g.motos], ['Ônibus e micro-ônibus', g.onibus], ['Caminhões e reboques', g.caminhoes]]
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Frota de veículos: {d.mes}</b><small>veículos com placa, pela cidade do dono</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.total)}</b><small>veículos</small></div>
        {d.ano_anterior && <div><b>{d.ano_anterior.pct > 0 ? '+' : ''}{um(d.ano_anterior.pct)}%</b><small>em um ano ({d.ano_anterior.cresceu > 0 ? '+' : ''}{n(d.ano_anterior.cresceu)} veículos)</small></div>}
        <div><b>{um(d.pct_motos)}%</b><small>são motos ({n(g.motos)})</small></div>
        {d.por_mil_habitantes != null && <div><b>{n(d.por_mil_habitantes)}</b><small>veículos para cada mil moradores</small></div>}
      </div>
      <p className="dp-sec">POR TIPO</p>
      {tipos.map(([nome, v]) => (
        <div key={nome} className="dp-linha">
          <div className="dp-t"><span>{nome}</span><b>{n(v)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (v / d.total) * 100)}%` }} /></div>
        </div>
      ))}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES (MAIOR FROTA PRIMEIRO)</p>
        {vis.map((c) => (
          <div key={c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{n(c.total)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.total / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(c.motos)} motos ({um(c.total ? (c.motos / c.total) * 100 : null)}%)</small>
          </div>
        ))}
        {cidades.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${n(cidades.length)} cidades`}</button>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {doGov(d.url) && <p className="dica"><a href={d.url} target="_blank" rel="noopener noreferrer">Baixar a planilha da Senatran</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Senatran'} · confere toda semana se saiu mês novo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
