/*
 * O comando aberto na tela grande (dono 27/12 9h57: "levar toda a experiência do celular para a tela grande"). É a mesma ideia do celular:
 * o tempo enorme, o assunto, um botão e o resto em "Mais opções". Cada layout conta o tempo com o desenho dele.
 */
import { DataMudou } from './DataDaReuniao'
import type { CSSProperties, ReactNode } from 'react'
import { useEstiloDaqui } from '../lib/estilo'
import { atrasado, cobrado, fechado, nomesResponsaveis, outrosDoItem, type Item, type Reuniao } from '../lib/modelo'
import { primeiroNome, tempoDoItem } from './fone/Orbita'
import './cena-do-item.css'
import './telas-grandes.css'

const DIA = 864e5, FUSO = 'America/Maceio'
const diaMes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'short' }).replace(/ de |\./g, ' ').trim()
type Marco = { nome: string; valor: string; cor: string; feito: boolean }

/** O caminho do comando: mandou, viu, começou, prazo e hoje. */
function caminho(i: Item, agora: number): Marco[] {
  const quem = Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel === 'destino'), viram = quem.filter(([u]) => i.ciencias?.[u]).length, fim = i.fechamento?.em ?? i.rejeicao?.em ?? i.cancelamento?.em, c = cobrado(i), atr = atrasado(i, agora)
  const l: Marco[] = [
    { nome: `${primeiroNome(i.criador_nome)} mandou`, valor: diaMes(i.criado_em), cor: 'azul', feito: true },
    { nome: viram ? 'Viu' : 'Ninguém viu', valor: viram ? (quem.length > 1 ? `${viram} de ${quem.length}` : diaMes(Math.max(...quem.map(([u]) => i.ciencias?.[u]?.em ?? 0)))) : 'sem ciência', cor: viram ? 'azul' : 'apagada', feito: viram > 0 },
    { nome: i.iniciado_em ? 'Começou' : 'Não começou', valor: i.iniciado_em ? diaMes(i.iniciado_em) : 'ninguém iniciou', cor: i.iniciado_em ? 'azul' : 'apagada', feito: Boolean(i.iniciado_em) },
    ...(i.prazo ? [{ nome: 'Prazo', valor: diaMes(i.prazo), cor: atr ? 'ruim' : tempoDoItem(i, agora).cor, feito: atr || fechado(i) }] : []),
    fechado(i) ? { nome: tempoDoItem(i, agora).grande, valor: fim ? diaMes(fim) : '', cor: tempoDoItem(i, agora).cor, feito: true } : { nome: 'Hoje', valor: c ? `cobrado ${c.n} ${c.n === 1 ? 'vez' : 'vezes'}` : atr ? 'ninguém cobrou' : diaMes(agora), cor: atr ? 'ruim' : 'azul', feito: atr },
  ]
  // no que já fechou, só o que aconteceu
  return fechado(i) ? l.filter((m) => m.feito) : l
}

const pt = (cx: number, cy: number, r: number, v: number) => [cx + r * Math.cos(v), cy + r * Math.sin(v)].map((x) => x.toFixed(1)).join(' ')
const arco = (cx: number, cy: number, r: number, a: number, b: number) => `M${pt(cx, cy, r, a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(cx, cy, r, b)}`
const Fita = ({ d, cor, w }: { d: string; cor: string; w: number }) => <g className={'ce-' + cor}><path className="ce-brilho" d={d} strokeWidth={w * 1.7} /><path d={d} strokeWidth={w} /><path className="ce-luz" d={d} strokeWidth={Math.max(2, w * 0.18)} /></g>

