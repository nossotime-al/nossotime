import { VerTodos } from '../lib/verTodos'
import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * ENEM por escola (mapa da gestão, Educação, 20/12): microdados do ENEM do INEP (functions/enem.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/enem_escolas. Só médias e contagens; nenhum participante.
 */
type Media = { participantes?: number; inscritos?: number; media?: number | null; cn?: number; ch?: number; lc?: number; mt?: number; red?: number; redacao_1000?: number }
type Rede = Media & { rede: string }
type Escola = Media & { codigo_inep: string; nome: string; rede: string; cidade: string }
export type EnemDados = {
  ano?: number; brasil?: Media | null
  estado?: (Media & { posicao?: number | null; estados?: number; por_rede?: Rede[] }) | null
  cidade?: (Media & { nome?: string; posicao?: number | null; cidades?: number; por_rede?: Rede[] }) | null
  estados_ranking?: { uf: string; media: number; participantes: number }[]
  cidades_uf?: { codigo: string; nome: string; media: number; participantes: number }[]
  escolas?: Escola[]; total_escolas?: number
  rede_cliente?: { rede: string; escolas: number; melhores?: Escola[]; piores?: Escola[] }
  serie?: { ano: number; cidade?: number | null; estado?: number | null; brasil?: number | null }[]
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => (v == null ? '-' : numBR(v))
const nota = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const AREAS: [keyof Media, string][] = [['lc', 'Linguagens'], ['ch', 'Ciências humanas'], ['cn', 'Ciências da natureza'], ['mt', 'Matemática'], ['red', 'Redação']]

function Dif({ a, b }: { a?: number | null; b?: number | null }) {
  if (a == null || b == null) return null
  const d = a - b
  return <small className={`dp-var ${d >= 0 ? 'bom' : 'ruim'}`}> {d >= 0 ? '+' : ''}{nota(d)} pontos</small>
}

export function statusEnem(d: EnemDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado || d.estado.media == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const m = d.cidade ?? d.estado
  return `média ${nota(m.media)} no ENEM ${d.ano}`
}

function ListaEscolas({ escolas, inicio = 20 }: { escolas: Escola[]; inicio?: number }) {
  const [todas, setTodas] = useState(false)
  const ver = todas ? escolas : escolas.slice(0, inicio)
  return (
    <>
      <table className="tabela">
        <tbody>
          {ver.map((e, i) => (
            <tr key={e.codigo_inep}><td>{i + 1}</td><td>{e.nome}<small> · {e.rede}{e.cidade ? ` · ${e.cidade}` : ''}</small></td><td>{nota(e.media)}</td><td>{n(e.participantes)} alunos</td></tr>
          ))}
        </tbody>
      </table>
      {escolas.length > inicio && <button type="button" className="dp-bt" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver todas (${escolas.length})`}</button>}
    </>
  )
}

export function PainelEnem({ d }: { d: EnemDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado || d.estado.media == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>ENEM por escola</b><small>INEP</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const principal = d.cidade ?? d.estado
  const redes = principal.por_rede ?? []
  const rc = d.rede_cliente
  const serie = d.serie ?? []
  const cidades = d.cidades_uf ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>ENEM por escola</b><small>ENEM {d.ano}, alunos que concluíram o ensino médio, pela escola onde estudaram</small></div>
      <div className="dp-kpis">
        {d.cidade && <div><b>{nota(d.cidade.media)}</b><small>média em {d.cidade.nome}: {d.cidade.posicao ?? '-'}ª de {d.cidade.cidades} cidades do estado<Dif a={d.cidade.media} b={d.brasil?.media} /></small></div>}
        <div><b>{nota(d.estado.media)}</b><small>média do estado: {d.estado.posicao ?? '-'}º de {d.estado.estados} estados<Dif a={d.estado.media} b={d.brasil?.media} /></small></div>
        <div><b>{nota(d.brasil?.media)}</b><small>média do Brasil</small></div>
        <div><b>{n(principal.participantes)}</b><small>alunos com as 5 notas ({n(principal.inscritos)} inscritos){principal.redacao_1000 ? `; ${principal.redacao_1000} redações nota 1000` : ''}</small></div>
      </div>
      <p className="dica">Média das 5 notas (4 provas e redação) de quem fez os dois dias. Diferença em pontos contra a média do Brasil.</p>
      <p className="dp-sec">POR ÁREA</p>
      <table className="tabela">
        <tbody>
          {AREAS.map(([k, nome]) => <tr key={k}><td>{nome}</td>{d.cidade && <td>{nota(d.cidade[k] as number)} na cidade</td>}<td>{nota(d.estado?.[k] as number)} no estado</td><td>{nota(d.brasil?.[k] as number)} no Brasil</td></tr>)}
        </tbody>
      </table>
      {redes.length > 0 && <>
        <p className="dp-sec">POR REDE {d.cidade ? 'NA CIDADE' : 'NO ESTADO'}</p>
        <table className="tabela">
          <tbody>
            {redes.map((r) => <tr key={r.rede}><td>{r.rede}</td><td>{nota(r.media)}</td><td>{n(r.participantes)} alunos</td></tr>)}
          </tbody>
        </table>
      </>}
      {rc && rc.escolas > 0 && <>
        <p className="dp-sec">REDE {rc.rede.toUpperCase()}: MELHORES ESCOLAS ({rc.escolas} COM 10 OU MAIS ALUNOS)</p>
        <ListaEscolas escolas={rc.melhores ?? []} inicio={10} />
        {rc.escolas > 10 && <>
          <p className="dp-sec">REDE {rc.rede.toUpperCase()}: ESCOLAS COM AS MENORES MÉDIAS</p>
          <ListaEscolas escolas={rc.piores ?? []} inicio={10} />
        </>}
      </>}
      {(d.escolas ?? []).length > 0 && <>
        <p className="dp-sec">{d.cidade ? `TODAS AS ESCOLAS DA CIDADE (${d.total_escolas})` : `ESCOLAS DO ESTADO: AS 25 MAIORES E AS 25 MENORES MÉDIAS (DE ${d.total_escolas})`}</p>
        <ListaEscolas escolas={d.escolas ?? []} />
      </>}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM AS MAIORES MÉDIAS</p>
        <VerTodos lista={cidades} primeiros={15} nome="cidades" art="a">{(vis) => <table className="tabela">
          <tbody>
            {vis.map((c, i) => <tr key={c.codigo}><td>{i + 1}</td><td>{c.nome}</td><td>{nota(c.media)}</td><td>{n(c.participantes)} alunos</td></tr>)}
          </tbody>
        </table>}</VerTodos>
      </>}
      {serie.length > 1 && <>
        <p className="dp-sec">ANO A ANO</p>
        <table className="tabela">
          <tbody>
            {serie.map((s) => <tr key={s.ano}><td>{s.ano}</td>{d.cidade && <td>{nota(s.cidade)} na cidade</td>}<td>{nota(s.estado)} no estado</td><td>{nota(s.brasil)} no Brasil</td></tr>)}
          </tbody>
        </table>
      </>}
      <p className="dica">Escolas com menos de 10 alunos no ENEM ficam fora da lista, como o INEP fazia no ENEM por Escola.</p>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'INEP'} · anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
