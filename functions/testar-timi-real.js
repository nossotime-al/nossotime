/* Teste de verdade do Timi com a Meta (dono 26/12: "vamos configurar primeiro o Timi"). Usa a chave MUSE_CHAVE dos segredos do GitHub.
 * Passa pelo mesmo código do app (comandoVoz + ia), com pessoas inventadas e sem tocar no banco, nem publicar nada. Só a Meta é chamada.
 * Rodar: MUSE_CHAVE=... node functions/testar-timi-real.js (ou o workflow "Testar o Timi com a Meta") */
const Module = require('module')

if (!process.env.MUSE_CHAVE) {
  console.log('::notice title=Timi::SEM CHAVE: falta salvar o segredo MUSE_CHAVE no GitHub.')
  process.exit(0)
}
const banco = new Map()
const ref = (p) => ({
  get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }),
  set: async (v) => { banco.set(p, v) },
  child: (c) => ref(`${p}/${c}`),
  transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) },
})
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  'adm-zip': function AdmZip() {},
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) { return Object.prototype.hasOwnProperty.call(falsos, pedido) ? falsos[pedido] : carregar.call(this, pedido, ...resto) }

banco.set('instituicoes/teste/gabinete/x', true) // quem pede no teste é um gabinete inventado
// a reserva fica desligada aqui: se a Meta falhar, o teste tem que mostrar o motivo
process.env.GEMINI_CHAVE = 'desligada'
let daMeta = ''
const buscar = global.fetch
global.fetch = async (url, op) => {
  if (!String(url).startsWith('https://api.meta.ai/')) return { ok: false, status: 503, json: async () => ({ error: { message: 'reserva desligada no teste' } }) }
  const r = await buscar(url, op)
  if (!r.ok) daMeta = `HTTP ${r.status}: ${(await r.clone().text()).slice(0, 400)}`
  return r
}

const { comLimite } = require('./ia')
const { comandoVoz } = require('./comandoVoz')
const pessoas = [{ id: 'p1', nome: 'Ana Souza', cargo: 'Diretora de Saúde' }, { id: 'p2', nome: 'Carlos Lima', cargo: 'Diretor de Obras' }]
;(async () => {
  const inicio = Date.now()
  const r = await comandoVoz({ u: { email: 'teste@example.com', email_verified: true, uid: 'x' }, inst: 'teste', org: 'o1', comLimite,
    corpo: { pessoas, texto: 'Pede para a Ana levantar o estoque de vacinas dos postos até sexta-feira às 18 horas, é urgente.' } })
  const mes = [...banco.entries()].find(([k]) => /consumo_ia\/meses\/[\d-]+$/.test(k))?.[1]
  if (!mes?.por_ia?.muse?.chamadas) throw new Error('a Meta não montou o comando')
  if (r.pessoas?.join() !== 'p1' || !r.titulo || !r.prazo) throw new Error('o Timi entendeu errado: ' + JSON.stringify(r))
  console.log(JSON.stringify(r, null, 2))
  console.log(`::notice title=Timi::FUNCIONOU em ${((Date.now() - inicio) / 1000).toFixed(1)} s, custo R$ ${mes.reais.toFixed(4)}: "${r.titulo}", prazo ${r.prazo}`)
  process.exit(0)
})().catch((e) => {
  console.log(`::error title=Timi::${(e.message + ' | ' + daMeta).split(process.env.MUSE_CHAVE).join('***').replace(/\s+/g, ' ')}`)
  process.exit(1)
})
