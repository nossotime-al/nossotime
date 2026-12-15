/*
 * Aviso de teste do dono (15/12): Configurações › Avisos dos robôs › "Mandar aviso de teste".
 * Função HTTP "avisoTesteDono": POST, crachá (ID token) no Authorization. Só o dono de verdade (e-mail confirmado,
 * fora da entrada como outra pessoa). Manda o aviso só para ele, pelo mesmo caminho dos robôs (dono-aviso.js), e responde
 * { ok: true } quando a Meta aceitou. No máximo um teste por minuto (seguranca/aviso_teste, o app não lê nem grava).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { avisarDono } = require('./dono-aviso')

const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site', 'https://timeadm.site', 'https://www.timeadm.site']
const DONO = 'bene.jr84@gmail.com'
const ESPERA = 60_000

functions.http('avisoTesteDono', async (req, res) => {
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
    if (u.email !== DONO || u.email_verified !== true || u.espelho) return res.status(403).json({ erro: 'Só o dono manda o aviso de teste.' })
    const marca = admin.database().ref('seguranca/aviso_teste')
    const t = await marca.transaction((v) => (Number(v) > Date.now() - ESPERA ? undefined : Date.now()))
    if (!t.committed) return res.status(429).json({ erro: 'Espere um minuto para testar de novo.' })
    const ok = await avisarDono('Aviso de teste', 'Este é o teste dos avisos dos robôs do Nosso Time. Se chegou, os avisos de falha vão chegar aqui.', 'aviso-teste')
    return res.json({ ok: ok === true })
  } catch (e) {
    console.log('avisoTesteDono falhou:', e && e.message)
    return res.status(500).json({ erro: 'Não deu agora. Tente de novo.' })
  }
})
