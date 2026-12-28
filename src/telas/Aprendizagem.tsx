import { VerTodos } from '../lib/verTodos'
/*
 * Item 5 da varredura de dados públicos (dono aprovou em 16/12): aprendizagem e estrutura das escolas.
 *  - Criança Alfabetizada: % dos alunos do 2º ano alfabetizados, a meta da rede e o ano anterior (Governo: cada cidade).
 *  - SAEB: nota média por série e disciplina, ao lado da média do Brasil na mesma rede.
 *  - Estrutura das escolas (Censo Escolar): % das escolas da rede com cada recurso e as escolas sem o básico.
 * Lê indicadores/educacao_aprendizagem e indicadores/educacao_inep (campo infra). Só lê. Gabinete e Educação.
 */
import { useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Alf = { ano?: number; ano_anterior?: number | null; rede?: string; alfabetizados?: number | null; meta?: number | null; anterior?: number | null; avaliados?: number | null
  cidades?: { municipio: string; alfabetizados: number | null; meta: number | null; anterior: number | null }[]; abaixo_meta?: number; erro?: string }
type Saeb = { ano?: number; rede?: string; notas?: Record<string, number>; brasil?: Record<string, number> | null; erro?: string }
export type AprendizagemDados = { alfabetizacao?: Alf | null; saeb?: Saeb | null; campos_saeb?: Record<string, string>; aviso?: string; coletado_em?: number; erro?: string; periodo_rotulo?: string }
type Infra = Record<string, { nome: string; com: number; consideradas: number }>
export type InepInfra = { cidade?: { infra?: Infra; infra_ano?: number }; escolas?: Record<string, { codigo_inep: string; nome: string; infra_falta?: string[]; matriculas?: number }> } | null | undefined

/** Só este endereço oficial vira botão: a página de resultados do SAEB no INEP. */
export const LINK_APRENDIZAGEM = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/saeb/resultados'

const pc = (v?: number | null) => (v == null ? '—' : `${numBR(v, { maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const BASICO = ['agua', 'esgoto', 'energia', 'internet', 'acessibilidade']

export function statusAprendizagem(d: AprendizagemDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (!d.alfabetizacao && !d.saeb)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const a = d.alfabetizacao
  if (a && !a.erro && a.alfabetizados != null) return `${pc(a.alfabetizados)} alfabetizados no 2º ano`
  if (a && !a.erro && a.cidades) return `${a.abaixo_meta ?? 0} cidades abaixo da meta`
  return d.saeb?.ano ? `SAEB ${d.saeb.ano}` : 'aprendizagem'
}

export function PainelAprendizagem({ d, inep }: { d: AprendizagemDados | null | undefined; inep: InepInfra }) {
  const [mais, setMais] = useState(15)
  if (d === undefined) return null
  if (!d || (!d.alfabetizacao && !d.saeb)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Aprendizagem e escolas</b><small>alfabetização, SAEB e estrutura das escolas</small></div>
        <p className="dica">{d && d.erro ? 'A busca no INEP não deu certo desta vez; ela tenta de novo na próxima coleta automática.' : 'Os números aparecem aqui depois da primeira coleta automática.'}</p>
      </section>
    )
  }
  const a = d.alfabetizacao && !d.alfabetizacao.erro ? d.alfabetizacao : null
  const s = d.saeb && !d.saeb.erro ? d.saeb : null
  const infra = inep?.cidade?.infra
  const semBasico = Object.values(inep?.escolas ?? {}).filter((e) => e.infra_falta?.some((k) => BASICO.includes(k))).sort((x, y) => (y.infra_falta?.length ?? 0) - (x.infra_falta?.length ?? 0))
  const nomeInfra = (k: string) => infra?.[k]?.nome ?? k
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Aprendizagem e escolas</b><small>as crianças aprendendo: alfabetização, SAEB e o básico em cada escola</small></div>
      {a && a.alfabetizados != null && <div className={'ca-heroi' + (a.meta != null && a.alfabetizados < a.meta ? ' ruim' : '')}>
        <small>Criança Alfabetizada {a.ano} · rede {a.rede}</small>
        <span className="ca-heroi-l"><b>{pc(a.alfabetizados)} alfabetizados</b></span>
        <span>{a.meta != null ? `Meta da rede: ${pc(a.meta)}. ` : ''}{a.anterior != null ? `Em ${a.ano_anterior}: ${pc(a.anterior)}. ` : ''}{a.avaliados != null ? `${pc(a.avaliados)} dos alunos fizeram a prova.` : ''}</span>
      </div>}
      {a && a.cidades?.length ? <>
        <p className="dp-sec">CRIANÇA ALFABETIZADA {a.ano} · CIDADES (REDE MUNICIPAL), AS MAIS BAIXAS PRIMEIRO · {a.abaixo_meta ?? 0} ABAIXO DA META</p>
        <div className="em-lista">{a.cidades.slice(0, mais).map((c) => (
          <div key={c.municipio} className="em-linha ob-cid"><span><b>{c.municipio}</b><small>meta {pc(c.meta)}{c.anterior != null ? ` · antes ${pc(c.anterior)}` : ''}</small></span><strong className={c.meta != null && (c.alfabetizados ?? 0) < c.meta ? 'urg' : ''}>{pc(c.alfabetizados)}</strong></div>
        ))}</div>
        {a.cidades.length > mais && <button type="button" className="em-a-ano" onClick={() => setMais(mais + 40)}><span><b>Ver mais cidades</b><small>{a.cidades.length - mais} ainda não mostradas</small></span><Icone n="seta" t={16} /></button>}
      </> : null}
      {s?.notas && Object.keys(s.notas).length ? <>
        <p className="dp-sec">SAEB {s.ano} · NOTA MÉDIA DA REDE {s.rede?.toUpperCase()} E DO BRASIL</p>
        <div className="em-lista">{Object.entries(s.notas).map(([k, v]) => {
          const b = s.brasil?.[k]
          return <div key={k} className="em-linha ob-cid"><span><b>{d.campos_saeb?.[k] ?? k}</b><small>{b != null ? `Brasil: ${numBR(b, { maximumFractionDigits: 1 })}` : ''}</small></span><strong className={b != null && v < b ? 'urg' : ''}>{numBR(v, { maximumFractionDigits: 1 })}</strong></div>
        })}</div>
      </> : null}
      {infra && Object.keys(infra).length ? <>
        <p className="dp-sec">ESTRUTURA DAS ESCOLAS DA REDE · CENSO ESCOLAR {inep?.cidade?.infra_ano ?? ''}</p>
        <div className="em-lista">{Object.entries(infra).map(([k, t]) => {
          const p = t.consideradas ? (t.com / t.consideradas) * 100 : null
          return <div key={k} className="em-linha ob-cid"><span><b>{t.nome}</b><small>{t.com} de {t.consideradas} escolas que informaram</small></span><strong className={p != null && p < 80 && BASICO.includes(k) ? 'urg' : ''}>{pc(p)}</strong></div>
        })}</div>
        {semBasico.length ? <>
          <p className="dp-sec">ESCOLAS SEM ALGO BÁSICO (ÁGUA, ESGOTO, ENERGIA, INTERNET OU ACESSIBILIDADE)</p>
          <VerTodos lista={semBasico} primeiros={20} nome="escolas" art="a">{(vis) => <div className="em-lista">{vis.map((e) => (
            <div key={e.codigo_inep} className="em-linha ob-cid"><span><b>{e.nome}</b><small>Falta: {(e.infra_falta ?? []).map(nomeInfra).join(', ')} · código INEP {e.codigo_inep}</small></span><strong className="urg">{e.infra_falta?.length}</strong></div>
          ))}</div>}</VerTodos>
        </> : null}
      </> : null}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <a className="primario cc-pncp" href={LINK_APRENDIZAGEM} target="_blank" rel="noopener noreferrer"><span>Ver os resultados no site do INEP</span><Icone n="seta" t={16} /></a>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · INEP (Criança Alfabetizada, SAEB e Censo Escolar) · toda semana</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
