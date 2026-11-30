// Testa as regras dos avisos fixados no emulador do banco (java -jar firebase-database-emulator.jar --port 9000).
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, get, set } from 'firebase/database'
const ns = 't'
const app = (n, tok) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, tok ? { mockUserToken: tok } : undefined); return d }
const admin = app('adm', { sub: 'owner', email: 'x' })
const seed = async () => {
  const r = await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
    orgaos: { gab: { config: { modelo: 1 } }, semed: { config: { modelo: 1 } }, unica: { config: { modelo: 3 } } },
    instituicoes: {
      mcz: { config: { gabinete_org: 'gab', orgaos: { gab: 'Gabinete', semed: 'SEMED' } }, orgaos: {
        gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
        semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true } } },
      } },
      uni: { config: { orgaos: { unica: 'SEC' } }, orgaos: { unica: { membros: { sec2: { nome: 'S2', tipo: 'secretario', ativo: true }, s2: { nome: 'X', tipo: 'setor', ativo: true } } } } },
    },
  }) })
  if (!r.ok) throw new Error(await r.text())
}
await seed()
const u = (uid, email = uid + '@x.com') => app(uid, { sub: uid, user_id: uid, email, email_verified: true })
const av = (por, org) => ({ titulo: 'T', texto: 'x', em: Date.now(), por, por_nome: 'n', por_cargo: 'c', org, para_nome: 'todas' })
const P = (inst, org, id) => `instituicoes/${inst}/orgaos/${org}/fixados/${id}`
let falhas = 0
const t = async (nome, esperado, f) => { let ok; try { await f(); ok = true } catch { ok = false } const bom = ok === esperado; if (!bom) falhas++; console.log((bom ? 'OK  ' : 'FALHOU ') + nome + ' -> ' + (ok ? 'permitido' : 'negado')) }
const pref = u('pref'), gp = u('gp'), sec = u('sec'), serv = u('serv'), sec2 = u('sec2'), s2 = u('s2'), dono = u('donoid', 'bene.jr84@gmail.com')
await t('Prefeito envia para Gabinete + SEMED', true, () => update(ref(pref), { [P('mcz', 'gab', 'a1')]: av('pref', 'gab'), [P('mcz', 'semed', 'a1')]: av('pref', 'gab') }))
await t('Gabinete do Prefeito envia', true, () => update(ref(gp), { [P('mcz', 'semed', 'a2')]: av('gp', 'gab') }))
await t('Secretário (contratante prefeitura) NÃO envia', false, () => update(ref(sec), { [P('mcz', 'semed', 'a3')]: av('sec', 'semed') }))
await t('Servidor NÃO envia', false, () => update(ref(serv), { [P('mcz', 'semed', 'a4')]: av('serv', 'semed') }))
await t('Servidor NÃO finge ser do gabinete', false, () => update(ref(serv), { [P('mcz', 'semed', 'a5')]: av('serv', 'gab') }))
await t('Secretário de secretaria única envia', true, () => update(ref(sec2), { [P('uni', 'unica', 'b1')]: av('sec2', 'unica') }))
await t('Servidor da secretaria única NÃO envia', false, () => update(ref(s2), { [P('uni', 'unica', 'b2')]: av('s2', 'unica') }))
await t('Time ADM (dono) envia para qualquer cliente', true, () => update(ref(dono), { [P('mcz', 'semed', 'c1')]: av('donoid', 'semed') }))
await t('Gabinete não assina com nome de outro', false, () => update(ref(gp), { [P('mcz', 'semed', 'a6')]: av('pref', 'gab') }))
await t('Servidor lê os avisos da SEMED', true, () => get(ref(serv, P('mcz', 'semed', ''))))
await t('Servidor da SEMED NÃO lê os do Gabinete', false, () => get(ref(serv, P('mcz', 'gab', ''))))
await t('Gabinete lê os da SEMED (contagem)', true, () => get(ref(gp, P('mcz', 'semed', ''))))
await t('Servidor fecha o aviso (lidos)', true, () => update(ref(serv, P('mcz', 'semed', 'a1') + '/lidos'), { serv: Date.now() }))
await t('Servidor NÃO fecha pelo outro', false, () => update(ref(serv, P('mcz', 'semed', 'a1') + '/lidos'), { sec: Date.now() }))
await t('Servidor NÃO retira aviso', false, () => set(ref(serv, P('mcz', 'semed', 'a1') + '/retirado_em'), Date.now()))
await t('Servidor NÃO cria lidos em aviso que não existe', false, () => update(ref(serv, P('mcz', 'semed', 'zz') + '/lidos'), { serv: 1 }))
await t('Gabinete retira aviso do Prefeito', true, () => update(ref(gp), { [P('mcz', 'gab', 'a1') + '/retirado_em']: Date.now(), [P('mcz', 'semed', 'a1') + '/retirado_em']: Date.now() }))
await t('Secretário NÃO retira', false, () => set(ref(sec, P('mcz', 'semed', 'a2') + '/retirado_em'), Date.now()))
console.log(falhas ? `${falhas} FALHAS` : 'TUDO CERTO')
process.exit(falhas ? 1 : 0)
