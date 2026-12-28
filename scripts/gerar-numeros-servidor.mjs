/*
 * Gera functions/numeros-meta.gerado.js a partir das contas que a tela usa (src/lib/numerosServidor.ts): uma conta só para os dois lados.
 * Uso: node scripts/gerar-numeros-servidor.mjs           grava
 *      node scripts/gerar-numeros-servidor.mjs --confere  só confere se está em dia (usado pela trava)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const aqui = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), SAI = aqui('functions/numeros-meta.gerado.js')
const b = await rolldown({ input: aqui('src/lib/numerosServidor.ts'), external: (id) => !/^[./]/.test(id), treeshake: { moduleSideEffects: false }, platform: 'node', logLevel: 'silent', plugins: [{ name: 'sem-estilo', load: (id) => (/\.(css|svg|png|jpg|webp)/.test(id) ? { code: 'export default ""', moduleType: 'js' } : null) }] })
const { output } = await b.generate({ format: 'cjs', comments: false })
const codigo = '/* GERADO por scripts/gerar-numeros-servidor.mjs. Não mude aqui: mude na tela e gere de novo. */\n' + output[0].code.replace(/^\/\/#(end)?region.*\n/gm, '')
if (process.argv.includes('--confere')) {
  if (readFileSync(SAI, 'utf8') !== codigo) { console.error('functions/numeros-meta.gerado.js está velho: rode node scripts/gerar-numeros-servidor.mjs'); process.exit(1) }
} else { writeFileSync(SAI, codigo); console.log('gerado', SAI, codigo.length) }
