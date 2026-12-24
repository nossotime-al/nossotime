import type { KeyboardEvent } from 'react'

/** Bloco que não é botão (número, barra, semáforo, ponto do mapa) respondendo ao toque e ao teclado, sem mudar em nada a cara dele. */
export const toque = (f?: () => void) => (f ? {
  role: 'button', tabIndex: 0, onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); f() },
  onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f() } },
} : {})
