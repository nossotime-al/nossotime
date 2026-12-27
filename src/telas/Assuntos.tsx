/*
 * Sugestão 9 (dono, 14/12): assuntos nos cartões, desenho A (etiquetas), escolhido pelo dono em 14/12.
 * Tudo aqui recebe dados prontos por props (sem banco); a ligação com o banco está em src/lib/usarAssuntos.ts.
 */
import { useId, useMemo, useState } from 'react'
import { Icone } from '../icones'
import {
  ASSUNTOS_SUGERIDOS, CORES_ASSUNTO, MAX_ASSUNTOS_ITEM, alternar, erroNomeAssunto, limparNome, normalizar, ordenarAssuntos, proximaCor, sugerirAssuntos,
  type Assunto, type ContaAssunto, type CorAssunto,
} from '../lib/assuntos'
import './assuntos.css'
import { Ajuda } from './Ajuda'

export type PEscolher = {
  assuntos: Assunto[]; escolhidos: string[]; mudar: (ids: string[]) => void
  /** cria na lista da secretaria e devolve o id */
  criar: (nome: string, cor: CorAssunto) => Promise<string>
  /** título + descrição, para sugerir */
  texto?: string
}
export type PFiltro = { assuntos: Assunto[]; conta: Map<string, ContaAssunto>; ativo: string; mudar: (id: string) => void }

const NOME_COR: Record<CorAssunto, string> = { azul: 'Azul', verde: 'Verde', ambar: 'Âmbar', vermelho: 'Vermelho', roxo: 'Roxo', teal: 'Verde-água', coral: 'Coral', cinza: 'Cinza' }
const Ponto = ({ cor }: { cor: CorAssunto }) => <i className={'as-ponto as-' + cor} aria-hidden="true" />
const Certo = ({ t = 14 }: { t?: number }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7" /></svg>
const Etiqueta = ({ t = 16 }: { t?: number }) => <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12V4.8C3 3.8 3.8 3 4.8 3H12l9 9-9 9-9-9Z" /><circle cx="7.6" cy="7.6" r="1.4" /></svg>

/* ------------------------------------------------------------------ peças comuns */

/** Criar assunto: nome + cor (a cor menos usada já vem marcada). Enter cria; Esc fecha. */
function NovoAssunto({ assuntos, criar, pronto, fechar, inicial = '' }: { assuntos: Assunto[]; criar: PEscolher['criar']; pronto: (id: string) => void; fechar: () => void; inicial?: string }) {
  const [nome, setNome] = useState(inicial)
  const [cor, setCor] = useState<CorAssunto>(() => proximaCor(assuntos))
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const id = useId()
  const aviso = nome.trim().length >= 2 ? erroNomeAssunto(nome, assuntos) : ''
  async function ir() {
    const e = erroNomeAssunto(nome, assuntos); if (e) { setErro(e); return }
    setIndo(true); setErro('')
    try { pronto(await criar(limparNome(nome), cor)) } catch (x) { setErro(x instanceof Error ? x.message : 'Não deu para criar agora.') } finally { setIndo(false) }
  }
  return (
    <div className="as-novo" role="group" aria-labelledby={id}>
      <p id={id} className="as-novo-t">Novo assunto</p>
      <input autoFocus value={nome} maxLength={40} placeholder="Ex.: Defesa Civil" aria-label="Nome do assunto" aria-invalid={Boolean(aviso || erro)} aria-describedby={id + 'e'}
        onChange={(e) => { setNome(e.target.value); setErro('') }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void ir() } if (e.key === 'Escape') { e.preventDefault(); fechar() } }} />
      <div className="as-cores" role="radiogroup" aria-label="Cor">
        {CORES_ASSUNTO.map((c) => <button key={c} type="button" role="radio" aria-checked={cor === c} aria-label={NOME_COR[c]} className={'as-cor as-' + c} onClick={() => setCor(c)}>{cor === c && <Certo t={13} />}</button>)}
      </div>
      <p id={id + 'e'} className="as-erro" role="status">{erro || aviso}</p>
      <div className="as-novo-acoes">
        <button type="button" className="quieto" onClick={fechar}>Cancelar</button>
        <button type="button" className="primario" disabled={indo || nome.trim().length < 2 || Boolean(aviso)} onClick={() => void ir()}>
          {indo ? 'Criando…' : <><Ponto cor={cor} />Criar {nome.trim() ? `“${limparNome(nome)}”` : ''}</>}<Ajuda chave="g1-criar-assunto" />
        </button>
      </div>
    </div>
  )
}

