/*
 * Entrar como outra pessoa (pedido do dono, 13/12): "no Time ADM, entrar no perfil de qualquer cliente e usuário
 * como se estivesse logado nos acessos deles". No código o modo se chama "espelho" (no Nosso Time "visita" já é
 * o chefe entrando numa secretaria).
 *
 * Função HTTP "entrarComo" (POST, crachá = ID token no Authorization):
 *  - { acao: 'abrir', alvo, app: 'nt'|'op', org, inst?, pin }  (só o dono, com a senha de 6 dígitos DELE)
 *      confere o dono, a senha no servidor e se a pessoa tem acesso naquele app/secretaria; grava um passe de 1 uso
 *      (passes/{codigo}, 2 min, o mesmo do login único) com a marca "espelho" e devolve o código. O app de destino troca
 *      o passe por uma entrada que carrega a marca (custom claim "espelho"): o app mostra a faixa, não marca presença,
 *      não registra o celular para avisos, trava senha/2 etapas/senha de 6 dígitos da pessoa e fecha sozinho no fim.
 *  - { acao: 'pin', pin }   (de dentro da entrada) confere a senha de 6 dígitos do DONO, não a da pessoa.
 *  - { acao: 'sair' }       (de dentro da entrada) grava a hora de saída no registro.
 * Registro (só o servidor grava; o dono e a equipe do Time ADM leem pelo nó "seguranca"):
 *  - seguranca/espelho/{id}: quem entrou, como quem, em qual app e secretaria, início, fim e prazo. Guardado 24 meses.
 *  - seguranca/espelho_ativo/{uid}/{id}: entradas abertas agora; os vigias marcam nas ações sensíveis "durante a entrada do dono".
 * A entrada vale no máximo DURACAO; o app sai sozinho ao vencer e o servidor não gera passe novo de uma entrada vencida.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')
const { conferirPin } = require('./apagar')

const DONO = 'bene.jr84@gmail.com'
const DURACAO = 60 * 60e3
const MESES_GUARDADOS = 24
const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site', 'https://nossotime.site', 'https://www.nossotime.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site']
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const pinOk = (x) => typeof x === 'string' && /^\d{6}$/.test(x)
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

/** O crachá é do dono de verdade (e-mail conferido) e não é ele mesmo uma entrada como outra pessoa. */
const ehDono = (u) => Boolean(u && u.email === DONO && u.email_verified === true && !u.espelho)
/** Marca de entrada como outra pessoa ainda dentro do prazo (ou null). */
function espelhoValido(u) {
  const e = u && u.espelho
  return e && typeof e === 'object' && idOk(e.por) && idOk(e.id) && Number(e.ate) > Date.now() ? e : null
}

