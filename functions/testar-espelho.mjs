// 13/12 (dono): robô da "Entrar como". Roda as funções de verdade (entrarComo, passeUnico, apagar, vigias)
// com banco e login de mentira, sem instalar nada e sem tocar no banco de verdade. Chamado por scripts/trava-espelho.mjs.
import Module from 'node:module'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
const require = Module.createRequire(new URL('./index.js', import.meta.url))
// ---- banco de mentira ----
const dados = {}
const partes = (p) => p.split('/').filter(Boolean)
const ler = (p) => partes(p).reduce((o, k) => (o == null ? undefined : o[k]), dados)
function gravar(p, v) {
  const ks = partes(p); let o = dados
  for (const k of ks.slice(0, -1)) { if (typeof o[k] !== 'object' || o[k] == null) o[k] = {}; o = o[k] }
  if (v == null) delete o[ks.at(-1)]; else o[ks.at(-1)] = structuredClone(v)
}
let seq = 0
const snap = (v) => ({ val: () => (v === undefined ? null : structuredClone(v)), exists: () => v != null })
function ref(p = '') {
  return {
    get: async () => snap(ler(p)),
    set: async (v) => gravar(p, v),
    remove: async () => gravar(p, null),
    update: async (m) => { for (const [k, v] of Object.entries(m)) gravar((p ? p + '/' : '') + k, v) },
    push: (v) => { const key = 'k' + String(++seq).padStart(6, '0'); if (v !== undefined) gravar(p + '/' + key, v); return { key } },
    child: (c) => ref(p + '/' + c),
    transaction: async (fn) => gravar(p, fn(structuredClone(ler(p)) ?? null)),
    orderByKey: () => ref(p), limitToFirst: () => ref(p), endAt: () => ref(p), orderByChild: () => ref(p),
  }
}
// ---- login de mentira ----
const contas = { DONO: { email: 'bene.jr84@gmail.com', disabled: false }, ana: { email: 'ana@x', disabled: false }, beto: { email: 'b@x', disabled: true } }
const tokens = {}
const criados = []
const revogados = []
const auth = {
  verifyIdToken: async (t) => { if (!tokens[t]) throw new Error('x'); return tokens[t] },
  getUser: async (uid) => { if (!contas[uid]) throw new Error('nf'); return { uid, ...contas[uid] } },
  createCustomToken: async (uid, claims) => { criados.push({ uid, claims }); return 'TOKEN-' + uid },
  revokeRefreshTokens: async (uid) => revogados.push(uid),
}
const handlers = {}
const falsos = {
  '@google-cloud/functions-framework': { http: (n, f) => (handlers[n] = f), cloudEvent: () => {} },
  'firebase-admin': { database: () => ({ ref }), auth: () => auth, initializeApp: () => {}, apps: [1], messaging: () => ({}) },
}
const orig = Module._load
Module._load = function (req, ...r) { return falsos[req] ?? orig.call(this, req, ...r) }
require('./espelho.js'); require('./passe.js')
const { apagar, donoDaSenha } = require('./apagar.js')
// ---- chamar a função como o app chama ----
async function chamar(nome, corpo, token, origem = 'https://timeadm.site') {
  let status = 200, json = null; const cab = {}
  const res = { set: (k, v) => (cab[k] = v), status: (s) => { status = s; return res }, json: (j) => { json = j; return res }, send: () => res }
  await handlers[nome]({ method: 'POST', body: corpo, get: (h) => (h === 'Origin' ? origem : h === 'Authorization' ? (token ? 'Bearer ' + token : '') : '') }, res)
  return { status, json, cab }
}
function pin(uid, valor) { const salt = crypto.randomBytes(16); gravar(`pins/${uid}`, { salt: salt.toString('hex'), iter: 1000, hash: crypto.pbkdf2Sync(valor, salt, 1000, 32, 'sha256').toString('hex') }) }
pin('DONO', '123456'); pin('ana', '999999')
gravar('orgaos/ORG1/usuarios/ana', { nome: 'Ana Souza', role: 'vistoriador', ativo: true })
gravar('instituicoes/INST/orgaos/SMS/membros/ana', { nome: 'Ana Souza', tipo: 'chefe', ativo: true })
tokens.tDono = { uid: 'DONO', email: 'bene.jr84@gmail.com', email_verified: true }
tokens.tDonoSemVerificar = { uid: 'DONO', email: 'bene.jr84@gmail.com', email_verified: false }
tokens.tAna = { uid: 'ana', email: 'ana@x', email_verified: true }
let ok = 0; const t = async (nome, f) => { await f(); ok++; console.log('ok', nome) }

