/* Travas de "cada um vê o que é seu" (dono 24/12): functions/dono-do-assunto.js, os avisos e "Precisa de você hoje". Sem internet e sem banco. */
const assert = require('assert')
const dados = {}
const no = (p, criar) => p.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k] ?? (criar ? (o[k] = {}) : undefined)), dados)
const ref = (p = '') => ({
  get: async () => { const v = no(p); return { val: () => v ?? null, exists: () => v != null } },
  set: async (v) => { const i = p.lastIndexOf('/'), pai = no(p.slice(0, i), true), k = p.slice(i + 1); if (v === null) delete pai[k]; else pai[k] = JSON.parse(JSON.stringify(v)) },
  child: (c) => ref(`${p}/${c}`),
})
const avisados = []
const admin = { database: () => ({ ref }), auth: () => ({ getUser: async () => null }), messaging: () => ({ sendEachForMulticast: async (m) => { avisados.push([m.tokens[0], m.data.titulo]); return { responses: [{ success: true }] } } }) }
const Module = require('module'), carregar = Module._load
Module._load = function (n, ...r) { return n === 'firebase-admin' ? admin : n === './aparelhos' ? { tokensDe: async (u) => ({ a: { token: u } }) } : carregar.call(this, n, ...r) }
const { gerarAlertas } = require('./alertas'), { montar, resumoDe } = require('./leitura'), obras = require('./obras')
const { avisoDeFora } = require('./dono-do-assunto')

const fila = []
const teste = (nome, fn) => fila.push([nome, fn])
const M = (tipo, uid) => ({ [uid]: { ativo: true, tipo } })
function cliente(inst, tipo) {
  for (const raiz of ['instituicoes', 'instituicoes_extensoes']) (dados[raiz] ||= {})[inst] = {}
  dados.instituicoes[inst].orgaos = {
    gab: { config: { nome: 'Gabinete' }, membros: M('prefeito', 'chefe') }, sau: { config: { nome: 'Secretaria de Saúde' }, membros: M('secretario', 'saude') },
    edu: { config: { nome: 'Secretaria de Educação' }, membros: M('secretario', 'educacao') }, faz: { config: { nome: 'Secretaria da Fazenda' }, membros: M('secretario', 'fazenda') },
    inf: { config: { nome: 'Secretaria de Infraestrutura' }, membros: M('secretario', 'infra') },
  }
  dados.instituicoes_extensoes[inst].indicadores = { lugar: { tipo, codigo: tipo === 'estado' ? '27' : '2704302', nome: tipo === 'estado' ? 'Alagoas' : 'Maceió', uf: 'AL' } }
  avisados.length = 0
}
const quem = () => [...new Set(avisados.map(([u]) => u))].sort().join()
const naTela = (inst) => Object.values(dados.instituicoes_extensoes[inst].alertas_recursos || {}).filter((a) => !a.fora_do_alerta).map((a) => a.titulo)

