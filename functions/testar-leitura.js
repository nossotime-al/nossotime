/* Travas da leitura dos dados públicos (dono 23/12, Modelo A). Rodar: node functions/testar-leitura.js */
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { LEITURAS, JUNTAS, montar, prever, fmt, gravarLeituras, resumoDe } = require('./leitura')
const { posicao, CAPITAIS, coletarComparacao } = require('./comparar')
const { NOMES_UF } = require('./inep')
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
  const ia = ler('functions/ia.js'), federais = {}
  require('./ia-federais').acrescentar(federais, {}, {})
  for (const q of Object.keys(LEITURAS)) assert.ok(q.startsWith('datasus_') ? ia.includes(q.slice(8)) : q in federais || ia.includes(`QUADROS.${q} =`) || new RegExp(`\\b${q}: \\[`).test(ia), q)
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

// "Bom ou ruim?" (dono 23/12): os 27 estados com a cobertura que o Ministério publicou em setembro de 2026
const UF_APS = { 14: 100, 22: 99.51, 16: 98.29, 17: 97.98, 25: 97.23, 28: 95.76, 42: 94.31, 12: 93.45, 23: 92.38, 24: 92.31, 21: 91.74, 31: 91.74, 32: 90.35, 50: 90.1, 29: 89.32, 26: 88.99, 27: 88.21, 43: 87.57, 51: 86.01, 11: 85.49, 15: 85.03, 41: 85, 52: 78.58, 33: 77.21, 13: 75.88, 53: 75.79, 35: 66.71 }
const comC = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => ['c' + k, v]))
const APS_AL = { coletado_em: 1, competencia: '2026-09', valor: 88.21, equipes: { esf: 1080 }, serie: [80.39, 80.39, 80.37, 82.52, 88.32, 88.32, 88.46, 88.47, 88.48, 88.46, 88.49, 88.5, 88.54, 88.52, 88.52, 88.53, 88.42, 88.32, 88.29, 88.53, 88.29, 88.29, 88.32, 88.32, 88.21].map((cobertura, i) => ({ mes: `${2024 + Math.floor((i + 8) / 12)}-${String((i + 8) % 12 + 1).padStart(2, '0')}`, cobertura })) }
const COMP = (v = UF_APS, ref = '2026-09') => ({ grupo: 'estados', local_codigo: '27', numeros: { datasus_rx_aps: { cobertura: { ref, v: comC(v) } } } })
const lerAps = (comp) => acha(montar('datasus_rx_aps', { rx_aps: APS_AL }, { comp, lugar: { tipo: 'estado', codigo: '27' } }), 'cobertura')

