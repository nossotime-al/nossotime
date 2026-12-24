/** Nota da unidade pela vistoria: 0 (tudo bom) a 100 (tudo péssimo). Uma conta só para os cartões e para as fotos. */
export type VisitaNota = { rooms?: { situacao?: string }[]; summary?: { nivel?: string; pontos?: number; imediatas?: number } }
/** Visita antiga só com o resumo: ali os pontos eram uma soma, sem teto (chegavam a 417). Passou de 100, vale a nota que foi dada. */
const doResumo = (s: VisitaNota['summary']) => { const p = s?.pontos ?? 0; return p <= 100 ? p : s?.nivel === 'Boa' ? 20 : s?.nivel === 'Regular' ? 50 : 100 }
export const indice = (v: VisitaNota) => { const r = v.rooms ?? []; const aval = r.filter((a) => a.situacao).length; if (!aval) return doResumo(v.summary); return Math.round(((r.filter((a) => a.situacao === 'Regular').length + 2 * r.filter((a) => a.situacao === 'Péssimo').length) / (2 * aval)) * 100) }
export const notaDe = (p: number) => (p <= 20 ? 'Boa' : p <= 50 ? 'Regular' : 'Péssima')
export const corNota = (p: number) => (p <= 20 ? 'verde' : p <= 50 ? 'ouro' : 'verm')