/** O desenho do tempo em cada layout. "corte" é onde o prazo caiu, entre o envio (0) e hoje (1); em dia, é quanto do prazo já andou. */
function Desenho({ cara, atr, corte, cor, dias, passou }: { cara: string; atr: boolean; corte: number; cor: string; dias: number; passou: number }) {
  if (cara === 'nascente') {
    // a estrada: do envio, lá no fundo, até hoje, aqui na frente; o vermelho é o que passou do prazo
    const y = (v: number) => 44 + 296 * v ** 1.5, x = (v: number, l: number) => 300 + l * (10 + 215 * v ** 1.5), faixa = (a: number, b: number) => `M${x(a, -1)} ${y(a)}L${x(a, 1)} ${y(a)}L${x(b, 1)} ${y(b)}L${x(b, -1)} ${y(b)}Z`, c = Math.max(0.34, Math.min(0.8, corte))
    return <svg className="ce-des" viewBox="0 0 600 360" aria-hidden="true"><g className="ce-malha">{[-5, -4, -3, -2, 2, 3, 4, 5].map((l) => <path key={l} d={`M${300 + l * 14} 44L${300 + l * 225} 360`} />)}{[0.2, 0.38, 0.55, 0.74, 0.95].map((v) => <path key={v} d={`M0 ${y(v)}H600`} />)}</g>
      <path className={`ce-chao ce-${atr ? 'azul' : cor}`} d={faixa(0, c - 0.012)} /><path className={`ce-chao ${atr ? 'ce-ruim ce-aceso' : 'ce-vazio'}`} d={faixa(c + 0.012, 1.04)} />
      <path className="ce-meio" d={`M300 46V356`} /><g className="ce-bandeira"><path d={`M${x(c, 1) + 6} ${y(c) + 4}v-74`} /><path className="cheia" d={`M${x(c, 1) + 6} ${y(c) - 70}h46l-13 14 13 14h-46z`} /></g></svg>
  }
  if (cara === 'orbita') { const f = 0.03, k = -Math.PI / 2, T = Math.PI * 2
    return <svg className="ce-des" viewBox="0 0 360 360" aria-hidden="true"><circle className="ce-trilho" cx="180" cy="180" r="146" strokeWidth="18" />{atr ? <><Fita d={arco(180, 180, 146, k + f, k + T * corte - f)} cor="azul" w={18} /><Fita d={arco(180, 180, 146, k + T * corte + f, k + T - f)} cor="ruim" w={28} /></> : <Fita d={arco(180, 180, 146, k, k + T * Math.min(0.995, corte))} cor={cor} w={22} />}</svg> }
  if (cara === 'cockpit') { const a = Math.PI * 0.86, T = Math.PI * 1.28, v = atr ? 1 : corte
    return <svg className="ce-des" viewBox="0 0 400 320" aria-hidden="true"><path className="ce-trilho" d={arco(200, 196, 156, a, a + T)} strokeWidth="16" />{Array.from({ length: 33 }, (_, k) => { const g = a + (T * k) / 32, l = k % 4 ? 10 : 20; return <path key={k} className="ce-risco" d={`M${pt(200, 196, 134, g)}L${pt(200, 196, 134 - l, g)}`} /> })}
      {atr ? <><Fita d={arco(200, 196, 156, a, a + T * corte - 0.03)} cor="azul" w={16} /><Fita d={arco(200, 196, 156, a + T * corte + 0.03, a + T)} cor="ruim" w={22} /></> : <Fita d={arco(200, 196, 156, a, a + T * v)} cor={cor} w={18} />}<path className={`ce-ponteiro ce-${cor}`} d={`M${pt(200, 196, 100, a + T * v)}L${pt(200, 196, 172, a + T * v)}`} /></svg> }
  if (cara === 'cidade') {
    // o prédio: uma janela para cada dia desde o envio; as vermelhas são os dias de atraso
    const n = Math.max(1, Math.min(84, dias)), col = n > 42 ? 12 : n > 20 ? 7 : 5, tudo = Math.ceil(Math.max(n, col * 4) / col) * col, v = Math.min(passou, n)
    return <div className="ce-des ce-predio" aria-hidden="true" style={{ '--col': col } as CSSProperties}>{Array.from({ length: tudo }, (_, k) => { const d = tudo - 1 - k; return <i key={k} className={d >= n ? '' : d >= n - v ? 'ce-ruim' : atr ? 'ce-azul' : 'ce-' + cor} /> })}</div>
  }
  return null
}

type Cena = { marcas: ReactNode; titulo: string; grande: string; sub: string; cor: string; quem: ReactNode; botoes: ReactNode; atr?: boolean; corte: number; dias?: number; passou?: number; passos: Marco[]; nome: string }
/** A cena de uma coisa aberta: o tempo enorme, o assunto, um botão e o caminho. Vale para o comando, a reunião e o que está sendo escrito. */
export function Cena({ marcas, titulo, grande, sub, cor, quem, botoes, atr = false, corte, dias = 1, passou = 0, passos, nome }: Cena) {
  const cara = useEstiloDaqui()
  return (
    <header className="ce" data-cara={cara} data-atr={atr || undefined}>
      <div className="ce-diz">
        <div className="l1">{marcas}</div>
        <h1 data-longo={titulo.length > 48 || undefined}>{titulo}</h1>
        <p className="ce-tempo"><strong className={'ce-t-' + cor} data-tam={grande.length > 7 ? 'm' : undefined}>{grande}</strong>{sub && <span>{sub}</span>}</p>
        <p className="ce-quem">{quem}</p>
        <div className="ce-botoes">{botoes}</div>
      </div>
      <Desenho cara={cara} atr={atr} corte={corte} cor={cor} dias={dias} passou={passou} />
      <ol className="ce-caminho" aria-label={nome}>{passos.map((m, k) => <li key={k} className={'ce-' + m.cor} data-feito={m.feito || undefined}><b>{m.nome}</b><small>{m.valor}</small></li>)}</ol>
    </header>
  )
}

