/*
 * Dono 24/12 (foto): "VAAR do FUNDEB: Este bloco não abriu agora". O banco não guarda lista vazia: se a cidade não falhou em
 * condição nenhuma, o campo some, e a tela que contava com ele quebrava. Este teste abre TODAS as páginas dos Dados públicos (sem
 * navegador, sem internet, sem banco) com dados de exemplo e, em cada uma, tira uma lista de cada vez. Nenhuma página pode quebrar.
 * Uso: node scripts/testar-telas-vazias.mjs
 */
import { readFileSync, rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { build } from 'vite'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const saida = join(raiz, 'node_modules/.telas-vazias')
// a leitura do banco vira uma leitura direta de globalThis.__ind (o resto da tela é o mesmo código do app)
const leituraDireta = {
  name: 'leitura-direta', enforce: 'pre',
  transform(c, id) {
    if (!/\/src\/.*\.tsx?$/.test(id)) return null
    const t = c.replace(/(function useNo<T>\(caminho: string\)[^{]*\{)[\s\S]*?\n\}/, '$1 return globalThis.__no(caminho) as T | null | undefined }')
      .replace(/(export function useIndicador<T>\(fonte: string\)[^{]*\{)[\s\S]*?\n\}/, '$1 return globalThis.__no(`indicadores/${fonte}`) as T | null | undefined }')
      // fora do navegador o React pede a leitura do servidor: é a mesma leitura
      .replace(/import \{([^}]*)\buseSyncExternalStore\b,?([^}]*)\} from 'react'/, "import {$1$2} from 'react'; const useSyncExternalStore = <T,>(_: unknown, ler: () => T, _s?: unknown): T => ler()")
    if (id.endsWith('/DadosTela.tsx')) return `${t}\nexport const FONTES_DO_TESTE = FONTES`
    return t === c ? null : t
  },
}
globalThis.__no = (caminho) => { const m = String(caminho).match(/\/?indicadores\/([^/]+)$/); return m ? globalThis.__ind[m[1]] ?? null : null }
const guarda = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), key: () => null, get length() { return m.size } } }
const nada = () => undefined
const local = { hash: '#dados', pathname: '/', search: '?inst=exemplo', href: 'https://exemplo/', origin: 'https://exemplo', hostname: 'exemplo' }
const doc = { documentElement: { dataset: {}, style: {}, classList: { add: nada, remove: nada, toggle: nada } }, addEventListener: nada, removeEventListener: nada, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute: nada, append: nada, appendChild: nada }), head: { append: nada, appendChild: nada }, body: { classList: { add: nada, remove: nada, toggle: nada }, dataset: {} }, visibilityState: 'visible', cookie: '' }
for (const [k, v] of Object.entries({ window: globalThis, self: globalThis, document: doc, location: local, localStorage: guarda(), sessionStorage: guarda(), innerWidth: 1366, innerHeight: 800, addEventListener: nada, removeEventListener: nada, matchMedia: () => ({ matches: false, addEventListener: nada, removeEventListener: nada, addListener: nada }), requestAnimationFrame: nada, history: { replaceState: nada, pushState: nada } }))
  Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })

await build({ root: raiz, configFile: false, logLevel: 'error', plugins: [leituraDireta], define: { 'import.meta.env.DEV': 'false' },
  build: { ssr: join(raiz, 'scripts/telas-vazias-entrada.tsx'), outDir: saida, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'telas.mjs' } } } })
const { abrir, paginas, vePara, fontes } = await import(pathToFileURL(join(saida, 'telas.mjs')).href)

/** Caminhos de todas as listas, com * no lugar do índice: "cidades_que_nao_recebem.*.falhou" */
function listas(v, c = '', out = new Set()) {
  if (Array.isArray(v)) { if (c) out.add(c); v.forEach((x) => listas(x, `${c}.*`, out)) }
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) listas(x, c ? `${c}.${k}` : k, out)
  return out
}
function sem(v, partes) {
  if (!v || typeof v !== 'object') return v
  const [p, ...resto] = partes
  if (p === '*') return Array.isArray(v) ? v.map((x) => sem(x, resto)) : v
  if (!(p in v)) return v
  const o = { ...v }
  if (resto.length) o[p] = sem(v[p], resto); else delete o[p]
  // grupo que ficou sem nada também some no banco
  if (o[p] && typeof o[p] === 'object' && !Object.keys(o[p]).length) delete o[p]
  return o
}

