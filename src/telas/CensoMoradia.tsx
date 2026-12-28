import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Censo 2022 (mapa da gestão, Habitação e Saneamento, 20/12): favelas e comunidades urbanas; água, esgoto e lixo das casas
 * (functions/censo-moradia.js). Lê instituicoes_extensoes/{inst}/indicadores/censo_favelas e censo_saneamento.
 */
export type FavelasDados = {
  pessoas: number; favelas: number; populacao: number | null; pct: number | null; local?: string
  cidades_com_favela?: number; cidades?: { codigo: string; nome: string; pessoas: number; favelas: number | null }[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
type San = { agua_rede?: number; esgoto_rede?: number; esgoto_fossa_septica?: number; esgoto_ruim?: number; sem_banheiro?: number; lixo_coletado?: number; lixo_queimado?: number; lixo_jogado?: number }
export type SaneamentoDados = San & { local?: string; cidades?: (San & { codigo: string; nome: string })[]; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string }

const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const Vazio = ({ tit, d }: { tit: string; d: { erro?: string } | null }) => (
  <section className="bloco dp-card dp-pagina">
    <div className="dp-tit"><b>{tit}</b><small>IBGE, Censo 2022</small></div>
    <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
  </section>
)
const Rodape = ({ d }: { d: { coletado_em?: number; fonte?: string } }) => (
  <>
    <Referente d={d as unknown as Record<string, unknown>} />
    <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE · Censo 2022'} · o próximo Censo é em 2030</span></p>
    <Desatualizado d={d} />
  </>
)

export function statusFavelas(d: FavelasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.pessoas == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.pessoas ? `${n(d.pessoas)} pessoas (${um(d.pct)}%)` : 'nenhuma favela no Censo'
}
export function PainelFavelas({ d }: { d: FavelasDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || d.pessoas == null) return <Vazio tit="Favelas e comunidades urbanas" d={d} />
  const cidades = d.cidades ?? []
  const vis = todas ? cidades : cidades.slice(0, 10)
  const maior = Math.max(1, ...cidades.map((c) => c.pessoas))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Favelas e comunidades urbanas</b><small>Censo 2022</small></div>
      <div className="dp-kpis">
        <div className={(d.pct ?? 0) >= 10 ? 'ruim' : undefined}><b>{n(d.pessoas)}</b><small>pessoas moram em favelas e comunidades{d.pct != null ? ` (${um(d.pct)}% da população)` : ''}</small></div>
        <div><b>{n(d.favelas)}</b><small>favelas e comunidades urbanas</small></div>
        {d.local === 'estado' && <div><b>{n(d.cidades_com_favela)}</b><small>cidades com favela</small></div>}
      </div>
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES (MAIS PESSOAS PRIMEIRO)</p>
        {vis.map((c) => (
          <div key={c.codigo} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{n(c.pessoas)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.pessoas / maior) * 100)}%` }} /></div>
            {c.favelas ? <small className="dp-doenca-r">{n(c.favelas)} favelas e comunidades</small> : null}
          </div>
        ))}
        {cidades.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${n(cidades.length)} cidades`}</button>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Rodape d={d} />
    </section>
  )
}

export function statusSaneamento(d: SaneamentoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.esgoto_rede == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${um(d.esgoto_rede)}% com esgoto na rede`
}
export function PainelSaneamento({ d }: { d: SaneamentoDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || d.esgoto_rede == null) return <Vazio tit="Água, esgoto e lixo nas casas" d={d} />
  const cidades = d.cidades ?? []
  const vis = todas ? cidades : cidades.slice(0, 10)
  const linhas: [string, number | undefined, boolean][] = [
    ['Água da rede geral (usada como principal)', d.agua_rede, false], ['Esgoto na rede geral ou pluvial', d.esgoto_rede, false], ['Fossa séptica (sem ligação à rede)', d.esgoto_fossa_septica, false],
    ['Esgoto em fossa rudimentar, vala, rio ou mar', d.esgoto_ruim, true], ['Casas sem banheiro', d.sem_banheiro, true],
    ['Lixo coletado', d.lixo_coletado, false], ['Lixo queimado', d.lixo_queimado, true], ['Lixo jogado em terreno ou encosta', d.lixo_jogado, true]]
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Água, esgoto e lixo nas casas</b><small>Censo 2022, em % das casas ocupadas</small></div>
      <div className="dp-kpis">
        <div className={(d.esgoto_rede ?? 0) < 50 ? 'ruim' : undefined}><b>{um(d.esgoto_rede)}%</b><small>com esgoto na rede</small></div>
        <div className={(d.esgoto_ruim ?? 0) > 20 ? 'ruim' : undefined}><b>{um(d.esgoto_ruim)}%</b><small>com esgoto em fossa rudimentar, vala, rio ou mar</small></div>
        <div><b>{um(d.agua_rede)}%</b><small>com água da rede geral</small></div>
        <div><b>{um(d.lixo_coletado)}%</b><small>com lixo coletado</small></div>
      </div>
      <p className="dp-sec">COMO ESTÃO AS CASAS</p>
      {linhas.map(([nome, v, ruim]) => (
        <div key={nome} className={'dp-linha' + (ruim && (v ?? 0) > 10 ? ' ruim' : '')}>
          <div className="dp-t"><span>{nome}</span><b>{um(v)}%</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, v ?? 0)}%` }} /></div>
        </div>
      ))}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES (MENOS ESGOTO NA REDE PRIMEIRO)</p>
        {vis.map((c) => (
          <div key={c.codigo} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{um(c.esgoto_rede)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, c.esgoto_rede ?? 0)}%` }} /></div>
            <small className="dp-doenca-r">água da rede {um(c.agua_rede)}% · lixo coletado {um(c.lixo_coletado)}% · sem banheiro {um(c.sem_banheiro)}%</small>
          </div>
        ))}
        {cidades.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${n(cidades.length)} cidades`}</button>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Rodape d={d} />
    </section>
  )
}

