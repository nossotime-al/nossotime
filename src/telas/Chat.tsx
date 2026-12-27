import { acharPessoas } from '../lib/achaPessoa'
import { useEffect, useRef, useState } from 'react'
import { enviarAnexoChat, enviarMensagem, escutarConversas, escutarMensagens, escutarPessoasDe, escutarRespostas, marcarLida, respostaLiberada, type Respostas, type Conversa as ConversaT, type Msg, type SecretarioInst } from '../lib/dados'
import { assinatura, chefeMaior, ehNucleo, nomeTipo, par, podeIniciarChat, quando, respondeComCredito, textoChatFechado, textoRespostasAcabaram, textoRespostasRestam, type Membro } from '../lib/modelo'
import { Anexos, Avatar, FileiraSecretarios, Titulo, useAcao } from '../ui'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { PessoasEmOrbita } from './fone/Telas'
import { useOrbita } from './fone/Orbita'
import { useEspelho } from '../lib/espelho'

/** Respostas rápidas (regra fixa, sem IA). */
const RAPIDAS = ['Ciente.', 'Ok, vou verificar.', 'Resolvido.', 'Estou a caminho.', 'Pode me ligar?', 'Obrigado!']

/** Chat privado 1 a 1: só as duas pessoas leem (nem o secretário nem o ADM veem). */
/** Dono 27/12 19h06 (sugestão aceita): no "Entrar como" o chat da pessoa fica fechado. As regras do banco e dos arquivos também barram. */
export function Chat(p: Parameters<typeof ChatAberto>[0]) {
  const { espelho } = useEspelho()
  if (espelho) return <section className="chat-fechado" role="status" style={{ display: 'grid', placeItems: 'center', minHeight: '50vh', textAlign: 'center', gap: 10, padding: 24 }}><Icone n="cadeado" t={34} /><b style={{ fontSize: 18 }}>O chat é privado</b><span style={{ maxWidth: 420, opacity: 0.75 }}>No Entrar como, as conversas da pessoa ficam fechadas, como diz o termo de uso.</span></section>
  return <ChatAberto {...p} />
}
function ChatAberto({ eu, membros, online, com, ir, gabinete, secretarias = [] }: { eu: Membro; membros: Membro[]; online: Set<string>; com: string; ir: (h: string) => void
  /** Prefeito/Governador, Vices e Gabinete deles: falam com as pessoas de todas as secretarias (B2-11, B2-14). */
  gabinete?: boolean; secretarias?: { org: string; nome: string }[] }) {
  const [conversas, setConversas] = useState<ConversaT[]>([])
  const [busca, setBusca] = useState(''), orbita = useOrbita()
  const [pessoas, setPessoas] = useState<SecretarioInst[]>([])
  const [onFora, setOnFora] = useState<Set<string>>(new Set())
  useEffect(() => escutarConversas(eu.id, setConversas), [eu.id])
  // topo: as conversas com quem é de uma secretaria ficam no órgão dessa pessoa
  const [convSecs, setConvSecs] = useState<Record<string, ConversaT[]>>({})
  const chaveSecs = secretarias.map((s) => s.org).join()
  useEffect(() => (gabinete ? escutarPessoasDe(secretarias, (l, o) => { setPessoas(l); setOnFora(o) }) : undefined), [gabinete, chaveSecs])
  useEffect(() => {
    if (!gabinete) return
    const fins = secretarias.map((s) => escutarConversas(eu.id, (l) => setConvSecs((c) => ({ ...c, [s.org]: l })), s.org))
    return () => fins.forEach((f) => f())
  }, [gabinete, chaveSecs, eu.id])
  const on = (id: string) => online.has(id) || onFora.has(id)

  // abrir uma conversa
  const daqui = membros.find((m) => m.id === com)
  if (daqui) return <Conversa eu={eu} outro={daqui} on={online.has(daqui.id)} ir={ir} />
  const deSec = gabinete ? pessoas.find((m) => m.id === com) : undefined
  if (deSec) return <Conversa eu={eu} outro={deSec} on={onFora.has(deSec.id)} ir={ir} org={deSec.org} sub={`${cargoDe(deSec)} · ${deSec.org_nome}`} />
  // conversa começada pelo Prefeito/Governador (ele não é membro desta secretaria): dá para responder
  const deFora = conversas.find((c) => c.outro === com)
  if (com && deFora) return <Conversa eu={eu} outro={{ id: deFora.outro, nome: deFora.nome, tipo: 'prefeito', ativo: true }} on={false} ir={ir} sub={`Gabinete do ${chefeMaior()}`} />

  // conversas já começadas (sempre aparecem e dá para responder)
  const todas = [...conversas, ...Object.values(convSecs).flat()].sort((a, c) => c.em - a.em)
  // B2-11 a B2-14: sem lista; digita nome, sobrenome ou @usuário e só aparece quem você pode chamar
  const b = semAcento(busca.trim().replace(/^@/, ''))
  const candidatos: (Membro & { org?: string; org_nome?: string })[] = [...membros.filter((m) => m.ativo && !m.dono), ...(gabinete ? pessoas : [])]
  // dono 27/12 22h32: na busca aparece qualquer pessoa; com quem está acima a conversa abre fechada, com o aviso
  const achados = b.length < 2 ? [] : acharPessoas(candidatos.filter((m) => m.id !== eu.id), busca, (m) => [m.setor_nome ?? '', m.org_nome ?? ''])
    .sort((x, y) => Number(on(y.id)) - Number(on(x.id)) || (x.nome ?? '').localeCompare(y.nome ?? '', 'pt-BR')).slice(0, 60)
  const secretarios = candidatos.filter((m) => m.tipo === 'secretario' && m.id !== eu.id && podeIniciarChat(eu, m)), onlineTodos = new Set(candidatos.filter((m) => on(m.id)).map((m) => m.id))
  // quem não é do gabinete não vê a lista de pessoas (B2-11): em volta, só com quem já conversou
  const emVolta = gabinete ? secretarios : [...new Map(todas.map((c) => [c.outro, candidatos.find((m) => m.id === c.outro)])).values()].filter((m): m is Membro => Boolean(m))
  return (
    <div className="chat-lista">
      <Titulo sobre={gabinete ? 'PRIVADO 1 A 1 · TODA A ESTRUTURA' : 'PRIVADO 1 A 1'} titulo="Chat" />{/* dono 15/12: o Chat não gera relatório (nem botão, nem PDF, nem planilha) */}
      <section className="bloco"><h2>Nova conversa</h2>
        {orbita ? <PessoasEmOrbita pessoas={emVolta} online={onlineTodos} tocar={(m) => ir('#chat/' + m.id)} />
          : gabinete && <FileiraSecretarios pessoas={secretarios} tocar={(m) => ir('#chat/' + m.id)} online={onlineTodos} />}
        <label className="chat-busca"><Icone n="busca" t={18} /><input className="busca" type="search" aria-label="Buscar pessoa para conversar" placeholder="Digite nome, sobrenome ou @usuário" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        {achados.length > 0 && <div className="pessoas-busca"><div className="pb-res">{achados.map((m) => (
          <button key={(m.org ?? '') + m.id} className="pb-li" onClick={() => ir('#chat/' + m.id)}>
            <Avatar nome={m.nome} uid={m.id} on={on(m.id)} /><span className="pessoa-nome"><b>{m.nome}</b><small>{cargoDe(m)}{m.org_nome ? ` · ${m.org_nome}` : ''}{m.usuario ? ` · @${m.usuario}` : ''}{on(m.id) ? ' · online' : ''}</small></span>
          </button>))}</div></div>}
        {b.length >= 2 && !achados.length && <p className="dica">Ninguém encontrado.</p>}
        {b.length < 2 && <p className="dica">{gabinete ? 'Você fala com qualquer pessoa da estrutura.' : 'Você começa conversa com quem está no seu nível ou abaixo. Quem está acima fala com você quando precisar.'}</p>}
      </section>
      {todas.length > 0 && <section className="bloco"><h2>Conversas</h2>
        {todas.map((c) => (
          <button key={(c.org ?? '') + c.par} className={'conversa' + (c.lida ? '' : ' nova')} onClick={() => ir('#chat/' + c.outro)}>
            <Avatar nome={c.nome} uid={c.outro} on={on(c.outro)} /><span><strong>{c.nome}</strong><small>{c.ultimo}</small></span><em>{quando(c.em)}</em>
          </button>
        ))}
      </section>}
    </div>
  )
}
const semAcento = (t?: string) => (t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const cargoDe = (m: Membro) => (m.tipo === 'setor' ? m.setor_nome || 'Servidor(a)' : nomeTipo(m.tipo))

function Conversa({ eu, outro, on, ir, org, sub }: { eu: Membro; outro: Membro; on: boolean; ir: (h: string) => void; org?: string; sub?: string }) {
  const p = par(eu.id, outro.id)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const [gravando, setGravando] = useState(false)
  const [rapidas, setRapidas] = useState(false)
  const gravador = useRef<MediaRecorder | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const { ocupado, executar, Mensagens } = useAcao()
  // 11/12: só marca lida quando a conversa já tem mensagem; abrir uma conversa vazia gravava uma conversa sem nome
  useEffect(() => escutarMensagens(p, (m) => { setMsgs(m); if (m.length) void marcarLida(eu.id, p, org) }, org), [p, eu.id, org])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs.length])
  const nucleo = ehNucleo(eu.tipo)
  // dono 27/12 22h32: com quem está acima, só se responde depois que essa pessoa manda mensagem, e até 3 vezes por mensagem dela
  // dono 27/12 23h01: as 3 respostas valem 24 horas, contadas da última mensagem do chefe; passou o prazo, a caixa fecha sozinha
  const comCredito = respondeComCredito(eu, outro), [respostas, setRespostas] = useState<Respostas>(null), [agora, setAgora] = useState(Date.now())
  useEffect(() => (comCredito ? escutarRespostas(p, eu.id, setRespostas, org) : undefined), [comCredito, p, eu.id, org])
  useEffect(() => { if (!respostas || respostas.ate <= Date.now()) return; const t = setTimeout(() => setAgora(Date.now()), Math.min(respostas.ate - Date.now() + 500, 2 ** 31 - 1)); return () => clearTimeout(t) }, [respostas])
  const fechado = comCredito && !respostaLiberada(respostas, Math.max(agora, Date.now()))

  const mandar = (t: string) => { const x = t.trim(); if (x) void executar(async () => { await enviarMensagem(eu, outro, x, undefined, org); setTexto(''); setRapidas(false) }) }
  const anexar = (f?: File) => { if (f) void executar(async () => { if (fechado) throw new Error(textoRespostasAcabaram(outro.nome)); await enviarMensagem(eu, outro, '', await enviarAnexoChat(p, f, f.name, org), org) }) }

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
        void executar(async () => { await enviarMensagem(eu, outro, '', await enviarAnexoChat(p, blob, `audio.${tipo.includes('mp4') ? 'm4a' : 'webm'}`, org), org) })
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
      <div className="chat-topo"><button className="quieto chat-voltar" aria-label="Voltar" onClick={() => history.back()}><Icone n="voltar" t={20} /></button><Avatar nome={outro.nome} uid={outro.id} on={on} /><span><strong>{outro.nome}</strong><small>{sub ?? assinatura(outro)}{on ? ' · online' : ''}</small></span></div>
      <div className="msgs">
        {msgs.map((m) => (
          <div key={m.id} className={'msg' + (m.de === eu.id ? ' minha' : '')}>
            {m.texto && <p>{m.texto}</p>}
            {m.anexo && (m.anexo.tipo.startsWith('audio/') ? <audio controls preload="none" src={m.anexo.url} /> : <Anexos lista={[m.anexo]} titulo={`Conversa com ${outro.nome}`} />)}
            <small>{quando(m.em)}{m.texto && <button className="mini virar" onClick={() => virarItem(m)} title={nucleo ? 'Transformar em Comando' : 'Transformar em Tarefa'}>➜ {nucleo ? 'Comando' : 'Tarefa'}</button>}</small>
          </div>
        ))}
        {!msgs.length && <p className="dica">Conversa privada: só vocês dois leem.</p>}
        <div ref={fim} />
      </div>
      <Mensagens />
      {fechado ? <p className="dica chat-fechado-aviso" role="status">{respostas || msgs.some((m) => m.de === outro.id) ? textoRespostasAcabaram(outro.nome) : textoChatFechado(outro.nome)}</p> : <>
      {comCredito && <p className="dica chat-respostas" role="status">{respostas && textoRespostasRestam(respostas.n, respostas.ate)}</p>}
      {rapidas && <div className="rapidas">{RAPIDAS.map((r) => <button key={r} className="pilula" disabled={ocupado} onClick={() => mandar(r)}>{r}</button>)}</div>}
      <form className="enviar" onSubmit={(e) => { e.preventDefault(); mandar(texto) }}>
        <button type="button" className={'quieto icone' + (rapidas ? ' on' : '')} title="Respostas rápidas" aria-label="Respostas rápidas" aria-pressed={rapidas} onClick={() => setRapidas(!rapidas)}><IcoRaio /></button>
        <label className="quieto icone" title="Foto ou PDF" aria-label="Anexar foto ou PDF"><Icone n="clipe" t={19} /><input hidden type="file" accept="image/*,application/pdf" onChange={(e) => { anexar(e.target.files?.[0]); e.target.value = '' }} /></label>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={gravando ? 'Gravando… toque ⏹ para enviar' : 'Mensagem'} disabled={gravando} />
        {texto.trim()
          ? <button className="primario chat-acao" disabled={ocupado} aria-label="Enviar"><Icone n="enviar" t={19} /><span className="chat-acao-t">Enviar</span></button>
          : <button type="button" className={'primario chat-acao' + (gravando ? ' gravando' : '')} disabled={ocupado && !gravando} onClick={() => void audio()} title={gravando ? 'Parar e enviar o áudio' : 'Gravar áudio'} aria-label={gravando ? 'Parar e enviar o áudio' : 'Gravar áudio'} aria-pressed={gravando}>{gravando ? <IcoParar /> : <Icone n="mic" t={19} />}</button>}
        <Ajuda chave="g3-chat-envio" />
      </form></>}
    </div>
  )
}

/** Ícones de linha do chat (respostas rápidas e parar gravação). */
const IcoRaio = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>
const IcoParar = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" /></svg>
