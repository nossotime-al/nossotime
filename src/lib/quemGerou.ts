/*
 * Identificação de quem gerou um arquivo (dono 15/12: "em todos os relatórios que gerar PDF e planilhas terá a
 * identificação de quem gerou gravada nas bordas"). Nome, e-mail, data e hora de quem está logado.
 * Usada pelo PDF (src/lib/pdfDaFolha.ts, nas 4 bordas de cada página) e pela planilha (src/lib/planilha.ts,
 * cabeçalho e rodapé de cada aba). Trava: scripts/travas.mjs.
 */
import { auth } from './firebase'

/** data e hora de Brasília (igual ao resto do app), mesmo com o aparelho em outro fuso */
export const dataHora = (em: number) => new Date(em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')

/** "Nome · e-mail" de quem está logado (vazio se ninguém). */
export function quemEsta(): string {
  const u = auth.currentUser
  if (!u) return ''
  return [u.displayName?.trim(), u.email].filter(Boolean).join(' · ')
}

/** "Gerado por Nome · e-mail · 15/12/2026 14:30" */
export function carimboDeQuem(em = Date.now(), quem = quemEsta()): string {
  return `Gerado por ${quem || 'pessoa não identificada'} · ${dataHora(em)}`
}

/** Fundo de marca d'água (texto em diagonal repetido) para usar em backgroundImage. */
export function fundoMarcaDagua(texto: string, opacidade = 0.16): string {
  const t = texto.replace(/[<>&"]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><text x="0" y="130" transform="rotate(-24 210 110)" font-family="Inter,Arial,sans-serif" font-size="13" fill="rgb(128,128,128)" fill-opacity="${opacidade}">${t}</text></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
