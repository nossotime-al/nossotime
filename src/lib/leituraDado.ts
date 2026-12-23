/*
 * Modelo A dos dados públicos (dono 23/12, "Frase primeiro"). A conta é feita no servidor (functions/leitura.js); aqui a tela
 * lê a leitura pronta, guarda o que a pessoa viu ("o que mudou desde a sua última visita") e acha o número da linha tocada.
 */
import { useEffect, useState } from 'react'
import { get, onValue, ref, set } from 'firebase/database'
import { auth, db, INST } from './firebase'

export type NumeroLido = {
  id: string; nome: string; valor: number; mostra: string; u?: string; casas?: number; bom?: 'sobe' | 'cai'; meta?: number; meta_mostra?: string; falta?: boolean; ref?: string
  antes?: { v: number; mostra: string; ref: string }; mudou?: 'subiu' | 'caiu'; dif?: string; serie?: { t: string; v: number }[]
  prev: { v?: number; mostra?: string; quando?: string; base?: string; motivo?: string }; nota?: string; parcial?: boolean; alias?: string[]; setor?: string
  frase: string; situacao: 'ruim' | 'atencao' | 'bom' | 'neutro'; peso: number
  /** na página da Saúde: cartão de onde o número veio */ abre?: string; fonte?: string
}
export type Leitura = { em: number; fonte: string; plural: string; coletado_em?: number | null; total?: number; ruins?: number; numeros: NumeroLido[]; /** número → o que mudou junto com a piora dele (functions/porque.js) */ porque?: Record<string, PorQue> }
export type Pista = { quadro: string; id: string; nome: string; forca: 'forte' | 'media' | 'nao'; v: (number | null)[]; u?: string; casas?: number; de: string; ate: string; diz: string; fonte?: string }
export type PorQue = { de: string; ate: string; ps: string[]; v: (number | null)[]; frase: string; junto: string; pistas?: Pista[] }
export type Visita = { dia: string; v: Record<string, number> }
type VisitaGuardada = Visita & { ant?: Visita }

