/* Números com segurança (10/12): um dado que chega vazio do banco nunca derruba a tela.
   numBR(5000) = "5.000"; numBR(undefined) = "-" (ou o texto de "vazio" que a tela pedir). */
export function numBR(v: unknown, o?: Intl.NumberFormatOptions, vazio = '-'): string {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) return vazio
  try { return n.toLocaleString('pt-BR', o) } catch { return String(n) }
}
