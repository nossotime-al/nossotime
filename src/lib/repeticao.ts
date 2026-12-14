/*
 * Comando ou Tarefa que se repete (sugestão 3, 14/12). O dia vem do próprio prazo: prazo no dia 5 + "todo mês" = todo dia 5;
 * prazo numa quinta + "toda semana" = toda quinta. O cartão novo chega com a mesma antecedência do primeiro.
 * Horário de Maceió (o mesmo de paraCampo/doCampo em modelo.ts).
 */
export type Freq = 'semana' | 'mes'
export type Repeticao = { freq: Freq; ate?: number }
const FUSO = 3 * 3600e3
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
const local = (t: number) => new Date(t - FUSO)

/** k-ésima repetição depois do prazo (k = 1, 2…). Mês sem o dia (31 em abril) usa o último dia do mês. */
export function proximo(prazo: number, freq: Freq, k: number): number {
  if (freq === 'semana') return prazo + k * 7 * 864e5
  const d = local(prazo)
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + k
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return Date.UTC(y, m, Math.min(d.getUTCDate(), ultimo), d.getUTCHours(), d.getUTCMinutes()) + FUSO
}
/** As próximas n datas (para mostrar antes de enviar), parando no "até". */
export function proximos(prazo: number, r: Repeticao, n = 3): number[] {
  const l: number[] = []
  for (let k = 1; k <= n; k++) { const t = proximo(prazo, r.freq, k); if (r.ate && t > r.ate) break; l.push(t) }
  return l
}
/** "Toda semana, na quinta-feira" ou "Todo mês, no dia 5". */
export function frase(prazo: number, r: Repeticao): string {
  return r.freq === 'semana' ? `Toda semana, ${naDia(prazo)}` : `Todo mês, no dia ${local(prazo).getUTCDate()}`
}
/** "na quinta-feira", "no sábado", "no domingo". */
export const naDia = (t: number) => { const w = local(t).getUTCDay(); return `${w === 0 || w === 6 ? 'no' : 'na'} ${DIAS[w]}` }
export const diaCurto = (t: number) => { const d = local(t); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}` }
export const diaDoMes = (t: number) => local(t).getUTCDate()

/** O que fica gravado no cartão: a regra, quanto tempo antes do prazo o próximo chega e quando ele chega. */
export type RepetirItem = Repeticao & { antecedencia: number; proxima: number }
const DIA = 864e5
/** Antecedência = prazo − criação, limitada para nunca passar do intervalo (semana: 6 dias; mês: 27 dias). */
function antecedenciaDe(prazo: number, freq: Freq, criado: number): number {
  return Math.max(0, Math.min(prazo - criado, (freq === 'semana' ? 6 : 27) * DIA))
}
export function montar(r: Repeticao, prazo: number, criado: number): RepetirItem {
  const antecedencia = antecedenciaDe(prazo, r.freq, criado)
  return { freq: r.freq, ...(r.ate ? { ate: r.ate } : {}), antecedencia, proxima: proximo(prazo, r.freq, 1) - antecedencia }
}
