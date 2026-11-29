import { defineConfig } from 'vite'
import { seguranca } from './seguranca.vite'

// Número da versão desta publicação: o app compara com o versao.json para avisar que há versão nova.
const VERSAO = new Date().toISOString()

export default defineConfig({
  base: './',
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  plugins: [seguranca(), { name: 'versao', generateBundle() { this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify({ v: VERSAO }) }) } }],
})
