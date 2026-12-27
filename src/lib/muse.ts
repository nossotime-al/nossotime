/*
 * Nosso Time dentro do Muse da Meta (dono 26/12). O servidor é functions/muse.js.
 *  - #ligar-muse?...        o Muse mandou a pessoa aqui para autorizar. O pedido espera na sessão enquanto ela entra com o login de sempre.
 *  - #preparar/comando?...  link que o Muse entrega: abre o formulário preenchido. Quem envia é a pessoa.
 *  - #muse                  ver se está ligado e desligar.
 */
import config from '../firebase.config.json'
import { auth } from './firebase'
import { paraCampo } from './modelo'

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu')
const SERVIDOR = LOCAL ? 'http://127.0.0.1:8099' : `https://conectormuse-${config.messagingSenderId}.us-central1.run.app`
const PEDIDO = 'muse_pedido'
export const VOLTAS_MUSE = ['https://agent.meta.ai', 'https://muse.ai']

const guardar = (k: string, v: string) => { try { sessionStorage.setItem(k, v) } catch { /* sem sessão: a pessoa toca em Conectar de novo no Muse */ } }
const trocarEndereco = (h: string) => history.replaceState(null, '', location.pathname + location.search + h)

/** Chamado antes de o app abrir (src/main.tsx): lê o endereço que veio do Muse. */
export function chegouDoMuse() {
  const [rota, q] = [location.hash.split('?')[0], new URLSearchParams(location.hash.split('?')[1] ?? '')]
  if (rota === '#ligar-muse') { guardar(PEDIDO, JSON.stringify(Object.fromEntries(q))); trocarEndereco('#muse') }
  if (rota !== '#preparar/comando' && rota !== '#preparar/reuniao') return
  const t = (k: string, n: number) => (q.get(k) ?? '').slice(0, n), n = Number(q.get('quando')), hora = n > Date.now() - 864e5 && n < Date.now() + 5 * 365 * 864e5 ? n : 0
  if (rota === '#preparar/reuniao') {
    guardar('pre_reuniao', JSON.stringify({ assunto: t('titulo', 80), pauta: t('descricao', 1000), quando: hora, local: t('local', 160), participantes: [] }))
    trocarEndereco('#reunioes')
  } else {
    guardar('pre_item', JSON.stringify({ titulo: t('titulo', 80), descricao: t('descricao', 1000), ...(hora ? { prazo: paraCampo(hora) } : {}) }))
    trocarEndereco('#novo')
  }
}

export function pedidoDoMuse(): Record<string, string> | null {
  try { return JSON.parse(sessionStorage.getItem(PEDIDO) || 'null') as Record<string, string> | null } catch { return null }
}
export const esquecerPedido = () => { try { sessionStorage.removeItem(PEDIDO) } catch { /* */ } }

async function chamar<T>(porta: string, corpo: object = {}): Promise<T> {
  const id = await auth.currentUser?.getIdToken()
  const r = await fetch(`${SERVIDOR}/oauth/${porta}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + id }, body: JSON.stringify(corpo) })
    .catch(() => { throw new Error('Sem resposta agora. Confira a internet e tente de novo.') })
  const j = (await r.json().catch(() => ({}))) as T & { error_description?: string }
  if (!r.ok) throw new Error(j.error_description || 'Não deu certo agora. Tente de novo.')
  return j
}
/** A pessoa autorizou: devolve o endereço do Muse para onde voltar. */
export async function autorizarMuse(p: Record<string, string>) {
  const { ir } = await chamar<{ ir: string }>('aprovar', p)
  if (!VOLTAS_MUSE.includes(new URL(ir).origin)) throw new Error('Este pedido não veio do Muse.')
  return ir
}
export const situacaoMuse = () => chamar<{ ligacoes: { em: number; usado: number }[] }>('situacao').then((r) => r.ligacoes)
export const desligarMuse = () => chamar('desligar')
