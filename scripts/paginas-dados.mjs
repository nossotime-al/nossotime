/*
 * Dono 27/12: no Time ADM, Conexões pergunta em qual página do painel o dado recebido entra. A lista de páginas que o servidor
 * oferece (functions/paginas-dados.json) sai daqui, da mesma lista FONTES da tela Dados públicos. Página nova: rodar
 * "node scripts/paginas-dados.mjs". Com --conferir só compara (as travas chamam assim) e falha se estiver desatualizada.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const t = readFileSync(new URL('../src/telas/DadosTela.tsx', import.meta.url), 'utf8')
const lista = (nome) => {
  const i = t.indexOf(`const ${nome} = [`)
  if (i < 0) throw new Error(`não achei a lista ${nome} em DadosTela.tsx`)
  const a = t.indexOf('[', i)
  const f = t.indexOf(nome === 'FONTES' ? '\n]' : ']', a) + (nome === 'FONTES' ? 2 : 1)
  return new Function('return ' + t.slice(a, f))()
}
const novo = JSON.stringify({
  paginas: lista('FONTES').filter((f) => !f.breve && f.id !== 'metas').map((f) => ({ id: f.id, nome: f.nome, assunto: f.assunto || 'Outros', ...(f.areas ? { areas: f.areas } : {}) })),
  por_area: lista('POR_AREA'), cauc_de: lista('CAUC_DE'), das_contas: lista('DAS_CONTAS'),
}, null, 1) + '\n'
const alvo = new URL('../functions/paginas-dados.json', import.meta.url)
if (process.argv.includes('--conferir')) {
  let atual = ''
  try { atual = readFileSync(alvo, 'utf8') } catch { /* ainda não existe */ }
  if (atual !== novo) { console.log('FALHOU functions/paginas-dados.json está diferente das páginas do app: rode node scripts/paginas-dados.mjs'); process.exit(1) }
  console.log('ok    A lista de páginas de Conexões é a mesma do app')
} else { writeFileSync(alvo, novo); console.log(`functions/paginas-dados.json: ${JSON.parse(novo).paginas.length} páginas`) }
