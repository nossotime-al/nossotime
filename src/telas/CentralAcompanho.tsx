/*
 * Central, aba Acompanho (dono 23/12, Modelo A). Tudo o que a pessoa mandou "Colocar na central" aparece aqui: dado público,
 * comando ou monitoramento, reunião, achado do pente-fino e cartão do painel. O que mudou vem primeiro e pisca até o Ciente;
 * depois os fixados; depois o resto, do pior para o melhor. No alto, as metas da pessoa, que entram sozinhas (dono 24/12 10h30): o que
 * melhorou, o que piorou e o que vai atrasar. O que ela só vigia fica embaixo, e cada cartão pode virar meta. Tocar abre o histórico completo (src/telas/Central.tsx).
 */
import { useEffect, useState } from 'react'
import { Icone } from '../icones'
import { useMeuPainel } from '../lib/meuPainel'
import { monitorado, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { alternarFixado, darCiente, mudouDesdeVisto, NOME_ESTADO, NOME_TIPO, ordemCentral, textoValor, tirarDaCentral, type CartaoCentral, type Estado, type TipoCentral } from '../lib/central'
import type { Indicador } from './Metas'
import { cienteDaMeta, fraseMudou, guardarPrimeiraFoto, mudouMeta, ordenarNoAcompanho, sentidoMeta, situacaoMeta, type MetaVista } from '../lib/metaVista'
import { mostrar, noMes, type LeituraMeta } from '../lib/metaCentral'
import type { MetaNaTela } from './CentralMetas'
import type { PreMeta } from './LevarParaCentral'
import { Colocar, Historico, LeitorTela } from './Central'
import { pedirSenha } from './PedirSenha'
import { Paginas, PorCima, useTelaFixa } from './TelaFixa'
import { AcompanhoTelao } from './AcompanhoTelao'
import type { NoTelao } from '../lib/telao'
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

export function CentralAcompanho({ metas, abrirMeta, aberto, itens, reunioes, ind, ir, podeMetas, quem, escolhendo: add, setEscolhendo: setAdd }: { /** as metas da pessoa, com a leitura de hoje */ metas: MetaNaTela[]; abrirMeta: (id: string) => void; eu: Membro; aberto?: string; itens: Item[]; reunioes: Reuniao[]; ind: Indicador[]; ir: (h: string) => void; podeMetas: boolean; quem: string
  /** a janela de escolher abre daqui e do botão "Acompanhar algo" do alto da Central */
  escolhendo: boolean; setEscolhendo: (v: boolean) => void
}) {
  const meu = useMeuPainel(), central = meu.central ?? {}, vistas = meu.metasVistas, { vista, cena, verTudo, volta } = useCenaDaAba(), grande = useTelaFixa(), [cartoes, setCartoes] = useState(false)
  const [filtro, setFiltro] = useState<TipoCentral | 'todos' | 'metas'>('todos')
  const todos = Object.values(central).filter((x) => !projetoNaCentral(x, itens))
  const minhas = ordenarNoAcompanho(metas, vistas), assina = metas.map(({ m }) => m.id + m.hoje + m.e).join()
  // espera os números assentarem antes da primeira foto, para a leitura que ainda está chegando não parecer mudança
  useEffect(() => { const t = setTimeout(() => guardarPrimeiraFoto(metas.map((x) => x.m), vistas), 4000); return () => clearTimeout(t) }, [assina, vistas]) // eslint-disable-line react-hooks/exhaustive-deps
  const virar = (x: CartaoCentral) => { const ja = metaDoCartao(x, metas); if (ja) return abrirMeta(ja); try { sessionStorage.setItem('pre_meta', JSON.stringify(preDoCartao(x))) } catch { /* sem sessão: a tela abre vazia */ } ir('#painel/central/nova') }
  const c = aberto ? central[aberto] : undefined
  // o filtro "Suas metas" é só da cena: na lista de cartões elas já têm o lugar delas
  if (!cena && filtro === 'metas') setFiltro('todos')
  if (c) return <Paginas niveis={2} nome="Páginas do histórico"><Historico c={c} ind={ind.find((i) => i.id === c.ref)} item={itens.find((i) => i.id === c.ref)} reuniao={reunioes.find((r) => r.id === c.ref)} quem={quem} voltar={() => irCartao(null)} ir={ir} podeMetas={podeMetas} /></Paginas>
  const tipos = (Object.keys(PLURAL) as TipoCentral[]).filter((t) => todos.some((x) => x.tipo === t))
  const lista = todos.filter((x) => filtro === 'todos' || x.tipo === filtro)
  const est = (x: CartaoCentral): Estado => x.ultimo?.e ?? 'reg'
  const mudaram = lista.filter(mudouDesdeVisto).sort(ordemCentral)
  const fixos = lista.filter((x) => x.fixado && !mudouDesdeVisto(x)).sort(ordemCentral)
  const resto = lista.filter((x) => !x.fixado && !mudouDesdeVisto(x)).sort((a, b) => PESO[est(a)] - PESO[est(b)] || ordemCentral(a, b))
  const grupos = [{ t: 'Mudou agora', l: mudaram }, { t: 'Fixados', l: fixos }, { t: metas.length ? 'O que eu só vigio' : mudaram.length || fixos.length ? 'O resto que acompanho' : 'O que acompanho', l: resto }].filter((g) => g.l.length)
  if (cena && (todos.length || minhas.length)) return <>
    <CenaDaCentral vista={cena} chave={'acompanho|' + filtro} agir={(i) => (i.k.startsWith('m:') ? abrirMeta(i.k.slice(2)) : irCartao(i.k))} vazio="Nada deste tipo agora."
      itens={[...(filtro === 'todos' || filtro === 'metas' ? minhas : []).map(({ m }): ItemCena => { const v = vistas?.[m.id], mudou = mudouMeta(m, v), s = mudou ? sentidoMeta(m, v!) : 0
        return { k: 'm:' + m.id, nome: m.titulo, valor: m.hoje, tom: tomDoEstado(m.e), seta: '', acao: 'Entrar na meta', detalhe: `${mudou ? fraseMudou(m, v!) : `Sua ${m.de === 'obra' ? 'obra' : 'meta'}`}. ${situacaoMeta(m)}`,
          lido: { u: 'n', prev: {}, frase: `${mudou ? fraseMudou(m, v!) + '. ' : ''}${m.alvo.charAt(0).toUpperCase() + m.alvo.slice(1)}. ${situacaoMeta(m)}.${s < 0 ? ' Pede a sua atenção.' : ''}` } } }), ...grupos.flatMap((g) => g.l).map((x): ItemCena => { const mudou = mudouDesdeVisto(x), txt = x.ultimo?.txt ?? 'Sem leitura', serie = (x.pontos ?? []).map((p) => ({ t: new Date(p.em).toISOString().slice(0, 7), v: p.v })).filter((p, i, l) => l[i + 1]?.t !== p.t)
        return { k: x.id, nome: x.nome, valor: txt, tom: x.ultimo ? tomDoEstado(est(x)) : '', seta: '', acao: 'Ver o histórico', detalhe: mudou ? `Mudou. Era ${x.visto?.txt}` : `${NOME_TIPO[x.tipo]}. ${x.ultimo ? NOME_ESTADO[est(x)] : x.origem}`,
          lido: { u: x.u ?? 'n', casas: x.casas, prev: {}, frase: `${mudou ? `Mudou em ${dataHora(x.ultimo!.em)}. Era ${x.visto?.txt}. ` : ''}${x.origem || NOME_TIPO[x.tipo]}.`, ...(serie.length > 1 ? { serie } : {}) } } })]}
      extra={(i) => { const mt = i.k.startsWith('m:') ? minhas.find(({ m }) => 'm:' + m.id === i.k)?.m : undefined; if (mt) return mudouMeta(mt, vistas?.[mt.id]) ? <button type="button" className="ini-bt" onClick={() => cienteDaMeta(mt)}>Ciente</button> : null
        const x = central[i.k]; return x && <>{mudouDesdeVisto(x) && <button type="button" className="ini-bt" onClick={() => darCiente(x.id, quem)}>Ciente</button>}
        <button type="button" className="ini-bt" onClick={() => virar(x)}><Icone n="alvo" t={17} />{metaDoCartao(x, metas) ? 'Ver a meta' : 'Virar meta'}</button><button type="button" className="ini-bt" aria-pressed={Boolean(x.fixado)} onClick={() => alternarFixado(x.id, quem)}><Icone n="fixar" t={17} />{x.fixado ? 'Tirar do alto' : 'Fixar no alto'}</button><button type="button" className="ini-bt" onClick={() => void tirarCartao(x)}><Icone n="lixo" t={17} />Deixar de acompanhar</button></> }}>
      {minhas.length > 0 && todos.length > 0 && <button type="button" className={filtro === 'metas' ? 'on' : ''} aria-pressed={filtro === 'metas'} onClick={() => setFiltro(filtro === 'metas' ? 'todos' : 'metas')}>Suas metas ({minhas.length})</button>}
      {(tipos.length > 1 || (minhas.length > 0 && todos.length > 0)) && (['todos', ...tipos] as const).map((t) => <button key={t} type="button" className={filtro === t ? 'on' : ''} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{t === 'todos' ? 'Tudo' : PLURAL[t]} ({t === 'todos' ? todos.length + minhas.length : todos.filter((x) => x.tipo === t).length})</button>)}
      <button type="button" onClick={verTudo}>Ver todos os cartões</button>
    </CenaDaCentral>
    {todos.filter((x) => x.tipo === 'tela').map((x) => <LeitorTela key={x.id} c={x} />)}
    {add && <PorCima><Colocar fechar={() => setAdd(false)} central={central} ind={ind} itens={itens.filter((i) => !monitorado(i))} reunioes={reunioes} quem={quem} /></PorCima>}
  </>
  // dono 24/12 14h52: no computador, no jeito de sempre, esta aba é a tela do telão. Os cartões, com todos os botões, ficam a um toque
  const janela = add && <PorCima><Colocar fechar={() => setAdd(false)} central={central} ind={ind} itens={itens.filter((i) => !monitorado(i))} reunioes={reunioes} quem={quem} /></PorCima>
  if (!vista && grande && !cartoes && (todos.length || minhas.length)) {
    const mudadas = minhas.filter(({ m }) => mudouMeta(m, vistas?.[m.id])), outras = minhas.filter((x) => !mudadas.includes(x))
    const cs = (l: CartaoCentral[]) => l.map(cartaoNoTelao), agora = todos.filter(mudouDesdeVisto).sort(ordemCentral), resto = todos.filter((x) => !mudouDesdeVisto(x)).sort((a, b) => Number(Boolean(b.fixado)) - Number(Boolean(a.fixado)) || PESO[est(a)] - PESO[est(b)] || ordemCentral(a, b))
    return <><AcompanhoTelao itens={[...mudadas.map((x) => metaNoTelao(x, vistas?.[x.m.id])), ...cs(agora), ...outras.map((x) => metaNoTelao(x)), ...cs(resto)]} verTodos={() => setCartoes(true)} abrir={(k) => (k.startsWith('m:') ? abrirMeta(k.slice(2)) : irCartao(k))}
      botoes={(k) => { const mt = mudadas.find(({ m }) => 'm:' + m.id === k)?.m, x = central[k]
        return <>{(mt || (x && mudouDesdeVisto(x))) && <button type="button" className="ac-ciente" onClick={() => (mt ? cienteDaMeta(mt) : darCiente(x.id, quem))}>Ciente</button>}{x && <button type="button" onClick={() => virar(x)}><Icone n="alvo" t={16} />{metaDoCartao(x, metas) ? 'Ver a meta' : 'Virar meta'}</button>}</> }} />
      {todos.filter((x) => x.tipo === 'tela').map((x) => <LeitorTela key={x.id} c={x} />)}{janela}</>
  }
  return (
    <>{volta}{!vista && grande && cartoes && <button type="button" className="gs-sec gv-volta-cena" onClick={() => setCartoes(false)}><Icone n="voltar" t={16} />Voltar ao telão</button>}<Paginas niveis={2} ver={mudaram[0]?.id} nome="Páginas do que acompanho"><div className="ca-acomp">
      {minhas.length > 0 && <section aria-label="Suas metas"><h2 className="ca-acomp-t">Suas metas <span>{minhas.length}</span></h2><div className="ca-acomp-g">{minhas.map(({ m }) => <CartaoMeta key={m.id} m={m} v={vistas?.[m.id]} abrir={() => abrirMeta(m.id)} />)}</div></section>}
      {(todos.length > 0 || !minhas.length) && <div className="ca-acomp-cab">
        <div className="ca-vistas" role="tablist" aria-label="Filtrar">
          {todos.length > 0 && (['todos', ...tipos] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={filtro === t} className={filtro === t ? 'on' : ''} onClick={() => setFiltro(t)}>{t === 'todos' ? 'Tudo' : PLURAL[t]} {t === 'todos' ? todos.length : todos.filter((x) => x.tipo === t).length}</button>)}
        </div>
      </div>}
      {!todos.length && !minhas.length && <section className="gs-card gs-vazio-c"><Icone n="olho" t={30} /><b>Nada para acompanhar ainda</b><span className="gs-mut">A meta que você criar entra aqui sozinha. Para vigiar outra coisa, toque em Vigiar no cartão dela: dado público, comando ou reunião.</span></section>}
      {todos.length > 0 && !lista.length && <p className="gs-mut gs-vazio">Nada deste tipo agora.</p>}
      {grupos.map((g) => <section key={g.t} aria-label={g.t}><h2 className="ca-acomp-t">{g.t} <span>{g.l.length}</span></h2><div className="ca-acomp-g">{g.l.map((x) => <Cartao key={x.id} c={x} quem={quem} virar={() => virar(x)} jaMeta={Boolean(metaDoCartao(x, metas))} />)}</div></section>)}
      {todos.filter((x) => x.tipo === 'tela').map((x) => <LeitorTela key={x.id} c={x} />)}
      </div></Paginas>
      {janela}
    </>
  )
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** A meta no telão: o caminho é o que foi escrito à mão ou, nas outras, de onde partiu até hoje. */
function metaNoTelao({ o, m }: MetaNaTela, v?: MetaVista): NoTelao {
  const p = o.p.meta, mudou = mudouMeta(m, v), agora = Date.now(), base = p?.base ?? 0, meta = p?.meta ?? 100, t0 = Math.min(m.desde || agora, agora)
  const hoje = p?.de === 'mao' ? p.atual ?? base : m.rumo != null ? base + ((meta - base) * m.rumo) / 100 : null
  const lidas = p?.de === 'mao' ? Object.values(p.leituras ?? {}).map((x) => ({ t: x.em, v: x.v })) : []
  return { k: 'm:' + m.id, tipo: m.de === 'obra' ? 'Sua obra' : 'Sua meta', nome: m.titulo, valor: m.hoje, tom: tomDoEstado(m.e), mudou, situacao: situacaoMeta(m), frase: `${mudou ? fraseMudou(m, v!) + '. ' : ''}${maiuscula(m.alvo)}.`, acao: 'Entrar na meta',
    linha: hoje == null ? [] : [{ t: t0, v: base }, ...lidas.filter((x) => x.t > t0 && x.t < agora), { t: agora, v: hoje }],
    ...(hoje != null ? { alvo: { v: meta, t: m.prazo, txt: p ? mostrar(p, meta) : '100%', ate: `a meta, até ${noMes(m.prazo)}` } } : {}) }
}
const cartaoNoTelao = (c: CartaoCentral): NoTelao => { const mudou = mudouDesdeVisto(c), e = c.ultimo?.e ?? 'reg', [txt, ...mais] = (c.ultimo?.txt ?? 'Sem leitura').split(' · ')
  return { k: c.id, tipo: c.tipo === 'dado' ? 'Dado público' : NOME_TIPO[c.tipo], nome: c.nome, valor: txt, tom: c.ultimo ? tomDoEstado(e) : '', mudou, situacao: mudou ? `Mudou. Era ${c.visto?.txt}` : mais.length ? maiuscula(mais.join(', ')) : c.ultimo ? NOME_ESTADO[e] : 'Esperando a primeira leitura', frase: c.origem, acao: 'Ver o histórico', linha: (c.pontos ?? []).slice(-60).map((p) => ({ t: p.em, v: p.v })) } }

/** Linha pequena com as últimas mudanças do número. */
function Fio({ c }: { c: CartaoCentral }) {
  const ps = (c.pontos ?? []).slice(-24)
  if (ps.length < 2) return null
  const vs = ps.map((p) => p.v), mn = Math.min(...vs), mx = Math.max(...vs), d = mx - mn || 1
  return <svg className="ca-fio" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden="true"><polyline points={ps.map((p, k) => `${(k / (ps.length - 1)) * 118 + 1},${29 - ((p.v - mn) / d) * 26}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" /></svg>
}
const tirarCartao = async (c: CartaoCentral) => { if (await pedirSenha(`Deixar de acompanhar “${c.nome}”. Sai da Central e o histórico dele aqui é apagado.${c.tipo === 'item' ? ' O comando continua.' : c.tipo === 'reuniao' ? ' A reunião continua.' : ''}`)) tirarDaCentral(c.id) }
/** A meta que já existe para o mesmo número do cartão. */
const metaDoCartao = (c: CartaoCentral, metas: MetaNaTela[]) => (c.tipo === 'dado' ? metas.find(({ o }) => (o.p.indicador ?? o.p.meta?.k) === c.ref)?.m.id : undefined)
/** O cartão pronto para a tela "Qual é a sua meta?", já com o número dele. Linha lida só na página do dado não se atualiza sozinha na meta. */
const preDoCartao = (c: CartaoCentral): PreMeta => ({ ...(c.tipo === 'dado' && !c.ref.startsWith('linha:') ? { k: c.ref } : {}), nome: c.nome, mostra: c.ultimo?.txt, tom: c.ultimo ? tomDoEstado(c.ultimo.e) : '',
  ...((c.tipo === 'dado' || c.tipo === 'tela') && c.ultimo?.v != null ? { valor: c.ultimo.v, u: c.u === '%' ? '%' as const : '' as const, casas: c.casas ?? (Number.isInteger(c.ultimo.v) ? 0 : 1), sentido: c.sentido } : {}) })
function CartaoMeta({ m, v, abrir }: { m: LeituraMeta; v?: MetaVista; abrir: () => void }) {
  const mudou = mudouMeta(m, v), s = mudou ? sentidoMeta(m, v!) : 0, nome = m.de === 'obra' ? 'Sua obra' : 'Sua meta'
  return (
    <article className={`ca-cart ca-cart-meta e-${m.e}${mudou ? ' pisca' : ''}`}>
      <button type="button" className="ca-cart-b" onClick={abrir} aria-label={`${nome}: ${m.titulo}. Hoje ${m.hoje}, ${m.alvo}. ${situacaoMeta(m)}. Entrar`}>
        <small><Icone n={m.de === 'obra' ? 'obra' : 'alvo'} t={14} />{nome}</small>
        <b>{m.titulo}</b>
        <span className="ca-cart-v"><strong>{m.hoje}</strong><small className="ca-cart-alvo">{m.alvo}</small></span>
        <span className="ca-cart-e"><i />{situacaoMeta(m)}</span>
      </button>
      {mudou && <div className={'ca-cart-m' + (s > 0 ? ' subiu' : s < 0 ? ' caiu' : '')}><span>{fraseMudou(m, v!)}</span><button type="button" className="gs-mini" onClick={() => cienteDaMeta(m)}>Ciente</button></div>}
    </article>
  )
}
function Cartao({ c, quem, virar, jaMeta }: { c: CartaoCentral; quem: string; virar: () => void; jaMeta: boolean }) {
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
      <button type="button" className="ca-virar" onClick={virar}><Icone n="alvo" t={15} />{jaMeta ? 'Ver a meta' : 'Virar meta'}</button>
    </article>
  )
}