teste('Bom ou ruim: o número parado diz desde quando, e Alagoas aparece como último do Nordeste e 17º do Brasil', () => {
  const n = lerAps(COMP())
  assert.equal(`${n.curta.forte} ${n.curta.resto}`, 'Parado em 88,2% desde janeiro de 2025.'); assert.equal(n.curta.seta, 'igual')
  assert.equal(n.compara.forte + n.compara.resto, 'Último lugar no Nordeste e 17º no Brasil. O melhor da região: Piauí, com 99,5%.')
  assert.equal(n.compara.tom, 'ruim'); assert.equal(n.situacao, 'atencao')
})
teste('Bom ou ruim: sem o mesmo mês, sem o mesmo valor, sem toda a região ou de outro lugar, não compara', () => {
  assert.equal(lerAps(COMP(UF_APS, '2026-08')).compara, undefined)
  assert.equal(lerAps(COMP({ ...UF_APS, 27: 87 })).compara, undefined)
  const { 22: _piaui, ...semPiaui } = UF_APS
  assert.equal(lerAps(COMP(semPiaui)).compara, undefined)
  assert.equal(lerAps({ ...COMP(), local_codigo: '26' }).compara, undefined)
  assert.equal(lerAps(null).compara, undefined)
})
teste('Bom ou ruim: número que é bom quando cai inverte a ordem, e empate divide o mesmo lugar', () => {
  assert.equal(Object.keys(CAPITAIS).length, 27); assert.ok(Object.keys(CAPITAIS).every((k) => NOMES_UF[k.slice(0, 2)]))
  const v = Object.fromEntries(Object.keys(CAPITAIS).map((k, i) => [k, i + 1])), eu = '2704302', c = { ref: '2025', v: comC(v) }
  const cai = posicao(c, 'capitais', eu, { valor: v[eu], bom: 'cai' }), sobe = posicao(c, 'capitais', eu, { valor: v[eu], bom: 'sobe' })
  assert.equal(cai.br, v[eu]); assert.equal(sobe.br, 28 - v[eu]); assert.equal(cai.lider, 'São Luís')
  const igual = posicao({ ref: '2025', v: comC(Object.fromEntries(Object.keys(v).map((k) => [k, 5]))) }, 'capitais', eu, { valor: 5, bom: 'sobe' })
  assert.equal(igual.br, 1); assert.equal(igual.ultimo, false)
  assert.equal(posicao(c, 'capitais', eu, { valor: v[eu] }), null)
})
teste('Comparação: fonte que falha não apaga a comparação boa e tenta de novo no dia seguinte (Ministério tirou meses do ar, 23/12)', async () => {
  const antes = COMP(), real = global.fetch
  // 24/12: o Inep também sai do ar aqui. Sem isto o teste baixava o arquivo de verdade e travava quando o site ficava lento.
  const inep = require('./inep'), doInep = ['indicador', 'ideb', 'rendimento', 'distorcao', 'indicadorTurma'].map((k) => [k, inep[k]])
  for (const [k] of doInep) inep[k] = async () => { throw new Error('fora do ar') }
  const acs = () => ({ ok: true, json: async () => [{ qtPopulacao: '100', qtCoberturaAcsAb: '50' }] })
  global.fetch = async (u) => { if (/cobertura\/acs/.test(u)) return acs(); if (/cobertura\/aps/.test(u)) return { ok: true, json: async () => [] }; throw new Error('fora do ar') }
  try {
    const r = await coletarComparacao({ tipo: 'estado', codigo: '27' }, { ler: async (id) => (id === 'comparacao' ? antes : { competencia: '2026-09' }) })
    assert.deepEqual(r.numeros.datasus_rx_aps.cobertura, antes.numeros.datasus_rx_aps.cobertura)
    assert.equal(r.numeros.datasus_rx_aps.acs_cobertura.v.c27, 50)
    assert.equal(r.tentar_amanha, true); assert.ok(r.sem_dado.includes('datasus_rx_aps/cobertura'))
  } finally { global.fetch = real; Object.assign(inep, Object.fromEntries(doInep)) }
})
teste('Explicação do toque: sem nada a dizer não existe, e nunca fala em falta de histórico', () => {
  const l = montar('educacao', { educacao_inep: { coletado_em: 1, anos: { ideb: 2025 }, cidade: { ideb: { iniciais: 5.4 } } } })
  assert.equal(l.numeros[0].curta, undefined)
  const { m, d } = pni(10), b = montar('datasus_pni', { pni: d }, { extra: { pni_meses: m } }).numeros.find((n) => n.id === 'bcg')
  assert.match(`${b.curta.forte} ${b.curta.resto}`, /^Caiu: estava em [\d,]+% em setembro de 2026\. Nesse ritmo, chega a [\d,]+% em dezembro de 2026\. A meta é 90%\.$/)
  assert.ok(![...l.numeros, b].some((n) => n.curta && /hist[óo]ric|ainda/i.test(n.curta.resto)))
})
teste('Precisa de você hoje: o pior de cada dado, só o que pede ação, com a página e o cartão certos', () => {
  const { m, d } = pni(10)
  const r = resumoDe({ datasus_pni: montar('datasus_pni', { pni: d }, { extra: { pni_meses: m } }), datasus_rx_aps: montar('datasus_rx_aps', { rx_aps: APS_AL }, { comp: COMP(), lugar: { codigo: '27' } }), educacao: montar('educacao', { educacao_inep: { coletado_em: 1, anos: {}, cidade: { matriculas: 10 } } }) })
  assert.deepEqual(r.map((i) => [i.quadro, i.pagina, i.abre, i.id]), [['datasus_pni', 'datasus2', 'pni', 'bcg'], ['datasus_rx_aps', 'datasus', 'rx_aps', 'cobertura']])
  assert.equal(r[1].forte, 'Último lugar no Nordeste')
})