await t('só o dono abre', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '123456' }, 'tAna')).status, 403)
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '123456' }, 'tDonoSemVerificar')).status, 403)
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '123456' }, '')).status, 401)
})
await t('senha errada não abre e conta tentativa', async () => {
  const r = await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '000000' }, 'tDono')
  assert.equal(r.status, 403); assert.match(r.json.erro, /errada/); assert.equal(ler('seguranca/pin_erros/DONO').n, 1)
  assert.equal(ler('seguranca/espelho'), undefined)
})
await t('a senha da pessoa não serve', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '999999' }, 'tDono')).status, 403)
})
await t('pessoa fora da secretaria, bloqueada ou o próprio dono: recusa sem gastar tentativa', async () => {
  const antes = ler('seguranca/pin_erros/DONO').n
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'OUTRA', pin: '000000' }, 'tDono')).status, 404)
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'beto', app: 'op', org: 'ORG1', pin: '000000' }, 'tDono')).status, 409)
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'DONO', app: 'op', org: 'ORG1', pin: '000000' }, 'tDono')).status, 400)
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: '../x', app: 'op', org: 'ORG1', pin: '123456' }, 'tDono')).status, 400)
  assert.equal(ler('seguranca/pin_erros/DONO').n, antes)
})
let codigo, espelho
await t('abre: passe marcado, registro e entrada aberta', async () => {
  const r = await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '123456' }, 'tDono')
  assert.equal(r.status, 200); codigo = r.json.codigo; assert.match(codigo, /^[a-f0-9]{48}$/)
  const p = ler(`passes/${codigo}`); assert.equal(p.uid, 'ana'); espelho = p.espelho
  assert.equal(espelho.por, 'DONO'); assert.ok(espelho.ate - Date.now() > 59 * 60e3 && espelho.ate - Date.now() <= 60 * 60e3)
  const reg = ler(`seguranca/espelho/${espelho.id}`); assert.equal(reg.alvo, 'ana'); assert.equal(reg.alvo_nome, 'Ana Souza'); assert.equal(reg.app, 'op')
  assert.ok(ler(`seguranca/espelho_ativo/ana/${espelho.id}`))
  assert.equal(ler('seguranca/pin_erros/DONO'), undefined, 'acerto zera as tentativas')
  assert.equal(r.cab['Access-Control-Allow-Origin'], 'https://timeadm.site')
})
await t('o passe vira entrada marcada, uma vez só', async () => {
  const r = await chamar('passeUnico', { codigo }, '', 'https://timeemcampo.site')
  assert.equal(r.json.token, 'TOKEN-ana'); assert.deepEqual(criados.at(-1).claims, { espelho })
  assert.equal((await chamar('passeUnico', { codigo }, '', 'https://timeemcampo.site')).status, 410)
})
tokens.tEsp = { uid: 'ana', email: 'ana@x', email_verified: true, espelho }
await t('de dentro da entrada não abre outra', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'nt', inst: 'INST', org: 'SMS', pin: '123456' }, 'tEsp')).status, 403)
})
await t('"Ir para o outro" mantém a marca e o prazo', async () => {
  const r = await chamar('passeUnico', {}, 'tEsp', 'https://timeemcampo.site')
  assert.deepEqual(ler(`passes/${r.json.codigo}`).espelho, espelho)
  const r2 = await chamar('passeUnico', { codigo: r.json.codigo }, '', 'https://nossotime.site')
  assert.deepEqual(criados.at(-1).claims, { espelho }); assert.equal(r2.json.token, 'TOKEN-ana')
})
await t('pedido de senha dentro da entrada confere a do dono', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'pin', pin: '123456' }, 'tEsp')).status, 200)
  assert.equal((await chamar('entrarComo', { acao: 'pin', pin: '999999' }, 'tEsp')).status, 403)
  assert.equal(donoDaSenha(tokens.tEsp), 'DONO'); assert.equal(donoDaSenha(tokens.tAna), 'ana')
  gravar('seguranca/pin_erros/DONO', null)
})
await t('apagar vistoria dentro da entrada usa a senha do dono e só o que a pessoa pode', async () => {
  gravar('orgaos/ORG1/inspecoes/V1', { status: 'draft', owner: 'ana' })
  await assert.rejects(apagar({ ref }, tokens.tEsp, 'ORG1', 'V1', '999999'), /errada/)
  gravar('seguranca/pin_erros/DONO', null)
  await apagar({ ref }, tokens.tEsp, 'ORG1', 'V1', '123456'); assert.equal(ler('orgaos/ORG1/inspecoes/V1'), undefined)
  gravar('orgaos/ORG1/inspecoes/V2', { status: 'done', owner: 'x' })
  await assert.rejects(apagar({ ref }, tokens.tEsp, 'ORG1', 'V2', '123456'), /Só o ADM/)
})
await t('entrada vencida: nada de passe, senha ou apagar', async () => {
  const velho = { ...espelho, ate: Date.now() - 1 }
  tokens.tVelho = { uid: 'ana', email: 'ana@x', email_verified: true, espelho: velho }
  assert.equal((await chamar('passeUnico', {}, 'tVelho')).status, 401)
  assert.equal((await chamar('entrarComo', { acao: 'pin', pin: '123456' }, 'tVelho')).status, 403)
  assert.throws(() => donoDaSenha(tokens.tVelho), /terminou/)
  gravar('passes/abc123', { uid: 'ana', em: Date.now(), espelho: velho })
  assert.equal((await chamar('passeUnico', { codigo: 'abc123' }, '')).status, 410)
})
await t('sair grava o fim, fecha a entrada aberta e não derruba a pessoa', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'sair' }, 'tEsp')).status, 200)
  assert.ok(ler(`seguranca/espelho/${espelho.id}/fim`)); assert.equal(ler(`seguranca/espelho_ativo/ana/${espelho.id}`), undefined)
  assert.equal(revogados.length, 0)
  assert.equal((await chamar('entrarComo', { acao: 'sair' }, 'tAna')).status, 400)
})
await t('Nosso Time confere a secretaria da instituição', async () => {
  assert.equal((await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'nt', org: 'SMS', pin: '123456' }, 'tDono')).status, 400)
  const r = await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'nt', inst: 'INST', org: 'SMS', pin: '123456' }, 'tDono')
  assert.equal(r.status, 200); assert.equal(ler(`seguranca/espelho/${ler(`passes/${r.json.codigo}`).espelho.id}`).inst, 'INST')
})
console.log(`\n${ok} testes do servidor passaram`)
// ---- vigias: o registro e o aviso dizem quando foi durante a entrada do dono ----
const cloud = {}
falsos['@google-cloud/functions-framework'].cloudEvent = (n, f) => (cloud[n] = f)
falsos['./aparelhos'] = { tokensDe: async () => ({}) }
auth.getUserByEmail = async () => ({ uid: 'DONO' })
require('./vigias.js')
await t('vigia anota a ação feita durante a entrada do dono', async () => {
  // a limpeza de meses velhos sorteia 2% das vezes e o banco de mentira não filtra por data (apagava tudo): sorteio fixo no teste
  const sorteio = Math.random; Math.random = () => 0.5
  try {
  const r = await chamar('entrarComo', { acao: 'abrir', alvo: 'ana', app: 'op', org: 'ORG1', pin: '123456' }, 'tDono')
  const abertas = Object.keys(ler('seguranca/espelho_ativo/ana')); assert.ok(abertas.includes(ler(`passes/${r.json.codigo}`).espelho.id))
  gravar('orgaos/ORG1/usuarios/novo', { nome: 'Carlos', role: 'adm_operacao', ativo: true })
  await cloud.vigiaUsuarioOp({ ref: 'orgaos/ORG1/usuarios/novo', authtype: 'user', authid: 'ana', data: JSON.stringify({ data: null }) })
  const linhas = Object.values(Object.values(ler("auditoria") || {}).at(-1) || {})
  assert.ok(linhas.some((l) => abertas.includes(l.espelho) && /durante a entrada do dono/.test(l.resumo)))
  const al = Object.values(ler('seguranca/alertas')).at(-1)
  assert.ok(abertas.includes(al.espelho)); assert.match(al.texto, /enquanto você entrava/)
  // sem entrada aberta, nada muda
  gravar('orgaos/ORG1/usuarios/novo2', { nome: 'Dani', role: 'vistoriador', ativo: true })
  await cloud.vigiaUsuarioOp({ ref: 'orgaos/ORG1/usuarios/novo2', authtype: 'user', authid: 'zeca', data: JSON.stringify({ data: null }) })
  const ult = Object.values(Object.values(ler('auditoria')).at(-1)).at(-1)
  assert.equal(ult.espelho, undefined); assert.doesNotMatch(ult.resumo, /durante/)
  } finally { Math.random = sorteio }
})
console.log(`${ok} testes no total`)
