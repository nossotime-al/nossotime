/*
 * Pacotão item 2 (dono 21/12, "aprovo"): ativar as secretarias do Governo de Alagoas que estão "implantando" no Time ADM
 * e conferir quem vê o quê: o gabinete do Governador e a supersecretaria veem todas; as outras só a sua (item 4).
 * Não apaga nada. Não mostra e-mail no registro.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta FIREBASE_CONTA'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const v = async (p) => (await db.ref(p).get()).val()
const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
// mesma conta do Time ADM (instituicaoDe em timeadm/src/lib.ts)
const instDe = (id, c) => c.instituicao ? c.instituicao : id === 'semed-maceio' ? 'prefeitura-maceio' : c.prefeitura ? slug(c.prefeitura) : id
;(async () => {
  const cl = (await v('timeadm/clientes')) || {}
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) {
    console.log(`\n== ${inst}`)
    const cfg = (await v(`instituicoes/${inst}/config`)) || {}
    const gab = (await v(`instituicoes/${inst}/gabinete`)) || {}
    console.log(`gabinete_org=${cfg.gabinete_org || '-'} governanca_org=${cfg.governanca_org || '-'} pessoas no mapa do gabinete=${Object.keys(gab).length} secretarias listadas=${Object.keys(cfg.orgaos || {}).length}`)
    const doInst = Object.entries(cl).filter(([id, c]) => instDe(id, c) === inst)
    for (const [id, c] of doInst) {
      const listada = Boolean(cfg.orgaos && cfg.orgaos[id])
      const mem = (await v(`instituicoes/${inst}/orgaos/${id}/membros`)) || {}
      const ativos = Object.values(mem).filter((m) => m && m.ativo)
      if (!c) continue
      const tipos = {}; for (const m of ativos) tipos[m.tipo] = (tipos[m.tipo] || 0) + 1
      const noGab = ativos.length ? Object.keys(mem).filter((u) => gab[u]).length : 0
      let st = c.status
      if (inst === 'governo-de-alagoas' && c.status === 'implantando' && process.env.SIMULAR !== '1') {
        await db.ref(`timeadm/clientes/${id}`).update({ status: 'ativo', atualizado_em: Date.now() })
        st = (await v(`timeadm/clientes/${id}/status`)) + ' (ativada agora)'
      }
      const papel = id === cfg.gabinete_org ? 'GABINETE (vê tudo)' : id === cfg.governanca_org ? 'SUPERSECRETARIA (vê tudo)' : 'secretaria (só a sua, item 4)'
      console.log(`  ${id} | ${c.nome} | ${st} | ${papel} | listada=${listada} | ativos ${JSON.stringify(tipos)} | no mapa do gabinete=${noGab}`)
    }
  }

  // dono 21/12 ("1- apague"): três clientes vazios e antigos de Maceió. Só apaga se continuar sem ninguém e sem dados
  // (só a configuração), se não for cliente em uso no Time ADM; guarda cópia em timeadm/apagados_pacotao antes.
  console.log('\n== clientes vazios antigos')
  const alvos = [['instituicoes/prefeitura-de-maceio', 'nt_prefeitura-de-maceio'], ['orgaos/maceio', 'tc_maceio'], ['orgaos/prefeitura-de-maceio', 'tc_prefeitura-de-maceio']]
  for (const [cam, chave] of alvos) {
    const d = await v(cam)
    if (!d) { console.log(`  ${cam}: não existe (nada a apagar)`); continue }
    const id = cam.split('/')[1]
    const emUso = Boolean(cl[id])
    const chaves = Object.keys(d)
    let vazio = chaves.every((k) => k === 'config' || k === 'orgaos')
    if (d.orgaos) for (const [o, x] of Object.entries(d.orgaos)) { const ks = Object.keys(x || {}); if (!ks.every((k) => k === 'config')) vazio = false; console.log(`    órgão ${o}: ${ks.join(',')}`) }
    console.log(`  ${cam}: chaves=${chaves.join(',')} | cliente em uso no Time ADM=${emUso} | vazio=${vazio}`)
    if (!vazio || emUso || process.env.SIMULAR === '1') { console.log(`  ${cam}: NÃO apagado`); continue }
    await db.ref().update({ [`timeadm/apagados_pacotao/${chave}`]: { caminho: cam, dados: d, apagado_em: Date.now(), por: 'pacotao-item-2' }, [cam]: null })
    console.log(`  ${cam}: ${(await v(cam)) ? 'FALHOU' : 'apagado (cópia em timeadm/apagados_pacotao)'}`)
  }
  process.exit(0)
})().catch((e) => { console.log('ERRO', e.message); process.exit(1) })
