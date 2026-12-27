// Os 500 pedidos de tarefa do dono (27/12 12h55 e 13h03: "veja o que ele sabe, e o que não sabe ensine"): para quem, o que é, até quando e a urgência.
// Não toca no banco nem na internet. Rodar: node scripts/testar-pedidos-timi.mjs (as travas também rodam). Pedido novo: uma linha em scripts/timi-pedidos.mjs.
import { fileURLToPath } from 'node:url'
import { AGORA, conversa } from './testar-agente.mjs'
import { OUTROS, PEDIDOS } from './timi-pedidos.mjs'

const casa = (a, q) => (q instanceof RegExp ? q.test(a) : a === q)
const quando = (t) => { if (!t) return ''; const d = new Date(t - 3 * 3600e3), z = (n) => String(n).padStart(2, '0'), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}${h === 18 && !m ? '' : ` ${h}${m ? ':' + z(m) : ''}`}` }
export function testarPedidos() {
  const falhas = [], relogio = Date.now, areas = {}; let total = 0
  const conta = (area, frase, veio, certo) => { total++; const a = (areas[area] ??= { total: 0, certos: 0 }); a.total++; if (veio === certo || veio === true) a.certos++; else falhas.push(`"${frase}"\n   certo: ${certo}\n   veio:  ${veio}`) }
  Date.now = () => AGORA
  try {
    for (const [area, linhas] of Object.entries(PEDIDOS)) for (const l of linhas.trim().split('\n')) {
      const [frase, quem, titulo, prazo = '', nivel = ''] = l.split('|').map((x) => x.trim()), { texto, j, v } = conversa([frase])[0]
      const veio = j && v && j.formato !== 'resposta' ? [j.acao ?? j.formato, j.pessoas.join(','), v.titulo ?? '', quando(j.prazo), j.nivel === 'normal' ? '' : j.nivel[0]].join(' | ') : `não montou: ${texto.split('\n')[0]}`
      // "amanhã de manhã", "em 48 horas": ele marca também a hora, e a lista só diz o dia
      const livre = !/ \d+(?::\d+)?$/.test(prazo) && /(?:manh[ãa](?!\p{L})|cedo|noite|tarde|horas)/iu.test(frase)
      conta(area, frase, livre ? veio.replace(/(\d\d\/\d\d) [\d:]+(?= \|)/, '$1') : veio, ['simples', quem, titulo, prazo, nivel].join(' | '))
    }
    for (const [area, l] of Object.entries(OUTROS)) for (const [frase, q] of l) {
      const { texto, j, v } = conversa([frase])[0], acao = typeof q === 'string' || q instanceof RegExp
      // dono 27/12: o que virou meta tem de sair como resposta, sem montar nada
      if (q.resposta) { conta(area, frase, (!j || j.formato === 'resposta') && q.resposta.test(texto) ? true : `${j?.acao ?? j?.formato} | ${texto.split('\n')[0]}`, `resposta | ${q.resposta}`); continue }
      const ok = v && (acao ? casa(j.acao ?? '', q) : j.formato === q.formato && (!q.titulo || casa(v.titulo ?? '', q.titulo)))
      conta(area, frase, ok ? true : v ? `${j.acao ?? j.formato} | ${v.titulo ?? ''}` : `não montou: ${texto.split('\n')[0]}`, acao ? String(q) : `${q.formato} | ${q.titulo}`)
    }
  } finally { Date.now = relogio }
  return { falhas, total, areas }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = testarPedidos()
  for (const f of r.falhas) console.error(f)
  for (const [a, { total, certos }] of Object.entries(r.areas)) console.log(`${certos} de ${total}  ${a}`)
  console.log(`${r.total - r.falhas.length} de ${r.total} pedidos certos.`); if (r.falhas.length) process.exit(1)
}
