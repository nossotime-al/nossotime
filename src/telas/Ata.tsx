/*
 * A ata por quem o chefe escolher (dono 25/12: "José Paulão alimenta a ata na tela dele, pode ser por voz, com fotos e documentos").
 * Quem ficou de fazer: fala (ou escreve), põe fotos e documentos, confere o que o Nosso Time escreveu, muda o que quiser e envia.
 * Quem chamou a reunião: recebe a ata e manda cada decisão como comando, com responsável e prazo, em um toque.
 */
import { BuscaPessoa } from './BuscaPessoa'
import { ondeTrabalha } from '../lib/responsaveis'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { apagarGravacao, criarItem, enviarAta, enviarGravacao, escolherQuemFazAta, montarAtaGravacao, montarAtaVoz, mudarReuniao, problemaDaGravacao } from '../lib/dados'
import { decisoesEsperando, ordemDasReunioes, atasParaFazer, daCentral, situacaoAta } from '../lib/ata'
import { pegarFluxo, soltarDepois } from '../lib/microfone'
import { ehNucleo, podeMarcar, type DecisaoDaAta, type Membro, type Reuniao } from '../lib/modelo'
import { useAcao } from '../ui'
import { Circulo, useOrbita } from './fone/Orbita'
import './ata.css'

const FUSO = 'America/Maceio'
const isoDia = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: FUSO })
const fimDoDia = (d: string) => Date.parse(`${d}T18:00:00-03:00`)
const diaHora = (t: number) => { const s = new Date(t).toLocaleString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); return s.charAt(0).toUpperCase() + s.slice(1) }
const curto = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long' })
const paraB64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => erro(new Error('Não consegui ler a gravação.')); r.readAsDataURL(b) })
const MAX_MIN = 10

/** Quem pode fazer a ata: qualquer pessoa ativa da equipe, menos quem chamou (que já pode sempre). */
export function QuemFazAta({ valor, mudar, membros, eu, trava }: { valor: string; mudar: (id: string) => void; membros: Membro[]; eu: Membro; trava?: boolean }) {
  const l = membros.filter((m) => m.ativo && !m.dono && m.id !== eu.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return <BuscaPessoa pessoas={l.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))} valor={valor} escolher={mudar} rotulo="Quem faz a ata" vazio="Eu mesmo faço a ata" limpar="Eu mesmo faço a ata" trava={trava} />
}
/** Na reunião, para quem chamou: escolher ou trocar quem faz a ata. */
export function TrocarQuemFazAta({ r, eu, membros }: { r: Reuniao; eu: Membro; membros: Membro[] }) {
  const { ocupado, executar, Mensagens } = useAcao()
  return <><label className="campo">Quem faz a ata<QuemFazAta valor={r.ata_de?.id ?? ''} membros={membros} eu={eu} trava={ocupado} mudar={(id) => void executar(() => escolherQuemFazAta(r, eu, membros.find((m) => m.id === id) ?? null))} /></label>
    <p className="dica">{r.ata_de ? `${r.ata_de.nome} recebeu o aviso e faz a ata na própria tela, por voz ou escrita.` : 'Escolha alguém e a pessoa faz a ata na própria tela, por voz, com fotos e documentos.'}</p><Mensagens /></>
}

/* ------------------------------------------------------------------ quem ficou de fazer */
type Rascunho = { resumo: string; decisoes: DecisaoDaAta[]; passo: 'falar' | 'conferir' }
const chave = (id: string) => 'nt_ata_' + id
const lerRascunho = (id: string): Rascunho | null => { try { const x = JSON.parse(localStorage.getItem(chave(id)) ?? 'null') as Rascunho | null; return x && typeof x.resumo === 'string' && Array.isArray(x.decisoes) ? x : null } catch { return null } }

