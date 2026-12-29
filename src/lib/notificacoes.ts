import { onValue, update, type Unsubscribe } from 'firebase/database'
import { no } from './firebase'
import { emEspelho } from './espelho'
import { cobreiDesde, fechado, quemFaz, type Item } from './modelo'
import type { Aviso } from './dados'

/*
 * B2-03: notificações claras. Os avisos de cada pessoa (instituicoes/{inst}/orgaos/{org}/avisos/{uid}) viram uma
 * lista com lido/não lido; tocar abre o cartão e marca como lido. "Prazo vence hoje" é calculado aqui, a partir dos
 * cartões da pessoa (não precisa gravar nada). Avisos com mais de 7 dias já são apagados (limparAvisosAntigos).
 */
export type Notificacao = Aviso & { lido?: boolean; frase: string; quem?: string; tipo: TipoNotif; prazo?: boolean }
export type TipoNotif = 'marcacao' | 'prazo' | 'concluido' | 'progresso' | 'apoio' | 'cobranca' | 'reuniao' | 'outro'

/** Título antigo ("Resolvido: X", texto = nome) → frase clara ("Carlos Lima concluiu o cartão X"). */
const REGRAS: { re: RegExp; tipo: TipoNotif; frase: (t: string, q: string, x: string) => string }[] = [
  { re: /^URGENTE: (.+)$/, tipo: 'marcacao', frase: (t, q) => `${q || 'Alguém'} te marcou no comando urgente ${t}` },
  { re: /^Novo Comando: (.+)$/, tipo: 'marcacao', frase: (t, q) => `${q || 'Alguém'} te marcou no comando ${t}` },
  { re: /^Nova Tarefa: (.+)$/, tipo: 'marcacao', frase: (t, q) => `${q || 'Alguém'} te marcou na tarefa ${t}` },
  { re: /^Repassado para você: (.+)$/, tipo: 'marcacao', frase: (t, q) => `${q || 'Alguém'} repassou para você ${t}` },
  { re: /^Pedido de apoio: (.+)$/, tipo: 'apoio', frase: (t, q) => `${q || 'Alguém'} pediu seu apoio em ${t}` },
  { re: /^Resolvido: (.+)$/, tipo: 'concluido', frase: (t, q) => `${q || 'Alguém'} concluiu ${t}` },
  { re: /^Rejeitado: (.+)$/, tipo: 'outro', frase: (t, q) => `${q || 'Alguém'} rejeitou ${t}` },
  { re: /^Iniciado: (.+)$/, tipo: 'progresso', frase: (t, q) => `${q || 'Alguém'} começou ${t}` },
  { re: /^Validar \+?(\d+)%: (.+)$/, tipo: 'progresso', frase: (t, q, x) => `${q || 'Alguém'} pediu para validar ${x}% em ${t}` },
  { re: /^Entrega: (.+)$/, tipo: 'progresso', frase: (t, q) => `${q || 'Alguém'} registrou uma entrega em ${t}` },
  { re: /^(?:Cobrança|COBRANÇA): (.+)$/, tipo: 'cobranca', frase: (t, q) => `${q || 'Alguém'} cobrou ${t}` },
  { re: /^Retorno da cobrança: (.+)$/, tipo: 'cobranca', frase: (t, q) => `${q || 'Alguém'} respondeu à sua cobrança em ${t}` },
  { re: /^Cancelado: (.+)$/, tipo: 'outro', frase: (t, q) => `${q || 'Alguém'} cancelou ${t}` },
  { re: /^Editado: (.+)$/, tipo: 'outro', frase: (t, q) => `${q || 'Alguém'} editou ${t}` },
  { re: /^Repassado: (.+)$/, tipo: 'outro', frase: (t) => `${t} foi repassado` },
  { re: /^Apoio recusado: (.+)$/, tipo: 'apoio', frase: (t, q) => `${q || 'Alguém'} recusou o apoio em ${t}` },
  { re: /^(?:Convocação do(?:\(a\))? Secretário(?:\(a\))?|Convite de reunião): (.+)$/, tipo: 'reuniao', frase: (t, q) => `${q || 'Alguém'} te chamou para a reunião ${t}` },
]

export function traduzir(a: Aviso): Notificacao {
  const quem = String(a.texto ?? '').split(':')[0].trim()
  for (const r of REGRAS) {
    const m = String(a.titulo ?? '').match(r.re)
    if (!m) continue
    const [titulo, extra] = m.length > 2 ? [m[2], m[1]] : [m[1], '']
    return { ...a, tipo: r.tipo, quem, frase: r.frase(titulo, quem.length < 60 ? quem : '', extra) }
  }
  const pct = String(a.titulo ?? '').match(/^(.+): (\d+)%$/)
  if (pct) return { ...a, tipo: 'progresso', quem, frase: `${quem || 'Alguém'} registrou ${pct[2]}% em ${pct[1]}` }
  return { ...a, tipo: 'outro', quem, frase: [a.titulo, a.texto].filter(Boolean).join(' · ') }
}

