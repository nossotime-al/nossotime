import { useState } from 'react'
import { atrasado, ehNucleo, fechado, type Item, type Membro } from '../lib/modelo'
import { MeusAbertos, useAbertos } from './Abertos'
import { CartaoItem, Titulo } from '../ui'
import { ordenar } from './Painel'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { motivoCurto, novidadesPorCartao, quandoCurto, type Notificacao } from '../lib/notificacoes'

const FILTROS = [
  { f: 'abertos', t: 'Em aberto' }, { f: 'atrasados', t: 'Atrasados' }, { f: 'urgentes', t: 'Urgentes' },
  { f: 'monitoramento', t: 'Monitoramento' }, { f: 'obras', t: 'Obras' }, { f: 'fechados', t: 'Fechados' }, { f: 'todos', t: 'Todos' },
] as const

export function Caixa({ itens, filtro, ir, veTudo, eu, notificacoes = [] }: { itens: Item[]; filtro: string; ir: (h: string) => void; veTudo: boolean; eu?: Membro; notificacoes?: Notificacao[] }) {
  const novidades = novidadesPorCartao(notificacoes)
  const abertos = useAbertos(eu && ehNucleo(eu.tipo) ? eu.id : '')
  const meus = Boolean(eu && ehNucleo(eu.tipo))
  const [busca, setBusca] = useState('')
  const f = FILTROS.some((x) => x.f === filtro) ? filtro : 'abertos'
  const b = busca.trim().toLowerCase()
  const lista = itens.filter((i) => {
    if (b && !(`${i.titulo} ${i.descricao ?? ''} ${i.criador_nome} ${Object.values(i.participantes ?? {}).map((p) => p.nome).join(' ')}`.toLowerCase().includes(b))) return false
    if (f === 'abertos') return !fechado(i)
    if (f === 'atrasados') return atrasado(i)
    if (f === 'urgentes') return i.nivel === 'urgente' && !fechado(i)
    if (f === 'monitoramento') return i.formato === 'monitoramento'
    if (f === 'obras') return i.formato === 'obra'
    if (f === 'fechados') return fechado(i)
    return true
  }).sort(ordenar)
  // dono 07/12: na tela do chefe o nome é "Meus comandos"; tarefas dos servidores aparecem identificadas
  // e a que o chefe monitora ganha a marca "Monitorando"
  const tags = (i: Item) => {
    if (!meus || !eu) return undefined
    const daEquipe = i.criador !== eu.id && i.tipo !== 'comando' && i.formato === 'simples'
    const mon = Boolean(i.monitores?.[eu.id]) && i.criador !== eu.id
    return <>{daEquipe && <span className="tag equipe">Do servidor</span>}{mon && <span className="tag mon">Monitorando</span>}</>
  }
  const nomeLista = meus ? 'Meus comandos' : 'Minhas tarefas'
  return (
    <>
      {meus && eu && (filtro === 'meus' || !filtro) && <><Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO' : 'MINHAS DEMANDAS'} titulo="Demandas" /><MeusAbertos eu={eu} lista={abertos} /></>}
      {meus && eu && filtro && filtro !== 'meus' && abertos.some((a) => !a.resolvido_em) && <button className="ab-atalho" onClick={() => ir('#caixa/meus')}>Meus comandos abertos · {abertos.filter((a) => !a.resolvido_em).length}<span>›</span></button>}
      <Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO · TUDO' : 'MINHAS DEMANDAS'} titulo={nomeLista}><BotaoRelatorio gerar={(d) => relatorioItens(lista, d, nomeLista, `${FILTROS.find((x) => x.f === f)?.t}${b ? ` · busca: ${busca}` : ''}`)} /></Titulo>
      <div className="filtros">{FILTROS.map((x) => <button key={x.f} className={'pilula' + (x.f === f ? ' on' : '')} onClick={() => ir('#caixa/' + x.f)}>{x.t}</button>)}</div>
      <input className="busca" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {!lista.length && <p className="dica">Nada aqui.</p>}
      {/* B2-03: cartões com novidade sobem para o topo, com o motivo */}
      {lista.some((i) => novidades.has(i.id)) && <p className="nt-sec-caixa">COM NOVIDADE ({lista.filter((i) => novidades.has(i.id)).length})</p>}
      {lista.filter((i) => novidades.has(i.id)).map((i) => { const n = novidades.get(i.id)!; return <CartaoItem key={i.id} i={i} tags={tags(i)} novidade={`${motivoCurto(n)}${n.prazo ? '' : ' · ' + quandoCurto(n.em)}`} abrir={() => ir('#item/' + i.id)} /> })}
      {lista.some((i) => novidades.has(i.id)) && lista.some((i) => !novidades.has(i.id)) && <p className="nt-sec-caixa">OUTROS</p>}
      {lista.filter((i) => !novidades.has(i.id)).map((i) => <CartaoItem key={i.id} i={i} tags={tags(i)} abrir={() => ir('#item/' + i.id)} />)}
    </>
  )
}

