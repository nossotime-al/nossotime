/*
 * Entrada do dono como outra pessoa (pedido do dono, 13/12). O Time ADM abre este app numa aba nova já entrando
 * como a pessoa escolhida; a entrada carrega a marca "espelho" (quem entrou, até quando). Aqui:
 *  - emEspelho()/useEspelho(): se esta aba está numa entrada dessas (a faixa no alto mostra isso o tempo todo);
 *  - semEfeitoNoEspelho(): o que o app faz sozinho em nome da pessoa (online, avisos no celular, "visualizei",
 *    lido) fica desligado, para a pessoa de verdade não ver nada mudar só porque o dono olhou;
 *  - conferirPinDoDono(): a senha de 6 dígitos pedida aqui dentro é a do DONO, conferida no servidor;
 *  - sairDoEspelho(): grava a saída no registro, sai desta aba e volta ao Time ADM. Sai sozinho no fim do prazo.
 */
import { useSyncExternalStore } from 'react'
import { onIdTokenChanged, signOut } from 'firebase/auth'
import { auth } from './firebase'
import { ABA_ESPELHO, esquecerAbaEspelho } from './espelhoAba'

export type Espelho = { por: string; id: string; ate: number; app: 'nt' | 'op'; org: string; nome: string; /** pacotão 21/12: o Time ADM entrou no cliente (vê tudo como o chefe) */ adm?: boolean; inst?: string }
type Estado = { carregando: boolean; espelho: Espelho | null; terminou: boolean }

const URL_ENTRAR_COMO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/entrarComo'
const VOLTA = 'https://timeadm.site/'

let estado: Estado = { carregando: ABA_ESPELHO, espelho: null, terminou: false }
const ouvintes = new Set<() => void>()
const mudar = (e: Partial<Estado>) => { estado = { ...estado, ...e }; ouvintes.forEach((o) => o()) }
let relogio: ReturnType<typeof setTimeout> | undefined

function lerMarca(x: unknown): Espelho | null {
  const e = x as Espelho | undefined
  return e && typeof e === 'object' && typeof e.por === 'string' && typeof e.id === 'string' && Number(e.ate) > 0 ? { ...e, ate: Number(e.ate) } : null
}

onIdTokenChanged(auth, async (u) => {
  if (!u) {
    clearTimeout(relogio)
    if (estado.espelho || ABA_ESPELHO) mudar({ carregando: false, espelho: null, terminou: ABA_ESPELHO })
    return
  }
  let e: Espelho | null = null
  try { e = lerMarca((await u.getIdTokenResult()).claims.espelho) } catch { /* */ }
  clearTimeout(relogio)
  if (e && e.ate <= Date.now()) { void sairDoEspelho('prazo'); return }
  if (e) relogio = setTimeout(() => void sairDoEspelho('prazo'), Math.min(e.ate - Date.now(), 2 ** 31 - 1))
  // aba marcada mas a entrada é de outra pessoa (o dono entrou de novo com a própria conta aqui): não é espelho
  if (!e && ABA_ESPELHO) esquecerAbaEspelho()
  mudar({ carregando: false, espelho: e, terminou: false })
})
// voltou a olhar a aba depois do prazo (o relógio do navegador para em aba escondida)
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (estado.espelho && estado.espelho.ate <= Date.now()) void sairDoEspelho('prazo') })

/** Pacotão (dono 21/12): o Time ADM entrou neste cliente pelo clique (marca "espelho" com adm). Só assim a conta do
 *  dono tem a visão de ADM; logada direto no app, ela é um usuário como qualquer outro (só onde tem cadastro). */
export const marcaVisitaAdm = (claims: Record<string, unknown> | undefined, inst: string, org: string) => {
  const e = lerMarca(claims?.espelho)
  return Boolean(e && e.adm === true && e.app === 'nt' && e.org === org && (!e.inst || e.inst === inst) && e.ate > Date.now())
}
/** A aba está (ou está entrando) numa entrada do dono como outra pessoa. */
export const emEspelho = () => Boolean(estado.espelho) || (ABA_ESPELHO && estado.carregando)
export const lerEspelho = () => estado
export function useEspelho(): Estado {
  return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, () => estado)
}

/** Roda f só fora da entrada como outra pessoa (efeitos que o app faz sozinho em nome dela). */
export function semEfeitoNoEspelho<T>(f: () => T): T | undefined {
  return emEspelho() ? undefined : f()
}

async function chamar(corpo: object) {
  const id = await auth.currentUser?.getIdToken()
  const r = await fetch(URL_ENTRAR_COMO, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: 'Bearer ' + id } : {}) }, body: JSON.stringify(corpo) })
  const j = (await r.json().catch(() => ({}))) as { erro?: string }
  if (!r.ok) throw new Error(j.erro || 'Não deu agora. Tente de novo em instantes.')
  return j
}

/** Senha de 6 dígitos pedida dentro da entrada: é a do dono, conferida no servidor. Lança erro com a frase. */
export async function conferirPinDoDono(pin: string) { await chamar({ acao: 'pin', pin }) }

let saindo = false
/** Fecha a entrada: grava a saída, sai desta aba e volta ao Time ADM (ou fecha a aba). */
export async function sairDoEspelho(motivo: 'botao' | 'prazo' = 'botao') {
  if (saindo) return
  saindo = true
  clearTimeout(relogio)
  try { if (motivo === 'botao') await chamar({ acao: 'sair' }) } catch { /* o registro fecha pelo prazo */ }
  try { await signOut(auth) } catch { /* */ }
  esquecerAbaEspelho()
  mudar({ espelho: null, carregando: false, terminou: true })
  if (motivo === 'botao') { window.close(); setTimeout(() => location.replace(VOLTA), 250) }
}

/** Volta ao Time ADM a partir da faixa de "entrada terminou". */
export function voltarAoTimeAdm() { esquecerAbaEspelho(); window.close(); setTimeout(() => location.replace(VOLTA), 250) }
