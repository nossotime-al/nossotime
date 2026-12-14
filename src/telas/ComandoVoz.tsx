/*
 * Comando por voz ou manual no celular (dono 08/12, Modelo C).
 * 1) Dois cartões grandes: Por voz (recomendado) ou Manual (o formulário de sempre).
 * 2) Por voz: segura o microfone para falar (ou toca para começar e toca de novo para parar), pode escrever,
 *    anexar arquivo e tirar foto. "Pronto" manda para a IA (Gemini, no limite do cliente).
 * 3) A IA preenche o formulário (tipo, para quem, título, prazo, urgência, descrição) e o app envia sozinho em
 *    5 segundos. Tocar em qualquer campo para o envio automático; aí a pessoa confere e toca em Enviar.
 * 4) 14/12 (dono): quando a fala é uma REUNIÃO, não vira comando: abre o formulário de Reuniões já preenchido
 *    (assunto, dia e hora, participantes, pauta) e a pessoa confere e salva. Se faltar o dia ou os participantes,
 *    a IA pergunta antes e a pessoa responde falando ou escrevendo. Lembrete abre o formulário de Lembrete preenchido.
 * 5) 14/12 (dono, sugestão 14): ofício, requerimento ou outro PDF anexado vai para a IA ler (até 2, até 6 MB cada) e
 *    basta o PDF para montar o comando. O PDF continua indo inteiro no anexo do comando. PDF maior não é lido, só anexado.
 */
import { useEffect, useRef, useState } from 'react'
import { montarComandoVoz, type ComandoMontado } from '../lib/dados'
import { pegarFluxo, soltarDepois } from '../lib/microfone'
import { NIVEIS, doCampo, nomeTipo as nomeDoTipo, paraCampo, type Formato, type Membro, type Nivel } from '../lib/modelo'
import { Icone } from '../icones'
import type { Ferias } from '../lib/ferias'
import { EscolherPessoas, useAcao } from '../ui'
import './comando-voz.css'

type Pessoa = Membro & { org?: string; org_nome?: string }
/** Reunião montada pela IA: o formulário de Reuniões abre com isto preenchido (nada é criado sem a pessoa salvar). */
export type PreReuniao = { assunto: string; pauta: string; quando: number; local: string; link: string; participantes: string[] }
/** Lembrete montado pela IA: o formulário de Lembrete abre com isto preenchido. */
export type PreLembrete = { titulo: string; descricao: string; prioridade: 'baixa' | 'normal' | 'alta' | 'urgente'; data: number }
export type EnvioComando = { formato: Formato; nivel: Nivel; titulo: string; descricao: string; prazo: number; destinos: string[]; responsavel: string; local: string; arquivos: File[] }

const ESPERA = 5
/** Onde a pessoa está, para dizer o caminho certo de liberar o microfone quando o aparelho bloqueou de vez. */
function ondeLiberar(): string[] {
  const ua = navigator.userAgent
  const instalado = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return instalado
    ? ['Feche o Nosso Time de vez: deslize de baixo para cima até o meio da tela e arraste o Nosso Time para cima.', 'Abra o Nosso Time de novo e toque no microfone.', 'Quando o iPhone perguntar, toque em Permitir.', 'Se ainda não perguntar: apague o Nosso Time da tela de início e adicione de novo pelo Safari (Compartilhar > Adicionar à Tela de Início). Vai pedir para entrar de novo.']
    : ['Toque em "aA" ao lado do endereço do site.', 'Toque em Ajustes do Site > Microfone > Permitir.', 'Toque em Recarregar.']
  if (/Android/.test(ua)) return instalado
    ? ['Segure o ícone do Nosso Time na tela do celular.', 'Toque em Informações do app > Permissões > Microfone > Permitir.', 'Volte aqui e toque em Recarregar.']
    : ['Toque no cadeado ao lado do endereço do site.', 'Toque em Permissões > Microfone > Permitir.', 'Toque em Recarregar.']
  return ['Clique no cadeado ao lado do endereço do site.', 'Em Microfone, escolha Permitir.', 'Clique em Recarregar.']
}

