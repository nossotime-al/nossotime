import { semAcento } from '../lib/achaPessoa'
import { useState } from 'react'
import { Mais, useOrbita } from './fone/Orbita'
import { DemandasEmOrbita } from './fone/Completa'
import { VigiarNoCartao } from './NaCentral'
import { temCentral } from '../lib/central'
import { dispositivoAgora } from '../lib/bloqueio'
import { atrasado, ehNucleo, fechado, monitorado, podeLembrete, soAcompanha, type Item, type Membro } from '../lib/modelo'
import { MeusAbertos, useAbertos } from './Abertos'
import { CartaoItem, Titulo } from '../ui'
import { ordenar } from './Painel'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { FiltroA } from './Assuntos'
import { FILTRO_ASSUNTO, contarPorAssunto, passaAssunto } from '../lib/assuntos'
import { useAssuntos } from '../lib/usarAssuntos'
import { motivoCurto, novidadesPorCartao, quandoCurto, type Notificacao } from '../lib/notificacoes'

const FILTROS = [
  { f: 'abertos', t: 'Em aberto' }, { f: 'atrasados', t: 'Atrasados' }, { f: 'urgentes', t: 'Urgentes' },
  { f: 'monitoramento', t: 'Monitoramento' }, { f: 'obras', t: 'Obras' }, { f: 'fechados', t: 'Fechados' }, { f: 'todos', t: 'Todos' },
] as const
/** Dono 23/12: para quem tem Central, projetos e obras ficam lá; a lista daqui é só de comandos. No celular, que não abre a Central, eles ficam a um toque. */
const FILTROS_CENTRAL = [
  { f: 'abertos', t: 'Em aberto' }, { f: 'atrasados', t: 'Atrasados' }, { f: 'urgentes', t: 'Urgentes' }, { f: 'fechados', t: 'Fechados' }, { f: 'todos', t: 'Todos' }, { f: 'monitorados', t: 'Projetos e obras' },
] as const

