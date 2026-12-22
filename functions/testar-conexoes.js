/*
 * Teste da Central de conexões (dono 22/12). Roda sem internet e sem banco: confere as partes que protegem.
 * Uso: node functions/testar-conexoes.js   (as travas do Nosso Time chamam este teste antes de publicar)
 */
const assert = require('assert')
// o teste não usa o servidor nem o banco: funciona também onde as bibliotecas das funções não estão instaladas
const Module = require('module'); const carregar = Module._load
Module._load = function (r, ...x) { if (r === '@google-cloud/functions-framework') return { http() {} }; if (r === 'firebase-admin') return {}; return carregar.call(this, r, ...x) }
const cx = require('./conexoes')

// chave: formato, aleatória, só a impressão sai do lugar
const a = cx.novaChave(), b = cx.novaChave()
assert.ok(cx.chaveValida(a) && cx.chaveValida(b) && a !== b, 'chave nova tem o formato certo e nunca repete')
assert.ok(!cx.chaveValida('nt_live_curta') && !cx.chaveValida(a + 'x') && !cx.chaveValida(' ' + a), 'chave fora do formato é barrada')
assert.strictEqual(cx.impressao(a).length, 64)
assert.notStrictEqual(cx.impressao(a), a)

// rede interna nunca é buscada (nem por IP, nem por nome, nem por redirecionamento)
for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.9', '172.31.255.1', '192.168.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::2', '::ffff:10.0.0.1', '224.0.0.1'])
  assert.ok(cx.ipPrivado(ip), `${ip} é rede interna`)
for (const ip of ['8.8.8.8', '200.152.38.1', '172.32.0.1', '2804:14c::1']) assert.ok(!cx.ipPrivado(ip), `${ip} é público`)
const barra = (u) => assert.throws(() => cx.conferirEndereco(u), /./, u)
for (const u of ['http://api.exemplo.gov.br', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://localhost/x', 'https://metadata.google.internal/x',
  'https://user:senha@api.exemplo.gov.br', 'https://api.exemplo.gov.br:8443/x', 'ftp://x.gov.br', 'https://intranet/x', 'nada']) barra(u)
assert.strictEqual(cx.conferirEndereco('https://api.exemplo.al.gov.br/leitos?uf=AL').hostname, 'api.exemplo.al.gov.br')

// o que sai: nenhum nome de pessoa, nenhuma descrição livre
const it = cx.itemPublico({ id: 'x', titulo: 'Reformar a escola', descricao: 'ligar para Maria', criador_nome: 'João', responsavel_nome: 'Ana', participantes: { a: { nome: 'Pedro', concluiu: true } }, formato: 'equipe', status: 'andamento', criado_em: 1 })
assert.deepStrictEqual(Object.keys(it).sort(), ['atualizado_em', 'criado_em', 'id', 'nivel', 'prazo', 'progresso', 'status', 'tipo', 'titulo'].sort())
assert.ok(!JSON.stringify(it).match(/Maria|João|Ana|Pedro/))
assert.strictEqual(it.progresso, 100)

// leitura dos dados com um banco de mentira: confere que nenhum mapa devolve nome, e-mail ou foto
const banco = {
  'instituicoes/i/orgaos/o/itens': { k1: { titulo: 'Obra', status: 'andamento', criador_nome: 'Fulano', formato: 'simples', criado_em: 2 } },
  'instituicoes/i/orgaos/o/planos': { p1: { objetivo: 'Educação melhor', estado: 'valendo', por: 'Fulano', programas: { g: { nome: 'Escolas', ordem: 1, itens: { k1: true } } } } },
  'instituicoes/i/orgaos/o/reunioes': { r1: { assunto: 'Pauta', quando: 5, status: 'marcada', criador_nome: 'Fulano', convidados: { a: { nome: 'Beltrano' } } } },
  'orgaos/o/inspecoes': { v1: { unit_id: 1, inspected_on: '2026-12-20', inspector: 'Fulano', status: 'concluida', rooms: [{ situacao: 'Péssimo' }], photos: [{ drive: 'x' }], observacoes: [{ texto: 'a', quem: 'Fulano' }] } },
  'orgaos/o/unidades': { 1: { name: 'Escola Azul' } },
  'orgaos/o/chamados': { c1: { unidade_nome: 'Escola Azul', aberto_por_nome: 'Fulano', responsavel_nome: 'Beltrano', status: 'aberto', aberto_em: 3, foto_antes: { url: 'x' } } },
  'instituicoes_extensoes/i/indicadores': { alfabetizacao: { valor: 90 } },
}
const db = { ref: (p) => ({ get: async () => ({ val: () => banco[p] ?? null }) }) }
;(async () => {
  for (const t of cx.TIPOS) {
    const r = await cx.MAPAS[t](db, 'i', 'o')
    assert.ok(Array.isArray(r), t)
    const s = JSON.stringify(r)
    assert.ok(!/Fulano|Beltrano|"url"|inspector|aberto_por|responsavel_nome|criador_nome|email/.test(s), `${t} não devolve dado pessoal: ${s}`)
  }
  assert.strictEqual((await cx.MAPAS.plano(db, 'i', 'o'))[0].programas[0].projetos[0].titulo, 'Obra')
  assert.strictEqual((await cx.MAPAS.vistorias(db, 'i', 'o'))[0].pessimos, 1)
  assert.strictEqual(cx.contar([1, 2, 3]), 3)
  assert.strictEqual(cx.contar({ itens: [1, 2] }), 2)
  assert.strictEqual(cx.instituicaoDe({ id: 'semed-maceio' }), 'prefeitura-maceio')
  assert.strictEqual(cx.diaDe(Date.UTC(2026, 11, 23, 2)), '2026-12-22') // 23h de Maceió ainda é o dia 22
  console.log('Central de conexões: todos os testes passaram.')
})().catch((e) => { console.error('FALHA', e.message); process.exit(1) })
