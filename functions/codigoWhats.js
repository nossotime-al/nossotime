/*
 * Dono 13/12: segunda etapa do Time ADM com o código pelo WhatsApp (o SMS do Firebase não chegava).
 * A segunda etapa continua obrigatória e igual de forte; o SMS segue como opção na mesma tela.
 * 1) "pedir": confere a senha do dono no Firebase (a mesma conferência da tela de entrada). Só com a senha certa
 *    gera um código aleatório de 6 números, guarda só o resumo dele (sha256 com sal) em codigos_whats/{uid}
 *    (nó que o app não lê nem grava) e manda pela mensagem de tarefa (aviso_trabalho) para o celular das 2 etapas
 *    do dono, o mesmo que já recebe os avisos. Nenhum número vem do pedido.
 * 2) "conferir": vale 5 minutos, uso único, no máximo 5 tentativas. Certo: devolve uma entrada (custom token).
 * Limites: 1 envio por minuto e 5 envios por hora. O registro só escreve contagens, nunca código, senha ou telefone.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')

const DONO = 'bene.jr84@gmail.com'
const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site']
const VALIDADE = 5 * 60e3
const TENTATIVAS = 5
const INTERVALO = 60e3
const POR_HORA = 5
const resumo = (sal, codigo) => crypto.createHash('sha256').update(sal + ':' + codigo).digest('hex')
const iguais = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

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

async function mandarWhats(fone, codigo) {
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  if (!WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) return { ok: false, erro: 'sem-chaves' }
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
      // Dono 13/12: o código vai pela mensagem de tarefa que já chega no WhatsApp dele (modelo aviso_trabalho:
      // "Sua tarefa {título} foi atualizada. Status atual: {detalhes}"), sem modelo novo na Meta.
      template: { name: process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: ['Código de entrada do Time ADM', `${codigo}. Vale 5 minutos. Não passe para ninguém`].map((text) => ({ type: 'text', text })) }] } }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) console.log(`codigoWhats: Meta recusou, código ${j.error?.code ?? r.status}`)
  return { ok: r.ok, erro: r.ok ? '' : String(j.error?.code ?? r.status) }
}

functions.http('codigoWhatsAdm', async (req, res) => {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const b = req.body || {}
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  if (email !== DONO) return res.status(403).json({ erro: 'conta' })
  try {
    const dono = await admin.auth().getUserByEmail(DONO)
    const no = admin.database().ref('codigos_whats').child(dono.uid)

    if (b.acao === 'pedir') {
      const senha = typeof b.senha === 'string' ? b.senha : ''
      if (!senha || senha.length > 200) return res.status(401).json({ erro: 'senha' })
      if ((await senhaCerta(DONO, senha)) !== dono.uid) return res.status(401).json({ erro: 'senha' })
      const fone = ((dono.multiFactor && dono.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber)?.phoneNumber || ''
      if (!fone) return res.status(409).json({ erro: 'sem-celular' })
      const agora = Date.now()
      const antes = (await no.get()).val() || {}
      const envios = (antes.envios || []).filter((t) => t > agora - 3600e3)
      if (envios.length && agora - envios[envios.length - 1] < INTERVALO) return res.status(429).json({ erro: 'espere', segundos: Math.ceil((INTERVALO - (agora - envios[envios.length - 1])) / 1000) })
      if (envios.length >= POR_HORA) return res.status(429).json({ erro: 'limite' })
      const codigo = String(crypto.randomInt(0, 1e6)).padStart(6, '0')
      const sal = crypto.randomBytes(16).toString('hex')
      const desafio = crypto.randomBytes(24).toString('hex')
      await no.set({ resumo: resumo(sal, codigo), sal, desafio, vence: agora + VALIDADE, tentativas: 0, envios: [...envios, agora] })
      const w = await mandarWhats(fone, codigo)
      if (!w.ok) { await no.update({ resumo: null, sal: null, desafio: null }); return res.status(502).json({ erro: 'whatsapp', meta: w.erro }) }
      console.log('codigoWhats: código mandado')
      return res.json({ desafio, destino: '+' + '*'.repeat(Math.max(fone.length - 5, 0)) + fone.slice(-4) })
    }

    if (b.acao === 'conferir') {
      const desafio = typeof b.desafio === 'string' ? b.desafio : ''
      const codigo = typeof b.codigo === 'string' ? b.codigo.replace(/\D/g, '') : ''
      let certo = false
      let motivo = 'codigo'
      await no.transaction((v) => {
        certo = false; motivo = 'codigo'
        if (!v || !v.resumo || !v.desafio || !desafio || !iguais(String(v.desafio), desafio)) { motivo = 'vencido'; return v }
        if (v.vence < Date.now() || (v.tentativas || 0) >= TENTATIVAS) { motivo = 'vencido'; return { ...v, resumo: null, sal: null, desafio: null } }
        if (codigo.length === 6 && iguais(resumo(v.sal, codigo), v.resumo)) { certo = true; return { envios: v.envios || [] } }
        const t = (v.tentativas || 0) + 1
        return t >= TENTATIVAS ? { ...v, tentativas: t, resumo: null, sal: null, desafio: null } : { ...v, tentativas: t }
      })
      if (!certo) return res.status(401).json({ erro: motivo })
      return res.json({ token: await admin.auth().createCustomToken(dono.uid) })
    }
    return res.status(400).json({ erro: 'acao' })
  } catch (e) {
    if (e && e.status === 429) return res.status(429).json({ erro: 'muitas' })
    console.log('codigoWhats: falhou', e && e.code ? e.code : '')
    return res.status(500).json({ erro: 'servidor' })
  }
})
