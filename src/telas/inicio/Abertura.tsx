/*
 * As telas das barras (Demandas, Secretarias, Reuniões, Chat) na mesma pegada da Central (dono 24/12 9h20: "os botões das barras não mudou
 * nada"): a frase que resume a tela, os números que importam e as fitas que ligam uma coisa à outra. Só contas, nada de análise.
 * Só no computador e só nos estilos novos, cada um com a cara dele (9h30): no Nascente as fitas saem da frase e chegam nos números; na História
 * uma fita só, com os números como paradas; em Números, eles enormes, lado a lado; na Origem, eles à esquerda, ligados à frase; no Mural, painéis cheios; na
 * Órbita, dentro de anéis; em Degraus, cada um no seu degrau. No Cockpit cada tela continua como era.
 */
import type { ReactNode } from 'react'
import * as I from '../../lib/inicio'
import { atrasado, fechado, monitorado, type Item, type Membro, type Reuniao } from '../../lib/modelo'
import { temCentral } from '../../lib/central'
import { useEstiloDaqui } from '../../lib/estilo'

const DIA = 864e5
type Tom = 'ruim' | 'atencao' | 'bom' | 'neutro'
type Num = { v: ReactNode; t: string; tom: Tom; para?: string }
type Quadro = { frase: string; sub: string; nums: Num[] }
type Dados = { rota: string; arg?: string; eu: Membro; itens: Item[]; reunioes: Reuniao[]; online: number; naoLidas: number; porResponder: number }
const p = (n: number, um: string, varios: string) => (n === 1 ? um : varios)

export function quadroDaTela({ rota, arg, eu, itens, reunioes, online, naoLidas, porResponder }: Dados, agora: number): Quadro | null {
  if (rota === 'caixa' || (rota === 'prefeitura' && !arg)) {
    const l = itens.filter((i) => !(rota === 'caixa' && temCentral(eu) && monitorado(i))), abertos = l.filter((i) => !fechado(i))
    const atr = abertos.filter((i) => atrasado(i)).length, urg = abertos.filter((i) => i.nivel === 'urgente').length
    const logo = abertos.filter((i) => !atrasado(i) && i.prazo < agora + 3 * DIA).length
    return {
      frase: atr ? `${I.maiuscula(I.extenso(atr))} ${p(atr, 'passou', 'passaram')} do prazo.` : abertos.length ? 'Tudo dentro do prazo.' : 'Nada em aberto agora.',
      sub: logo ? `${I.maiuscula(I.extenso(logo))} ${p(logo, 'vence', 'vencem')} nos próximos três dias.` : 'Nenhum prazo vence nos próximos três dias.',
      nums: [{ v: atr, t: p(atr, 'atrasado', 'atrasados'), tom: atr ? 'ruim' : 'neutro', para: '#caixa/atrasados' }, { v: urg, t: p(urg, 'urgente', 'urgentes'), tom: urg ? 'atencao' : 'neutro', para: '#caixa/urgentes' }, { v: abertos.length, t: 'em aberto', tom: 'neutro', para: '#caixa/abertos' }],
    }
  }
  if (rota === 'reunioes') {
    const vem = reunioes.filter((r) => r.status !== 'encerrada' && r.quando > agora - 36e5).sort((a, b) => a.quando - b.quando), prox = vem[0]
    const noDia = vem.filter((r) => I.diasDeCalendario(r.quando, agora) <= 0).length, semana = vem.filter((r) => I.diasDeCalendario(r.quando, agora) <= 7).length
    const hora = prox && new Date(prox.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' })
    return {
      frase: noDia ? `${I.maiuscula(I.extenso(noDia, 'f'))} ${p(noDia, 'reunião', 'reuniões')} hoje.` : prox ? `A próxima reunião é ${I.diaFalado(I.diasDeCalendario(prox.quando, agora), agora)}.` : 'Nenhuma reunião marcada.',
      sub: prox ? `${prox.assunto}, às ${hora}${prox.local ? `, ${prox.local}` : ''}.` : 'Marque a primeira em Nova reunião.',
      nums: [{ v: noDia, t: 'hoje', tom: 'neutro' }, { v: semana, t: 'nos próximos 7 dias', tom: 'neutro' }, { v: porResponder, t: 'esperando a sua resposta', tom: porResponder ? 'atencao' : 'neutro' }],
    }
  }
  if (rota === 'chat' && !arg) return {
    frase: naoLidas ? `${I.maiuscula(I.extenso(naoLidas, 'f'))} ${p(naoLidas, 'conversa', 'conversas')} esperando você.` : 'Nenhuma mensagem sem ler.',
    sub: 'Você fala com qualquer pessoa da estrutura.',
    nums: [{ v: naoLidas, t: 'sem ler', tom: naoLidas ? 'atencao' : 'neutro' }, { v: online, t: online === 1 ? 'pessoa online agora' : 'pessoas online agora', tom: online ? 'bom' : 'neutro' }],
  }
  return null
}

export function Abertura({ ir, ...d }: Dados & { ir: (h: string) => void }) {
  const cara = useEstiloDaqui(), q = quadroDaTela(d, Date.now())
  if (!q) return null
  const fita = (d: string, k: string | number, c: string, atraso = 0) => <g key={k} className={c}><path className="abt-luz" d={d} /><path className="abt-fita" d={d} /><path className="abt-risca" d={d} pathLength={100} style={{ animationDelay: `${-atraso * 1.7}s` }} /></g>
  const n = q.nums.length, alvo = (k: number) => (n === 1 ? 50 : 17 + (k * 66) / (n - 1)), sai = (k: number) => 80 + (k - (n - 1) / 2) * 7
  return (
    <section className="abt" data-nums={n} aria-label="Resumo desta tela">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{cara === 'historia' ? fita('M-3 60H103', 'h', 't-neutro') : cara === 'origem' ? q.nums.map((x, k) => fita(`M27 ${alvo(k)}C38 ${alvo(k)} 34 ${sai(k) - 30} 44 ${sai(k) - 30}`, x.t, 't-' + x.tom, k)) : q.nums.map((x, k) => fita(`M-2 ${sai(k)}H36C49 ${sai(k)} 48 ${alvo(k)} 61.5 ${alvo(k)}`, x.t, 't-' + x.tom, k))}</svg>
      <div className="abt-frase"><h2>{q.frase}</h2><p>{q.sub}</p></div>
      <div className="abt-nums">{q.nums.map((x) => { const c = <><strong className={'t-' + x.tom}>{x.v}</strong><span>{x.t}</span></>; return x.para ? <button key={x.t} type="button" data-tom={x.tom} onClick={() => ir(x.para!)}>{c}</button> : <div key={x.t} data-tom={x.tom}>{c}</div> })}</div>
    </section>
  )
}
/** O fundo de todas as telas com barras, igual ao das telas em cena. */
export function Cenario() {
  return <div className="cenario" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">{['M-2 96C40 96 54 74 102 58', 'M-2 99C46 99 60 84 102 72', 'M-2 102C52 102 66 94 102 86'].map((d) => <g key={d}><path className="abt-luz" d={d} /><path className="abt-fita" d={d} /></g>)}</svg></div>
}
