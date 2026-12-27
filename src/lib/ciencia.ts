import { ref, update } from 'firebase/database'
import { casas } from './casas'
import { db, INST, no } from './firebase'
import { fechado, soAcompanha, type Item, type Membro, type Tipo } from './modelo'

/*
 * B2-04: ciência dos comandos do chefe. Quando Prefeito, Vice, Governador, Secretário ou um Gabinete manda um comando,
 * cada pessoa marcada dá ciência (carimbo com nome e hora em itens/{id}/ciencias/{uid}). Ciência não é iniciar.
 * O aviso junta os que faltam, com a contagem por classificação, e volta toda vez que o app abre até a ciência.
 */
const CHEFES: Tipo[] = ['secretario', 'gabinete', 'prefeito', 'vice_prefeito', 'gabinete_prefeito']
/** Só vale para comandos criados depois que a ciência entrou no app (os antigos não aparecem todos de uma vez). */
export const CIENCIA_DESDE = Date.UTC(2026, 11, 6)

export function deChefe(i: Item, membros: Membro[]): boolean {
  const c = membros.find((m) => m.id === i.criador)
  return c ? CHEFES.includes(c.tipo) : true // quem não é deste órgão (Gabinete do Prefeito, outra secretaria) conta como chefe
}

export function semCiencia(itens: Item[], membros: Membro[], uid: string): Item[] {
  return itens.filter((i) => i.criador !== uid && i.participantes?.[uid] && !soAcompanha(i, uid) && !i.ciencias?.[uid] && !fechado(i)
    && i.criado_em >= CIENCIA_DESDE && deChefe(i, membros))
    .sort((a, b) => peso(b) - peso(a) || a.prazo - b.prazo)
}
const peso = (i: Item) => (i.nivel === 'urgente' ? 3 : i.nivel === 'media' ? 2 : 1)

export function contagem(l: Item[]) {
  const n = (k: string) => l.filter((i) => i.nivel === k).length
  return [
    { k: 'urgente', n: n('urgente'), t: (x: number) => `${x} urgente${x > 1 ? 's' : ''}` },
    { k: 'media', n: n('media'), t: (x: number) => `${x} média${x > 1 ? 's' : ''}` },
    { k: 'normal', n: n('normal'), t: (x: number) => `${x} norma${x > 1 ? 'is' : 'l'}` },
  ].filter((c) => c.n > 0)
}

export async function darCiencia(eu: Membro, ids: string[]) {
  const em = Date.now()
  await Promise.all(ids.map((id) => update(casas.has(id) ? ref(db, `instituicoes/${INST}/orgaos/${casas.get(id)}/itens/${id}/ciencias`) : no('itens', id, 'ciencias'), { [eu.id]: { nome: eu.nome, em } })))
}

/** Para o chefe: quem do item deu ciência e quem falta. */
export function cienciaDoItem(i: Item) {
  const destinos = Object.entries(i.participantes ?? {}).filter(([, p]) => p.papel === 'destino' || p.papel === 'apoio')
  const deram = destinos.filter(([u]) => i.ciencias?.[u]).map(([u, p]) => ({ nome: p.nome, em: i.ciencias![u].em, via: i.ciencias![u].via }))
  const faltam = destinos.filter(([u]) => !i.ciencias?.[u]).map(([, p]) => p.nome)
  return { total: destinos.length, deram, faltam }
}

/*
 * B2-05: "Chefe me mandou". Quem mandou o comando: o chefe acima (Prefeito, Vice, Governador ou Secretário),
 * um Gabinete (vai para "Gabinete me mandou", B2-08) ou outra pessoa. Quem não é deste órgão é lido pela assinatura.
 */
export function quemMandou(i: Item, membros: Membro[]): 'chefe' | 'gabinete' | 'outro' {
  const c = membros.find((m) => m.id === i.criador)
  if (c) return ['secretario', 'prefeito', 'vice_prefeito'].includes(c.tipo) ? 'chefe' : ['gabinete', 'gabinete_prefeito'].includes(c.tipo) ? 'gabinete' : 'outro'
  return /^gabinete/i.test(i.criador_assinatura || '') ? 'gabinete' : 'chefe'
}

/** Comandos em aberto que o chefe acima mandou para mim: mais urgentes e de prazo mais curto primeiro. */
export function chefeMeMandou(itens: Item[], membros: Membro[], uid: string, de: 'chefe' | 'gabinete' = 'chefe'): Item[] {
  return itens.filter((i) => i.criador !== uid && i.participantes?.[uid] && !soAcompanha(i, uid) && !fechado(i) && quemMandou(i, membros) === de)
    .sort((a, b) => peso(b) - peso(a) || a.prazo - b.prazo)
}
