/*
 * O celular no estilo Órbita (dono 24/12 11h40, "Escolho órbita": o que pede a pessoa no centro, o resto em volta).
 * Só no celular; a tela grande tem os oito estilos dela. São os mesmos dados, botões e funções de sempre: aqui é o desenho.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useDispositivo } from '../../lib/bloqueio'
import { Icone } from '../../icones'
import { atrasado, fechado, percentual, type Item } from '../../lib/modelo'
import './orbita.css'

export type CorOrbita = 'ruim' | 'atencao' | 'bom' | 'azul' | 'apagada'

export const useOrbita = () => useDispositivo() === 'celular'

/** Sinal do botão: ícone de linha no celular; na tela grande fica o de sempre. */
export const Sinal = ({ icone, sempre }: { icone: string; sempre: string }) => useOrbita() ? <Icone n={icone} t={17} /> : <>{sempre}</>

/** Um pedaço do círculo: "de" e "ate" em voltas (0 é o alto, sentido do relógio). */
function arco(c: number, r: number, de: number, ate: number) {
  const p = (t: number) => [c + r * Math.sin(t * 2 * Math.PI), c - r * Math.cos(t * 2 * Math.PI)].map((v) => v.toFixed(2)).join(' ')
  return ate - de >= 0.999 ? `M${p(0)} A${r} ${r} 0 1 1 ${p(0.5)} A${r} ${r} 0 1 1 ${p(1)}` : `M${p(de)} A${r} ${r} 0 ${ate - de > 0.5 ? 1 : 0} 1 ${p(ate)}`
}
type Parte = { de: number; ate: number; cor: CorOrbita; esp: number; luz?: boolean }
const Traco = ({ p, c, r }: { p: Parte; c: number; r: number }) => {
  const d = arco(c, r, p.de, p.ate)
  return <g className={'orb-' + p.cor}><path className="orb-brilho" d={d} strokeWidth={p.esp + 10} /><path d={d} strokeWidth={p.esp} />{p.luz !== false && <path className="orb-luz" d={d} strokeWidth={Math.max(2, p.esp * 0.3)} />}</g>
}

/** O círculo grande, com o que importa no meio. */
export function Circulo({ partes, r = 146, children, trilho, classe = '' }: { partes: Parte[]; r?: number; children: ReactNode; /** o resto da volta aparece apagado */ trilho?: number; classe?: string }) {
  const t = r * 2 + 48
  return (
    <div className={'orb-circulo ' + classe}>
      <svg viewBox={`0 0 ${t} ${t}`} aria-hidden="true">{trilho && <circle className="orb-trilho" cx={t / 2} cy={t / 2} r={r} strokeWidth={trilho} />}{partes.map((p, k) => <Traco key={k} p={p} c={t / 2} r={r} />)}</svg>
      <div className="orb-centro">{children}</div>
    </div>
  )
}

/** Círculo pequeno, de uma linha ou de um número. */
export function AnelPequeno({ v, cor, t = 62, esp = 8, children }: { v: number; cor: CorOrbita; t?: number; esp?: number; children?: ReactNode }) {
  const r = (t - esp) / 2, k = Math.max(0, Math.min(1, v))
  return (
    <span className="orb-anel" style={{ width: t, height: t }}>
      <svg viewBox={`0 0 ${t} ${t}`} aria-hidden="true"><circle className="orb-trilho" cx={t / 2} cy={t / 2} r={r} strokeWidth={esp} />{k > 0 && <g className={'orb-' + cor}><path d={arco(t / 2, r, 0, k)} strokeWidth={esp} /></g>}</svg>
      {children}
    </span>
  )
}

