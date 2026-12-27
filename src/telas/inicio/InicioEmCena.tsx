import { abrirTimi, BotaoTimi } from '../Assessor'
import { useEffect, useMemo, useState } from 'react'
import { Icone } from '../../icones'
import { temCentral } from '../../lib/central'
import { BotaoVigiar, vigiaDoItem } from '../NaCentral'
import { atasParaFazer } from '../../lib/ata'
import * as I from '../../lib/inicio'
import { comNumeros } from '../../lib/layoutInicio'
import type { Item, Membro, Reuniao } from '../../lib/modelo'
import { abrirFolha } from '../Folha'
import { BarraDaCena, BotoesDoPainel } from './Barra'
import { CenaDados, type ItemCena } from './CenaDados'
import { BotaoVideo } from '../BotaoVideo'
import { useFerramentas } from './ferramentas'
import { BotaoLayout, JanelaAgir, useAgenda, type Agir, type QuadroInicio } from './Inicio'
import { Ajuda } from '../Ajuda'

/*
 * A página principal em Órbita, Degraus, Cidade e Capa (dono 24/12 10h52: "coloque 8... para não deixar a página incompleta"). É a mesma cena dos
 * dados públicos: cada comando é um número, com o prazo no lugar do valor. Cobrar, dar mais prazo, abrir, agenda e pedidos, tudo continua.
 */
const primeiro = (n?: string) => (n ?? '').trim().split(/\s+/)[0] ?? ''

