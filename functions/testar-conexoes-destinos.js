/*
 * Dono 27/12: dado de outro sistema para vários clientes, cada um na página escolhida. Roda sem internet e com um banco de mentira:
 * páginas de cada cliente, endereço por lugar, quadro sem dado pessoal, e o que grava, troca e apaga.
 * Uso: node functions/testar-conexoes-destinos.js   (as travas do Nosso Time chamam este teste antes de publicar)
 */
const assert = require('assert')
const Module = require('module'); const carregar = Module._load
Module._load = function (r, ...x) { if (r === '@google-cloud/functions-framework') return { http() {} }; if (r === 'firebase-admin') return {}; if (r === './dono-aviso') return { avisarDono: async () => undefined }; return carregar.call(this, r, ...x) }
const p = require('./conexoes-paginas')
const cx = require('./conexoes')

/* páginas de cada cliente */
const saude = p.paginasDe({ nome: 'Secretaria de Saúde' }), gab = p.paginasDe({ nome: 'Gabinete do Prefeito', gabinete: true })
assert.ok(saude.includes('datasus') && saude.includes('cauc') && !saude.includes('educacao') && !saude.includes('ibge'), 'a Saúde só tem as páginas dela')
assert.strictEqual(gab.length, p.PAGINAS.paginas.length, 'o Gabinete tem todas')
assert.deepStrictEqual(p.paginasDe({ nome: 'Secretaria de Comunicação' }), [], 'secretaria sem área conhecida: só página nova')
assert.ok(p.paginasDe({ nome: 'Secretaria da Fazenda' }).includes('siconfi'))

/* endereço por lugar */
assert.strictEqual(p.enderecoDe('https://x.gov.br/{uf}/{ibge}?c={IBGE}', '2704302'), 'https://x.gov.br/AL/2704302?c=2704302')
assert.strictEqual(p.enderecoDe('https://x.gov.br/a', ''), 'https://x.gov.br/a')
assert.strictEqual(p.enderecoDe('https://x.gov.br/{ibge}', ''), null)

/* o quadro */
const q = p.montarQuadro({ meta: { pagina: 1 }, dados: [
  { unidadeNome: 'UPA Norte', leitos: 12, ativo: true, cidade: { nome: 'Maceió' }, telefone: '82 9999' },
  { unidadeNome: 'UPA Sul', leitos: null, ativo: false, cidade: { nome: 'Maceió' }, obs: 'falar com 123.456.789-09 ou a@b.com' }] })
assert.deepStrictEqual(q.colunas, ['Unidade Nome', 'Leitos', 'Ativo', 'Cidade nome', 'Obs'])
assert.deepStrictEqual(q.linhas, [['UPA Norte', 12, 'Sim', 'Maceió', ''], ['UPA Sul', '', 'Não', 'Maceió', 'falar com ••• ou •••']])
assert.deepStrictEqual([q.total, q.tirou], [2, 1])
const pac = p.montarQuadro([{ nome: 'Fulano', cpf: '12345678909', dataNascimento: '1990-01-01', paciente: { nome: 'Beltrano' }, bairro: 'Pajuçara' }])
assert.deepStrictEqual(pac.colunas, ['Bairro'], 'nome, CPF, nascimento e paciente nunca vão para a página')
assert.strictEqual(p.montarQuadro(Array.from({ length: 900 }, (_, i) => ({ i }))).linhas.length, 200)
assert.strictEqual(p.montarQuadro(Array.from({ length: 900 }, (_, i) => ({ i }))).total, 900)
assert.deepStrictEqual(p.montarQuadro({ total: 5, email: 'a@b.c' }).linhas, [['Total', 5]])
assert.deepStrictEqual(p.montarQuadro([]).linhas, []); assert.deepStrictEqual(p.montarQuadro(null).linhas, [])
assert.deepStrictEqual(p.paraBanco({ 'a.b/c': [{ '': 1 }] }), { a_b_c: [{ _: 1 }] })

