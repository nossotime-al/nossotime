import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { Avatar, EscolherPessoas, useAcao } from '../ui'
import { mudarReuniao } from '../lib/dados'
import { LAYOUTS_DO_ESTILO, useEstilo } from '../lib/estilo'
import { acimaDe, podeMarcar, type Membro, type Reuniao } from '../lib/modelo'
import { naSalaAgora } from '../lib/salaVideo'
import { alternarCam, alternarMic, alternarTela, entrar, lerRecados, limpar, mandarRecado, podeMostrarTela, sair, useSala, virarCamera, type Pessoa, type Sala } from '../video/motor'
import { useEstouNaSala } from '../video/naSala'
import { posesSala, type Lugar } from '../video/poses'
import { Marca } from './fone/Completa'
import { BotaoLayoutDados } from './inicio/CenaDados'
import { criarFitas, type Fitas } from './inicio/fitas'
import './inicio/inicio.css'
import './salas.css'
import './sala-video.css'
import { Ajuda } from './Ajuda'

/*
 * A sala de vídeo (dono 27/12). Na tela grande a sala é o layout que a pessoa escolheu (modelo 1); no celular é um modelo só, o Círculo (modelo A).
 * Sem câmera e sala vazia mostram o papel de parede com o logo do Nosso Time. Quem pode entrar já foi conferido na porta e no servidor.
 */
type Props = { r: Reuniao; org: string; orgNome: string; /** a secretaria de quem está usando */ minhaOrg: string; eu: Membro; membros: Membro[]; online: Set<string>; /** quem chamou a reunião ou o ADM, na própria secretaria */ podeConvidar: boolean; tituloDe: (item: string) => string | undefined; inst: string; celular: boolean; voltar: () => void }
type Painel = '' | 'chat' | 'pauta' | 'convidar' | 'mais' | 'encerrar'
/** Dono 27/12 11h15: quem criou a reunião encerra de dentro da sala. Os outros só saem. */
const souQuemCriou = (t: Props) => t.podeConvidar && t.r.criador === t.eu.id
const curto = (n = '') => n.replace(/^secretaria (municipal |estadual |de estado )?(de |da |do )?/i, '')

function Video({ s, espelho, inteiro }: { s: MediaStream; espelho?: boolean; inteiro?: boolean }) {
  const el = useRef<HTMLVideoElement>(null)
  useEffect(() => { const v = el.current!; v.srcObject = s; void v.play().catch(() => undefined); return () => { v.srcObject = null } }, [s])
  return <video ref={el} autoPlay muted playsInline className={(espelho ? 'espelho ' : '') + (inteiro ? 'inteiro' : '')} />
}
/** A voz de cada pessoa. O iPhone às vezes só deixa o som sair depois de um toque: o próximo toque na tela libera. */
function Voz({ s }: { s: MediaStream }) {
  const el = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const a = el.current!, tocar = () => a.play().then(() => removeEventListener('pointerup', tocar), () => undefined)
    a.srcObject = s; addEventListener('pointerup', tocar); void tocar()
    return () => { removeEventListener('pointerup', tocar); a.srcObject = null }
  }, [s])
  return <audio ref={el} autoPlay />
}
const Vozes = ({ l }: { l: Pessoa[] }) => <>{l.map((p) => !p.eu && p.som && <Voz key={p.id} s={p.som} />)}</>
function Relogio({ de }: { de: number }) {
  const [t, setT] = useState(Date.now)
  useEffect(() => { const x = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(x) }, [])
  const s = Math.max(0, Math.floor((t - de) / 1000)), d = (n: number) => String(n).padStart(2, '0'), h = Math.floor(s / 3600)
  return <>{h ? h + ':' : ''}{d(Math.floor(s / 60) % 60)}:{d(s % 60)}</>
}
type Quadro = { k: string; p: Pessoa; tela?: boolean }
/** A ordem: a tela mostrada, quem a pessoa fixou, quem está falando, e os outros sem pular de lugar. */
function quadros(s: Sala, fixa: string): Quadro[] {
  const outros = s.pessoas.filter((p) => !p.eu), eu = s.pessoas.filter((p) => p.eu), l: Quadro[] = [...outros, ...eu].map((p) => ({ k: p.id, p }))
  const tela = s.pessoas.find((p) => p.tela), q: Quadro[] = tela ? [{ k: 'tela', p: tela, tela: true }, ...l] : l
  const foco = q.find((x) => x.k === fixa) ?? (tela ? q[0] : q.find((x) => x.k === s.falando && !x.p.eu)) ?? q[0]
  return foco ? [foco, ...q.filter((x) => x !== foco)] : []
}
const Cara = ({ q, rosto }: { q: Quadro; /** pequeno demais para o logo */ rosto?: boolean }) => q.tela ? <Video s={q.p.tela!} inteiro /> : q.p.cam && q.p.video ? <Video s={q.p.video} espelho={q.p.eu} /> : rosto ? <Avatar nome={q.p.nome} uid={q.p.uid} /> : <span className="vc-parede"><Marca /></span>
const nomeDo = (q: Quadro) => (q.tela ? (q.p.eu ? 'Sua tela' : `Tela de ${q.p.nome}`) : q.p.eu ? 'Você' : q.p.nome)

