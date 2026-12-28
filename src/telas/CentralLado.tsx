/*
 * Central, dentro da meta: o projeto aberto ao lado do caminho (dono 25/12, Modelo C "Caminho com o projeto ao lado"). O caminho de sempre
 * continua; ao tocar num projeto aparece aqui quem cuida e cada etapa com a prova, quem mandou e quando.
 * Nada é digitado de novo: são as etapas e as provas do próprio projeto. A tela inteira dele continua a um toque.
 */
import { abrirNaFoto, filmeDaEtapa, noToque } from '../lib/filmeFotos'
import { useEffect, useRef, useState } from 'react'
import { Ajuda } from './Ajuda'
import { Icone } from '../icones'
import { diasSemNovidade, porQue, situacaoProjeto } from '../lib/arvore'
import { adicionarEtapa, moverEtapa, mudarTextoEtapa, recomecarEtapas, tirarEtapa } from '../lib/dados'
import { listaCartoes, type EtapaV } from '../lib/etapas'
import { ehDoTime } from '../lib/etapaTime'
import type { ProjetoG } from '../lib/gestao'
import { ehChefe, ehResponsavel, euTopo, fechado, responsaveisDe, type Item, type Membro } from '../lib/modelo'
import { deQuemCobrar, listaNomes, temQuemCuide } from '../lib/responsaveis'
import { Avatar, useAcao } from '../ui'
import { Cobranca } from './CentralArvore'
import { DoisToques, Mover, Mudavel } from './Etapas'
import { ResumoDaEtapa } from './EtapaDoTime'
import { EscolherResponsavel } from './Responsaveis'
import { Paginas } from './TelaFixa'

