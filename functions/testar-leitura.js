/* Travas da leitura dos dados públicos (dono 23/12, Modelo A). Rodar: node functions/testar-leitura.js */
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { LEITURAS, JUNTAS, montar, prever, fmt, gravarLeituras } = require('./leitura')
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
const fila = []
const teste = (nome, fn) => fila.push([nome, fn])
const acha = (l, id) => l.numeros.find((n) => n.id === id)

// Maceió de mentira: 12.000 nascidos, BCG caindo e Penta na meta
const mesesPni = (n, bcg = (i) => 1000 - i * 30) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`2026-${String(k + 1).padStart(2, '0')}`, { alvo: { bcg: bcg(k + 1), penta: 960 } }]))
function pni(n, bcg) {
  const m = mesesPni(n, bcg)
  const c = (k) => Math.round((Object.values(m).reduce((t, x) => t + x.alvo[k], 0) / (12000 * (n / 12))) * 1000) / 10
  return { m, d: { ano: 2026, ate_mes: n, meses_lidos: Object.keys(m).map((k) => Number(k.slice(5))), populacao_alvo: [12000, 12000], coletado_em: 1,
    cobertura: { bcg: { nome: 'BCG', meta: 90, cobertura: c('bcg') }, penta: { nome: 'Penta', meta: 95, cobertura: c('penta') } } } }
}

teste('Vacina: a pior vira a frase, com a distância da meta e a queda; a previsão soma as doses do resto do ano', () => {
  const { m, d } = pni(10)
  const l = montar('datasus_pni', { pni: d }, { extra: { pni_meses: m } })
  const b = l.numeros[0]
  assert.equal(b.nome, 'BCG')
  assert.equal(b.frase, 'A vacina BCG está em 83,5% e a meta é 90%: faltam 6,5 pontos, e caiu 1,5 ponto desde setembro de 2026.')
  assert.equal(b.serie.at(-1).v, d.cobertura.bcg.cobertura)
  // (8.350 doses + 2 meses de 730) / 12.000
  assert.equal(b.prev.v, 81.8); assert.equal(b.prev.quando, 'em dezembro de 2026')
  assert.match(b.nota, /1\.225 doses por mês/)
  assert.equal(acha(l, 'penta').situacao, 'bom')
})
teste('Vacina: história que não bate com o número do robô não aparece, e ano fechado não tem previsão', () => {
  const { m, d } = pni(10)
  const torta = montar('datasus_pni', { pni: { ...d, cobertura: { bcg: { ...d.cobertura.bcg, cobertura: 60 } } } }, { extra: { pni_meses: m } })
  assert.ok(!torta.numeros[0].serie && torta.numeros[0].prev.motivo)
  const f = pni(12)
  assert.match(montar('datasus_pni', { pni: f.d }, { extra: { pni_meses: f.m } }).numeros[0].prev.motivo, /ano fechou/)
  // sem os meses guardados: a página continua, sem história e sem previsão
  assert.ok(montar('datasus_pni', { pni: d }).numeros[0].prev.motivo)
})
teste('Previsão: só com histórico e ritmo claro; nunca em número que muda com a época nem em ano incompleto', () => {
  const s = (vs) => vs.map((v, i) => ({ t: String(2019 + i), v }))
  assert.equal(prever({ passo: 'ano', u: '%', serie: s([60, 62, 64, 66, 68]) }).v, 70)
  assert.equal(prever({ passo: 'ano', u: '%', serie: s([90, 94, 98, 100]) }).v, 100) // não passa de 100%
  assert.equal(prever({ passo: 'ano', serie: s([30, 20, 10, 1]) }).v, 0) // nem abaixo de zero
  for (const x of [{ passo: 'ano', serie: s([1, 2, 3]) }, { passo: 'ano', serie: s([5, 1, 6, 2, 5]) }, { passo: 'ano', sazonal: true, serie: s([1, 2, 3, 4, 5]) }, { passo: 'ano', parcial: true, serie: s([1, 2, 3, 4, 5]) }]) {
    const p = prever(x); assert.ok(p.v === undefined && p.motivo.length > 20)
  }
})
teste('Ano que ainda recebe registro não vira "caiu"', () => {
  const l = montar('datasus_rx_doen', { rx_doencas: { doencas: [{ id: 'tb', nome: 'Tuberculose', serie: [{ ano: 2024, n: 900 }, { ano: 2025, n: 300 }] }, { id: 'hans', nome: 'Hanseníase', serie: [{ ano: 2024, n: 100 }, { ano: 2025, n: 160 }] }] } })
  const t = acha(l, 'tb'), h = acha(l, 'hans')
  assert.ok(!t.mudou && !/caiu/.test(t.frase) && t.situacao === 'neutro')
  assert.equal(h.situacao, 'ruim'); assert.match(h.frase, /subiu 60%: de 100 em 2024 para 160 em 2025/)
})
teste('Internações: compara com o mesmo mês do ano passado, não com o mês anterior', () => {
  const l = montar('datasus_sih', { sih: { ultimo: { mes: '2026-09', internacoes: 5000, taxa_mortalidade: 6.2 }, mesmo_mes_ano_passado: { mes: '2025-09', internacoes: 4000, taxa_mortalidade: 5 }, serie: [{ mes: '2026-08', internacoes: 9000 }, { mes: '2026-09', internacoes: 5000 }] } })
  assert.equal(acha(l, 'internacoes').antes.v, 4000)
  assert.equal(l.numeros[0].id, 'mortes'); assert.equal(l.numeros[0].situacao, 'atencao')
})
teste('Educação: IDEB zerado ou vazio fica de fora; reprovação menor é bom', () => {
  const l = montar('educacao', { educacao_inep: { anos: { ideb: 2025, rendimento: 2025 }, cidade: { ideb: { iniciais: 5.4, finais: 0, medio: null }, rendimento: { aprovacao: 92, reprovacao: 6, abandono: 0 } } } })
  assert.deepEqual(l.numeros.map((n) => n.id).sort(), ['abandono', 'aprovacao', 'ideb_iniciais', 'reprovacao'])
  assert.equal(acha(l, 'reprovacao').bom, 'cai')
})
teste('Educação e merenda: ano aberto não se compara com o ano fechado', () => {
  const at = { ano: 2026, periodo: 5, mde: { aplicado: 22, minimo: 25 } }
  const l = montar('educmerenda', { educacao_gasto: { educacao: { atual: at, anos: [at, { ano: 2025, periodo: 6, mde: { aplicado: 27, minimo: 25 } }] } } })
  assert.ok(!acha(l, 'mde').antes); assert.match(acha(l, 'mde').nota, /ainda não fechou/)
})
teste('Fonte sem número (falhou ou vazia) não vira leitura nem quebra', () => {
  for (const q of Object.keys(LEITURAS)) for (const d of [null, {}, { erro: 'x', tentativa_em: 1 }]) assert.equal(montar(q, Object.fromEntries(LEITURAS[q].fontes.map((f) => [f, d]))), null, q)
})
teste('Todo quadro da leitura existe na análise e usa as mesmas fontes; toda junta aponta para um quadro', () => {
  const ia = ler('functions/ia.js')
  for (const q of Object.keys(LEITURAS)) assert.ok(q.startsWith('datasus_') ? ia.includes(q.slice(8)) : ia.includes(`QUADROS.${q} =`) || new RegExp(`\\b${q}: \\[`).test(ia), q)
  for (const k of Object.values(JUNTAS).flat()) assert.ok(LEITURAS['datasus_' + k], k)
})
teste('Número escrito como a pessoa lê', () => {
  assert.equal(fmt(78.4, '%'), '78,4%'); assert.equal(fmt(1234567, 'R$'), 'R$ 1,2 mi'); assert.equal(fmt(12345), '12.345'); assert.equal(fmt(5.6, 'nota'), '5,6')
})

