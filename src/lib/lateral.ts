/** Menu na barra lateral no computador (acima de 900 px). O dono aprovou os 3 modelos (29/11); A é o padrão. */
export type Lateral = 'A' | 'B' | 'C'
export const MODELOS_LATERAL: { id: Lateral; nome: string; desc: string }[] = [
  { id: 'A', nome: 'A · Barra azul com nomes', desc: 'Ícone e nome, item ativo em dourado (padrão)' },
  { id: 'B', nome: 'B · Trilho fino + detalhe', desc: 'Só ícones; o item abre ao lado da lista' },
  { id: 'C', nome: 'C · Noite executiva', desc: 'Barra escura com degradê, combina com a Sala de Comando' },
]
export function lerLateral(): Lateral {
  try { const v = localStorage.getItem('nt-lateral'); return v === 'B' || v === 'C' ? v : 'A' } catch { return 'A' }
}
export function guardarLateral(l: Lateral) {
  try { localStorage.setItem('nt-lateral', l) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('nt-lateral'))
}
