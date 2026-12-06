import { useState, type ReactNode } from 'react'
import { traduzirErro } from './lib/firebase'
import { semPct, andamento, atrasado, nomeTipo, falta, rotuloItem, percentual, type Anexo, type Item, type Membro } from './lib/modelo'

export function useAcao() {
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function executar(f: () => Promise<unknown>) {
    setOcupado(true); setErro(''); setAviso('')
    try { await f() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  const Mensagens = () => <>{erro && <div role="alert" className="erro">{erro}</div>}{aviso && <div role="status" className="ok-msg">{aviso}</div>}</>
  return { erro, setErro, aviso, setAviso, ocupado, executar, Mensagens }
}

export const iniciais = (n: string) => n.trim().split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase()
export const Avatar = ({ nome, on }: { nome: string; on?: boolean }) => <span className={'avatar' + (on ? ' on' : '')} title={nome}>{iniciais(nome)}</span>

export function Barra({ pct }: { pct: number }) {
  return <div className="barra" aria-label={`${pct}%`}><i style={{ width: `${pct}%` }} /></div>
}

/** Cartão de Comando / Chamado / Monitoramento / Obra na lista. Urgente pisca. */
/** novidade (B2-03): motivo da notificação não lida deste cartão; o cartão ganha borda laranja e a faixa. */
export function CartaoItem({ i, abrir, novidade }: { i: Item; abrir: () => void; novidade?: string }) {
  const atr = atrasado(i)
  const pct = percentual(i)
  const urg = i.nivel === 'urgente' && i.status !== 'resolvido' && i.status !== 'rejeitado' && i.status !== 'cancelado'
  return (
    <button className={'item' + (urg ? ' urg' : '') + (atr ? ' atr' : '') + (i.formato === 'obra' ? ' obra' : '') + (novidade ? ' com-novidade' : '')} onClick={abrir}>
      <span className="l1">
        {urg && <span className="tag u">URGENTE</span>}
        {atr && <span className="tag a">ATRASADO</span>}
        {i.nivel === 'media' && <span className="tag">Média</span>}
        <span className="tag">{rotuloItem(i)}</span>
        {i.status === 'resolvido' && <span className="tag v">Resolvido</span>}
        {i.status === 'rejeitado' && <span className="tag">Rejeitado</span>}
        {i.status === 'cancelado' && <span className="tag">Cancelado</span>}
      </span>
      <strong>{i.titulo}</strong>
      <small>{i.criador_assinatura} · {i.status === 'resolvido' || i.status === 'rejeitado' || i.status === 'cancelado' ? 'fechado' : falta(i.prazo)}{i.formato !== 'simples' ? ` · ${andamento(i)}` : ''}</small>
      {i.formato !== 'simples' && !semPct(i) && <Barra pct={pct} />}
      {novidade && <span className="nt-faixa"><i className="nt-pt" />{novidade}</span>}
    </button>
  )
}

export function Anexos({ lista }: { lista?: Anexo[] }) {
  if (!lista?.length) return null
  return (
    <div className="anexos">
      {lista.map((a, k) => a.tipo.startsWith('image/')
        ? <a key={k} href={a.url} target="_blank" rel="noopener noreferrer"><img src={a.url} alt={a.nome} loading="lazy" /></a>
        : <a key={k} className="arquivo" href={a.url} target="_blank" rel="noopener noreferrer">📄 {a.nome}</a>)}
    </div>
  )
}

export function EscolherArquivos({ arquivos, mudar, rotulo = 'Anexar foto ou PDF', camera }: { arquivos: File[]; mudar: (f: File[]) => void; rotulo?: string; camera?: boolean }) {
  return (
    <div className="arquivos">
      <label className="btn">📎 {rotulo}
        <input type="file" hidden multiple accept={camera ? 'image/*' : 'image/*,application/pdf'} capture={camera ? 'environment' : undefined}
          onChange={(e) => { mudar([...arquivos, ...Array.from(e.target.files ?? [])]); e.target.value = '' }} />
      </label>
      {arquivos.map((f, k) => <span className="chip" key={k}>{f.name} <button type="button" className="x" onClick={() => mudar(arquivos.filter((_, j) => j !== k))} aria-label="Tirar">×</button></span>)}
    </div>
  )
}

/** Escolha de pessoas agrupadas por setor. */
export function EscolherPessoas({ membros, escolhidos, mudar, online }: { membros: Membro[]; escolhidos: string[]; mudar: (ids: string[]) => void; online?: Set<string> }) {
  const [busca, setBusca] = useState('')
  const b = busca.trim().toLowerCase()
  const sem = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const vis = membros.filter((m) => !b || [m.nome, m.setor_nome ?? '', m.usuario ? '@' + m.usuario : ''].some((t) => sem(t).includes(sem(b))))
  const grupos = new Map<string, Membro[]>()
  for (const m of vis) { const g = m.tipo === 'setor' ? m.setor_nome || 'Setor' : 'Núcleo (Secretário, Gabinete, Assessoria)'; grupos.set(g, [...(grupos.get(g) ?? []), m]) }
  const alterna = (id: string) => mudar(escolhidos.includes(id) ? escolhidos.filter((x) => x !== id) : [...escolhidos, id])
  return (
    <div className="pessoas">
      <input className="busca" placeholder="Buscar nome, @usuário ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {[...grupos].sort(([a], [b2]) => a.localeCompare(b2, 'pt-BR')).map(([g, ms]) => (
        <fieldset key={g}><legend>{g}
          <button type="button" className="mini" onClick={() => { const ids = ms.map((m) => m.id); const todos = ids.every((i) => escolhidos.includes(i)); mudar(todos ? escolhidos.filter((x) => !ids.includes(x)) : [...new Set([...escolhidos, ...ids])]) }}>todos</button></legend>
          {ms.map((m) => (
            <label key={m.id} className={'pessoa' + (escolhidos.includes(m.id) ? ' sel' : '')}>
              <input type="checkbox" checked={escolhidos.includes(m.id)} onChange={() => alterna(m.id)} />
              <Avatar nome={m.nome} on={online?.has(m.id)} />
              {/* dono (06/12): nome e sobrenome, não só o primeiro nome; embaixo o cargo/setor e o @usuário */}
              <span className="pessoa-nome"><b>{m.nome}</b><small>{m.tipo === 'setor' ? m.setor_nome || 'Servidor(a)' : nomeTipo(m.tipo)}{m.usuario ? ` · @${m.usuario}` : ''}</small></span>
            </label>
          ))}
        </fieldset>
      ))}
      {!vis.length && <p className="dica">Ninguém encontrado.</p>}
    </div>
  )
}

export const Titulo = ({ sobre, titulo, children }: { sobre?: string; titulo: string; children?: ReactNode }) =>
  <div className="titulo">{sobre && <p className="sobre">{sobre}</p>}<h1>{titulo}</h1>{children}</div>
