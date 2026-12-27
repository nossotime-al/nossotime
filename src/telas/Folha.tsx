import { abreLink } from '../lib/salaVideo'
import { resumoCobrancas } from './Cobranca'
import { VigiarNoCartao } from './NaCentral'
import { SeloCobrado } from './SeloCobrado'
import { Ajuda } from './Ajuda'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cobrar, responderReuniao } from '../lib/dados'
import { semPct, andamento, mostraAndamento, atrasado, falta, fechado, nomeFormato, percentual, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'

/*
 * Folha de detalhe do painel (29/11/2026): tocar em qualquer número, atrasado, item, reunião ou compromisso
 * abre o detalhe por cima, sem sair do painel. Foi pensada para a tela grande com caneta: tudo grande e tocável.
 * Em celular sobe de baixo; no computador abre ao lado.
 */

export type LinhaF = { t: string; s?: string; cor?: string; item?: Item; reuniao?: Reuniao; ir?: string; /** link de fora (Time em Campo) */ fora?: string; /** abre as fotos da vistoria, em tela cheia, sem sair do Nosso Time */ ver?: () => void }
export type Folha =
  | { tipo: 'item'; item: Item }
  | { tipo: 'reuniao'; r: Reuniao }
  | { tipo: 'lista'; titulo: string; sub?: string; linhas: LinhaF[]; vazio?: string; atalho?: { t: string; ir: string } }
  | { tipo: 'texto'; titulo: string; sub?: string; campos: [string, string][]; atalho?: { t: string; ir: string } }

let atual: Folha | null = null
const ouvintes = new Set<() => void>()
export function abrirFolha(f: Folha | null) { atual = f; ouvintes.forEach((o) => o()) }
const assinar = (o: () => void) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }

/** Propriedades para deixar qualquer elemento tocável (clique, Enter e espaço). */
export const tocavel = (abrir: () => void, classe = 'pe-clic') => ({
  role: 'button' as const, tabIndex: 0, className: classe,
  onClick: (e: React.MouseEvent) => { e.stopPropagation(); abrir() },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); abrir() } },
})

export const linhaDoItem = (i: Item, agora = Date.now()): LinhaF => {
  const atr = !fechado(i) && atrasado(i, agora)
  return {
    t: i.titulo, item: i,
    s: [nomeFormato(i), atr ? 'atrasado há ' + falta(i.prazo, agora).replace(/^atrasado há /i, '') : fechado(i) ? 'concluído' : 'faltam ' + falta(i.prazo, agora).replace(/^faltam /i, ''), i.responsavel_nome].filter(Boolean).join(' · '),
    cor: i.status === 'resolvido' ? 'var(--ok)' : atr ? 'var(--alerta)' : i.nivel === 'urgente' ? 'var(--ouro)' : 'var(--acento)',
  }
}

const ST: Record<string, string> = { aberto: 'Em aberto', andamento: 'Em andamento', resolvido: 'Resolvido', rejeitado: 'Recusado', cancelado: 'Cancelado' }
const SR: Record<string, string> = { pedido: 'pediu para participar', participando: 'participando', convidado: 'ainda não respondeu', aceito: 'confirmou', ciente: 'ciente', recusado: 'recusou', presente: 'presente' }