/** Banco de mentira, com a ordem e o limite que a leitura usa. */
function banco(inicio) {
  const dados = structuredClone(inicio), gravou = []
  const pega = (c) => c.split('/').reduce((o, k) => (o == null ? o : o[k]), dados) ?? null
  const no = (c) => ({ child: (x) => no(`${c}/${x}`), get: async () => ({ val: () => pega(c) }), orderByKey: () => no(c), limitToLast: () => no(c),
    set: async (v) => { assert.ok(!JSON.stringify(v, (_, x) => (x === undefined ? '__undef' : x)).includes('__undef'), 'undefined no banco: ' + c); gravou.push(c); const p = c.split('/'), f = p.pop(); let o = dados; for (const k of p) o = o[k] ??= {}; o[f] = structuredClone(v) } })
  return { db: { ref: no }, dados, gravou }
}
teste('Coleta: grava a leitura, guarda o dia só quando algo mudou, usa a história e nunca apaga a última leitura boa', async () => {
  const { m, d } = pni(10)
  const inep = (r) => ({ coletado_em: 1, anos: { rendimento: 2025 }, cidade: { rendimento: { aprovacao: 90, reprovacao: r } } })
  const b = banco({ instituicoes_extensoes: { mcz: { indicadores: { pni: d, pni_meses: m, educacao_inep: inep(6) } } } })
  const t0 = Date.parse('2026-12-01T09:00:00Z'), dia = 864e5
  const r = await gravarLeituras('mcz', { db: b.db, agora: t0 })
  assert.deepEqual(r.falhou, []); assert.deepEqual(r.feitas, ['datasus_pni', 'educacao', 'datasus2'])
  const e = b.dados.instituicoes_extensoes.mcz
  assert.equal(e.indicadores_leitura.datasus2.numeros[0].abre, 'pni')
  await gravarLeituras('mcz', { db: b.db, agora: t0 + dia })
  assert.deepEqual(Object.keys(e.indicadores_historico.educacao), ['2026-12-01'])
  e.indicadores.educacao_inep = inep(9)
  await gravarLeituras('mcz', { db: b.db, agora: t0 + 2 * dia, fontes: ['educacao_inep'] })
  assert.deepEqual(Object.keys(e.indicadores_historico.educacao), ['2026-12-01', '2026-12-03'])
  const n = e.indicadores_leitura.educacao.numeros[0]
  assert.equal(n.id, 'reprovacao'); assert.equal(n.antes.v, 6); assert.equal(n.mudou, 'subiu')
  e.indicadores.educacao_inep = { erro: 'fora do ar', coletado_em: 1 }
  await gravarLeituras('mcz', { db: b.db, agora: t0 + 3 * dia })
  assert.equal(e.indicadores_leitura.educacao.numeros[0].id, 'reprovacao')
  assert.ok(!b.gravou.some((c) => /\/indicadores\//.test(c)), 'a leitura mexeu no dado coletado')
})

;(async () => {
  let falhas = 0
  for (const [nome, fn] of fila) try { await fn(); console.log('ok  ', nome) } catch (x) { falhas++; console.log('FALHOU', nome, '\n      ', x.message) }
  console.log(falhas ? `\n${falhas} trava(s) da leitura falharam.` : `\nTodas as ${fila.length} travas da leitura passaram.`)
  process.exit(falhas ? 1 : 0)
})()