export function InicioEmCena({ quadro, eu, itens, reunioes, ir, palavra, pct, podeMandar, pedidos, verPedidos, central }: {
  quadro: QuadroInicio; eu: Membro; itens: Item[]; reunioes: Reuniao[]; ir: (h: string) => void; palavra: I.Palavra; pct: number; podeMandar: boolean; pedidos: number; verPedidos: () => void; /** vê a Central: o cartão das reuniões dela fica a um toque (dono 25/12) */ central?: boolean
}) {
  const f = useFerramentas(), vista = comNumeros(quadro.layout) ? quadro.layout : 'orbita'
  const [agora, setAgora] = useState(Date.now), [agir, setAgir] = useState<Agir | null>(null), [feito, setFeito] = useState('')
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 6e4); return () => clearInterval(t) }, [])
  useEffect(() => { if (!feito) return; const t = setTimeout(() => setFeito(''), 5000); return () => clearTimeout(t) }, [feito])
  const compromissos = useAgenda(eu, reunioes, agora, ir)
  const convites = reunioes.filter((r) => r.status !== 'encerrada' && r.participantes?.[eu.id]?.status === 'convidado').length
  const paraFazer = atasParaFazer(eu.id, reunioes), atas = paraFazer.length
  const fila = useMemo(() => I.emOrdem(itens), [itens]), porId = new Map(fila.map((i) => [i.id, i]))
  const gere = (i: Item) => i.criador === eu.id || podeMandar, cobravel = (i: Item) => gere(i) && Object.keys(i.participantes ?? {}).some((id) => id !== eu.id)
  // do mais atrasado ao mais folgado
  const cena: ItemCena[] = fila.map((i): ItemCena => {
    const q = I.quemResponde(i), g = I.grupoDe(i, agora), valor = I.maiuscula(I.rotuloPrazo(i.prazo, agora).replace(/ de atraso$/, '').replace(/^vence /, ''))
    return { k: i.id, nome: i.titulo, valor, detalhe: [/^\d/.test(valor) && (i.prazo < agora ? 'de atraso' : 'para o prazo'), q?.nome].filter(Boolean).join(' · '), tom: g === 0 ? 'ruim' : g === 1 ? 'atencao' : 'bom', seta: '',
      acao: cobravel(i) ? `Cobrar ${primeiro(q?.nome)}`.trim() : 'Abrir', lido: { u: 'n', prev: {}, frase: `${I.prazoFalado(i.prazo, agora)} ${q?.nome ? `${q.nome} responde.` : ''}`.trim() } }
  })
  const tocar = (x: ItemCena) => {
    const i = porId.get(x.k); if (!i) return
    if (!cobravel(i)) return abrirFolha({ tipo: 'item', item: i })
    setAgir({ tipo: 'cobrar', itens: [i], nome: I.quemResponde(i)?.nome })
  }
  const maisBotoes = (x: ItemCena) => {
    const i = porId.get(x.k); if (!i) return null
    return <>
      {i.pedido_etapas && gere(i) && <button type="button" className="ini-bt" onClick={() => ir('#item/' + i.id)}>Responder o pedido de etapas</button>}
      {i.pedido_prazo && gere(i) ? <button type="button" className="ini-bt" onClick={() => ir('#item/' + i.id)}>Responder o pedido de prazo</button> : gere(i) && <button type="button" className="ini-bt" onClick={() => setAgir({ tipo: 'prazo', itens: [i] })}>Dar mais prazo</button>}
      {cobravel(i) && <button type="button" className="ini-bt" onClick={() => ir('#item/' + i.id)}>Abrir</button>}
      {temCentral(eu) && i.formato === 'simples' && <BotaoVigiar classe="ini-bt" v={vigiaDoItem(i, eu)} />}
    </>
  }
  const frase = I.fraseEstrada(itens, agora, 0, palavra)
  const parar = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div className="ini-em-cena" onTouchStart={parar} onTouchEnd={parar} onPointerDown={parar} onPointerUp={parar} onWheel={parar}>
      <CenaDados vista={vista} itens={cena} chave="inicio" titulo={frase.t} agir={tocar} extra={maisBotoes}
        alto={<BarraDaCena pagina={1} sino={quadro.sino} menu={quadro.menu} ir={ir}>
          <BotaoTimi classe="ini-bt cheio" />
          <BotaoVideo />
          {f?.verBlocos && <button type="button" className="ini-bt" title="Meus blocos desta página" onClick={f.verBlocos}><Icone n="unidades" t={19} /><span>Blocos</span><b className="ini-n">{f.quantos}</b><Ajuda chave="g6-inicio-blocos" /></button>}
          <BotoesDoPainel />
          <BotaoLayout layout={quadro.layout} />
        </BarraDaCena>}
        pe={<nav className="cd-assuntos" aria-label="Também hoje">
          {!itens.length && <button type="button" onClick={abrirTimi}>Pedir ao Timi</button>}
          {convites > 0 && <button type="button" onClick={() => ir('#reunioes')}>{convites === 1 ? 'Um convite de reunião' : `${I.maiuscula(I.extenso(convites))} convites de reunião`}</button>}
          {atas > 0 && <button type="button" onClick={() => ir('#reuniao/' + paraFazer[0].id)}>{atas === 1 ? 'Você faz a ata de uma reunião' : `Você faz ${atas} atas`}</button>}
          {central && <button type="button" onClick={() => dispatchEvent(new CustomEvent('nt-ver-bloco', { detail: 'reunioes-central' }))}>Reuniões da Central</button>}
          {pedidos > 0 && <button type="button" onClick={verPedidos}>{pedidos === 1 ? 'Um pedido de outra secretaria' : `${I.maiuscula(I.extenso(pedidos))} pedidos de outras secretarias`}</button>}
          {compromissos.slice(0, 3).map((c) => <button key={c.k} type="button" onClick={c.abrir}>{c.viva ? 'Agora' : I.diasDeCalendario(c.em, agora) === 0 ? new Date(c.em).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: 'numeric', minute: '2-digit' }) : I.maiuscula(I.diaFalado(I.diasDeCalendario(c.em, agora), agora))}<i>{c.t}</i></button>)}
          <button type="button" onClick={() => ir('#caixa/abertos')}>No prazo<i>{pct}%</i></button>
        </nav>} />
      {agir && <JanelaAgir a={agir} eu={eu} agora={agora} fechar={(t) => { setAgir(null); if (t) setFeito(t) }} />}
      {feito && <p className="ini ini-feito-solto" role="status">{feito}</p>}
    </div>
  )
}
