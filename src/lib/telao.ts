/*
 * O que cada assunto de "O que eu acompanho" leva para o telão (dono 24/12 14h52), e o desenho do caminho dele.
 * Contas puras, conferidas pela trava em scripts/travas.mjs. Nada é inventado: sem duas leituras e sem meta, não há traço.
 */
export type NoTelao = {
  k: string; tipo: string; nome: string; valor: string; tom: 'ruim' | 'atencao' | 'bom' | ''; situacao: string; frase: string; acao: string; mudou: boolean
  /** as leituras guardadas, por data */ linha: { t: number; v: number }[]
  /** a meta: onde fica e o que escrever ao lado */ alvo?: { v: number; t: number; txt: string; ate: string }
}
type P = [number, number]
export function tracoDoTelao({ linha, alvo }: Pick<NoTelao, 'linha' | 'alvo'>, w: number, h: number): { pontos: P[]; agora: P; alvo?: P } | null {
  const l = [...linha].sort((a, b) => a.t - b.t)
  if (!l.length || (l.length < 2 && !alvo)) return null
  const vs = [...l.map((p) => p.v), ...(alvo ? [alvo.v] : [])], mn = Math.min(...vs), r = Math.max(...vs) - mn || 1, sobra = h * 0.12
  const y = (v: number) => h - sobra - ((v - mn) / r) * (h - sobra * 2), ini = l[0].t, ult = l[l.length - 1]
  // com meta, o lugar de hoje é o tempo que já passou; nunca colado na beirada, para dar para ver o que andou e o que falta
  const fim = w * (alvo ? Math.max(0.14, Math.min(0.72, (ult.t - ini) / Math.max(1, alvo.t - ini))) : 0.94)
  const pontos = (l.length > 1 ? l : [l[0], l[0]]).map((p, i, a): P => [ult.t > ini ? ((p.t - ini) / (ult.t - ini)) * fim : (i / (a.length - 1)) * fim, y(p.v)])
  return { pontos, agora: pontos[pontos.length - 1], ...(alvo ? { alvo: [w * 0.94, y(alvo.v)] as P } : {}) }
}
export const caminhoSuave = (p: P[]) => p.reduce((s, [x, y], i) => { if (!i) return `M${x},${y}`; const [a, b] = p[i - 1], m = (a + x) / 2; return `${s}C${m},${b} ${m},${y} ${x},${y}` }, '')