function useGravacao(erro: (t: string) => void) {
  const [gravando, setGravando] = useState(false), [seg, setSeg] = useState(0), [audio, setAudio] = useState<Blob | null>(null)
  const g = useRef<MediaRecorder | null>(null), abrindo = useRef(false), ini = useRef(0), vivo = useRef(true)
  useEffect(() => { if (!gravando) return; const t = setInterval(() => setSeg(Math.round((Date.now() - ini.current) / 1000)), 500); return () => clearInterval(t) }, [gravando])
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; if (g.current?.state === 'recording') g.current.stop(); soltarDepois() } }, [])
  const tocar = async () => {
    if (g.current?.state === 'recording') { g.current.stop(); return }
    if (abrindo.current) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { erro('Este aparelho não grava pelo navegador. Toque em “Prefiro escrever”.'); return }
    abrindo.current = true
    try {
      const m = new MediaRecorder(await pegarFluxo(), { audioBitsPerSecond: 32000 }), partes: Blob[] = []
      m.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
      m.onstop = () => { soltarDepois(); if (!vivo.current) return; setGravando(false); const b = new Blob(partes, { type: (m.mimeType || 'audio/webm').split(';')[0] }); if (b.size > 800) setAudio(b) }
      g.current = m; ini.current = Date.now(); setSeg(0); setAudio(null); erro(''); m.start(); setGravando(true)
      setTimeout(() => { if (m.state === 'recording') m.stop() }, MAX_MIN * 6e4)
    } catch (e) { erro((e as { name?: string }).name === 'NotFoundError' ? 'Não achamos um microfone neste aparelho. Toque em “Prefiro escrever”.' : 'O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador e toque de novo.') }
    finally { abrindo.current = false }
  }
  return { gravando, seg, audio, setAudio, tocar }
}
const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** "Você faz a ata": falar, fotos, documentos ou escrever; depois conferir e enviar. */
export function FazerAta({ r, eu, membros }: { r: Reuniao; eu: Membro; membros: Membro[] }) {
  const [antes] = useState(() => lerRascunho(r.id))
  const [passo, setPasso] = useState<Rascunho['passo']>(antes?.passo ?? 'falar'), [escreve, setEscreve] = useState(false), [texto, setTexto] = useState('')
  const [resumo, setResumo] = useState(antes?.resumo ?? r.ata?.texto ?? ''), [decisoes, setDecisoes] = useState<DecisaoDaAta[]>(antes?.decisoes ?? []), [disse, setDisse] = useState('')
  const [arquivos, setArquivos] = useState<File[]>([]), { ocupado, executar, Mensagens, setErro } = useAcao()
  const [enviada, setEnviada] = useState(false), orbita = useOrbita()
  // reunião gravada em gravador ou no celular: `nome` é o arquivo que já subiu (tentar de novo não envia outra vez)
  const [grav, setGrav] = useState<{ f: File; nome?: string } | null>(null), [pct, setPct] = useState<number | null>(null)
  const tirarGrav = () => { if (grav?.nome) void apagarGravacao(grav.nome); setGrav(null) }
  const porGrav = (f?: File) => { if (!f) return; const p = problemaDaGravacao(f); setErro(p); if (p) return; tirarGrav(); v.setAudio(null); setGrav({ f }) }
  const v = useGravacao(setErro), fotos = arquivos.filter((f) => f.type.startsWith('image/')).length
  const pessoas = useMemo(() => membros.filter((m) => m.ativo && !m.dono).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [membros])
  // o que já foi conferido não se perde se a pessoa sair no meio
  useEffect(() => { if (enviada) return; try { if (resumo || decisoes.length) localStorage.setItem(chave(r.id), JSON.stringify({ resumo, decisoes, passo })); else localStorage.removeItem(chave(r.id)) } catch { /* sem espaço: segue sem guardar */ } }, [r.id, resumo, decisoes, passo, enviada])
  const juntar = (l: FileList | null) => { const n = [...(l ?? [])]; if (n.some((f) => !/^image\//.test(f.type) && f.type !== 'application/pdf')) setErro('Envie foto ou documento em PDF.'); setArquivos((a) => [...a, ...n.filter((f) => /^image\//.test(f.type) || f.type === 'application/pdf')].slice(0, 20)) }
  const pronto = () => void executar(async () => {
    let nome = grav?.nome
    if (grav && !nome) { try { setPct(0); nome = await enviarGravacao(grav.f, setPct) } finally { setPct(null) } setGrav({ ...grav, nome }) }
    const j = nome ? await montarAtaGravacao(r.id, { texto: texto.trim(), gravacao: nome }) : await montarAtaVoz(r.id, { texto: texto.trim(), ...(v.audio ? { audio: { mime: v.audio.type || 'audio/webm', b64: await paraB64(v.audio) } } : {}) })
    // falar de novo soma ao que já estava na ata
    setResumo((a) => [a, j.resumo].filter(Boolean).join('\n')); setDecisoes((a) => [...a, ...j.decisoes]); setDisse(j.transcricao); setTexto(''); v.setAudio(null); setGrav(null); setPasso('conferir')
  })
  const muda = (k: number, c: Partial<DecisaoDaAta>) => setDecisoes((l) => l.map((d, i) => (i === k ? { ...d, ...c } : d)))
  const enviar = () => void executar(async () => {
    const l = decisoes.map((d) => ({ ...d, t: d.t.trim() })).filter((d) => d.t)
    await enviarAta(r, eu, { texto: resumo, decisoes: l, arquivos })
    setEnviada(true); try { localStorage.removeItem(chave(r.id)) } catch { /* nada a limpar */ }
  })
  const anexos = arquivos.length > 0 && <ul className="nta-arqs">{arquivos.map((f, k) => <li key={k}><Icone n={f.type.startsWith('image/') ? 'camera' : 'documento'} t={16} /><span>{f.name}</span><button type="button" aria-label={`Tirar ${f.name}`} onClick={() => setArquivos(arquivos.filter((_, i) => i !== k))} disabled={ocupado}><Icone n="fechar" t={14} /></button></li>)}</ul>
  const escolheFotos = <input type="file" accept="image/*" multiple aria-label="Fotos" onChange={(e) => { juntar(e.target.files); e.target.value = '' }} disabled={ocupado} />
  const escolheDocs = <input type="file" accept="application/pdf" multiple aria-label="Documentos" onChange={(e) => { juntar(e.target.files); e.target.value = '' }} disabled={ocupado} />
  const escolheGrav = <input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus,.aac,.flac" onChange={(e) => { porGrav(e.target.files?.[0]); e.target.value = '' }} disabled={ocupado} />
  const botoes = <div className="nta-dois">
    <label className="nta-bt"><Icone n="camera" t={24} />Fotos{escolheFotos}</label>
    <label className="nta-bt"><Icone n="documento" t={24} />Documentos{escolheDocs}</label>
  </div>
  const gravEscolhida = grav && <ul className="nta-arqs nta-grav"><li><Icone n="mic" t={18} /><span>{grav.f.name}<small>{pct !== null ? `Enviando, ${pct}%` : ocupado ? 'Ouvindo a reunião. Pode levar alguns minutos.' : 'Gravação da reunião'}</small></span><button type="button" aria-label="Tirar a gravação" onClick={tirarGrav} disabled={ocupado}><Icone n="fechar" t={14} /></button></li></ul>
  const campoTexto = <label className="campo">Escreva o que foi decidido<textarea rows={5} value={texto} maxLength={8000} autoFocus onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: Paula publica a licitação até 15 de janeiro." disabled={ocupado} /></label>
  const mic = <button type="button" className="nta-mic" aria-label={v.gravando ? 'Parar de gravar' : 'Falar o que foi decidido'} aria-pressed={v.gravando} onClick={() => { tirarGrav(); void v.tocar() }} disabled={ocupado}><Icone n={v.gravando ? 'pausa' : 'mic'} t={42} /></button>
  const oQueOuve = <><b role="status">{v.gravando ? `Ouvindo, ${relogio(v.seg)}` : v.audio ? `Gravado, ${relogio(v.seg)}` : 'Falar o que foi decidido'}</b>
    <small>{v.gravando ? 'Toque de novo quando terminar' : v.audio ? 'Toque no microfone para gravar de novo' : 'O Nosso Time ouve e escreve'}</small></>
  const escrever = (v.audio || grav || texto.trim()) && !v.gravando ? <button type="button" className="primario largo" onClick={pronto} disabled={ocupado} aria-busy={ocupado}>{ocupado ? 'O Nosso Time está escrevendo…' : 'Escrever a ata'}</button> : null
  const irParaAta = (resumo || decisoes.length > 0 || escreve || arquivos.length > 0) && !v.gravando && <button type="button" className="quieto" onClick={() => setPasso('conferir')} disabled={ocupado}>{resumo || decisoes.length ? 'Voltar para a ata' : 'Montar a ata eu mesmo'}</button>
  const esperando = ocupado && grav ? <p className="dica" role="status">Deixe esta tela aberta até a ata ficar pronta.</p> : null
  // dono 27/12 "Modernize essa tela": no celular, o microfone no círculo e as outras formas numa lista só.
  // 9h19: "a tela sai e fica meio que perdido depois": aqui nada abre por cima; todos os botões ficam nesta tela.
  if (passo === 'falar' && orbita) return (
    <section className="bloco nta nta-cena" aria-label="Você faz a ata">
      <h2>Você faz a ata</h2>
      <p className="nta-sub">Escolha de {r.criador_nome}. {r.quando > Date.now() ? 'Depois da reunião, conte o que foi decidido.' : 'Conte o que foi decidido.'}</p>
      <div className={'nta-voz' + (v.gravando ? ' on' : '')}>
        {/* gravando, a volta mostra quanto já foi dos 10 minutos */}
        <Circulo r={136} trilho={v.gravando ? 16 : undefined} partes={[{ de: 0, ate: v.gravando ? Math.max(0.02, Math.min(1, v.seg / (MAX_MIN * 60))) : 1, cor: v.gravando ? 'ruim' : v.audio ? 'bom' : 'azul', esp: 16 }]}>{mic}</Circulo>
        {oQueOuve}
      </div>
      {!v.gravando && gravEscolhida}{anexos}
      {escreve && campoTexto}
      <Mensagens />{esperando}{escrever}
      {irParaAta}
      {!v.gravando && <div className="nta-formas">
        {!grav && <label className="nta-forma"><i><Icone n="enviar" t={20} /></i><span>Enviar gravação da reunião<small>Do gravador ou do celular, em MP3, M4A ou WAV</small></span>{escolheGrav}</label>}
        <label className="nta-forma"><i><Icone n="camera" t={20} /></i><span>Fotos</span>{fotos > 0 && <em>{fotos}</em>}{escolheFotos}</label>
        <label className="nta-forma"><i><Icone n="documento" t={20} /></i><span>Documentos</span>{arquivos.length > fotos && <em>{arquivos.length - fotos}</em>}{escolheDocs}</label>
        {!escreve && <button type="button" className="nta-forma" onClick={() => setEscreve(true)} disabled={ocupado}><i><Icone n="lapis" t={20} /></i><span>Prefiro escrever</span></button>}
      </div>}
      <p className="dica">Quem chamou a reunião recebe o aviso quando a ata ficar pronta.</p>
    </section>
  )
  if (passo === 'falar') return (
    <section className="bloco nta" aria-label="Você faz a ata">
      <h2>Você faz a ata</h2>
      <p className="nta-sub">Escolha de {r.criador_nome}. {r.quando > Date.now() ? 'Depois da reunião, conte o que foi decidido.' : 'Conte o que foi decidido.'}</p>
      <div className={'nta-fala' + (v.gravando ? ' on' : '')}>{mic}{oQueOuve}</div>
      {!v.gravando && (gravEscolhida || <label className="nta-bt nta-larga"><Icone n="mic" t={24} />Enviar gravação da reunião<small>Do gravador ou do celular, em MP3, M4A ou WAV</small>{escolheGrav}</label>)}
      {botoes}{anexos}
      {escreve ? campoTexto : <button type="button" className="nta-escrever" onClick={() => setEscreve(true)}>Prefiro escrever</button>}
      <Mensagens />{esperando}{escrever}{irParaAta}
      <p className="dica">Quem chamou a reunião recebe o aviso quando a ata ficar pronta.</p>
    </section>
  )
  return (
    <section className="bloco nta nta-confere" aria-label="Confira a ata">
      <h2>Confira a ata</h2>
      <p className="nta-sub">Tudo pode ser mudado.</p>
      <h3>O que foi decidido</h3>
      {!decisoes.length && <p className="dica">Nenhuma decisão ainda.</p>}
      {decisoes.map((d, k) => <div key={k} className="nta-dec">
        <textarea rows={2} aria-label={`Decisão ${k + 1}`} value={d.t} maxLength={300} onChange={(e) => muda(k, { t: e.target.value })} disabled={ocupado} />
        <div><EscolheQuem d={d} pessoas={pessoas} mudar={(c) => muda(k, c)} trava={ocupado} />
          <input type="date" aria-label={`Prazo da decisão ${k + 1}`} value={d.prazo ? isoDia(d.prazo) : ''} min={isoDia(Date.now())} onChange={(e) => muda(k, { prazo: e.target.value ? fimDoDia(e.target.value) : undefined })} disabled={ocupado} />
          <button type="button" className="nta-x" aria-label={`Tirar a decisão ${k + 1}`} onClick={() => setDecisoes(decisoes.filter((_, i) => i !== k))} disabled={ocupado}><Icone n="lixo" t={17} /></button></div>
        {!d.quem && d.quem_nome && <small>Na fala: {d.quem_nome}. Escolha a pessoa na lista.</small>}
      </div>)}
      <button type="button" className="nta-escrever" onClick={() => setDecisoes([...decisoes, { t: '' }])} disabled={ocupado}><Icone n="mais" t={16} />Pôr outra decisão</button>
      <label className="campo">Resumo<textarea rows={5} value={resumo} maxLength={6000} onChange={(e) => setResumo(e.target.value)} placeholder="O que foi mostrado, conversado e pedido" disabled={ocupado} /></label>
      {disse && <details><summary>O que você falou</summary><p className="dica">{disse}</p></details>}
      {botoes}{anexos}
      <Mensagens />
      <button type="button" className="primario largo" onClick={enviar} disabled={ocupado || !resumo.trim()} aria-busy={ocupado}>{ocupado ? 'Enviando…' : `Enviar a ata${arquivos.length ? ` com ${[fotos && `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}`, arquivos.length - fotos && `${arquivos.length - fotos} ${arquivos.length - fotos === 1 ? 'documento' : 'documentos'}`].filter(Boolean).join(' e ')}` : ''}`}</button>
      <p className="dica">{resumo.trim() ? `Ao enviar, a reunião é encerrada e ${r.criador_nome} recebe a ata para mandar cada decisão.` : 'Escreva o resumo para enviar.'}</p>
      <button type="button" className="quieto" onClick={() => setPasso('falar')} disabled={ocupado}>Falar mais um pouco</button>
    </section>
  )
}
function EscolheQuem({ d, pessoas, mudar, trava }: { d: DecisaoDaAta; pessoas: Membro[]; mudar: (c: Partial<DecisaoDaAta>) => void; trava?: boolean }) {
  return <BuscaPessoa pessoas={[...(d.quem && !pessoas.some((m) => m.id === d.quem) ? [{ id: d.quem, nome: d.quem_nome ?? '' }] : []), ...pessoas.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))]} valor={d.quem} escolher={(id) => { const m = pessoas.find((x) => x.id === id); if (m || !id) mudar({ quem: m?.id, quem_nome: m?.nome }) }} rotulo="Quem vai fazer" vazio="Quem vai fazer" limpar={d.quem ? 'Tirar a pessoa' : undefined} trava={trava} />
}

/* ------------------------------------------------------------------ quem chamou a reunião */
/** As decisões da ata: quem chamou confere e manda cada uma; vira comando com responsável e prazo, e a Central cobra sozinha. */
export function DecisoesDaAta({ r, eu, membros, ir }: { r: Reuniao; eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const l = Object.entries(r.ata?.decisoes ?? {}).filter((x): x is [string, DecisaoDaAta] => Boolean(x[1]))
  if (!l.length) return null
  const manda = r.criador === eu.id && ehNucleo(eu.tipo), n = decisoesEsperando(r).length
  return (
    <div className="nta nta-decs">
      <h3>O que foi decidido</h3>
      {manda && n > 0 && <p className="dica">Confira quem faz e até quando. Só vira comando quando você mandar.</p>}
      {l.map(([k, d]) => manda && !d.item && !d.fora ? <Mandar key={k} k={k} d={d} r={r} eu={eu} pessoas={membros.filter((m) => m.ativo && !m.dono && m.id !== eu.id && podeMarcar(eu, m))} />
        : <div key={k} className="nta-dec feita"><b>{d.t}</b><small>{[d.quem_nome, d.prazo && `até ${curto(d.prazo)}`].filter(Boolean).join(', ') || 'Sem responsável'}{d.fora ? '. Não virou comando.' : d.item ? '. Virou comando.' : ''}</small>{d.item && manda && <button type="button" className="mini" onClick={() => ir('#item/' + d.item)}>Abrir o comando</button>}</div>)}
    </div>
  )
}
function Mandar({ k, d, r, eu, pessoas }: { k: string; d: DecisaoDaAta; r: Reuniao; eu: Membro; pessoas: Membro[] }) {
  const [x, setX] = useState<DecisaoDaAta>(d), { ocupado, executar, Mensagens } = useAcao()
  const m = pessoas.find((y) => y.id === x.quem), ok = Boolean(m) && x.t.trim().length >= 5 && (x.prazo ?? 0) > Date.now()
  const mandar = () => void executar(async () => {
    if (!m || !x.prazo) return
    const t = x.t.trim(), item = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: t.slice(0, 120), descricao: `Decidido na reunião “${r.assunto}”, de ${curto(r.quando)}.${t.length > 120 ? '\n' + t : ''}`, prazo: x.prazo, responsaveis: [m.id], da_reuniao: { id: r.id, assunto: r.assunto, em: Date.now() } }, [m], [])
    await mudarReuniao(r.id, { [`ata/decisoes/${k}`]: { t, quem: m.id, quem_nome: m.nome, prazo: x.prazo, item } })
  })
  return (
    <div className="nta-dec">
      <textarea rows={2} aria-label="Decisão" value={x.t} maxLength={300} onChange={(e) => setX({ ...x, t: e.target.value })} disabled={ocupado} />
      <div><EscolheQuem d={x} pessoas={pessoas} mudar={(c) => setX({ ...x, ...c })} trava={ocupado} /><input type="date" aria-label="Até quando" value={x.prazo ? isoDia(x.prazo) : ''} min={isoDia(Date.now())} onChange={(e) => setX({ ...x, prazo: e.target.value ? fimDoDia(e.target.value) : undefined })} disabled={ocupado} /></div>
      {!m && x.quem_nome && <small>Na ata: {x.quem_nome}.</small>}
      <Mensagens />
      <p className="linha-botoes"><button type="button" className="primario" onClick={mandar} disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Mandando…' : m ? `Mandar para ${m.nome.split(' ')[0]}` : 'Mandar'}</button><button type="button" className="quieto" onClick={() => void executar(() => mudarReuniao(r.id, { [`ata/decisoes/${k}/fora`]: true }))} disabled={ocupado}>Não mandar</button></p>
    </div>
  )
}

