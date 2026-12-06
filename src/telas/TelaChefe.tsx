import { useEffect, useState } from 'react'
import { escutarQuemVeMinhaTela, escutarAcessoTelas, escutarItensDoChefe, escutarOrgGabinete, escutarSecretarias, type AcessoTela } from '../lib/dados'
import { atrasado, fechado, nomeTipo, type Item, type Membro } from '../lib/modelo'
import { Titulo } from '../ui'
import { cienciaDoItem } from '../lib/ciencia'
import { MeusComandos } from './ChefeMandou'
import { CardAlfabetizacao } from './DadosPublicos'
import { BotaoRelatorioTela } from './Relatorio'

/*
 * B2-15 (dono, 06/12): a pessoa que o Time ADM autorizou vê a tela do chefe (Prefeito/Governador, Vice ou Secretário)
 * só para acompanhar: comandos dele, números, ciência e dados públicos. Não age em nome do chefe.
 */
export function useAcessoTelas(uid: string) {
  const [l, setL] = useState<AcessoTela[]>([])
  useEffect(() => escutarAcessoTelas(uid, setL), [uid])
  return l
}

export function BotoesTelasChefe({ acessos, ir }: { acessos: AcessoTela[]; ir: (h: string) => void }) {
  return (
    <section className="bloco tc-botoes"><h2>Telas que você acompanha</h2>
      {acessos.map((a) => <button key={a.chefe} className="tc-bt" onClick={() => ir('#tela-chefe/' + a.chefe)}><b>Tela {cargoCurto(a.tipo)} {primeiro(a.nome)}</b><small>só para acompanhar</small></button>)}
    </section>
  )
}
const primeiro = (n: string) => (n || '').trim().split(/\s+/)[0]
const cargoCurto = (t: Membro['tipo']) => { const c = nomeTipo(t); return /^Secret/.test(c) ? 'do(a) Secretário(a)' : `do(a) ${c}` }

export function TelaChefe({ eu, chefe, ir }: { eu: Membro; chefe: string; ir: (h: string) => void }) {
  const acessos = useAcessoTelas(eu.id)
  const a = acessos.find((x) => x.chefe === chefe)
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [gab, setGab] = useState('')
  useEffect(() => escutarSecretarias(setSecs), [])
  useEffect(() => escutarOrgGabinete(setGab), [])
  const [itens, setItens] = useState<(Item & { org: string; org_nome: string })[]>([])
  const chave = [gab, ...secs.map((s) => s.org)].join()
  useEffect(() => {
    if (!a) return
    const orgs = [...(gab ? [{ org: gab, nome: 'Gabinete' }] : []), ...secs]
    if (!orgs.some((o) => o.org === a.org)) orgs.push({ org: a.org, nome: a.org_nome ?? 'Secretaria' })
    return escutarItensDoChefe(chefe, orgs, setItens)
  }, [chefe, a?.org, chave])
  if (!a) return <><Titulo titulo="Tela não liberada" /><p className="dica">O Time ADM ainda não liberou para você a tela deste chefe.</p><button onClick={() => ir('#painel')}>Voltar ao painel</button></>
  const chefeM = { id: chefe, nome: a.nome, tipo: a.tipo, ativo: true } as Membro
  const abertos = itens.filter((i) => !fechado(i))
  const n = { abertos: abertos.length, urg: abertos.filter((i) => i.nivel === 'urgente').length, atr: abertos.filter((i) => atrasado(i)).length, ciencia: abertos.filter((i) => cienciaDoItem(i).faltam.length > 0).length }
  return (
    <>
      <Titulo sobre="SÓ PARA ACOMPANHAR" titulo={`Tela ${cargoCurto(a.tipo)} ${primeiro(a.nome)}`}><BotaoRelatorioTela alvo={() => document.querySelector('.conteudo')} titulo={`Tela ${cargoCurto(a.tipo)} ${a.nome}`} sub="Só para acompanhar" /></Titulo>
      <p className="dica">O Time ADM liberou esta tela para você acompanhar. Você vê o que o chefe vê, mas nada sai em nome dele.</p>
      <div className="tc-nums">
        <span><b>{n.abertos}</b><small>em aberto</small></span>
        <span className={n.urg ? 'verm' : ''}><b>{n.urg}</b><small>urgentes</small></span>
        <span className={n.atr ? 'ouro' : ''}><b>{n.atr}</b><small>atrasados</small></span>
        <span><b>{n.ciencia}</b><small>sem ciência de todos</small></span>
      </div>
      <MeusComandos eu={chefeM} itens={itens.map((i) => ({ ...i, org: i.org }))} ir={ir} semFora titulo={`Comandos ${cargoCurto(a.tipo)}`} />
      <CardAlfabetizacao ir={ir} />
    </>
  )
}

/** O chefe vê quem o Time ADM autorizou a acompanhar a tela dele (B2-15). Só aparece se houver alguém. */
export function QuemVeMinhaTela({ uid }: { uid: string }) {
  const [l, setL] = useState<{ uid: string; nome: string }[]>([])
  useEffect(() => escutarQuemVeMinhaTela(uid, setL), [uid])
  if (!l.length) return null
  return <p className="tc-quem">Acompanham sua tela (liberado pelo Time ADM): <b>{l.map((x) => x.nome).join(', ')}</b></p>
}
