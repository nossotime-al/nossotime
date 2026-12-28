/* As telas do celular em Órbita. Cada uma recebe pronto o que a tela de sempre já calculava; aqui só muda o desenho. */
import { useState, type ReactNode } from 'react'
import { nomeDaReuniao } from '../../lib/ata'
import { atrasado, fechado, nomesResponsaveis, outrosDoItem, pessoasDoItem, quando, rotuloItem, type Item, type Membro, type Reuniao } from '../../lib/modelo'
import { Avatar } from '../../ui'
import { SeloCobrado } from '../SeloCobrado'
import { BotaoVideo } from '../BotaoVideo'
import { AnelPequeno, cabe, Circulo, ContaGiro, Giro, Grande, Mais, pedirCobranca, primeiroNome, tempoDoItem, type CorOrbita } from './Orbita'
import { Ajuda } from '../Ajuda'

const FUSO = 'America/Maceio'
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).replace(/^0/, '')
const diaLongo = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long' })
const ha = (ms: number) => { const m = Math.max(1, Math.round((Date.now() - ms) / 6e4)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : Math.round(m / 1440) === 1 ? 'há 1 dia' : `há ${Math.round(m / 1440)} dias` }

// ---------- Painel ----------
export type AcaoOrbita = { k: string; cor: 'verm' | 'ouro' | 'azul'; titulo: string; sub: string; botao: string; agir: () => void | Promise<void>; abrir: () => void; item?: Item; reuniao?: Reuniao; tipo: string }
export function PainelOrbita({ nome, acoes, outros, abrirItem, ocupado, fazer, podeCobrar, ir, mensagens, resumo, numeros, alertas, ajuda, verTxt, licao }: {
  data: string; nome: string; acoes: AcaoOrbita[]; /** os que estão em dia, para completar a volta */ outros: Item[]; abrirItem: (i: Item) => void; ocupado: boolean; fazer: (f: () => void | Promise<void>) => void
  podeCobrar: boolean; ir: (h: string) => void; mensagens: ReactNode; resumo: string; numeros: { nome: string; valor: number; de?: number; cor: CorOrbita; ir: () => void }[]; alertas: ReactNode; ajuda: ReactNode; verTxt: string; /** a lição do dia do Timi */ licao?: ReactNode
}) {
  const voltas = [...acoes.map((a) => ({ id: a.k, a, i: a.item })), ...outros.map((i) => ({ id: i.id, a: undefined, i }))]
  const lista = voltas.slice(0, MAX_VOLTA), n = lista.length
  const [k, setK] = useState(0), atual = Math.min(k, Math.max(0, n - 1)), x = lista[atual]
  const doTempo = (y: (typeof lista)[number]) => {
    if (y.i) return tempoDoItem(y.i)
    if (y.a?.reuniao) return { grande: hora(y.a.reuniao.quando), sub: y.a.tipo, cor: (y.a.cor === 'verm' ? 'ruim' : 'azul') as CorOrbita, v: 1 }
    return { grande: y.a!.tipo, sub: '', cor: (y.a!.cor === 'verm' ? 'ruim' : y.a!.cor === 'ouro' ? 'atencao' : 'azul') as CorOrbita, v: 1 }
  }
  const t = x && doTempo(x), resp = primeiroNome(x?.i?.responsavel_nome), titulo = x ? x.a && !x.a.item ? x.a.titulo : x.i!.titulo : ''
  const cobrar = podeCobrar && x?.i && x.a?.k.startsWith('at') && atrasado(x.i)
  const abrirX = () => (x.a ? x.a.abrir() : abrirItem(x.i!))
  const proximos = Array.from({ length: Math.min(3, n - 1) }, (_, j) => lista[(atual + 1 + j) % n])
  return (
    <div className="orb-painel">
      <header className="orb-oi"><h1>{nome}{ajuda}</h1></header>
      {mensagens}
      {!x ? <Circulo trilho={14} partes={[{ de: 0, ate: 1, cor: 'bom', esp: 14 }]}><Grande t="Em dia" cor="bom" /><p>{resumo}</p></Circulo> : <>
        <Giro cores={lista.map((y) => doTempo(y).cor)} atual={atual} mudar={setK} nome="O que pede você">
          <button type="button" className="orb-abre" onClick={abrirX}><Grande t={t!.grande} cor={t!.cor} />{t!.sub && <small>{t!.sub}</small>}<b className="orb-tit">{titulo}</b><small>{x.i ? (x.i.responsavel_nome ? `${x.i.responsavel_nome} responde${outrosDoItem(x.i, true) ? `, com ${outrosDoItem(x.i, true)}` : ''}` : rotuloItem(x.i)) : x.a!.sub}</small></button>
        </Giro>
        {x.i && <SeloCobrado i={x.i} />}
        <div className="orb-botoes">
          {cobrar ? <button type="button" className="orb-bt cheio" onClick={() => { pedirCobranca(x.i!.id); ir('#item/' + x.i!.id) }}>Cobrar {resp}</button>
            : x.a && !['Ver', 'Abrir'].includes(x.a.botao) && <button type="button" className="orb-bt cheio" disabled={ocupado} onClick={() => fazer(x.a!.agir)}>{x.a.botao}</button>}
          <button type="button" className={'orb-bt' + (cobrar || (x.a && !['Ver', 'Abrir'].includes(x.a.botao)) ? '' : ' cheio')} onClick={abrirX}>Abrir</button>
        </div>
        <ContaGiro atual={atual} n={n} />
      </>}
      <div className="sv-no-painel"><BotaoVideo classe="orb-bt" nome="Videoconferência" /></div>
      {licao}
      <Mais>
        {proximos.length > 0 && <div className="orb-linhas">{proximos.map((y) => { const s = doTempo(y); return (
          <button key={y.id} type="button" onClick={() => (y.a ? y.a.abrir() : abrirItem(y.i!))}><span>{y.a && !y.a.item ? y.a.titulo : y.i!.titulo}</span><strong className={'orb-t-' + s.cor}>{s.grande}</strong></button>) })}</div>}
        {x && <button type="button" className="orb-mais" onClick={() => ir('#caixa/abertos')}>{voltas.length > n ? `Ver todos (${voltas.length}) em Demandas` : verTxt}</button>}
      <div className="orb-numeros">{numeros.map((x) => (
        <button key={x.nome} type="button" onClick={x.ir}><AnelPequeno t={92} esp={10} v={x.de ? x.valor / x.de : x.valor ? 1 : 0} cor={x.cor}><b className={x.valor ? 'orb-t-' + x.cor : ''}>{x.valor}</b></AnelPequeno><span>{x.nome}</span></button>))}</div>
      {alertas && <section className="orb-alertas"><h2>Alertas</h2>{alertas}</section>}
      </Mais>
    </div>
  )
}
const MAX_VOLTA = 12

// ---------- Demandas: uma linha. Dono 27/12 18h12 (lista A): sem repetir o anel; o prazo vem na frente, grande e na cor dele ----------
export function LinhaDoItem({ i, abrir, marcas, novidade, pe }: { i: Item; abrir: () => void; marcas: ReactNode; novidade?: string; pe: ReactNode }) {
  const t = tempoDoItem(i), urg = i.nivel === 'urgente' && !fechado(i), [, num, unidade] = /^(\d+) (.+)$/.exec(t.grande) ?? []
  return (
    <button style={cabe(num ?? t.grande)} className={'orb-item' + (novidade ? ' com-novidade' : '')} onClick={abrir}>
      {/* 18h23 "já que vai ter mais espaço, melhore": o número grande, a unidade embaixo dele e uma barra fina de quanto do prazo já passou */}
      <span className={'orb-item-prazo orb-t-' + t.cor}><b>{num ?? t.grande}</b>{unidade && <em>{unidade}</em>}{t.sub && <small>{t.sub}</small>}{t.v > 0 && !fechado(i) && <i aria-hidden="true" style={{ '--v': t.v } as React.CSSProperties} />}</span>
      <span className="orb-item-t"><strong>{i.titulo}</strong><small>{pessoasDoItem(i, true) || i.criador_assinatura}</small>
        <span className="orb-marcas">{urg && <em className="orb-t-ruim">Urgente</em>}{marcas}<SeloCobrado i={i} /></span>{pe}</span>
    </button>
  )
}

/** Dono 27/12 18h42 ("Destaque e grade"): nas Demandas do celular, a mais perto do prazo vem num cartão grande, com os botões;
 *  as outras ficam em quadros, dois por linha. A atrasada conta como a mais perto. Fechadas não ganham destaque. */
export function DemandasEmGrade({ lista, novidade, podeCobrar, ir }: { lista: Item[]; novidade: (i: Item) => string | undefined; podeCobrar: boolean; ir: (h: string) => void }) {
  if (!lista.length) return null
  const prazo = (i: Item) => i.prazo || Infinity
  const vivas = lista.filter((i) => !fechado(i)), primeira = vivas.length ? vivas.reduce((a, b) => (prazo(b) < prazo(a) ? b : a)) : undefined
  const resto = lista.filter((i) => i !== primeira)
  return (
    <section className="orb-dem" aria-label="Demandas da lista">
      {primeira && <Destaque i={primeira} novidade={novidade(primeira)} cobrar={podeCobrar && atrasado(primeira)} ir={ir} />}
      {resto.length > 0 && <div className="orb-grade">{resto.map((i) => <Quadro key={i.id} i={i} novidade={novidade(i)} ir={ir} />)}</div>}
    </section>
  )
}
const partesDoPrazo = (i: Item) => { const t = tempoDoItem(i), [, num, unidade] = /^(\d+) (.+)$/.exec(t.grande) ?? []; return { t, num: num ?? t.grande, unidade } }
function Destaque({ i, novidade, cobrar, ir }: { i: Item; novidade?: string; cobrar: boolean; ir: (h: string) => void }) {
  const { t, num, unidade } = partesDoPrazo(i), abrir = () => ir('#item/' + i.id), urg = i.nivel === 'urgente' && !fechado(i)
  return (
    <article className={'orb-dest orb-dest-' + t.cor}>
      <button type="button" className="orb-dest-abre" onClick={abrir}>
        <span className="orb-dest-rot">{atrasado(i) ? 'A mais atrasada' : 'Mais perto do prazo'}</span>
        <span className={'orb-dest-prazo orb-t-' + t.cor}><b>{num}</b>{(unidade || t.sub) && <em>{[unidade, t.sub].filter(Boolean).join(' ')}</em>}</span>
        <strong>{i.titulo}</strong><small>{pessoasDoItem(i, true) || i.criador_assinatura}</small>
        {novidade && <small className="orb-dest-nov">{novidade}</small>}
        <span className="orb-marcas">{urg && <em className="orb-t-ruim">Urgente</em>}<SeloCobrado i={i} /></span>
      </button>
      <div className="orb-botoes">
        {cobrar && <button type="button" className="orb-bt cheio" onClick={() => { pedirCobranca(i.id); abrir() }}>Cobrar {primeiroNome(i.responsavel_nome)}</button>}
        <button type="button" className={'orb-bt' + (cobrar ? '' : ' cheio')} onClick={abrir}>Abrir</button>
      </div>
    </article>
  )
}
function Quadro({ i, novidade, ir }: { i: Item; novidade?: string; ir: (h: string) => void }) {
  const { t, num, unidade } = partesDoPrazo(i), urg = i.nivel === 'urgente' && !fechado(i)
  return (
    <button type="button" className={'orb-quadro' + (novidade ? ' com-novidade' : '')} onClick={() => ir('#item/' + i.id)}>
      <span className={'orb-quadro-prazo orb-t-' + t.cor}><b style={cabe(num)}>{num}</b>{unidade && <em>{unidade}</em>}</span>
      {t.sub && <small>{t.sub}</small>}
      <strong>{i.titulo}</strong>
      {novidade ? <i className="orb-quadro-nov">{novidade}</i> : urg && <i className="orb-quadro-urg">Urgente</i>}
    </button>
  )
}

// ---------- Abrir um comando ----------
export function TopoDoItem({ i, prazo }: { i: Item; /** dono 27/12 22h06 (proposta A): tocar no prazo abre Datas e prazo */ prazo?: () => void }) {
  const t = tempoDoItem(i), agora = Date.now()
  // dono 27/12 22h06, "Número em destaque": no comando, o prazo é o número grande, sem o anel; tocar nele abre Datas e prazo
  if (i.formato === 'simples' && prazo) {
    const { num, unidade } = partesDoPrazo(i)
    return (
      <section className="orb-topo-item it-num">
        <button type="button" className={'it-num-prazo orb-t-' + t.cor} aria-label={`Datas e prazo: ${t.grande} ${t.sub}`} onClick={prazo}><b style={cabe(num)}>{num}</b><small>{[unidade, t.sub].filter(Boolean).join(' ')}</small></button>
        <h1>{i.titulo}</h1>
        <SeloCobrado i={i} />
      </section>
    )
  }
  const no = atrasado(i, agora) && i.criado_em ? Math.max(0.2, Math.min(0.85, (i.prazo - i.criado_em) / Math.max(1, agora - i.criado_em))) : 0
  // atrasado: o azul foi o prazo, o vermelho é o que passou dele. Em dia: quanto do prazo já andou
  const partes = no ? [{ de: 0.02, ate: no - 0.02, cor: 'azul' as const, esp: 18 }, { de: no + 0.02, ate: 0.98, cor: 'ruim' as const, esp: 26 }] : [{ de: 0, ate: t.v, cor: t.cor, esp: 20 }]
  return (
    <section className="orb-topo-item">
      <Circulo r={104} partes={partes} trilho={no ? undefined : 20}><Grande t={t.grande} cor={t.cor} />{t.sub && <p>{t.sub}</p>}</Circulo>
      <h1>{i.titulo}</h1>
      <p className="orb-quem">{nomesResponsaveis(i) ? `${nomesResponsaveis(i)} ${Object.keys(i.responsaveis ?? {}).length > 1 ? 'respondem' : 'responde'}` : i.criador_assinatura}</p>
      <SeloCobrado i={i} />
    </section>
  )
}
/** Quando foi enviado, para quando é e a última notícia: ficam na aba Pedido. */
export function FatosDoItem({ i }: { i: Item }) {
  const agora = Date.now(), regs = Object.values(i.registros ?? {}), ultima = regs.length ? Math.max(...regs.map((r) => r.em)) : 0
  return (
      <dl className="orb-fatos">
        <div><dt>Enviado<small>{i.criador_assinatura}</small></dt><dd>{diaLongo(i.criado_em)}</dd></div>
        {Boolean(i.prazo) && <div><dt>{atrasado(i, agora) ? 'Era para' : 'Prazo'}</dt><dd>{diaLongo(i.prazo)}, {hora(i.prazo)}</dd></div>}
        {ultima > 0 && <div><dt>Última notícia</dt><dd>{ha(ultima)}</dd></div>}
      </dl>
  )
}

// ---------- Reuniões ----------
export function ReuniaoEmOrbita({ lista, status, ir, eu }: { lista: Reuniao[]; status: (r: Reuniao) => string; ir: (h: string) => void; /** dono 27/12: quem faz a ata acha o botão logo abaixo do anel */ eu?: { id: string } }) {
  const [k, setK] = useState(0), voltas = lista.slice(0, MAX_VOLTA), atual = Math.min(k, voltas.length - 1), r = voltas[atual]
  if (!r) return null
  const min = Math.round((r.quando - Date.now()) / 6e4), mesmoDia = new Date(r.quando).toDateString() === new Date().toDateString()
  const falta = r.status === 'ativa' ? 'acontecendo agora' : min > 0 && min < 60 ? `daqui a ${min} min` : min >= 60 && mesmoDia ? `hoje, daqui a ${Math.round(min / 60)} h` : mesmoDia ? 'hoje' : diaLongo(r.quando)
  return <>
    <Giro cores={voltas.map((x) => (x.status === 'ativa' ? 'bom' : 'azul'))} atual={atual} mudar={setK} nome="Reuniões marcadas">
      <button type="button" className="orb-abre" onClick={() => ir('#reuniao/' + r.id)}><small>{falta}</small><Grande t={hora(r.quando)} /><b className="orb-tit">{nomeDaReuniao(r.assunto)}</b><small>{r.local || status(r)}</small></button>
    </Giro>
    <div className="orb-botoes"><button type="button" className="orb-bt cheio" onClick={() => ir('#reuniao/' + r.id)}>Abrir a pauta<Ajuda chave="g1-orb-pauta" /></button>{eu && r.ata_de?.id === eu.id && r.status !== 'encerrada' && <button type="button" className="orb-bt" onClick={() => ir('#reuniao/' + r.id)}>Fazer a ata</button>}</div>
    <ContaGiro atual={atual} n={voltas.length} />
  </>
}
/** Todas as marcadas, em lista: ficam atrás do "Mais". */
export const ReunioesEmLista = ({ lista, status, ir }: { lista: Reuniao[]; status: (r: Reuniao) => string; ir: (h: string) => void }) => <div className="orb-linhas">{lista.map((x) => <button key={x.id} type="button" onClick={() => ir('#reuniao/' + x.id)}><span>{nomeDaReuniao(x.assunto)}<small>{quando(x.quando)} · {status(x)}</small></span></button>)}</div>

// ---------- Chat ----------
export function PessoasEmOrbita({ pessoas, online, tocar }: { pessoas: Membro[]; online: Set<string>; tocar: (m: Membro) => void }) {
  if (!pessoas.length) return null
  const emVolta = [...pessoas].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id))), volta = emVolta.slice(0, 6), resto = emVolta.slice(6), on = pessoas.filter((m) => online.has(m.id)).length
  const pessoa = (m: Membro, estilo?: React.CSSProperties) => <button key={m.id} type="button" className={'orb-pessoa' + (online.has(m.id) ? ' on' : '')} style={estilo} title={m.nome} onClick={() => tocar(m)}><Avatar nome={m.nome} uid={m.id} on={online.has(m.id)} /><span>{primeiroNome(m.nome)}</span></button>
  return <>
    <div className="orb-gente" role="group" aria-label="Pessoas">
      <p><b>{on ? `${on} online` : 'Ninguém online'}</b></p>
      {volta.map((m, k) => { const a = (k / volta.length) * 2 * Math.PI; return pessoa(m, { left: `${50 + 38 * Math.sin(a)}%`, top: `${50 - 38 * Math.cos(a)}%` }) })}
    </div>
    {resto.length > 0 && <div className="orb-gente-resto">{resto.map((m) => pessoa(m))}</div>}
  </>
}