const CHUVA = {
  inmet: { avisos: [{ id: '9', evento: 'Chuvas Intensas', severidade: 'Perigo', peso: 2, quantas_cidades: 40, riscos: [], instrucoes: [] }] },
  cemaden: { alertas: [{ id: '1', evento: 'Deslizamento', nivel: 'Muito Alto', peso: 3, municipio: 'Pariconha' }] },
  reconhecimentos: { itens: [
    { url: 'x/p1', tipo: 'Situação de emergência', titulo: 'PORTARIA Nº 1', data: '20/12/2026', trecho: 'Reconhece a situação de emergência no Município de Pariconha, no Estado de Alagoas.' },
    { url: 'x/p2', tipo: 'Estado de calamidade pública', titulo: 'PORTARIA Nº 2', data: '20/12/2026', trecho: 'Reconhece o estado de calamidade pública em Pariconha/AL.' },
    { url: 'x/p3', tipo: 'Situação de emergência', titulo: 'PORTARIA Nº 3', data: '20/12/2026', trecho: 'Reconhece a situação de emergência em áreas do Estado de Alagoas.' }] },
}
const antesChuva = { coletado_em: 1, reconhecimentos: { itens: [] } }
teste('Governador: alerta e emergência de Pariconha não avisam; o que é do estado inteiro avisa', async () => {
  cliente('gov', 'estado')
  dados.instituicoes_extensoes.gov.alertas_recursos = { velho: { fonte: 'chuva_defesa_civil', tipo: 'chuva_alerta', origem: 'CEMADEN', titulo: 'Risco alto: Enxurrada em Pariconha' } }
  await gerarAlertas('gov', 'chuva_defesa_civil', antesChuva, CHUVA)
  const t = naTela('gov')
  assert.strictEqual(t.length, 2, t.join(' | ')); assert.ok(t.some((x) => /Chuvas Intensas/.test(x)) && t.some((x) => /PORTARIA Nº 3/.test(x)))
  assert.ok(!avisados.some(([, x]) => /Pariconha|Nº 1|Nº 2/.test(x)), 'nem no celular'); assert.strictEqual(dados.instituicoes_extensoes.gov.alertas_recursos.velho.fora_do_alerta, true)
  assert.strictEqual(quem(), 'chefe,infra', 'chuva: os chefes e a pasta que cuida')
})
teste('Prefeito da cidade avisada recebe o alerta dela', async () => {
  cliente('pref', 'municipio'); await gerarAlertas('pref', 'chuva_defesa_civil', antesChuva, CHUVA)
  assert.strictEqual(naTela('pref').length, 5)
})
const CONV = (numero, convenente) => ({ numero, convenente, ministerio: 'outras', objeto: 'x', dias: 10, fim: '2027-01-03', valor: 1, liberado: 1 })
teste('Convênio de Mata Grande não avisa o Governador, nem o do Estado avisa o prefeito', async () => {
  const novo = { lista: [], terminando: [CONV('1', 'MUNICIPIO DE MATA GRANDE - ESTADO DE ALAGOAS'), CONV('2', 'SECRETARIA DE ESTADO DA INFRAESTRUTURA')] }
  cliente('gov', 'estado'); await gerarAlertas('gov', 'convenios_federais', { coletado_em: 1 }, novo); assert.deepStrictEqual(naTela('gov'), ['Convênio 2 termina em 10 dias'])
  cliente('pref', 'municipio'); await gerarAlertas('pref', 'convenios_federais', { coletado_em: 1 }, novo); assert.deepStrictEqual(naTela('pref'), ['Convênio 1 termina em 10 dias'])
  assert.strictEqual(avisoDeFora({ tipo: 'emenda', destino: 'MATA GRANDE - AL' }, 'estado'), true); assert.strictEqual(avisoDeFora({ tipo: 'emenda', destino: 'ALAGOAS (UF)' }, 'estado'), false)
})
teste('CAUC: a pendência da Saúde vai para a Saúde; a do governo inteiro, para os chefes e a Fazenda', async () => {
  const it = (codigo, area) => ({ codigo, nome: codigo, area, situacao: 'pendente', pendente_desde: '2026-12-20' })
  cliente('pref', 'municipio'); await gerarAlertas('pref', 'cauc', null, { ente: 'Maceió', itens: [it('3.2.4', 'saude')] }); assert.strictEqual(quem(), 'chefe,saude')
  cliente('pref', 'municipio'); await gerarAlertas('pref', 'cauc', null, { ente: 'Maceió', itens: [it('1.1', null)] }); assert.strictEqual(quem(), 'chefe,fazenda')
})
teste('Obra que o Estado ou a universidade recebe e executa não é aviso do prefeito; sem nome, continua com ele', async () => {
  const P = (t, e) => ({ tomadores: t ? [{ organizacao_tomador: t }] : [], executores: e ? [{ organizacao_executor: e }] : [] }), L = { nome: 'Maceió', tipo: 'municipio' }
  assert.strictEqual(obras.deFora(P('ESTADO DE ALAGOAS'), L), true); assert.strictEqual(obras.deFora(P('UNIVERSIDADE FEDERAL DE ALAGOAS', 'UNIVERSIDADE FEDERAL DE ALAGOAS'), L), true)
  assert.strictEqual(obras.deFora(P('MUNICIPIO DE MACEIO', 'ESTADO DE ALAGOAS'), L), false); assert.strictEqual(obras.deFora(P(), L), false)
  assert.strictEqual(obras.temEstado({ tomadores: [{ organizacao_tomador: 'MUNICIPIO DE MATA GRANDE - ESTADO DE ALAGOAS' }] }), false)
  const O = (id, x) => ({ id, nome: id, situacao: 'Em execução', area: 'saude', valor: 1, ...x }), a = { coletado_em: 1, obras: [O('a'), O('b', { de_fora: true })] }
  cliente('pref', 'municipio'); await gerarAlertas('pref', 'obras_federais', a, { local: 'cidade', obras: a.obras.map((o) => ({ ...o, situacao: 'Paralisada' })) })
  assert.deepStrictEqual(naTela('pref'), ['Obra paralisada: a'])
})
const ver = (r, area) => r.filter((i) => i.para === undefined || i.para === (area || 'topo'))
teste('Precisa de você hoje: cada secretaria só com o número da pasta; os chefes com o do governo', () => {
  const cauc = { coletado_em: 1, pendentes: 3, itens: [{ area: 'saude', situacao: 'pendente' }, { area: null, situacao: 'pendente' }, { area: null, situacao: 'pendente' }] }
  const obra = { coletado_em: 1, local: 'cidade', total: { paradas: 7, paradas_minhas: 3, paradas_minhas_area: { educacao: 2, 'assistencia-social': 1 } } }
  const r = resumoDe({ cauc: montar('cauc', { cauc }), obras: montar('obras', { obras_federais: obra }) })
  const diz = (area) => ver(r, area).map((i) => `${i.nome}=${i.mostra}`).sort().join('; ')
  assert.strictEqual(diz(null), 'Obras federais paradas da Prefeitura=3; Pendências no CAUC=3')
  assert.strictEqual(diz('saude'), 'Pendências da Saúde no CAUC=1'); assert.strictEqual(diz('educacao'), 'Obras federais paradas da sua pasta=2')
  assert.strictEqual(diz('assistencia-social'), 'Obras federais paradas da sua pasta=1'); assert.strictEqual(diz('cultura'), '')
})
teste('Número de outro governo fica na página, sem alarme: presídio para o prefeito, nota da prefeitura para o Governador', () => {
  const pres = { presidios: { coletado_em: 1, ocupacao: 180, falta_vagas: 900 } }, l = (tipo) => montar('presidios', pres, { lugar: { tipo } })
  assert.ok(l('estado').numeros.some((n) => n.situacao === 'ruim')); assert.strictEqual(resumoDe({ presidios: l('estado') }).length, 1)
  assert.ok(l('municipio').numeros.length && l('municipio').numeros.every((n) => n.situacao === 'neutro' && n.de_fora)); assert.deepStrictEqual(resumoDe({ presidios: l('municipio') }), [])
  const t = montar('transparencia', { transparencia_pntp: { coletado_em: 1, ciclo: 2026, prefeitura: { indice: 50, anterior: 90 }, governo: { indice: 60, anterior: 90 } } }, { lugar: { tipo: 'estado' } })
  assert.strictEqual(t.numeros.find((n) => n.id === 'prefeitura').situacao, 'neutro'); assert.strictEqual(t.numeros.find((n) => n.id === 'governo').situacao, 'ruim')
})
;(async () => {
  let falhas = 0
  for (const [nome, fn] of fila) try { await fn(); console.log('ok  ', nome) } catch (x) { falhas++; console.log('FALHOU', nome, '\n      ', x.message) }
  console.log(falhas ? `\n${falhas} trava(s) falharam.` : `\nTodas as ${fila.length} travas de "cada um vê o que é seu" passaram.`)
  process.exit(falhas ? 1 : 0)
})()
