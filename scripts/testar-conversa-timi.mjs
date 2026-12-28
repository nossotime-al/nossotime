/*
 * Dono 27/12 12h57 (foto): a tela do Timi não abriu, "undefined is not an object (evaluating 'e.linhas.length')". O banco não guarda lista
 * vazia: a resposta de um número só foi para o histórico e voltou sem o campo "linhas". Este teste pega as respostas de verdade do Timi,
 * tira o que o banco tira e abre a conversa com cada uma. Sem navegador, sem internet, sem banco. As travas também rodam.
 * Uso: node scripts/testar-conversa-timi.mjs
 */
import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'vite'
import { CASOS, responde } from './testar-gestao-timi.mjs'

/** O que o banco devolve: sem lista vazia, sem grupo vazio e sem campo sem valor. */
const doBanco = (v) => {
  if (!v || typeof v !== 'object') return v ?? undefined
  const l = Object.entries(v).map(([k, x]) => [k, doBanco(x)]).filter(([, x]) => x !== undefined)
  return l.length ? (Array.isArray(v) ? l.map(([, x]) => x) : Object.fromEntries(l)) : undefined
}
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), saida = join(raiz, 'node_modules/.conversa-timi')
const nada = () => undefined, guarda = { getItem: () => null, setItem: nada, removeItem: nada }
for (const [k, v] of Object.entries({ window: globalThis, location: { hash: '', pathname: '/', search: '?inst=exemplo', href: 'https://exemplo/', origin: 'https://exemplo', hostname: 'exemplo' }, localStorage: guarda, sessionStorage: guarda, addEventListener: nada, removeEventListener: nada, matchMedia: () => ({ matches: false, addEventListener: nada, removeEventListener: nada }),
  document: { documentElement: { dataset: {}, style: {} }, addEventListener: nada, removeEventListener: nada, querySelector: () => null } })) if (!(k in globalThis) || k.endsWith('Storage')) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
await build({ root: raiz, configFile: false, logLevel: 'error', define: { 'import.meta.env.DEV': 'false' },
  build: { ssr: join(raiz, 'scripts/conversa-timi-entrada.tsx'), outDir: saida, emptyOutDir: true, copyPublicDir: false, minify: false, rollupOptions: { output: { entryFileNames: 'conversa.mjs' } } } })
const { abrir, falaInteira } = await import(pathToFileURL(join(saida, 'conversa.mjs')).href)

const falhas = [], em = Date.now(); let quadros = 0, semLinhas = 0
const respostas = CASOS.map(([t, , , , d, antes]) => [t, responde(t, d, antes)]).filter(([, r]) => r?.texto)
for (const [t, r] of [...respostas, ['resposta com cartões vazios', { texto: 'Nada hoje.', itens: [] }]]) {
  const { assunto: _a, ...fala } = r, volta = doBanco({ id: 'f1', em, de: 'timi', ...fala })
  if (volta.quadro) { quadros++; if (!volta.quadro.linhas) semLinhas++ }
  // a tela aguenta sozinha, e a leitura do histórico devolve a lista
  for (const [caso, f] of [['direto do banco', volta], ['lida do histórico', falaInteira(volta)]]) {
    try { if (!abrir([{ id: 'f0', em, de: 'eu', texto: t }, f]).includes('data-fala="f1"')) throw new Error('a resposta não apareceu') } catch (e) { falhas.push(`"${t}" ${caso}: ${String(e.message).slice(0, 110)}`) }
  }
  if (volta.quadro && !Array.isArray(falaInteira(volta).quadro.linhas)) falhas.push(`"${t}": o histórico não devolveu a lista`)
}
if (!semLinhas) falhas.push('nenhuma resposta de exemplo tem a lista vazia: o teste não confere mais nada')
// dono 28/12 8h42 (foto): "Tire o chat daí". A tela inicial do Timi fica só com "O que eu sei fazer" e "Ver a conversa", com ou sem mensagem nova
for (const chat of [undefined, 0, 3]) for (const [caso, falas] of [['sem conversa', []], ['com conversa antiga', [{ id: 'f0', em: em - 864e5, de: 'eu', texto: 'Oi' }]]]) {
  const tela = abrir(falas, chat).split('class="tm-inicio')[1]?.split('</section>')[0] ?? '', botoes = [...tela.matchAll(/class="tm-sei"[^>]*>(.*?)<\/button>/g)].map((m) => m[1]).join(' | ')
  if (botoes !== ['O que eu sei fazer', ...(falas.length ? ['Ver a conversa'] : [])].join(' | ') || /chat/i.test(tela)) falhas.push(`tela inicial do Timi ${caso}, ${chat ?? 'nenhum'} no chat: apareceu "${botoes}"; o Chat não pode voltar para lá`)
}
rmSync(saida, { recursive: true, force: true })
for (const f of falhas) console.log('FALHOU ' + f)
console.log(`${quadros} respostas com número, ${semLinhas} sem linhas, ${falhas.length} falhas`)
process.exit(falhas.length ? 1 : 0)
