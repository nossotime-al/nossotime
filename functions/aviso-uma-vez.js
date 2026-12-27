/*
 * Dono 27/12: "algumas notificações vêm duplicadas, 2, 3 vezes". Trava para cada aviso sair UMA vez só.
 *  - umaVezPorEvento: o Google pode entregar o mesmo evento do banco mais de uma vez; só a primeira entrega passa.
 *  - primeiraVez: o mesmo aviso (mesmo id) nunca sai duas vezes, e o mesmo texto para a mesma pessoa não sai de novo
 *    em 2 minutos (ex.: dois toques rápidos em Salvar gravaram a reunião duas vezes). O aviso continua na lista do app;
 *    só o alerta no aparelho e o WhatsApp não repetem.
 *  - tokensUnicos: o mesmo aparelho gravado duas vezes recebe um alerta só.
 * Vale para todos os aparelhos (iPhone, Android, iPad e computador), porque a trava fica no servidor.
 */
const crypto = require('crypto')
const JANELA_IGUAL = 2 * 60e3
const SETE_DIAS = 7 * 864e5
const limpa = (s) => String(s).replace(/[.#$\[\]/]/g, '-').slice(0, 200)

/** true só na primeira vez que este evento chega. */
async function umaVezPorEvento(db, ev, agora = Date.now()) {
  const id = ev && ev.id
  if (!id) return true
  const dia = new Date(agora).toISOString().slice(0, 10)
  const r = await db.ref(`envios_eventos/${dia}/${limpa(id)}`).transaction((v) => (v ? undefined : agora))
  if (r.committed && Math.random() < 0.02) void limparEventos(db, dia).catch(() => undefined)
  return r.committed
}
async function limparEventos(db, hoje) {
  const s = await db.ref('envios_eventos').get()
  const velhos = Object.keys(s.val() || {}).filter((d) => d < hoje && Date.parse(hoje) - Date.parse(d) > 2 * 864e5)
  if (velhos.length) await db.ref('envios_eventos').update(Object.fromEntries(velhos.map((d) => [d, null])))
}

const chaveDoTexto = (a) => crypto.createHash('sha256').update(`${String(a.titulo ?? '').trim()}\u0001${String(a.texto ?? '').trim()}`).digest('hex').slice(0, 24)

/** true se este aviso ainda não saiu e nenhum aviso igual saiu para esta pessoa nos últimos 2 minutos. */
async function primeiraVez(db, inst, org, uid, k, aviso, agora = Date.now()) {
  const base = `envios_avisos/${limpa(inst)}/${limpa(org)}/${limpa(uid)}`
  const r1 = await db.ref(`${base}/ids/${limpa(k)}`).transaction((v) => (v ? undefined : agora))
  if (!r1.committed) return false
  const r2 = await db.ref(`${base}/iguais/${chaveDoTexto(aviso)}`).transaction((v) => (v && agora - Number(v) < JANELA_IGUAL ? undefined : agora))
  if (Math.random() < 0.05) void limparPessoa(db, base, agora).catch(() => undefined)
  return r2.committed
}
async function limparPessoa(db, base, agora) {
  const s = (await db.ref(base).get()).val() || {}
  const mud = {}
  for (const g of ['ids', 'iguais']) for (const [k, em] of Object.entries(s[g] || {})) if (agora - Number(em) > SETE_DIAS) mud[`${g}/${k}`] = null
  if (Object.keys(mud).length) await db.ref(base).update(mud)
}

/** [[id, registro], ...] sem tokens repetidos (o mesmo aparelho gravado duas vezes recebe um alerta só). */
function tokensUnicos(lista) {
  const vistos = new Set()
  return lista.filter(([, t]) => t && t.token && !vistos.has(t.token) && vistos.add(t.token))
}

module.exports = { umaVezPorEvento, primeiraVez, tokensUnicos, chaveDoTexto, JANELA_IGUAL }