export function useLeitura(quadro: string): Leitura | null | undefined {
  const [g, setG] = useState<{ quadro: string; l: Leitura | null } | null>(null)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores_leitura/${quadro}`), (s) => setG({ quadro, l: s.val() as Leitura | null }), () => setG({ quadro, l: null })), [quadro])
  // o quadro trocou e a leitura nova ainda não chegou: não mostra a do quadro anterior
  if (!g || g.quadro !== quadro) return undefined
  return g.l && Array.isArray(g.l.numeros) && g.l.numeros.length ? g.l : null
}

export const hojeAqui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
export const diaCurto = (dia: string) => dia.split('-').reverse().slice(0, 2).join('/')

/** Os números que a pessoa viu na última visita (de outro dia). undefined = lendo; null = primeira visita. */
export function useUltimaVisita(quadro: string, l: Leitura | null | undefined): Visita | null | undefined {
  const [r, setR] = useState<{ quadro: string; v: Visita | null } | null>(null)
  const uid = auth.currentUser?.uid
  useEffect(() => {
    if (!l || !uid) return
    let vivo = true
    const no = ref(db, `instituicoes_extensoes/${INST}/visitas_dados/${uid}/${quadro}`)
    const agora = Object.fromEntries(l.numeros.map((n) => [n.id, n.valor]))
    void get(no).then((s) => {
      const g = s.val() as VisitaGuardada | null
      const hoje = hojeAqui()
      // aberta de novo no mesmo dia: continua comparando com a visita anterior
      const antes: Visita | null = !g ? null : g.dia === hoje ? g.ant ?? null : { dia: g.dia, v: g.v ?? {} }
      if (vivo) setR({ quadro, v: antes })
      if (!g || g.dia !== hoje) return set(no, { dia: hoje, v: agora, ...(antes ? { ant: antes } : {}) })
    }).catch(() => { if (vivo) setR((x) => (x && x.quadro === quadro ? x : { quadro, v: null })) })
    return () => { vivo = false }
  }, [quadro, uid, l])
  return r && r.quadro === quadro ? r.v : undefined
}

/** O que mudou de uma visita para outra, o que piorou primeiro. */
export function mudancas(l: Leitura, visita: Visita): { n: NumeroLido; de: number; piorou: boolean; melhorou: boolean }[] {
  return l.numeros.filter((n) => typeof visita.v[n.id] === 'number' && visita.v[n.id] !== n.valor).map((n) => {
    const de = visita.v[n.id], subiu = n.valor > de
    return { n, de, piorou: Boolean(n.bom) && subiu !== (n.bom === 'sobe'), melhorou: Boolean(n.bom) && subiu === (n.bom === 'sobe') }
  }).sort((a, b) => Number(b.piorou) - Number(a.piorou) || b.n.peso - a.n.peso)
}

const norma = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim()
/** "R$ 1,2 mi" → 1200000 · "83,5%" → 83.5 · "12.345" → 12345 */
export function lerNumero(t: string): number | null {
  const m = t.replace(/\u00a0/g, ' ').match(/-?\d[\d.]*(?:,\d+)?/)
  if (!m) return null
  const v = Number(m[0].replace(/\./g, '').replace(',', '.'))
  const resto = t.slice((m.index ?? 0) + m[0].length).trim().toLowerCase()
  return !Number.isFinite(v) ? null : v * (/^(bi|bilh)/.test(resto) ? 1e9 : /^(mi|milh)/.test(resto) ? 1e6 : /^mil/.test(resto) ? 1e3 : 1)
}
export type Linha = { nome: string; valor: string; detalhe: string; secao: string }
/** O número da leitura que é a linha tocada. Só devolve quando o nome E o valor batem: nunca mostra a história de outro número. */
export function acharNumero(l: Leitura | null | undefined, linha: Linha): NumeroLido | null {
  if (!l) return null
  const nome = norma(linha.nome), v = lerNumero(linha.valor)
  if (!nome || v == null) return null
  const valor = (n: NumeroLido) => Math.abs(n.valor - v) <= Math.max(0.06, Math.abs(n.valor) * (/mi|bi/.test(linha.valor) ? 0.06 : 0.0005))
  const iguais = l.numeros.filter((n) => valor(n))
  return iguais.find((n) => norma(n.nome) === nome) ?? iguais.find((n) => (n.alias ?? []).some((a) => norma(a) === nome))
    ?? iguais.find((n) => norma(n.nome).includes(nome) && norma(n.nome).includes(norma(linha.secao).split(' ')[0] || nome)) ?? iguais.find((n) => (n.alias ?? []).some((a) => nome.startsWith(norma(a)))) ?? null
}

/** Linhas conhecidas das páginas de dados; o número fora delas abre pelo bloco pequeno em volta dele. */
const LINHAS = '[class*="-kpis"] > div, .dp-linha, .dp-item, .dp-doenca, .dp-vac, .dp-sv, .dp-var, [class$="-linha"], [class*="-linha "], tbody tr'
/** Onde um número pode estar escrito. */
export const NUMEROS = 'b, strong, span, small, em, p, td, dd, div'
/** Título, explicação, fonte e aviso não são dado: não abrem. */
const TEXTO = '.dp-sec, .dp-tit, .dp-data, .dp-aviso, .dica, [class*="refer"], thead, h2, h3'
const INTERATIVO = 'button, a, input, select, textarea, summary, label, video, iframe'
/** A linha tocada, ou null quando o toque foi num botão, link ou campo que já faz outra coisa, ou num texto sem número. */
export function linhaDe(alvo: Element, raiz: Element): HTMLElement | null {
  const dentro = (e: Element | null) => (e && e !== raiz && raiz.contains(e) ? e : null)
  if (!dentro(alvo) || dentro(alvo.closest(INTERATIVO)) || dentro(alvo.closest(TEXTO))) return null
  const l = dentro(alvo.closest(LINHAS)) as HTMLElement | null
  if (l) return /\d/.test(l.textContent ?? '') ? l : null
  // só quando o próprio elemento tocado tem um número escrito nele
  if (![...alvo.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\d/.test(n.textContent ?? ''))) return null
  const bloco = dentro(alvo.closest('p, li, dd, td, div'))
  return (bloco && (bloco.textContent ?? '').length <= 200 ? bloco : alvo) as HTMLElement
}
const limpa = (t?: string | null) => (t ?? '').replace(/\s+/g, ' ').trim()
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
  if (/-kpis/.test(el.parentElement?.className ?? '')) return { nome: limpa(el.querySelector('small')?.textContent) || limpa(el.textContent), valor: limpa(el.querySelector('b')?.textContent), detalhe: '', secao }
  const nomeEl = el.querySelector('.dp-t span, .dp-doenca-t b') ?? el.querySelector('b, span, strong')
  const valorEl = el.querySelector('.dp-v b, .dp-t b, .dp-doenca-n b') ?? [...el.querySelectorAll('b, strong, em')].find((x) => x !== nomeEl && /\d/.test(x.textContent ?? '')) ?? null
  // frase solta com número ("5,1% a mais que em setembro"): o número é o valor e a frase inteira é o nome
  if (!nomeEl || (!valorEl && /\d/.test(nomeEl.textContent ?? ''))) {
    const t = limpa(el.textContent)
    return { nome: t.slice(0, 160), valor: t.match(/(?:R\$\s?)?\d[\d.]*(?:,\d+)?(?:%|\s(?:mil|mi|bi)\b)?/)?.[0] ?? '', detalhe: '', secao }
  }
  const detalhe = [...el.querySelectorAll('small')].filter((x) => !nomeEl?.contains(x)).map((x) => limpa(x.textContent)).filter(Boolean).join(' · ')
  return { nome: limpa(nomeEl?.textContent), valor: limpa(valorEl?.textContent), detalhe: detalhe || (valorEl ? '' : limpa(el.textContent)), secao }
}