function DetalheItem({ i, eu, membros, ir }: { i: Item; eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const agora = Date.now()
  const [texto, setTexto] = useState('')
  const [cobrando, setCobrando] = useState(false)
  const [aviso, setAviso] = useState('')
  const atr = !fechado(i) && atrasado(i, agora)
  const regs = Object.values(i.registros ?? {}).sort((a, b) => b.em - a.em)
  const ult = regs.find((r) => r.texto)
  const cobr = regs.filter((r) => r.tipo === 'cobranca').length
  const resp = i.responsavel || Object.keys(i.participantes ?? {})[0]
  const quem = i.responsavel_nome || Object.values(i.participantes ?? {}).map((p) => p.nome).join(', ')
  const setor = membros.find((m) => m.id === resp)?.setor_nome
  const campos: [string, string][] = [
    ['Situação', (ST[i.status] ?? i.status) + (i.nivel === 'urgente' && !fechado(i) ? ' · URGENTE' : '')],
    [atr ? 'Por que está atrasado' : 'Prazo', atr ? `O prazo era ${quando(i.prazo)}. Está atrasado há ${falta(i.prazo, agora).replace(/^atrasado há /i, '')}.` : quando(i.prazo) + (fechado(i) ? '' : ` · ${falta(i.prazo, agora)}`)],
    ['Com quem está', [quem, setor].filter(Boolean).join(' · ') || '—'],
    ['Desde quando', `Criado em ${quando(i.criado_em)} por ${i.criador_nome}` + (i.iniciado_em ? `. Começou em ${quando(i.iniciado_em)}${i.iniciado_nome ? ' por ' + i.iniciado_nome : ''}` : '. Ainda não foi iniciado')],
  ]
  if (mostraAndamento(i)) campos.push(['Andamento', `${andamento(i)} · ${nomeFormato(i)}${i.local ? ' · ' + i.local : ''}`])
  if (ult) campos.push(['Última notícia', `${ult.nome} (${quando(ult.em)}): ${ult.texto}`])
  const rc = resumoCobrancas([i])
  if (cobr) campos.push(['Cobranças', `${cobr} cobrança${cobr > 1 ? 's' : ''}${i.ultima_cobranca ? ', a última em ' + quando(i.ultima_cobranca) : ''}${rc.total ? `. Tempo médio até ver: ${rc.mediaTexto}${rc.semVer ? ` · ${rc.semVer} ainda sem ver` : ''}` : ''}`])
  return (
    <>
      <div className="fo-t"><small style={{ color: atr ? 'var(--alerta)' : undefined }}>{atr ? 'ATRASADO' : i.nivel === 'urgente' && !fechado(i) ? 'URGENTE' : nomeFormato(i).toUpperCase()}</small><b>{i.titulo}</b><SeloCobrado i={i} /></div>
      {i.formato !== 'simples' && !semPct(i) && <div className="fo-barra"><i style={{ width: percentual(i) + '%' }} /></div>}
      <dl className="fo-campos">{campos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {i.descricao && <p className="fo-desc">{i.descricao}</p>}
      {cobrando && (
        <div className="fo-cobrar">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} placeholder="Ex.: Preciso de um retorno até amanhã." autoFocus />
          <button className="primario" onClick={() => void cobrar(i, eu, texto).then(() => { setCobrando(false); setTexto(''); setAviso('Cobrança enviada. ' + (quem || 'O responsável') + ' foi avisado.') }).catch((e: Error) => setAviso(e.message))}>Enviar cobrança <Ajuda chave="g7-fo-enviar-cob" /></button>
        </div>
      )}
      {aviso && <p className="fo-aviso">{aviso}</p>}
      <div className="fo-acoes">
        <button className="primario" onClick={() => { abrirFolha(null); ir('#item/' + i.id) }}>Abrir o item</button>
        {!fechado(i) && i.criador === eu.id && !cobrando && <button onClick={() => setCobrando(true)}>Cobrar</button>}
        {resp && resp !== eu.id && <button onClick={() => { abrirFolha(null); ir('#chat/' + resp) }}>💬 Conversar</button>}
        <VigiarNoCartao solto eu={eu} i={i} />
      </div>
    </>
  )
}

function DetalheReuniao({ r, eu, membros, ir }: { r: Reuniao; eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const [feito, setFeito] = useState('')
  const pend = r.participantes?.[eu.id]?.status === 'convidado' && !feito
  const ps = Object.entries(r.participantes ?? {})
  const equipes = [...new Set(ps.map(([id]) => membros.find((m) => m.id === id)?.setor_nome).filter(Boolean))] as string[]
  const ativa = r.status === 'ativa'
  return (
    <>
      <div className="fo-t"><small style={{ color: ativa ? 'var(--alerta)' : undefined }}>{ativa ? '● EM REUNIÃO AGORA' : 'REUNIÃO'}</small><b>{r.assunto}</b></div>
      <dl className="fo-campos">
        <div><dt>Quando</dt><dd>{quando(r.quando)}{r.local ? ' · ' + r.local : r.link ? ' · online' : ''}</dd></div>
        <div><dt>Quem chamou</dt><dd>{r.criador_nome}</dd></div>
        {equipes.length > 0 && <div><dt>Equipes</dt><dd>{equipes.join(', ')}</dd></div>}
        {r.pauta && <div><dt>Pauta</dt><dd>{r.pauta}</dd></div>}
      </dl>
      {feito && <p className="fo-aviso">{feito}</p>}
      <p className="fo-sub">Participantes ({ps.length})</p>
      <div className="fo-lista">{ps.map(([id, p]) => <div key={id} className="fo-l"><em style={{ background: p.status === 'recusado' ? 'var(--alerta)' : p.status === 'convidado' ? 'var(--suave)' : 'var(--ok)' }} /><span><b>{p.nome}</b><small>{[membros.find((m) => m.id === id)?.setor_nome, SR[p.status] ?? p.status].filter(Boolean).join(' · ')}</small></span></div>)}</div>
      <div className="fo-acoes">
        {pend && r.criador_tipo === 'secretario' && <button className="perigo" onClick={() => void responderReuniao(r.id, eu, 'ciente').then(() => setFeito('Ciente registrado.')).catch((e: Error) => setFeito(e.message))}>Ciente</button>}
        <button className={pend ? '' : 'primario'} onClick={() => { abrirFolha(null); ir('#reuniao/' + r.id) }}>{pend && r.criador_tipo !== 'secretario' ? 'Responder' : 'Abrir a reunião'}</button>
        {r.link && <a className="btn" {...abreLink(r.link)} onClick={() => abrirFolha(null)}>Entrar na chamada ↗</a>}
        <VigiarNoCartao solto eu={eu} r={r} />
      </div>
    </>
  )
}

/** A folha em si: fica uma vez no painel. Esc ou tocar fora fecha. */
export function FolhaDetalhe({ eu, membros, ir }: { eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const f = useSyncExternalStore(assinar, () => atual)
  const [pilha, setPilha] = useState<Folha[]>([])
  const fechar = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (!f) { setPilha([]); return } fechar.current?.focus() }, [f])
  useEffect(() => {
    if (!f) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') voltar() }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  })
  useEffect(() => () => abrirFolha(null), [])
  if (!f) return null
  const ir2 = (g: Folha) => { setPilha((p) => [...p, f]); abrirFolha(g) }
  function voltar() { const p = pilha[pilha.length - 1]; if (p) { setPilha((x) => x.slice(0, -1)); abrirFolha(p) } else abrirFolha(null) }
  return (
    <div className="fo-fundo" onClick={() => abrirFolha(null)}>
      <div className="fo" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="fo-cab">
          {pilha.length > 0 ? <button className="fo-x" onClick={voltar} aria-label="Voltar">‹</button> : <span className="fo-pega" />}
          <button ref={fechar} className="fo-x" onClick={() => abrirFolha(null)} aria-label="Fechar">✕</button>
        </div>
        <div className="fo-corpo">
          {f.tipo === 'item' && <DetalheItem key={f.item.id} i={f.item} eu={eu} membros={membros} ir={ir} />}
          {f.tipo === 'reuniao' && <DetalheReuniao key={f.r.id} r={f.r} eu={eu} membros={membros} ir={ir} />}
          {f.tipo === 'texto' && <>
            <div className="fo-t"><b>{f.titulo}</b>{f.sub && <small className="fo-s">{f.sub}</small>}</div>
            <dl className="fo-campos">{f.campos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {f.atalho && <div className="fo-acoes"><button className="primario" onClick={() => { abrirFolha(null); ir(f.atalho!.ir) }}>{f.atalho.t}</button></div>}
          </>}
          {f.tipo === 'lista' && <>
            <div className="fo-t"><b>{f.titulo}</b>{f.sub && <small className="fo-s">{f.sub}</small>}</div>
            <div className="fo-lista">
              {f.linhas.slice(0, 100).map((l, k) => (
                <button key={k} className="fo-l" onClick={() => (l.item ? ir2({ tipo: 'item', item: l.item }) : l.reuniao ? ir2({ tipo: 'reuniao', r: l.reuniao }) : l.ir ? (abrirFolha(null), ir(l.ir)) : l.ver ? l.ver() : l.fora ? window.open(l.fora, '_blank', 'noopener') : undefined)}>
                  <em style={{ background: l.cor ?? 'var(--acento)' }} /><span><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span><i aria-hidden="true">›</i>
                </button>
              ))}
              {!f.linhas.length && <p className="dica">{f.vazio ?? 'Nada por aqui agora.'}</p>}
            </div>
            {f.atalho && <div className="fo-acoes"><button onClick={() => { const a = f.atalho!.ir; abrirFolha(null); if (a.startsWith('http')) window.open(a, '_blank', 'noopener'); else ir(a) }}>{f.atalho.t} {f.atalho.ir.startsWith('http') ? '↗' : '›'}</button></div>}
          </>}
        </div>
      </div>
    </div>
  )
}
