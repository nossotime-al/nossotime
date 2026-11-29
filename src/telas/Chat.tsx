import { useEffect, useRef, useState } from 'react'
import { enviarAnexoChat, enviarMensagem, escutarConversas, escutarMensagens, marcarLida, type Msg } from '../lib/dados'
import { assinatura, ehNucleo, par, quando, type Membro } from '../lib/modelo'
import { Anexos, Avatar, Titulo, useAcao } from '../ui'

/** Respostas rápidas (regra fixa, sem IA). */
const RAPIDAS = ['Ciente.', 'Ok, vou verificar.', 'Resolvido.', 'Estou a caminho.', 'Pode me ligar?', 'Obrigado!']

/** Chat privado 1 a 1: só as duas pessoas leem (nem o secretário nem o ADM veem). */
export function Chat({ eu, membros, online, com, ir }: { eu: Membro; membros: Membro[]; online: Set<string>; com: string; ir: (h: string) => void }) {
  const [conversas, setConversas] = useState<{ par: string; outro: string; nome: string; ultimo: string; em: number; lida: boolean }[]>([])
  const [busca, setBusca] = useState('')
  const [soOnline, setSoOnline] = useState(false)
  useEffect(() => escutarConversas(eu.id, setConversas), [eu.id])
  const outro = membros.find((m) => m.id === com)
  if (outro) return <Conversa eu={eu} outro={outro} on={online.has(outro.id)} ir={ir} />
  const b = busca.trim().toLowerCase()
  const gente = membros.filter((m) => m.ativo && m.id !== eu.id && (!soOnline || online.has(m.id)) && (!b || m.nome.toLowerCase().includes(b) || (m.setor_nome ?? '').toLowerCase().includes(b)))
    .sort((x, y) => Number(online.has(y.id)) - Number(online.has(x.id)) || x.nome.localeCompare(y.nome, 'pt-BR'))
  const qtdOnline = membros.filter((m) => m.ativo && m.id !== eu.id && online.has(m.id)).length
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
        <input className="busca" placeholder="Buscar por nome ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="filtros">
          <button className={'pilula' + (!soOnline ? ' on' : '')} onClick={() => setSoOnline(false)}>Todos</button>
          <button className={'pilula' + (soOnline ? ' on' : '')} onClick={() => setSoOnline(true)}>🟢 Só online ({qtdOnline})</button>
        </div>
        {gente.map((m) => <button key={m.id} className="conversa" onClick={() => ir('#chat/' + m.id)}><Avatar nome={m.nome} on={online.has(m.id)} /><span><strong>{m.nome}</strong><small>{assinatura(m)}{online.has(m.id) ? ' · online' : ''}</small></span></button>)}
        {!gente.length && <p className="dica">{soOnline ? 'Ninguém online agora.' : 'Ninguém encontrado.'}</p>}
      </section>
    </>
  )
}

function Conversa({ eu, outro, on, ir }: { eu: Membro; outro: Membro; on: boolean; ir: (h: string) => void }) {
  const p = par(eu.id, outro.id)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [gravando, setGravando] = useState(false)
  const [rapidas, setRapidas] = useState(false)
  const gravador = useRef<MediaRecorder | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const { ocupado, executar, Mensagens } = useAcao()
  useEffect(() => escutarMensagens(p, (m) => { setMsgs(m); void marcarLida(eu.id, p) }), [p, eu.id])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs.length])
  const nucleo = ehNucleo(eu.tipo)

  const mandar = (t: string) => { const x = t.trim(); if (x) void executar(async () => { await enviarMensagem(eu, outro, x); setTexto(''); setRapidas(false) }) }
  const anexar = (f?: File) => { if (f) void executar(async () => { await enviarMensagem(eu, outro, '', await enviarAnexoChat(p, f, f.name)) }) }

  async function audio() {
    if (gravando) { gravador.current?.stop(); return }
    await executar(async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Este aparelho não grava áudio pelo navegador.')
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('Libere o microfone para gravar áudio.') })
      const g = new MediaRecorder(fluxo)
      const partes: Blob[] = []
      g.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
      g.onstop = () => {
        fluxo.getTracks().forEach((t) => t.stop()); setGravando(false)
        const tipo = (g.mimeType || 'audio/webm').split(';')[0]
        const blob = new Blob(partes, { type: tipo })
        if (blob.size < 800) return
        void executar(async () => { await enviarMensagem(eu, outro, '', await enviarAnexoChat(p, blob, `audio.${tipo.includes('mp4') ? 'm4a' : 'webm'}`)) })
      }
      gravador.current = g; g.start(); setGravando(true)
      setTimeout(() => { if (g.state === 'recording') g.stop() }, 120000) // até 2 minutos
    })
  }

  /** Converte a mensagem em Comando (Núcleo) ou Chamado (Setor), já com a pessoa da conversa como destino. */
  function virarItem(m: Msg) {
    try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: m.texto.slice(0, 80), descricao: `Do chat com ${outro.nome} (${quando(m.em)}): ${m.texto}`, destino: outro.id })) } catch { /* */ }
    ir('#novo')
  }

  return (
    <div className="chat">
      <div className="chat-topo"><button className="quieto" onClick={() => history.back()}>‹</button><Avatar nome={outro.nome} on={on} /><span><strong>{outro.nome}</strong><small>{assinatura(outro)}{on ? ' · online' : ''}</small></span></div>
      <div className="msgs">
        {msgs.map((m) => (
          <div key={m.id} className={'msg' + (m.de === eu.id ? ' minha' : '')}>
            {m.texto && <p>{m.texto}</p>}
            {m.anexo && (m.anexo.tipo.startsWith('audio/') ? <audio controls preload="none" src={m.anexo.url} /> : <Anexos lista={[m.anexo]} />)}
            <small>{quando(m.em)}{m.texto && <button className="mini virar" onClick={() => virarItem(m)} title={nucleo ? 'Transformar em Comando' : 'Transformar em Chamado'}>➜ {nucleo ? 'Comando' : 'Chamado'}</button>}</small>
          </div>
        ))}
        {!msgs.length && <p className="dica">Conversa privada: só vocês dois leem.</p>}
        <div ref={fim} />
      </div>
      <Mensagens />
      {rapidas && <div className="rapidas">{RAPIDAS.map((r) => <button key={r} className="pilula" disabled={ocupado} onClick={() => mandar(r)}>{r}</button>)}</div>}
      <form className="enviar" onSubmit={(e) => { e.preventDefault(); mandar(texto) }}>
        <button type="button" className="quieto icone" title="Respostas rápidas" onClick={() => setRapidas(!rapidas)}>⚡</button>
        <label className="quieto icone" title="Foto ou PDF">📎<input hidden type="file" accept="image/*,application/pdf" onChange={(e) => { anexar(e.target.files?.[0]); e.target.value = '' }} /></label>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={gravando ? 'Gravando… toque ⏹ para enviar' : 'Mensagem'} disabled={gravando} />
        {texto.trim()
          ? <button className="primario" disabled={ocupado}>Enviar</button>
          : <button type="button" className={'primario' + (gravando ? ' gravando' : '')} disabled={ocupado && !gravando} onClick={() => void audio()} title="Gravar áudio">{gravando ? '⏹' : '🎤'}</button>}
      </form>
    </div>
  )
}
