import { entrarNaSecretaria } from '../lib/firebase'
import { SeloCobrado } from './SeloCobrado'
import { useEffect, useState } from 'react'
import { escutarComandosFora, escutarSecretarias } from '../lib/dados'
import { temCentral } from '../lib/central'
import { CIENCIA_DESDE, chefeMeMandou, cienciaDoItem, contagem } from '../lib/ciencia'
import './ciencia.css'
import { jaAndou, atrasado, cargoChefe, euTopo, etiquetaFormato, fechado, monitorado, type Item, type Membro } from '../lib/modelo'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { Icone } from '../icones'

/*
 * B2-05 · Modelo A (dono, 06/12): cartão "Chefe me mandou" no painel de quem recebe.
 * Lista com a faixa da cor da classificação (as mesmas cores do app), quem mandou, prazo e se já deu ciência.
 * Mostra os 5 primeiros; "Ver todos" abre o resto no próprio cartão.
 */
const ROT: Record<string, string> = { urgente: 'URGENTE', media: 'MÉDIA', normal: 'NORMAL' }
const CL: Record<string, string> = { urgente: 'urg', media: 'med', normal: 'nor' }
const dia = (n: number) => new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })

/** B2-08: o mesmo cartão com de="gabinete" vira "Gabinete me mandou" (comandos dos Gabinetes, separados dos do chefe). */
export function ChefeMandou({ eu, itens, membros, ir, de = 'chefe' }: { eu: Membro; itens: Item[]; membros: Membro[]; ir: (h: string) => void; de?: 'chefe' | 'gabinete' }) {
  const [todos, setTodos] = useState(false)
  const lista = chefeMeMandou(itens, membros, eu.id, de)
  // B3-09 (dono 07/12): no painel do Secretário, o chefe é o Prefeito(a)/Governador(a): o nome diz isso
  const nome = de === 'gabinete' ? 'Gabinete me mandou' : eu.tipo === 'secretario' ? `${cargoChefe()} me mandou` : 'Chefe me mandou'
  // limite em toda lista (dono 07/12): 5, "Ver mais" até 10, o resto em Meus comandos
  const ver = lista.slice(0, todos ? 10 : 5)
  return (
    <section className="bloco cm">
      <h2 className="cm-cab">{nome}{lista.length > 0 && <span className="cm-n">{lista.length}</span>}<BotaoRelatorio classe="cm-rel" rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={(d) => relatorioItens(lista, d, nome, eu.nome)} /></h2>
      {!lista.length && <p className="vazio">Nenhum comando {de === 'gabinete' ? 'do gabinete' : eu.tipo === 'secretario' ? `do(a) ${cargoChefe()}` : 'do chefe'} em aberto para você.</p>}
      {lista.length > 0 && <div className="ci-cont cm-cont">{contagem(lista).map((c) => <span key={c.k} className={CL[c.k]}>{c.t(c.n)}</span>)}</div>}
      {ver.map((i) => (
        <button key={i.id} className={'cm-it ' + CL[i.nivel]} onClick={() => ir('#item/' + i.id)}>
          <span className="cm-tags"><span className={'ci-tag ' + CL[i.nivel]}>{ROT[i.nivel]}</span>{i.formato !== 'simples' && <span className="ci-tag fmt">{etiquetaFormato(i)}</span>}<SeloCobrado i={i} curto /></span>
          <b>{i.titulo}</b>
          <small>{i.criador_assinatura || i.criador_nome} · prazo {dia(i.prazo)} · {i.ciencias?.[eu.id] ? <em className="cm-ok">ciência dada</em> : <em className="cm-sem">sem ciência</em>}</small>
        </button>
      ))}
      {lista.length > 5 && <button className="cm-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver mais (${Math.min(lista.length, 10) - 5})`}</button>}
      {todos && lista.length > 10 && <button className="cm-mais" onClick={() => ir('#caixa/abertos')}>Ver todos ({lista.length}) em Meus comandos</button>}
    </section>
  )
}

/*
 * B2-06 (dono, 06/12): cartão "Meus comandos" no painel de quem manda (chefes, secretários, gabinetes).
 * Mesmo visual do B2-05: os comandos que eu enviei e estão abertos, com para quem foi, classificação, prazo,
 * andamento e ciência. Atrasados primeiro.
 */
const PESO: Record<string, number> = { urgente: 3, media: 2, normal: 1 }
export const situacao = (i: Item) => (i.status === 'andamento' || i.iniciado_em || (i.formato !== 'simples' && jaAndou(i)) ? 'em andamento' : 'não iniciado')
export function paraQuem(i: Item) {
  const n = Object.values(i.participantes ?? {}).filter((p) => p.papel === 'destino').map((p) => (p.nome || '').trim().split(/\s+/)[0])
  return n.length ? (n.length > 2 ? `${n.slice(0, 2).join(', ')} +${n.length - 2}` : n.join(' e ')) : 'sem destino'
}

/** semFora: os itens já vêm de todos os órgãos (tela do chefe vista por outra pessoa, B2-15); somenteVer muda o título. */
export function MeusComandos({ eu, itens, ir, semFora, titulo = 'Meus comandos' }: { eu: Membro; itens: (Item & { org?: string; org_nome?: string })[]; ir: (h: string) => void; semFora?: boolean; titulo?: string }) {
  const [todos, setTodos] = useState(false)
  const agora = Date.now()
  // B2-13: o topo também vê os comandos que mandou direto para as secretarias
  const topo = euTopo(eu) && !semFora
  const [fora, setFora] = useState<(Item & { org?: string; org_nome?: string })[]>([])
  useEffect(() => {
    if (!topo) return
    let fim = () => {}
    const fimSecs = escutarSecretarias((secs) => { fim(); fim = escutarComandosFora(eu.id, secs, setFora) })
    return () => { fimSecs(); fim() }
  }, [topo, eu.id])
  const lista: (Item & { org?: string; org_nome?: string })[] = [...itens, ...fora].filter((i) => i.criador === eu.id && !fechado(i) && !(temCentral(eu) && monitorado(i))) // monitoramento e obra ficam na Central (dono 23/12)
    .sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || PESO[b.nivel] - PESO[a.nivel] || a.prazo - b.prazo)
  const atrasados = lista.filter((i) => atrasado(i, agora)).length
  const ver = todos ? lista : lista.slice(0, 5)
  return (
    <section className="bloco cm">
      <h2 className="cm-cab">{titulo}{lista.length > 0 && <span className="cm-n">{lista.length}</span>}<BotaoRelatorio classe="cm-rel" rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={(d) => relatorioItens(lista, d, titulo, eu.nome)} /></h2>
      {!lista.length && <p className="vazio">{semFora ? 'Nenhum comando em aberto.' : 'Nenhum comando seu em aberto.'}</p>}
      {lista.length > 0 && <div className="ci-cont cm-cont">
        {atrasados > 0 && <span className="atr">{atrasados} atrasado{atrasados > 1 ? 's' : ''}</span>}
        {contagem(lista).map((c) => <span key={c.k} className={CL[c.k]}>{c.t(c.n)}</span>)}
      </div>}
      {ver.map((i) => {
        const c = cienciaDoItem(i), atr = atrasado(i, agora)
        return (
          <button key={(i.org ?? '') + i.id} className={'cm-it ' + CL[i.nivel]} onClick={() => (i.org && !semFora && topo ? abrirNaSecretaria(i.org, i.id) : ir(i.org ? `#fora/${i.org}/${i.id}` : '#item/' + i.id))}>
            <span className="cm-tags"><span className={'ci-tag ' + CL[i.nivel]}>{ROT[i.nivel]}</span>{atr && <span className="ci-tag atr">ATRASADO</span>}{i.formato !== 'simples' && <span className="ci-tag fmt">{etiquetaFormato(i)}</span>}<SeloCobrado i={i} curto /></span>
            <b>{i.titulo}</b>
            <small>Para {paraQuem(i)}{i.org_nome ? ` (${i.org_nome})` : ''} · prazo {dia(i.prazo)} · {situacao(i)}</small>
            {c.total > 0 && i.criado_em >= CIENCIA_DESDE && <small>Ciência: <em className={c.faltam.length ? 'cm-sem' : 'cm-ok'}>{c.deram.length} de {c.total}</em>{c.faltam.length > 0 && c.faltam.length <= 2 ? ` · falta ${c.faltam.map((n) => n.split(' ')[0]).join(' e ')}` : ''}</small>}
          </button>
        )
      })}
      {lista.length > 5 && <button className="cm-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver todos (${lista.length})`}</button>}
    </section>
  )
}

/** B2-16: o chefe do topo abre o comando de outra secretaria na tela completa (entra na secretaria). */
function abrirNaSecretaria(org: string, id: string) {
  entrarNaSecretaria(org); location.hash = '#item/' + id; location.reload()
}
