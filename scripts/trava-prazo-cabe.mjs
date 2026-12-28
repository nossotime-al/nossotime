/*
 * Trava do prazo grande no celular (dono 28/12: "Amanhã" e "Resolvido" cortados dos dois lados, "Corrija com trava").
 * O tamanho da letra era feito para número curto ("3") e valia também para palavra. Agora a palavra comprida diminui até caber.
 * Confere, com as contas do próprio código, em telas de 280 a 900 de largura e nos três lugares onde a palavra aparece
 * (o comando aberto, a linha da lista e o quadro de Demandas):
 *  1) toda palavra que o prazo pode mostrar (tempoDoItem) cabe na largura do lugar;
 *  2) o número curto do comando aberto continua grande.
 * Palavra nova no prazo: medir e pôr em LARGURA, senão a publicação para.
 */
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }
const orbita = ler('src/telas/fone/Orbita.tsx'), telas = ler('src/telas/fone/Telas.tsx')
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '')
const completaCss = semComentario(ler('src/telas/fone/completa.css')), orbitaCss = semComentario(ler('src/telas/fone/orbita.css'))

// largura de cada palavra na letra do app (Inter, a mais grossa), em vezes o tamanho da letra, medida no navegador
const LARGURA = { Hoje: 2.45, Amanhã: 3.86, prazo: 2.58, Sem: 2.1, Resolvido: 4.5, Rejeitado: 4.27, Cancelado: 4.9 }
const NUMERO = 0.65 // cada algarismo

// as palavras saem do código: palavra nova sem medida para a publicação
const corpo = /export function tempoDoItem[\s\S]*?\n\}\n/.exec(orbita)?.[0] ?? ''
const palavras = [...new Set([...corpo.matchAll(/'([A-ZÀ-Ú][^']*)'/g)].flatMap((m) => m[1].split(/\s+/)))]
exige(palavras.length >= 6, 'não achei as palavras do prazo em tempoDoItem (Orbita.tsx)')
for (const p of palavras) exige(LARGURA[p], `palavra nova no prazo, "${p}": meça a largura dela e ponha em LARGURA nesta trava`)

// a conta do código, rodada de verdade
const conta = /export const larguraDaPalavra = .*/.exec(orbita)?.[0]
let larguraDaPalavra = () => 0
try { larguraDaPalavra = new Function(stripTypeScriptTypes(conta).replace('export ', '') + '\nreturn larguraDaPalavra')() } catch { exige(false, 'sumiu a conta larguraDaPalavra (Orbita.tsx)') }
exige(/export const cabe = \(t: string\) => \(\{ '--l': larguraDaPalavra\(t\) \}\)/.test(orbita), 'cabe() não entrega mais a largura da palavra ao CSS')

const px = (v, tela) => v.endsWith('vw') ? parseFloat(v) * tela / 100 : parseFloat(v)
const LUGARES = [
  { nome: 'comando aberto', css: completaCss, letra: '.it-num-prazo b', caixa: '.detalhe[data-cmd] .it-num {', usa: /className=\{'it-num-prazo [^\n]*<b style=\{cabe\(num\)\}>\{num\}<\/b>/, largura: (t) => Math.min(t, 560) - 40 },
  { nome: 'linha da lista', css: orbitaCss, letra: '.orb-item-prazo b', caixa: '.orb-item-prazo {', usa: /<button style=\{cabe\(num \?\? t\.grande\)\} className=\{'orb-item' /, largura: (t) => Math.max(70, Math.min(t * 0.21, 88)) },
  { nome: 'quadro de Demandas', css: orbitaCss, letra: '.orb-quadro-prazo b', caixa: '.orb-quadro-prazo {', usa: /className=\{'orb-quadro-prazo [^\n]*<b style=\{cabe\(num\)\}>/, largura: (t) => t <= 330 ? t - 68 : (Math.min(t, 560) - 50) / 2 - 28 },
]
for (const l of LUGARES) {
  exige(l.usa.test(telas), `${l.nome}: a palavra do prazo não passa mais por cabe() (Telas.tsx)`)
  exige(l.css.split('\n').some((x) => x.includes(l.caixa) && x.includes('container-type:inline-size')), `${l.nome}: sumiu o container-type:inline-size, a letra não sabe a largura do lugar`)
  const regras = l.css.split('\n').filter((x) => x.includes(l.letra + ' {') && x.includes('font-size'))
  // vale a última regra do arquivo (mesma força, a de baixo ganha)
  const m = regras.length > 0 && /font-size:min\(clamp\(([\d.]+px), ([\d.]+vw), ([\d.]+px)\), calc\(100cqw \/ var\(--l, 1\)\)\)/.exec(regras.at(-1))
  if (!m) { exige(false, `${l.nome}: o tamanho da letra não diminui mais para a palavra caber`); continue }
  for (let tela = 280; tela <= 900; tela += 5) {
    const lugar = l.largura(tela), base = Math.max(px(m[1]), Math.min(px(m[2], tela), px(m[3])))
    const letra = (t) => Math.min(base, lugar / larguraDaPalavra(t))
    const corta = [...palavras, '128'].find((p) => letra(p) * (LARGURA[p] ?? NUMERO * p.length) > lugar)
    if (corta) { exige(false, `${l.nome}: "${corta}" não cabe na tela de ${tela}`); break }
    if (l.nome === 'comando aberto' && letra('3') < base) { exige(false, `${l.nome}: o número curto encolheu na tela de ${tela}`); break }
  }
}

if (falhas.length) { console.error('Trava do prazo grande no celular:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log(`Prazo no celular: ${palavras.length} palavras cabem inteiras nos ${LUGARES.length} lugares, de 280 a 900 de largura.`)
