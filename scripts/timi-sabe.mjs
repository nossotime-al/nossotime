// O que o Timi já foi treinado para saber, para a tela Memória do Timi do Time ADM (dono 28/12: "Tudo que o Timi já sabe fazer").
// Sai do próprio código do Timi a cada publicação (npm run build) e vai junto do site, em /timi-sabe.json: nunca fica velho.
// Só o que o app já traz dentro dele: perguntas decoradas com a resposta, as que ele busca na hora, os jeitos de pedir tarefa, as ações e o manual.
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { MANUAL, memoria } from './agente-carregar.mjs'
import { NA_HORA } from './timi-500.mjs'
import { OUTROS, PEDIDOS } from './timi-pedidos.mjs'

const { ACOES } = createRequire(import.meta.url)('../functions/timi.js')
export function oQueSabe() {
  const temas = new Map(), tema = (n) => { if (!temas.has(n)) temas.set(n, []); return temas.get(n) }
  for (const [n, l] of Object.entries(memoria.MEMORIA)) for (const [p, r] of l) tema(n).push({ p, r })
  for (const [n, [, de, l]] of Object.entries(NA_HORA)) for (const p of l) tema(n).push({ p, de })
  const manual = new Map(); for (const f of MANUAL) { if (!manual.has(f.grupo)) manual.set(f.grupo, []); manual.get(f.grupo).push({ p: f.nome, r: f.texto }) }
  return {
    perguntas: [...temas].map(([nome, itens]) => ({ nome, itens })),
    pedidos: Object.entries(PEDIDOS).map(([nome, l]) => ({ nome, itens: l.trim().split('\n').map((x) => x.split('|').map((y) => y.trim())).map(([p, , r]) => ({ p, r })) })).concat(Object.entries(OUTROS).map(([nome, l]) => ({ nome, itens: l.map(([p]) => ({ p })) }))),
    funcoes: [...manual].map(([nome, itens]) => ({ nome, itens })),
    acoes: Object.values(ACOES).map((t) => t.split(/[;(]/)[0]).map((t) => (t.includes('"') ? t.split(',')[0] : t).trim()),
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = oQueSabe(), n = (l) => l.reduce((a, g) => a + g.itens.length, 0)
  if (n(s.perguntas) < 500 || n(s.pedidos) < 400 || n(s.funcoes) < 60 || JSON.stringify(s).includes('undefined')) { console.error('A lista do que o Timi sabe saiu incompleta.'); process.exit(1) }
  writeFileSync(new URL('../public/timi-sabe.json', import.meta.url), JSON.stringify(s))
  console.log(`O que o Timi sabe: ${n(s.perguntas)} perguntas, ${n(s.pedidos)} pedidos, ${n(s.funcoes)} funções, ${s.acoes.length} ações.`)
}
