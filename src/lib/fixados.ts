/*
 * Avisos fixados (pedido do dono, 30/11): o aviso fica na tela ao abrir o app até cada pessoa fechar.
 * Quem envia: Prefeito, Vice e Gabinete do Prefeito (no Governo: Governador e Gabinete do Governador), o Time ADM (dono)
 * e, só quando a secretaria é a única contratante (orgaos/{org}/config/modelo === 3), o Secretário dela.
 * Caminho: instituicoes/{inst}/orgaos/{org}/fixados/{id}, uma cópia por órgão de destino (mesmo id em todos).
 * Quem fechou: .../fixados/{id}/lidos/{uid} = quando fechou.
 */
import { get, onValue, push, ref, update, type Unsubscribe } from 'firebase/database'
import { db, INST, limpo, ORG } from './firebase'
import { emEspelho } from './espelho'
import { enviarArquivo } from './dados'
import { ehGabinetePrefeito, type Anexo, type Membro } from './modelo'

export type Fixado = {
  id: string; org_destino: string
  titulo: string; texto: string; urgente?: boolean; anexo?: Anexo
  por: string; por_nome: string; por_cargo: string; org: string
  para_nome: string; em: number; retirado_em?: number
  lidos?: Record<string, number>
}

const caminhoFix = (org: string, ...p: string[]) => ['instituicoes', INST, 'orgaos', org, 'fixados', ...p].join('/')

/** Avisos do órgão em uso: os que ainda não saíram do ar. */
export function escutarFixados(f: (l: Fixado[]) => void, org = ORG): Unsubscribe {
  return onValue(ref(db, caminhoFix(org)), (s) => f(
    Object.entries((s.val() ?? {}) as Record<string, Omit<Fixado, 'id' | 'org_destino'>>)
      .map(([id, a]) => ({ ...a, id, org_destino: org }))
      .sort((a, b) => Number(Boolean(b.urgente)) - Number(Boolean(a.urgente)) || b.em - a.em),
  ), () => f([]))
}

/** Os que ainda aparecem para esta pessoa: no ar e não fechados por ela. */
export const pendentesPara = (l: Fixado[], uid: string) => l.filter((a) => !a.retirado_em && !a.lidos?.[uid])

export const fecharFixado = (a: Fixado, uid: string) => emEspelho() ? Promise.resolve() : update(ref(db, caminhoFix(a.org_destino, a.id, 'lidos')), { [uid]: Date.now() })

/** Quem pode enviar. modelo = orgaos/{ORG}/config/modelo (1 prefeitura, 2 governo, 3 secretaria única). */
export function podeEnviarAviso(eu: Membro, orgEu: string, gabineteOrg: string, modelo: number | null) {
  if (eu.dono) return true
  if (ehGabinetePrefeito(eu.tipo) && orgEu === gabineteOrg) return true
  return eu.tipo === 'secretario' && modelo === 3
}

export async function enviarFixado(eu: Membro, cargo: string, d: { titulo: string; texto: string; urgente: boolean; orgs: string[]; para_nome: string }, arquivo?: File | null) {
  const orgs = [...new Set([ORG, ...d.orgs])] // quem envia também recebe (o Gabinete sabe o que saiu)
  const id = push(ref(db, caminhoFix(ORG))).key!
  const anexo = arquivo ? await enviarArquivo(`fixados/${id}`, arquivo) : undefined
  const aviso = limpo({
    titulo: d.titulo.trim(), texto: d.texto.trim(), urgente: d.urgente || undefined, anexo,
    por: eu.id, por_nome: eu.nome, por_cargo: cargo, org: ORG, para_nome: d.para_nome, em: Date.now(),
  })
  await update(ref(db), Object.fromEntries(orgs.map((o) => [caminhoFix(o, id), aviso])))
  return id
}

/** Tira o aviso do ar em todos os órgãos que receberam. */
export async function retirarFixado(id: string, orgs: string[]) {
  const em = Date.now()
  await update(ref(db), Object.fromEntries(orgs.map((o) => [caminhoFix(o, id, 'retirado_em'), em])))
}

/** Avisos enviados por mim (ou pelo Gabinete), juntando as cópias de cada órgão: quantos fecharam e de quantos. */
export type Enviado = { id: string; a: Fixado; orgs: string[]; fecharam: number; total: number }
export async function carregarEnviados(orgs: { org: string; nome: string }[]): Promise<Enviado[]> {
  const todos = [...new Set([ORG, ...orgs.map((o) => o.org)])]
  const mapa = new Map<string, Enviado>()
  await Promise.all(todos.map(async (org) => {
    const [fs, ms] = await Promise.all([
      get(ref(db, caminhoFix(org))).catch(() => null),
      get(ref(db, ['instituicoes', INST, 'orgaos', org, 'membros'].join('/'))).catch(() => null),
    ])
    const ativos = Object.values((ms?.val() ?? {}) as Record<string, { ativo?: boolean }>).filter((m) => m.ativo).length
    for (const [id, a] of Object.entries((fs?.val() ?? {}) as Record<string, Omit<Fixado, 'id' | 'org_destino'>>)) {
      if (a.org !== ORG) continue // só os que saíram deste órgão
      const e = mapa.get(id) ?? { id, a: { ...a, id, org_destino: org }, orgs: [], fecharam: 0, total: 0 }
      e.orgs.push(org)
      e.fecharam += Object.keys(a.lidos ?? {}).length
      e.total += ativos
      mapa.set(id, e)
    }
  }))
  return [...mapa.values()].sort((x, y) => y.a.em - x.a.em)
}

/* Aparência do aviso: os 3 modelos mostrados ao dono; a escolha dele vira o padrão. */
export type ModeloAviso = 'A' | 'B' | 'C'
export const MODELOS_AVISO: { id: ModeloAviso; nome: string; desc: string }[] = [
  { id: 'B', nome: 'B · Janela ao abrir', desc: 'Janela no meio da tela até tocar em Fechar aviso' },
  { id: 'A', nome: 'A · Faixa no painel', desc: 'Faixa presa no topo do Painel até tocar no X' },
  { id: 'C', nome: 'C · Comunicado oficial', desc: 'Tela cheia como ofício assinado, até Li o aviso' },
]
export const PADRAO_AVISO: ModeloAviso = 'B'
export function lerModeloAviso(): ModeloAviso {
  try { const v = localStorage.getItem('nt-aviso'); return v === 'A' || v === 'B' || v === 'C' ? v : PADRAO_AVISO } catch { return PADRAO_AVISO }
}
export function guardarModeloAviso(m: ModeloAviso) {
  try { localStorage.setItem('nt-aviso', m) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('nt-aviso'))
}
