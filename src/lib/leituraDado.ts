/*
 * Leitura dos dados públicos (dono 23/12). A conta é feita no servidor (functions/leitura.js); aqui a tela lê a leitura pronta e
 * acha o número da linha tocada.
 */
import { useEffect, useMemo, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from './firebase'
import { meuNumero } from './donoDoAssunto'

export type Curta = { tom: 'ruim' | 'atencao' | 'bom' | 'neutro'; forte: string; resto: string }
export type NumeroLido = {
  id: string; nome: string; valor: number; mostra: string; u?: string; casas?: number; bom?: 'sobe' | 'cai'; meta?: number; meta_mostra?: string; falta?: boolean; ref?: string
  antes?: { v: number; mostra: string; ref: string }; mudou?: 'subiu' | 'caiu'; dif?: string; serie?: { t: string; v: number }[]
  prev: { v?: number; mostra?: string; quando?: string; base?: string; motivo?: string }; nota?: string; parcial?: boolean; alias?: string[]; setor?: string
  /** o que abre no toque: o rumo (com a seta) e a posição entre os outros estados ou capitais */ curta?: Curta & { seta?: 'sobe' | 'cai' | 'igual' }; compara?: Curta
  frase: string; situacao: 'ruim' | 'atencao' | 'bom' | 'neutro'; peso: number
  /** de outro lugar: só para comparar, sem cor */ de_fora?: boolean
  /** na página da Saúde: cartão de onde o número veio */ abre?: string; fonte?: string
}
export type Leitura = { em: number; fonte: string; plural: string; coletado_em?: number | null; total?: number; ruins?: number; numeros: NumeroLido[]; /** número → o que mudou junto com a piora dele (functions/porque.js) */ porque?: Record<string, PorQue> }
export type Pista = { quadro: string; id: string; nome: string; forca: 'forte' | 'media' | 'nao'; v: (number | null)[]; u?: string; casas?: number; de: string; ate: string; diz: string; fonte?: string }
export type PorQue = { de: string; ate: string; ps: string[]; v: (number | null)[]; frase: string; junto: string; pistas?: Pista[] }
/** O número que pede ação num dado: a lista "Precisa de você hoje" */
export type ItemResumo = { quadro: string; pagina: string; abre?: string; id: string; nome: string; mostra: string; tom: Curta['tom']; seta?: 'sobe' | 'cai' | 'igual'; forte: string; /** de quem é: 'topo' (os chefes) ou a área da secretaria; sem isto, vale a página */ para?: string }

export function useLeitura(quadro: string): Leitura | null | undefined {
  const [g, setG] = useState<{ quadro: string; l: Leitura | null } | null>(null)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores_leitura/${quadro}`), (s) => setG({ quadro, l: s.val() as Leitura | null }), () => setG({ quadro, l: null })), [quadro])
  // o quadro trocou e a leitura nova ainda não chegou: não mostra a do quadro anterior
  if (!g || g.quadro !== quadro) return undefined
  return g.l && Array.isArray(g.l.numeros) && g.l.numeros.length ? g.l : null
}

/** As leituras de vários quadros (os números que a pessoa acompanha na Central). */
export function useLeituras(quadros: string[]): Record<string, Leitura | null> {
  const [r, setR] = useState<Record<string, Leitura | null>>({})
  const chave = [...new Set(quadros)].sort().join()
  useEffect(() => {
    const sair = chave ? chave.split(',').map((q) => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores_leitura/${q}`), (s) => setR((a) => ({ ...a, [q]: s.val() as Leitura | null })), () => undefined)) : []
    return () => sair.forEach((f) => f())
  }, [chave])
  return r
}

