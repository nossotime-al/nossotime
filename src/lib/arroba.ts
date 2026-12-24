/*
 * Marcar pessoa pelo @ (dono 23/12: "não está marcando o @ nem o nome José Paulão"). A lista fechava no primeiro acento ou espaço e
 * escondia quem não tem @usuário (os chefes de pasta não têm). Agora vale o @usuário ou o nome, com acento e sobrenome.
 */
import { achaPessoa, semAcento } from './achaPessoa'
type P = { id: string; nome: string; usuario?: string }

/** O que está sendo digitado depois do último @, até o cursor. Aceita acento e até três sobrenomes. */
export function buscaDoArroba(antes: string): string | null {
  const m = /(?:^|[\s(])@([^\s@]*(?: [^\s@]+){0,3})$/.exec(antes)
  return m ? m[1] : null
}
/** Quem aparece na lista: pelo começo do @usuário ou de qualquer parte do nome. */
export const sugestoesDoArroba = <T extends P>(busca: string, pessoas: T[], n = 5): T[] => {
  const b = semAcento(busca)
  return pessoas.filter((m) => !b || semAcento(m.usuario ?? '').startsWith(b) || (b.length < 2 ? semAcento(m.nome).split(/\s+/).some((p) => p.startsWith(b)) : achaPessoa(m, busca))).slice(0, n)
}
const nomeLimpo = (t: string) => semAcento(t).trim().replace(/\s+/g, ' ')
/** O que entra no texto quando a pessoa é escolhida: o @usuário; sem ele, o nome inteiro. */
export const textoDoArroba = (m: P) => '@' + (m.usuario || m.nome.trim().replace(/\s+/g, ' '))
/** Quem foi marcado no texto. O nome mais comprido ganha ("José Paulão Lima" não marca "José Paulão"); nome igual em duas pessoas não marca ninguém. */
export function marcadosNoTexto<T extends P>(texto: string, pessoas: T[]): T[] {
  const t = semAcento(texto).replace(/\s+/g, ' '), ids = new Set<string>()
  const nomes = pessoas.map((m) => ({ id: m.id, n: nomeLimpo(m.nome) })).filter((x) => x.n.length >= 3).sort((a, b) => b.n.length - a.n.length)
  for (const c of t.matchAll(/(?:^|[^a-z0-9._@])@(?=([a-z0-9._]*))/g)) {
    const us = c[1].replace(/[._]+$/, ''), porUs = us.length >= 3 ? pessoas.find((m) => m.usuario && semAcento(m.usuario) === us) : undefined
    const resto = t.slice(c.index + c[0].length), achou = nomes.filter((x) => resto.startsWith(x.n) && !/^[a-z0-9]/.test(resto.slice(x.n.length)))
    const iguais = achou.filter((x) => x.n === achou[0].n)
    if (porUs && !(achou[0] && achou[0].n.length > us.length)) ids.add(porUs.id)
    else if (iguais.length === 1) ids.add(iguais[0].id)
  }
  return pessoas.filter((m) => ids.has(m.id))
}
/** Parte o texto para destacar os @: o @usuário ou o nome próprio que vem depois do @. */
export const partesComArroba = (t: string) => t.split(/(@(?:[A-ZÀ-Ý][\p{L}'-]+(?: (?:(?:d[aeo]s?|e) )?[A-ZÀ-Ý][\p{L}'-]+){0,4}|[a-z0-9._]{3,30}))/gu)
