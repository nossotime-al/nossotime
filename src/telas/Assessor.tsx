/*
 * O Timi na tela, em qualquer aparelho (dono 27/12 9h57). Quem decide o que ele diz é src/lib/assessorTimi.ts; aqui é o desenho.
 * Celular: a nuvenzinha sai do rosto dele, na barra de baixo. Tela grande (dono 27/12 10h07, "1 e 3 juntos"): ao abrir ele vem para o meio
 * e fala do dia; depois fica no lugar do botão Criar, e a nuvenzinha sai dali. Tocar nele abre a conversa do lado, com a tela no lugar.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { falaDoTimi, type BotaoDaFala, type FalaDoTimi } from '../lib/assessorTimi'
import type { Item, Membro, Reuniao } from '../lib/modelo'
import type { Notificacao } from '../lib/notificacoes'
import { aprendeuLicao, licaoDeHoje, useEnsino } from '../lib/ensino'
import { guardarPergunta, perguntarAoTimi } from '../lib/timi'
import { pedirFazer, podeAqui } from '../lib/fazerAqui'
import { pedirCobranca } from './fone/Orbita'
import { verLicao } from './fone/Ensino'
import { RostoTimi } from './fone/Timi'
import { gestoDoHumor, TimiVivo } from './fone/TimiVivo'
import './assessor.css'

const ABRIR = 'nt-timi'
export const abrirTimi = () => dispatchEvent(new Event(ABRIR))
let naoLidos: Notificacao[] = []
/** O App chama antes de desenhar as barras: o botão do Timi, em qualquer uma, conta os mesmos avisos. */
export const avisosDoTimi = (l: Notificacao[]) => { naoLidos = l.filter((n) => !n.lido) }
/** No lugar do Criar da tela grande, com os avisos novos contados, como no celular. */
export const BotaoTimi = ({ classe }: { classe: string }) => <button type="button" data-visita="criar" data-timi="botao" className={classe + ' as-botao'} aria-label="Timi, seu assessor" onClick={abrirTimi}><RostoTimi avisos={naoLidos} /><span>Timi</span>{naoLidos.length > 0 && <b className="as-conta" title="Avisos novos">{naoLidos.length > 9 ? '9+' : naoLidos.length}</b>}</button>

const DITAS = 'nt-timi-ditas', MEIA_HORA = 18e5
const lerDitas = (): string[] => { try { return JSON.parse(sessionStorage.getItem(DITAS) || '[]') as string[] } catch { return [] } }
const guardarDita = (id: string) => { try { sessionStorage.setItem(DITAS, JSON.stringify([...lerDitas(), id].slice(-80))) } catch { /* sem armazenamento: pode repetir ao recarregar */ } }
/** Uma janela que pede resposta (ciência, cobrança, aviso fixado, primeiro uso, senha) vem antes: o Timi espera a vez dele. */
const temJanela = () => Boolean(document.querySelector('[aria-modal=true], .ci-veu, .cb-veu, .fx-veu, .pp-veu, .ini-veu, .pv, .en, .menu-fundo'))
type Onde = { estilo: CSSProperties; lado: 'baixo' | 'cima' | 'direita' | 'solta' }
/** A nuvem nasce do botão dele: embaixo, em cima (barra de baixo do tablet) ou ao lado (barra da esquerda). */
function ondeFica(): Onde {
  const r = [...document.querySelectorAll<HTMLElement>('[data-timi=botao]')].map((b) => b.getBoundingClientRect()).find((x) => x.width > 0)
  if (!r) return { lado: 'solta', estilo: { right: 24, top: 84 } }
  if (r.left < 40 && r.right < innerWidth / 2 && r.bottom < innerHeight - 200) return { lado: 'direita', estilo: { left: r.right + 34, top: Math.max(12, r.top - 14) } }
  const x = Math.max(16, Math.min(r.left - 24, innerWidth - 424)), p = { left: x, '--as-p': `${r.left + r.width / 2 - x - 24}px` } as CSSProperties
  return r.top > innerHeight / 2 ? { lado: 'cima', estilo: { ...p, bottom: innerHeight - r.top + 34 } } : { lado: 'baixo', estilo: { ...p, top: r.bottom + 32 } }
}

