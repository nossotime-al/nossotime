import { filmeDoComando } from '../lib/filmeFotos'
import { useEffect, useState } from 'react'
import { cobrar, escutarItemFora, escutarPessoasDe, escutarSecretarias, marcarPeloArroba, registrar, type SecretarioInst } from '../lib/dados'
import { atrasado, etiquetaFormato, euTopo, fechado, podeMarcar, quando, rotuloItem, type Item, type Membro } from '../lib/modelo'
import { Anexos, ComArroba, TextoComArroba, Titulo, useAcao } from '../ui'
import { marcadosNoTexto } from '../lib/arroba'
import { CarimboCiencia } from './Ciencia'
import { StatusCobrancas } from './Cobranca'
import { Ajuda } from './Ajuda'

/*
 * B2-13 (dono, 06/12: comando direto): o comando que o Prefeito/Governador, um Vice ou o Gabinete deles mandou para
 * alguém de outra secretaria fica lá; aqui quem mandou acompanha (andamento, ciência, histórico), cobra e comenta.
 */
export function ItemFora({ eu, org, id, nomeOrg, ir }: { eu: Membro; org: string; id: string; nomeOrg: string; ir: (h: string) => void }) {
  const [i, setI] = useState<Item | null | undefined>(undefined)
  const [texto, setTexto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  useEffect(() => escutarItemFora(org, id, setI), [org, id])
  // B2-21: @ no comentário marca gente; dono 27/12 17h14: o topo marca qualquer pessoa, de qualquer secretaria
  const topo = euTopo(eu), [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  useEffect(() => (topo ? escutarSecretarias(setSecs) : undefined), [topo])
  const [pessoas, setPessoas] = useState<SecretarioInst[]>([])
  useEffect(() => escutarPessoasDe([{ org, nome: nomeOrg }, ...secs.filter((s) => s.org !== org)], (l) => setPessoas(l.filter((m, k) => l.findIndex((x) => x.id === m.id) === k))), [org, nomeOrg, secs])
  const paraArroba = pessoas.filter((m) => m.id !== eu.id && (podeMarcar(eu, m) || i?.participantes?.[m.id]))
  if (i === undefined) return <p className="dica">Carregando…</p>
  if (!i) return <><Titulo titulo="Comando não encontrado" /><button onClick={() => ir('#painel')}>Voltar ao painel</button></>
  const regs = Object.values(i.registros ?? {}).sort((a, b) => b.em - a.em)
  const meu = i.criador === eu.id
  return (
    <>
      <Titulo sobre={`${rotuloItem(i)} · ${nomeOrg}`} titulo={i.titulo} />
      <Mensagens />
      <section className="bloco painel">
        <p className="linha-botoes">
          <span className={'tag' + (i.nivel === 'urgente' ? ' u' : '')}>{i.nivel === 'urgente' ? 'URGENTE' : i.nivel === 'media' ? 'Média' : 'Normal'}</span>
          {atrasado(i) && <span className="tag a">ATRASADO</span>}
          {i.formato !== 'simples' && <span className="tag">{etiquetaFormato(i)}</span>}
          <span className="tag">{fechado(i) ? 'Fechado' : i.status === 'andamento' || i.iniciado_em ? 'Em andamento' : 'Não iniciado'}</span>
        </p>
        <p>{i.descricao ? <ComArroba texto={i.descricao} /> : 'Sem descrição.'}</p>
        <small className="dica">Prazo {quando(i.prazo)} · com {Object.values(i.participantes ?? {}).map((p) => p.nome).join(', ') || '—'}</small>
        <CarimboCiencia i={i} />
        <StatusCobrancas item={i} />
      </section>
      {meu && !fechado(i) && <section className="bloco painel">
        <TextoComArroba rows={2} valor={texto} mudar={setTexto} pessoas={paraArroba} placeholder="Escreva um comentário ou uma cobrança (use @ para marcar)" />
        <p className="linha-botoes">
          <button disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await registrar(i, eu, { tipo: 'comentario', texto: texto.trim() }, {}, org); const mc = marcadosNoTexto(texto, paraArroba); if (mc.length) await marcarPeloArroba(i, eu, mc, texto.trim(), org); setTexto('') })}>Comentar<Ajuda chave="comentar" /></button>
          <button className="primario" disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await cobrar(i, eu, texto, org); setTexto('') })}>Cobrar<Ajuda chave="cobrar" /></button>
        </p>
      </section>}
      <section className="bloco"><h2>Histórico</h2>
        {regs.map((r, k) => <div key={k} className="registro"><b>{r.nome}</b> <small>{quando(r.em)}</small>{r.texto && <p><ComArroba texto={r.texto} /></p>}{r.pct !== undefined && <small>{r.pct}%</small>}<Anexos lista={r.anexos} filme={() => filmeDoComando(i)} titulo={i.tipo === 'comando' ? 'Fotos do comando' : 'Fotos da tarefa'} /></div>)}
        {!regs.length && <p className="dica">Ainda sem registros.</p>}
        {i.fechamento && <div className="registro"><b>{i.fechamento.nome}</b> <small>fechou em {quando(i.fechamento.em)}</small><p>{i.fechamento.texto}</p><Anexos lista={i.fechamento.anexos} filme={() => filmeDoComando(i)} titulo={i.tipo === 'comando' ? 'Fotos do comando' : 'Fotos da tarefa'} /></div>}
      </section>
    </>
  )
}
