import { useState } from 'react'
import { atrasado, ehNucleo, fechado, type Item, type Membro } from '../lib/modelo'
import { MeusAbertos, useAbertos } from './Abertos'
import { CartaoItem, Titulo } from '../ui'
import { ordenar } from './Painel'
import { BotaoRelatorio, relatorioItens } from './Relatorio'

const FILTROS = [
  { f: 'abertos', t: 'Em aberto' }, { f: 'atrasados', t: 'Atrasados' }, { f: 'urgentes', t: 'Urgentes' },
  { f: 'monitoramento', t: 'Monitoramento' }, { f: 'obras', t: 'Obras' }, { f: 'fechados', t: 'Fechados' }, { f: 'todos', t: 'Todos' },
] as const

export function Caixa({ itens, filtro, ir, veTudo, eu }: { itens: Item[]; filtro: string; ir: (h: string) => void; veTudo: boolean; eu?: Membro }) {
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
  return (
    <>
      {meus && eu && (filtro === 'meus' || !filtro) && <><Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO' : 'MINHAS DEMANDAS'} titulo="Demandas" /><MeusAbertos eu={eu} lista={abertos} /></>}
      {meus && eu && filtro && filtro !== 'meus' && abertos.some((a) => !a.resolvido_em) && <button className="ab-atalho" onClick={() => ir('#caixa/meus')}>Meus comandos abertos · {abertos.filter((a) => !a.resolvido_em).length}<span>›</span></button>}
      <Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO · TUDO' : 'MINHAS DEMANDAS'} titulo="Comandos e Chamados"><BotaoRelatorio gerar={(d) => relatorioItens(lista, d, 'Comandos e Chamados', `${FILTROS.find((x) => x.f === f)?.t}${b ? ` · busca: ${busca}` : ''}`)} /></Titulo>
      <div className="filtros">{FILTROS.map((x) => <button key={x.f} className={'pilula' + (x.f === f ? ' on' : '')} onClick={() => ir('#caixa/' + x.f)}>{x.t}</button>)}</div>
      <input className="busca" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {!lista.length && <p className="dica">Nada aqui.</p>}
      {lista.map((i) => <CartaoItem key={i.id} i={i} abrir={() => ir('#item/' + i.id)} />)}
    </>
  )
}
