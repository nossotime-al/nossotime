/*
 * Apagar vistoria (pedido do dono, 11/12, Time em Campo):
 *  - o vistoriador apaga o rascunho que ELE começou;
 *  - depois de publicada (concluída), só o ADM da secretaria apaga;
 *  - todo apagar de vistoria pede a senha de 6 dígitos (pins/{uid}, a mesma dos três apps).
 * O banco não deixa mais apagar orgaos/{org}/inspecoes/{id} direto do aparelho (nem o ADM, nem o dono): o único
 * caminho é esta função, que confere quem é, o que pode apagar e a senha, e então move a vistoria para a lixeira
 * da secretaria (30 dias; o ADM restaura nos Acessos). Fotos, pendências e relatórios ficam, para a volta funcionar.
 *
 * Função HTTP "apagarVistoria": POST { tipo: 'apagar', org, id, pin } ou { tipo: 'conferir', pin } (rascunho que
 * só existe no aparelho: só confere a senha). Crachá (ID token) no Authorization.
 * Trava de tentativas do servidor em seguranca/pin_erros/{uid} (o app não lê nem grava): 5 erros, 1 minuto,
 * dobrando até 30. A trava que os apps já gravam em pins/{uid}/erros também vale.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')

const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeresolve.site', 'https://www.timeresolve.site', 'https://timeadm.site', 'https://www.timeadm.site']
const DONO = 'bene.jr84@gmail.com'
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const pinOk = (x) => typeof x === 'string' && /^\d{6}$/.test(x)
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

/**
 * Dono de quem é a senha de 6 dígitos pedida agora. Na entrada do dono como outra pessoa (marca "espelho",
 * ver espelho.js) vale a senha DO DONO, não a da pessoa; entrada vencida não apaga nada.
 */
function donoDaSenha(u) {
  const e = u && u.espelho
  if (!e) return u.uid
  if (typeof e !== 'object' || !idOk(e.por) || !(Number(e.ate) > Date.now())) throw erro(403, 'A entrada como outra pessoa terminou. Volte ao Time ADM.')
  return e.por
}

/** Dono 22/12: "No time Adm entra sem senha em tudo, sem exceção". Dentro de uma entrada pelo Time ADM (no cliente ou como uma
 *  pessoa, ainda no prazo) nada pede a senha de 6 dígitos; a entrada já foi registrada e fecha sozinha. Fora dela, a senha do dono
 *  (entrada vencida) ou a da própria pessoa. */
async function conferirSenhaDe(db, u, pin) {
  const e = u && u.espelho
  if (e) { donoDaSenha(u); return }
  await conferirPin(db, u.uid, pin)
}

/** Confere a senha de 6 dígitos no servidor. Lança erro com a frase para a pessoa. */
async function conferirPin(db, uid, pin) {
  const agora = Date.now()
  const [sp, st] = await Promise.all([db.ref(`pins/${uid}`).get(), db.ref(`seguranca/pin_erros/${uid}`).get()])
  const p = sp.val() || {}
  const t = st.val() || { n: 0, ate: 0, ciclos: 0 }
  const ate = Math.max(Number(t.ate) || 0, Number(p.erros?.ate) || 0)
  if (ate > agora) throw erro(429, `Muitas tentativas erradas. Tente de novo em ${Math.ceil((ate - agora) / 60000)} min.`)
  if (!p.hash || !p.salt || !p.iter) throw Object.assign(erro(428, 'Crie sua senha de 6 dígitos antes de apagar.'), { semPin: true })
  const iter = Math.min(Number(p.iter) || 0, 2_000_000)
  const feito = crypto.pbkdf2Sync(pin, Buffer.from(String(p.salt), 'hex'), iter, 32, 'sha256')
  const guardado = Buffer.from(String(p.hash), 'hex')
  if (guardado.length === feito.length && crypto.timingSafeEqual(guardado, feito)) {
    if (t.n || t.ciclos) await db.ref(`seguranca/pin_erros/${uid}`).remove()
    return
  }
  const n = (Number(t.n) || 0) + 1
  if (n >= 5) {
    const ciclos = (Number(t.ciclos) || 0) + 1
    const min = Math.min(30, 2 ** (ciclos - 1))
    await db.ref(`seguranca/pin_erros/${uid}`).set({ n: 0, ate: agora + min * 60000, ciclos })
    throw erro(429, `Senha errada 5 vezes. Bloqueado por ${min} min.`)
  }
  await db.ref(`seguranca/pin_erros/${uid}`).set({ n, ate: 0, ciclos: Number(t.ciclos) || 0 })
  throw erro(403, `Senha de 6 dígitos errada. Faltam ${5 - n} tentativas.`)
}

const dataBr = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('/') : '')

/** Quem pode apagar esta vistoria: o dono do sistema, o ADM da secretaria, ou quem começou o rascunho. */
async function apagar(db, u, org, id, pin) {
  const dono = u.email === DONO && u.email_verified === true
  const souAdmDono = dono || (await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true
  const cad = (await db.ref(`orgaos/${org}/usuarios/${u.uid}`).get()).val() || {}
  if (!souAdmDono && cad.ativo !== true) throw erro(403, 'Seu acesso a esta secretaria não está ativo.')
  const adm = souAdmDono || cad.role === 'adm_operacao'
  const sv = await db.ref(`orgaos/${org}/inspecoes/${id}`).get()
  if (!sv.exists()) throw erro(404, 'Esta vistoria já não está no sistema.')
  const v = sv.val() || {}
  const rascunho = v.status === 'draft'
  // a permissão vem antes da senha: quem não pode apagar não gasta tentativa
  if (rascunho && !adm && v.owner !== u.uid) throw erro(403, 'Só quem começou o rascunho (ou o ADM) pode apagar.')
  if (!rascunho && !adm) throw erro(403, 'Só o ADM apaga uma vistoria publicada.')
  await conferirSenhaDe(db, u, pin)
  const unidade = v.unit_id != null ? (await db.ref(`orgaos/${org}/unidades/${v.unit_id}/name`).get()).val() : null
  const titulo = [unidade || 'Inspeção', dataBr(v.inspected_on), v.inspector].filter(Boolean).join(' · ').slice(0, 200)
  const nome = cad.nome || u.name || u.email || ''
  await db.ref().update({
    [`orgaos/${org}/lixeira/inspecao_${id}`]: { tipo: 'inspecao', titulo, dados: v, excluido_por: u.uid, excluido_nome: nome, excluido_em: Date.now(), com_senha: true, era: rascunho ? 'rascunho' : 'publicada' },
    [`orgaos/${org}/inspecoes/${id}`]: null,
  })
  return { ok: true, era: rascunho ? 'rascunho' : 'publicada' }
}

functions.http('apagarVistoria', async (req, res) => {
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
    const { tipo, org, id, pin } = req.body || {}
    if (!pinOk(pin) && !u.espelho) return res.status(400).json({ erro: 'Digite os 6 números da senha.' }) // dentro da entrada pelo Time ADM, sem senha
    const db = admin.database()
    if (tipo === 'conferir') { await conferirSenhaDe(db, u, pin); return res.json({ ok: true }) }
    if (tipo !== 'apagar' || !idOk(org) || !idOk(id)) return res.status(400).json({ erro: 'Pedido inválido.' })
    return res.json(await apagar(db, u, org, id, pin))
  } catch (e) {
    if (!e.codigo) console.error('apagarVistoria', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'Não deu para apagar agora. Tente de novo em instantes.', ...(e.semPin ? { codigo: 'sem-pin' } : {}) })
  }
})

module.exports = { conferirSenhaDe, conferirPin, apagar, donoDaSenha }
