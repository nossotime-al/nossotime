export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Dono 25/12: "ele não vai se apegar a caracteres". Sem acento, sem pontuação, e as grafias do mesmo som ficam iguais (Souza e Sousa, Luiz e Luís, Thiago e Tiago). */
const somDoNome = (t: string) => semAcento(t).replace(/['’`´]/g, '').replace(/ph/g, 'f').replace(/th/g, 't').replace(/y/g, 'i').replace(/w/g, 'v').replace(/z/g, 's').replace(/k/g, 'c').replace(/([a-z])\1+/g, '$1')
const pedacos = (t: string) => somDoNome(t).split(/[^a-z0-9]+/).filter(Boolean)
/** Qualquer parte do nome serve, em qualquer ordem, com ou sem acento, junto ou separado; também o usuário (com ou sem @) e o e-mail. */
export function achaPessoa(m: { nome: string; usuario?: string }, busca: string, outros: string[] = []): boolean {
  const ps = pedacos(busca), junto = ps.join('')
  if (junto.length < 2 && semAcento(busca).replace(/[^a-z0-9]/g, '').length < 2) return false
  const nome = pedacos(m.nome), tudo = nome.join('')
  return ps.every((p) => nome.some((n) => n.startsWith(p) || (p.length > 2 && n.includes(p))) || (p.length > 4 && tudo.includes(p)))
    || pedacos(m.usuario ?? '').join('').startsWith(junto) || outros.some((t) => pedacos(t).join(' ').includes(ps.join(' ')))
}
/** A lista de quem combina: vazia a busca, todo mundo; uma letra só, quem tem nome ou sobrenome com ela. Primeiro quem começa pelo que foi digitado. */
export function acharPessoas<T extends { nome: string; usuario?: string }>(l: T[], busca: string, outros: (m: T) => string[] = () => []): T[] {
  const ps = pedacos(busca)
  if (!ps.length) return l
  const peso = (m: T) => { const n = pedacos(m.nome); return n[0]?.startsWith(ps[0]) ? 0 : ps.every((p) => n.some((x) => x.startsWith(p))) ? 1 : 2 }
  return l.filter((m) => (ps.join('').length < 2 ? pedacos(m.nome).some((n) => n.startsWith(ps[0])) : achaPessoa(m, busca, outros(m)))).map((m) => ({ m, p: peso(m) })).sort((a, b) => a.p - b.p).map((x) => x.m)
}