/** O que pede ação, só do que é de quem vê (dono 24/12). area null = os chefes. */
export function useResumo(area: string | null): ItemResumo[] | undefined {
  const [r, setR] = useState<ItemResumo[] | undefined>(undefined)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores_leitura/resumo/itens`), (s) => setR(Object.values((s.val() ?? {}) as Record<string, ItemResumo>)), () => setR([])), [])
  return useMemo(() => r?.filter((i) => meuNumero(i, area)), [r, area])
}

// "Precisa de você hoje" na lista das páginas do painel: o número escolhido lá abre assim que a página do dado aparece
let pedido: ItemResumo | null = null
export const pedirNumero = (i: ItemResumo) => { pedido = i }
export const numeroPedido = (pagina?: string) => (pedido && pedido.pagina === pagina ? pedido : null)
export const esquecerPedido = () => { pedido = null }

export const hojeAqui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
export const diaCurto = (dia: string) => dia.split('-').reverse().slice(0, 2).join('/')

const norma = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim()
/** "R$ 1,2 mi" → 1200000 · "83,5%" → 83.5 · "12.345" → 12345 */
export function lerNumero(t: string): number | null {
  const m = t.replace(/\u00a0/g, ' ').match(/-?\d[\d.]*(?:,\d+)?/)
  if (!m) return null
  const v = Number(m[0].replace(/\./g, '').replace(',', '.'))
  const resto = t.slice((m.index ?? 0) + m[0].length).trim().toLowerCase()
  return !Number.isFinite(v) ? null : v * (/^bi(?![a-z])|^bilh/.test(resto) ? 1e9 : /^mi(?![a-z])|^milh/.test(resto) ? 1e6 : /^mil(?![a-z])/.test(resto) ? 1e3 : 1)
}
export type Linha = { nome: string; valor: string; detalhe: string; secao: string }
const palavras = (t: string) => norma(t).split(' ').filter((p) => p.length > 3 && !/\d/.test(p))
/** O número da leitura que é a linha tocada. Só devolve quando o nome E o valor batem: nunca mostra a história de outro número. */
export function acharNumero(l: Leitura | null | undefined, linha: Linha): NumeroLido | null {
  if (!l) return null
  const nome = norma(linha.nome), v = lerNumero(linha.valor)
  if (!nome || v == null) return null
  const valor = (n: NumeroLido) => Math.abs(n.valor - v) <= Math.max(0.06, Math.abs(n.valor) * (/mi|bi/.test(linha.valor) ? 0.06 : 0.0005))
  const iguais = l.numeros.filter((n) => valor(n))
  return iguais.find((n) => norma(n.nome) === nome) ?? iguais.find((n) => (n.alias ?? []).some((a) => norma(a) === nome))
    ?? iguais.find((n) => norma(n.nome).includes(nome) && norma(n.nome).includes(norma(linha.secao).split(' ')[0] || nome)) ?? iguais.find((n) => (n.alias ?? []).some((a) => nome.startsWith(norma(a)) || nome.endsWith(` ${norma(a)}`))) ?? unico(iguais, linha)
}
/** Valor que só um número da leitura tem, com uma palavra do nome em comum. Valor pequeno repete demais para servir de pista. */
function unico(iguais: NumeroLido[], linha: Linha): NumeroLido | null {
  if (iguais.length !== 1 || Math.abs(iguais[0].valor) < 100) return null
  const minhas = new Set(palavras(linha.nome))
  return palavras([iguais[0].nome, ...(iguais[0].alias ?? [])].join(' ')).some((p) => minhas.has(p)) ? iguais[0] : null
}

/** O número que o cartão mostra antes do toque: pelo nome; ou pelo valor, quando só um número da leitura tem esse valor. */
export function acharDoCartao(l: Leitura | null | undefined, nome: string, status: string, valor: string): NumeroLido | null {
  const v = valor ? lerNumero(valor) : null
  if (v == null || !Array.isArray(l?.numeros)) return null
  const linha = (n: string) => acharNumero(l, { nome: n, valor, detalhe: '', secao: nome }), iguais = l.numeros.filter((n) => (n.u === '%') === valor.includes('%') && Math.abs(n.valor - v) <= Math.max(0.0006, Math.abs(n.valor) * (/mi|bi/.test(valor) ? 0.06 : 0.0005)))
  // valor pequeno repete demais: aí o nome precisa ter uma palavra em comum
  const doCartao = new Set(palavras(`${nome} ${status}`)), comum = (n: NumeroLido) => palavras([n.nome, ...(n.alias ?? [])].join(' ')).some((p) => doCartao.has(p))
  return linha(status.replace(valor, ' ').split(' · ')[0]) ?? linha(nome) ?? (iguais.length === 1 && (Math.abs(v) >= 100 || comum(iguais[0])) ? iguais[0] : null)
}

/** Linhas conhecidas das páginas de dados; o número fora delas abre pelo bloco pequeno em volta dele. */
const LINHAS = '[class*="-kpis"] > div, .cc-kpis > span, .em-tres > span, .ca-heroi, .dp-linha, .dp-item, .dp-doenca, .dp-vac, .dp-sv, .dp-var, [class$="-linha"], [class*="-linha "], tbody tr'
/** Onde um número pode estar escrito. */
export const NUMEROS = 'b, strong, span, small, em, p, td, dd, div'
/** Título, explicação, fonte e aviso não são dado: não abrem. */
const TEXTO = '.ld-aqui, .dp-sec, .dp-tit, .dp-data, .dp-aviso, .dica, [class*="refer"], thead, h2, h3'
const INTERATIVO = 'button, a, input, select, textarea, summary, label, video, iframe'
/** A linha tocada, ou null quando o toque foi num botão, link ou campo que já faz outra coisa, ou num texto sem número. */
export function linhaDe(alvo: Element, raiz: Element): HTMLElement | null {
  const dentro = (e: Element | null) => (e && e !== raiz && raiz.contains(e) ? e : null)
  if (!dentro(alvo) || dentro(alvo.closest(INTERATIVO)) || dentro(alvo.closest(TEXTO))) return null
  // o número grande vem antes: o negrito dele pode ter classe de linha ("dp-var", cor de acima ou abaixo da média)
  const l = dentro(alvo.closest('[class*="-kpis"] > div') ?? alvo.closest(LINHAS)) as HTMLElement | null
  if (l) return /\d/.test(l.textContent ?? '') ? l : null
  // só quando o próprio elemento tocado tem um número escrito nele
  if (![...alvo.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\d/.test(n.textContent ?? ''))) return null
  const bloco = dentro(alvo.closest('p, li, dd, td, div'))
  return (bloco && (bloco.textContent ?? '').length <= 200 ? bloco : alvo) as HTMLElement
}
/** Cria o lugar do painel logo abaixo da linha tocada, sem quebrar a grade, a fila ou a tabela em volta. */
export function porBaixo(e: HTMLElement, raiz: Element): HTMLElement {
  if (e.tagName === 'TR') {
    const tr = document.createElement('tr'), td = document.createElement('td')
    tr.className = 'ld-aqui'; td.colSpan = Math.max(1, e.children.length); tr.append(td); e.after(tr)
    return td
  }
  let depois: HTMLElement = e
  for (let p = e.parentElement; p && p !== raiz; p = p.parentElement) {
    const s = getComputedStyle(p)
    if ((s.display.includes('grid') && s.gridTemplateColumns.trim().split(/\s+/).length > 1) || (s.display.includes('flex') && !s.flexDirection.startsWith('column')) || /^(UL|OL|DL|P|SPAN)$/.test(p.tagName)) depois = p
  }
  const d = document.createElement('div')
  d.className = 'ld-aqui'; depois.after(d)
  return d
}
/** Grupo de números grandes: o texto pequeno é o nome, o negrito é o valor. */
const KPI = /-kpis|\bem-tres\b/
const limpa = (t?: string | null) => (t ?? '').replace(/\s+/g, ' ').trim()
/** Onde o valor da linha está escrito: é nele que entra a seta. */
export function valorDe(el: HTMLElement): HTMLElement | null {
  if (el.tagName === 'TR') return [...el.children].find((x, i) => i > 0 && /\d/.test(x.textContent ?? '')) as HTMLElement | undefined ?? null
  if (KPI.test(el.parentElement?.className ?? '')) return el.querySelector('b')
  if (el.classList.contains('ca-heroi')) return el.querySelector('.ca-heroi-l b')
  const nome = nomeDe(el)
  return el.querySelector<HTMLElement>('.dp-v b, .dp-t b, .dp-doenca-n b') ?? [...el.querySelectorAll<HTMLElement>('b, strong, em')].find((x) => x !== nome && /\d/.test(x.textContent ?? '')) ?? null
}
const nomeDe = (el: HTMLElement) => el.querySelector('.dp-t span, .dp-doenca-t b') ?? el.querySelector('b, span, strong')
export function lerLinha(el: HTMLElement): Linha {
  const pagina = el.closest('.dp-pagina, .bloco, section')
  // o título de seção mais perto acima da linha
  let secao = ''
  for (const t of pagina?.querySelectorAll<HTMLElement>('.dp-sec, .dp-tit b, h2, h3') ?? []) if (t.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) secao = limpa(t.textContent)
  if (el.tagName === 'TR') {
    const c = [...el.children].map((x) => limpa(x.textContent)), cab = [...(el.closest('table')?.querySelectorAll('thead th') ?? [])].map((x) => limpa(x.textContent))
    const k = c.findIndex((t, i) => i > 0 && /\d/.test(t))
    return { nome: c[0] ?? '', valor: c[k] ?? '', detalhe: c.map((t, i) => (i > 0 && i !== k && t ? `${cab[i] ? cab[i] + ': ' : ''}${t}` : '')).filter(Boolean).join(' · '), secao }
  }
  // o número grande do alto da página: o nome é o título dela ("Situação no CAUC", "3 pendências")
  if (el.classList.contains('ca-heroi')) { const v = limpa(valorDe(el)?.textContent), n = limpa(v.replace(/(?:R\$\s?)?-?\d[\d.]*(?:,\d+)?%?(?:\s(?:mil|mi|bi)\b)?/, '')); return { nome: `${secao} ${n}`.trim(), valor: v.match(/-?\d.*/)?.[0] ?? '', detalhe: '', secao } }
  // na janela do indicador o texto pequeno é só o ano: o nome é o título da janela
  const doAno = /^\d{4}$/.test(limpa(el.querySelector('small')?.textContent))
  if (KPI.test(el.parentElement?.className ?? '')) return { nome: (doAno ? secao.split(':')[0] : limpa(el.querySelector('small')?.textContent)) || limpa(el.textContent), valor: limpa(el.querySelector('b')?.textContent), detalhe: '', secao }
  const nomeEl = nomeDe(el), valorEl = valorDe(el)
  // frase solta com número ("5,1% a mais que em setembro"): o número é o valor e a frase inteira é o nome
  if (!nomeEl || (!valorEl && /\d/.test(nomeEl.textContent ?? ''))) {
    const t = limpa(el.textContent)
    return { nome: t.slice(0, 160), valor: t.match(/(?:R\$\s?)?\d[\d.]*(?:,\d+)?(?:%|\s(?:mil|mi|bi)\b)?/)?.[0] ?? '', detalhe: '', secao }
  }
  const detalhe = [...el.querySelectorAll('small')].filter((x) => !nomeEl?.contains(x)).map((x) => limpa(x.textContent)).filter(Boolean).join(' · ')
  return { nome: limpa(nomeEl?.textContent), valor: limpa(valorEl?.textContent), detalhe: detalhe || (valorEl ? '' : limpa(el.textContent)), secao }
}
