import type { AcaoTimi, ComandoMontado } from '../dados'
import { ehOfensa, semOfensa, temOfensa } from './calma'
import { base, lerData, lerPessoas, palavras, type Trecho } from './ler'
import { entender, gente, type Contexto, type Entendido } from './regras'

/*
 * O Timi aprende PEDIDOS (dono 29/12 10h44, "Faça"). O apoio entendeu um jeito de pedir que as regras não conheciam e a pessoa confirmou: o jeito
 * fica guardado no servidor, para todos do mesmo cliente (functions/timi-jeitos.js), e da próxima vez as regras fazem sozinhas, sem gasto.
 *  - Guarda só o molde: "da um gas n@ {c}" = cobrar. Nome de gente, de cartão, o assunto e o dia saem antes; sobrou nome ou número, não guarda.
 *  - Só aprende o que as regras, com o molde, fariam IGUAL ao que a pessoa confirmou. Usar o molde também só abre o formulário: quem confirma é ela.
 */
export type JeitoNovo = { /** a frase sem os nomes: {p} pessoa, {c} cartão, {t} o assunto ou o texto */ de: string; /** o que ela pede: uma das chaves de FAZ */ faz: string }
type Partes = { p: string; c: string; t: string; d: string }
/** O pedido escrito como as regras já entendem. */
const FAZ: Record<string, (x: Partes) => string> = {
  simples: (x) => `${x.p}, ${x.t} ${x.d}`, reuniao: (x) => `marca uma reunião com ${x.p} ${x.d}${x.t ? ` sobre ${x.t}` : ''}`, lembrete: (x) => `me lembra de ${x.t} ${x.d}`,
  cobrar: (x) => `cobra ${x.c}`, concluir: (x) => `conclui ${x.c}`, encerrar: (x) => `encerra ${x.c}`, reabrir: (x) => `reabre ${x.c}`, ciencia: (x) => `dá ciência em ${x.c}`,
  aprovar_prazo: (x) => `aprova o prazo de ${x.c}`, negar_prazo: (x) => `nega o prazo de ${x.c}`, prazo: (x) => `muda o prazo de ${x.c} para ${x.d}`, passar: (x) => `passa ${x.c} para ${x.p}`,
  apoio: (x) => `pede apoio a ${x.p} em ${x.c}`, reuniao_aceitar: (x) => `confirma a reunião de ${x.c}`, reuniao_recusar: (x) => `recusa a reunião de ${x.c}`, reuniao_cancelar: (x) => `cancela a reunião de ${x.c}`,
  comentar: (x) => `comenta em ${x.c} que ${x.t}`, mensagem: (x) => `manda mensagem para ${x.p}: ${x.t}`,
}
const CRIA = ['simples', 'reuniao', 'lembrete'], /** onde a pessoa dita muda o pedido; nos outros ela só foi citada */ COM_PESSOA = [...CRIA, 'passar', 'apoio', 'mensagem']
type Pronto = ComandoMontado | AcaoTimi
const chaveDo = (j: Pronto) => (j.formato === 'acao' ? j.acao : j.formato)

