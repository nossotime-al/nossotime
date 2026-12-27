import { useEffect, useRef, useState } from 'react'
import type { ModeloComando } from '../lib/modelosComando'
import { Ajuda } from './Ajuda'
import './modelos.css'

/*
 * Modelos de Comando (sugestão 4, 14/12; o dono escolheu o desenho A, faixa de modelos).
 * Tocar num modelo preenche o Novo Comando (dá para mudar antes de enviar); "Salvar como modelo" guarda o
 * que está preenchido; apagar fica no ⋯ do próprio cartão, com confirmação.
 */
export type PModelos = {
  modelos: ModeloComando[]
  aplicar: (m: ModeloComando) => void
  apagar: (id: string) => void
  nomeDe: (uid: string) => string
  ativo?: string
}
const NIVEL: Record<string, string> = { normal: 'Normal', media: 'Média', urgente: 'Urgente' }
const prazoTxt = (m: ModeloComando) => (m.dias === 0 ? `hoje, ${m.hora}` : m.dias === 1 ? `amanhã, ${m.hora}` : `em ${m.dias} dias, ${m.hora}`)
const quem = (m: ModeloComando, nomeDe: (u: string) => string) => {
  const n = m.destinos.map((u) => nomeDe(u).split(' ')[0]).filter(Boolean)
  if (!n.length) return 'Sem pessoas marcadas'
  return n.length <= 2 ? n.join(' e ') : `${n.slice(0, 2).join(', ')} e mais ${n.length - 2}`
}
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
const IcModelo = ({ t = 18 }: { t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" />
  </svg>
)
const IcRep = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M17 2.5 20.5 6 17 9.5" /><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13" /><path d="M7 21.5 3.5 18 7 14.5" /><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13" /></svg>
const Ponto = ({ n }: { n: string }) => <i className={'md-nivel md-' + n} aria-label={'Urgência ' + NIVEL[n]} />
const Rostos = ({ m, nomeDe }: { m: ModeloComando; nomeDe: (u: string) => string }) => (
  <span className="md-rostos" aria-hidden="true">{m.destinos.slice(0, 3).map((u) => <i key={u}>{iniciais(nomeDe(u))}</i>)}{m.destinos.length > 3 && <i className="md-mais">+{m.destinos.length - 3}</i>}</span>
)

/** Botão que guarda o preenchido como modelo. Pede um nome curto; só diz "guardado" depois que o banco confirmou. */
export function SalvarModelo({ salvar, sugestao, pode }: { salvar: (nome: string) => Promise<unknown>; sugestao: string; pode: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [estado, setEstado] = useState<'' | 'gravando' | 'feito' | 'erro'>('')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (aberto) { setNome(sugestao.slice(0, 40)); setTimeout(() => campo.current?.select(), 0) } }, [aberto])
  useEffect(() => { if (estado !== 'feito') return; const t = setTimeout(() => setEstado(''), 2200); return () => clearTimeout(t) }, [estado])
  const guardar = () => {
    if (!nome.trim() || estado === 'gravando') return
    setEstado('gravando')
    salvar(nome.trim()).then(() => { setAberto(false); setEstado('feito') }, () => setEstado('erro'))
  }
  if (estado === 'feito') return <p className="md-feito" role="status"><IcModelo t={16} />Modelo guardado</p>
  if (!aberto) return <button type="button" className="md-salvar" disabled={!pode} title={pode ? undefined : 'Preencha o título e escolha para quem vai'} onClick={() => { setEstado(''); setAberto(true) }}><IcModelo t={16} />Salvar como modelo<Ajuda chave="g3-salvar-modelo" /></button>
  return (
    <div className="md-nome" role="group" aria-label="Nome do modelo">
      <input ref={campo} value={nome} maxLength={40} aria-label="Nome do modelo" onChange={(e) => setNome(e.target.value)} placeholder="Nome do modelo" onKeyDown={(e) => { if (e.key === 'Escape') setAberto(false); if (e.key === 'Enter') { e.preventDefault(); guardar() } }} />
      <button type="button" className="quieto" onClick={() => setAberto(false)}>Cancelar</button>
      <button type="button" className="primario" disabled={!nome.trim() || estado === 'gravando'} onClick={guardar}>{estado === 'gravando' ? 'Guardando…' : 'Guardar'}</button>
      {estado === 'erro' && <small className="md-erro" role="alert">Não deu para guardar agora. Tente de novo.</small>}
    </div>
  )
}

/* ---------------- A · Faixa no topo ---------------- */
export function ModelosFaixa({ modelos, aplicar, apagar, nomeDe, ativo }: PModelos) {
  const [menu, setMenu] = useState('')
  const [conf, setConf] = useState(false)
  const caixa = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    setConf(false)
    const fora = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.mda-cartao.menu')) setMenu('') }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { caixa.current?.querySelector<HTMLButtonElement>('.mda-cartao.menu .mda-mais')?.focus(); setMenu('') } }
    addEventListener('pointerdown', fora); addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', fora); removeEventListener('keydown', esc) }
  }, [menu])
  if (!modelos.length) return null
  return (
    <section className="mda" aria-label="Seus modelos" ref={caixa}>
      <p className="mda-tit"><IcModelo t={16} />Começar de um modelo</p>
      <div className="mda-faixa" role="list">
        {modelos.map((m) => (
          <div role="listitem" key={m.id} className={'mda-cartao' + (ativo === m.id ? ' on' : '') + (menu === m.id ? ' menu' : '')}>
            <button type="button" className="mda-usar" aria-pressed={ativo === m.id} aria-label={`Usar o modelo ${m.nome}: ${NIVEL[m.nivel] ?? ''}, para ${quem(m, nomeDe)}, prazo ${prazoTxt(m)}`} onClick={() => aplicar(m)}>
              <span className="mda-topo"><Ponto n={m.nivel} />{m.repetir && <span className="md-rep"><IcRep />{m.repetir === 'semana' ? 'semanal' : 'mensal'}</span>}</span>
              <b>{m.nome}</b>
              <small>{quem(m, nomeDe)}</small>
              <span className="mda-pe"><Rostos m={m} nomeDe={nomeDe} /><em>{prazoTxt(m)}</em></span>
            </button>
            <button type="button" className="mda-mais" aria-label={'Opções do modelo ' + m.nome} aria-haspopup="menu" aria-expanded={menu === m.id} onClick={() => setMenu(menu === m.id ? '' : m.id)}>⋯</button>
            {menu === m.id && <div className="mda-menu" role="menu">
              <button type="button" role="menuitem" autoFocus className={'quieto' + (conf ? ' perigo' : '')} onClick={() => { if (!conf) { setConf(true); return } apagar(m.id); setMenu('') }}>{conf ? 'Confirmar: apagar' : 'Apagar modelo'}</button>
            </div>}
          </div>
        ))}
      </div>
    </section>
  )
}
