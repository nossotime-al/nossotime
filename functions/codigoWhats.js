/*
 * Segunda etapa pelo WhatsApp nos três apps (dono 13/12: "Mude as segundas etapas por sms e coloque todas por WhatsApp nos 3").
 * Antes (13/12 cedo) valia só para o dono no Time ADM; agora vale para todas as contas no Nosso Time, no Time ADM e no
 * Time em Campo. O SMS saiu das telas. A outra opção da segunda etapa é o app autenticador (nativo do Firebase, sem servidor).
 *
 * Entrar ("pedir" e "conferir"):
 *   1) "pedir": confere a senha no Firebase (a mesma conferência da tela de entrada). Só com a senha certa gera um código
 *      aleatório de 6 números, guarda só o resumo dele (sha256 com sal) em codigos_whats/{uid} (nó que o app não lê nem
 *      grava) e manda pelo WhatsApp para o número das 2 etapas da própria conta. Nenhum número vem do pedido.
 *   2) "conferir": vale 5 minutos, uso único, no máximo 5 tentativas. Certo: devolve uma entrada (custom token) da conta.
 * Ligar o WhatsApp ("ativar-pedir" e "ativar-conferir", Nosso Time > Ajustes > Entrar em 2 etapas):
 *   pede a entrada da pessoa (login feito há menos de 10 minutos, e-mail confirmado, fora do "Entrar como"), manda o código
 *   para o número digitado e, com o código certo, grava esse número como a segunda etapa da conta. Assim só entra um número
 *   que a própria pessoa provou ter no WhatsApp.
 * Limites: 1 envio por minuto e 5 por hora em cada conta. O registro só escreve contagens, nunca código, senha ou telefone.
 * Modelo da Meta: WHATSAPP_MODELO_CODIGO (modelo de autenticação, com botão "Copiar código") quando existir; até lá, a
 * mensagem de tarefa (aviso_trabalho) que já chega.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { semInglesWhats } = require('./sem-ingles')
const crypto = require('crypto')

const APPS = {
  'https://nossotime.site': 'Nosso Time', 'https://www.nossotime.site': 'Nosso Time',
  'https://timeadm.site': 'Time ADM', 'https://www.timeadm.site': 'Time ADM',
  'https://timeemcampo.site': 'Time em Campo', 'https://www.timeemcampo.site': 'Time em Campo',
  'https://timeoperacao.site': 'Time em Campo', 'https://www.timeoperacao.site': 'Time em Campo',
  'https://timeresolve.site': 'Time Resolve', 'https://www.timeresolve.site': 'Time Resolve',
}
const VALIDADE = 5 * 60e3
const TENTATIVAS = 5
const INTERVALO = 60e3
const POR_HORA = 5
const LOGIN_RECENTE = 10 * 60
const resumo = (sal, codigo) => crypto.createHash('sha256').update(sal + ':' + codigo).digest('hex')
const iguais = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
const mascarar = (fone) => '+' + '*'.repeat(Math.max(fone.length - 5, 0)) + fone.slice(-4)
const foneDaConta = (u) => (((u && u.multiFactor && u.multiFactor.enrolledFactors) || []).find((f) => f.factorId === 'phone' && f.phoneNumber) || {}).phoneNumber || ''

/** "82 99999-9999" vira "+5582999999999"; aceita +55... e números de fora com +. Devolve '' se não parece celular. */
function normalizar(t) {
  if (typeof t !== 'string' || t.length > 40) return ''
  const d = t.replace(/\D/g, '')
  const n = t.trim().startsWith('+') ? d : '55' + d.replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, '')
  if (n.startsWith('55') ? !/^55[1-9]{2}9?\d{8}$/.test(n) : !/^[1-9]\d{7,14}$/.test(n)) return ''
  return '+' + n
}

