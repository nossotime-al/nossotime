/*
 * Central, aba Acompanho (dono 23/12, Modelo A). Tudo o que a pessoa mandou "Colocar na central" aparece aqui: dado público,
 * comando ou monitoramento, reunião, achado do pente-fino e cartão do painel. O que mudou vem primeiro e pisca até o Ciente;
 * depois os fixados; depois o resto, do pior para o melhor. Tocar abre o histórico completo (src/telas/Central.tsx).
 */
import { useState } from 'react'
import { Icone } from '../icones'
import { useMeuPainel } from '../lib/meuPainel'
import { monitorado, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { alternarFixado, darCiente, mudouDesdeVisto, NOME_ESTADO, NOME_TIPO, ordemCentral, textoValor, tirarDaCentral, type CartaoCentral, type Estado, type TipoCentral } from '../lib/central'
import type { Indicador } from './Metas'
import { Colocar, Historico, LeitorTela } from './Central'
import { pedirSenha } from './PedirSenha'
import { Paginas, PorCima } from './TelaFixa'
import type { ItemCena } from './inicio/CenaDados'
import { CenaDaCentral, tomDoEstado, useCenaDaAba } from './inicio/CenaMetas'
import './central-arvore.css'

const ICONE: Record<TipoCentral, string> = { dado: 'grafico', item: 'demandas', reuniao: 'reunioes', pente: 'busca', tela: 'painel' }
const PLURAL: Record<TipoCentral, string> = { dado: 'Dados públicos', item: 'Comandos', reuniao: 'Reuniões', pente: 'Pente-fino', tela: 'Cartões do painel' }
const PESO: Record<Estado, number> = { pes: 0, reg: 1, bom: 2 }
const dataHora = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const irCartao = (id: string | null) => { location.hash = '#painel/central/acompanho' + (id ? '/' + id : '') }

/** Projeto e obra já estão na aba Gestão: não aparecem de novo aqui (dono 23/12). O histórico deles continua guardado. */
export const projetoNaCentral = (c: CartaoCentral, itens: Item[]) => { const i = c.tipo === 'item' ? itens.find((x) => x.id === c.ref) : undefined; return Boolean(i && monitorado(i)) }

export function CentralAcompanho({ aberto, itens, reunioes, ind, ir, podeMetas, quem, escolhendo: add, setEscolhendo: setAdd }: { eu: Membro; aberto?: string; itens: Item[]; reunioes: Reuniao[]; ind: Indicador[]; ir: (h: string) => void; podeMetas: boolean; quem: string
  /** a janela de escolher abre daqui e do botão "Acompanhar algo" do alto da Central */
  escolhendo: boolean; setEscolhendo: (v: boolean) => void
}) {
  const central = useMeuPainel().central ?? {}, { cena, verTudo, volta } = useCenaDaAba()
  const [filtro, setFiltro] = useState<TipoCentral | 'todos'>('todos')
  const todos = Object.values(central).filter((x) => !projetoNaCentral(x, itens))
  const c = aberto ? central[aberto] : undefined
  if (c) return <Paginas niveis={2} nome="Páginas do histórico"><Historico c={c} ind={ind.find((i) => i.id === c.ref)} item={itens.find((i) => i.id === c.ref)} reuniao={reunioes.find((r) => r.id === c.ref)} quem={quem} voltar={() => irCartao(null)} ir={ir} podeMetas={podeMetas} /></Paginas>
  const tipos = (Object.keys(PLURAL) as TipoCentral[]).filter((t) => todos.some((x) => x.tipo === t))
  const lista = todos.filter((x) => filtro === 'todos' || x.tipo === filtro)
  const est = (x: CartaoCentral): Estado => x.ultimo?.e ?? 'reg'
  const mudaram = lista.filter(mudouDesdeVisto).sort(ordemCentral)
  const fixos = lista.filter((x) => x.fixado && !mudouDesdeVisto(x)).sort(ordemCentral)
  const resto = lista.filter((x) => !x.fixado && !mudouDesdeVisto(x)).sort((a, b) => PESO[est(a)] - PESO[est(b)] || ordemCentral(a, b))
  const grupos = [{ t: 'Mudou agora', l: mudaram }, { t: 'Fixados', l: fixos }, { t: mudaram.length || fixos.length ? 'O resto que acompanho' : 'O que acompanho', l: resto }].filter((g) => g.l.length)
  if (cena && todos.length) return <>
    <CenaDaCentral vista={cena} chave={'acompanho|' + filtro} agir={(i) => irCartao(i.k)} vazio="Nada deste tipo agora."
      itens={grupos.flatMap((g) => g.l).map((x): ItemCena => { const mudou = mudouDesdeVisto(x), txt = x.ultimo?.txt ?? 'Sem leitura', serie = (x.pontos ?? []).map((p) => ({ t: new Date(p.em).toISOString().slice(0, 7), v: p.v })).filter((p, i, l) => l[i + 1]?.t !== p.t)
        return { k: x.id, nome: x.nome, valor: txt, tom: x.ultimo ? tomDoEstado(est(x)) : '', seta: '', acao: 'Ver o histórico', detalhe: mudou ? `Mudou. Era ${x.visto?.txt}` : `${NOME_TIPO[x.tipo]}. ${x.ultimo ? NOME_ESTADO[est(x)] : x.origem}`,
          lido: { u: x.u ?? 'n', casas: x.casas, prev: {}, frase: `${mudou ? `Mudou em ${dataHora(x.ultimo!.em)}. Era ${x.visto?.txt}. ` : ''}${x.origem || NOME_TIPO[x.tipo]}.`, ...(serie.length > 1 ? { serie } : {}) } } })}
      extra={(i) => { const x = central[i.k]; return x && <>{mudouDesdeVisto(x) && <button type="button" className="ini-bt" onClick={() => darCiente(x.id, quem)}>Ciente</button>}
        <button type="button" className="ini-bt" aria-pressed={Boolean(x.fixado)} onClick={() => alternarFixado(x.id, quem)}><Icone n="fixar" t={17} />{x.fixado ? 'Tirar do alto' : 'Fixar no alto'}</button><button type="button" className="ini-bt" onClick={() => void tirarCartao(x)}><Icone n="lixo" t={17} />Deixar de acompanhar</button></> }}>
      {tipos.length > 1 && (['todos', ...tipos] as const).map((t) => <button key={t} type="button" className={filtro === t ? 'on' : ''} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{t === 'todos' ? 'Tudo' : PLURAL[t]} ({t === 'todos' ? todos.length : todos.filter((x) => x.tipo === t).length})</button>)}
      <button type="button" onClick={verTudo}>Ver todos os cartões</button>
    </CenaDaCentral>
    {todos.filter((x) => x.tipo === 'tela').map((x) => <LeitorTela key={x.id} c={x} />)}
    {add && <PorCima><Colocar fechar={() => setAdd(false)} central={central} ind={ind} itens={itens.filter((i) => !monitorado(i))} reunioes={reunioes} quem={quem} /></PorCima>}
  </>
  return (
    <>{volta}<Paginas niveis={2} ver={mudaram[0]?.id} nome="Páginas do que acompanho"><div className="ca-acomp">
      <div className="ca-acomp-cab">
        <div className="ca-vistas" role="tablist" aria-label="Filtrar">
          {todos.length > 0 && (['todos', ...tipos] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={filtro === t} className={filtro === t ? 'on' : ''} onClick={() => setFiltro(t)}>{t === 'todos' ? 'Tudo' : PLURAL[t]} {t === 'todos' ? todos.length : todos.filter((x) => x.tipo === t).length}</button>)}
        </div>
      </div>
      {!todos.length && <section className="gs-card gs-vazio-c"><Icone n="olho" t={30} /><b>Escolha o que você quer acompanhar de perto</b><span className="gs-mut">Pode ser um dado público, um comando ou uma reunião. Quando mudar, o cartão pisca aqui até você dar ciente, e tudo o que aconteceu fica guardado.</span><button type="button" className="gs-prim" onClick={() => setAdd(true)}>Escolher o primeiro</button></section>}
      {todos.length > 0 && !lista.length && <p className="gs-mut gs-vazio">Nada deste tipo agora.</p>}
      {grupos.map((g) => <section key={g.t} aria-label={g.t}><h2 className="ca-acomp-t">{g.t} <span>{g.l.length}</span></h2><div className="ca-acomp-g">{g.l.map((x) => <Cartao key={x.id} c={x} quem={quem} />)}</div></section>)}
      {todos.filter((x) => x.tipo === 'tela').map((x) => <LeitorTela key={x.id} c={x} />)}
      </div></Paginas>
      {add && <PorCima><Colocar fechar={() => setAdd(false)} central={central} ind={ind} itens={itens.filter((i) => !monitorado(i))} reunioes={reunioes} quem={quem} /></PorCima>}
    </>
  )
}

/** Linha pequena com as últimas mudanças do número. */
function Fio({ c }: { c: CartaoCentral }) {
  const ps = (c.pontos ?? []).slice(-24)
  if (ps.length < 2) return null
  const vs = ps.map((p) => p.v), mn = Math.min(...vs), mx = Math.max(...vs), d = mx - mn || 1
  return <svg className="ca-fio" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true"><polyline points={ps.map((p, k) => `${(k / (ps.length - 1)) * 118 + 1},${29 - ((p.v - mn) / d) * 26}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" /></svg>
}
const tirarCartao = async (c: CartaoCentral) => { if (await pedirSenha(`Deixar de acompanhar “${c.nome}”. Sai da Central e o histórico dele aqui é apagado.${c.tipo === 'item' ? ' O comando continua.' : c.tipo === 'reuniao' ? ' A reunião continua.' : ''}`)) tirarDaCentral(c.id) }
function Cartao({ c, quem }: { c: CartaoCentral; quem: string }) {
  const mudou = mudouDesdeVisto(c), e = c.ultimo?.e ?? 'reg'
  const tirar = () => tirarCartao(c)
  return (
    <article className={`ca-cart e-${e}${mudou ? ' pisca' : ''}`}>
      <button type="button" className="ca-cart-b" onClick={() => irCartao(c.id)} aria-label={`${c.nome}: ${c.ultimo?.txt ?? 'sem leitura'}, ${NOME_ESTADO[e]}. Abrir o histórico`}>
        <small><Icone n={ICONE[c.tipo]} t={14} />{NOME_TIPO[c.tipo]}</small>
        <b>{c.nome}</b>
        <span className="ca-cart-v"><strong>{c.ultimo?.txt ?? '–'}</strong><Fio c={c} /></span>
        <span className="ca-cart-e"><i />{NOME_ESTADO[e]}{c.tipo === 'dado' && c.entrada != null && c.ultimo?.v != null && c.ultimo.v !== c.entrada ? <em>era {textoValor(c, c.entrada)} quando entrou</em> : <em>{c.origem}</em>}</span>
      </button>
      <button type="button" className={'ca-pino' + (c.fixado ? ' on' : '')} aria-pressed={Boolean(c.fixado)} aria-label={c.fixado ? `Tirar ${c.nome} do alto` : `Fixar ${c.nome} no alto`} title={c.fixado ? 'Tirar do alto' : 'Fixar no alto'} onClick={() => alternarFixado(c.id, quem)}><Icone n="fixar" t={16} /></button>
      <button type="button" className="ca-pino ca-tirar" aria-label={`Deixar de acompanhar ${c.nome}`} title="Deixar de acompanhar" onClick={() => void tirar()}><Icone n="lixo" t={16} /></button>
      {mudou && <div className="ca-cart-m"><span>Era {c.visto?.txt} · mudou em {dataHora(c.ultimo!.em)}</span><button type="button" className="gs-mini" onClick={() => darCiente(c.id, quem)}>Ciente</button></div>}
    </article>
  )
}
