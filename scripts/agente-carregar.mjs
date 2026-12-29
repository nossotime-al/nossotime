// Abre o agente de regras (TypeScript) no Node, com o banco trocado por peças vazias. Usado pelas travas e por scripts/testar-agente.mjs.
import { existsSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const VAZIO = 'data:text/javascript,' + encodeURIComponent('const f = () => undefined; export const get = f, ref = f, set = f, update = f, onValue = f, db = {}, auth = {}, caminho = f, no = f, limpo = f, INST = "", ORG = "o1", ' + ['getAuth', 'signOut', 'signInWithCustomToken', 'remove', 'push', 'uploadBytes', 'serverTimestamp', 'getDownloadURL', 'deleteObject', 'app', 'storage', 'funcoes', 'nuvem', 'httpsCallable', 'getFunctions', 'uploadBytesResumable', 'query', 'orderByChild', 'onDisconnect', 'onChildAdded', 'noInst', 'increment', 'equalTo', 'onIdTokenChanged'].map((n) => n + ' = f').join())
const h = registerHooks({
  resolve(e, c, n) {
    if (e.startsWith('firebase') || e === './firebase' || e === '../firebase') return { url: VAZIO, shortCircuit: true }
    if (/^\.\.?\//.test(e) && c.parentURL?.startsWith('file:') && c.parentURL.includes('/src/')) { const u = new URL(e + '.ts', c.parentURL); if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true } }
    return n(e, c)
  },
  load(u, c, n) { return u.startsWith('file:') && u.endsWith('.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(u), 'utf8')) } : n(u, c) },
})
export const { entender, ajustarFicha, naoEntendi, sobreQuem, voltaAoAssunto } = await import(new URL('../src/lib/agente/regras.ts', import.meta.url))
export const { doManual, MANUAL } = await import(new URL('../src/lib/agente/manual.ts', import.meta.url))
export const calma = await import(new URL('../src/lib/agente/calma.ts', import.meta.url))
export const senha = await import(new URL('../src/lib/agente/senha.ts', import.meta.url))
export const modelo = await import(new URL('../src/lib/modelo.ts', import.meta.url))
export const acoes = await import(new URL('../src/lib/acoesTimi.ts', import.meta.url))
export const gestao = await import(new URL('../src/lib/agente/dados.ts', import.meta.url))
export const detalhes = await import(new URL('../src/lib/agente/detalhes.ts', import.meta.url))
export const paginasDoTimi = await import(new URL('../src/lib/agente/fontesDaPagina.ts', import.meta.url))
export const rotulos = await import(new URL('../src/lib/agente/rotulos.ts', import.meta.url))
export const assessor = await import(new URL('../src/lib/assessorTimi.ts', import.meta.url))
export const memoria = await import(new URL('../src/lib/agente/memoria.ts', import.meta.url))
export const notificacoes = await import(new URL('../src/lib/notificacoes.ts', import.meta.url))
export const dadosApp = await import(new URL('../src/lib/dados.ts', import.meta.url))
export const apoio = await import(new URL('../src/lib/agente/apoio.ts', import.meta.url))
export const jeitoNovo = await import(new URL('../src/lib/agente/jeitoNovo.ts', import.meta.url))
export const cidades = await import(new URL('../src/lib/agente/cidades.ts', import.meta.url))
export const timi = await import(new URL('../src/lib/timi.ts', import.meta.url))
export const ajuda = await import(new URL('../src/lib/ajuda.ts', import.meta.url))
h.deregister()
