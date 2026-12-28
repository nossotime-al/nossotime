/*
 * Órbita completa (dono 26/12 22h31): a marca grande em toda tela, Demandas no círculo, Configurações em volta do Timi e o
 * comando aberto em abas, com as ações em círculos. Só no celular. Nada some: cada peça recebe as mesmas funções de antes.
 */
import type { ReactNode } from 'react'
import marcaClara from '../../assets/nosso-time.svg'
import marcaEscura from '../../assets/nosso-time-escuro.svg'
import { TimiVivo, type Gesto } from './TimiVivo'
import timi from '../../assets/timi/timi.webp'
import { Icone } from '../../icones'
import { useEstiloFone } from '../../lib/estiloFone'
import { Ajuda } from '../Ajuda'
import { Circulo, Grande, useOrbita, type CorOrbita } from './Orbita'
import { Escolha } from './Escolha'
import './completa.css'
import './resto.css'
import './sala-do-timi.css'

/** A marca Nosso Time inteira. As duas cores vão juntas e o fundo escolhido decide qual aparece (completa.css). */
export const Marca = ({ className = '' }: { className?: string }) => <span className={'marca-nt ' + className} role="img" aria-label="Nosso Time"><img src={marcaEscura} alt="" className="m-escura" /><img src={marcaClara} alt="" className="m-clara" /></span>

/** Telas que abrem sem a barra do app (dados, cobranças, Pente-fino, Sala, Complementos): a marca vai no alto delas, só no celular. */
export const MarcaNoAlto = () => (useOrbita() ? <div className="marca-alto"><Marca /></div> : null)

/** O alto das janelas de aviso: a marca e o Timi, para a pessoa saber quem está falando. */
export const AltoDaJanela = ({ gesto = 'aviso' }: { gesto?: Gesto }) => <div className="jan-alto" aria-hidden="true"><Marca /><TimiVivo gesto={gesto} className="jan-timi" /></div>

const COR_DO_FILTRO: Record<string, CorOrbita> = { atrasados: 'ruim', urgentes: 'atencao', fechados: 'bom' }
/** Achar um comando no celular: uma busca e uma escolha, no lugar das fileiras de botões. */
export function BuscaDemandas({ busca, buscar, filtro, filtros, filtrar, assunto, assuntos, porAssunto }: { busca: string; buscar: (t: string) => void; filtro: string; filtros: [string, string, number][]; filtrar: (f: string) => void; assunto: string; assuntos: [string, string][]; porAssunto: (id: string) => void }) {
  return (
    <div className="dem-achar">
      <label className="dem-busca"><Icone n="busca" t={18} /><input className="busca" type="search" placeholder="Buscar" aria-label="Buscar" value={busca} onChange={(e) => buscar(e.target.value)} /></label>
      {/* dono 27/12 18h42 ("Destaque e grade"): o que mostrar vira uma fileira de pílulas com o número, que corre para o lado */}
      <div className="orb-pilulas" role="group" aria-label="Mostrar">{filtros.map(([id, nome, n]) => <button key={id} type="button" aria-pressed={id === filtro} className={id === filtro ? 'on' : undefined} onClick={() => { if (id !== filtro) filtrar(id) }}>{nome}<b className={n && id !== filtro && COR_DO_FILTRO[id] ? 'orb-t-' + COR_DO_FILTRO[id] : undefined}>{n}</b></button>)}</div>
      {assuntos.length > 0 && <Escolha nome="Assunto" valor={assunto} escolher={porAssunto} opcoes={[{ id: '', nome: 'Todos os assuntos' }, ...assuntos.map(([id, nome]) => ({ id, nome }))]} />}
    </div>
  )
}

/** Pontos na mesma distância um do outro em volta de uma elipse, em % do quadro. */
export function emVolta(n: number, rx: number, ry: number): { x: number; y: number }[] {
  const P = 720, pts = Array.from({ length: P + 1 }, (_, k) => { const a = (k / P) * 2 * Math.PI; return { x: Math.sin(a) * rx, y: -Math.cos(a) * ry } })
  const soma = [0]
  for (let k = 1; k <= P; k++) soma.push(soma[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y))
  return Array.from({ length: n }, (_, j) => { const alvo = (soma[P] * j) / n; return pts[Math.max(0, soma.findIndex((s) => s >= alvo))] })
}

