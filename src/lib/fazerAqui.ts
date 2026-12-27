/*
 * Dono 27/12: o balão do Timi perguntava "Quer que eu ajude a fechar?" sem botão de sim. Agora o balão só oferece o que a tela da demanda
 * deixa a pessoa fazer ali (fechar, pedir mais prazo), e o toque abre o passo nesta mesma tela. Quem decide o que pode é a tela (ItemTela).
 */
export type Fazer = 'fechar' | 'prazo'
export type PodeAqui = { id: string; fechar: boolean; prazo: boolean; monitoramento?: boolean }
const EV = 'nt-fazer-aqui'
let atual: PodeAqui | null = null
/** A tela da demanda diz o que dá para fazer nela; ao sair, limpa. */
export const registrarPodeAqui = (x: PodeAqui | null) => { atual = x }
export const podeAqui = (id?: string): PodeAqui | null => (id && atual?.id === id ? atual : null)
export const pedirFazer = (id: string, f: Fazer) => dispatchEvent(new CustomEvent(EV, { detail: { id, f } }))
export const ouvirFazer = (cb: (x: { id: string; f: Fazer }) => void) => { const h = (e: Event) => cb((e as CustomEvent).detail); addEventListener(EV, h); return () => removeEventListener(EV, h) }