/** A frase sem pontuação, sem as pessoas e sem o dia. */
function limpar(dito: string, c: Contexto) {
  // "Timi, ..." é só chamar: com ou sem o nome dele é o mesmo jeito
  const t = dito.normalize('NFC').replace(/[,.;:!?"“”]+(?=\s|$)|["“”]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:oi|ei|ô|ow) )?timi /i, '').replace(/ timi$/i, ''), d = lerData(t, c.agora ?? Date.now(), 18, true), p = lerPessoas(t, gente(c), d.trechos)
  if (d.confuso || p.duvida || p.achadas.length > 1) return null
  const quem = p.achadas[0], corta = (l: Trecho[]) => l.map(([a, b]) => t.slice(a, b)).join(' ')
  // o nome vira {p} no lugar dele; o dia sai, com o "até" que veio junto
  const letras = [...t.split('')]; for (const [a, b] of d.trechos) for (let k = a; k < b; k++) letras[k] = ' '
  if (quem) for (let k = quem.trecho[0]; k < quem.trecho[1]; k++) letras[k] = k === quem.trecho[0] ? '\u0002' : '\u0003'
  const s = letras.join('').replace(/\u0003/g, '').replace(/\u0002/g, '{p}').replace(/\s+/g, ' ').trim().replace(/ (?:até|ate|para|pra|em|no|na)$/i, '')
  return { s, p: quem ? quem.m.nome : '', id: quem?.m.id ?? '', d: corta(d.trechos), temData: d.temDia || d.temHora }
}
/** "no", "na" antes do nome trocam com o gênero do cartão; "o", "a" somem. */
const moldar = (s: string) => base(s).replace(/\b([nd])[oa]s? (?=\{)/g, '$1@ ').replace(/\b(?:pro|pra|para o|para a|ao) (?=\{)/g, 'para ').replace(/\b[oa]s? (?=\{)/g, '').replace(/\s+/g, ' ').trim()
/** A frase que o servidor compara com os jeitos guardados. '' = não dá para comparar. */
export const moldeDe = (dito: string, c: Contexto): string => { const x = limpar(dito, c); return x && x.s.length < 200 ? moldar(x.s) : '' }

/** Onde o assunto está escrito na frase, em volta de tudo o que é dele. */
function onde(s: string, assunto: string, inteiro: boolean): [number, number] | null {
  const b = base(s)
  if (inteiro) { const a = base(assunto).replace(/[,.;:!?"]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim(), k = a.length > 2 ? ` ${b} `.indexOf(` ${a} `) : -1; return k < 0 ? null : [k, k + a.length] }
  const suas = new Set(palavras(assunto)), l = [...b.matchAll(/[a-z0-9]+/g)].filter((m) => suas.has(m[0]) && m[0].length > 3); if (!l.length) return null
  return [l[0].index!, l.at(-1)!.index! + l.at(-1)![0].length]
}
const COMUM = /^(?:o|a|os|as|um|uma|de|da|do|e|em|no|na|para|que|com|me|se|ai|la|n@|d@|\{[pct]\})$/
/** Sobrou só palavra de pedir? Nome, número, ofensa ou frase comprida demais não vira jeito. */
function serve(molde: string, original: string, c: Contexto): boolean {
  const l = molde.split(' '), soltas = l.filter((w) => !/^\{/.test(w)), nomes = new Set(gente(c).flatMap((m) => base(m.nome).split(' ')).filter((w) => w.length > 2))
  if (molde.length > 120 || soltas.length > 9 || soltas.filter((w) => !COMUM.test(w)).length < 1 || soltas.length < 2 || !/\{[pct]\}/.test(molde) || /\} \{/.test(molde)) return false
  if (soltas.some((w) => /[^a-z@'-]/.test(w) || nomes.has(w))) return false
  // letra maiúscula no meio da frase é nome de alguma coisa
  if (original.split(/\s+/).slice(1).some((w) => /^\p{Lu}\p{L}/u.test(w))) return false
  const fala = soltas.join(' '); return !temOfensa(fala) && !ehOfensa(fala)
}
const iguais = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))
const nada = (t: string) => base(t).replace(/[^a-z0-9]+/g, ' ').trim()

/** O molde do que a pessoa acabou de confirmar, ou null se não dá para aprender com segurança. */
export function jeitoDe(dito: string, j: Pronto, c: Contexto): JeitoNovo | null {
  const faz = chaveDo(j); if (!Object.hasOwn(FAZ, faz) || semOfensa(dito).ofendeu) return null
  const x = limpar(dito, c); if (!x || (COM_PESSOA.includes(faz) && !iguais(j.pessoas, x.id ? [x.id] : []))) return null
  let s = x.s
  if (CRIA.includes(faz) || faz === 'mensagem') {
    const assunto = faz === 'mensagem' ? (j as AcaoTimi).descricao : j.titulo, k = onde(s, assunto, true)
    if (k) s = `${s.slice(0, k[0])}{t}${s.slice(k[1])}`; else if (faz !== 'reuniao' || / (?:sobre|acerca|falar|tratar|ver) /i.test(s)) return null // o assunto ficou na frase: valeria só para ele
  } else {
    const alvo = j.formato === 'acao' && j.itens.length === 1 ? c.vida.itens.find((i) => i.id === j.itens[0])?.titulo ?? c.vida.reunioes.find((i) => i.id === j.itens[0])?.assunto : undefined, k = alvo && onde(s, alvo, false); if (!k) return null
    s = `${s.slice(0, k[0])}{c}${s.slice(k[1])}`
    if (faz === 'comentar') { const q = onde(s, (j as AcaoTimi).descricao, true); if (!q) return null; s = `${s.slice(0, q[0])}{t}${s.slice(q[1])}` }
  }
  const novo = { de: moldar(s), faz }; if (!serve(novo.de, s, c)) return null
  const r = usarJeito(dito, [novo], c)?.r.j as Pronto | undefined
  // a prova: com o molde, as regras fazem o mesmo que a pessoa confirmou
  if (!r || chaveDo(r) !== faz || (COM_PESSOA.includes(faz) && !iguais(r.pessoas, j.pessoas)) || (r.formato === 'acao' && j.formato === 'acao' && !iguais(r.itens, j.itens))) return null
  if (x.temData && Math.abs((r.prazo || 0) - (j.prazo || 0)) > 60e3 && faz !== 'lembrete') return null
  return CRIA.includes(faz) && faz !== 'reuniao' && !nada(r.titulo).startsWith(nada(j.titulo)) ? null : novo
}

/** O servidor mandou os jeitos que parecem com a frase: o primeiro que as regras montam inteiro. */
export function usarJeito(dito: string, jeitos: JeitoNovo[], c: Contexto): { r: Entendido; jeito: JeitoNovo } | null {
  const x = limpar(dito, c); if (!x) return null
  for (const jeito of jeitos) {
    if (!Object.hasOwn(FAZ, jeito.faz) || !/\{[pct]\}/.test(jeito.de)) continue
    const nomes: string[] = [], re = jeito.de.split(/(\{[pct]\})/).map((w) => {
      const v = /^\{([pct])\}$/.exec(w)?.[1]; if (v === 'p') return '\\{p\\}'
      if (v) { nomes.push(v); return '(.+?)' }
      return w.replace(/[^a-z@' -]/g, '').replace(/([nd])@ $/, '$1[oa]s? ').replace(/para $/, '(?:para|pra|pro|ao)(?: [oa]s?)? ').replace(/(^| )$/, '$1(?:[oa]s? )?')
    }).join('')
    const b = base(x.s), m = new RegExp(`^${re}$`).exec(b); if (!m) continue
    const v: Record<string, string> = {}; let de = 0
    nomes.forEach((n, k) => { const i = b.indexOf(m[k + 1], de); v[n] = x.s.slice(i, i + m[k + 1].length); de = i + m[k + 1].length })
    if (Object.values(v).some((t) => t.includes('{p}'))) continue
    const r = entender(FAZ[jeito.faz]({ p: x.p, c: v.c ?? '', t: v.t ?? '', d: x.d }).replace(/\s+/g, ' ').trim(), { ...c, sozinho: true, pendente: undefined })
    if (!r || r.pendente || r.j.formato === 'resposta' || chaveDo(r.j) !== jeito.faz || (r.j.formato === 'acao' && r.j.acao !== 'mensagem' && r.j.itens.length !== 1)) continue
    if (r.j.formato !== 'acao' && 'pergunta' in r.j && r.j.pergunta) continue
    return { r, jeito }
  }
  return null
}
