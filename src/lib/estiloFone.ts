/*
 * O celular tem dois desenhos (dono 26/12 22h31, "Órbita primeiro, Sala como opção"): abre na Órbita completa; a Sala do Timi se
 * escolhe em Configurações. Fica na conta (contatos/{uid}, que a própria pessoa grava) e no aparelho. Mesmos dados e botões.
 */
import { get, ref, set } from 'firebase/database'
import { useSyncExternalStore } from 'react'
import { db, caminho } from './firebase'

export type EstiloFone = 'orbita' | 'sala'
export const ESTILOS_FONE: { id: EstiloFone; nome: string; dica: string }[] = [
  { id: 'orbita', nome: 'Órbita completa', dica: 'O que pede você no centro do círculo, o resto em volta' },
  { id: 'sala', nome: 'Sala do Timi', dica: 'O Timi na sala, com as demandas em painéis de luz na frente dele' },
]
const CHAVE = 'nt_estilo_fone', ouvintes = new Set<() => void>()
export const lerEstiloFone = (): EstiloFone => { try { return localStorage.getItem(CHAVE) === 'sala' ? 'sala' : 'orbita' } catch { return 'orbita' } }
let agora = lerEstiloFone()
const por = (e: EstiloFone) => { agora = e; document.documentElement.dataset.sala = e === 'sala' ? 'timi' : 'nao'; try { localStorage.setItem(CHAVE, e) } catch { /* sem armazenamento: vale só agora */ } ouvintes.forEach((f) => f()) }
if (typeof document !== 'undefined') document.documentElement.dataset.sala = agora === 'sala' ? 'timi' : 'nao'
export const useEstiloFone = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => agora)
export function escolherEstiloFone(uid: string, e: EstiloFone) { por(e); void set(ref(db, caminho('contatos', uid, 'estilo_fone')), e).catch(() => undefined) }
/** Ao entrar: vale o que está na conta, também em outro aparelho. Sem escolha na conta, é a Órbita. */
export async function estiloFoneDaConta(uid: string) {
  const s = await get(ref(db, caminho('contatos', uid, 'estilo_fone'))).catch(() => null)
  if (s) por(s.val() === 'sala' ? 'sala' : 'orbita')
}