// dono 23/12, 18h45: a explicação do número em todos os outros dados (functions/leitura-outros.js)
const { exemplos } = require('./leitura-exemplos'), { LEITURAS_OUTROS } = require('./leitura-outros')
const SO_DE = { icms: 'municipio', despesaestado: 'estado' } // quadro que só existe para a cidade ou só para o estado
const dito = (n) => (n.curta ? `${n.curta.forte} ${n.curta.resto}` : ''), comparado = (n) => (n.compara ? n.compara.forte + n.compara.resto : '')
teste('Outros dados: todo quadro lê pelo menos um número, na cidade e no estado, com frase inteira', () => {
  for (const tipo of ['municipio', 'estado']) {
    const e = exemplos(tipo)
    for (const q of Object.keys(LEITURAS_OUTROS)) {
      const l = montar(q, e)
      if (SO_DE[q] && SO_DE[q] !== tipo) { assert.equal(l, null, q); continue }
      assert.ok(l && l.numeros.length, `${q} sem número (${tipo})`)
      assert.equal(new Set(l.numeros.map((n) => n.id)).size, l.numeros.length, `${q} repete id`)
      for (const n of l.numeros) for (const t of [n.nome, n.mostra, n.frase, dito(n), comparado(n), n.ref || '']) assert.ok(!/undefined|NaN|null|\[object|\*|—|  /.test(t), `${q}/${n.id}: ${t}`)
    }
  }
})
teste('Outros dados: conta que ainda soma no ano só compara com o mesmo período, e nunca com a coleta passada', () => {
  const e = exemplos('municipio'), n = acha(montar('repasses', e), 'total')
  assert.equal(n.antes, undefined); assert.equal(dito(n), '')
  assert.equal(dito(acha(montar('exportacoes', e), 'exportado')), 'Caiu: estava em US$ 402 mi no mesmo período de 2025.')
  // com a história das coletas guardada continua sem comparar: janeiro contra dezembro enganaria
  const hist = Object.fromEntries(['2026-10-01', '2026-11-01', '2026-12-01'].map((dia, i) => [dia, { total: 1e8 * (i + 1) }]))
  assert.equal(acha(montar('repasses', e, { hist }), 'total').antes, undefined)
})
teste('Outros dados: ser pior que a média informa, mas não põe na lista "Precisa de você hoje"', () => {
  const l = montar('ibge', { alfabetizacao: { valor: 80, comparar: { estado: 82.3 } } })
  assert.match(comparado(l.numeros[0]), /^Pior que a média do estado/); assert.equal(l.numeros[0].peso, 0); assert.deepEqual(resumoDe({ ibge: l }), [])
})
teste('Outros dados: CAUC, meta da lei e pessoas x famílias', () => {
  const e = exemplos('municipio')
  assert.match(dito(montar('cauc', e).numeros[0]), /^2 pendências: /)
  // o mínimo da lei é do ano inteiro: no 5º bimestre, 24,1% no ensino ainda não é "abaixo da meta"
  assert.ok(!/meta/i.test(dito(montar('siconfi', e).numeros.find((n) => n.valor === 24.1))))
  assert.match(dito(montar('siconfi', { siconfi: { ...e.siconfi, periodo: 6 } }).numeros.find((n) => n.valor === 24.1)), /^Abaixo da meta/)
  const c = structuredClone(e.cadunico); c.anterior.medida = 'familias'; c.serie = []
  assert.ok(montar('assistencia', { cadunico: c }).numeros.filter((n) => /Pessoas/.test(n.nome)).every((n) => !n.antes))
})

;(async () => {
  let falhas = 0
  for (const [nome, fn] of fila) try { await fn(); console.log('ok  ', nome) } catch (x) { falhas++; console.log('FALHOU', nome, '\n      ', x.message) }
  console.log(falhas ? `\n${falhas} trava(s) da leitura falharam.` : `\nTodas as ${fila.length} travas da leitura passaram.`)
  process.exit(falhas ? 1 : 0)
})()
