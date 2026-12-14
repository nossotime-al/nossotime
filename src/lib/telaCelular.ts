/** B3-07 (dono 07/12): 3 telas de início no celular; cada pessoa escolhe em Configurações. A é o padrão. */
export type TelaCelular = 'A' | 'B' | 'C'
export const TELAS_CELULAR: { id: TelaCelular; nome: string; desc: string }[] = [
  { id: 'A', nome: 'A · Foco do dia (padrão)', desc: 'O que pede você em cima, cada coisa com o botão de agir' },
  { id: 'B', nome: 'B · Abas e cartões deslizantes', desc: 'Uma coisa por vez; deslize para a próxima' },
  { id: 'C', nome: 'C · Mosaico de botões', desc: 'Botões grandes e coloridos com os números' },
]
/* dono 14/12 ("só quero os 3 modelos e as cores"): a escolha "Tela do celular" saiu de Configurações. O início do
   celular é sempre o A, que é o que muda com o modelo (Aurora, Cockpit ou Marca). A escolha antiga fica guardada, sem uso. */
export function lerTelaCelular(): TelaCelular { return 'A' }
export function guardarTelaCelular(t: TelaCelular) {
  try { localStorage.setItem('nt-tela-celular', t) } catch { /* sem armazenamento */ }
  dispatchEvent(new Event('nt-tela-celular'))
}