/** Onde a pessoa está no app escolhido. Devolve o cadastro (ou lança erro com a frase para o dono). */
async function cadastroDe(db, alvo, app, org, inst) {
  if (app === 'op') {
    const c = (await db.ref(`orgaos/${org}/usuarios/${alvo}`).get()).val()
    if (!c) throw erro(404, 'Esta pessoa não está nesta secretaria do Time em Campo.')
    return { nome: c.nome || c.email || '', papel: c.role || '', ativo: c.ativo === true }
  }
  if (!idOk(inst)) throw erro(400, 'Pedido inválido.')
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${alvo}`).get()).val()
  if (!m) throw erro(404, 'Esta pessoa não está nesta secretaria do Nosso Time.')
  return { nome: m.nome || m.email || '', papel: m.tipo || '', ativo: m.ativo === true }
}

async function abrir(db, u, corpo) {
  const { alvo, app, org, inst, pin } = corpo
  if (!ehDono(u)) throw erro(403, 'Só o dono do sistema entra como outra pessoa.')
  if (!idOk(alvo) || !idOk(org) || (app !== 'nt' && app !== 'op')) throw erro(400, 'Pedido inválido.')
  if (!pinOk(pin)) throw erro(400, 'Digite os 6 números da sua senha.')
  if (alvo === u.uid) throw erro(400, 'Essa conta já é a sua.')
  // a permissão e a pessoa vêm antes da senha: pedido sem sentido não gasta tentativa
  let pessoa
  try { pessoa = await admin.auth().getUser(alvo) } catch { throw erro(404, 'A conta desta pessoa não existe mais.') }
  if (pessoa.disabled) throw erro(409, 'A conta desta pessoa está bloqueada.')
  if (pessoa.email === DONO) throw erro(400, 'Essa conta já é a sua.')
  const cad = await cadastroDe(db, alvo, app, org, inst)
  await conferirPin(db, u.uid, pin)
  const agora = Date.now()
  const id = db.ref('seguranca/espelho').push().key
  const nome = String(cad.nome || pessoa.displayName || pessoa.email || '').slice(0, 80)
  const espelho = { por: u.uid, id, ate: agora + DURACAO, app, org, nome }
  const codigo = crypto.randomBytes(24).toString('hex')
  await db.ref().update({
    [`passes/${codigo}`]: { uid: alvo, em: agora, espelho },
    [`seguranca/espelho/${id}`]: {
      em: agora, ate: espelho.ate, por: u.uid, por_email: u.email, alvo, alvo_nome: nome, alvo_email: pessoa.email || '',
      papel: cad.papel, ativo: cad.ativo, app, org, inst: app === 'nt' ? inst : null,
    },
    [`seguranca/espelho_ativo/${alvo}/${id}`]: { ate: espelho.ate, por: u.uid, app, org },
  })
  // LGPD: o registro fica 24 meses (a chave do push cresce com o tempo, então os mais velhos vêm primeiro)
  if (Math.random() < 0.05) {
    const corte = agora - MESES_GUARDADOS * 30 * 864e5
    const velhos = (await db.ref('seguranca/espelho').orderByKey().limitToFirst(50).get()).val() || {}
    const fora = Object.entries(velhos).filter(([, v]) => !v || Number(v.em) < corte).map(([k]) => [`seguranca/espelho/${k}`, null])
    if (fora.length) await db.ref().update(Object.fromEntries(fora))
  }
  return { codigo, ate: espelho.ate, nome, ativo: cad.ativo }
}

/**
 * Pacotão (dono 21/12): o Time ADM clica num cliente e entra direto, vendo tudo como o chefe (governador/prefeito), sem senha
 * e sem login. A conta do dono logada direto nos apps não tem mais visão de ADM: só esta entrada marcada (adm: true) tem.
 * { acao: 'cliente', app: 'nt'|'op', org, inst? } -> passe de 1 uso para a própria conta do dono, com a marca e o prazo.
 */
async function cliente(db, u, corpo) {
  const { app, org, inst } = corpo
  if (!ehDono(u)) throw erro(403, 'Só o Time ADM entra nos clientes.')
  if (!idOk(org) || (app !== 'nt' && app !== 'op') || (app === 'nt' && !idOk(inst))) throw erro(400, 'Pedido inválido.')
  const existe = app === 'nt' ? (await db.ref(`instituicoes/${inst}/orgaos/${org}/config`).get()).exists() : (await db.ref(`orgaos/${org}/config`).get()).exists()
  if (!existe) throw erro(404, 'Este cliente não existe mais.')
  const agora = Date.now()
  const id = db.ref('seguranca/espelho').push().key
  const espelho = { por: u.uid, id, ate: agora + DURACAO, app, org, nome: 'Time ADM', adm: true, ...(app === 'nt' ? { inst } : {}) }
  const codigo = crypto.randomBytes(24).toString('hex')
  await db.ref().update({
    [`passes/${codigo}`]: { uid: u.uid, em: agora, espelho },
    [`seguranca/espelho/${id}`]: { em: agora, ate: espelho.ate, por: u.uid, por_email: u.email, alvo: u.uid, alvo_nome: 'Time ADM (cliente)', alvo_email: '', papel: 'adm', ativo: true, app, org, inst: app === 'nt' ? inst : null },
    [`seguranca/espelho_ativo/${u.uid}/${id}`]: { ate: espelho.ate, por: u.uid, app, org },
  })
  return { codigo, ate: espelho.ate, nome: 'Time ADM' }
}

async function sair(db, u) {
  const e = u && u.espelho
  if (!e || !idOk(e.id)) throw erro(400, 'Você não está entrando como outra pessoa.')
  await db.ref().update({
    [`seguranca/espelho/${e.id}/fim`]: Date.now(),
    [`seguranca/espelho_ativo/${u.uid}/${e.id}`]: null,
  })
  return { ok: true }
}

functions.http('entrarComo', async (req, res) => {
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
    const corpo = req.body || {}
    const db = admin.database()
    if (corpo.acao === 'abrir') return res.json(await abrir(db, u, corpo))
    if (corpo.acao === 'cliente') return res.json(await cliente(db, u, corpo))
    if (corpo.acao === 'sair') return res.json(await sair(db, u))
    if (corpo.acao === 'pin') {
      const e = espelhoValido(u)
      if (!e) return res.status(403).json({ erro: 'A entrada como outra pessoa terminou. Volte ao Time ADM.' })
      if (!pinOk(corpo.pin)) return res.status(400).json({ erro: 'Digite os 6 números da senha.' })
      await conferirPin(db, e.por, corpo.pin)
      return res.json({ ok: true })
    }
    return res.status(400).json({ erro: 'Pedido inválido.' })
  } catch (e) {
    if (!e.codigo) console.error('entrarComo', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'Não deu agora. Tente de novo em instantes.', ...(e.semPin ? { codigo: 'sem-pin' } : {}) })
  }
})

module.exports = { ehDono, espelhoValido, DURACAO, cliente }
