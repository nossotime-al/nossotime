/*
 * Uma vez só (dono 27/12: "quando você exclui a Meta e qualquer projeto que tenha dentro dessa Meta, tudo que era relacionado
 * a ela também tem que ser excluído"). Faz nas sobras antigas o mesmo que o servidor já faz sozinho desde hoje
 * (functions/apagar-junto-conta.js): para cada projeto e reunião que estão na lixeira, tira os cartões do painel, as ligações
 * com a meta e os avisos que apontam para eles. Cartões e ligações ficam guardados na lixeira do projeto e voltam se o ADM
 * restaurar. Tira também a ligação com a meta de projeto que não existe mais em lugar nenhum. O registro mostra só contagens.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const { oQueSaiDoProjeto } = require('./apagar-junto-conta')
const obj = (v) => (v && typeof v === 'object' ? v : {})
;(async () => {
  const insts = Object.keys(obj((await db.ref('instituicoes').get()).val()))
  const tot = { cartoes: 0, avisos: 0, ligacoes: 0, outros: 0 }, todas = []
  for (const inst of insts) {
    const orgs = obj((await db.ref(`instituicoes/${inst}/orgaos`).get()).val())
    const vivos = new Set(), lix = new Set()
    for (const o of Object.values(orgs)) { for (const id of Object.keys(obj(obj(o).itens))) vivos.add(id); for (const k of Object.keys(obj(obj(o).lixeira))) if (k.startsWith('item_')) lix.add(k.slice(5)) }
    for (const [org, o0] of Object.entries(orgs)) {
      const o = obj(o0), b = `instituicoes/${inst}/orgaos/${org}`, mud = {}
      const conta1 = (m) => { for (const k of Object.keys(m)) { const r = k.slice(b.length + 1); if (r.startsWith('caixa/')) tot.cartoes++; else if (r.startsWith('avisos/')) tot.avisos++; else if (r.startsWith('planos/')) tot.ligacoes++; else tot.outros++ } }
      // projetos na lixeira deste órgão: o mesmo que o servidor faz, guardando o que sai para voltar na restauração
      for (const k of Object.keys(obj(o.lixeira))) {
        if (!k.startsWith('item_')) continue
        const id = k.slice(5)
        if (vivos.has(id)) continue
        const r = oQueSaiDoProjeto(o, id, b)
        if (!Object.keys(r.mud).length) continue
        conta1(r.mud); Object.assign(mud, r.mud)
        if (Object.keys(r.levou).length) mud[`${b}/lixeira/${k}/levou`] = { ...obj(obj(o.lixeira[k]).levou), ...r.levou }
      }
      // ligação com a meta de projeto que não existe em lugar nenhum (nem na lixeira)
      for (const [pid, p] of Object.entries(obj(o.planos))) for (const [g, pr] of Object.entries(obj(obj(p).programas))) for (const id of Object.keys(obj(obj(pr).itens)))
        if (!vivos.has(id) && !lix.has(id) && !(`${b}/planos/${pid}/programas/${g}/itens/${id}` in mud)) { mud[`${b}/planos/${pid}/programas/${g}/itens/${id}`] = null; tot.ligacoes++ }
      // avisos de reunião que está na lixeira
      const rl = new Set(Object.keys(obj(o.lixeira)).filter((k) => k.startsWith('reuniao_')).map((k) => k.slice(8)).filter((id) => !obj(o.reunioes)[id] && obj(o.lixeira[`reuniao_${id}`]).excluido_nome !== 'Nosso Time (pedido do dono)'))
      for (const [uid, av] of Object.entries(obj(o.avisos))) for (const [k, a] of Object.entries(obj(av))) if (rl.has(obj(a).reuniao) && !(`${b}/avisos/${uid}/${k}` in mud)) { mud[`${b}/avisos/${uid}/${k}`] = null; tot.avisos++ }
      if (Object.keys(mud).length) todas.push(mud)
    }
  }
  // o dono aprovou 4 cartões, 9 avisos e 24 ligações (27/12 22h10): se passar disso, não mexe em nada
  if (tot.cartoes > 4 || tot.avisos > 9 || tot.ligacoes > 24 || tot.outros > 0) { console.log('Passou do aprovado, nada foi mexido:', JSON.stringify(tot)); process.exit(1) }
  for (const m of todas) await db.ref().update(m)
  // confere: nada mais apontando para projeto ou reunião apagada
  let resta = 0
  for (const inst of insts) { const orgs = obj((await db.ref(`instituicoes/${inst}/orgaos`).get()).val()); const vivos = new Set(); for (const o of Object.values(orgs)) for (const id of Object.keys(obj(obj(o).itens))) vivos.add(id)
    for (const o0 of Object.values(orgs)) { const o = obj(o0); for (const k of Object.keys(obj(o.lixeira))) if (k.startsWith('item_') && !vivos.has(k.slice(5))) { const id = k.slice(5); for (const c of Object.values(obj(o.caixa))) if (obj(c)[id] != null) resta++; for (const av of Object.values(obj(o.avisos))) for (const a of Object.values(obj(av))) if (obj(a).item === id) resta++ } } }
  console.log('Sobrou apontando para projeto apagado:', resta)
  console.log('Feito:', JSON.stringify(tot))
  process.exit(0)
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