const dia = (t: number) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? 'hoje' : `em ${d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) })}` }
const foto = (a: { tipo: string }) => a.tipo?.startsWith('image/')
const o1 = (n?: string) => (n ?? '').split(/[ ,(]/)[0]

function Etapa({ e, k, agora, parado, cobrar }: { e: EtapaV; k: number; /** é a etapa da vez */ agora: boolean; parado: number; cobrar?: { nome: string; f: () => void } }) {
  const f = e.feito, anexos = f?.prova?.anexos ?? [], imagem = anexos.find(foto), docs = anexos.filter((a) => !foto(a)), fotos = anexos.length - docs.length
  const mandou = [fotos && (fotos === 1 ? 'a foto' : `${fotos} fotos`), docs.length && (docs.length === 1 ? 'o documento' : `${docs.length} documentos`)].filter(Boolean).join(' e ')
  return (
    <li className={f ? 'feita' : agora ? (parado > 7 ? 'agora parada' : 'agora') : 'depois'}>
      <i>{f ? <Icone n="ok" t={16} /> : k + 1}</i>
      <div><b>{e.texto}</b><small>{f ? `${f.nome} ${mandou ? `mandou ${mandou}` : 'concluiu'} ${dia(f.em)}` : agora ? (parado > 7 ? `Ninguém informou há ${parado} dias` : 'É a etapa de agora') : 'Vem depois'}</small>{f?.prova?.texto && <p>{f.prova.texto}</p>}</div>
      {imagem ? <a className="cl-foto" href={imagem.url} target="_blank" rel="noreferrer" onClick={noToque(() => abrirNaFoto('Prova da etapa', [filmeDaEtapa(e)], imagem.url))}><img src={imagem.url} alt={`Foto de ${e.texto}`} loading="lazy" />{fotos > 1 && <span>+{fotos - 1}</span>}</a> : docs[0] ? <a className="gs-sec" href={docs[0].url} target="_blank" rel="noreferrer"><Icone n="documento" t={15} />Abrir</a>
        : agora && cobrar && <button type="button" className="gs-prim" onClick={cobrar.f}>Cobrar {cobrar.nome}<Ajuda chave="g5-lado-cobrar" /></button>}
    </li>
  )
}

/** Montar as etapas ali mesmo (dono 25/12: "isso tem que ser uma construção; os responsáveis vão colocando as etapas; o chefe também pode editar"). */
function MontarEtapas({ item, comecou, pronto }: { item: Item; /** pôs a primeira: continua montando */ comecou: () => void; pronto?: () => void }) {
  const { ocupado, executar, Mensagens } = useAcao(), [nova, setNova] = useState(''), campo = useRef<HTMLInputElement>(null)
  const cs = listaCartoes(item.etapas), total = cs.reduce((s, c) => s + c.etapas.length, 0), feitas = cs.reduce((s, c) => s + c.feitas, 0), ultimo = cs[cs.length - 1]?.id ?? ''
  const por = () => { const t = nova.trim(); if (!t || ocupado) return; comecou(); void executar(async () => { await adicionarEtapa(item, ultimo, t); setNova(''); campo.current?.focus() }) }
  return (
    <div className="cl-montar">
      {!total && <p className="gs-mut">Este projeto começa vazio. Você e os responsáveis põem as etapas, na ordem que quiserem.</p>}
      <Mensagens />
      {total > 0 && <Paginas niveis={2} nome="Páginas das etapas"><ol className="cl-etapas">{cs.flatMap((c) => c.etapas.map((e, n) => (
        <li key={e.id} className={e.feito ? 'feita' : 'depois'}><i>{e.feito ? <Icone n="ok" t={16} /> : e.n}</i>
          {e.feito ? <div><b>{e.texto}</b><small>Já concluída</small></div> : <Mudavel valor={e.texto} rotulo={`Texto da etapa ${e.n}`} max={200} mudar={(t) => void executar(() => mudarTextoEtapa(item, e, t))} />}
          <span className="cl-mexe"><Mover e={e} n={n} total={c.etapas.length} mover={(x, para) => void executar(() => moverEtapa(item, x, para))} />{!e.feito && <DoisToques className="x" rotulo={`Tirar a etapa ${e.texto}`} conf="Tirar?" acao={() => void executar(() => tirarEtapa(item, e))} />}</span>
        </li>)))}</ol></Paginas>}
      <form className="cl-nova" onSubmit={(e) => { e.preventDefault(); por() }}>
        <input ref={campo} className="gs-campo" value={nova} maxLength={200} aria-label="Nova etapa" placeholder={total ? 'Escreva mais uma etapa' : 'Escreva a primeira etapa'} onChange={(e) => setNova(e.target.value)} />
        <button className="gs-prim" disabled={!nova.trim() || ocupado}>Pôr</button>
      </form>
      {total > 0 && <div className="cl-fim">{pronto && <button type="button" className="gs-sec" onClick={pronto}>Pronto</button>}{total > 1 && !feitas && <Zerar f={() => void executar(() => recomecarEtapas(item))} />}</div>}
    </div>
  )
}
function Zerar({ f }: { f: () => void }) {
  const [conf, setConf] = useState(false)
  return <button type="button" className="gs-link" onClick={() => (conf ? (setConf(false), f()) : setConf(true))} onBlur={() => setConf(false)}>{conf ? 'Tirar todas mesmo?' : 'Tirar todas e começar do zero'}</button>
}

export function ProjetoAoLado({ x, eu, membros, abrir, verEtapa, fechar }: { /** a cena da etapa, com a estrada de cada pessoa */ verEtapa: () => void; x: ProjetoG; eu: Membro; membros: Membro[]; /** a tela inteira do projeto */ abrir: () => void; fechar: () => void }) {
  const [fazendo, setFazendo] = useState<'cobrar' | 'resp' | 'etapas' | null>(null), [aviso, setAviso] = useState('')
  const caixa = useRef<HTMLElement>(null), f = useRef(fechar); f.current = fechar
  useEffect(() => { caixa.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) f.current() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const agora = Date.now(), s = situacaoProjeto(x, agora), parado = diasSemNovidade(x, agora), tem = temQuemCuide(x.i), outros = deQuemCobrar(x.i, eu.id), aberto = !fechado(x.i)
  const podeMontar = aberto && (x.i.criador === eu.id || ehResponsavel(x.i, eu.id) || ehChefe(eu.tipo) || euTopo(eu) || Boolean(eu.adm || eu.dono))
  const etapas = listaCartoes(x.i.etapas).flatMap((c) => c.etapas), vez = etapas.findIndex((e) => !e.feito)
  const resp = Object.entries(responsaveisDe(x.i)).filter(([id]) => id !== x.i.criador)
  const conversa = Object.values(x.i.registros ?? {}).filter((r) => r.tipo === 'comentario' && r.texto).sort((a, b) => b.em - a.em)[0]
  const fim = (t?: string) => { setFazendo(null); if (t) setAviso(t) }, comecar = (q: 'cobrar' | 'resp' | 'etapas') => { setAviso(''); setFazendo(q) }
  return (
    <aside className={'cl e-' + s.e} aria-label={x.i.titulo} tabIndex={-1} ref={caixa}>
      <header><h2>{x.i.titulo}</h2><strong>{x.l.feito}%</strong><button type="button" className="gs-x" aria-label="Fechar o projeto" onClick={fechar}><Icone n="fechar" t={18} /></button></header>
      <div className="cl-gente">
        {tem ? <span>{resp.length > 0 && <span className="cl-fila">{resp.slice(0, 4).map(([id, nome]) => <span key={id} title={nome}><Avatar nome={nome} uid={id} /></span>)}</span>}<span><b>{listaNomes(resp.length ? resp.map(([, n]) => n) : outros)}</b> {(resp.length || outros.length) > 1 ? 'são responsáveis' : 'é responsável'}</span>{aberto && <button type="button" className="gs-link" onClick={() => comecar('resp')}>Mudar</button>}</span>
          : aberto && <button type="button" className="gs-prim" onClick={() => comecar('resp')}><Icone n="pessoa" t={16} />Escolher os responsáveis<Ajuda chave="g5-lado-resp" /></button>}
      </div>
      {aviso && <p className="ca-aviso" role="status">{aviso}</p>}
      {fazendo === 'resp' ? <EscolherResponsavel item={x.i} eu={eu} membros={membros} fechar={fim} />
        : fazendo === 'cobrar' ? <Cobranca x={x} eu={eu} para={outros} fechar={fim} />
        : ehDoTime(x.i) && tem ? <ResumoDaEtapa item={x.i} eu={eu} abrir={verEtapa} />
        : podeMontar && (fazendo === 'etapas' || !etapas.length) ? <MontarEtapas item={x.i} comecou={() => setFazendo('etapas')} pronto={fazendo === 'etapas' ? () => setFazendo(null) : undefined} />
        : etapas.length ? <Paginas niveis={2} ver={String(vez)} nome="Páginas das etapas"><ol className="cl-etapas">{etapas.map((e, k) => <Etapa key={e.id} e={e} k={k} agora={k === vez && aberto} parado={parado} cobrar={tem && outros.length ? { nome: o1(x.i.responsavel_nome) || 'a equipe', f: () => comecar('cobrar') } : undefined} />)}</ol></Paginas>
        : <p className="gs-mut cl-sem">Os responsáveis ainda vão pôr as etapas deste projeto.</p>}
      {!fazendo && <footer>
        {conversa ? <p><b>Última conversa</b>{o1(conversa.nome)}, {dia(conversa.em)}: “{conversa.texto!.length > 160 ? conversa.texto!.slice(0, 157).trimEnd() + '…' : conversa.texto}”</p> : <p>{porQue(x, agora).causa}</p>}
        <span className="cl-bts">{podeMontar && !ehDoTime(x.i) && etapas.length > 0 && <button type="button" className="gs-sec" onClick={() => comecar('etapas')}><Icone n="lapis" t={15} />Mudar as etapas</button>}
        <button type="button" className="gs-sec" onClick={abrir}>Abrir o projeto inteiro</button></span>
      </footer>}
    </aside>
  )
}