const exemplos = JSON.parse(readFileSync(join(raiz, 'scripts/telas-vazias-exemplos.json'), 'utf8'))
const erroDe = console.error; console.error = nada
// que fontes cada página lê: a mesma lista do botão Atualizar
const QUADROS = new Function(readFileSync(join(raiz, 'functions/coleta.js'), 'utf8').match(/\nconst QUADROS = \{[\s\S]*?\}\n/)[0] + 'return QUADROS')()
const fontesDe = (p) => { const [pg, cartao] = p.split('/'); return cartao && QUADROS[pg].includes(cartao) ? [cartao] : QUADROS[pg] ?? [] }
const falhas = new Map(); let abertas = 0, comDado = 0
for (const [lugar, ind] of Object.entries(exemplos)) for (const [pagina, fontes] of paginas.map((p) => [p, fontesDe(p)])) {
  const tenta = (dados, caso) => {
    globalThis.__ind = dados; abertas++
    try { abrir(pagina) } catch (e) { falhas.set(`${pagina} sem ${caso}: ${String(e.message).slice(0, 110)}`, lugar) }
  }
  if (fontes.some((f) => ind[f])) comDado++
  tenta(ind, 'nada tirado'); tenta({}, 'dado nenhum')
  for (const f of fontes) if (ind[f]) {
    for (const c of listas(ind[f])) tenta({ ...ind, [f]: sem(ind[f], c.split('.')) }, `${f}.${c}`)
  }
}
// dono 27/12: entrando numa secretaria, só os assuntos dela. Abre a lista e as páginas de cada pasta, como a pasta vê
const SAUDE = 'Gastos da saúde informados ao SIOPS', EDUC = 'Mínimo da educação aplicado (25%)', GERAL = 'Previdência própria em dia (CRP)'
const it = (codigo, nome, area) => ({ codigo, nome, oficial: nome, area, grupo: 'Teste', situacao: 'pendente', validade: null })
const cauc = { coletado_em: 1, data_pesquisa: '2026-12-24', pendentes: 3, itens: [it('3.2.4', SAUDE, 'saude'), it('5.1', EDUC, 'educacao'), it('4.2', GERAL, null)] }
for (const area of ['org:comunicacao', ...new Set(fontes.flatMap((f) => f.areas ?? []))]) for (const [lugar, ind] of Object.entries(exemplos)) {
  globalThis.__ind = { ...ind, cauc }
  const nota = (ok, t) => { if (!ok) falhas.set(`${area}: ${t}`, lugar) }
  try {
    const l = abrir('', area)
    for (const f of fontes) if (!f.breve && f.id !== 'metas') {
      const ve = vePara(f, area)
      nota(l.includes(`<b>${f.nome.replace(/&/g, '&amp;')}</b>`) === ve, `a lista ${ve ? 'esconde' : 'mostra'} "${f.nome}"`)
      const h = abrir(f.id, area)
      if (!ve && !(f.id === 'ibge' && area === 'educacao')) nota(h === l, `"${f.nome}" abre pelo endereço`)
    }
    if (['saude', 'educacao'].includes(area)) { const h = abrir('cauc', area); nota(h.includes(area === 'saude' ? SAUDE : EDUC) && !h.includes(area === 'saude' ? EDUC : SAUDE) && !h.includes(GERAL), 'o CAUC mostra requisito de outra pasta') }
  } catch (e) { nota(false, `não abriu: ${String(e.message).slice(0, 110)}`) }
}
globalThis.__ind = { cauc }; if (![SAUDE, EDUC, GERAL].every((x) => abrir('cauc').includes(x))) falhas.set('o topo não vê o CAUC inteiro', 'topo')
console.error = erroDe
// fonte nova precisa de um exemplo, senão a página dela não é conferida
for (const f of new Set(Object.values(QUADROS).flat())) if (!Object.values(exemplos).some((e) => e[f])) falhas.set(`fonte ${f}: falta um exemplo (inventado, com 1 ou 2 itens em cada lista) em scripts/telas-vazias-exemplos.json`, 'exemplo')
rmSync(saida, { recursive: true, force: true })
for (const [f, l] of falhas) console.log(`FALHOU ${f} (${l})`)
console.log(`${paginas.length} páginas, ${comDado} com exemplo, ${abertas} aberturas, ${falhas.size} falhas`)
if (falhas.size || comDado < 150) { console.log('Uma página de dados quebra quando a lista vem vazia (use "?? []" ou "?.") ou uma fonte nova está sem exemplo'); process.exit(1) }
console.log('ok    Todas as páginas dos Dados públicos abrem com lista vazia')
process.exit(0)