/* ------------------------------------------------------------------ na página principal */
/** Para quem ficou de fazer uma ata: aparece na primeira página, no computador. No celular entra em "Precisa de você". */
export function AtasParaFazer({ eu, reunioes, ir }: { eu: Membro; reunioes: Reuniao[]; ir: (h: string) => void }) {
  const l = atasParaFazer(eu.id, reunioes)
  if (!l.length) return null
  return <section className="bloco nta-cartao"><h2>{l.length === 1 ? 'Você faz a ata' : `Você faz ${l.length} atas`}</h2>{l.slice(0, 4).map((r) => <div key={r.id} className="nta-linha"><span><b>{r.assunto}</b><small>{diaHora(r.quando)}</small></span><button type="button" className={r.quando <= Date.now() ? 'primario' : 'mini'} onClick={() => ir('#reuniao/' + r.id)}>{r.quando <= Date.now() ? 'Fazer a ata' : 'Abrir'}</button></div>)}</section>
}
/** Dono 25/12: "um cartão de reuniões da Central na página principal", com quem faz a ata e se ela chegou. */
export function ReunioesDaCentral({ eu, reunioes, membros, ir }: { eu: Membro; reunioes: Reuniao[]; membros: Membro[]; ir: (h: string) => void }) {
  const [trocando, setTrocando] = useState('')
  const todas = ordemDasReunioes(reunioes.filter(daCentral)), l = todas.slice(0, 4)
  return (
    <section className="bloco nta-cartao">
      <h2>Reuniões da Central</h2>
      {!l.length && <p className="dica">Nenhuma reunião marcada. O dia e a hora são seus.</p>}
      {l.map((r) => { const s = situacaoAta(r), d = new Date(r.quando), aberta = r.status !== 'encerrada'; return (
        <div key={r.id} className="nta-reun">
          <button type="button" onClick={() => ir('#reuniao/' + r.id)}>
            <span className="nta-dia"><b>{d.toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit' })}</b><small>{d.toLocaleDateString('pt-BR', { timeZone: FUSO, month: 'short' }).replace('.', '')}</small></span>
            <span className="nta-que"><b>{r.assunto.replace(/^Reunião de monitoramento: /, '')}</b><small>{diaHora(r.quando).split(',')[0]}, {d.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })}. {r.ata ? `${r.ata.por} fez a ata` : r.ata_de ? `${r.ata_de.nome} faz a ata` : r.criador === eu.id ? 'Você faz a ata' : `${r.criador_nome} faz a ata`}</small></span>
            <em className={s.e ? 'e-' + s.e : ''}>{s.t}</em>
          </button>
          {aberta && r.criador === eu.id && (trocando === r.id ? <TrocarQuemFazAta r={r} eu={eu} membros={membros} /> : <button type="button" className="nta-trocar" onClick={() => setTrocando(r.id)}>{r.ata_de ? 'Trocar quem faz a ata' : 'Escolher quem faz a ata'}</button>)}
        </div>) })}
      <p className="linha-botoes"><button type="button" className="primario" onClick={() => { try { sessionStorage.setItem(MARCAR, '1') } catch { /* abre a Central do mesmo jeito */ } ir('#painel/central/reuniao') }}>Marcar reunião</button><button type="button" onClick={() => ir('#reunioes')}>Ver todas as atas</button></p>
    </section>
  )
}
/** O botão da página principal abre a Central já no formulário de marcar. */
export const MARCAR = 'nt_marcar_reuniao'
export const querMarcar = () => { try { const s = sessionStorage.getItem(MARCAR); sessionStorage.removeItem(MARCAR); return s === '1' } catch { return false } }
