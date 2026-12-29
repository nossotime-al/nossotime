/*
 * Comando por voz ou manual no celular (dono 08/12, Modelo C).
 * 1) Dois cartões grandes: Por voz (recomendado) ou Manual (o formulário de sempre).
 * 2) Por voz: segura o microfone para falar (ou toca para começar e toca de novo para parar), pode escrever,
 *    anexar arquivo e tirar foto. "Pronto" manda para a IA (Gemini, no limite do cliente).
 * 3) A IA preenche o formulário (tipo, para quem, título, prazo, urgência, descrição) e PARA na tela de conferir.
 *    Dono 24/12: nada sai sozinho (antes saía em 5 segundos): a pessoa revisa, muda o que quiser e só vai no Enviar.
 * 4) 14/12 (dono): quando a fala é uma REUNIÃO, não vira comando: abre o formulário de Reuniões já preenchido
 *    (assunto, dia e hora, participantes, pauta) e a pessoa confere e salva. Se faltar o dia ou os participantes,
 *    a IA pergunta antes e a pessoa responde falando ou escrevendo. Lembrete abre o formulário de Lembrete preenchido.
 * 5) 14/12 (dono, sugestão 14): ofício, requerimento ou outro PDF anexado vai para a IA ler (até 2, até 6 MB cada) e
 *    basta o PDF para montar o comando. O PDF continua indo inteiro no anexo do comando. PDF maior não é lido, só anexado.
 */
import { cobreSenha, falaDeSenha, respostaDaSenha } from '../lib/agente/senha'
import { useEffect, useRef, useState } from 'react'
import { ensinarJeito, jeitosParecidos, montarComandoVoz, pedirAoTimi, type AcaoTimi, type ComandoMontado, type ParaOAgente } from '../lib/dados'
import { chegouPergunta, chegouTreino, contextoTimi, fecharReservadas, guardarConversa, lerConversa, ultimosDitos, type Fala, type VidaTimi } from '../lib/timi'
import { registrarOfensa } from '../lib/respeito'
import { vidaAgora, type BaseTimi } from '../lib/vidaTimi'
import { apagarFalas, buscarFalas, falasDaPergunta, gravarFalas, juntarFalas, lembrarGravadas, POR_VEZ, type Gravadas } from '../lib/conversaTimi'
import { oQueTem, responderGestao, temResto, type FalaGestao, type GestaoTimi } from './gestaoTimi'
import { assuntoDe, perguntaOQueEPente, type Assunto } from '../lib/agente/dados'
import { humorDoAviso } from '../lib/humor'
import { novoId } from '../lib/meuPainel'
import { marcarNotifLida, type Notificacao } from '../lib/notificacoes'
import { semOfensa, temOfensa } from '../lib/agente/calma'
import { ajustarFicha, sobreQuem, voltaAoAssunto, entender, naoEntendi, type Contexto, type Entendido, type Pendente, perguntaOQueSei } from '../lib/agente/regras'
import { jeitoDe, moldeDe, usarJeito, type JeitoNovo } from '../lib/agente/jeitoNovo'
import { ABA_ESPELHO } from '../lib/espelhoAba'
import { buscasDoApoio, desviou, dizQueErrou, SEM_O_DADO, passaAVez, pedeConceito, vinhaDe, type Vinha } from '../lib/agente/apoio'
import { ehPergunta } from '../lib/agente/agenda'
import { contaNoPlacar } from '../lib/placarTimi'
import { TEMAS } from '../lib/banco'
import { fichaDaAcao, fichaDeCriar, podeFazer, esperaResposta, avisoCobrado, respostasDoAviso, textoDasConfiguracoes, type ComQuemAge, type Ficha } from '../lib/acoesTimi'
import { useMeuPainel } from '../lib/meuPainel'
import { ConversaTimi } from './fone/Timi'
import { ClipeDuasEscolhas } from './EscolhaAnexo'
import { pedirSenha } from './PedirSenha'
import { pegarFluxo, soltarDepois } from '../lib/microfone'
import { NIVEIS, doCampo, ehChefe, quando, nomeTipo as nomeDoTipo, paraCampo, textoAcima, textoChatFechado, type Formato, type Membro, type Nivel } from '../lib/modelo'
import { acimaNoTexto } from '../lib/achaPessoa'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import type { Ferias } from '../lib/ferias'
import { Avatar, EscolherPessoas, useAcao } from '../ui'
import './comando-voz.css'
import { rolarTelaMais } from '../lib/rolarTela'

type Pessoa = Membro & { org?: string; org_nome?: string }
/** Reunião montada pela IA: o formulário de Reuniões abre com isto preenchido (nada é criado sem a pessoa salvar). */
export type PreReuniao = { assunto: string; pauta: string; quando: number; local: string; link: string; participantes: string[] }
/** Lembrete montado pela IA: o formulário de Lembrete abre com isto preenchido. */
export type PreLembrete = { titulo: string; descricao: string; prioridade: 'baixa' | 'normal' | 'alta' | 'urgente'; data: number }
export type EnvioComando = { formato: Formato; nivel: Nivel; titulo: string; descricao: string; prazo: number; destinos: string[]; responsavel: string; local: string; arquivos: File[] }

/** Qual formulário, para quem e para quando. */
const quemQual = (f: Ficha, v: Record<string, string>) => [f.nome, f.titulo, ...['pessoas', 'pessoa', 'prazo', 'dia', 'alvo'].map((k) => v[k] ?? '')].join('|')
/** A resposta do apoio, se vier a tempo. Falhou ou demorou: null, e as regras seguem sozinhas. */
const comEspera = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), ms))])
const paraB64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => erro(new Error('Não consegui ler o arquivo.')); r.readAsDataURL(b) })

/** Quanto rolar para baixo para o alvo ficar acima da barra de baixo, sem o botão de gravar subir para trás do topo. */
export function quantoRolar(alvoBaixo: number, barraTopo: number, micTopo: number, folga = 12, topoMin = 72): number {
  return Math.max(0, Math.min(alvoBaixo + folga - barraTopo, micTopo - topoMin))
}
/** Anel de luz em volta do botão de gravar (36 px quando pulsa): conta como parte do botão. */
export const ANEL_MIC = 36
/** Botão de gravar inteiro na tela: anel incluído, abaixo da faixa do relógio do celular e acima da barra de baixo. */
export function rolagemDoMic(micTopo: number, micBaixo: number, barraTopo: number, topoLivre: number): number {
  const cortadoEmCima = micTopo - ANEL_MIC - (topoLivre + 8)
  if (cortadoEmCima < 0) return cortadoEmCima // sobe a tela até o botão aparecer inteiro
  return quantoRolar(micBaixo + ANEL_MIC, barraTopo, micTopo - ANEL_MIC, 0, topoLivre + 8)
}
/** Onde começa a parte livre da tela: abaixo da faixa do relógio (iPhone) e de qualquer barra fixa no topo. */
function topoLivre(): number {
  const p = document.createElement('div')
  p.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none'
  document.body.appendChild(p)
  const seguro = p.getBoundingClientRect().height
  document.body.removeChild(p)
  const barras = [...document.querySelectorAll('.topo, .sair-cheia')].map((b) => b.getBoundingClientRect()).filter((b) => b.height > 0 && b.top <= 1 && b.bottom > 0).map((b) => b.bottom)
  return Math.max(seguro, ...barras)
}
/** Topo da barra de baixo (e do botão Criar, que sobe acima dela); sem barra embaixo, o fim da tela. */
function topoDaBarra(): number {
  const h = window.innerHeight
  const tops = [...document.querySelectorAll('.dock, .dock .central')].map((b) => b.getBoundingClientRect()).filter((b) => b.height > 0 && b.top > h / 2).map((b) => b.top)
  return Math.min(h, ...tops)
}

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

