/*
 * Central, dentro da meta: o projeto aberto ao lado do caminho (dono 25/12, Modelo C "Caminho com o projeto ao lado"). O caminho de sempre
 * continua; ao tocar num projeto aparece aqui quem cuida, quem acompanha e cada etapa com a prova, quem mandou e quando.
 * Nada é digitado de novo: são as etapas e as provas do próprio projeto. A tela inteira dele continua a um toque.
 */
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../icones'
import { diasSemNovidade, porQue, situacaoProjeto } from '../lib/arvore'
import { listaCartoes, type EtapaV } from '../lib/etapas'
import type { ProjetoG } from '../lib/gestao'
import { fechado, quemAcompanha, type Membro } from '../lib/modelo'
import { deQuemCobrar, temQuemCuide } from '../lib/responsaveis'
import { Avatar } from '../ui'
import { Cobranca } from './CentralArvore'
import { EscolherQuemAcompanha, EscolherResponsavel } from './Responsaveis'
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
      {imagem ? <a className="cl-foto" href={imagem.url} target="_blank" rel="noreferrer"><img src={imagem.url} alt={`Foto de ${e.texto}`} loading="lazy" />{fotos > 1 && <span>+{fotos - 1}</span>}</a> : docs[0] ? <a className="gs-sec" href={docs[0].url} target="_blank" rel="noreferrer"><Icone n="documento" t={15} />Abrir</a>
        : agora && cobrar && <button type="button" className="gs-prim" onClick={cobrar.f}>Cobrar {cobrar.nome}</button>}
    </li>
  )
}

export function ProjetoAoLado({ x, eu, membros, abrir, fechar }: { x: ProjetoG; eu: Membro; membros: Membro[]; /** a tela inteira do projeto */ abrir: () => void; fechar: () => void }) {
  const [fazendo, setFazendo] = useState<'cobrar' | 'resp' | 'gente' | null>(null), [aviso, setAviso] = useState('')
  const caixa = useRef<HTMLElement>(null), f = useRef(fechar); f.current = fechar
  useEffect(() => { caixa.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) f.current() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const agora = Date.now(), s = situacaoProjeto(x, agora), parado = diasSemNovidade(x, agora), tem = temQuemCuide(x.i), outros = deQuemCobrar(x.i, eu.id), aberto = !fechado(x.i)
  const etapas = listaCartoes(x.i.etapas).flatMap((c) => c.etapas), vez = etapas.findIndex((e) => !e.feito), acompanham = quemAcompanha(x.i)
  const resp = Object.keys(x.i.responsaveis ?? {})[0] ?? x.i.responsavel
  const conversa = Object.values(x.i.registros ?? {}).filter((r) => r.tipo === 'comentario' && r.texto).sort((a, b) => b.em - a.em)[0]
  const fim = (t?: string) => { setFazendo(null); if (t) setAviso(t) }, comecar = (q: 'cobrar' | 'resp' | 'gente') => { setAviso(''); setFazendo(q) }
  return (
    <aside className={'cl e-' + s.e} aria-label={x.i.titulo} tabIndex={-1} ref={caixa}>
      <header><h2>{x.i.titulo}</h2><strong>{x.l.feito}%</strong><button type="button" className="gs-x" aria-label="Fechar o projeto" onClick={fechar}><Icone n="fechar" t={18} /></button></header>
      <div className="cl-gente">
        {tem ? <span>{resp && <Avatar nome={x.i.responsavel_nome ?? ''} uid={resp} />}<span><b>{x.i.responsavel_nome || outros.join(', ')}</b> é responsável</span>{aberto && <button type="button" className="gs-link" onClick={() => comecar('resp')}>Trocar</button>}</span>
          : aberto && <button type="button" className="gs-prim" onClick={() => comecar('resp')}><Icone n="pessoa" t={16} />Escolher o responsável</button>}
        <span>{acompanham.length > 0 && <><span className="cl-fila">{acompanham.slice(0, 4).map(([id, p]) => <span key={id} title={p.nome}><Avatar nome={p.nome} uid={id} /></span>)}</span><span title={acompanham.map(([, p]) => p.nome).join(', ')}>{acompanham.length === 1 ? `${o1(acompanham[0][1].nome)} acompanha` : `${acompanham.length} acompanham`}</span></>}{aberto && <button type="button" className="gs-link" onClick={() => comecar('gente')}>{acompanham.length ? 'Pôr mais gente' : 'Pôr quem acompanha'}</button>}</span>
      </div>
      {aviso && <p className="ca-aviso" role="status">{aviso}</p>}
      {fazendo === 'resp' ? <EscolherResponsavel item={x.i} eu={eu} membros={membros} fechar={fim} />
        : fazendo === 'gente' ? <EscolherQuemAcompanha item={x.i} eu={eu} membros={membros} fechar={fim} />
        : fazendo === 'cobrar' ? <Cobranca x={x} eu={eu} para={outros} fechar={fim} />
        : etapas.length ? <Paginas niveis={2} ver={String(vez)} nome="Páginas das etapas"><ol className="cl-etapas">{etapas.map((e, k) => <Etapa key={e.id} e={e} k={k} agora={k === vez && aberto} parado={parado} cobrar={tem && outros.length ? { nome: o1(x.i.responsavel_nome) || 'a equipe', f: () => comecar('cobrar') } : undefined} />)}</ol></Paginas>
        : <p className="gs-mut cl-sem">{x.i.etapas?.ia && ['pedida', 'gerando'].includes(x.i.etapas.ia.estado) ? 'O Nosso Time está escrevendo as etapas deste projeto.' : 'Este projeto ainda não tem etapas. Abra o projeto para escrever.'}</p>}
      {!fazendo && <footer>
        {conversa ? <p><b>Última conversa</b>{o1(conversa.nome)}, {dia(conversa.em)}: “{conversa.texto!.length > 160 ? conversa.texto!.slice(0, 157).trimEnd() + '…' : conversa.texto}”</p> : <p>{porQue(x, agora).causa}</p>}
        <button type="button" className="gs-sec" onClick={abrir}>Abrir o projeto inteiro</button>
      </footer>}
    </aside>
  )
}
