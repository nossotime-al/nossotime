import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Guarda municipal e estrutura de segurança (mapa da gestão, Segurança, 20/12). IBGE MUNIC (functions/guarda-municipal.js).
 * Prefeitura: a cidade. Governo: as cidades do estado. Lê instituicoes_extensoes/{inst}/indicadores/guarda_municipal.
 */
type CidadeG = { codigo: string; nome: string; efetivo: number | null; ano_criacao: number | null; armas: string | null; plano: boolean }
export type GuardaDados = {
  guarda?: boolean; efetivo?: number | null; efetivo_homens?: number | null; efetivo_mulheres?: number | null; ano_criacao?: number | null; guardas_10mil?: number | null
  armas?: string | null; registro?: string | null; plano_carreira?: boolean; salario?: string | null; corregedoria?: boolean; ouvidoria?: boolean
  atividades?: string[]; capacitacao?: string[]; delegacias?: string[]; orgao?: string | null
  conselho?: boolean; conselho_situacao?: string | null; conselho_comunitario?: boolean; fundo?: boolean; plano?: boolean
  cidades_total?: number; com_guarda?: number; efetivo_total?: number; com_plano?: number; com_conselho?: number; com_fundo?: number; com_delegacia_mulher?: number; lista?: CidadeG[]
  local?: string; edicao?: number; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const sn = (b?: boolean) => (b ? 'Sim' : 'Não')

export function statusGuarda(d: GuardaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.edicao) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (d.local === 'estado') return `${n(d.com_guarda)} de ${n(d.cidades_total)} cidades com guarda`
  return d.guarda ? `${n(d.efetivo)} guardas municipais` : 'a cidade não tem guarda'
}

export function PainelGuarda({ d }: { d: GuardaDados | null | undefined }) {
  const [todas, setTodas] = useState(false)
  if (d === undefined) return null
  if (!d || !d.edicao) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Guarda municipal e estrutura de segurança</b><small>IBGE, Perfil dos Municípios (MUNIC)</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const rodape = (
    <>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE · MUNIC'} · pesquisa do IBGE feita a cada ano ou dois</span></p>
      <Desatualizado d={d} />
    </>
  )
  if (d.local === 'estado') {
    const lista = d.lista ?? []
    const vis = todas ? lista : lista.slice(0, 10)
    const maior = Math.max(1, ...lista.map((c) => c.efetivo ?? 0))
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Guardas municipais das cidades do estado</b><small>o que cada prefeitura informou ao IBGE</small></div>
        <div className="dp-kpis">
          <div><b>{n(d.com_guarda)} de {n(d.cidades_total)}</b><small>cidades com guarda municipal</small></div>
          <div><b>{n(d.efetivo_total)}</b><small>guardas municipais somados</small></div>
          <div className={(d.com_plano ?? 0) < (d.cidades_total ?? 0) / 2 ? 'ruim' : undefined}><b>{n(d.com_plano)}</b><small>cidades com plano municipal de segurança</small></div>
          <div><b>{n(d.com_conselho)}</b><small>cidades com conselho municipal de segurança</small></div>
        </div>
        <p className="dica">{n(d.com_fundo)} cidades têm fundo municipal de segurança e {n(d.com_delegacia_mulher)} têm delegacia da mulher.</p>
        {lista.length > 0 && <>
          <p className="dp-sec">CIDADES COM GUARDA (MAIOR EFETIVO PRIMEIRO)</p>
          {vis.map((c) => (
            <div key={c.codigo} className="dp-linha">
              <div className="dp-t"><span>{c.nome}</span><b>{n(c.efetivo)}</b></div>
              <div className="dp-trilho"><i style={{ width: `${Math.max(2, ((c.efetivo ?? 0) / maior) * 100)}%` }} /></div>
              <small className="dp-doenca-r">{c.ano_criacao ? `criada em ${c.ano_criacao}` : 'ano de criação não informado'}{c.armas ? ` · ${c.armas.toLowerCase()}` : ''} · plano de segurança: {sn(c.plano).toLowerCase()}</small>
            </div>
          ))}
          {lista.length > 10 && <button className="dp-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${n(lista.length)} cidades`}</button>}
        </>}
        {rodape}
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Guarda municipal e estrutura de segurança da cidade</b><small>o que a prefeitura informou ao IBGE</small></div>
      {d.guarda ? <div className="dp-kpis">
        <div><b>{n(d.efetivo)}</b><small>guardas ({n(d.efetivo_homens)} homens e {n(d.efetivo_mulheres)} mulheres)</small></div>
        <div><b>{um(d.guardas_10mil)}</b><small>guardas para cada 10 mil moradores</small></div>
        <div className={d.plano ? undefined : 'ruim'}><b>{sn(d.plano)}</b><small>plano municipal de segurança</small></div>
        <div className={d.conselho && !/nao foi instalado|não foi instalado/i.test(d.conselho_situacao ?? '') ? undefined : 'ruim'}><b>{sn(d.conselho)}</b><small>conselho municipal de segurança{d.conselho_situacao ? ` (${d.conselho_situacao.toLowerCase()})` : ''}</small></div>
      </div> : <p className="dica">A cidade não tem guarda municipal.</p>}
      <p className="dp-sec">COMO A SEGURANÇA DA CIDADE ESTÁ MONTADA</p>
      <div className="dp-linha"><div className="dp-t"><span>Órgão de segurança da prefeitura</span><b>{d.orgao ?? 'não tem'}</b></div></div>
      <div className="dp-linha"><div className="dp-t"><span>Fundo municipal de segurança</span><b>{sn(d.fundo)}</b></div></div>
      <div className="dp-linha"><div className="dp-t"><span>Conselho comunitário de segurança</span><b>{sn(d.conselho_comunitario)}</b></div></div>
      {d.guarda && <>
        {d.ano_criacao ? <div className="dp-linha"><div className="dp-t"><span>Guarda criada em</span><b>{d.ano_criacao}</b></div></div> : null}
        {d.armas && <div className="dp-linha"><div className="dp-t"><span>Armas</span><b>{d.armas}</b></div></div>}
        {d.registro && <div className="dp-linha"><div className="dp-t"><span>Registro das ocorrências</span><b>{d.registro}</b></div></div>}
        {d.salario && <div className="dp-linha"><div className="dp-t"><span>Salário inicial</span><b>{d.salario}</b></div></div>}
        <div className="dp-linha"><div className="dp-t"><span>Plano de carreira · corregedoria · ouvidoria</span><b>{sn(d.plano_carreira)} · {sn(d.corregedoria)} · {sn(d.ouvidoria)}</b></div></div>
        {d.atividades?.length ? <><p className="dp-sec">O QUE A GUARDA FAZ</p><p className="dica">{d.atividades.join(' · ')}</p></> : null}
        {d.capacitacao?.length ? <><p className="dp-sec">TEMAS DA CAPACITAÇÃO</p><p className="dica">{d.capacitacao.join(' · ')}</p></> : null}
      </>}
      {d.delegacias?.length ? <><p className="dp-sec">DELEGACIAS QUE EXISTEM NA CIDADE</p><p className="dica">{d.delegacias.join(' · ')}</p></> : null}
      {rodape}
    </section>
  )
}