const paraB64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => erro(new Error('Não consegui ler o arquivo.')); r.readAsDataURL(b) })

/** Por que o aparelho não entregou o microfone. 'ocupado': outro app está usando (ligação, gravação). */
export function motivoMic(nome: string | undefined): 'sem' | 'ocupado' | 'bloqueado' {
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'sem'
  if (nome === 'NotReadableError' || nome === 'AbortError') return 'ocupado'
  return 'bloqueado'
}
/** Recusa que volta em menos tempo do que alguém leva para tocar em "Não permitir": o aparelho recusou sem perguntar. */
export const RECUSA_SEM_PERGUNTAR_MS = 350
/** Quanto rolar para baixo para o alvo ficar acima da barra de baixo, sem o botão de gravar subir para trás do topo. */
export function quantoRolar(alvoBaixo: number, barraTopo: number, micTopo: number, folga = 12, topoMin = 72): number {
  return Math.max(0, Math.min(alvoBaixo + folga - barraTopo, micTopo - topoMin))
}
/** Topo da barra de baixo (e do botão Criar, que sobe acima dela); sem barra embaixo, o fim da tela. */
function topoDaBarra(): number {
  const h = window.innerHeight
  const tops = [...document.querySelectorAll('.dock, .dock .central')].map((b) => b.getBoundingClientRect()).filter((b) => b.height > 0 && b.top > h / 2).map((b) => b.top)
  return Math.min(h, ...tops)
}
const MSG_OCUPADO = 'Outro app está usando o microfone (uma ligação ou gravação). Encerre e toque no microfone de novo.'

/** Foto menor (lado maior 1280 px, JPEG) para a IA olhar; o arquivo original vai inteiro no anexo do comando. */
async function fotoParaIA(f: File): Promise<{ mime: string; b64: string } | null> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return null
  try {
    const bmp = await createImageBitmap(f)
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.75))
    return blob ? { mime: 'image/jpeg', b64: await paraB64(blob) } : null
  } catch { return null }
}

/** PDF que a IA lê: até 2, até 6 MB cada e 9 MB juntos (o servidor confere de novo). O resto vai só no anexo. */
export const PDF_MAX_BYTES = 6 * 1024 * 1024
export const PDFS_PARA_IA = 2
const ehPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
export const PDFS_JUNTOS_MAX = 9 * 1024 * 1024
export const pdfsLidos = (arquivos: File[]) => arquivos.filter((f) => ehPdf(f) && f.size > 0 && f.size <= PDF_MAX_BYTES).slice(0, PDFS_PARA_IA)
  .filter((_, k, l) => l.slice(0, k + 1).reduce((n, f) => n + f.size, 0) <= PDFS_JUNTOS_MAX)
async function pdfParaIA(f: File): Promise<{ mime: 'application/pdf'; b64: string; nome: string }> {
  return { mime: 'application/pdf', b64: await paraB64(f), nome: f.name.slice(0, 120) }
}

/** Miniatura da foto desenhada num canvas (sem endereço de arquivo na página). */
function Miniatura({ f }: { f: File }) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let vivo = true
    void createImageBitmap(f).then((b) => {
      const el = c.current; if (!vivo || !el) return
      const k = Math.max(64 / b.width, 64 / b.height)
      el.getContext('2d')?.drawImage(b, (64 - b.width * k) / 2, (64 - b.height * k) / 2, b.width * k, b.height * k)
    }).catch(() => undefined)
    return () => { vivo = false }
  }, [f])
  return <canvas ref={c} width={64} height={64} aria-label={f.name} />
}