/** A fala fica no histórico: a hora é a do relógio, "há 2 h" envelheceria. */
const chegouEm = (em: number) => { const f = (o: Intl.DateTimeFormatOptions, x = em) => new Date(x).toLocaleString('pt-BR', { timeZone: 'America/Maceio', ...o }), d = { day: '2-digit', month: '2-digit' } as const; return f(d) === f(d, Date.now()) ? `às ${f({ hour: '2-digit', minute: '2-digit' })}` : `em ${f(d)}` }
const EXEMPLO_TREINO = (nome?: string) => `${nome || 'Ana'}, levantar o estoque de vacinas até sexta`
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
        <small>Comando, reunião ou lembrete: você fala, mostra uma foto ou arquivo, e o Nosso Time preenche.</small>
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

export function ComandoVoz({ escrever, nucleo, nomeTipo, possiveis, acima = [], minhaSec, online, voltar, enviar, ferias, reuniao, lembrete, timi }: {
  /** celular em Órbita: o formulário de sempre fica a um toque, na mesma tela */ escrever?: () => void
  ferias?: Record<string, Ferias>; nucleo: boolean; nomeTipo: string; possiveis: Pessoa[]
  /** dono 27/12 22h28: quem está acima aparece na busca, mas não recebe demanda de quem está abaixo */
  acima?: Pessoa[]; minhaSec: string; online: Set<string>; voltar: () => void; enviar: (d: EnvioComando) => Promise<void>
  reuniao: (r: PreReuniao) => void; lembrete: (l: PreLembrete) => void
  /** celular (dono 26/12): o Timi no lugar do Criar. Dono 27/12 21h33: todo perfil cria com ele, o Servidor(a) também */
  timi?: BaseTimi & { /** avisos da pessoa: os não lidos ele conta na conversa */ avisos: Notificacao[]; ir: (h: string) => void; cria: boolean; /** celular, e não a conversa do lado na tela grande */ celular?: boolean; /** chefes e gabinetes: responde sobre dados públicos, metas e pente-fino (dono 27/12) */ gestao?: GestaoTimi; /** tela grande: mensagens do Chat sem ler */ chat?: number; criar: (e: EnvioComando) => Promise<string> }
}) {
  const { ocupado, executar, Mensagens, setErro } = useAcao()
  const [passo, setPasso] = useState<'falar' | 'revisar'>('falar')
  const [texto, setTexto] = useState('')
  const [audio, setAudio] = useState<Blob | null>(null)
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [arquivos, setArquivos] = useState<File[]>([])
  /** o que a pessoa anexou na linha Anexo do formulário: vai no envio, mas não é um documento novo para o Timi ler ("muda para sexta" continua mexendo no formulário) */
  const doFormulario = useRef(new Set<File>()), guardados = useRef<File[]>([])
  const mudarDoFormulario = (l: File[]) => { for (const f of l) if (!arquivos.includes(f)) doFormulario.current.add(f); setArquivos(l) }
  const gravador = useRef<MediaRecorder | null>(null)
  const inicio = useRef(0)
  const soltouCedo = useRef(false)
  const abrindo = useRef(false)
  const micRef = useRef<HTMLButtonElement>(null)
  // microfone sem permissão (dono 14/12): toda vez que tocar e não estiver liberado, aparece o botão de liberar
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
  const enviando = useRef(false), cor = useMeuPainel().tema
  /** Timi: o formulário do que ele preparou, dentro da conversa */
  const [ficha, setFicha] = useState<Ficha | null>(null)
  // a conversa com o Timi é uma só, com histórico na conta da pessoa (dono 27/12); o treino não manda nada para ninguém e não fica nela
  const [falas, setLista] = useState<Fala[]>(() => (timi ? fecharReservadas(lerConversa(timi.eu.id).falas).map((f) => ({ ...f, montou: false })) : []))
  /** cada pedido para ver o que o Timi sabe fazer: abre a explicação, fora da conversa */ const [explica, setExplica] = useState(0)
  const [treino, setTreino] = useState(() => Boolean(timi) && chegouTreino())
  const setFalas = (f: (l: Fala[]) => Fala[]) => setLista((l) => f(l).map((x, k) => (x.id ? x : Object.assign(x, { id: novoId(), em: Date.now() + k / 1000, ...(treino ? { treino: true } : {}) }))))
  // a resposta do pente-fino some junto com ele, 12 minutos depois
  useEffect(() => { const confere = () => setLista((l) => fecharReservadas(l)), t = setInterval(confere, 5e3); document.addEventListener('visibilitychange', confere); return () => { clearInterval(t); document.removeEventListener('visibilitychange', confere) } }, [])
  /** o assunto da gestão que ele acabou de responder: "e na saúde?" continua nele */ const gestao = useRef<Assunto | undefined>(undefined)
  // o histórico: as últimas falas ao abrir, as mais antigas a um toque
  const [historico, setHistorico] = useState<{ pronto: boolean; quantas: number; mais: boolean }>({ pronto: !timi, quantas: POR_VEZ, mais: false }), gravadas = useRef<Gravadas>(new Map())
  useEffect(() => {
    if (!timi) return
    let vivo = true
    const chega = (l: Fala[]) => { if (!vivo) return; lembrarGravadas(gravadas.current, l); setLista((t) => juntarFalas(l, t)); setHistorico((h) => ({ ...h, pronto: true, mais: l.length >= h.quantas })) }
    // sem internet a conversa abre assim mesmo; quando o banco responder, o histórico entra
    const espera = setTimeout(() => { if (vivo) setHistorico((h) => ({ ...h, pronto: true })) }, 4000)
    void buscarFalas(timi.eu.id, historico.quantas).then(chega, () => chega([])).finally(() => clearTimeout(espera))
    return () => { vivo = false; clearTimeout(espera) }
  }, [historico.quantas])
  useEffect(() => { if (timi && historico.pronto && !ocupado) void gravarFalas(timi.eu.id, gravadas.current, falas) }, [falas, historico.pronto, ocupado])
  useEffect(() => { if (timi) { setConversa(lerConversa(timi.eu.id).antes); const p = chegouPergunta(); if (p) setTexto(p) } }, [])
  // no treino o pedido já vem escrito: é só tocar em enviar
  useEffect(() => { if (treino && possiveis.length && !falas.some((f) => f.treino)) setTexto((t) => t || EXEMPLO_TREINO(possiveis[0].nome.split(' ')[0])) }, [treino, possiveis.length])
  const [vida, setVida] = useState<VidaTimi | undefined>(() => (timi ? lerConversa(timi.eu.id).vida : undefined))
  // o agente de regras perguntou ("qual deles?", "para que dia?"): a próxima fala completa o pedido
  /** a última pergunta dele que ficou sem resposta: "estava falando da reunião" volta a ela */ const anterior = useRef<Pendente | undefined>(undefined)
  /** o formulário na tela veio de um jeito novo de pedir: confirmou, guarda; veio de um guardado e a pessoa desistiu, sai */ const jeito = useRef<{ novo?: JeitoNovo; usado?: JeitoNovo; v: string }>({ v: '' })
  /** a última resposta veio do apoio, e a que pergunta */ const apoio = useRef<{ vinha: Vinha; pergunta: string }>({ vinha: '', pergunta: '' })
  /** o formulário na tela, como está agora, e o que ficou para trás */ const escrito = useRef<Record<string, string>>({}), deixada = useRef<Ficha | undefined>(undefined)
  const [pendente, setPendente] = useState<Pendente | undefined>(() => (timi ? lerConversa(timi.eu.id).pendente : undefined))
  useEffect(() => { if (timi) guardarConversa(timi.eu.id, falas, conversa, vida, pendente) }, [falas, conversa, vida, pendente])
  // no Timi, terminou de falar já manda para ele: ele só monta, quem envia é a pessoa
  useEffect(() => { if (timi && audio && !gravando) pronto() }, [audio, gravando])

  useEffect(() => {
    if (!gravando) return
    const t = setInterval(() => setSegundos(Math.round((Date.now() - inicio.current) / 1000)), 250)
    return () => clearInterval(t)
  }, [gravando])
  useEffect(() => () => { if (gravador.current?.state === 'recording') gravador.current.stop(); soltarDepois() }, [])
  // o botão de gravar fica inteiro na tela (dono 14/12): nem atrás da barra de baixo, nem cortado no topo. Uma rolagem só.
  useEffect(() => {
    if (passo !== 'falar' || timi) return
    const q = requestAnimationFrame(() => {
      const mic = micRef.current?.getBoundingClientRect()
      if (!mic) return
      const d = rolagemDoMic(mic.top, mic.bottom, topoDaBarra(), topoLivre())
      if (d !== 0) rolarTelaMais({ top: d, behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(q)
  }, [passo, arquivos.length, audio, pergunta])

  async function comecar() {
    if (gravando || abrindo.current) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErro('Este aparelho não grava áudio pelo navegador. Escreva o comando na caixa de texto.'); return }
    // igual ao Time em Campo (useGravador): o contexto de áudio nasce dentro do toque (o iPhone exige) e o pedido
    // do microfone sai direto, sem checagem antes, sem "negado" guardado e sem cartão
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
    const Ctx = W.AudioContext ?? W.webkitAudioContext
    const ctx = Ctx ? new Ctx() : null
    abrindo.current = true
    let fluxo: MediaStream
    try { fluxo = await pegarFluxo() } catch (e) {
      abrindo.current = false
      void ctx?.close()
      const n = (e as { name?: string }).name
      setErro(n === 'NotFoundError' || n === 'OverconstrainedError'
        ? 'Não achamos um microfone neste aparelho. Use Escrever.'
        : 'O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador e toque de novo.')
      return
    }
    abrindo.current = false
    void ctx?.close()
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
  const parar = () => { if (gravador.current?.state === 'recording') gravador.current.stop() }
  // segurar = fala enquanto segura; toque rápido = começa, e outro toque para
  const apertou = () => { if (gravando) { soltouCedo.current = false; parar(); return } soltouCedo.current = true; void comecar() }
  const soltou = () => { if (!soltouCedo.current) return; soltouCedo.current = false; if (Date.now() - inicio.current > 600) parar() }

  const pronto = () => mandarAoTimi(texto)
  /** Manda o que a pessoa escreveu, ou o que um botão da conversa pergunta por ela ("mostra o resto"). */
  function mandarAoTimi(texto: string) {
    void executar(async () => {
      if (gravando) throw new Error('Termine de falar antes (solte ou toque no microfone).')
      const novos = ficha ? arquivos.filter((f) => !doFormulario.current.has(f)) : arquivos, lidos = pdfsLidos(novos)
      if (!audio && !texto.trim() && !lidos.length) throw new Error(novos.some(ehPdf) ? 'Este PDF passa de 6 MB e o Nosso Time não consegue ler. Fale ou escreva o pedido; o PDF vai anexado.' : 'Fale, escreva ou anexe o ofício em PDF.')
      const fotos = (await Promise.all(novos.filter((f) => !ehPdf(f)).slice(0, 4).map(fotoParaIA))).filter((x): x is { mime: string; b64: string } => Boolean(x))
      const documentos = await Promise.all(lidos.map(pdfParaIA))
      const corpo = {
        antes: conversa || undefined,
        texto: texto.trim(),
        audio: audio ? { mime: audio.type || 'audio/webm', b64: await paraB64(audio) } : undefined,
        fotos,
        documentos,
        pessoas: possiveis.map((m) => ({ id: m.id, nome: m.nome, cargo: m.tipo === 'setor' ? 'Servidor(a) do setor' : nomeDoTipo(m.tipo), setor: m.setor_nome, secretaria: m.org_nome || minhaSec, usuario: m.usuario })),
        pode_obra: nucleo, nome_tipo: nomeTipo,
      }
      if (timi) { await conversar(corpo); return }
      const j = await montarComandoVoz(corpo)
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
      receber(j)
      setPasso('revisar')
    })
  }

  const quemAge = (v: VidaTimi): ComQuemAge => ({ eu: v.eu, vida: v, veTudo: ehChefe(v.eu.tipo) || Boolean(v.eu.dono || v.eu.visita), adm: Boolean(v.eu.adm || v.eu.dono), possiveis, acima, nomeTipo, arquivos, celular: timi!.celular, ir: timi!.ir, criar: timi!.criar })
  const tudoVe = () => ehChefe(timi!.eu.tipo) || Boolean(timi!.eu.dono || timi!.eu.visita), souAdm = () => Boolean(timi!.eu.adm || timi!.eu.dono)
  const respostasDe = (n: { id?: string; item?: string; reuniao?: string; prazo?: boolean }) => respostasDoAviso(n, timi!, tudoVe(), souAdm())
  /** dono 29/12: cobrou, o cartão de cobrar sai da conversa na hora (o "Cobrança enviada" fica) */
  const semCobrados = (l: Fala[]) => l.filter((f) => !f.aviso || !avisoCobrado(f.aviso, timi!, tudoVe(), souAdm()))
  // dono 26/12 23h39: "fulano marcou você aqui". Chegou aviso, ele conta na conversa, com o cartão e a resposta embaixo. Três por vez; o resto segue no sino
  const contados = useRef(new Set<string>())
  useEffect(() => {
    if (!timi || treino || ocupado || ficha || !historico.pronto) return
    // entra o que ainda não foi lido e também o que ela já viu no sino mas não respondeu (dono 27/12: "você não pode perder ela")
    const espera = (n: Notificacao) => !n.prazo && n.em > Date.now() - 30 * 864e5 && esperaResposta(respostasDe(n))
    const novos = timi.avisos.filter((n) => !contados.current.has(n.id) && !falas.some((f) => f.aviso?.id === n.id) && (!n.lido || espera(n)) && !avisoCobrado(n, timi, tudoVe(), souAdm())).slice(0, 3).reverse()
    if (!novos.length) return
    for (const n of novos) { contados.current.add(n.id); if (!n.lido) void marcarNotifLida(timi.eu.id, n) }
    const alvo = (n: Notificacao) => n.item || n.reuniao
    // o nome do cartão já aparece embaixo: a frase não repete
    // dono 27/12: o aviso de prazo é montado às 8h; a hora que vale é a do prazo do cartão, não a do aviso
    const quandoDiz = (n: Notificacao) => { const p = n.prazo ? timi.itens.find((i) => i.id === n.item)?.prazo : undefined; return p ? `às ${new Date(p).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}` : chegouEm(n.em) }
    const conta = (n: Notificacao) => { const nome = timi.itens.find((i) => i.id === n.item)?.titulo ?? timi.reunioes.find((r) => r.id === n.reuniao)?.assunto; return nome && n.frase.endsWith(' ' + nome) ? `${n.frase.slice(0, -nome.length).trim()}, ${quandoDiz(n)}:` : `${n.frase}, ${quandoDiz(n)}.` }
    setFalas((l) => [...l, ...novos.map((n, k): Fala => ({ id: `av-${n.id}`, em: Date.now() + k / 1000, de: 'timi', texto: conta(n), itens: alvo(n) ? [alvo(n)!] : [], aviso: { humor: humorDoAviso(n), id: n.id, item: n.item, reuniao: n.reuniao, prazo: n.prazo || undefined } }))])
    setConversa((c) => `${c}${c ? '\n' : ''}${novos.map((n) => `Você avisou a pessoa: ${n.frase}${alvo(n) ? ` (id ${alvo(n)})` : ''}`).join('\n')}`.slice(-3500))
  }, [timi?.avisos, treino, ocupado, ficha, historico.pronto])
  /** Tocou em um botão do aviso. Sem nada a preencher, já faz; senão abre o formulário. */
  function responderAviso(a: AcaoTimi) {
    void executar(async () => {
      const v = await vidaAgora(timi!); setVida(v)
      const fi = fichaDaAcao(a, quemAge(v))
      if (typeof fi === 'string') { setFalas((l) => [...l, { de: 'timi', texto: fi }]); return }
      setFicha(fi); setFalas((l) => [...l.map((f) => ({ ...f, montou: false })), { de: 'timi', texto: fi.campos.every((c) => c.opcional) ? 'Leia e confirme:' : 'Escreva e confirme:', montou: true }])
      if (!fi.campos.length && !fi.senha) await concluir(fi, {})
    })
  }

  /** Uma volta da conversa: a pessoa pede, o Timi responde ou monta para ela conferir. */
  async function conversar(corpo: Parameters<typeof montarComandoVoz>[0]) {
    if (ficha && !audio && /^\s*(?:sim|ok|pode|pode (?:enviar|mand\w+)|envia|enviar|confirma|confirmar|isso|certo)[\s.!]*$/i.test(corpo.texto)) throw new Error('Confira o formulário e toque no botão dele.')
    // o que já está escrito no formulário, com o que a pessoa mudou à mão
    const aberta = ficha && { ...ficha, campos: ficha.campos.map((c) => ({ ...c, valor: escrito.current[c.k] ?? c.valor })) }, tinhaFicha = Boolean(ficha)
    const soExplica = (t: string) => !tinhaFicha && !treino && !arquivos.length && perguntaOQueSei(t)
    if (!audio && soExplica(corpo.texto)) { setTexto(''); setExplica((x) => x + 1); return }
    const antesDele = [...falas].reverse().find((f) => f.de === 'timi')?.texto
    const dela: Fala = { de: 'eu', texto: cobreSenha(corpo.texto, antesDele) || (audio ? 'Mensagem de voz' : 'Veja este documento') }
    setFalas((l) => [...l.map((f) => ({ ...f, montou: false })), dela]); setTexto(''); setFicha(null)
    const v = await vidaAgora(timi!); setVida(v)
    const age = quemAge(v), aoTimi = (c: Partial<Parameters<typeof pedirAoTimi>[0]>) => { const t = contextoTimi(v, textoDasConfiguracoes(cor)); if (timi!.gestao) t.dados = oQueTem(timi!.gestao); return pedirAoTimi({ ...corpo, ...c, timi: /\b(?:anot|guard)/i.test(c.texto ?? '') ? t : { ...t, anotacoes: [], fatos: t.fatos.split('\n').filter((l) => !l.startsWith('ANOTAÇÕES')).join('\n') } }) }
    // dono 27/12: o agente de regras é o titular. A fala vira texto e ele responde na hora e de graça. O que ele não sabe, o Gemini responde
    // (dono 28/12), e a resposta geral fica na memória do Timi. Sem resposta de lá (ou sem internet), ele abre o formulário com o que deu para entender.
    // As anotações da pessoa só vão junto quando ela fala delas.
    const ouvido = corpo.audio ? await aoTimi({ fotos: [], documentos: [] }).catch((e) => { setFalas((l) => l.filter((f) => f !== dela)); setTexto(corpo.texto); throw e }) : null
    const disse = [corpo.texto, ouvido?.transcricao].filter(Boolean).join(' ')
    setAudio(null)
    if (!disse && !corpo.fotos.length && !corpo.documentos.length) { setFalas((l) => l.filter((f) => f !== dela)); throw new Error('Não ouvi nada. Fale de novo, perto do microfone.') }
    if (soExplica(disse)) { setFalas((l) => l.filter((f) => f !== dela)); setExplica((x) => x + 1); return }
    // senha: a fala fica coberta na tela, no histórico e no que ele lembra; o formulário aberto continua (dono 27/12 23h22)
    const senha = falaDeSenha(disse, antesDele)
    if (senha) {
      const texto = respostaDaSenha(senha), coberta = cobreSenha(disse, antesDele)
      setPendente(undefined); setArquivos(aberta ? arquivos.filter((f) => doFormulario.current.has(f)) : []); if (aberta) setFicha(aberta)
      setFalas((l) => [...l.map((x) => (x === dela ? { ...x, texto: coberta } : x)), { de: 'timi', texto: aberta ? `${texto} O formulário continua aqui.` : texto, ...(aberta ? { montou: true } : {}) }])
      setConversa((c) => `${c}${c ? '\n' : ''}A pessoa disse: ${coberta}\nVocê respondeu: ${texto}`.slice(-3500)); return
    }
    // o formulário na tela também é uma pergunta: "às 16h", "tira o Carlos", "é na sala 2" mexem nele (dono 27/12 1h51)
    const volta = !aberta && !pendente && voltaAoAssunto(disse) ? deixada.current : undefined, reabre = (fi: Ficha, texto: string) => {
      setFicha(fi); deixada.current = undefined
      setFalas((l) => [...l.map((x) => (x === dela && ouvido?.transcricao ? { ...x, texto: disse } : x)), { de: 'timi', texto, montou: true }]); setConversa((c) => `${c}${c ? '\n' : ''}A pessoa disse: ${disse}\nVocê respondeu: ${texto}`.slice(-3500))
    }
    // o formulário que fica para trás leva o anexo dele: volta junto se a pessoa voltar ao assunto
    const deixar = (fi?: Ficha) => { deixada.current = fi; guardados.current = fi ? arquivos.filter((f) => doFormulario.current.has(f)) : [] }
    // "como está o pente-fino?" com uma pergunta ou um formulário do Timi na tela: é outra pergunta, e o formulário espera ("é sobre o comando" volta nele)
    const semAnexo = !corpo.fotos.length && !corpo.documentos.length, q = timi!.gestao && semAnexo && !treino ? assuntoDe(semOfensa(disse).resto) : null, sobreGestao = Boolean(q?.claro && q.pergunta)
    if (volta) { if (guardados.current.length) setArquivos((l) => [...new Set([...guardados.current, ...l])]); reabre(volta, 'Certo, vamos terminar isso. Confira:'); return }
    const muda = aberta && semAnexo && !sobreGestao ? ajustarFicha(disse, aberta.campos, Object.fromEntries(aberta.campos.map((c) => [c.k, c.valor])), undefined, { titulo: aberta.titulo }) : null
    if (aberta && muda) { reabre({ ...aberta, aviso: /as pessoas/.test(muda.mudou) ? undefined : aberta.aviso, campos: aberta.campos.map((c) => ({ ...c, valor: muda.v[c.k] ?? c.valor })) }, muda.pergunta ?? (muda.mudou ? `Mudei ${muda.mudou}. Confira:` : 'É esse mesmo. Confira:')); return }
    // os avisos que ele acabou de contar esperam resposta: "aceito" é sobre eles
    const contou: Fala[] = []; for (const f of [...falas].reverse()) { if (f.de !== 'timi' || !f.aviso) break; contou.push(f) }
    let perdido = 0; for (const f of [...falas].reverse()) { if (f.de !== 'timi') continue; if (!/^(?:Não entendi\. |Ainda não entendi)/.test(f.texto)) break; perdido++ }
    const com: Contexto = { aviso: contou.reverse().flatMap((f) => respostasDe(f.aviso!).map((r) => r.acao)), vida: v, possiveis, cria: timi!.cria, podeObra: nucleo, nomeTipo, cores: TEMAS, pode: (a, i) => podeFazer(a, i, age.eu, age.veTudo, age.adm), ultimos: ultimosDitos(falas), pendente, anterior: anterior.current, comFicha: tinhaFicha, daFicha: aberta ? aberta.acao : undefined, ultimaFala: [...falas].reverse().find((f) => f.de === 'timi')?.texto }
    const comArquivo = corpo.fotos.length + corpo.documentos.length > 0
    if (sobreGestao) com.pendente = undefined
    let entendeu: Entendido | null = comArquivo ? null : entender(disse, com)
    // ofensa contra colega: registra, e na segunda vez avisa o chefe da secretaria (dono 27/12 12h01). No treino nada se registra
    if (entendeu?.contra && entendeu.j.formato === 'resposta' && !treino) { const r = await registrarOfensa(v.eu, entendeu.contra, v.membros); if (r) entendeu = { ...entendeu, j: { ...entendeu.j, resposta: r } } }
    // xingamento, "hum", "kkk": é conversa, não vira pedido, e o formulário que estava aberto continua ali (dono 27/12 10h40)
    if (aberta && (entendeu?.calma || entendeu?.sei) && entendeu.j.formato === 'resposta') { reabre(aberta, `${entendeu.j.resposta} O formulário continua aqui.`); return }
    // não é do que ele foi treinado, ou continua a resposta do apoio: passa a vez, e guarda a resposta das regras para se ninguém atender
    const seguida = !comArquivo && !sobreGestao ? apoio.current.vinha : '', reserva = entendeu && !treino && !entendeu.contra && passaAVez(entendeu, disse, seguida) ? entendeu : null
    if (reserva) entendeu = null
    // o placar que o dono acompanha no Time ADM (dono 28/12): o que ele resolveu sozinho. O que vai ao apoio, o servidor conta
    const conta = (como: 'sozinho' | 'nao') => { if (!treino && !comArquivo && !entendeu?.calma) contaNoPlacar(como) }
    if (entendeu) conta('sozinho')
    // dono 27/12 2h10: chefes e gabinetes perguntam aqui dos dados públicos, das metas e do pente-fino, lidos agora. Pedido de fazer algo vem antes,
    // e cartão com aquele nome também: aí o dado público vem logo depois
    const antes = gestao.current; gestao.current = undefined
    const doApp = entendeu && (entendeu.j.formato !== 'resposta' || entendeu.pendente) && !(entendeu.j.formato === 'resposta' && /\?\s*$/.test(disse))
    const g = timi!.gestao && !comArquivo && (!aberta || sobreGestao) && !treino && !doApp && !entendeu?.calma && !entendeu?.sei && !(pedeConceito(disse) && !perguntaOQueEPente(disse)) && !(seguida && !ehPergunta(disse)) ? await responderGestao(semOfensa(disse).resto || disse, timi!.gestao, v.itens, antes, !entendeu || Boolean(entendeu.fraco)) : null
    const contaGestao = (g: FalaGestao) => {
      const cartao = entendeu?.j.formato === 'resposta' && entendeu.j.itens.length && g.assunto === 'dados' ? entendeu.j : null
      gestao.current = g.assunto; apoio.current = { vinha: '', pergunta: '' }; setPendente(undefined); setArquivos([]); if (aberta) deixar(aberta)
      setFalas((l) => [...l.map((x) => (x === dela && ouvido?.transcricao ? { ...x, texto: disse } : x)), ...(cartao ? [{ de: 'timi' as const, texto: cartao.resposta, itens: cartao.itens }] : []), { de: 'timi', texto: g.texto, abrir: g.abrir, quadro: g.quadro, ...(g.reservado ? { reservado: true } : {}) }])
      setConversa((c) => `${c}${c ? '\n' : ''}A pessoa disse: ${disse}\nVocê respondeu: ${g.assunto === 'pente' ? 'sobre o pente-fino' : g.texto}`.slice(-3500))
    }
    if (g) { if (!entendeu) conta('sozinho'); contaGestao(g); return }
    // com o formulário aberto, a frase que falta nele ("porque choveu") continua sendo dele
    if (!entendeu && !reserva && aberta && semAnexo && !ehPergunta(disse) && !entender(disse, { ...com, sozinho: true })) {
      const falta = ajustarFicha(disse, aberta.campos, Object.fromEntries(aberta.campos.map((c) => [c.k, c.valor])), undefined, { resto: true })
      if (falta) { reabre({ ...aberta, campos: aberta.campos.map((c) => ({ ...c, valor: falta.v[c.k] ?? c.valor })) }, falta.pergunta ?? 'Confira:'); return }
    }
    // dono 29/12: alguém já ensinou este jeito de pedir? As regras montam, sem gasto. Se não der, segue para o apoio
    const solta = !entendeu && !treino && !comArquivo && !seguida && !aberta && (!reserva || Boolean(reserva.duvida)), molde = solta ? moldeDe(disse, com) : '', sabidos = molde ? await comEspera(jeitosParecidos(molde), 5000) : null
    const sabe = sabidos?.length ? usarJeito(disse, sabidos, com) : null
    if (sabe) { entendeu = sabe.r; conta('sozinho') }
    const doApoio = entendeu || treino ? null : await comEspera(aoTimi({ texto: disse, audio: undefined, seguida: Boolean(seguida), errada: seguida && dizQueErrou(disse) ? apoio.current.pergunta : undefined }), comArquivo ? 60000 : 30000)
    // dono 28/12 15h43: "o Gemini tem que intervir e ver se o dado não está no Nosso Time". Ele entende a pergunta; quem lê o número é o app
    if (doApoio?.formato === 'resposta' && timi!.gestao && !comArquivo) {
      let achou: FalaGestao | null = null
      const buscas = buscasDoApoio(doApoio.procurar, doApoio.resposta, disse)
      for (const x of buscas) { const r = await responderGestao(x, timi!.gestao, v.itens, antes, true, true); if (r && (r.quadro || !achou)) achou = r; if (r?.quadro || r?.assunto === 'pente') break }
      if (achou) { contaGestao(achou); return }
      if (doApoio.procurar || desviou(doApoio.resposta)) doApoio.resposta = SEM_O_DADO
    }
    // resposta do apoio com um formulário aberto: responde, e o formulário continua ali
    if (aberta && doApoio?.formato === 'resposta') { reabre(aberta, `${doApoio.resposta}\nO formulário continua aqui.`); return }
    if (!entendeu && (!doApoio || doApoio.formato === 'desligado' || doApoio.formato === 'ouvi')) conta('nao')
    if (!entendeu && (!doApoio || doApoio.formato === 'desligado' || doApoio.formato === 'ouvi')) entendeu = reserva ?? entender(disse, { ...com, sozinho: true }) ?? (aberta && !comArquivo ? null : (!comArquivo && sobreQuem(disse, com)) || naoEntendi(com, comArquivo, perdido, disse))
    if (!entendeu && aberta && (!doApoio || doApoio.formato === 'desligado' || doApoio.formato === 'ouvi')) {
      const texto = semAnexo ? ajustarFicha(disse, aberta.campos, Object.fromEntries(aberta.campos.map((c) => [c.k, c.valor])), undefined, { resto: true }) : null
      if (texto) { reabre({ ...aberta, campos: aberta.campos.map((c) => ({ ...c, valor: texto.v[c.k] ?? c.valor })) }, texto.pergunta ?? 'Confira:'); return }
      reabre(aberta, 'Não entendi essa parte. O formulário continua aqui: toque na linha que quer mudar.'); return }
    deixar(aberta || undefined)
    const j = entendeu ? entendeu.j : (doApoio as Exclude<typeof doApoio, ParaOAgente | null>)
    const ensina = (f: Ficha) => { jeito.current = { usado: sabe?.jeito, novo: solta && !entendeu && !ABA_ESPELHO && j.formato !== 'resposta' ? jeitoDe(disse, j, com) ?? undefined : undefined, v: quemQual(f, Object.fromEntries(f.campos.map((x) => [x.k, x.valor]))) } }
    const falou = entendeu ? '' : j.formato === 'resposta' ? j.resposta : 'pergunta' in j ? j.pergunta : ''
    apoio.current = falou ? { vinha: vinhaDe(falou), pergunta: seguida && dizQueErrou(disse) ? apoio.current.pergunta : disse } : { vinha: '', pergunta: '' }
    setPendente(entendeu?.pendente)
    if (entendeu?.pendente) anterior.current = entendeu.pendente; else if (j.formato !== 'resposta') anterior.current = undefined
    const responde = (f: Omit<Fala, 'de'>, lembra: string) => {
      setFalas((l) => [...l.map((x) => (x === dela && ouvido?.transcricao ? { ...x, texto: disse } : x)), { de: 'timi', ...f }, ...(entendeu?.acompanhar ? [{ de: 'timi' as const, ...entendeu.acompanhar }] : [])])
      setConversa((c) => `${c}${c ? '\n' : ''}A pessoa disse: ${disse}\nVocê respondeu: ${lembra}`.slice(-3500))
    }
    // dono 27/12 22h28: pediu para mandar algo a quem está acima. O Timi responde com o texto aprovado (as regras do banco também recusam)
    const marcou = 'pessoas' in j ? j.pessoas : []
    const chefeNoChat = j.formato === 'acao' && j.acao === 'mensagem' ? acimaNoTexto(disse, acima.filter((m) => !v.conversas.some((x) => x.outro === m.id)), possiveis) : undefined
    if (chefeNoChat && !marcou.includes(chefeNoChat.id)) { const aviso = textoChatFechado(chefeNoChat.nome); setArquivos([]); responde({ texto: aviso }, aviso); return }
    const pedeDemanda = j.formato === 'acao' ? /^(?:passar|apoio)$/.test(j.acao) : j.formato === 'resposta' ? !j.itens.length && !/\?\s*$/.test(disse) && /\b(?:mand(?:a|e|ar)|envi(?:a|e|ar)|marc(?:a|ar)|marque|pass(?:a|e|ar)|cobr(?:a|e|ar)|convid(?:a|e|ar))\b/i.test(disse) : j.formato !== 'lembrete'
    const deCima = pedeDemanda ? acimaNoTexto(disse, acima, possiveis) : undefined
    if (deCima && !marcou.includes(deCima.id)) {
      const aviso = textoAcima(deCima.nome)
      if (j.formato === 'resposta' || j.formato === 'acao' || j.pergunta || !j.pessoas.length) { setArquivos([]); responde({ texto: aviso }, aviso); return }
      setFicha(fichaDeCriar(j, age)); responde({ texto: `${aviso} Montei com as outras pessoas para você conferir:`, montou: true }, `${aviso} Montei ${j.formato} "${j.titulo}" com as outras pessoas.`); return
    }
    if (j.formato === 'resposta') { if (!comArquivo || (!entendeu && !/\?\s*$/.test(j.resposta))) setArquivos([]); responde({ texto: j.resposta, itens: j.itens, abrir: j.abrir }, `${j.resposta}${entendeu?.acompanhar ? `\n${entendeu.acompanhar.texto}` : ''}`); return }
    if (j.formato === 'acao') {
      const fi = fichaDaAcao(j, age)
      if (typeof fi === 'string') { responde({ texto: fi, itens: j.itens }, fi); return }
      ensina(fi)
      setFicha(fi); responde({ texto: entendeu?.antes ?? j.resposta, montou: true }, `preparei "${fi.nome}: ${fi.titulo}" para a pessoa conferir`)
      return
    }
    if (j.pergunta) { responde({ texto: j.pergunta }, j.pergunta); return }
    ensina(fichaDeCriar(j, age))
    setFicha(fichaDeCriar(j, age))
    if (j.formato === 'anotacao') { responde({ texto: entendeu?.antes ?? 'Vou guardar assim:', montou: true }, `preparei a anotação "${j.descricao || j.titulo}" para a pessoa guardar`); return }
    responde({ texto: entendeu?.antes ?? 'Montei para você conferir:', montou: true }, `montei ${j.formato} "${j.titulo}", prazo ${quando(j.prazo)}, para ${possiveis.filter((m) => j.pessoas.includes(m.id)).map((m) => m.nome).join(', ') || 'ninguém ainda'}. ${j.descricao}`)
  }
  /** Apagar o que escreveu (dono 27/12 12h02). O pedido que ficou no ar vai junto; o que já foi enviado não muda. */
  function apagarFala(id: string) {
    void executar(async () => {
      const ids = falasDaPergunta(falas, id), some = new Set(ids); if (!ids.length) return
      if (!treino) await apagarFalas(timi!.eu.id, gravadas.current, ids)
      if (falas.some((f) => f.montou && f.id && some.has(f.id))) setFicha(null)
      if (falas.length && some.has(falas[falas.length - 1].id ?? '')) { setPendente(undefined); anterior.current = undefined; deixada.current = undefined }
      setConversa(''); setLista((l) => l.filter((f) => !f.id || !some.has(f.id)))
    })
  }
  const acaba = (texto: string, itens?: string[]) => { setFicha(null); setArquivos([]); setFalas((l) => [...l.filter((f) => !f.montou), { de: 'timi', texto, itens, feito: true }]); setConversa((c) => `${c}\nFeito: ${texto}`.slice(-3500)) }
  async function concluir(fi: Ficha, v: Record<string, string>) { const r = await fi.fazer(v, arquivos); acaba(r.diz, r.itens); aprende(fi, v) }
  /** Desistiu do que veio de um jeito guardado: foi entendido errado, e ele sai da memória. */
  const esquece = () => { if (jeito.current.usado) void ensinarJeito(jeito.current.usado, true); jeito.current = { v: '' } }
  /** Confirmado: guarda o jeito novo, só se a pessoa e o dia ficaram como ele entendeu. Trocou, não era bem aquilo. */
  const aprende = (fi: Ficha, v: Record<string, string>) => { const { novo, v: era } = jeito.current; jeito.current = { v: '' }; if (novo && era === quemQual(fi, v)) void ensinarJeito(novo) }
  /** A pessoa tocou no botão do formulário: só aqui algo é feito. Excluir pede a senha de 6 dígitos, como na tela. */
  function confirmar(v: Record<string, string>) {
    const fi = ficha; if (!fi || enviando.current) return
    if (treino) { setTreino(false); acaba('Pronto, foi um treino e ninguém recebeu nada. No dia a dia é igual: você pede, confere e toca em Enviar.'); return }
    enviando.current = true
    void executar(async () => { try { if (fi.campos.some((c) => /^(?:texto|longo)$/.test(c.tipo) && temOfensa(v[c.k] ?? ''))) throw new Error('Vamos manter o respeito por aqui. Troque a palavra ofensiva para enviar.'); if (fi.senha && !(await pedirSenha(fi.senha))) return; await concluir(fi, v) } finally { enviando.current = false } })
  }
  function receber(j: ComandoMontado) {
    setR(j); setFormato('simples'); /* dono 27/12: monitoramento virou meta; pela voz só sai comando ou tarefa */ setDestinos(j.pessoas); setResp(j.responsavel); setTitulo(j.titulo); setDescricao(j.descricao)
    setPrazo(paraCampo(j.prazo || Date.now() + 2 * 864e5)); setNivel(j.nivel); setLocal(j.local)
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

  if (passo === 'falar' && timi) {
    return <ConversaTimi arquivos={arquivos} mudarArquivos={mudarDoFormulario} chat={timi.chat} gestao={Boolean(timi.gestao)} escrito={escrito} explica={explica} tipo={timi.eu.tipo} falas={treino ? falas.filter((f) => f.treino) : semCobrados(falas)} abrindo={!historico.pronto} antigas={historico.mais && !treino ? () => setHistorico((h) => ({ ...h, quantas: h.quantas + POR_VEZ })) : undefined} itens={[...timi.itens, ...(vida?.itens ?? []).filter((x) => !timi.itens.some((i) => i.id === x.id))]} reunioes={timi.reunioes} ir={timi.ir} formulario={escrever ?? voltar} texto={texto} setTexto={setTexto} mandar={pronto} verMais={gestao.current === 'dados' && temResto() ? () => mandarAoTimi('mostra o resto') : undefined} pensa={ocupado} grava={gravando} segundos={segundos}
      ficha={ficha ?? undefined} respostas={(f) => (f.aviso ? respostasDe(f.aviso) : [])} responder={responderAviso} apagar={apagarFala} confirmar={confirmar} desistir={() => { setFicha(null); setArquivos([]); setFalas((l) => [...l.filter((f) => !f.montou), { de: 'timi', texto: 'Tudo bem, não fiz nada.' }]); esquece() }} online={online} treino={treino} miniaturas={miniaturas} avisos={<><Mensagens />{audio && !gravando && !ocupado && <p className="cv-ok"><Icone n="mic" t={16} />Áudio gravado.<button type="button" onClick={pronto}>Tentar de novo</button><button type="button" onClick={() => setAudio(null)}>Apagar</button></p>}</>}
      extras={<>
        <label><Icone n="camera" />Foto<input type="file" hidden accept="image/*" capture="environment" onChange={(e) => { anexar(e.target.files); e.target.value = '' }} /></label>
        <ClipeDuasEscolhas rotulo="Arquivo" anexar={anexar} /></>}
      mic={<button ref={micRef} type="button" className={'tm-mic' + (gravando ? ' on' : '')} disabled={ocupado} aria-label={gravando ? 'Parar e enviar ao Timi' : 'Falar com o Timi'}
        onPointerDown={(e) => { if (e.button === 0) apertou() }} onPointerUp={soltou} onPointerCancel={soltou} onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => { if (e.detail === 0) { if (gravando) parar(); else void comecar() } }}><Icone n="mic" t={22} /></button>} />
  }
  if (passo === 'falar') return (
    <div className={'cv' + (escrever ? ' cv-orbita' : '')}>
      <div className="cv-topo"><button type="button" className="cv-volta" onClick={voltar} aria-label="Voltar"><Icone n="voltar" /></button><b>{escrever ? 'Novo comando' : 'Por voz'}</b></div>
      {escrever && <h1 className="cv-fale">{gravando ? 'Estou ouvindo' : 'Toque e fale'}</h1>}
      <Mensagens />
      {pergunta && (
        <div className="cv-duvida cv-pergunta">
          <b>{pergunta}</b>
          <small>Responda falando ou escrevendo e toque em Pronto.</small>
          <button type="button" onClick={() => { setPergunta(''); setConversa('') }}>Começar de novo</button>
        </div>
      )}
      <textarea className="cv-texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} maxLength={3000}
        placeholder={pergunta ? 'Sua resposta…' : escrever ? 'Ou escreva aqui: “Marcos, resolver o mutirão até sexta”. Vale para reunião e lembrete.' : `Fale no microfone ou escreva aqui. Ex.: “Crie um ${nucleo ? 'comando' : 'tarefa'} para o chefe do almoxarifado da Saúde, levantar o estoque de insulina, até sexta, urgente.” ou “Marque uma reunião com o secretário de Educação na quinta às 10h sobre a merenda.” Também dá para anexar o ofício em PDF e tocar em Pronto.`} />
      <div className={'cv-onda' + (gravando ? ' on' : '')} aria-hidden="true">{Array.from({ length: 36 }, (_, k) => <i key={k} style={{ animationDelay: `${(k % 9) * 0.09}s` }} />)}</div>
      {audio && !gravando && <p className="cv-ok"><Icone n="mic" t={16} />Áudio gravado ({segundos}s). Fale de novo para trocar.<button type="button" onClick={() => setAudio(null)}>Apagar</button></p>}
      {escrever && possiveis.length > 0 && <div className="cv-gente" role="group" aria-label="Para quem">{[...possiveis].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id))).slice(0, 4).map((m) => { const on = texto.includes(m.nome); return (
        <button key={m.id} type="button" className={'orb-pessoa' + (on ? ' on' : '')} aria-pressed={on} title={m.nome} onClick={() => setTexto((t) => (on ? t.replace(`Para ${m.nome}: `, '').replace(m.nome, '') : `Para ${m.nome}: ${t}`))}><Avatar nome={m.nome} uid={m.id} on={online.has(m.id)} /><span>{m.nome.split(' ')[0]}</span></button>) })}</div>}
      {miniaturas}
      <div className="cv-baixo">
        <button ref={micRef} type="button" className={'cv-mic' + (gravando ? ' on' : '')} disabled={ocupado} aria-label={gravando ? 'Parar de gravar' : 'Segure para falar'}
          onPointerDown={(e) => { if (e.button === 0) apertou() }} onPointerUp={soltou} onPointerCancel={soltou} onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => { if (e.detail === 0) { if (gravando) parar(); else void comecar() } }}>
          <Icone n="mic" t={44} />
        </button>
        <p className="cv-dica">{gravando ? `Gravando ${segundos}s · solte ou toque para parar` : escrever ? 'Toque para começar, ou segure enquanto fala' : 'Segure enquanto fala'}</p>
        <div className="cv-acoes">
          {escrever && <button type="button" className="cv-acao" onClick={escrever}><Icone n="lapis" />Escrever</button>}
          <ClipeDuasEscolhas className="cv-acao" rotulo="Anexar" anexar={anexar} />
          <label className="cv-acao"><Icone n="camera" />Foto<input type="file" hidden accept="image/*" capture="environment" onChange={(e) => { anexar(e.target.files); e.target.value = '' }} /></label>
          <button type="button" className="cv-acao pronto" disabled={ocupado || gravando} onClick={pronto}><Icone n="ia" />{ocupado ? (pdfsLidos(arquivos).length ? 'O Nosso Time está lendo o ofício…' : 'O Nosso Time está montando…') : 'Pronto'}</button>
          <Ajuda chave="g3-cv-falar" />
        </div>
      </div>
    </div>
  )

  // dono 27/12: "Monitoramento" e "Obras" saíram (viraram meta, que o chefe cria na Central)
  const fmts: [Formato, string][] = [['simples', nomeTipo]]
  return (
    <div className="cv">
      <div className="cv-topo"><button type="button" className="cv-volta" onClick={() => setPasso('falar')} aria-label="Voltar"><Icone n="voltar" /></button><b>Confira e envie</b></div>
      <Mensagens />
      {r?.duvida && <p className="cv-duvida">{r.duvida}</p>}
      {r?.transcricao && <p className="cv-disse"><small>Você disse</small>“{r.transcricao}”</p>}
      {fmts.length > 1 && <div className="cv-seg" role="tablist">{fmts.map(([f, t]) => <button key={f} type="button" className={formato === f ? 'on' : ''} onClick={() => setFormato(f)}>{t}</button>)}</div>}
      <div className="cv-form">
        <div className="cv-campo"><span>Para quem</span><EscolherPessoas membros={possiveis} acima={acima} escolhidos={destinos} mudar={setDestinos} online={online} ferias={ferias} /></div>
        {escolhidos.length > 1 && (
          <label className="cv-campo"><span>Responsável</span>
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
      <p className="cv-dica esq">{r?.duvida ? 'Complete o que falta e toque em Enviar.' : 'Confira e mude o que quiser. Só vai quando você tocar em Enviar.'}</p>
      <div className="cv-dois">
        <button type="button" className="cv-btn cinza" onClick={() => setPasso('falar')}>Cancelar</button>
        <button type="button" className="cv-btn cv-enviar" disabled={ocupado} onClick={mandar}><Icone n="enviar" />{ocupado ? 'Enviando…' : 'Enviar'}<Ajuda chave="g3-cv-enviar" /></button>
      </div>
    </div>
  )
}
