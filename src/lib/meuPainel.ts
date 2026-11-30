import { useEffect, useSyncExternalStore } from 'react'
import { onValue, ref, set } from 'firebase/database'
import { auth, db, limpo } from './firebase'

/*
 * Painel do jeito de cada um (pedido do dono, 30/11): a ordem dos blocos (arrastar), o bloco maximizado,
 * os blocos tirados e tudo o que a pessoa adicionou (qualquer secretaria, unidade, chamado, inspeção, comando).
 * Também guarda o que aparece em cada espaço da Sala de Comando.
 * Fica em paineis/{uid} (só a própria pessoa lê e grava), assim o telão do gabinete mostra o mesmo painel
 * do celular. Enquanto a regra do banco não estiver publicada, fica guardado só neste aparelho.
 */
export type TipoFixado = 'item' | 'secretaria' | 'chamados' | 'inspecoes' | 'unidade'
export type Fixado = { id: string; tipo: TipoFixado; org: string; ref?: string; titulo: string; sub?: string; em: number }
export type ConfigPainel = {
  /** coluna -> ids dos blocos, na ordem */
  ordem?: Record<string, string[]>
  max?: string
  ocultos?: string[]
  fixados?: Record<string, Fixado>
  /** Sala de Comando: espaço -> id do que foi colocado ali */
  sala?: Record<string, string>
  sala_max?: string
}

let uidAtual = ''
let cfg: ConfigPainel = {}
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((o) => o())
const chave = (uid: string) => 'nt_painel_' + uid
function lerLocal(uid: string): ConfigPainel {
  try { return JSON.parse(localStorage.getItem(chave(uid)) || '{}') as ConfigPainel } catch { return {} }
}
function gravarLocal(uid: string, c: ConfigPainel) {
  try { localStorage.setItem(chave(uid), JSON.stringify(c)) } catch { /* modo anônimo */ }
}

/** Liga o painel da pessoa (uma vez, no app logado). */
export function useLigarMeuPainel(uid: string) {
  useEffect(() => {
    uidAtual = uid; cfg = lerLocal(uid); avisar()
    return onValue(ref(db, `paineis/${uid}`), (s) => {
      if (!s.exists()) return
      cfg = s.val() as ConfigPainel; gravarLocal(uid, cfg); avisar()
    }, () => undefined)
  }, [uid])
}

export function useMeuPainel(): ConfigPainel {
  return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, () => cfg)
}

export function mudarPainel(f: (c: ConfigPainel) => ConfigPainel) {
  const uid = uidAtual || auth.currentUser?.uid || ''
  cfg = limpo(f(structuredClone(cfg))); avisar()
  if (!uid) return
  gravarLocal(uid, cfg)
  void set(ref(db, `paineis/${uid}`), cfg).catch(() => undefined)
}

/** "Configurar ação padrão": volta a ordem, o tamanho e os blocos tirados ao padrão. O que foi adicionado continua. */
export const voltarPadrao = () => mudarPainel((c) => ({ fixados: c.fixados, sala: c.sala }))
export const voltarPadraoSala = () => mudarPainel((c) => ({ ...c, sala: undefined, sala_max: undefined }))

export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export function fixar(f: Omit<Fixado, 'id' | 'em'>, coluna = 'lado'): string {
  const id = 'fx' + novoId()
  mudarPainel((c) => {
    const ordem = { ...(c.ordem ?? {}) }
    if (ordem[coluna]) ordem[coluna] = [id, ...ordem[coluna]]
    return { ...c, ordem, fixados: { ...(c.fixados ?? {}), [id]: { ...f, id, em: Date.now() } } }
  })
  return id
}
export function desafixar(id: string) {
  mudarPainel((c) => {
    const fx = { ...(c.fixados ?? {}) }; delete fx[id]
    const ordem = Object.fromEntries(Object.entries(c.ordem ?? {}).map(([k, v]) => [k, v.filter((x) => x !== id)]))
    const sala = Object.fromEntries(Object.entries(c.sala ?? {}).filter(([, v]) => v !== id))
    return { ...c, fixados: fx, ordem, sala, max: c.max === id ? undefined : c.max }
  })
}
