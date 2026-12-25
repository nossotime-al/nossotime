/*
 * Os números de uma página de dado, lidos da própria página (dono 24/12: Dados públicos na pegada da Central).
 * São mais de 90 páginas, cada uma com o seu desenho. Em vez de refazer uma por uma, a cena lê o que a página já mostra:
 * o número maior é o principal, depois os números do alto, os botões com número e as linhas. Nada é calculado aqui.
 */
import { lerLinha, valorDe } from './leituraDado'

export type NumeroDaPagina = { k: string; el: HTMLElement; nome: string; valor: string; detalhe: string; secao: string; tom: '' | 'ruim' | 'bom' | 'atencao'; seta: string; /** cartão que leva a outra tela (Saúde, Transferências) */ leva: boolean }

const limpa = (t?: string | null) => (t ?? '').replace(/\s+/g, ' ').trim()
/** o texto com espaço entre um pedaço e outro ("Capacidade C ou D", e não "CapacidadeC ou D") */
const texto = (e: Element) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let t = '', antes: Node | null = null; while (w.nextNode()) { const n = w.currentNode; t += (antes && antes !== n.parentNode ? ' ' : '') + n.textContent; antes = n.parentNode } return limpa(t) }
const NUMERO = /(?:[+-]\s?)?(?:US\$|R\$)?\s?-?\d[\d.]*(?:,\d+)?(?: de \d[\d.]*)?(?:\s?%|\s(?:mil|mi|bi)\b)?/
const tomDe = (el: HTMLElement): NumeroDaPagina['tom'] => {
  const v = valorDe(el), t = v?.dataset.cor ?? v?.dataset.tom
  if (t === 'fora') return '' // é de outro lugar: aparece para comparar, sem acender
  if (t === 'ruim' || t === 'bom' || t === 'atencao') return t
  return el.matches('.ruim, .pior') || el.querySelector('b.ruim, strong.ruim') ? 'ruim' : el.matches('.bom, .melhor') || el.querySelector('b.bom, strong.bom') ? 'bom' : selo(el)
}
/** O selo de melhor ou pior que a própria página já põe na linha ("+26% que em 2025"). A bolinha da legenda ("0 concluídas") não é selo: pintava "1 parada" de verde. */
export const selo = (el: HTMLElement): NumeroDaPagina['tom'] => { if (el.matches('.ruim, .pior')) return 'ruim'; if (el.matches('.bom, .melhor')) return 'bom'; const l = [...el.querySelectorAll<HTMLElement>('[class]')].filter((x) => !x.closest('.ld-aqui') && !x.matches('.ca-bola') && typeof x.className === 'string'), tem = (r: RegExp) => l.some((x) => r.test(x.className)); const r = tem(/(^|\s)(ruim|pior)(\s|$)/), b = tem(/(^|\s)(bom|melhor)(\s|$)/); return r && !b ? 'ruim' : b && !r ? 'bom' : '' }
const visivel = (e: HTMLElement) => e.offsetParent !== null || e.getClientRects().length > 0

/** O texto com número de letra maior, quando a página tem um número em destaque (maior que os do alto). */
function destaque(r: HTMLElement): { caixa: HTMLElement; b: HTMLElement } | null {
  let melhor: HTMLElement | null = null, tam = 27
  for (const b of r.querySelectorAll<HTMLElement>('b, strong')) {
    if (!/\d/.test(b.textContent ?? '') || limpa(b.textContent).length > 26 || b.closest('.ld-aqui') || (b.closest('button') && !b.closest('[class*=heroi]'))) continue
    const s = parseFloat(getComputedStyle(b).fontSize); if (s > tam && visivel(b)) { tam = s; melhor = b }
  }
  if (!melhor) return null
  let caixa = melhor.parentElement!
  while (caixa.parentElement && caixa.parentElement !== r && limpa(caixa.textContent) === limpa(melhor.textContent)) caixa = caixa.parentElement
  return { caixa, b: melhor }
}

/** Botão que é uma linha com número: o nome é o primeiro negrito; o valor, o último texto só com número. */
function linhaBotao(e: HTMLElement): { b: HTMLElement; v: HTMLElement } | null {
  if (e.closest('.ld-aqui, [role=tablist], svg')) return null
  const b = e.querySelector<HTMLElement>('b, strong'), fortes = [...e.querySelectorAll<HTMLElement>('b, strong, em, i')].filter((x) => x !== b && /^\D{0,4}\d[\d.,]*\s?(?:%|mil|mi|bi)?$/.test(limpa(x.textContent)))
  return !b || !fortes.length || /^\D{0,3}\d/.test(limpa(b.textContent)) ? null : { b, v: fortes.at(-1)! }
}
/** Número que não abre no toque (o principal da página e as linhas que são botão): também leva a cor (dono 24/12 11h34). */
export function numerosSemToque(r: HTMLElement): { v: HTMLElement; nome: string; valor: string; texto: string; secao: string; selo: NumeroDaPagina['tom'] }[] {
  const l: ReturnType<typeof numerosSemToque> = [], topo = destaque(r)
  if (topo && !topo.b.closest('[data-toca]')) l.push({ v: topo.b, nome: limpa(texto(topo.caixa).replace(limpa(topo.b.textContent), ' ')).slice(0, 160), valor: limpa(topo.b.textContent), texto: texto(topo.caixa), secao: '', selo: selo(topo.caixa) })
  r.querySelectorAll<HTMLElement>('button:not(.dp-cartao)').forEach((e) => { const x = linhaBotao(e); if (x && !(topo && e.contains(topo.b))) l.push({ v: x.v, nome: limpa(x.b.textContent), valor: limpa(x.v.textContent), texto: texto(e), secao: '', selo: selo(e) }) })
  return l
}

