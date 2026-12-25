/**
 * Nome de quem governa, pelo lugar do cliente (dono 25/12): "Governo de Alagoas", "Prefeitura de Maceió". Vem de
 * indicadores/lugar (IBGE), nunca do nome do órgão aberto ("Gabinete do Governador", uma secretaria). Vale para qualquer cliente.
 */
export type LugarCliente = { tipo?: string; nome?: string; uf?: string } | null | undefined
const DO = new Set(['AC', 'AP', 'AM', 'CE', 'DF', 'ES', 'MA', 'PA', 'PR', 'PI', 'RJ', 'RN', 'RS', 'TO']), DA = new Set(['BA', 'PB'])
/** "Governo de Alagoas", "Governo da Bahia", "Prefeitura de Maceió". Vazio enquanto não se sabe o lugar. */
export function nomeGestao(l: LugarCliente): string {
  const nome = l?.nome?.trim()
  if (!nome || (l?.tipo !== 'estado' && l?.tipo !== 'municipio')) return ''
  if (l.tipo === 'municipio') return `Prefeitura de ${nome}`
  return `Governo ${DO.has(l.uf ?? '') ? 'do' : DA.has(l.uf ?? '') ? 'da' : 'de'} ${nome}`
}
/** Com a ligação da frase: "do Governo de Alagoas", "da Prefeitura de Maceió"; sem o lugar, "da sua gestão". */
export function daGestaoDe(l: LugarCliente): string {
  const nome = nomeGestao(l)
  return !nome ? 'da sua gestão' : `${l?.tipo === 'estado' ? 'do' : 'da'} ${nome}`
}
