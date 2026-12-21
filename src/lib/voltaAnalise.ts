/*
 * Dono 21/12: comando criado a partir da "Análise do time" ou da "Reunião com o time de técnicos" (botão "Virar comando")
 * tem como VOLTAR para a análise/reunião, para criar os outros comandos da lista. Guarda de onde veio (sessionStorage),
 * mostra a faixa "Voltar" no formulário e no comando criado, e reabre a janela na mesma aba ao voltar.
 * As linhas que já viraram comando ficam marcadas na tabela (localStorage, por análise).
 */
export type Volta = {
  hash: string; quadro: string; escopo: string; aba: 'analise' | 'reuniao'; nome: string; analise: string; linha: string
  /** quadro da Saúde aberto em tela cheia (estado da tela, fora do endereço) */ saude?: string | null; criado?: boolean
}
const CHAVE = 'volta_analise'
const REABRIR = 'reabrir_analise'
const FEITAS = 'analise_virou_comando'

const ler = <T,>(s: Storage, k: string): T | null => { try { return JSON.parse(s.getItem(k) || 'null') as T | null } catch { return null } }
const gravar = (s: Storage, k: string, v: unknown) => { try { if (v == null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)) } catch { /* */ } }

export const lerVolta = () => ler<Volta>(sessionStorage, CHAVE)
export const guardarVolta = (v: Volta) => gravar(sessionStorage, CHAVE, v)
export const esquecerVolta = () => gravar(sessionStorage, CHAVE, null)

/** Chamado depois que o comando foi criado: marca a linha como feita e mantém a volta para a tela do comando. */
export function comandoCriado() {
  const v = lerVolta(); if (!v) return
  const f = ler<Record<string, string[]>>(localStorage, FEITAS) ?? {}
  const l = f[v.analise] ?? []
  if (!l.includes(v.linha)) f[v.analise] = [...l, v.linha]
  // guarda só as 30 análises mais recentes
  const ks = Object.keys(f); if (ks.length > 30) for (const k of ks.slice(0, ks.length - 30)) delete f[k]
  gravar(localStorage, FEITAS, f)
  guardarVolta({ ...v, criado: true })
}
export const linhasFeitas = (analise: string) => new Set(ler<Record<string, string[]>>(localStorage, FEITAS)?.[analise] ?? [])

/** Volta para a tela de onde saiu e pede para a janela abrir de novo na mesma aba. */
export function voltar(ir: (h: string) => void, aba?: 'analise' | 'reuniao') {
  const v = lerVolta(); if (!v) return
  gravar(sessionStorage, REABRIR, { quadro: v.quadro, escopo: v.escopo, aba: aba ?? v.aba, saude: v.saude ?? null })
  esquecerVolta()
  ir(v.hash || '#painel')
}
/** A janela da análise deste quadro deve abrir sozinha? (lê uma vez e apaga) */
export function pegarReabrir(quadro: string, escopo: string): 'analise' | 'reuniao' | null {
  const r = ler<{ quadro: string; escopo: string; aba: 'analise' | 'reuniao' }>(sessionStorage, REABRIR)
  if (!r || r.quadro !== quadro || r.escopo !== escopo) return null
  gravar(sessionStorage, REABRIR, null)
  return r.aba
}
/** Quadro da Saúde que estava aberto em tela cheia quando saiu para criar o comando. */
export const saudeParaReabrir = () => ler<{ saude?: string | null }>(sessionStorage, REABRIR)?.saude ?? null

/** Dono 21/12: comandos enviados pelo briefing da apresentação também ficam marcados na tabela. */
export function marcarFeitas(analise: string, linhas: string[]) {
  const f = ler<Record<string, string[]>>(localStorage, FEITAS) ?? {}
  f[analise] = [...new Set([...(f[analise] ?? []), ...linhas])]
  gravar(localStorage, FEITAS, f)
}
