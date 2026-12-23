/* Travas do "Descobrir o porquê" e "A cobrança deu resultado?" (dono 23/12, modelos A + C). Sem internet e sem banco.
 * Rodar: node functions/testar-porque.js */
const assert = require('assert')
const { PARES, periodo, porque, resultado, gravarPorques } = require('./porque')
const { LEITURAS, montar } = require('./leitura')
const fila = []
const teste = (nome, fn) => fila.push([nome, fn])
const mes = (i) => `2026-${String(i + 1).padStart(2, '0')}`
const serie = (vs, f = mes) => vs.map((v, i) => ({ t: f(i), v }))
const P = [88, 88, 87, 86, 82, 78, 74, 71, 71, 74, 78], E = [412, 412, 411, 410, 396, 380, 371, 371, 378, 392, 398]
const num = (x) => ({ nome: x.id, valor: x.serie[x.serie.length - 1].v, bom: 'sobe', ...x })
const penta = num({ id: 'penta', nome: 'Penta', como: 'A vacina Penta', u: '%', meta: 95, ref: 'novembro de 2026', serie: serie(P) })
const aps = (esf, acs) => ({ datasus_rx_aps: { fonte: 'APS', numeros: [num({ id: 'esf', nome: 'Equipes de saúde da família', serie: serie(esf) }), ...(acs ? [num({ id: 'acs', nome: 'Agentes', serie: serie(acs) })] : [])] } })