async function senhaCerta(email, senha) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: senha, returnSecureToken: false }),
  })
  const j = await r.json().catch(() => ({}))
  // com 2 etapas ligadas, a senha certa devolve o pedido da segunda etapa (mfaPendingCredential)
  if (r.ok && j.localId && (j.mfaPendingCredential || j.idToken)) return j.localId
  const m = String(j.error?.message || '')
  if (/TOO_MANY_ATTEMPTS/.test(m)) throw Object.assign(new Error('muitas'), { status: 429 })
  return null
}

async function mandarWhats(fone, codigo, app) {
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO_CODIGO } = process.env
  if (!WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) return { ok: false, erro: 'sem-chaves' }
  // Modelo de autenticação da Meta (texto fixo dela + botão "Copiar código"), quando o dono criar e a Meta aprovar.
  const template = WHATSAPP_MODELO_CODIGO
    ? { name: WHATSAPP_MODELO_CODIGO, language: { code: 'pt_BR' }, components: [
      { type: 'body', parameters: [{ type: 'text', text: codigo }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: codigo }] }] }
    // Até lá: a mensagem de tarefa que já chega ("Sua tarefa {título} foi atualizada. Status atual: {detalhes}").
    : { name: process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', language: { code: 'pt_BR' },
      components: [{ type: 'body', parameters: [`Código de entrada do ${app}`, `${codigo}. Vale 5 minutos. Não passe para ninguém`].map((text) => ({ type: 'text', text })) }] }
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template', template: semInglesWhats({ template }).template }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) console.log(`codigoWhats: Meta recusou, código ${j.error?.code ?? r.status}`)
  return { ok: r.ok, erro: r.ok ? '' : String(j.error?.code ?? r.status) }
}

/** Gera, guarda o resumo e manda. Devolve [status, corpo]. `extra` vai junto no nó (ex.: número a ligar). */
async function gerarEMandar(no, fone, app, extra = {}) {
  const agora = Date.now()
  const antes = (await no.get()).val() || {}
  const envios = (antes.envios || []).filter((t) => t > agora - 3600e3)
  if (envios.length && agora - envios[envios.length - 1] < INTERVALO) return [429, { erro: 'espere', segundos: Math.ceil((INTERVALO - (agora - envios[envios.length - 1])) / 1000) }]
  if (envios.length >= POR_HORA) return [429, { erro: 'limite' }]
  const codigo = String(crypto.randomInt(0, 1e6)).padStart(6, '0')
  const sal = crypto.randomBytes(16).toString('hex')
  const desafio = crypto.randomBytes(24).toString('hex')
  await no.set({ resumo: resumo(sal, codigo), sal, desafio, vence: agora + VALIDADE, tentativas: 0, envios: [...envios, agora], ...extra })
  const w = await mandarWhats(fone, codigo, app)
  if (!w.ok) { await no.update({ resumo: null, sal: null, desafio: null, numero: null }); return [502, { erro: 'whatsapp', meta: w.erro }] }
  console.log('codigoWhats: código mandado')
  return [200, { desafio, destino: mascarar(fone) }]
}

/** Confere o código (uso único, 5 tentativas, 5 minutos). Devolve { certo, motivo, guardado }. */
async function conferir(no, desafio, codigoBruto) {
  const codigo = typeof codigoBruto === 'string' ? codigoBruto.replace(/\D/g, '') : ''
  let certo = false
  let motivo = 'codigo'
  let guardado = null
  await no.transaction((v) => {
    certo = false; motivo = 'codigo'; guardado = null
    if (!v || !v.resumo || !v.desafio || !desafio || !iguais(String(v.desafio), desafio)) { motivo = 'vencido'; return v }
    if (v.vence < Date.now() || (v.tentativas || 0) >= TENTATIVAS) { motivo = 'vencido'; return { ...v, resumo: null, sal: null, desafio: null, numero: null } }
    if (codigo.length === 6 && iguais(resumo(v.sal, codigo), v.resumo)) { certo = true; guardado = v; return { envios: v.envios || [] } }
    const t = (v.tentativas || 0) + 1
    return t >= TENTATIVAS ? { ...v, tentativas: t, resumo: null, sal: null, desafio: null, numero: null } : { ...v, tentativas: t }
  })
  return { certo, motivo, guardado }
}

