import type { Auth } from 'firebase/auth'
import { push, ref, serverTimestamp, set, type Database } from 'firebase/database'

/* Sentinela (11/12, pedido do dono: "o erro nem chega no usuário").
   Fica dentro do app, no aparelho de cada pessoa. Todo erro que acontece (tela que quebra, bloco que não abre,
   falha de carregamento, permissão negada) é anotado na hora em erros_apps/{dia}, sem nome nem e-mail de ninguém:
   só o app, a tela, a secretaria (id), a versão e a mensagem. O robô do servidor (functions/vigiaErros) avisa o dono
   no celular. Nunca mostra nada na tela e nunca atrapalha o app: qualquer falha da própria sentinela é ignorada. */

type Ctx = { app: string; db: Database; auth: Auth; org?: () => string }
let ctx: Ctx | null = null
const vistos = new Set<string>()
let enviados = 0
const LIMITE = 15 // por sessão, para um erro em laço não encher o banco

const corta = (t: unknown, n: number) => String(t ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]').replace(/\s+/g, ' ').trim().slice(0, n)
const aparelho = () => { const u = navigator.userAgent; return /iPhone|iPad|iPod/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : 'Computador' }
const versao = () => (document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? '').replace(/^.*\//, '').slice(0, 40)
const dia = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Anota um erro. tipo: js | promessa | tela | bloco | carga | permissao */
export function relatar(tipo: string, erro: unknown, onde = '') {
  try {
    if (!ctx || import.meta.env.DEV || new URLSearchParams(location.search).has('demo')) return
    if (!ctx.auth.currentUser || enviados >= LIMITE) return
    const msg = corta(erro instanceof Error ? erro.message : (erro as { message?: unknown })?.message ?? erro, 300)
    if (!msg) return
    const tela = corta(onde || location.hash || location.pathname, 80)
    const chave = `${tipo}|${tela}|${msg}`
    if (vistos.has(chave)) return
    vistos.add(chave)
    enviados++
    const pilha = corta(erro instanceof Error ? (erro.stack ?? '').split('\n').slice(0, 4).join(' | ') : '', 600)
    const r = push(ref(ctx.db, `erros_apps/${dia()}`))
    void set(r, {
      app: ctx.app, tipo: corta(tipo, 12), em: serverTimestamp(), msg, tela, pilha,
      org: corta(ctx.org?.() ?? '', 60), versao: versao(), aparelho: aparelho(),
    }).catch(() => undefined)
  } catch { /* a sentinela nunca derruba o app */ }
}

/** Liga a sentinela: chame uma vez no main.tsx, antes de desenhar o app. */
export function ligarSentinela(c: Ctx) {
  ctx = c
  addEventListener('error', (e) => {
    // arquivo (imagem, script) que não carregou chega aqui sem e.error
    if (e.error || e.message) relatar('js', e.error ?? e.message)
  })
  addEventListener('unhandledrejection', (e) => {
    const m = String((e.reason as { message?: unknown })?.message ?? e.reason ?? '')
    relatar(/permission[_ ]denied/i.test(m) ? 'permissao' : 'promessa', e.reason)
  })
  addEventListener('vite:preloadError', (e) => relatar('carga', (e as Event & { payload?: unknown }).payload ?? 'arquivo da versão nova não carregou'))
  // Dono 11/12: "tudo, sem exceção". Além do que já era anotado, a sentinela pega também:
  // arquivo da página que não carregou (imagem, script, estilo), o que a trava de segurança do site bloqueou
  // e todo erro que o próprio app escreve no console.
  addEventListener('error', (e) => {
    const t = e.target as (HTMLElement & { src?: string; href?: string }) | null
    if (t && t !== (window as unknown) && t.tagName) relatar('carga', `não carregou: ${t.tagName.toLowerCase()} ${String(t.src || t.href || '').replace(/[?#].*$/, '')}`)
  }, true)
  addEventListener('securitypolicyviolation', (e) => relatar('bloqueio', `${e.violatedDirective} bloqueou ${e.blockedURI || 'código da página'}`))
  const original = console.error.bind(console)
  console.error = (...a: unknown[]) => {
    original(...a)
    relatar('console', a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x) } catch { return String(x) } })())).join(' '))
  }
}