teste('Pares: só da mesma área e só com quadro que tem leitura', () => {
  const area = (q) => (q.startsWith('datasus') ? 'saude' : 'educacao')
  for (const [q, p] of Object.entries(PARES)) for (const l of Object.values(p)) for (const [cq, , lado] of l) {
    assert.ok(LEITURAS[q] && LEITURAS[cq], `${q} ou ${cq} sem leitura`); assert.equal(area(q), area(cq)); assert.ok(lado === 1 || lado === -1)
  }
})
teste('Período: mês e ano entram; semana e dia da coleta não', () => {
  assert.deepEqual(['10/26', '2026-10', '202610', '2025', '23/12', '50/26', 'agora'].map(periodo), ['2026-10', '2026-10', '2026-10', '2025', null, null, null])
})
teste('Pista forte quando andou junto; o que não mudou aparece como "não explica"', () => {
  const x = porque('datasus_pni', penta, aps(E, E.map(() => 530)))
  assert.equal(x.ate, '2026-08')
  assert.deepEqual(x.pistas.map((p) => [p.id, p.forca]), [['esf', 'forte'], ['acs', 'nao']])
  assert.match(x.junto, /^No mesmo período/)
})
teste('Pista não é prova: nenhuma frase diz a causa como certa', () => {
  const t = JSON.stringify([porque('datasus_pni', penta, aps(E)), porque('datasus_pni', penta, aps(E.map(() => 5)))])
  assert.ok(!/por causa|porque |causou|provocou/i.test(t), t)
})
teste('Foi para o lado contrário não é pista', () => {
  assert.equal(porque('datasus_pni', penta, aps(E.map((v) => 800 - v))).pistas[0].forca, 'nao')
})
teste('Mudou no meio e voltou: não diz "quase não mudou"', () => {
  const cai = num({ ...penta, serie: serie([90, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80]) })
  const p = porque('datasus_pni', cai, aps(E, E.map(() => 530))).pistas
  assert.deepEqual(p.map((x) => [x.id, x.forca, x.diz]), [['esf', 'nao', 'mudou em outro momento'], ['acs', 'nao', 'quase não mudou']])
})
teste('Poucos meses em comum: não inventa pista, e diz que falta história', () => {
  const x = porque('datasus_pni', penta, { datasus_rx_aps: { fonte: 'APS', numeros: [num({ id: 'esf', nome: 'Equipes', serie: serie(E).slice(8) })] } })
  assert.deepEqual(x.pistas, []); assert.match(x.junto, /faltam meses/)
})
teste('Sem piora que se sinta não há porquê', () => {
  assert.equal(porque('datasus_pni', num({ ...penta, serie: serie([90, 90.5, 90, 91, 91, 91]) }), aps(E)), null)
})
const c = { dia: '2026-08-18', v0: 74, quadro: 'datasus_pni', numero: 'penta', nome: 'Penta' }
teste('Resultado: parte do valor do mês da cobrança, mostra ritmo e quanto falta', () => {
  const r = resultado(c, penta)
  assert.deepEqual([r.estado, r.de, r.para], ['melhorou', '71%', '78%'])
  assert.match(r.frase, /^Subiu 7 pontos/); assert.match(r.meta, /faltam 17 pontos/); assert.equal(r.ritmo, 'Antes caía 3,7 pontos por mês. Depois passou a subir 2,3 pontos por mês.')
})
teste('Dado novo de antes da cobrança não conta como resultado', () => {
  assert.equal(resultado({ ...c, dia: '2026-12-23' }, penta).estado, 'esperando')
  assert.equal(resultado({ ...c, dia: '2026-11-02' }, penta).estado, 'esperando')
  const ano = num({ id: 'x', u: '%', ref: '2026', serie: serie([60, 62, 70], (i) => String(2024 + i)) })
  assert.equal(resultado({ dia: '2026-10-01', v0: 62 }, ano).estado, 'esperando')
  assert.equal(resultado({ dia: '2026-03-01', v0: 62 }, ano).estado, 'melhorou')
})
teste('Piorou e não mudou são ditos sem enfeite; "bom é cair" inverte', () => {
  assert.equal(resultado(c, { ...penta, valor: 65 }).estado, 'piorou')
  assert.equal(resultado(c, { ...penta, valor: 71.4 }).estado, 'igual')
  assert.equal(resultado(c, { ...penta, bom: 'cai', meta: undefined }).estado, 'piorou')
})
teste('Número que varia com a época: compara com o mesmo mês do ano passado, ou espera', () => {
  const v = [...Array(24)].map((_, i) => ({ t: `${2025 + (i > 11)}-${String((i % 12) + 1).padStart(2, '0')}`, v: 100 + (i % 12) * 10 }))
  const n = num({ id: 'mamo', sazonal: true, ref: 'dezembro de 2026', serie: v })
  assert.equal(resultado({ dia: '2026-08-10', v0: 170 }, n).estado, 'igual', 'subiu só porque é dezembro')
  assert.equal(resultado({ dia: '2026-08-10', v0: 170 }, { ...n, serie: v.slice(12) }).estado, 'esperando')
})
teste('Número sumiu da leitura: espera, não diz que piorou', () => assert.equal(resultado(c, null).estado, 'esperando'))
teste('Leitura de verdade: a atenção primária vira série mensal e o nome da frase vai junto', () => {
  const l = montar('datasus_rx_aps', { rx_aps: { coletado_em: 1, competencia: '2026-11', valor: 62, equipes: { esf: 398 }, acs: { ativos: 530 }, serie: E.map((esf, i) => ({ mes: mes(i), esf, cobertura: 62, acs: 530 })) } })
  const x = porque('datasus_pni', penta, { datasus_rx_aps: l })
  assert.equal(x.pistas[0].forca, 'forte'); assert.ok(l.numeros[0].como)
})
teste('Coleta: grava o porquê e o resultado, avisa uma vez, não apaga resultado bom e respeita a encerrada', async () => {
  const d = { i: { cobrancas_dados: { ana: { a: c, b: { ...c, encerrada_em: 1 } } } } }, avisos = []
  const no = (p) => ({ child: (q) => no(`${p}/${q}`), get: async () => ({ val: () => p.split('/').reduce((o, k) => (o == null ? null : o[k] ?? null), d) }),
    set: async (v) => { const k = p.split('/'), f = k.pop(); k.reduce((o, x) => (o[x] = o[x] || {}), d)[f] = v } })
  const db = { ref: (p) => no(p.replace('instituicoes_extensoes/', '')) }, avisar = async (...a) => { avisos.push(a) }
  const leva = (n) => ({ datasus_pni: { fonte: 'PNI', numeros: n ? [n] : [] }, ...aps(E) })
  d.i.indicadores_leitura = leva(penta)
  const r = await gravarPorques('i', { prontas: leva(penta), db, avisar })
  assert.deepEqual(r.falhou, []); assert.equal(d.i.indicadores_leitura.datasus_pni.porque.penta.pistas[0].forca, 'forte')
  assert.equal(d.i.cobrancas_resultado.ana.a.estado, 'melhorou'); assert.ok(!d.i.cobrancas_resultado.ana.b); assert.equal(avisos.length, 1)
  await gravarPorques('i', { prontas: leva(penta), db, avisar }); assert.equal(avisos.length, 1, 'avisou de novo sem novidade')
  await gravarPorques('i', { prontas: leva(null), db, avisar }); assert.equal(d.i.cobrancas_resultado.ana.a.estado, 'melhorou')
})

;(async () => {
  let falhas = 0
  for (const [nome, fn] of fila) try { await fn(); console.log('ok  ', nome) } catch (x) { falhas++; console.log('FALHOU', nome, '\n      ', x.message) }
  console.log(falhas ? `\n${falhas} trava(s) do porquê falharam.` : `\nTodas as ${fila.length} travas do porquê passaram.`)
  process.exit(falhas ? 1 : 0)
})()
