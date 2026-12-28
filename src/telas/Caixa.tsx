import './demandas-grande.css'
import { semAcento } from '../lib/achaPessoa'
import { useState } from 'react'
import { useOrbita } from './fone/Orbita'
import { BuscaDemandas } from './fone/Completa'
import { DemandasEmGrade } from './fone/Telas'
import { Icone } from '../icones'
import { VigiarNoCartao } from './NaCentral'
import { temCentral } from '../lib/central'
import { dispositivoAgora } from '../lib/bloqueio'
import { atrasado, ehNucleo, fechado, monitorado, podeLembrete, soAcompanha, type Item, type Membro } from '../lib/modelo'
import { MeusAbertos, useAbertos } from './Abertos'
import { useAnotacoes } from './Anotacoes'
import { Ajuda } from './Ajuda'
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

/** O nome da tela de Demandas de quem manda (dono 27/12): diz o que a lista mostra, nunca "Meus comandos". */
export const NOME_DA_LISTA: Record<string, string> = {
  abertos: 'Demandas em aberto', atrasados: 'Demandas atrasadas', urgentes: 'Demandas urgentes', monitoramento: 'Monitoramentos',
  obras: 'Obras', fechados: 'Demandas fechadas', todos: 'Todas as demandas', monitorados: 'Projetos e obras',
}