export function SalaDeVideo(t: Props) {
  const { r, org, eu, voltar } = t, s = useSala(), dentro = s.fase === 'dentro' || s.fase === 'voltando'
  useEstouNaSala(dentro, org, r.id, eu, t.minhaOrg)
  useEffect(() => { const f = () => void sair(); addEventListener('pagehide', f); return () => { removeEventListener('pagehide', f); limpar() } }, [])
  useEffect(() => { if (s.fase === 'saiu') voltar() }, [s.fase]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // a tela não apaga no meio da reunião
    if (!dentro || !('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | undefined, fim = false
    const pedir = () => { if (!document.hidden) void navigator.wakeLock.request('screen').then((x) => { if (fim) void x.release(); else trava = x }, () => undefined) }
    pedir(); document.addEventListener('visibilitychange', pedir)
    return () => { fim = true; document.removeEventListener('visibilitychange', pedir); void trava?.release() }
  }, [dentro])
  const conteudo = !dentro ? <Entrada {...t} s={s} /> : t.celular ? <NoCelular {...t} s={s} /> : <NaTelaGrande {...t} s={s} />
  return <>{conteudo}{dentro && <Vozes l={s.pessoas} />}</>
}

/** Antes de entrar: a pessoa se vê, escolhe microfone e câmera e entra. */
function Entrada({ r, org, eu, inst, celular, voltar, s }: Props & { s: Sala }) {
  const [mic, setMic] = useState(s.mic), [cam, setCam] = useState(s.cam), [eco, setEco] = useState<MediaStream | null>(null), [semCam, setSemCam] = useState(false), indo = s.fase === 'entrando'
  useEffect(() => {
    if (!cam || indo) return
    let fim = false, meu: MediaStream | undefined
    void (navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' } }) ?? Promise.reject()).then((x) => { if (fim) return x.getTracks().forEach((k) => k.stop()); meu = x; setEco(x); setSemCam(false) }, () => { if (!fim) setSemCam(true) })
    return () => { fim = true; meu?.getTracks().forEach((k) => k.stop()); setEco(null) }
  }, [cam, indo])
  const la = naSalaAgora(r, Date.now()).filter((p) => p.id !== eu.id).length
  const ir = () => void entrar({ inst, org, id: r.id, mic, cam, nome: eu.nome, uid: eu.id })
  return (
    <div className={'vc vc-entrada' + (celular ? ' vc-fone' : ' vc-grande')}>
      <header className="vc-alto"><button type="button" className="vc-voltar" onClick={voltar}><Icone n="voltar" t={20} />Voltar</button><Marca /></header>
      <main>
        <Anel n={6}>{eco ? <Video s={eco} espelho /> : <span className="vc-parede"><Marca /></span>}</Anel>
        <div className="vc-dados">
          <h1>{r.assunto}</h1>
          <p className="vc-sub">{la > 0 && <i className="vc-vivo" />}{la > 1 ? `${la} pessoas esperam você` : la ? 'Uma pessoa espera você' : 'Você é a primeira pessoa na sala'}</p>
          {s.erro ? <p className="vc-erro" role="alert">{s.erro}</p> : cam && semCam && <p className="vc-sub">Câmera não liberada. Você entra sem imagem.</p>}
          <button type="button" className="vc-entrar" disabled={indo} onClick={ir}><Icone n="video" t={22} />{indo ? 'Entrando…' : 'Entrar na sala'}<Ajuda chave="g6-sala-entrar" /></button>
          <div className="vc-escolhas">
            <button type="button" aria-pressed={mic} disabled={indo} onClick={() => setMic(!mic)}><Icone n={mic ? 'mic' : 'mic-fora'} t={19} />Microfone</button>
            <button type="button" aria-pressed={cam} disabled={indo} onClick={() => setCam(!cam)}><Icone n={cam ? 'video' : 'video-fora'} t={19} />Câmera</button>
          </div>
        </div>
      </main>
    </div>
  )
}

/** O círculo de luz: um trecho para cada pessoa; o de quem fala acende em verde. */
function Anel({ n, fala, children }: { n: number; fala?: boolean; children: ReactNode }) {
  const m = Math.max(1, Math.min(10, n)), g = m === 1 ? 6 : Math.min(17, 60 / m + 6), P = (a: number) => { const x = ((a - 90) * Math.PI) / 180; return `${(100 + 91 * Math.cos(x)).toFixed(2)} ${(100 + 91 * Math.sin(x)).toFixed(2)}` }
  return <div className="vc-anel"><svg viewBox="0 0 200 200" aria-hidden="true">{['b', 'f', 'l'].map((c) => <g key={c} className={'vc-' + c}>{Array.from({ length: m }, (_, j) => { const a = (360 * j) / m + g / 2, b = (360 * (j + 1)) / m - g / 2; return <path key={j} className={(fala && !j ? 'fala ' : '') + 'sv-c' + (j % 5)} d={`M${P(a)}A91 91 0 ${b - a > 180 ? 1 : 0} 1 ${P(b)}`} /> })}</g>)}</svg><div className="vc-bola">{children}</div></div>
}

function useQuemDe({ r, membros, minhaOrg, orgNome, eu }: Props) {
  const l = naSalaAgora(r, Date.now())
  return (p: Pessoa) => curto(p.eu ? minhaOrg : l.find((x) => x.id === p.uid)?.de ?? (p.uid && p.uid !== eu.id && membros.some((m) => m.id === p.uid) ? orgNome : ''))
}
const Aviso = ({ s }: { s: Sala }) => { const t = s.fase === 'voltando' ? 'A internet caiu. Voltando para a sala…' : s.aviso; return t ? <p className="vc-aviso" role="status">{t}</p> : null }

function NoCelular(t: Props & { s: Sala }) {
  const { r, s } = t, [fixa, setFixa] = useState(''), [painel, setPainel] = useState<Painel>(''), q = quadros(s, fixa), [foco, ...resto] = q, de = useQuemDe(t), n = s.pessoas.length, fala = Boolean(foco && !foco.tela && s.falando === foco.k)
  const so = n === 1 && !foco?.tela
  return (
    <div className="vc vc-fone vc-dentro">
      <header className="vc-alto"><span><Ajuda chave="g6-sala-controles" /></span><Marca /></header>
      <main>
        <h1>{r.assunto}</h1>
        <p className="vc-sub"><i className="vc-vivo" /><Relogio de={s.inicio} /> · {n} na sala</p>
        {foco && (foco.tela ? <div className="vc-mostra"><Cara q={foco} /></div> : <Anel n={Math.max(n, 1)} fala={fala}><Cara q={foco} /></Anel>)}
        {foco && <><h2>{so ? 'Você é a primeira pessoa na sala' : nomeDo(foco)}</h2><p className="vc-sub">{so ? 'Quem foi convidado entra pelo link da reunião.' : [de(foco.p), foco.tela ? '' : fala ? 'falando' : foco.p.mic ? '' : 'microfone desligado'].filter(Boolean).join(' · ') || '\u00a0'}</p></>}
        <div className="vc-fila">{resto.map((x, j) => <button key={x.k} type="button" className={`sv-c${(j + 1) % 5}` + (s.falando === x.k ? ' fala' : '')} aria-label={`Ver ${nomeDo(x)}`} onClick={() => setFixa(x.k)}>{x.tela ? <Icone n="tv" t={24} /> : <Cara q={x} rosto />}</button>)}</div>
      </main>
      <Aviso s={s} />
      <footer className="vc-pe">
        <button type="button" aria-pressed={s.mic} onClick={() => void alternarMic()}><i><Icone n={s.mic ? 'mic' : 'mic-fora'} t={24} /></i>Microfone</button>
        <button type="button" aria-pressed={s.cam} onClick={() => void alternarCam()}><i><Icone n={s.cam ? 'video' : 'video-fora'} t={24} /></i>Câmera</button>
        <button type="button" onClick={() => setPainel('mais')}><i><Icone n="pontos" t={28} />{s.novos > 0 && <em>{s.novos}</em>}</i>Mais</button>
        <button type="button" className="vc-sair" onClick={() => (souQuemCriou(t) ? setPainel('encerrar') : void sair())}><i><Icone n="fechar" t={24} /></i>{souQuemCriou(t) ? 'Encerrar' : 'Sair'}</button>
      </footer>
      {painel && createPortal(<DeBaixo nome={{ mais: 'Mais', chat: 'Chat', pauta: 'Pauta', convidar: 'Convidar', encerrar: 'Encerrar reunião' }[painel]} fechar={() => setPainel('')}>
        {painel === 'mais' ? <div className="esf-l">
          {([['chat', 'conversa', 'Chat', true], ['pauta', 'documento', 'Pauta', true], ['convidar', 'pessoa', 'Convidar', t.podeConvidar]] as const).map(([p, ic, nome, tem]) => tem && <button key={p} type="button" onClick={() => setPainel(p)}><i className="orb-azul"><Icone n={ic} t={21} /></i><span>{nome}</span>{p === 'chat' && s.novos > 0 && <em>{s.novos}</em>}</button>)}
          {s.cam && <button type="button" onClick={() => { setPainel(''); void virarCamera() }}><i className="orb-azul"><Icone n="atualizar" t={21} /></i><span>Virar a câmera</span></button>}
          {podeMostrarTela() && <button type="button" onClick={() => { setPainel(''); void alternarTela() }}><i className="orb-azul"><Icone n="tv" t={21} /></i><span>{s.mostrando ? 'Parar de mostrar a tela' : 'Mostrar a tela'}</span></button>}
          {fixa && <button type="button" onClick={() => { setPainel(''); setFixa('') }}><i className="orb-azul"><Icone n="equipe" t={21} /></i><span>Voltar para quem está falando</span></button>}
        </div> : <Conteudo {...t} painel={painel} pronto={() => setPainel('')} />}
      </DeBaixo>, document.body)}
    </div>
  )
}
function DeBaixo({ nome, fechar, children }: { nome: string; fechar: () => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  const sai = useRef(fechar); sai.current = fechar
  useEffect(() => { el.current?.focus(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') sai.current() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  return <div className="esf-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}><div ref={el} className="esf vc-folha" tabIndex={-1} role="dialog" aria-modal="true" aria-label={nome}>
    <header><h2>{nome}</h2><button type="button" className="esf-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={22} /></button></header>{children}</div></div>
}

/** Encerrar fecha a sala para todos: a reunião encerrada tira cada um da sala sozinha (App: salaAberta). A ata continua obrigatória, como na tela da reunião. */
function Encerrar({ r, eu }: { r: Reuniao; eu: Membro }) {
  const [ata, setAta] = useState(r.ata?.texto ?? ''), { ocupado, executar, Mensagens } = useAcao()
  return <div className="vc-encerrar">
    <label>O que ficou decidido?<textarea rows={4} value={ata} onChange={(e) => setAta(e.target.value)} placeholder="Uma linha já basta. Vira a ata da reunião." /></label>
    {r.ata_de && r.ata_de.id !== eu.id && !r.ata && <p className="vc-sub">{r.ata_de.nome} ia fazer a ata. Ao encerrar aqui, vale o que você escrever.</p>}
    <Mensagens />
    <button type="button" className="vc-entrar vc-fim" disabled={ocupado || !ata.trim()} onClick={() => void executar(() => mudarReuniao(r.id, { ata: { texto: ata.trim(), link: r.ata?.link, em: Date.now(), por: eu.nome }, status: 'encerrada' }))}>{ocupado ? 'Encerrando…' : 'Encerrar para todos'}<Ajuda chave="g6-sala-encerrar" /></button>
    <button type="button" className="vc-so" disabled={ocupado} onClick={() => void sair()}>Só eu sair, a reunião continua</button>
  </div>
}

function Conteudo(t: Props & { s: Sala; painel: Painel; pronto: () => void }) {
  const { r, s, painel, membros, pronto } = t, [texto, setTexto] = useState(''), [mais, setMais] = useState<string[]>([]), { ocupado, executar } = useAcao(), fim = useRef<HTMLDivElement>(null)
  useEffect(() => { if (painel === 'chat') { lerRecados(); fim.current?.scrollIntoView({ block: 'end' }) } }, [painel, s.recados.length])
  if (painel === 'encerrar') return <Encerrar r={r} eu={t.eu} />
  if (painel === 'chat') return <div className="vc-chat"><div className="vc-recados">{!s.recados.length && <p className="vc-nada">O que for escrito aqui aparece para todos na sala e some no fim.</p>}{s.recados.map((m) => <p key={m.k} className={m.meu ? 'meu' : undefined}>{!m.meu && <b>{m.nome}</b>}{m.texto}</p>)}<div ref={fim} /></div>
    <form onSubmit={(e) => { e.preventDefault(); mandarRecado(texto); setTexto('') }}><input value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva para todos" aria-label="Escreva para todos" /><button type="submit" aria-label="Enviar" disabled={!texto.trim()}><Icone n="enviar" t={21} /></button></form></div>
  if (painel === 'pauta') { const l = (r.assuntos ?? []).map((a) => a.t || (a.item && t.tituloDe(a.item)) || '').filter(Boolean); return <div className="vc-pauta">{r.pauta && <p>{r.pauta}</p>}{l.length > 0 && <ol>{l.map((x, j) => <li key={j}>{x}</li>)}</ol>}{!r.pauta && !l.length && <p className="vc-nada">Esta reunião não tem pauta escrita.</p>}</div> }
  return <div className="vc-convidar"><EscolherPessoas membros={membros.filter((m) => m.ativo && m.id !== r.criador && !r.participantes?.[m.id] && podeMarcar(t.eu, m))} acima={acimaDe(membros, t.eu, (m) => podeMarcar(t.eu, m)).filter((m) => !r.participantes?.[m.id])} escolhidos={mais} mudar={setMais} online={t.online} />
    <button type="button" className="vc-entrar" disabled={ocupado || !mais.length} onClick={() => void executar(async () => { await mudarReuniao(r.id, Object.fromEntries(membros.filter((m) => mais.includes(m.id)).map((m) => [`participantes/${m.id}`, { nome: m.nome, status: 'convidado' }]))); pronto() })}>Convidar<Ajuda chave="g6-sala-convidar" /></button></div>
}

function NaTelaGrande(t: Props & { s: Sala }) {
  const { r, s } = t, layout = LAYOUTS_DO_ESTILO[useEstilo()].dados, vista = layout === 'pagina' ? 'nascente' : layout, de = useQuemDe(t)
  const raiz = useRef<HTMLDivElement>(null), fitas = useRef<Fitas | null>(null), [tam, setTam] = useState({ w: innerWidth, h: innerHeight }), [fixa, setFixa] = useState(''), [painel, setPainel] = useState<Painel>('')
  useLayoutEffect(() => { const el = raiz.current!, f = () => setTam((v) => (v.w === el.clientWidth && v.h === el.clientHeight ? v : { w: el.clientWidth, h: el.clientHeight })); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [])
  useEffect(() => { const c = criarFitas(raiz.current!); fitas.current = c; return () => { c.fim(); fitas.current = null } }, [])
  const { w: W, h: H } = tam, u = Math.max(0.8, Math.min(W / 1440, H / 750, 2.4)), q = quadros(s, fixa), n = q.length, tela = Boolean(q[0]?.tela), largura = painel ? W - 380 * u : W
  const cena = posesSala(vista, n, { W: largura, H, u, topo: 96 * u, piso: H - 104 * u }, tela), cabem = cena.lugares.length, sobra = n - cabem
  useEffect(() => { fitas.current?.ir(cena.fitas, W, H) }, [vista, n, tela, W, H, painel]) // eslint-disable-line react-hooks/exhaustive-deps
  const botao = (nome: string, icone: string, f: () => void, on?: boolean, extra?: ReactNode) => <button type="button" className={'ini-bt' + (on === false ? ' vc-fora' : '')} aria-pressed={on} onClick={f}><Icone n={icone} t={19} /><span>{nome}</span>{extra}</button>
  const abre = (p: Painel) => setPainel(painel === p ? '' : p)
  return (
    <div ref={raiz} className={`ini sv-tela vc vc-sala vc-${vista}`} style={{ '--u': u } as CSSProperties}>
      <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
      {Array.from({ length: 5 }, (_, j) => <i key={j} data-corfita={j} className={'ini-cor sv-c' + j} aria-hidden="true" />)}
      <div className="ini-barra vc-barra">
        <button type="button" className="ini-bt" onClick={() => void sair()}><Icone n="voltar" t={19} /><span>Voltar</span></button>
        <div className="vc-titulo"><h1 title={r.assunto}>{r.assunto}</h1><span><i className="vc-vivo" /><Relogio de={s.inicio} /> · {s.pessoas.length} na sala</span></div>
        <Marca className="vc-marca" />
        <div className="ini-botoes">{t.podeConvidar && botao('Convidar', 'pessoa', () => abre('convidar'))}<BotaoLayoutDados layout={layout} /><Ajuda chave="g6-sala-controles" /></div>
      </div>
      {q.slice(0, cabem).map((x, j) => <Tijolo key={x.k} x={x} l={cena.lugares[j]} j={j} u={u} fala={s.falando === x.k} de={de(x.p)} mais={j === cabem - 1 && sobra > 0 ? sobra : 0} tocar={() => setFixa(fixa === x.k ? '' : x.k)} />)}
      {s.pessoas.length === 1 && !tela && <p className="vc-primeira" style={{ width: largura }}>Você é a primeira pessoa na sala</p>}
      <Aviso s={s} />
      <div className="vc-comandos">
        {botao('Microfone', s.mic ? 'mic' : 'mic-fora', () => void alternarMic(), s.mic)}
        {botao('Câmera', s.cam ? 'video' : 'video-fora', () => void alternarCam(), s.cam)}
        {podeMostrarTela() && botao(s.mostrando ? 'Parar a tela' : 'Mostrar tela', 'tv', () => void alternarTela())}
        {botao('Chat', 'conversa', () => abre('chat'), undefined, s.novos > 0 && painel !== 'chat' && <em className="vc-novo">{s.novos}</em>)}
        {botao('Pauta', 'documento', () => abre('pauta'))}
        <button type="button" className="ini-bt vc-sair" onClick={() => (souQuemCriou(t) ? abre('encerrar') : void sair())}><Icone n="fechar" t={19} /><span>{souQuemCriou(t) ? 'Encerrar' : 'Sair'}</span></button>
      </div>
      {painel && <aside className="vc-lado" aria-label={painel}><header><h2>{{ chat: 'Chat', pauta: 'Pauta', convidar: 'Convidar', encerrar: 'Encerrar reunião', mais: '' }[painel]}</h2><button type="button" className="ini-x" aria-label="Fechar" onClick={() => setPainel('')}><Icone n="fechar" t={21} /></button></header><Conteudo {...t} painel={painel} pronto={() => setPainel('')} /></aside>}
    </div>
  )
}
function Tijolo({ x, l, j, u, fala, de, mais, tocar }: { x: Quadro; l: Lugar; j: number; u: number; fala: boolean; de: string; mais: number; tocar: () => void }) {
  return <>
    {l.predio && l.predio > 8 ? <i className={'vc-predio sv-c' + (j % 5)} aria-hidden="true" style={{ left: l.x, top: l.y + l.h, width: l.w, height: l.predio }} /> : null}
    <button type="button" className={`vc-t sv-c${j % 5}` + (j ? '' : ' foco') + (l.redondo ? ' redondo' : '') + (fala ? ' fala' : '')} style={{ left: l.x, top: l.y, width: l.w, height: l.h }} aria-label={`${nomeDo(x)}${fala ? ', falando' : ''}. Pôr em destaque`} onClick={tocar}>
      <span className="vc-imagem"><Cara q={x} /></span>
      <span className="vc-nome">{fala && <i className="vc-vivo" />}{!x.tela && !x.p.mic && <Icone n="mic-fora" t={(j ? 15 : 20) * u} />}<b>{j && !x.tela && l.w < 150 * u ? nomeDo(x).split(' ')[0] : nomeDo(x)}</b>{!j && de && <small>{de}</small>}</span>
      {mais > 0 && <span className="vc-sobra">+{mais}</span>}
    </button>
  </>
}
