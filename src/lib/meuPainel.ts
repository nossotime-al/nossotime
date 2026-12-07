import { useEffect, useSyncExternalStore } from 'react'
import { onValue, ref, set } from 'firebase/database'
import { auth, db, INST, limpo } from './firebase'
import type { Tipo } from './modelo'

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
  /** Posição livre de cada cartão (arrastar no modo Organizar) */
  pos?: Record<string, { x: number; y: number }>
  max?: string
  ocultos?: string[]
  fixados?: Record<string, Fixado>
  /** Sala de Comando: espaço -> id do que foi colocado ali */
  sala?: Record<string, string>
  sala_max?: string
  /** Ordem dos blocos de cada tela (segurar e arrastar): tela -> chaves na ordem */
  ordens?: Record<string, string[]>
  /** Blocos mandados para o Painel 2 (antigo; vale como página 2) */
  pagina2?: string[]
  /** Página de cada bloco (1, 2 ou 3), como as páginas de um livro */
  paginas?: Record<string, number>
  /** Blocos colocados na barra lateral (menu), em tamanho pequeno */
  lateral?: string[]
  /** blocos pequenos na barra de cima do painel (aparecem nas 3 páginas) */
  topo?: string[]
  /** cor escolhida para cada bloco (toque na bolinha do canto) */
  cores?: Record<string, string>
  /** altura escolhida para cada bloco (px), puxando a borda de baixo */
  alturas?: Record<string, number>
  /** B3-10: itens do banco postos no painel (item -> quando), efeitos por bloco, layout, cores, metas e números monitorados */
  banco?: Record<string, { em: number }>
  efeitos?: Record<string, string[]>
  layout?: string
  tema?: string
  metas?: { prazo?: number }
  monitorados?: Record<string, { nome: string; valor: number; em: number; texto: string }>
  foco?: boolean
  /** onde a arrumação fica travada (true = travado) */
  bloqueio?: Partial<Record<'celular' | 'tablet' | 'computador', boolean>>
}

let uidAtual = ''
let cfg: ConfigPainel = {}
/** Tela padrão do perfil, montada pelo dono no Time ADM (instituicoes/{inst}/config/painel_padrao/{perfil}). */
let padrao: ConfigPainel = {}
let temProprio = false
/** Perfil usado na tela padrão: prefeito | vice_prefeito | gabinete_prefeito | secretario | gabinete_secretario | servidor. */
export const perfilPainel = (t: Tipo) => (t === 'prefeito' || t === 'vice_prefeito' || t === 'gabinete_prefeito' || t === 'secretario' ? t : t === 'gabinete' ? 'gabinete_secretario' : 'servidor')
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
export function useLigarMeuPainel(uid: string, tipo: Tipo) {
  useEffect(() => {
    uidAtual = uid; cfg = lerLocal(uid); temProprio = Object.keys(cfg).length > 0; avisar()
    const fim1 = onValue(ref(db, `paineis/${uid}`), (s) => {
      if (!s.exists()) return
      temProprio = true; cfg = s.val() as ConfigPainel; gravarLocal(uid, cfg); avisar()
    }, () => undefined)
    // quem ainda não mexeu no painel vê a tela padrão do perfil (o dono monta no Time ADM)
    const fim2 = onValue(ref(db, `instituicoes/${INST}/config/painel_padrao/${perfilPainel(tipo)}`), (s) => {
      padrao = (s.val() as ConfigPainel) ?? {}
      if (!temProprio) { cfg = structuredClone(padrao); avisar() }
    }, () => undefined)
    return () => { fim1(); fim2() }
  }, [uid, tipo])
}

export function useMeuPainel(): ConfigPainel {
  return useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, () => cfg)
}

export function mudarPainel(f: (c: ConfigPainel) => ConfigPainel) {
  const uid = uidAtual || auth.currentUser?.uid || ''
  temProprio = true
  cfg = limpo(f(structuredClone(cfg))); avisar()
  if (!uid) return
  gravarLocal(uid, cfg)
  void set(ref(db, `paineis/${uid}`), cfg).catch(() => undefined)
}

/**
 * "Configurar ação padrão": volta a ordem, o tamanho e os blocos tirados à tela padrão do perfil (Time ADM).
 * O que a pessoa adicionou continua, junto com o que a tela padrão traz.
 */
export const voltarPadrao = () => mudarPainel((c) => {
  // o que a pessoa já tem vale; o que a tela padrão traz igual (mesmo dado) não entra de novo
  const tem = new Set(Object.values(c.fixados ?? {}).map(chaveFixado))
  const doPadrao = Object.fromEntries(Object.entries(padrao.fixados ?? {}).filter(([, f]) => !tem.has(chaveFixado(f))))
  return { ...structuredClone(padrao), fixados: { ...doPadrao, ...(c.fixados ?? {}) }, sala: c.sala ?? padrao.sala }
})
export const voltarPadraoSala = () => mudarPainel((c) => ({ ...c, sala: undefined, sala_max: undefined }))

/** O mesmo dado (tipo, órgão e referência) só entra uma vez no painel. */
export const chaveFixado = (f: Pick<Fixado, 'tipo' | 'org' | 'ref'>) => `${f.tipo}|${f.org}|${f.ref ?? ''}`
/** Um de cada: se o mesmo dado foi adicionado mais de uma vez, fica o primeiro. */
export function semRepetidos(fx: Record<string, Fixado> | undefined): Fixado[] {
  const vistos = new Set<string>()
  return Object.values(fx ?? {}).sort((a, b) => a.em - b.em).filter((f) => { const k = chaveFixado(f); if (vistos.has(k)) return false; vistos.add(k); return true })
}
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export function fixar(f: Omit<Fixado, 'id' | 'em'>, coluna = 'lado'): string {
  const ja = Object.values(cfg.fixados ?? {}).find((x) => chaveFixado(x) === chaveFixado(f))
  if (ja) return ja.id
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
    // tira também as cópias repetidas do mesmo dado, se houver
    const alvo = c.fixados?.[id]
    const fora = new Set([id, ...Object.values(c.fixados ?? {}).filter((x) => alvo && chaveFixado(x) === chaveFixado(alvo)).map((x) => x.id)])
    const fx = Object.fromEntries(Object.entries(c.fixados ?? {}).filter(([k]) => !fora.has(k)))
    const ordem = Object.fromEntries(Object.entries(c.ordem ?? {}).map(([k, v]) => [k, v.filter((x) => !fora.has(x))]))
    const sala = Object.fromEntries(Object.entries(c.sala ?? {}).filter(([, v]) => !fora.has(v)))
    return { ...c, fixados: fx, ordem, sala, max: c.max && fora.has(c.max) ? undefined : c.max }
  })
}