/** Lista vazia: oferece os primeiros assuntos; um toque cria e já marca. */
function Primeiros({ assuntos, criar, marcar }: { assuntos: Assunto[]; criar: PEscolher['criar']; marcar: (id: string) => void }) {
  const [indo, setIndo] = useState('')
  const usados = new Set(assuntos.map((a) => normalizar(a.nome)))
  const lista = ASSUNTOS_SUGERIDOS.filter((n) => !usados.has(normalizar(n))).slice(0, 6)
  if (!lista.length) return null
  return (
    <div className="as-primeiros">
      <p>Comece com um destes</p>
      <div>{lista.map((n) => <button key={n} type="button" className="as-sug" disabled={Boolean(indo)} aria-busy={indo === n}
        onClick={async () => { setIndo(n); try { marcar(await criar(n, proximaCor(assuntos))) } finally { setIndo('') } }}>+ {n}</button>)}</div>
    </div>
  )
}

function useEscolha(p: PEscolher) {
  const vivos = useMemo(() => ordenarAssuntos(p.assuntos), [p.assuntos])
  const sugeridos = useMemo(() => sugerirAssuntos(p.texto ?? '', vivos, p.escolhidos), [p.texto, vivos, p.escolhidos])
  const cheio = p.escolhidos.length >= MAX_ASSUNTOS_ITEM
  const tocar = (id: string) => p.mudar(alternar(p.escolhidos, id))
  const marcar = (id: string) => p.mudar(alternar(p.escolhidos.filter((x) => x !== id), id))
  return { vivos, sugeridos, cheio, tocar, marcar }
}

const Contador = ({ n }: { n: number }) => <span className={'as-contador' + (n >= MAX_ASSUNTOS_ITEM ? ' cheio' : '')} aria-live="polite">{n} de {MAX_ASSUNTOS_ITEM}</span>

/* ================================================================= A · etiquetas */

export function EscolherA(p: PEscolher) {
  const e = useEscolha(p)
  const [novo, setNovo] = useState(false)
  return (
    <div className="as as-a">
      <div className="as-cab"><span className="as-rot"><Etiqueta />Assuntos</span><Contador n={p.escolhidos.length} /></div>
      {e.sugeridos.length > 0 && <p className="as-dica-sug"><Icone n="ia" t={14} />Pelo título: {e.sugeridos.map((id) => { const a = e.vivos.find((x) => x.id === id)!; return <button key={id} type="button" className={'as-chip as-' + a.cor + ' sug'} disabled={e.cheio} onClick={() => e.tocar(id)}><Ponto cor={a.cor} />{a.nome}</button> })}</p>}
      <div className="as-chips" role="group" aria-label="Assuntos do cartão">
        {e.vivos.map((a) => { const on = p.escolhidos.includes(a.id); return (
          <button key={a.id} type="button" role="checkbox" aria-checked={on} disabled={!on && e.cheio} className={'as-chip as-' + a.cor + (on ? ' on' : '')} onClick={() => e.tocar(a.id)}>
            {on ? <Certo t={13} /> : <Ponto cor={a.cor} />}{a.nome}
          </button>) })}
        {!novo && <button type="button" className="as-chip as-mais" onClick={() => setNovo(true)}><Icone n="mais" t={15} />Novo assunto</button>}
      </div>
      {novo && <NovoAssunto assuntos={p.assuntos} criar={p.criar} pronto={(id) => { e.marcar(id); setNovo(false) }} fechar={() => setNovo(false)} />}
      {!e.vivos.length && !novo && <Primeiros assuntos={p.assuntos} criar={p.criar} marcar={e.marcar} />}
    </div>
  )
}

