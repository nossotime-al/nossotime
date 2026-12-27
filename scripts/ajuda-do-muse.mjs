// Copia os textos do "?" (src/lib/ajuda.ts) para functions/ajuda.json, que o Muse usa para explicar os botões (functions/muse.js).
// Rodar depois de mudar um texto: node scripts/ajuda-do-muse.mjs   (com --conferir só avisa se ficou diferente)
import { readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const js = stripTypeScriptTypes(readFileSync(new URL('../src/lib/ajuda.ts', import.meta.url), 'utf8')), destino = new URL('../functions/ajuda.json', import.meta.url)
const { AJUDA } = await import('data:text/javascript,' + encodeURIComponent(js)), novo = JSON.stringify(AJUDA, null, 1) + '\n'
if (!process.argv.includes('--conferir')) writeFileSync(destino, novo)
else if (readFileSync(destino, 'utf8') !== novo) { console.error('functions/ajuda.json está diferente de src/lib/ajuda.ts: rode node scripts/ajuda-do-muse.mjs'); process.exit(1) }