export function numerosDaPagina(r: HTMLElement): NumeroDaPagina[] {
  const l: NumeroDaPagina[] = [], vistos = new Set<string>(), usados = new Set<Element>()
  const por = (n: Omit<NumeroDaPagina, 'k'>) => {
    const valor = limpa(n.valor), nome = limpa(n.nome).replace(/[:·\s]+$/, '')
    if (!nome || (!n.leva && !/\d/.test(valor)) || valor.length > 26) return
    const k = `${nome.toLowerCase()}|${valor}`
    if (vistos.has(k)) return
    vistos.add(k); usados.add(n.el); l.push({ ...n, k, valor, nome: nome.charAt(0).toUpperCase() + nome.slice(1), detalhe: limpa(n.detalhe) })
  }
  const topo = destaque(r)
  if (topo) {
    const v = texto(topo.b), num = v.match(NUMERO)?.[0].trim() ?? v
    const pagina = topo.caixa.closest<HTMLElement>('.dp-pagina, .bloco, section') ?? r
    const titulo = limpa(pagina.querySelector('.dp-tit b, h2, h3')?.textContent)
    // o que está escrito em volta do número, na ordem da página
    const textos = [...topo.caixa.querySelectorAll<HTMLElement>('span, small, p, em')].filter((e) => !e.contains(topo.b) && !topo.b.contains(e) && ![...e.children].some((c) => /^(SPAN|SMALL|P|EM|DIV)$/.test(c.tagName))).map((e) => limpa(e.textContent)).filter((t) => t.length > 2)
    const palavras = limpa(v.replace(num, ''))
    const nome = palavras.length > 3 ? `${palavras.charAt(0).toUpperCase()}${palavras.slice(1)}` : textos[0] ?? titulo
    por({ el: topo.caixa, nome: nome || titulo, valor: palavras.length > 3 ? num : v, detalhe: textos.filter((t) => t !== nome).slice(0, 2).join(' · ').slice(0, 130), secao: titulo, tom: tomDe(topo.caixa), seta: '', leva: false })
  }
  const linha = (e: HTMLElement) => {
    const x = lerLinha(e), v = valorDe(e)
    // linha de tabela: o nome leva o título da coluna ("Pajuçara: horas"), senão o número fica sem sentido fora dela
    if (e.tagName === 'TR') { const k = [...e.children].findIndex((c, i) => i > 0 && /\d/.test(c.textContent ?? '')), cab = limpa(e.closest('table')?.querySelectorAll('thead th')[k]?.textContent); if (cab) x.nome = `${x.nome} · ${cab}` }
    // frase corrida com vários pedaços não é número: fica só na página inteira
    else if ((e.children.length > 1 && x.nome === limpa(e.textContent).slice(0, 160)) || (x.valor && x.nome.startsWith(x.valor))) return
    const doNome = [...e.querySelectorAll('*')].find((c) => c.children.length && limpa(c.textContent) === x.nome); if (doNome) x.nome = texto(doNome)
    por({ el: e, nome: x.nome, valor: x.valor, detalhe: x.detalhe || (/kpis|em-tres/.test(e.parentElement?.className ?? '') ? '' : x.secao), secao: x.secao, tom: tomDe(e), seta: v?.dataset.seta ?? '', leva: false })
  }
  r.querySelectorAll<HTMLElement>('[class*="-kpis"] > div, .cc-kpis > span, .em-tres > *').forEach(linha)
  // cartões que abrem outra tela
  r.querySelectorAll<HTMLElement>('.dp-cartao').forEach((e) => { const frase = e.querySelector<HTMLElement>('.dp-cartao-st'), st = limpa(frase?.textContent), num = st.match(NUMERO)?.[0]?.trim() || (st.length < 23 ? st.charAt(0).toUpperCase() + st.slice(1) : 'Ver'); por({ el: e, nome: limpa(e.querySelector('b')?.textContent), valor: num, detalhe: st, secao: limpa(e.closest('section')?.querySelector('h3')?.textContent), tom: (frase?.dataset.cor ?? '') as NumeroDaPagina['tom'], seta: '', leva: true }) })
  // linhas que são botão (Segurança, Emprego, Obras): o nome é o primeiro negrito; o valor, o último texto com número
  r.querySelectorAll<HTMLElement>('button:not(.dp-cartao)').forEach((e) => {
    const x = linhaBotao(e); if (!x) return
    por({ el: e, nome: limpa(x.b.textContent), valor: limpa(x.v.textContent), detalhe: limpa(e.querySelector('small')?.textContent), secao: '', tom: tomDe(e), seta: '', leva: false })
  })
  // página que já tem os números do alto não leva as linhas das tabelas para a cena: elas ficam na página inteira
  if (l.length >= 3) return l
  r.querySelectorAll<HTMLElement>('[data-toca]').forEach((e) => { if (!usados.has(e) && ![...usados].some((u) => u.contains(e) || e.contains(u)) && !e.closest('button') && !/rot|refer/.test(e.className)) linha(e) })
  return l.slice(0, 40)
}
