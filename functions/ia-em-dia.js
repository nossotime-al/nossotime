/* Vigia da análise (dono 16/12: "Veja a nossa análise" dava "Pedido inválido"; "corrija e trave para que o erro não volte").
 * Causa: quadros novos (Compras, Educação e merenda, Emprego, Segurança) entraram no código e no site, mas a função "ia"
 * no ar era de antes deles (só se publica pelo botão "Publicar regras e funções", opção ia). O servidor recusava o quadro.
 * Este vigia pergunta à função NO AR quais quadros ela conhece e compara com o código. Faltou algum: sai com código 2
 * (o workflow ia-em-dia.yml republica a função e confere de novo). Sem dependências: carrega ia.js com pacotes de mentira.
 * Rodar: node functions/ia-em-dia.js   (só lista: node functions/ia-em-dia.js --codigo) */
const Module = require('module')

const URL_IA = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/ia'
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({}), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  'adm-zip': function AdmZip() {},
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) {
  if (Object.prototype.hasOwnProperty.call(falsos, pedido)) return falsos[pedido]
  return carregar.call(this, pedido, ...resto)
}

const quadrosDoCodigo = () => Object.keys(require('./ia').QUADROS).sort()

async function quadrosNoAr() {
  const r = await fetch(URL_IA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'quadros' }) })
  const j = await r.json().catch(() => ({}))
  // função antiga (antes deste vigia) não conhece o pedido "quadros" e responde 400/401: conta como desatualizada
  if (!Array.isArray(j.quadros)) return null
  // 23/12: função no ar sem o "Pergunte a este dado" também conta como desatualizada (lista vazia = faltam todos)
  return Array.isArray(j.pedidos) && j.pedidos.includes('pergunta') && j.pedidos.includes('editar') ? j.quadros : []
}

async function main() {
  const codigo = quadrosDoCodigo()
  if (process.argv.includes('--codigo')) return console.log(codigo.join('\n'))
  const noAr = await quadrosNoAr()
  if (!noAr) {
    console.log(`FALTA a função "ia" no ar não responde a lista de quadros: está desatualizada (${codigo.length} quadros no código).`)
    process.exit(2)
  }
  const faltam = codigo.filter((q) => !noAr.includes(q))
  if (faltam.length) {
    console.log(`FALTA a função "ia" no ar não conhece ${faltam.length} quadro(s): ${faltam.join(', ')}. O botão da análise daria erro nesses painéis.`)
    process.exit(2)
  }
  console.log(`ok   a função "ia" no ar conhece os ${codigo.length} quadros do código.`)
}
main().catch((e) => { console.error('FALHA o vigia não conseguiu conferir:', e.message); process.exit(1) })