export function Assessor({ eu, itens, reunioes, rota, arg, ir, celular, calado = false, mensagens = [], conversa }: { /** conversas do Chat sem ler */ mensagens?: { outro: string; nome: string; em: number }[]; eu: Membro; itens: Item[]; reunioes: Reuniao[]; rota: string; arg?: string; ir: (h: string) => void; celular: boolean; /** o Time ADM olhando como outra pessoa: ele não puxa conversa */ calado?: boolean; /** a conversa do lado, só na tela grande */ conversa: (fechar: () => void) => ReactNode }) {
  const [fala, setFala] = useState<FalaDoTimi | null>(null), [aberta, setAberta] = useState(false), [volta, setVolta] = useState(0), [onde, setOnde] = useState<Onde>()
  const abriu = useRef(true), desde = useRef(Date.now()), lado = useRef<HTMLElement>(null), tela = `${rota}/${arg ?? ''}`, novos = naoLidos.map((n) => n.id).join()
  const ensino = useEnsino(), licao = celular ? undefined : licaoDeHoje(eu.tipo, ensino, Date.now(), true)?.licao
  const cena = Boolean(fala?.abertura) && !celular, temDados = itens.length > 0 || reunioes.length > 0
  useEffect(() => { const t = setInterval(() => setVolta((n) => n + 1), 6e4); return () => clearInterval(t) }, [])
  // voltou ao app depois de um tempo com ele escondido: conta como abrir de novo
  useEffect(() => {
    let saiu = 0
    const f = () => { if (document.hidden) saiu = Date.now(); else if (saiu && Date.now() - saiu > MEIA_HORA) { abriu.current = true; setVolta((n) => n + 1) } }
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f)
  }, [])
  // mudou de tela: a fala da tela de antes sai
  useEffect(() => { setFala(null) }, [tela])
  useEffect(() => {
    if (calado || aberta || fala || rota === 'novo') return
    // sem nada carregado ainda, espera um pouco mais: não dizer "tudo em dia" antes da hora
    let t = setTimeout(function olhar() {
      if (temJanela()) { t = setTimeout(olhar, 1500); return }
      const f = falaDoTimi({ eu, itens, reunioes, avisos: naoLidos.filter((n) => n.em > desde.current), mensagens: celular ? [] : mensagens, rota, arg, abriu: abriu.current && (!rota || rota === 'painel'), licao, podeAqui: rota === 'item' ? podeAqui(arg) : null }, new Set(lerDitas()))
      if (!f) return
      if (f.abertura) abriu.current = false
      guardarDita(f.id); setFala(f)
    }, temDados ? 900 : 5000)
    return () => clearTimeout(t)
  }, [calado, temDados, tela, volta, aberta, novos, Boolean(fala), licao?.id, mensagens.map((m) => m.outro + m.em).join()])
  useEffect(() => { const f = () => { setFala(null); setAberta(true) }; addEventListener(ABRIR, f); return () => removeEventListener(ABRIR, f) }, [])
  useEffect(() => { if (!fala && !aberta) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFala(null); setAberta(false) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [fala, aberta])
  useEffect(() => { if (aberta) lado.current?.focus({ preventScroll: true }) }, [aberta])
  // tela menor (tablet): a conversa cobre quase tudo, então sai da frente quando ele abre outra tela
  useEffect(() => { if (innerWidth < 1100) setAberta(false) }, [tela])
  useEffect(() => { if (!fala || celular || cena) return; const f = () => setOnde(ondeFica()); f(); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [fala, celular, cena])
  // o rosto dele, no botão ou na barra de baixo, acompanha o que ele está dizendo
  useEffect(() => { const d = document.documentElement.dataset; if (fala) d.timiHumor = fala.humor; return () => { delete d.timiHumor } }, [fala])
  const tocar = (b: BotaoDaFala) => {
    setFala(null)
    if (b.licao) { if (licao) { if (b.licao === 'ver') verLicao(licao); else aprendeuLicao(licao.id) } return }
    if (b.fazer) { if (arg) pedirFazer(arg, b.fazer); return }
    if (b.cobrar) { pedirCobranca(b.cobrar); ir('#item/' + b.cobrar) } else if (b.pergunta) { if (celular) perguntarAoTimi(b.pergunta); else { guardarPergunta(b.pergunta); abrirTimi() } } else if (b.ir) ir(b.ir)
  }
  const lugar = celular ? 'celular' : cena ? 'cena' : 'botao'
  return createPortal(<>
    {fala && !aberta && (cena || celular || onde) && <div className="as-fala" data-lugar={lugar} data-lado={lugar === 'botao' ? onde?.lado : undefined} data-humor={fala.humor} role="status" style={lugar === 'botao' ? onde?.estilo : undefined} onClick={cena ? (e) => { if (e.target === e.currentTarget) setFala(null) } : undefined}>
      {cena && <TimiVivo className="as-ator" gesto={gestoDoHumor(fala.humor, 'oi')} />}
      <div className="as-nuvem">
        <button type="button" className="as-x" aria-label="Fechar" onClick={() => setFala(null)}><Icone n="fechar" t={18} /></button>
        <b>{fala.titulo}</b><p>{fala.texto}</p>
        {fala.botoes.length > 0 && <span className="as-botoes">{fala.botoes.slice(0, 2).map((b) => <button key={b.nome} type="button" onClick={() => tocar(b)}>{b.nome}</button>)}</span>}
      </div>
    </div>}
    {aberta && !celular && <aside ref={lado} tabIndex={-1} className="timi-lado" aria-label="Conversa com o Timi"><button type="button" className="as-x" aria-label="Fechar a conversa" onClick={() => setAberta(false)}><Icone n="fechar" t={20} /></button>{conversa(() => setAberta(false))}</aside>}
  </>, document.body)
}
