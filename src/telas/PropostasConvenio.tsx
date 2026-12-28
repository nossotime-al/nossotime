import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Propostas de convênio (mapa da gestão, Dinheiro que chega, 20/12): Transferegov, propostas do próprio governo nos
 * últimos 3 anos (functions/propostas-convenio.js). Lê instituicoes_extensoes/{inst}/indicadores/propostas_convenio.
 */
type Grupo = { grupo: string; nome: string; n: number; repasse: number; contrapartida: number }
type Proposta = { numero: string; grupo: string; situacao: string; orgao: string; quem: string; data: string; repasse: number; contrapartida: number; objeto: string }
type Pac = { numero: string; ano: number; valor: number; situacao: string; objeto: string }
export type PropostasDados = {
  total: number; valor: number; grupos?: Grupo[]; ministerios?: { nome: string; repasse: number }[]
  complementar?: Proposta[]; analise?: Proposta[]; rejeitadas?: Proposta[]
  pac?: { total: number; situacoes?: { situacao: string; n: number; valor: number }[]; selecionadas?: Pac[]; nao_habilitadas?: Pac[] } | null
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

export function statusPropostas(d: PropostasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const c = d.grupos?.find((g) => g.grupo === 'complementar')
  return c ? `${c.n} esperando o governo complementar` : `${d.total} propostas em 3 anos`
}

function Lista({ titulo, itens }: { titulo: string; itens?: Proposta[] }) {
  if (!itens?.length) return null
  return <>
    <p className="dp-sec">{titulo}</p>
    {itens.map((p) => (
      <div key={p.numero} className="dp-linha">
        <div className="dp-t"><span>{p.orgao}</span><b>{reais(p.repasse)}</b></div>
        <small className="dp-doenca-r">Proposta {p.numero} de {data(p.data)} · {p.situacao}{p.objeto ? ` · ${p.objeto}` : ''}</small>
      </div>
    ))}
  </>
}

export function PainelPropostas({ d }: { d: PropostasDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Propostas de convênio</b><small>Transferegov</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const grupos = d.grupos ?? []
  const maior = Math.max(1, ...grupos.map((g) => g.repasse))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Propostas de convênio</b><small>pedidos de dinheiro federal feitos pelo próprio governo</small></div>
      <div className="dp-kpis">
        <div className={grupos.some((g) => g.grupo === 'complementar') ? 'ruim' : undefined}><b>{grupos.find((g) => g.grupo === 'complementar')?.n ?? 0}</b><small>esperando o governo complementar</small></div>
        <div><b>{reais(d.valor)}</b><small>em análise ou esperando complementação</small></div>
        <div><b>{d.total}</b><small>propostas nos últimos 3 anos</small></div>
      </div>
      <p className="dp-sec">SITUAÇÃO (REPASSE PEDIDO)</p>
      {grupos.map((g) => (
        <div key={g.grupo} className="dp-linha">
          <div className="dp-t"><span>{g.nome} ({g.n})</span><b>{reais(g.repasse)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (g.repasse / maior) * 100)}%` }} /></div>
          {g.contrapartida > 0 && <small className="dp-doenca-r">contrapartida do governo: {reais(g.contrapartida)}</small>}
        </div>
      ))}
      <Lista titulo="ESPERANDO O GOVERNO COMPLEMENTAR" itens={d.complementar} />
      <Lista titulo="EM ANÁLISE NO MINISTÉRIO" itens={d.analise} />
      {!!d.ministerios?.length && <>
        <p className="dp-sec">POR MINISTÉRIO (EM ANDAMENTO E APROVADAS)</p>
        {d.ministerios.map((m) => <div key={m.nome} className="dp-t"><span>{m.nome}</span><b>{reais(m.repasse)}</b></div>)}
      </>}
      <Lista titulo="REJEITADAS (MAIORES)" itens={d.rejeitadas} />
      {d.pac && <>
        <p className="dp-sec">NOVO PAC: PROPOSTAS NAS SELEÇÕES ({d.pac.total})</p>
        {(d.pac.situacoes ?? []).map((s) => <div key={s.situacao} className="dp-t"><span>{s.situacao} ({s.n})</span><b>{reais(s.valor)}</b></div>)}
        {[['SELECIONADAS PELO PAC', d.pac.selecionadas ?? []], ['NÃO HABILITADAS (MAIORES)', d.pac.nao_habilitadas ?? []]].map(([t, l]) => !!(l as Pac[]).length && <div key={t as string}>
          <p className="dp-sec">{t as string}</p>
          {(l as Pac[]).map((p) => <div key={p.numero} className="dp-linha"><div className="dp-t"><span>{p.objeto}</span><b>{reais(p.valor)}</b></div><small className="dp-doenca-r">Proposta {p.numero} · {p.ano}</small></div>)}
        </div>)}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Transferegov'} · atualiza nos dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
