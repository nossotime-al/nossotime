/*
 * 23/12 (dono: "Coloque no app os dados novos e coloque na coleta por SP"): formato comum das páginas novas de dados.
 * Cada robô novo devolve blocos prontos (números grandes, barras e observação) e uma tela só (src/telas/PainelOficial.tsx)
 * mostra todos. Assim fonte nova não precisa de tela própria, e todas ficam iguais.
 *   blocos: [{ titulo, nota, kpis: [{ v, r, ruim }], barras: [{ nome, n, txt, sub }] }]
 * Regra do dono (23/12): só entra fonte oficial do órgão (arquivo, painel ou API). Notícia não é fonte.
 */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const CABECALHO = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const br = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas })
/** "RIO LARGO" → "Rio Largo"; "BARRA DE SAO MIGUEL" → "Barra de Sao Miguel". */
const titulo = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/(^|[\s'(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Do|Dos|Da|Das|E) /g, (x) => x.toLowerCase())
/** "+12%" ou "−7%" contra o ano anterior; null sem base. */
const variacao = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null)
const contra = (a, b, ano) => { const v = variacao(a, b); return v == null ? '' : v === 0 ? `, igual a ${ano}` : `, ${Math.abs(v)}% ${v > 0 ? 'a mais' : 'a menos'} que em ${ano}` }
/** Conta por chave → as maiores primeiro. */
function maiores(linhas, chave, valor, quantas = 10) {
  const m = new Map()
  for (const l of linhas) { const k = chave(l); if (k) m.set(k, (m.get(k) || 0) + valor(l)) }
  return [...m].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, quantas).map(([nome, n]) => ({ nome, n }))
}
/** Leitura feita uma vez para todos os clientes da mesma rodada (sai da memória depois de 20 minutos). */
const lidas = new Map()
function umaVez(chave, ler) {
  if (!lidas.has(chave)) {
    const solta = () => setTimeout(() => lidas.delete(chave), 20 * 60e3).unref()
    lidas.set(chave, ler().then((v) => { solta(); return v }, (e) => { lidas.delete(chave); throw e }))
  }
  return lidas.get(chave)
}
const esquecer = () => lidas.clear()
async function pegar(url, { ms = 120e3, tentativas = 3, buscar = fetch } = {}) {
  let erro
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await buscar(url, { headers: CABECALHO, signal: AbortSignal.timeout(ms) })
      if (!r.ok) throw new Error(`o site respondeu ${r.status}`)
      return r
    } catch (x) { erro = x; if (i < tentativas - 1) await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))) }
  }
  throw erro
}

module.exports = { MESES, CABECALHO, sem, num, br, titulo, variacao, contra, maiores, umaVez, esquecer, pegar }