export function FiltroA({ assuntos, conta, ativo, mudar }: PFiltro) {
  const vivos = ordenarAssuntos(assuntos, conta).filter((a) => conta.get(a.id)?.total || a.id === ativo)
  const sem = conta.get('')?.total ?? 0
  if (!vivos.length) return null
  return (
    <div className="filtros dem-filtros as-filtro-a" role="group" aria-label="Filtrar por assunto">
      <span className="as-filtro-rot" aria-hidden="true"><Etiqueta t={15} /></span>
      <button type="button" aria-pressed={!ativo} className={'pilula' + (!ativo ? ' on' : '')} onClick={() => mudar('')}>Todos os assuntos</button>
      {vivos.map((a) => <button key={a.id} type="button" aria-pressed={ativo === a.id} className={'pilula as-pil as-' + a.cor + (ativo === a.id ? ' on' : '')} onClick={() => mudar(ativo === a.id ? '' : a.id)}><Ponto cor={a.cor} />{a.nome}<span className="dem-conta">{conta.get(a.id)?.total ?? 0}</span></button>)}
      {sem > 0 && <button type="button" aria-pressed={ativo === '-'} className={'pilula as-pil' + (ativo === '-' ? ' on' : '')} onClick={() => mudar(ativo === '-' ? '' : '-')}>Sem assunto<span className="dem-conta">{sem}</span></button>}
    </div>
  )
}

/** No cartão: etiquetas coloridas na linha das marcas. */
export const SeloA = ({ lista }: { lista: Assunto[] }) => <>{lista.map((a) => <span key={a.id} className={'tag as-tag as-' + a.cor}>{a.nome}</span>)}</>

/** Dentro do cartão aberto: as etiquetas, um toque leva às Demandas filtradas; quem pode mexer muda os assuntos ali mesmo. */
export function AssuntosNoItem({ lista, todos, pode, salvar, criar, texto, filtrar }: {
  lista: Assunto[]; todos: Assunto[]; pode: boolean; salvar: (ids: string[]) => Promise<void>; criar: PEscolher['criar']; texto: string; filtrar: (id: string) => void
}) {
  const [ed, setEd] = useState<string[] | null>(null)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  if (!lista.length && !pode) return null
  if (ed) return (
    <section className="as-ed" aria-label="Mudar assuntos">
      <EscolherA assuntos={todos} escolhidos={ed} mudar={setEd} criar={criar} texto={texto} />
      {erro && <p className="as-erro" role="alert">{erro}</p>}
      <div className="as-novo-acoes">
        <button type="button" className="quieto" onClick={() => { setEd(null); setErro('') }}>Cancelar</button>
        <button type="button" className="primario" disabled={indo} onClick={async () => {
          setIndo(true); setErro('')
          try { await salvar(ed); setEd(null) } catch (x) { setErro(x instanceof Error ? x.message : 'Não deu para salvar agora.') } finally { setIndo(false) }
        }}>{indo ? 'Salvando…' : 'Salvar assuntos'}<Ajuda chave="g1-salvar-assuntos" /></button>
      </div>
    </section>
  )
  return (
    <div className="as-no-item">
      {lista.map((a) => <button key={a.id} type="button" className={'as-chip as-tag-item as-' + a.cor} title={`Ver as demandas de ${a.nome}`} onClick={() => filtrar(a.id)}><Ponto cor={a.cor} />{a.nome}</button>)}
      {pode && <button type="button" className="as-editar" onClick={() => setEd(lista.map((a) => a.id))}><Icone n="lapis" t={14} />{lista.length ? 'Mudar assuntos' : 'Pôr assunto'}<Ajuda chave="g1-assuntos-item" /></button>}
    </div>
  )
}
