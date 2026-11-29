import { useEffect, useRef, useState } from 'react'
import { enviarMensagem, escutarConversas, escutarMensagens, marcarLida } from '../lib/dados'
import { assinatura, par, quando, type Membro } from '../lib/modelo'
import { Avatar, Titulo, useAcao } from '../ui'

/** Chat privado 1 a 1: só as duas pessoas leem (nem o secretário vê). */
export function Chat({ eu, membros, online, com, ir }: { eu: Membro; membros: Membro[]; online: Set<string>; com: string; ir: (h: string) => void }) {
  const [conversas, setConversas] = useState<{ par: string; outro: string; nome: string; ultimo: string; em: number; lida: boolean }[]>([])
  const [busca, setBusca] = useState('')
  useEffect(() => escutarConversas(eu.id, setConversas), [eu.id])
  const outro = membros.find((m) => m.id === com)
  if (outro) return <Conversa eu={eu} outro={outro} on={online.has(outro.id)} />
  const b = busca.trim().toLowerCase()
  const gente = membros.filter((m) => m.ativo && m.id !== eu.id && (!b || m.nome.toLowerCase().includes(b) || (m.setor_nome ?? '').toLowerCase().includes(b)))
    .sort((x, y) => Number(online.has(y.id)) - Number(online.has(x.id)) || x.nome.localeCompare(y.nome, 'pt-BR'))
  return (
    <>
      <Titulo sobre="PRIVADO 1 A 1" titulo="Chat" />
      {conversas.length > 0 && <section className="bloco">
        {conversas.map((c) => (
          <button key={c.par} className={'conversa' + (c.lida ? '' : ' nova')} onClick={() => ir('#chat/' + c.outro)}>
            <Avatar nome={c.nome} on={online.has(c.outro)} /><span><strong>{c.nome}</strong><small>{c.ultimo}</small></span><em>{quando(c.em)}</em>
          </button>
        ))}
      </section>}
      <section className="bloco"><h2>Pessoas</h2>
        <input className="busca" placeholder="Buscar pessoa ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {gente.map((m) => <button key={m.id} className="conversa" onClick={() => ir('#chat/' + m.id)}><Avatar nome={m.nome} on={online.has(m.id)} /><span><strong>{m.nome}</strong><small>{assinatura(m)}{online.has(m.id) ? ' · online' : ''}</small></span></button>)}
      </section>
    </>
  )
}

function Conversa({ eu, outro, on }: { eu: Membro; outro: Membro; on: boolean }) {
  const p = par(eu.id, outro.id)
  const [msgs, setMsgs] = useState<{ id: string; de: string; texto: string; em: number }[]>([])
  const [texto, setTexto] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const { ocupado, executar, Mensagens } = useAcao()
  useEffect(() => escutarMensagens(p, (m) => { setMsgs(m); void marcarLida(eu.id, p) }), [p, eu.id])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs.length])
  return (
    <div className="chat">
      <div className="chat-topo"><button className="quieto" onClick={() => history.back()}>‹</button><Avatar nome={outro.nome} on={on} /><span><strong>{outro.nome}</strong><small>{assinatura(outro)}{on ? ' · online' : ''}</small></span></div>
      <div className="msgs">
        {msgs.map((m) => <div key={m.id} className={'msg' + (m.de === eu.id ? ' minha' : '')}><p>{m.texto}</p><small>{quando(m.em)}</small></div>)}
        {!msgs.length && <p className="dica">Conversa privada: só vocês dois leem.</p>}
        <div ref={fim} />
      </div>
      <Mensagens />
      <form className="enviar" onSubmit={(e) => { e.preventDefault(); const t = texto.trim(); if (t) void executar(async () => { await enviarMensagem(eu, outro, t); setTexto('') }) }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem" />
        <button className="primario" disabled={ocupado || !texto.trim()}>Enviar</button>
      </form>
    </div>
  )
}