/** Vários em volta, um no centro: deslize para girar, ou toque no pedaço. */
export function Giro({ cores, atual, mudar: mudarAqui, nome, children }: { cores: CorOrbita[]; atual: number; mudar: (k: number) => void; nome: string; children: ReactNode }) {
  const { dica, girou } = useDica(cores.length), mudar = (k: number) => { girou(); mudarAqui(k) }
  const n = cores.length, c = 170, r = 146, x0 = useRef<number | null>(null), [volta, setVolta] = useState(atual)
  // gira pelo caminho mais curto, sem dar a volta inteira ao passar do último para o primeiro
  useEffect(() => setVolta((v) => { const d = (((atual - v) % n) + n) % n; return v + (d > n / 2 ? d - n : d) }), [atual, n])
  const passo = (d: number) => mudar((((atual + d) % n) + n) % n), folga = n === 1 ? 0 : Math.min(0.018, 0.2 / n)
  return (
    <div className="orb-circulo orb-giro" role="group" aria-roledescription="roda" aria-label={nome} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') passo(1); else if (e.key === 'ArrowLeft') passo(-1) }}
      onPointerDown={(e) => { x0.current = e.clientX }} onPointerCancel={() => { x0.current = null }}
      onPointerUp={(e) => { const d = x0.current == null ? 0 : e.clientX - x0.current; x0.current = null; if (n > 1 && Math.abs(d) > 36) passo(d < 0 ? 1 : -1) }}>
      <svg viewBox="0 0 340 340"><g className="orb-roda" style={{ transform: `rotate(${(-volta * 360) / n}deg)` }}>
        {cores.map((cor, k) => <g key={k} role="button" aria-label={`${k + 1} de ${n}`} aria-pressed={k === atual} onClick={() => mudar(k)}>
          <Traco c={c} r={r} p={{ de: k / n + folga, ate: (k + 1) / n - folga, cor, esp: k === atual ? 24 : 14 }} /><path className="orb-toque" d={arco(c, r, k / n, (k + 1) / n)} strokeWidth={44} />
        </g>)}
      </g></svg>
      <div className="orb-centro">{children}</div>
      {dica && <span className="orb-dica" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11" /><path d="M12 10.5V9a1.5 1.5 0 0 1 3 0v2" /><path d="M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.5 15a1.5 1.5 0 0 1 2.5-1.6L9 16" /></svg>Deslize para girar</span>}
    </div>
  )
}

/*
 * Dono 27/12 (opção B): "isso gira, mas só sabe quem descobre". Embaixo do anel, um ponto por item, o atual comprido, e o número.
 * No anel, a dica "Deslize para girar" até a pessoa girar uma vez; depois não volta mais neste aparelho.
 */
export const CHAVE_GIROU = 'nt-anel-girou'
const jaGirou = () => { try { return localStorage.getItem(CHAVE_GIROU) === '1' } catch { return true } }
const marcarGirou = () => { try { localStorage.setItem(CHAVE_GIROU, '1') } catch { /* fica só nesta vez */ } dispatchEvent(new Event(CHAVE_GIROU)) }
function useDica(n: number) {
  const [girou, setGirou] = useState(jaGirou)
  useEffect(() => { const f = () => setGirou(true); addEventListener(CHAVE_GIROU, f); return () => removeEventListener(CHAVE_GIROU, f) }, [])
  return { dica: n > 1 && !girou, girou: () => { if (!girou) marcarGirou() } }
}
/** Quantos há no anel e qual está no centro. */
export function ContaGiro({ atual, n, total = n }: { atual: number; n: number; /** quando a lista tem mais do que cabe no anel */ total?: number }) {
  if (n < 2) return null
  return <p className="orb-conta orb-pontos"><span aria-hidden="true">{Array.from({ length: n }, (_, k) => <i key={k} className={k === atual ? 'on' : undefined} />)}</span>{atual + 1} de {total}</p>
}

const DIA = 864e5
const inicioDoDia = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
const conta = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
/** O tempo de um comando em duas palavras, com a cor e quanto da volta ele já gastou. */
export function tempoDoItem(i: Item, agora = Date.now()): { grande: string; sub: string; cor: CorOrbita; v: number } {
  if (fechado(i)) return { grande: i.status === 'resolvido' ? 'Resolvido' : i.status === 'rejeitado' ? 'Rejeitado' : 'Cancelado', sub: '', cor: i.status === 'resolvido' ? 'bom' : 'apagada', v: 1 }
  if (!i.prazo) return { grande: 'Sem prazo', sub: '', cor: 'azul', v: 0 }
  const d = Math.round((inicioDoDia(i.prazo) - inicioDoDia(agora)) / DIA), passou = agora - i.prazo
  if (atrasado(i, agora)) return { grande: passou < DIA ? conta(Math.max(1, Math.round(passou / 36e5)), 'hora', 'horas') : conta(Math.round(passou / DIA), 'dia', 'dias'), sub: 'de atraso', cor: 'ruim', v: 1 }
  const andou = i.formato !== 'simples' ? percentual(i) / 100 : i.criado_em ? (agora - i.criado_em) / Math.max(1, i.prazo - i.criado_em) : 0
  return { grande: d <= 0 ? 'Hoje' : d === 1 ? 'Amanhã' : conta(d, 'dia', 'dias'), sub: d <= 1 ? 'é o prazo' : 'para o prazo', cor: d <= 2 ? 'atencao' : 'bom', v: Math.max(0.06, Math.min(0.96, andou)) }
}
/** Dono 28/12: "Amanhã" e "Resolvido" saíam cortados dos dois lados. Quantas vezes o tamanho da letra a palavra mais comprida ocupa (com folga); o CSS divide a largura do lugar por isto. */
export const larguraDaPalavra = (t: string): number => { const n = Math.max(1, ...t.split(/\s+/).map((p) => p.length)); return Math.round(n * (n > 7 ? 0.56 : 0.66) * 100) / 100 }
export const cabe = (t: string) => ({ '--l': larguraDaPalavra(t) }) as CSSProperties
/** Texto grande do centro: diminui quando é comprido, para caber inteiro no círculo. */
export const Grande = ({ t, cor }: { t: string; cor?: CorOrbita }) => <strong className={'orb-grande' + (cor ? ' orb-t-' + cor : '')} data-tam={t.length > 10 ? 'p' : t.length > 7 || /^[A-Z][a-zã]{5}/.test(t) ? 'm' : undefined}>{t}</strong>
/** Dono 26/12 22h54: "eu não gosto de poluição, simplificar o máximo". No celular o que não é o principal da tela fica atrás de um botão só. No computador nada muda. */
export function Mais({ nome = 'Mais', aberto: jaAberto = false, children }: { nome?: string; /** chegou aqui já procurando algo (um filtro, por exemplo) */ aberto?: boolean; children: ReactNode }) {
  const orbita = useOrbita(), [tocou, setAberto] = useState<boolean>(), aberto = tocou ?? jaAberto
  if (!orbita) return <>{children}</>
  return <div className="fo-mais-cx"><button type="button" className="fo-mais" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Menos' : nome}</button><div className="fo-resto" hidden={!aberto}>{children}</div></div>
}
export const primeiroNome = (n?: string) => (n || '').trim().split(/\s+/)[0] || ''
/** Do Painel, "Cobrar" abre o comando já na cobrança escrita. */
export const CHAVE_COBRAR = 'nt-abrir-cobranca'
export const pedirCobranca = (id: string) => { try { sessionStorage.setItem(CHAVE_COBRAR, id) } catch { /* abre o comando do mesmo jeito */ } dispatchEvent(new Event(CHAVE_COBRAR)) }
export const veioCobrar = (id: string) => { try { if (sessionStorage.getItem(CHAVE_COBRAR) !== id) return false; sessionStorage.removeItem(CHAVE_COBRAR); return true } catch { return false } }