export function escutarNotificacoes(uid: string, f: (l: Notificacao[]) => void): Unsubscribe {
  return onValue(no('avisos', uid), (s) => {
    const l = Object.entries((s.val() ?? {}) as Record<string, Aviso & { lido?: boolean }>)
      .map(([id, a]) => traduzir({ ...a, id }))
      .sort((a, b) => b.em - a.em)
    f(l)
  }, () => f([]))
}

/**
 * Demanda resolvida não cobra mais (dono 27/12): "o caso fecha e não fica mostrando para ninguém".
 * Aviso de cartão já fechado (resolvido, rejeitado ou cancelado): a cobrança sai da lista e o que pedia ação
 * (marcação, apoio, andamento, prazo) conta como lido, sem ponto, sem número e sem balão do Timi.
 * O aviso de que foi concluído, rejeitado ou cancelado continua: é a notícia do fechamento.
 */
export function semPendenciaDoFechado<T extends Notificacao>(l: T[], itens: Item[]): T[] {
  const fechados = new Set(itens.filter(fechado).map((i) => i.id))
  if (!fechados.size) return l
  return l.flatMap((n) => {
    if (!n.item || !fechados.has(n.item)) return [n]
    if (n.tipo === 'cobranca' || n.tipo === 'prazo') return []
    return n.tipo === 'concluido' || n.tipo === 'outro' ? [n] : [{ ...n, lido: true, urgente: undefined }]
  })
}

const CHAVE_PRAZO = 'nt-prazo-lido'
const hojeMaceio = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
const lidosPrazo = (): string[] => { try { return JSON.parse(localStorage.getItem(CHAVE_PRAZO) || '[]') } catch { return [] } }

/** "O prazo de X vence hoje": cartões abertos da pessoa com prazo no dia de hoje (horário de Maceió). */
export function prazosDeHoje(itens: Item[], uid: string): Notificacao[] {
  const hoje = hojeMaceio()
  const lidos = lidosPrazo()
  return itens.filter((i) => !fechado(i) && i.prazo && new Date(i.prazo).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' }) === hoje
    && (i.criador === uid || Boolean(i.participantes?.[uid]) || i.responsavel === uid || Boolean(i.responsaveis?.[uid])))
    .map((i) => {
      const id = `prazo-${i.id}-${hoje}`
      return { id, titulo: i.titulo, texto: '', item: i.id, em: new Date(`${hoje}T08:00:00-03:00`).getTime(), urgente: i.nivel === 'urgente', lido: lidos.includes(id) || (cobreiDesde(i, uid) && !quemFaz(i).some(([id]) => id === uid)), // já cobrou hoje: nada pendente (dono 29/12)
        tipo: 'prazo' as const, prazo: true, frase: `O prazo ${i.tipo === 'comando' ? 'do comando' : 'da tarefa'} ${i.titulo} vence hoje` }
    })
}

export async function marcarNotifLida(uid: string, n: Notificacao) {
  if (n.prazo) { localStorage.setItem(CHAVE_PRAZO, JSON.stringify([...lidosPrazo().filter((x) => x.endsWith(hojeMaceio())), n.id])); dispatchEvent(new Event('nt-notif')); return }
  if (emEspelho()) return // entrada do dono como outra pessoa: o aviso continua não lido para ela
  await update(no('avisos', uid, n.id), { lido: true }).catch(() => undefined)
}

export async function marcarTodasLidas(uid: string, l: Notificacao[]) {
  const prazos = l.filter((n) => n.prazo && !n.lido).map((n) => n.id)
  if (prazos.length) { localStorage.setItem(CHAVE_PRAZO, JSON.stringify([...lidosPrazo(), ...prazos])); dispatchEvent(new Event('nt-notif')) }
  const mud = Object.fromEntries(l.filter((n) => !n.prazo && !n.lido).map((n) => [`${n.id}/lido`, true]))
  if (Object.keys(mud).length) await update(no('avisos', uid), mud).catch(() => undefined)
}

/** Cartões com novidade (notificação não lida) e o motivo mais recente de cada um, para o destaque na lista. */
export function novidadesPorCartao(l: Notificacao[]): Map<string, Notificacao> {
  const m = new Map<string, Notificacao>()
  for (const n of l) if (!n.lido && n.item && !m.has(n.item)) m.set(n.item, n)
  return m
}

/** Motivo curto para a faixa do cartão ("Paula te marcou", "Prazo vence hoje", "Concluído"). */
export function motivoCurto(n: Notificacao): string {
  const q = n.quem?.split(' ')[0] || ''
  return ({ marcacao: q ? `${q} te marcou` : 'Você foi marcado', prazo: 'Prazo vence hoje', concluido: q ? `${q} concluiu` : 'Concluído', progresso: q ? `${q} atualizou` : 'Atualizado',
    apoio: q ? `${q} pediu apoio` : 'Pedido de apoio', cobranca: q ? `${q} cobrou` : 'Cobrança', reuniao: 'Reunião', outro: 'Novidade' } as Record<TipoNotif, string>)[n.tipo]
}

/** "há 5 min", "há 2 h", "ontem", "03/12". */
export function quandoCurto(em: number) {
  const m = Math.round((Date.now() - em) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  if (m < 24 * 60) return `há ${Math.round(m / 60)} h`
  if (m < 48 * 60) return 'ontem'
  return new Date(em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
}
