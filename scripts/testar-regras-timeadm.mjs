// Testa as regras da equipe do Time ADM no emulador do banco (java -jar firebase-database-emulator.jar --port 9000).
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t3
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, get, set, remove } from 'firebase/database'
const ns = 't3'
const app = (n, tok) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, tok ? { mockUserToken: tok } : undefined); return d }
const agora = Date.now()
const r = await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  orgaos: { semed: { config: { modelo: 1, nome: 'SEMED' } } },
  timeadm: { clientes: { semed: { id: 'semed', nome: 'SEMED' } } },
  instituicoes: { mcz: { orgaos: { semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true } } } } } },
}) })
if (!r.ok) throw new Error(await r.text())
const u = (uid, email = uid + '@x.com') => app(uid, { sub: uid, user_id: uid, email, email_verified: true })
let falhas = 0
const t = async (nome, esperado, f) => { let ok; try { await f(); ok = true } catch { ok = false } const bom = ok === esperado; if (!bom) falhas++; console.log((bom ? 'OK  ' : 'FALHOU ') + nome + ' -> ' + (ok ? 'permitido' : 'negado')) }
const dono = u('donoid', 'bene.jr84@gmail.com'), ana = u('ana'), bia = u('bia'), sec = u('sec')
const conv = (extra = {}) => ({ criado_por: 'donoid', criado_em: agora, expira_em: agora + 72 * 3600e3, usado: false, revogado: false, ...extra })
const aceitar = (db, uid, hash) => update(ref(db), {
  [`timeadm_admins/${uid}`]: { nome: uid, email: uid + '@x.com', ativo: true, desde: agora, convite: hash },
  [`timeadm_convites/${hash}/usado`]: true, [`timeadm_convites/${hash}/usado_por`]: uid, [`timeadm_convites/${hash}/usado_em`]: agora,
})
await t('Ana (sem convite) NÃO lê clientes do Time ADM', false, () => get(ref(ana, 'timeadm/clientes')))
await t('Ana NÃO cria convite do Time ADM', false, () => set(ref(ana, 'timeadm_convites/h0'), conv()))
await t('Ana NÃO se coloca na equipe sem convite', false, () => set(ref(ana, 'timeadm_admins/ana'), { nome: 'a', ativo: true, desde: agora, convite: 'nao' }))
await t('Dono cria convite do Time ADM', true, () => set(ref(dono, 'timeadm_convites/h1'), conv()))
await t('Dono cria convite vencido (teste)', true, () => set(ref(dono, 'timeadm_convites/hv'), conv({ expira_em: agora - 1000 })))
await t('Dono cria convite revogado (teste)', true, () => set(ref(dono, 'timeadm_convites/hr'), conv({ revogado: true })))
await t('Ana NÃO lê a lista de convites', false, () => get(ref(ana, 'timeadm_convites')))
await t('Ana NÃO entra com convite vencido', false, () => aceitar(ana, 'ana', 'hv'))
await t('Ana NÃO entra com convite revogado', false, () => aceitar(ana, 'ana', 'hr'))
await t('Ana NÃO entra em nome da Bia', false, () => aceitar(ana, 'bia', 'h1'))
await t('Ana entra com convite válido', true, () => aceitar(ana, 'ana', 'h1'))
await t('Bia NÃO reusa o convite da Ana', false, () => aceitar(bia, 'bia', 'h1'))
await t('Ana lê clientes do Time ADM', true, () => get(ref(ana, 'timeadm/clientes')))
await t('Ana edita cliente no Time ADM', true, () => set(ref(ana, 'timeadm/clientes/semed/nome'), 'SEMED Maceió'))
await t('Ana lê chamados e convites no Time em Campo', true, async () => { await get(ref(ana, 'orgaos/semed/chamados')); await get(ref(ana, 'orgaos/semed/convites')) })
await t('Secretário NÃO lê convites no Time em Campo', false, () => get(ref(sec, 'orgaos/semed/convites')))
await t('Ana cria convite de cliente (Nosso Time)', true, () => set(ref(ana, 'instituicoes/mcz/orgaos/semed/convites/x1'), { tipo: 'setor', criado_em: agora, expira_em: agora + 1000, usado: false, revogado: false }))
await t('Ana lê os membros da SEMED', true, () => get(ref(ana, 'instituicoes/mcz/orgaos/semed/membros')))
await t('Ana lê o próprio cadastro da equipe', true, () => get(ref(ana, 'timeadm_admins/ana')))
await t('Ana NÃO lê a equipe toda', false, () => get(ref(ana, 'timeadm_admins')))
await t('Ana NÃO cria convite do Time ADM', false, () => set(ref(ana, 'timeadm_convites/h2'), conv()))
await t('Ana NÃO coloca a Bia na equipe', false, () => set(ref(ana, 'timeadm_admins/bia'), { nome: 'b', ativo: true, desde: agora }))
await t('Ana NÃO muda o próprio cadastro', false, () => set(ref(ana, 'timeadm_admins/ana/nome'), 'outra'))
await t('Ana NÃO se marca como dono num órgão', false, () => set(ref(ana, 'instituicoes/mcz/orgaos/semed/membros/ana'), { nome: 'a', tipo: 'secretario', ativo: true, dono: true }))
await t('Secretário NÃO lê clientes do Time ADM', false, () => get(ref(sec, 'timeadm/clientes')))
await t('Dono lê a equipe e os convites', true, async () => { await get(ref(dono, 'timeadm_admins')); await get(ref(dono, 'timeadm_convites')) })
await t('Dono desativa a Ana', true, () => set(ref(dono, 'timeadm_admins/ana/ativo'), false))
await t('Ana desativada NÃO lê clientes', false, () => get(ref(ana, 'timeadm/clientes')))
await t('Ana desativada NÃO se reativa', false, () => set(ref(ana, 'timeadm_admins/ana/ativo'), true))
await t('Dono tira a Ana da equipe', true, () => remove(ref(dono, 'timeadm_admins/ana')))
await t('Dono continua lendo clientes', true, () => get(ref(dono, 'timeadm/clientes')))
console.log(falhas ? `${falhas} FALHA(S)` : 'TUDO CERTO')
process.exit(falhas ? 1 : 0)