/* banco de mentira */
function banco(raiz) {
  const ler = (c) => c.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), raiz)
  const por = (c, v) => { const k = c.split('/').filter(Boolean), u = k.pop(); let o = raiz; for (const x of k) o = o[x] ??= {}; if (v == null) delete o[u]; else o[u] = structuredClone(v) }
  let n = 0
  const ref = (c = '') => ({
    get: async () => ({ val: () => structuredClone(ler(c)) ?? null }), set: async (v) => por(c, v),
    update: async (m) => { for (const [k, v] of Object.entries(m)) por(c + '/' + k, v) },
    push: (v) => { const key = 'k' + ++n; if (v) por(c + '/' + key, v); return { key } },
    transaction: async (f) => por(c, f(structuredClone(ler(c)) ?? null)),
  })
  return { raiz, ler, ref }
}
;(async () => {
  const db = banco({ timeadm: { clientes: {
    gab: { nome: 'Gabinete do Prefeito', gabinete: true, instituicao: 'pref' }, sms: { nome: 'Secretaria de Saúde', instituicao: 'pref' },
    ses: { nome: 'Secretaria de Estado da Saúde', instituicao: 'gov', ibge_codigo: '27' }, sem: { nome: 'Saúde sem código', instituicao: 'outra' } } },
    instituicoes_extensoes: { pref: { indicadores: { lugar: { codigo: '2704302' } } } } })
  const u = { uid: 'x' }, idas = []
  const buscar = async (url) => { idas.push(url); if (url.endsWith('/27')) throw Object.assign(new Error('O sistema deles recusou a chave.'), { codigo: 401 }); return [{ unidade: 'UPA', leitos: 3 }] }
  const C = { sentido: 'entra', orgao: 'SESAU', traz: 'Leitos', estado: 'ativa', a_cada_h: 6, cabecalho: 'nenhum' }
  const seg = { url: 'https://api.saude.gov.br/leitos/{ibge}', chave: '' }
  db.raiz.conexoes = { c1: { ...C, destinos: { gab: { pagina: 'datasus', nome: 'Gabinete', inst: 'pref' }, sms: { pagina: 'nova', titulo: 'Leitos do dia', nome: 'Saúde', inst: 'pref' }, ses: { pagina: 'datasus', nome: 'Estado', inst: 'gov' }, sem: { pagina: 'datasus', nome: 'Outra', inst: 'outra' } } } }
  db.raiz.conexoes_segredos = { c1: seg }
  const r = await cx.buscarEntrada(db, 'c1', { buscar })
  assert.deepStrictEqual(idas.sort(), ['https://api.saude.gov.br/leitos/27', 'https://api.saude.gov.br/leitos/2704302'], 'o mesmo endereço é buscado uma vez só')
  assert.ok(!r.ok && /^Falhou em 2 de 4 clientes/.test(r.resultado), r.resultado)
  const x = db.raiz.instituicoes_extensoes
  assert.strictEqual(x.pref.dados_recebidos.gab.c1.pagina, 'datasus')
  assert.strictEqual(x.pref.dados_recebidos.sms.c1.titulo, 'Leitos do dia')
  assert.deepStrictEqual(x.pref.dados_recebidos.sms.c1.linhas, [['UPA', 3]])
  assert.ok(!x.gov?.dados_recebidos && !x.outra?.dados_recebidos, 'quem falhou não recebe nada')
  assert.strictEqual(db.ler('conexoes/c1/destinos/sem/resultado'), 'Falta o código IBGE no cadastro deste cliente.')
  // a busca que falha depois não apaga o último dado bom
  await cx.buscarEntrada(db, 'c1', { buscar: async () => { throw Object.assign(new Error('fora do ar'), { codigo: 502 }) } })
  assert.deepStrictEqual(x.pref.dados_recebidos.sms.c1.linhas, [['UPA', 3]])
  // cliente tirado enquanto a busca corre não volta
  await cx.buscarEntrada(db, 'c1', { buscar: async () => { delete db.raiz.conexoes.c1.destinos.sms; delete x.pref.dados_recebidos.sms; return [{ a: 1 }] } })
  assert.ok(!x.pref.dados_recebidos.sms && !db.raiz.conexoes.c1.destinos.sms, 'cliente tirado não volta')
  // entrada antiga (um cliente, sem página) segue igual, sem ir para página nenhuma
  db.raiz.conexoes.velha = { ...C, cliente: 'gab', cliente_nome: 'Gabinete' }; db.raiz.conexoes_segredos.velha = { url: 'https://a.gov.br/x', chave: 'k' }
  assert.ok((await cx.buscarEntrada(db, 'velha', { buscar })).ok)
  assert.ok(x.pref.conexoes.velha.dados && !x.pref.dados_recebidos.gab.velha && !db.raiz.conexoes.velha.destinos)
  // recusas antes de gravar
  const base = { orgao: 'SESAU', traz: 'Leitos', url: 'https://api.saude.gov.br/x', cabecalho: 'nenhum', a_cada_h: 6 }
  const recusa = (b, re) => assert.rejects(cx.guardarEntrada(db, u, { ...base, ...b }), re)
  await recusa({ destinos: {} }, /pelo menos um cliente/)
  await recusa({ destinos: { sms: {} } }, /Escolha a página/)
  await recusa({ destinos: { sms: { pagina: 'educacao' } } }, /não tem essa página/)
  await recusa({ destinos: { nao: { pagina: 'nova' } } }, /não existe mais/)
  await recusa({ destinos: { sms: { pagina: 'nova' } }, cabecalho: 'Authorization', chave: '' }, /Cole a chave/)
  await recusa({ destinos: { sms: { pagina: 'nova' } }, url: 'https://127.0.0.1/{ibge}' }, /endereço público/)
  await recusa({ destinos: { sms: { pagina: 'nova' } }, url: 'https://{uf}.internal/x' }, /./)
  // apagar tira o quadro das páginas
  db.raiz.conexoes.c1.estado = 'cortada'
  await cx.apagar(db, u, 'c1')
  assert.ok(!x.pref.dados_recebidos.gab.c1 && !x.pref.conexoes.c1 && !db.raiz.conexoes.c1)
  const l = await cx.paginas(db)
  assert.ok(l.por_cliente.sms.includes('datasus') && l.paginas.every((y) => y.id && y.nome && y.assunto))
  console.log('Conexões, clientes e páginas: todos os testes passaram.')
})().catch((e) => { console.error('FALHA', e.message); process.exit(1) })
