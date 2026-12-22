/*
 * Senha de 6 dígitos guardada e conferida só pelo servidor (dono 14/12: "Sim para o banco com senha",
 * escolheu "Proteger a senha e o botão").
 *
 * Antes, a própria conta lia e regravava pins/{uid} direto do aparelho: quem pegasse um aparelho já logado
 * trocava a senha por fora (ou lia o resumo e testava as senhas fora do app) e passava por qualquer pedido de senha.
 * Agora o banco não deixa o aparelho ler nem gravar pins/{uid} (só "criado_em", para saber se já tem senha).
 * Tudo passa por esta função HTTP "senhaSeis" (crachá/ID token no Authorization):
 *  - { acao: 'criar', pin }             cria a PRIMEIRA senha; se já existe, recusa (trocar pede a atual);
 *  - { acao: 'trocar', atual, nova }    troca com a senha atual; quem esqueceu troca logo depois de entrar de novo
 *                                       com a senha de login (entrada de até 5 minutos), sem a atual;
 *  - { acao: 'conferir', pin }          confere (trava de 5 erros do servidor, a mesma do apagar vistoria);
 *  - { acao: 'padrao', pin, inst, perfil }  "Configurar ação padrão" do painel, feito aqui depois da senha;
 *  - { acao: 'padraoSala', pin }        "Configurar ação padrão" da Sala.
 * Na entrada do dono como outra pessoa ("Entrar como") vale a senha DO DONO e nunca se cria nem troca a da pessoa.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')
const { conferirPin, donoDaSenha } = require('./apagar')

const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeresolve.site', 'https://www.timeresolve.site', 'https://timeadm.site', 'https://www.timeadm.site']
const ITER = 200_000
const RECENTE_S = 5 * 60
const PERFIS = ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete_secretario', 'servidor']
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const pinOk = (x) => typeof x === 'string' && /^\d{6}$/.test(x)
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

function validarNova(pin) {
  if (!pinOk(pin)) throw erro(400, 'A senha tem que ter 6 números.')
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw erro(400, 'Escolha uma senha menos óbvia (sem 111111 nem 123456).')
}
function resumo(pin) {
  const salt = crypto.randomBytes(16)
  return { hash: crypto.pbkdf2Sync(pin, salt, ITER, 32, 'sha256').toString('hex'), salt: salt.toString('hex'), iter: ITER, criado_em: Date.now() }
}
const semEspelho = (u, msg) => { if (u.espelho) throw erro(403, msg) }

async function criar(db, u, pin) {
  semEspelho(u, 'Na entrada como outra pessoa, use a sua senha de 6 dígitos de dono.')
  validarNova(pin)
  const novo = resumo(pin)
  let ja = false
  // só cria se ainda não existe: quem já tem senha só troca dizendo a atual
  await db.ref(`pins/${u.uid}`).transaction((v) => { if (v && v.hash) { ja = true; return } return novo })
  if (ja) throw erro(409, 'Você já tem senha de 6 dígitos. Para mudar, use "Trocar" e digite a atual.')
  await db.ref(`seguranca/pin_erros/${u.uid}`).remove()
  return { ok: true }
}

async function trocar(db, u, atual, nova) {
  semEspelho(u, 'Na entrada como outra pessoa não dá para trocar a senha da pessoa.')
  validarNova(nova)
  const recente = Number(u.auth_time) > 0 && Date.now() / 1000 - Number(u.auth_time) <= RECENTE_S
  if (pinOk(atual)) await conferirPin(db, u.uid, atual)
  else if (!recente) throw Object.assign(erro(403, 'Digite a senha de 6 dígitos atual, ou entre de novo com a senha de login para criar outra.'), { precisaEntrar: true })
  await db.ref(`pins/${u.uid}`).set(resumo(nova))
  await db.ref(`seguranca/pin_erros/${u.uid}`).remove()
  return { ok: true }
}

/** O mesmo dado (tipo, órgão e referência) só entra uma vez no painel. Igual a chaveFixado do app (src/lib/meuPainel.ts). */
const chaveFixado = (f) => `${f && f.tipo}|${f && f.org}|${(f && f.ref) ?? ''}`
/** Igual a voltarPadrao do app: volta ordem, tamanho e blocos tirados à tela padrão do perfil; o que a pessoa adicionou continua. */
function painelPadrao(c, padrao) {
  c = c || {}; padrao = padrao || {}
  const tem = new Set(Object.values(c.fixados || {}).map(chaveFixado))
  const doPadrao = Object.fromEntries(Object.entries(padrao.fixados || {}).filter(([, f]) => !tem.has(chaveFixado(f))))
  return JSON.parse(JSON.stringify({ ...padrao, fixados: { ...doPadrao, ...(c.fixados || {}) }, sala: c.sala ?? padrao.sala }))
}

async function padrao(db, u, pin, inst, perfil) {
  if (!idOk(inst) || !PERFIS.includes(perfil)) throw erro(400, 'Pedido inválido.')
  await require('./apagar').conferirSenhaDe(db, u, pin)
  const [sc, sp] = await Promise.all([db.ref(`paineis/${u.uid}`).get(), db.ref(`instituicoes/${inst}/config/painel_padrao/${perfil}`).get()])
  await db.ref(`paineis/${u.uid}`).set(painelPadrao(sc.val(), sp.val()))
  return { ok: true }
}
async function padraoSala(db, u, pin) {
  await require('./apagar').conferirSenhaDe(db, u, pin)
  await db.ref(`paineis/${u.uid}`).update({ sala: null, sala_max: null })
  return { ok: true }
}

async function tratar(req, res) {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no app.' })
    const b = req.body || {}
    const db = admin.database()
    if (b.acao === 'criar') return res.json(await criar(db, u, b.pin))
    if (b.acao === 'trocar') return res.json(await trocar(db, u, b.atual, b.nova))
    if (!pinOk(b.pin) && !u.espelho) return res.status(400).json({ erro: 'Digite os 6 números da senha.' }) // dentro da entrada pelo Time ADM, sem senha
    if (b.acao === 'conferir') { await require('./apagar').conferirSenhaDe(db, u, b.pin); return res.json({ ok: true }) }
    if (b.acao === 'padrao') return res.json(await padrao(db, u, b.pin, b.inst, b.perfil))
    if (b.acao === 'padraoSala') return res.json(await padraoSala(db, u, b.pin))
    return res.status(400).json({ erro: 'Pedido inválido.' })
  } catch (e) {
    if (!e.codigo) console.error('senhaSeis', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'Não deu para conferir a senha agora. Tente de novo em instantes.', ...(e.semPin ? { codigo: 'sem-pin' } : {}), ...(e.precisaEntrar ? { codigo: 'entrar-de-novo' } : {}) })
  }
}

functions.http('senhaSeis', tratar)

module.exports = { tratar, painelPadrao, chaveFixado }