export function EscolhaComando({ nomeTipo, voz, manual }: { nomeTipo: string; voz: () => void; manual: () => void }) {
  return (
    <div className="cv">
      <div className="cv-topo"><button type="button" className="cv-volta" onClick={() => history.back()} aria-label="Voltar"><Icone n="voltar" /></button><b>{nomeTipo === "Tarefa" ? "Nova" : "Novo"} {nomeTipo.toLowerCase()}</b></div>
      <p className="cv-sub">Escolha como criar</p>
      <button type="button" className="cv-cartao voz" onClick={voz}>
        <span className="cv-ic"><Icone n="mic" t={30} /></span>
        <b>Por voz</b>
        <small>Comando, reunião ou lembrete: você fala, mostra uma foto ou arquivo, e a IA preenche.</small>
        <em>Recomendado</em>
      </button>
      <button type="button" className="cv-cartao man" onClick={manual}>
        <span className="cv-ic"><Icone n="lapis" t={30} /></span>
        <b>Manual</b>
        <small>O formulário de sempre, campo por campo.</small>
      </button>
    </div>
  )
}

export function ComandoVoz({ nucleo, nomeTipo, possiveis, minhaSec, online, voltar, enviar, ferias, reuniao, lembrete }: {
  ferias?: Record<string, Ferias>; nucleo: boolean; nomeTipo: string; possiveis: Pessoa[]; minhaSec: string; online: Set<string>; voltar: () => void; enviar: (d: EnvioComando) => Promise<void>
  reuniao: (r: PreReuniao) => void; lembrete: (l: PreLembrete) => void
}) {
  const { ocupado, executar, Mensagens, setErro } = useAcao()
  const [passo, setPasso] = useState<'falar' | 'revisar'>('falar')
  const [texto, setTexto] = useState('')
  const [audio, setAudio] = useState<Blob | null>(null)
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [arquivos, setArquivos] = useState<File[]>([])
  const gravador = useRef<MediaRecorder | null>(null)
  const inicio = useRef(0)
  const soltouCedo = useRef(false)
  const abrindo = useRef(false)
  const recusaRapida = useRef(0)
  const micRef = useRef<HTMLButtonElement>(null)
  const liberaRef = useRef<HTMLParagraphElement>(null)
  // microfone sem permissão (dono 14/12): toda vez que tocar e não estiver liberado, aparece o botão de liberar
  const [micBloq, setMicBloq] = useState(false)
  const [micDeVez, setMicDeVez] = useState(false)
  const [micAviso, setMicAviso] = useState('')
  // reunião sem dia ou sem participantes: a IA pergunta e a resposta vai junto com o que já foi dito
  const [pergunta, setPergunta] = useState('')
  const [conversa, setConversa] = useState('')

  // resultado da IA (editável)
  const [r, setR] = useState<ComandoMontado | null>(null)
  const [formato, setFormato] = useState<Formato>('simples')
  const [destinos, setDestinos] = useState<string[]>([])
  const [resp, setResp] = useState('')
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [prazo, setPrazo] = useState('')
  const [nivel, setNivel] = useState<Nivel>('normal')
  const [local, setLocal] = useState('')
  const [auto, setAuto] = useState(false)
  const [falta, setFalta] = useState(ESPERA)
  const enviando = useRef(false)

  useEffect(() => {
    if (!gravando) return
    const t = setInterval(() => setSegundos(Math.round((Date.now() - inicio.current) / 1000)), 250)
    return () => clearInterval(t)
  }, [gravando])
  useEffect(() => () => { if (gravador.current?.state === 'recording') gravador.current.stop(); soltarDepois() }, [])
  // o botão de gravar nunca fica atrás da barra de baixo (dono 14/12); o aviso do microfone aparece logo abaixo dele
  useEffect(() => {
    if (passo !== 'falar') return
    const q = requestAnimationFrame(() => {
      const mic = micRef.current?.getBoundingClientRect()
      if (!mic) return
      const ver = (baixo: number) => { const d = quantoRolar(baixo, topoDaBarra(), micRef.current?.getBoundingClientRect().top ?? mic.top); if (d > 0) window.scrollBy({ top: d, behavior: 'smooth' }) }
      ver(mic.bottom)
      const aviso = liberaRef.current?.getBoundingClientRect()
      if (aviso) ver(aviso.bottom + 48)
    })
    return () => cancelAnimationFrame(q)
  }, [passo, micBloq, micDeVez, micAviso, arquivos.length, audio, pergunta])

  async function comecar() {
    if (gravando || abrindo.current) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErro('Este aparelho não grava áudio pelo navegador. Escreva o comando na caixa de texto.'); return }
    // igual ao Time em Campo: o pedido sai direto do toque, sem nada esperando antes, e o microfone aberto é reaproveitado
    abrindo.current = true
    let motivo = 'bloqueado' as ReturnType<typeof motivoMic>
    const pediu = Date.now()
    const fluxo = await pegarFluxo().catch((e: { name?: string }) => { motivo = motivoMic(e?.name); return null })
    abrindo.current = false
    if (!fluxo) {
      if (motivo === 'sem') { setErro('Não achei microfone neste aparelho. Escreva o comando na caixa de texto.'); return }
      if (motivo === 'ocupado') { setErro(MSG_OCUPADO); return }
      // recusou sem perguntar: o aparelho guardou um "Não permitir"; mostra logo o caminho para liberar
      const rapida = Date.now() - pediu < RECUSA_SEM_PERGUNTAR_MS
      recusaRapida.current = rapida ? Date.now() : 0
      setErro(''); setMicAviso(''); setMicDeVez(rapida); setMicBloq(true); return
    }
    setMicBloq(false); setMicDeVez(false)
    const g = new MediaRecorder(fluxo)
    const partes: Blob[] = []
    g.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
    g.onstop = () => {
      soltarDepois(); setGravando(false)
      const blob = new Blob(partes, { type: (g.mimeType || 'audio/webm').split(';')[0] })
      if (blob.size > 800) setAudio(blob)
    }
    gravador.current = g; inicio.current = Date.now(); setSegundos(0); setErro('')
    g.start(); setGravando(true)
    setTimeout(() => { if (g.state === 'recording') g.stop() }, 180000) // até 3 minutos
  }
  // botão "Liberar microfone": pede a permissão de novo (precisa ser num toque); se o aparelho bloqueou de vez, mostra o caminho
  async function liberarMic() {
    if (!navigator.mediaDevices?.getUserMedia) return
    let motivo = 'bloqueado' as ReturnType<typeof motivoMic>
    const fluxo = await pegarFluxo().catch((e: { name?: string }) => { motivo = motivoMic(e?.name); return null })
    setMicAviso('')
    if (fluxo) {
      soltarDepois()
      setMicBloq(false); setMicDeVez(false); setMicAviso('Microfone liberado. Agora segure o botão vermelho e fale.')
      return
    }
    if (motivo === 'ocupado') { setMicBloq(false); setErro(MSG_OCUPADO); return }
    setMicDeVez(true)
  }
  const parar = () => { if (gravador.current?.state === 'recording') gravador.current.stop() }
  // segurar = fala enquanto segura; toque rápido = começa, e outro toque para
  const apertou = () => { if (gravando) { soltouCedo.current = false; parar(); return } soltouCedo.current = true; void comecar() }
  const soltou = () => { if (!soltouCedo.current) return; soltouCedo.current = false; if (Date.now() - inicio.current > 600) parar() }

  function pronto() {
    void executar(async () => {
      if (gravando) throw new Error('Termine de falar antes (solte ou toque no microfone).')
      const lidos = pdfsLidos(arquivos)
      if (!audio && !texto.trim() && !lidos.length) throw new Error(arquivos.some(ehPdf) ? 'Este PDF passa de 6 MB e a IA não consegue ler. Fale ou escreva o pedido; o PDF vai anexado.' : 'Fale, escreva ou anexe o ofício em PDF.')
      const fotos = (await Promise.all(arquivos.filter((f) => !ehPdf(f)).slice(0, 4).map(fotoParaIA))).filter((x): x is { mime: string; b64: string } => Boolean(x))
      const documentos = await Promise.all(lidos.map(pdfParaIA))
      const j = await montarComandoVoz({
        antes: conversa || undefined,
        texto: texto.trim(),
        audio: audio ? { mime: audio.type || 'audio/webm', b64: await paraB64(audio) } : undefined,
        fotos,
        documentos,
        pessoas: possiveis.map((m) => ({ id: m.id, nome: m.nome, cargo: m.tipo === 'setor' ? 'Servidor(a) do setor' : nomeDoTipo(m.tipo), setor: m.setor_nome, secretaria: m.org_nome || minhaSec, usuario: m.usuario })),
        pode_obra: nucleo, nome_tipo: nomeTipo,
      })
      if (j.pergunta) {
        // falta algo essencial da reunião: guarda o que foi dito, mostra a pergunta e espera a resposta
        const disse = j.transcricao || texto.trim()
        setConversa((c) => `${c}${c ? '\n' : ''}A pessoa disse: ${disse}\nO app perguntou: ${j.pergunta}`.slice(-3500))
        setPergunta(j.pergunta); setTexto(''); setAudio(null)
        return
      }
      if (j.formato === 'reuniao') {
        reuniao({ assunto: j.titulo, pauta: j.descricao, quando: j.prazo, local: j.local, link: j.link || '', participantes: j.pessoas })
        return
      }
      if (j.formato === 'lembrete') {
        lembrete({ titulo: j.titulo, descricao: j.descricao, prioridade: j.prioridade || 'normal', data: j.prazo || Date.now() })
        return
      }
      setR(j); setFormato(j.formato as Formato); setDestinos(j.pessoas); setResp(j.responsavel); setTitulo(j.titulo); setDescricao(j.descricao)
      setPrazo(paraCampo(j.prazo || Date.now() + 2 * 864e5)); setNivel(j.nivel); setLocal(j.local)
      const podeSozinho = !j.duvida && j.pessoas.length > 0 && Boolean(j.titulo) && Boolean(j.prazo) && (j.formato !== 'obra' || Boolean(j.local))
      setFalta(ESPERA); setAuto(podeSozinho); setPasso('revisar')
    })
  }

  const escolhidos = possiveis.filter((m) => destinos.includes(m.id))
  const respFinal = escolhidos.length === 1 ? escolhidos[0].id : escolhidos.some((m) => m.id === resp) ? resp : ''
  function mandar() {
    if (enviando.current) return
    void executar(async () => {
      if (!titulo.trim()) throw new Error('Escreva o título.')
      if (!escolhidos.length) throw new Error('Escolha para quem vai.')
      const p = doCampo(prazo); if (!p) throw new Error('Defina o prazo.')
      if (!respFinal) throw new Error('Escolha quem é o responsável.')
      if (formato === 'obra' && !local.trim()) throw new Error('Diga o local da obra.')
      enviando.current = true
      try {
        await enviar({ formato, nivel, titulo: titulo.trim(), descricao: descricao.trim(), prazo: p, destinos: escolhidos.map((m) => m.id), responsavel: respFinal, local: local.trim(), arquivos })
      } finally { enviando.current = false }
    })
  }
  // contagem do envio automático
  useEffect(() => {
    if (passo !== 'revisar' || !auto) return
    if (falta <= 0) { setAuto(false); mandar(); return }
    const t = setTimeout(() => setFalta((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [passo, auto, falta])
  const pararAuto = () => { if (auto) setAuto(false) }

  const anexar = (lista: FileList | null) => { if (lista?.length) setArquivos((a) => [...a, ...Array.from(lista)].slice(0, 10)) }
  const miniaturas = arquivos.length > 0 && (
    <div className="cv-anexos">
      {arquivos.map((f, k) => (
        <span key={k} className="cv-mini">
          {f.type.startsWith('image/') ? <Miniatura f={f} /> : <Icone n="documento" />}
          {ehPdf(f) && <small className="cv-mini-pdf" title={f.name}>{pdfsLidos(arquivos).includes(f) ? 'PDF' : 'Só anexo'}</small>}
          <button type="button" aria-label="Tirar anexo" onClick={() => setArquivos(arquivos.filter((_, j) => j !== k))}><Icone n="fechar" t={14} /></button>
        </span>
      ))}
    </div>
  )

  if (passo === 'falar') return (
    <div className="cv">
      <div className="cv-topo"><button type="button" className="cv-volta" onClick={voltar} aria-label="Voltar"><Icone n="voltar" /></button><b>Por voz</b></div>
      <Mensagens />
      {micAviso && !micBloq && <p className="cv-ok"><Icone n="mic" t={16} />{micAviso}</p>}
      {pergunta && (
        <div className="cv-duvida cv-pergunta">
          <b>{pergunta}</b>
          <small>Responda falando ou escrevendo e toque em Pronto.</small>
          <button type="button" onClick={() => { setPergunta(''); setConversa('') }}>Começar de novo</button>
        </div>
      )}
      <textarea className="cv-texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} maxLength={3000}
        placeholder={pergunta ? 'Sua resposta…' : `Fale no microfone ou escreva aqui. Ex.: “Crie um ${nucleo ? 'comando' : 'tarefa'} para o chefe do almoxarifado da Saúde, levantar o estoque de insulina, até sexta, urgente.” ou “Marque uma reunião com o secretário de Educação na quinta às 10h sobre a merenda.” Também dá para anexar o ofício em PDF e tocar em Pronto.`} />
      <div className={'cv-onda' + (gravando ? ' on' : '')} aria-hidden="true">{Array.from({ length: 36 }, (_, k) => <i key={k} style={{ animationDelay: `${(k % 9) * 0.09}s` }} />)}</div>
      {audio && !gravando && <p className="cv-ok"><Icone n="mic" t={16} />Áudio gravado ({segundos}s). Fale de novo para trocar.<button type="button" onClick={() => setAudio(null)}>Apagar</button></p>}
      {miniaturas}
      <div className="cv-baixo">
        <button ref={micRef} type="button" className={'cv-mic' + (gravando ? ' on' : '')} disabled={ocupado} aria-label={gravando ? 'Parar de gravar' : 'Segure para falar'}
          onPointerDown={(e) => { if (e.button === 0) apertou() }} onPointerUp={soltou} onPointerCancel={soltou} onPointerLeave={soltou} onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => {
            if (e.detail === 0) { if (gravando) parar(); else void comecar(); return }
            if (recusaRapida.current && Date.now() - recusaRapida.current < 2000) { recusaRapida.current = 0; void liberarMic() }
          }}>
          <Icone n="mic" t={44} />
        </button>
        <p className="cv-dica">{gravando ? `Gravando ${segundos}s · solte ou toque para parar` : 'Segure enquanto fala'}</p>
        <div className="cv-acoes">
          <label className="cv-acao"><Icone n="clipe" />Anexar<input type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { anexar(e.target.files); e.target.value = '' }} /></label>
          <label className="cv-acao"><Icone n="camera" />Foto<input type="file" hidden accept="image/*" capture="environment" onChange={(e) => { anexar(e.target.files); e.target.value = '' }} /></label>
          <button type="button" className="cv-acao pronto" disabled={ocupado || gravando} onClick={pronto}><Icone n="ia" />{ocupado ? (pdfsLidos(arquivos).length ? 'A IA está lendo o ofício…' : 'A IA está montando…') : 'Pronto'}</button>
        </div>
        {micBloq && (
          <div className="cv-libera" role="alert">
            <p ref={liberaRef}><Icone n="cadeado" t={18} /><b>O microfone está bloqueado</b></p>
            {!micDeVez
              ? <span>Toque em Liberar microfone e, quando o aparelho perguntar, toque em Permitir.</span>
              : <><span>O aparelho não deixou pedir de novo. Libere assim:</span><ol>{ondeLiberar().map((t) => <li key={t}>{t}</li>)}</ol></>}
            <div className="cv-libera-bts">
              <button type="button" className="cv-libera-sim" onClick={() => void liberarMic()}><Icone n="mic" t={18} />Liberar microfone</button>
              {micDeVez && <button type="button" onClick={() => location.reload()}><Icone n="atualizar" t={18} />Recarregar</button>}
              <button type="button" onClick={() => setMicBloq(false)}>Escrever</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  const fmts: [Formato, string][] = [['simples', nomeTipo], ['monitoramento', 'Monitoramento'], ...(nucleo ? [['obra', 'Obras'] as [Formato, string]] : [])]
  return (
    <div className="cv" onPointerDownCapture={(e) => { if (!(e.target as HTMLElement).closest('.cv-enviar')) pararAuto() }} onKeyDownCapture={pararAuto}>
      <div className="cv-topo"><button type="button" className="cv-volta" onClick={() => { setAuto(false); setPasso('falar') }} aria-label="Voltar"><Icone n="voltar" /></button><b>{auto ? `Revise em ${falta} segundos` : 'Confira e envie'}</b></div>
      <Mensagens />
      {r?.duvida && <p className="cv-duvida">{r.duvida}</p>}
      {r?.transcricao && <p className="cv-disse"><small>Você disse</small>“{r.transcricao}”</p>}
      <div className="cv-seg" role="tablist">{fmts.map(([f, t]) => <button key={f} type="button" className={formato === f ? 'on' : ''} onClick={() => setFormato(f)}>{t}</button>)}</div>
      <div className="cv-form">
        <div className="cv-campo"><span>Para quem</span><EscolherPessoas membros={possiveis} escolhidos={destinos} mudar={setDestinos} online={online} ferias={ferias} /></div>
        {escolhidos.length > 1 && (
          <label className="cv-campo"><span>{formato === 'simples' ? 'Responsável' : 'Responsável pela porcentagem'}</span>
            <select value={respFinal} onChange={(e) => setResp(e.target.value)}>
              <option value="">Escolha uma das pessoas…</option>
              {escolhidos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.org_nome ? ` · ${m.org_nome}` : ''}</option>)}
            </select>
          </label>
        )}
        <label className="cv-campo ia"><span>Título</span><input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} /></label>
        <label className="cv-campo ia"><span>Prazo</span><input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
        <div className="cv-campo"><span>Urgência</span><div className="cv-seg">{NIVEIS.map((n) => <button key={n.n} type="button" className={nivel === n.n ? 'on' : ''} onClick={() => setNivel(n.n)}>{n.nome}</button>)}</div></div>
        {formato === 'obra' && <label className="cv-campo ia"><span>Local da obra</span><input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: EM Padre Brandão" /></label>}
        <label className="cv-campo ia"><span>Descrição</span><textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={4} /></label>
        {arquivos.length > 0 && <p className="cv-ok"><Icone n="clipe" t={16} />{arquivos.length} anexo(s) vão junto.</p>}
      </div>
      {auto ? <>
        <div className="cv-conta"><i style={{ width: `${((ESPERA - falta) / ESPERA) * 100}%` }} /></div>
        <p className="cv-dica esq">Enviando sozinho em {falta}s… toque em qualquer campo para mudar</p>
      </> : <p className="cv-dica esq">{r?.duvida ? 'Complete o que falta e toque em Enviar.' : 'Envio automático parado. Confira e toque em Enviar.'}</p>}
      <div className="cv-dois">
        <button type="button" className="cv-btn cinza" onClick={() => { setAuto(false); setPasso('falar') }}>Cancelar</button>
        <button type="button" className="cv-btn cv-enviar" disabled={ocupado} onClick={() => { setAuto(false); mandar() }}><Icone n="enviar" />{ocupado ? 'Enviando…' : auto ? 'Enviar já' : 'Enviar'}</button>
      </div>
    </div>
  )
}
