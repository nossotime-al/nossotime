/*
 * Dono 10/12: "Quando se apaga um usuário do cadastro, aquele e-mail dele tem que ser descontinuado."
 * Apagar a pessoa no Time ADM só tirava o cadastro dela nos apps; a conta de login (Firebase Authentication)
 * continuava viva, e o convite novo com o mesmo e-mail dava "Este e-mail já tem conta".
 *
 * Aqui a conta de login é apagada SÓ quando a pessoa não tem mais acesso a nada:
 * nenhum cliente no Time em Campo, nenhum órgão no Nosso Time, fora da equipe do Time ADM e não é o dono.
 * O que ela fez (vistorias, chamados, comentários) fica como está; só o login some e o e-mail fica livre.
 */
const admin = require('firebase-admin')

const DONO = 'bene.jr84@gmail.com'
const uidOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const slug = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
// igual ao instituicaoDe do Time ADM (src/lib.ts)
const instituicaoDe = (c) => c.instituicao ? c.instituicao : c.id === 'semed-maceio' ? 'prefeitura-maceio' : c.prefeitura ? slug(c.prefeitura) : c.id

const temAlgo = (v) => {
  if (v === true) return true
  if (v && typeof v === 'object') return Object.values(v).some(temAlgo)
  return false
}

/** Onde a pessoa ainda tem acesso (lista vazia = nenhum). */
async function acessosQueSobraram(uid) {
  const db = admin.database()
  const ler = async (p) => (await db.ref(p).once('value')).val()
  const onde = []
  if (await ler(`timeadm_admins/${uid}`)) onde.push('equipe do Time ADM')
  if (temAlgo(await ler(`nossotime_orgaos/${uid}`))) onde.push('Nosso Time')
  const principal = await ler(`usuarios_orgao/${uid}`)
  if (principal && await ler(`orgaos/${principal}/usuarios/${uid}`)) onde.push(`Time em Campo (${principal})`)
  // clientes ativos e os que estão na lixeira (podem ser restaurados)
  const clientes = { ...((await ler('timeadm/apagados')) || {}), ...((await ler('timeadm/clientes')) || {}) }
  for (const [id, c] of Object.entries(clientes)) {
    if (!c) continue
    const cli = { ...c, id: c.id || id }
    if (await ler(`orgaos/${cli.id}/usuarios/${uid}`)) onde.push(`Time em Campo (${cli.id})`)
    if (await ler(`instituicoes/${instituicaoDe(cli)}/orgaos/${cli.id}/membros/${uid}`)) onde.push(`Nosso Time (${cli.id})`)
  }
  return [...new Set(onde)]
}

/**
 * Apaga a conta de login se a pessoa não tem mais acesso a nada.
 * Devolve { apagada: true } ou { apagada: false, motivo }.
 */
async function apagarContaSemAcesso(uid, { simular = false } = {}) {
  if (!uidOk(uid)) return { apagada: false, motivo: 'pedido inválido' }
  let u
  try { u = await admin.auth().getUser(uid) } catch (x) {
    if (x.code === 'auth/user-not-found') return { apagada: false, motivo: 'a conta de login já não existe' }
    throw x
  }
  if (u.email === DONO) return { apagada: false, motivo: 'é a conta do dono' }
  const onde = await acessosQueSobraram(uid)
  if (onde.length) return { apagada: false, motivo: `ainda tem acesso: ${onde.join(', ')}`, email: u.email }
  if (simular) return { apagada: true, simulado: true, email: u.email }
  await admin.auth().deleteUser(uid)
  await admin.database().ref().update({
    [`usuarios_orgao/${uid}`]: null,
    [`nossotime_orgaos/${uid}`]: null,
    [`timeadm/contas_apagadas/${uid}`]: { email: u.email || '', apagado_em: Date.now() },
  })
  return { apagada: true, email: u.email }
}

/** Pessoas apagadas antes desta correção: libera o e-mail das que não têm mais acesso a nada. */
async function liberarApagadosAntigos({ simular = false } = {}) {
  const lista = ((await admin.database().ref('timeadm/pessoas_apagadas').once('value')).val()) || {}
  const uids = [...new Set(Object.values(lista).map((x) => x && x.uid).filter(uidOk))]
  const resultado = []
  for (const uid of uids) resultado.push({ uid, ...(await apagarContaSemAcesso(uid, { simular })) })
  return resultado
}

module.exports = { apagarContaSemAcesso, liberarApagadosAntigos, acessosQueSobraram }