export function Caixa({ itens, filtro, ir, veTudo, eu, notificacoes = [] }: { itens: Item[]; filtro: string; ir: (h: string) => void; veTudo: boolean; eu?: Membro; notificacoes?: Notificacao[] }) {
  const novidades = novidadesPorCartao(notificacoes), orbita = useOrbita()
  // Lembretes (dono 14/12): todo perfil que cria lembrete vê a própria lista, inclusive Servidor(a)
  const comLembrete = Boolean(eu && podeLembrete(eu.tipo))
  const abertos = useAbertos(eu && comLembrete ? eu.id : '')
  // Minhas anotações (dono 27/12): no celular a conta aparece no filtro; na tela grande só depois da senha, então o atalho vai sem número
  const anotacoes = useAnotacoes(eu && orbita ? eu.id : '')
  const meus = Boolean(eu && ehNucleo(eu.tipo))
  const [busca, setBusca] = useState('')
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
  // dono 27/12: a lista junta comandos, tarefas da equipe e o que a pessoa acompanha, então o nome diz o que ela mostra, pelo filtro
  const nomeLista = meus ? NOME_DA_LISTA[f] ?? 'Demandas em aberto' : 'Minhas tarefas'
  const relatorio = <BotaoRelatorio rotulo={orbita ? <><Icone n="documento" t={17} /> Gerar relatório</> : undefined} gerar={(d) => relatorioItens(lista, d, nomeLista, `${filtros.find((x) => x.f === f)?.t}${nomeAssunto ? ` · assunto: ${nomeAssunto}` : ''}${b ? ` · busca: ${busca}` : ''}`, todosAssuntos)} />
  // dono 26/12 23h29: no celular os lembretes têm a vez deles, sem dividir a tela com os comandos
  if (orbita && filtro === 'meus' && comLembrete && eu) return <div className="dem"><MeusAbertos eu={eu} lista={abertos} /><button type="button" className="fo-mais fo-ir" onClick={() => ir('#caixa')}>Ver os comandos</button></div>
  return (
    <div className="dem" data-grande={orbita ? undefined : ''}>
      {comLembrete && eu && (filtro === 'meus' || !filtro) && !orbita && <><Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO' : 'MINHAS DEMANDAS'} titulo="Demandas" /><MeusAbertos eu={eu} lista={abertos} /></>}
      {!orbita && comLembrete && eu && filtro && filtro !== 'meus' && abertos.some((a) => !a.resolvido_em) && <button className="ab-atalho" onClick={() => ir('#caixa/meus')}>Meus lembretes · {abertos.filter((a) => !a.resolvido_em).length}<span>›</span></button>}
      {!orbita && eu && <button className="ab-atalho" onClick={() => ir('#anotacoes')}>Minhas anotações <Ajuda chave="an-minhas-anotacoes" /><span>›</span></button>}
      <Titulo sobre={veTudo ? 'VISÃO DO SECRETÁRIO · TUDO' : 'MINHAS DEMANDAS'} titulo={nomeLista}>{!orbita && relatorio}</Titulo>
      {/* dono 27/12 18h21: "Tirar o anel". O anel grande fica só no Painel; nas Demandas o celular abre direto na lista
          (prazo na frente), com a busca e o filtro em cima, sem "Mais" */}
      <>
      {orbita ? <BuscaDemandas busca={busca} buscar={setBusca} filtro={f} filtros={[...filtros.map((x): [string, string, number] => [x.f, x.t, conta(x.f)]), ...(comLembrete ? [['meus', 'Meus lembretes', abertos.filter((a) => !a.resolvido_em).length] as [string, string, number]] : []), ...(eu ? [['anotacoes', 'Minhas anotações', anotacoes.length] as [string, string, number]] : [])]} filtrar={(x) => ir(x === 'anotacoes' ? '#anotacoes' : '#caixa/' + x)}
        assunto={asF} assuntos={[...todosAssuntos.filter((a) => contaAssuntos.get(a.id)?.total || a.id === asF).map((a): [string, string] => [a.id, a.nome]), ...((contaAssuntos.get('')?.total && todosAssuntos.length) || asF === '-' ? [['-', 'Sem assunto'] as [string, string]] : [])]} porAssunto={mudarAssunto} /> : <>
      <div className="filtros dem-filtros" role="group" aria-label="Filtrar">{filtros.map((x) => <button key={x.f} type="button" aria-pressed={x.f === f} className={'pilula' + (x.f === f ? ' on' : '')} onClick={() => { ir(x.f === 'monitorados' && dispositivoAgora() !== 'celular' ? '#painel/central' : '#caixa/' + x.f) }}>{x.t}<span className="dem-conta">{conta(x.f)}</span></button>)}</div>
      <div className="dem-linha"><FiltroA assuntos={todosAssuntos} conta={contaAssuntos} ativo={asF} mudar={mudarAssunto} />
      <label className="dem-busca">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input className="busca" type="search" placeholder="Buscar" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label></div></>}
      {!lista.length && <p className="dica">{orbita && b ? 'Nada com esse nome.' : orbita && f === 'abertos' ? 'Nenhum comando esperando.' : 'Nada aqui.'}</p>}
      {/* dono 27/12 18h42: "Destaque e grade". No celular, a mais perto do prazo em destaque e as outras em quadros */}
      {orbita ? <DemandasEmGrade lista={[...comNovidade, ...semNovidade]} podeCobrar={veTudo} ir={ir} novidade={(i) => { const n = novidades.get(i.id); return n && `${motivoCurto(n)}${n.prazo ? '' : ' · ' + quandoCurto(n.em)}` }} /> :
      <div className={'dem-grupos' + (comNovidade.length && semNovidade.length ? ' dois' : '')}>
        {/* B2-03: cartões com novidade sobem para o topo, com o motivo */}
        {comNovidade.length > 0 && <section className="dem-grupo novidade">
          <p className="nt-sec-caixa">COM NOVIDADE ({comNovidade.length})</p>
          {comNovidade.map((i) => { const n = novidades.get(i.id)!; return <CartaoItem key={i.id} i={i} grande vigiar={<VigiarNoCartao eu={eu} i={i} />} tags={tags(i)} novidade={`${motivoCurto(n)}${n.prazo ? '' : ' · ' + quandoCurto(n.em)}`} abrir={() => ir('#item/' + i.id)} /> })}
        </section>}
        {semNovidade.length > 0 && <section className="dem-grupo">
          {comNovidade.length > 0 && <p className="nt-sec-caixa">OUTROS</p>}
          {semNovidade.map((i) => <CartaoItem key={i.id} i={i} grande vigiar={<VigiarNoCartao eu={eu} i={i} />} tags={tags(i)} abrir={() => ir('#item/' + i.id)} />)}
        </section>}
      </div>}
      {orbita && relatorio}
      </>
    </div>
  )
}