export type OpcaoEmVolta = { id: string; nome: string; estado: string; icone: ReactNode; ajuda: string; abrir: () => void; /** a que está aberta do lado, na tela grande */ aberta?: boolean }
/** Configurações: o Timi e a pessoa no centro, cada opção em volta, com a situação de agora e o "?" dela. */
export function ConfigEmOrbita({ nome, cargo, opcoes, sair, grande = false }: { grande?: boolean; nome: string; cargo: string; opcoes: OpcaoEmVolta[]; sair: () => void }) {
  const sala = useEstiloFone() === 'sala' && !grande, L = grande ? 720 : 353, A = grande ? 610 : Math.max(520, 420 + opcoes.length * 22) + (sala ? 70 : 0), rx = grande ? 285 : 128, ry = A / 2 - 68, volta = emVolta(opcoes.length, rx, ry)
  // Sala do Timi: as opções dos dois lados dele, em pares, de cima para baixo
  const p = sala ? opcoes.map((_, k) => ({ x: k === opcoes.length - 1 && k % 2 === 0 ? 0 : k % 2 ? 128 : -128, y: -A / 2 + 100 + Math.floor(k / 2) * 134 })) : volta
  return <>
    <nav className="cfg-orbita" data-grande={grande || undefined} style={{ aspectRatio: `${L} / ${A}` }} aria-label="Configurações">
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio={grande ? 'none' : undefined} aria-hidden="true"><ellipse vectorEffect={grande ? 'non-scaling-stroke' : undefined} cx={L / 2} cy={A / 2 - 22} rx={rx} ry={ry} /></svg>
      <div className="cfg-centro"><i><img src={timi} alt="" /></i><b>{nome}</b><small>{cargo}</small></div>
      {opcoes.map((o, k) => (
        <div key={o.id} className="cfg-no" style={{ left: `${50 + (p[k].x / L) * 100}%`, top: `${((A / 2 - 22 + p[k].y) / A) * 100}%` }}>
          <button type="button" aria-current={o.aberta ? 'true' : undefined} onClick={o.abrir}><i aria-hidden="true">{o.icone}</i><b>{o.nome}</b><small>{o.estado}</small></button>
          <Ajuda texto={o.ajuda} />
        </div>
      ))}
    </nav>
    <button type="button" className="orb-bt cfg-sair-o" onClick={sair}>Sair do Nosso Time</button>
  </>
}

/** O que o cartão tem para ver. '' é tudo fechado; um de cada vez, com a tela só para ele. */
export type AbaItem = '' | 'comentar' | 'pedido' | 'etapas' | 'equipe' | 'historico'
export function AbasDoItem({ aba, mudar, etapas, equipe, historico }: { aba: AbaItem; mudar: (a: AbaItem) => void; etapas: boolean; equipe: number; historico: number }) {
  const l: [AbaItem, string, number][] = [['pedido', 'Datas e prazo', 0], ['etapas', 'Etapas', 0], ['equipe', 'Equipe', equipe], ['historico', 'Histórico', historico]]
  if (aba && aba !== 'comentar') { const [, t, n] = l.find(([id]) => id === aba)!; return <h1 className="it-foco">{t}{n > 0 && <span>{n}</span>}</h1> }
  return <div className="it-abas">{l.filter(([id]) => id !== 'etapas' || etapas).map(([id, t, n]) => <button key={id} type="button" data-parte={id} data-nome={t} data-n={n} aria-expanded={aba === id} onClick={() => mudar(aba === id ? '' : id)}>{t}{n > 0 && <span>{n}</span>}</button>)}</div>
}

/** Dono 27/12 22h06 (proposta A, "Número em destaque"): Equipe, Histórico e Etapas viram uma linha pequena, cada parte abre a sua tela. */
export function LinhaDoItem({ mudar, etapas, equipe, historico, quem }: { mudar: (a: AbaItem) => void; etapas: boolean; equipe: number; historico: number; /** dono 28/12: com mais de uma pessoa, os nomes no lugar da conta, com o responsável marcado */ quem?: string }) {
  const l: [AbaItem, string][] = [['equipe', quem || (equipe === 1 ? '1 pessoa' : `${equipe} pessoas`)], ['historico', historico === 1 ? '1 registro' : `${historico} registros`], ...(etapas ? [['etapas', 'etapas'] as [AbaItem, string]] : [])]
  return <p className="it-linha">{l.map(([id, t]) => <button key={id} type="button" data-parte={id} onClick={() => mudar(id)}>{t}</button>)}</p>
}

/** Reunião de quem faz a ata: o círculo é do microfone, então o dia, a hora e o lugar vão numa linha só. */
export const TopoDaAta = ({ quando, assunto }: { quando: string; assunto: string }) => <header className="ata-topo"><p>{quando}</p><h1>{assunto}</h1></header>

/** Reunião aberta: a hora no círculo, o assunto e quem marcou, como no comando. */
export function TopoDaReuniao({ hora, dia, assunto, sub, ativa, encerrada }: { hora: string; dia: string; assunto: string; sub: string; ativa: boolean; encerrada: boolean }) {
  const cor = encerrada ? 'apagada' : ativa ? 'bom' : 'azul'
  return (
    <section className="orb-topo-item reuniao-topo">
      <Circulo r={136} partes={[{ de: 0, ate: 1, cor, esp: 20 }]}><p>{ativa ? 'Acontecendo agora' : encerrada ? 'Encerrada' : dia}</p><Grande t={hora} cor={encerrada ? undefined : ativa ? 'bom' : 'azul'} />{(ativa || encerrada) && <p>{dia}</p>}</Circulo>
      <h1>{assunto}</h1><p className="orb-quem">{sub}</p>
    </section>
  )
}