/* Moradia precária (20/12): paredes, cortiço/degradada, muita gente por quarto, aluguel e cedidos (Censo 2022). */
type Prec = { domicilios: number; paredes_ruins: number; paredes_ruins_pct: number; cortico_degradado: number; cortico_degradado_pct: number; adensado: number; adensado_pct: number; alugados: number; alugados_pct: number; cedidos: number; cedidos_pct: number }
export type PrecariosDados = Prec & { local?: string; moradores_improvisados?: number | null; cidades?: (Prec & { codigo: string; nome: string })[]; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string }

export function statusPrecarios(d: PrecariosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.domicilios == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.adensado)} casas com muita gente por quarto`
}
export function PainelPrecarios({ d }: { d: PrecariosDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || d.domicilios == null) return <Vazio tit="Moradia precária" d={d} />
  const cidades = d.cidades ?? []
  const vis = todas ? cidades : cidades.slice(0, 10)
  const maior = Math.max(1, ...cidades.map((c) => c.adensado_pct))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Moradia precária</b><small>Censo 2022, {n(d.domicilios)} casas ocupadas</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.adensado)}</b><small>casas com mais de 3 pessoas por quarto ({um(d.adensado_pct)}%)</small></div>
        <div><b>{n(d.paredes_ruins)}</b><small>casas com paredes precárias ({um(d.paredes_ruins_pct)}%)</small></div>
        <div><b>{n(d.cortico_degradado)}</b><small>em cortiço ou prédio degradado ({um(d.cortico_degradado_pct)}%)</small></div>
      </div>
      <div className="dp-kpis">
        <div><b>{um(d.alugados_pct)}%</b><small>das casas são alugadas ({n(d.alugados)})</small></div>
        <div><b>{um(d.cedidos_pct)}%</b><small>moram em casa cedida ou emprestada ({n(d.cedidos)})</small></div>
        {d.moradores_improvisados != null && <div><b>{n(d.moradores_improvisados)}</b><small>pessoas em moradia improvisada (barraca, rua, veículo)</small></div>}
      </div>
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES (MAIS GENTE POR QUARTO PRIMEIRO)</p>
        {vis.map((c) => (
          <div key={c.codigo} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{um(c.adensado_pct)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.adensado_pct / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(c.adensado)} casas · paredes precárias {um(c.paredes_ruins_pct)}% · alugadas {um(c.alugados_pct)}%</small>
          </div>
        ))}
        {cidades.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${n(cidades.length)} cidades`}</button>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Rodape d={d} />
    </section>
  )
}
