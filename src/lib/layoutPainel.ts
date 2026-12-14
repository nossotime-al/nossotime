/* Os 2 layouts aprovados pelo dono para o Painel (01/12): Cockpit vivo e Mosaico.
   Cada pessoa escolhe o seu; fica guardado no aparelho e vale no celular e no computador. */
export type LayoutPainel = 'cockpit' | 'mosaico'
export const LAYOUTS_PAINEL: { id: LayoutPainel; nome: string; desc: string }[] = [
  { id: 'cockpit', nome: 'Cockpit vivo', desc: 'Resumo inteligente, anel de ritmo e blocos azul-escuros (padrão)' },
  { id: 'mosaico', nome: 'Mosaico', desc: 'Cada bloco em uma cor viva e menu flutuando embaixo' },
]
/* dono 14/12: "Layout do painel" saiu de Configurações; o painel segue só o modelo escolhido (Aurora, Cockpit ou Marca). */
export function lerLayoutPainel(): LayoutPainel { return 'cockpit' }
export function aplicarLayoutPainel(l = lerLayoutPainel()) { document.documentElement.dataset.layout = l }
export function guardarLayoutPainel(l: LayoutPainel) { try { localStorage.setItem('nt-layout', l) } catch { /* sem armazenamento */ } aplicarLayoutPainel(l) }
