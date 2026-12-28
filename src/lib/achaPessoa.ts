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
/**
 * Dono 27/12 22h28: no Timi, quem a pessoa citou e está acima dela (não recebe demanda de quem está abaixo).
 * Vale o nome inteiro, nome e sobrenome, o @usuário, ou só o primeiro nome quando ninguém mais (de quem dá para marcar) tem esse nome.
 */
export function acimaNoTexto<T extends { id: string; nome: string; usuario?: string }>(texto: string, acima: T[], possiveis: { nome: string }[] = []): T | undefined {
  const t = ' ' + pedacos(texto).join(' ') + ' ', primeiro = (n: string) => pedacos(n)[0] ?? ''
  const tem = (ps: string[]) => ps.length > 0 && t.includes(' ' + ps.join(' ') + ' ')
  return acima.find((m) => { const n = pedacos(m.nome); return tem(n) || (n.length > 1 && tem([n[0], n[n.length - 1]])) || (n.length > 2 && tem(n.slice(0, 2))) })
    ?? acima.find((m) => m.usuario && t.includes(' ' + pedacos(m.usuario).join(' ') + ' ') && semAcento(texto).includes('@' + semAcento(m.usuario)))
    ?? acima.find((m) => { const p = primeiro(m.nome); return p.length > 2 && tem([p]) && acima.filter((x) => primeiro(x.nome) === p).length === 1 && !possiveis.some((x) => primeiro(x.nome) === p) })
}
