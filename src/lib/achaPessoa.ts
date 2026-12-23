export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Dono 23/12: a pessoa é achada por nome e sobrenome (juntos, em qualquer ordem), pelo usuário (com ou sem @) ou pelo e-mail. */
export function achaPessoa(m: { nome: string; usuario?: string }, busca: string, outros: string[] = []): boolean {
  const b = semAcento(busca.trim().replace(/^@/, '').replace(/,/g, ' ')), ps = b.split(/\s+/).filter(Boolean)
  if (b.length < 2) return false
  if (busca.trim().startsWith('@')) return semAcento(m.usuario ?? '').startsWith(b)
  const nome = semAcento(m.nome).split(/\s+/)
  return ps.every((p) => nome.some((n) => n.startsWith(p))) || semAcento(m.usuario ?? '').startsWith(b) || outros.some((t) => semAcento(t).includes(b))
}
