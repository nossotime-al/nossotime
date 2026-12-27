/*
 * O Timi na tela, em qualquer aparelho (dono 27/12 9h57): fala na nuvenzinha quando tem o que dizer (src/lib/assessorTimi.ts) e, na tela
 * grande, ocupa o lugar do botão Criar. Tocar nele abre a conversa do lado, com a tela de antes no lugar.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { falaDoTimi, type BotaoDaFala, type FalaDoTimi } from '../lib/assessorTimi'
import type { Item, Membro, Reuniao } from '../lib/modelo'
import type { Notificacao } from '../lib/notificacoes'
import { perguntarAoTimi } from '../lib/timi'
import { pedirCobranca } from './fone/Orbita'
import { RostoTimi } from './fone/Timi'
import { gestoDoHumor, TimiVivo } from './fone/TimiVivo'
import './assessor.css'

const ABRIR = 'nt-timi'
export const abrirTimi = () => dispatchEvent(new Event(ABRIR))
let avisosAgora: Notificacao[] = []
/** No lugar do Criar da tela grande. */
export const BotaoTimi = ({ classe }: { classe: string }) => <button type="button" data-visita="criar" data-timi="botao" className={classe + ' as-botao'} aria-label="Timi, seu assessor" onClick={abrirTimi}><RostoTimi avisos={avisosAgora} /><span>Timi</span></button>

const DITAS = 'nt-timi-ditas'
const lerDitas = (): string[] => { try { return JSON.parse(sessionStorage.getItem(DITAS) || '[]') as string[] } catch { return [] } }
const guardarDita = (id: string) => { try { sessionStorage.setItem(DITAS, JSON.stringify([...lerDitas(), id].slice(-60))) } catch { /* sem armazenamento: pode repetir ao recarregar */ } }

export function Assessor({ eu, itens, reunioes, avisos, rota, arg, ir, celular, conversa, modelo = 'botao' }: { eu: Membro; itens: Item[]; reunioes: Reuniao[]; avisos: Notificacao[]; rota: string; arg?: string; ir: (h: string) => void; celular: boolean; /** a conversa do lado, só na tela grande */ conversa?: () => ReactNode; modelo?: 'botao' | 'canto' | 'cena' }) {
  avisosAgora = avisos.filter((n) => !n.lido)
  const [fala, setFala] = useState<FalaDoTimi | null>(null), [aberta, setAberta] = useState(false), [minuto, setMinuto] = useState(0), abriu = useRef(true), tela = rota + '/' + (arg ?? '')
  const pronto = itens.length > 0 || reunioes.length > 0
  useEffect(() => { const t = setInterval(() => setMinuto((n) => n + 1), 6e4); return () => clearInterval(t) }, [])
  // mudou de tela: a fala da tela de antes sai
  useEffect(() => { setFala(null) }, [tela])
  useEffect(() => {
    if (!pronto || aberta || rota === 'novo') return
    const t = setTimeout(() => {
      const f = falaDoTimi({ eu, itens, reunioes, rota, arg, abriu: abriu.current && (rota === 'painel' || !rota) }, new Set(lerDitas()))
      if (!f) return
      abriu.current = false; guardarDita(f.id); setFala(f)
    }, 700)
    return () => clearTimeout(t)
  }, [pronto, tela, minuto, aberta])
  useEffect(() => { const f = () => { setFala(null); setAberta(true) }; addEventListener(ABRIR, f); return () => removeEventListener(ABRIR, f) }, [])
  useEffect(() => { if (!fala && !aberta) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setFala(null); setAberta(false) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [fala, aberta])
  // na tela grande a nuvem nasce do botão dele: embaixo, ou ao lado quando ele está na barra da esquerda
  const [onde, setOnde] = useState<{ x: number; y: number; p: number; lado: boolean } | null>(null)
  useEffect(() => {
    if (!fala || celular || modelo !== 'botao') return
    const medir = () => { const r = [...document.querySelectorAll<HTMLElement>('[data-timi=botao]')].map((b) => b.getBoundingClientRect()).find((x) => x.width > 0); if (!r) return setOnde(null); if (r.left < 300) return setOnde({ x: r.right + 34, y: Math.max(12, r.top - 14), p: 0, lado: true }); const x = Math.min(r.left - 24, innerWidth - 424); setOnde({ x, y: r.bottom + 32, p: r.left + 20 - x, lado: false }) }
    medir(); addEventListener('resize', medir); return () => removeEventListener('resize', medir)
  }, [fala, celular, modelo])
  // o rosto dele, no botão ou na barra de baixo, acompanha o que ele está dizendo
  useEffect(() => { const d = document.documentElement.dataset; if (fala) d.timiHumor = fala.humor; else delete d.timiHumor; return () => { delete d.timiHumor } }, [fala])
  const tocar = (b: BotaoDaFala) => {
    setFala(null)
    if (b.cobrar) { pedirCobranca(b.cobrar); ir('#item/' + b.cobrar) } else if (b.pergunta) { perguntarAoTimi(b.pergunta); if (!celular) abrirTimi() } else if (b.ir) ir(b.ir)
  }
  const gesto = fala ? gestoDoHumor(fala.humor, fala.id.startsWith('abrir') ? 'oi' : 'fala') : 'parado', lugar = useMemo(() => (celular ? 'celular' : modelo), [celular, modelo])
  return createPortal(<>
    {!celular && modelo === 'canto' && !aberta && <TimiVivo className="as-corpo" gesto={gesto} tocar={abrirTimi} />}
    {fala && !aberta && <div className="as-fala" data-lugar={lugar} data-humor={fala.humor} role="status" data-lado={(lugar === 'botao' && onde?.lado) || undefined} style={lugar === 'botao' && onde ? { '--as-x': onde.x + 'px', '--as-y': onde.y + 'px', '--as-p': onde.p + 'px' } as CSSProperties : undefined}>
      {lugar === 'cena' && <TimiVivo className="as-ator" gesto={gesto} />}
      <div className="as-nuvem">
        <button type="button" className="as-x" aria-label="Fechar" onClick={() => setFala(null)}><Icone n="fechar" t={18} /></button>
        <b>{fala.titulo}</b><p>{fala.texto}</p>
        {fala.botoes.length > 0 && <span className="as-botoes">{fala.botoes.slice(0, 2).map((b) => <button key={b.nome} type="button" onClick={() => tocar(b)}>{b.nome}</button>)}</span>}
      </div>
    </div>}
    {aberta && conversa && <aside className="timi-lado" aria-label="Conversa com o Timi"><button type="button" className="as-x" aria-label="Fechar a conversa" onClick={() => setAberta(false)}><Icone n="fechar" t={20} /></button>{conversa()}</aside>}
  </>, document.body)
}
