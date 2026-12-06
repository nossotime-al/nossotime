/*
 * Alertas de recursos recebidos (B1-07). Roda junto com o motor de coleta, todo dia:
 * compara o dado novo de cada fonte com o que estava salvo e, quando aparece valor novo PAGO, cria um alerta em
 * instituicoes_extensoes/{inst}/alertas_recursos/{id} com valor, emenda ou tipo de repasse, origem, área e data.
 * Quem recebe: Prefeito/Governador, Vice e Gabinete veem todos; cada Secretário só os da sua área.
 * Avisa no celular (Web Push que já existe) e, quando ligado, no WhatsApp (WhatsApp Business Cloud API).
 * Sem IA: só comparação de números.
 *
 * WhatsApp fica DESLIGADO até a finalização. Para ligar (segredos do GitHub Actions):
 *   WHATSAPP_LIGADO=1, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID e, se quiser outro nome, WHATSAPP_MODELO (padrão recurso_recebido).
 * O modelo de mensagem precisa estar aprovado na Meta com 5 campos: valor, tipo, origem, área e data.
 * O número usado é o celular do cadastro da pessoa (o mesmo do código por SMS das 2 etapas).
 */
const admin = require('firebase-admin')

const db = () => admin.database()
const reais = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Área do órgão pelo nome (mesma regra do app: src/telas/DadosTela.tsx areaDoOrgao). */
function areaDoOrgao(nome = '') {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}

/* ------------------------------------------------------------------ comparar (uma regra por fonte) */
const COMPARAR = {
  emendas(antigo, novo) {
    const velhas = new Map()
    for (const a of Object.values(antigo.areas || {})) for (const e of a.emendas || []) velhas.set(e.codigo, e)
    const out = []
    for (const [area, a] of Object.entries(novo.areas || {})) for (const e of a.emendas || []) {
      const diff = (e.pago || 0) - ((velhas.get(e.codigo) || {}).pago || 0)
      if (diff > 0.5) out.push({ tipo: 'emenda', titulo: `Emenda ${e.numero || e.codigo}`, origem: e.autor, area, area_nome: a.nome, valor: diff, ref: `emenda-${e.codigo}-${Math.round(e.pago)}` })
    }
    return out
  },
  repasses_estado(antigo, novo) {
    const ano = String((novo.anos || [])[0] || '')
    const velho = ((antigo.por_ano || {})[ano] || {}).tipos || []
    const novoT = ((novo.por_ano || {})[ano] || {}).tipos || []
    const out = []
    for (const t of novoT) {
      const diff = t.valor - ((velho.find((x) => x.tipo === t.tipo) || {}).valor || 0)
      const fundeb = /fundeb/i.test(t.tipo)
      if (diff > 0.5) out.push({ tipo: 'repasse_estado', titulo: `Repasse do Estado · ${t.tipo}`, origem: 'Governo do Estado', area: fundeb ? 'educacao' : 'todas', area_nome: fundeb ? 'Educação' : 'Todas as áreas', valor: diff, ref: `estado-${ano}-${t.tipo}-${Math.round(t.valor)}` })
    }
    return out
  },
}

/* ------------------------------------------------------------------ quem recebe */
async function destinatarios(inst, area) {
  const orgaos = (await db().ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
  const uids = new Set()
  for (const org of Object.values(orgaos)) {
    const areaOrg = areaDoOrgao((org.config || {}).nome)
    for (const [uid, m] of Object.entries(org.membros || {})) {
      if (!m || !m.ativo) continue
      const chefe = ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(m.tipo)
      const doSetor = m.tipo === 'secretario' && (area === 'todas' || areaOrg === area)
      if (chefe || doSetor) uids.add(uid)
    }
  }
  return [...uids]
}

async function push(uids, titulo, texto) {
  for (const uid of uids) {
    const lista = Object.entries((await db().ref(`push_tokens/${uid}`).get()).val() || {}).filter(([, t]) => t && t.token && t.app !== 'op')
    if (!lista.length) continue
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token),
      data: { titulo, texto, url: './#painel', tag: 'recurso-' + titulo },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    }).catch(() => null)
    if (r) await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || '')) ? db().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
  }
}

/** WhatsApp Business Cloud API (Meta). Desligado até WHATSAPP_LIGADO=1. Usa o celular do cadastro (2 etapas). */
async function whatsapp(uids, a) {
  const { WHATSAPP_LIGADO, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID, WHATSAPP_MODELO } = process.env
  if (WHATSAPP_LIGADO !== '1' || !WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) return 0
  let enviados = 0
  for (const uid of uids) {
    const u = await admin.auth().getUser(uid).catch(() => null)
    const fone = (((u && u.multiFactor && u.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber) || {}).phoneNumber || (u && u.phoneNumber)
    if (!fone) continue
    const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
        template: { name: WHATSAPP_MODELO || 'recurso_recebido', language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: [reais(a.valor), a.titulo, a.origem || '-', a.area_nome || '-', a.data].map((text) => ({ type: 'text', text: String(text) })) }] },
      }),
    }).catch(() => null)
    if (r && r.ok) enviados++
  }
  return enviados
}

/** Compara, grava os alertas novos e avisa. Na primeira coleta de uma fonte não gera alerta (senão viria tudo de uma vez). */
async function gerarAlertas(inst, fonteId, antigo, novo) {
  const regra = COMPARAR[fonteId]
  if (!regra || !antigo || !antigo.coletado_em) return 0
  const lista = regra(antigo, novo)
  for (const a of lista) {
    const id = a.ref.replace(/[.#$/[\]\s]+/g, '_').slice(0, 120)
    const no = db().ref(`instituicoes_extensoes/${inst}/alertas_recursos/${id}`)
    if ((await no.get()).exists()) continue // já avisado
    const alerta = { ...a, fonte: fonteId, data: hoje(), criado_em: Date.now() }
    await no.set(alerta)
    const uids = await destinatarios(inst, a.area)
    await push(uids, `Recurso recebido: ${reais(a.valor)}`, `${a.titulo} · ${a.origem || ''} · ${a.area_nome || ''}`)
    await whatsapp(uids, alerta)
  }
  return lista.length
}

module.exports = { gerarAlertas, COMPARAR, areaDoOrgao }