/** Entrada da pessoa para ligar o WhatsApp: e-mail confirmado, nunca no "Entrar como". */
async function quemPede(req) {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '')
  if (!m) return null
  const t = await admin.auth().verifyIdToken(m[1], true).catch(() => null)
  if (!t || t.espelho || t.email_verified !== true) return null
  return t
}

async function tratar(req, res) {
  const o = req.get('Origin') || ''
  if (APPS[o] || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const app = APPS[o] || 'Nosso Time'
  const b = req.body || {}
  const db = admin.database()
  try {
    if (b.acao === 'pedir' || b.acao === 'conferir') {
      const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
      if (!email || email.length > 200) return res.status(401).json({ erro: 'senha' })
      if (b.acao === 'pedir') {
        const senha = typeof b.senha === 'string' ? b.senha : ''
        if (!senha || senha.length > 200) return res.status(401).json({ erro: 'senha' })
        const uid = await senhaCerta(email, senha)
        if (!uid) return res.status(401).json({ erro: 'senha' })
        const fone = foneDaConta(await admin.auth().getUser(uid))
        if (!fone) return res.status(409).json({ erro: 'sem-whats' })
        const [s, corpo] = await gerarEMandar(db.ref('codigos_whats').child(uid), fone, app)
        return res.status(s).json(corpo)
      }
      const u = await admin.auth().getUserByEmail(email).catch(() => null)
      if (!u) return res.status(401).json({ erro: 'vencido' })
      const r = await conferir(db.ref('codigos_whats').child(u.uid), typeof b.desafio === 'string' ? b.desafio : '', b.codigo)
      if (!r.certo) return res.status(401).json({ erro: r.motivo })
      return res.json({ token: await admin.auth().createCustomToken(u.uid) })
    }

    if (b.acao === 'ativar-pedir' || b.acao === 'ativar-conferir') {
      const t = await quemPede(req)
      if (!t) return res.status(401).json({ erro: 'entrada' })
      if (Date.now() / 1000 - Number(t.auth_time || 0) > LOGIN_RECENTE) return res.status(401).json({ erro: 'recente' })
      const u = await admin.auth().getUser(t.uid)
      const fatores = (u.multiFactor && u.multiFactor.enrolledFactors) || []
      // O Firebase só deixa o servidor gravar fator de celular: com o app autenticador ligado, gravar apagaria o app.
      if (fatores.some((f) => f.factorId !== 'phone')) return res.status(409).json({ erro: 'tem-app' })
      const no = db.ref('codigos_whats_ativar').child(t.uid)
      if (b.acao === 'ativar-pedir') {
        const fone = normalizar(b.numero)
        if (!fone) return res.status(400).json({ erro: 'numero' })
        const [s, corpo] = await gerarEMandar(no, fone, app, { numero: fone })
        return res.status(s).json(corpo)
      }
      const r = await conferir(no, typeof b.desafio === 'string' ? b.desafio : '', b.codigo)
      if (!r.certo) return res.status(401).json({ erro: r.motivo })
      const fone = normalizar(r.guardado && r.guardado.numero)
      if (!fone) return res.status(401).json({ erro: 'vencido' })
      await admin.auth().updateUser(t.uid, { multiFactor: { enrolledFactors: [{ factorId: 'phone', phoneNumber: fone, displayName: 'WhatsApp' }] } })
      console.log('codigoWhats: WhatsApp ligado numa conta')
      return res.json({ ok: true, destino: mascarar(fone) })
    }
    return res.status(400).json({ erro: 'acao' })
  } catch (e) {
    if (e && e.status === 429) return res.status(429).json({ erro: 'muitas' })
    console.log('codigoWhats: falhou', e && e.code ? e.code : '')
    return res.status(500).json({ erro: 'servidor' })
  }
}

functions.http('codigoWhats', tratar)
// Nome antigo (só Time ADM até 13/12): continua respondendo para quem está com a página antiga aberta.
functions.http('codigoWhatsAdm', tratar)
module.exports = { tratar, normalizar, mascarar, foneDaConta }