const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).replace(/^0/, '')
const doDia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO })
/** A hora da reunião e quando é, em palavras curtas. */
export function tempoDaReuniao(r: Pick<Reuniao, 'quando' | 'status'>, agora = Date.now()): { grande: string; sub: string; cor: string } {
  const min = Math.round((r.quando - agora) / 6e4), hoje = doDia(r.quando) === doDia(agora)
  if (r.status === 'encerrada') return { grande: 'Encerrada', sub: diaMes(r.quando), cor: 'apagada' }
  return { grande: hora(r.quando), cor: r.status === 'ativa' ? 'bom' : min >= 0 && min <= 60 ? 'atencao' : 'azul', sub: r.status === 'ativa' ? 'acontecendo agora' : hoje ? (min > 0 ? `hoje, daqui a ${min < 60 ? `${min} min` : `${Math.round(min / 60)} h`}` : 'hoje') : doDia(r.quando) === doDia(agora + DIA) ? 'amanhã' : diaMes(r.quando) }
}
export function CenaDaReuniao({ r, marcas, botoes }: { r: Reuniao; marcas: ReactNode; botoes: ReactNode }) {
  const t = tempoDaReuniao(r), ps = Object.values(r.participantes ?? {}), foram = ps.filter((p) => p.status !== 'convidado' && p.status !== 'pedido' && p.status !== 'recusado').length, fim = r.status === 'encerrada', perto = (r.quando - Date.now()) / (7 * DIA)
  return <Cena nome="O caminho da reunião" marcas={marcas} titulo={r.assunto} {...t} quem={<><b>{r.criador_nome}</b> marcou{r.local ? ` · ${r.local}` : ''}<DataMudou r={r} como="span" /></>} botoes={botoes} corte={fim || r.status === 'ativa' ? 1 : Math.max(0.12, Math.min(0.95, 1 - perto))} dias={7} passos={[
    { nome: 'Convidados', valor: `${ps.length} ${ps.length === 1 ? 'pessoa' : 'pessoas'}`, cor: 'azul', feito: true },
    { nome: 'Confirmaram', valor: `${foram} de ${ps.length}`, cor: foram ? 'azul' : 'apagada', feito: foram > 0 },
    { nome: 'Reunião', valor: `${diaMes(r.quando)}, ${hora(r.quando)}`, cor: r.status === 'agendada' ? 'azul' : 'bom', feito: r.status !== 'agendada' },
    { nome: 'Ata', valor: r.ata ? 'registrada' : 'falta fazer', cor: r.ata ? 'bom' : 'apagada', feito: Boolean(r.ata) },
  ]} />
}
/** O que está sendo escrito, do jeito que vai chegar para quem recebe. */
export function PreviaDoComando({ titulo, prazo, quem, urgente, marcas }: { titulo: string; prazo: number; quem: string[]; urgente: boolean; marcas: ReactNode }) {
  const agora = Date.now(), t = tempoDoItem({ id: '', titulo, status: 'aberto', formato: 'simples', prazo, criado_em: agora } as Item, agora)
  return <Cena nome="O que falta preencher" marcas={<>{urgente && <span className="tag u">URGENTE</span>}{marcas}</>} titulo={titulo.trim() || 'O que precisa ser feito'} grande={t.grande} sub={t.sub} cor={t.cor} quem={quem.length ? <><b>{quem.join(', ')}</b> {quem.length > 1 ? 'respondem' : 'responde'}</> : 'Escolha para quem vai'} botoes={null} corte={0.3} dias={Math.max(1, Math.round((prazo - agora) / DIA))} passos={[
    { nome: 'O que', valor: titulo.trim() ? 'pronto' : 'falta', cor: titulo.trim() ? 'bom' : 'apagada', feito: Boolean(titulo.trim()) },
    { nome: 'Para quem', valor: quem.length ? (quem.length > 1 ? `${quem.length} pessoas` : quem[0]) : 'falta', cor: quem.length ? 'bom' : 'apagada', feito: quem.length > 0 },
    { nome: 'Prazo', valor: prazo ? diaMes(prazo) : 'falta', cor: prazo ? 'bom' : 'apagada', feito: prazo > 0 },
  ]} />
}

export function CenaDoItem({ i, marcas, botoes }: { i: Item; marcas: ReactNode; botoes: ReactNode }) {
  const agora = Date.now(), t = tempoDoItem(i, agora), atr = atrasado(i, agora), quem = nomesResponsaveis(i), varios = Object.keys(i.responsaveis ?? {}).length > 1
  const corte = atr ? Math.max(0.2, Math.min(0.86, (i.prazo - i.criado_em) / Math.max(1, agora - i.criado_em))) : t.v
  return <Cena nome="O caminho do comando" marcas={marcas} titulo={i.titulo} grande={t.grande} sub={t.sub} cor={t.cor} quem={quem ? <><b>{quem}</b> {varios ? 'respondem' : i.formato === 'simples' && Object.keys(i.participantes ?? {}).length > 1 ? 'responde e fecha' : 'responde'}{outrosDoItem(i) ? <>, com <b>{outrosDoItem(i)}</b></> : null}</> : i.criador_assinatura} botoes={botoes} atr={atr} corte={corte}
    dias={Math.max(1, Math.round((agora - i.criado_em) / DIA))} passou={atr ? Math.max(1, Math.round((agora - i.prazo) / DIA)) : 0} passos={caminho(i, agora)} />
}