// ---------- Números ----------
export type NumeroOrbita = { id: string; nome: string; mostra: string; sub: string; cor: CorOrbita; v: number; abrir: () => void; meta?: ReactNode }
export function NumerosEmOrbita({ lista }: { lista: NumeroOrbita[] }) {
  const [id, setId] = useState(''), n = lista.find((x) => x.id === id) ?? lista[0]
  return <>
    <Circulo r={132} trilho={22} partes={n.v > 0 ? [{ de: 0, ate: Math.min(1, n.v), cor: n.cor, esp: 22, luz: false }] : []}><Grande t={n.mostra} cor={n.cor} /><p>{n.sub}</p></Circulo>
    <h3 className="orb-num-nome">{n.nome}</h3>
    <div className="orb-botoes"><button type="button" className="orb-bt cheio" onClick={n.abrir}>Ver o número<Ajuda chave="g1-orb-numero" /></button>{n.meta}</div>
    <div className="orb-num-outros">{lista.filter((x) => x.id !== n.id).map((x) => (
      <button key={x.id} type="button" onClick={() => { setId(x.id); scrollTo({ top: 0, behavior: 'smooth' }) }}><AnelPequeno t={104} esp={10} v={x.v} cor={x.cor}><b className={'orb-t-' + x.cor} data-tam={x.mostra.length > 6 ? 'p' : undefined}>{x.mostra}</b></AnelPequeno><span>{x.nome}</span></button>))}</div>
  </>
}