export function Caixa({ itens, filtro, ir, veTudo, eu, notificacoes = [] }: { itens: Item[]; filtro: string; ir: (h: string) => void; veTudo: boolean; eu?: Membro; notificacoes?: Notificacao[] }) {
  const novidades = novidadesPorCartao(notificacoes), orbita = useOrbita()
  // Lembretes (dono 14/12): todo perfil que cria lembrete vê a própria lista, inclusive Servidor(a)
  const comLembrete = Boolean(eu && podeLembrete(eu.tipo))
  const abertos = useAbertos(eu && comLembrete ? eu.id : '')
  const meus = Boolean(eu && ehNucleo(eu.tipo))
  const [busca, setBusca] = useState(''), [vez, setVez] = useState(0)
  // sugestão 9 (14/12, desenho A): filtro por assunto, junto com o da situação; fica guardado na aba
  const todosAssuntos = useAssuntos()
  const [assunto, setAssuntoF] = useState(() => sessionStorage.getItem(FILTRO_ASSUNTO) ?? '')
  const mudarAssunto = (id: string) => { setAssuntoF(id); if (id) sessionStorage.setItem(FILTRO_ASSUNTO, id); else sessionStorage.removeItem(FILTRO_ASSUNTO) }
  // assunto que não existe mais (ou de outra secretaria) não prende a lista vazia
  const asF = assunto === '-' || todosAssuntos.some((a) => a.id === assunto) ? assunto : ''
  const comCentral = temCentral(eu), filtros = comCentral ? FILTROS_CENTRAL : FILTROS
  const pedido = comCentral && (filtro === 'monitoramento' || filtro === 'obras') ? 'monitorados' : filtro
  const f = filtros.some((x) => x.f === pedido) ? pedido : 'abertos'
  const b = semAcento(busca.trim())
  const passaBusca = (i: Item, filtroDe: string) => {
    if (b && !semAcento(`${i.titulo} ${i.descricao ?? ''} ${i.criador_nome} ${Object.values(i.participantes ?? {}).map((p) => p.nome).join(' ')}`).includes(b)) return false
    if (filtroDe === 'monitorados') return monitorado(i) && !fechado(i)
    // os encerrados continuam todos na lista de fechados, para achar de novo
    if (comCentral && monitorado(i) && filtroDe !== 'fechados') return false
    if (filtroDe === 'abertos') return !fechado(i)
    if (filtroDe === 'atrasados') return atrasado(i)
    if (filtroDe === 'urgentes') return i.nivel === 'urgente' && !fechado(i)
    if (filtroDe === 'monitoramento') return i.formato === 'monitoramento'
    if (filtroDe === 'obras') return i.formato === 'obra'
    if (filtroDe === 'fechados') return fechado(i)
    return true
  }
  const passa = (i: Item, filtroDe: string) => passaAssunto(i, asF) && passaBusca(i, filtroDe)
  const lista = itens.filter((i) => passa(i, f)).sort(ordenar)
  const contaAssuntos = contarPorAssunto(itens.filter((i) => passaBusca(i, f)))
  const nomeAssunto = asF === '-' ? 'sem assunto' : todosAssuntos.find((a) => a.id === asF)?.nome
  // lote 1 (13/12): cada filtro mostra quantos tem, como no desenho aprovado; o filtro em si não mudou
  const conta = (filtroDe: string) => itens.reduce((t, i) => t + (passa(i, filtroDe) ? 1 : 0), 0)
  const comNovidade = lista.filter((i) => novidades.has(i.id))
  const semNovidade = lista.filter((i) => !novidades.has(i.id))
  // dono 07/12: na tela do chefe o nome é "Meus comandos"; tarefas dos servidores aparecem identificadas
  // e a que o chefe monitora ganha a marca "Monitorando"
  const tags = (i: Item) => {
    if (eu && soAcompanha(i, eu.id)) return <span className="tag mon">Você acompanha</span>
    if (!meus || !eu) return undefined
    const daEquipe = i.criador !== eu.id && i.tipo !== 'comando' && i.formato === 'simples'
    const mon = Boolean(i.monitores?.[eu.id]) && i.criador !== eu.id
    return <>{daEquipe && <span className="tag equipe">Do servidor</span>}{mon && <span className="tag mon">Monitorando</span>}</>
  }
  const nomeLista = meus ? 'Meus comandos' : 'Minhas tarefas'
  const relatorio = <BotaoRelatorio gerar={(d) => relatorioItens(lista, d, nomeLista, `${filtros.find((x) => x.f === f)?.t}${nomeAssunto ? ` · assunto: ${nomeAssunto}` : ''}${b ? ` · busca: ${busca}` : ''}`, todosAssuntos)} />
  return (
    <div className="dem">
      {comLembrete && eu && (filtro === 'meus' || !filtro) && !orbita && <><Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO' : 'MINHAS DEMANDAS'} titulo="Demandas" /><MeusAbertos eu={eu} lista={abertos} /></>}
      {comLembrete && eu && filtro && filtro !== 'meus' && abertos.some((a) => !a.resolvido_em) && <button className="ab-atalho" onClick={() => ir('#caixa/meus')}>Meus lembretes · {abertos.filter((a) => !a.resolvido_em).length}<span>›</span></button>}
      <Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO · TUDO' : 'MINHAS DEMANDAS'} titulo={nomeLista}>{!orbita && relatorio}</Titulo>
      {orbita && <DemandasEmOrbita key={f + asF + b} lista={[...comNovidade, ...semNovidade]} atual={vez} mudar={setVez} ir={ir} podeCobrar={veTudo} />}
      <Mais nome={`Ver a lista (${lista.length})`} aberto={!lista.length || Boolean(filtro && filtro !== 'abertos')}>
      <div className="filtros dem-filtros" role="group" aria-label="Filtrar">{filtros.map((x) => <button key={x.f} type="button" aria-pressed={x.f === f} className={'pilula' + (x.f === f ? ' on' : '')} onClick={() => { setVez(0); ir(x.f === 'monitorados' && dispositivoAgora() !== 'celular' ? '#painel/central' : '#caixa/' + x.f) }}>{x.t}<span className="dem-conta">{conta(x.f)}</span></button>)}</div>
      <FiltroA assuntos={todosAssuntos} conta={contaAssuntos} ativo={asF} mudar={mudarAssunto} />
      <label className="dem-busca">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input className="busca" type="search" placeholder="Buscar" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>
      {!lista.length && <p className="dica">Nada aqui.</p>}
      <div className={'dem-grupos' + (comNovidade.length && semNovidade.length ? ' dois' : '')}>
        {/* B2-03: cartões com novidade sobem para o topo, com o motivo */}
        {comNovidade.length > 0 && <section className="dem-grupo novidade">
          <p className="nt-sec-caixa">COM NOVIDADE ({comNovidade.length})</p>
          {comNovidade.map((i) => { const n = novidades.get(i.id)!; return <CartaoItem key={i.id} i={i} vigiar={<VigiarNoCartao eu={eu} i={i} />} tags={tags(i)} novidade={`${motivoCurto(n)}${n.prazo ? '' : ' · ' + quandoCurto(n.em)}`} abrir={() => ir('#item/' + i.id)} /> })}
        </section>}
        {semNovidade.length > 0 && <section className="dem-grupo">
          {comNovidade.length > 0 && <p className="nt-sec-caixa">OUTROS</p>}
          {semNovidade.map((i) => <CartaoItem key={i.id} i={i} vigiar={<VigiarNoCartao eu={eu} i={i} />} tags={tags(i)} abrir={() => ir('#item/' + i.id)} />)}
        </section>}
      </div>
      {/* celular em Órbita: os comandos primeiro, os lembretes embaixo */}
      {orbita && comLembrete && eu && (filtro === 'meus' || !filtro) && <MeusAbertos eu={eu} lista={abertos} />}
      {orbita && relatorio}
      </Mais>
    </div>
  )
}

