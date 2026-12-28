/*
 * Travas do robô dos municípios (municipios.js, dono 28/12: "Se tem dados da vacinação em Maceió tem que ter dos outros 101 municípios").
 * Sem banco e sem internet. Rodar: node functions/testar-municipios.js (o GitHub roda em travas-dados.yml).
 */
const assert = require('assert'), fs = require('fs'), path = require('path')
// as travas do GitHub rodam sem instalar os pacotes do servidor: pacote que falta vira peça vazia
const Module = require('module'), carregar = Module._load
Module._load = function (pedido, ...resto) {
  try { return carregar.call(this, pedido, ...resto) } catch (x) {
    if (x.code !== 'MODULE_NOT_FOUND' || /^[./]/.test(pedido)) throw x
    return new Proxy(function () { return {} }, { get: (o, k) => (k === 'apps' ? [] : () => ({})) })
  }
}
process.env.FIREBASE_CONFIG ||= JSON.stringify({ databaseURL: 'https://exemplo.firebaseio.com', projectId: 'exemplo' })
delete process.env.CLOUD_RUN_JOB
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
const M = require('./municipios'), coleta = require('./coleta'), D = 864e5

/** Banco de mentira: caminho → valor, com get, set, update. */
function banco(inicio = {}) {
  const raiz = structuredClone(inicio), partes = (c) => c.split('/').filter(Boolean)
  const pegar = (c) => partes(c).reduce((o, k) => (o == null ? undefined : o[k]), raiz)
  const por = (c, v) => { const p = partes(c), u = p.pop(); let o = raiz; for (const k of p) o = (o[k] ||= {}); assert.ok(p.concat(u).every((k) => !/[.#$[\]]/.test(k)), 'chave que o banco recusa: ' + c); if (v === null) delete o[u]; else o[u] = JSON.parse(JSON.stringify(v)) }
  const ref = (c) => ({ get: async () => ({ val: () => structuredClone(pegar(c)) ?? null }), set: async (v) => por(c, v), update: async (u) => { for (const [k, v] of Object.entries(u)) por(`${c}/${k}`, v) }, child: (k) => ref(`${c}/${k}`) })
  return { db: () => ({ ref }), pegar }
}
const cid = (codigo, nome) => ({ tipo: 'municipio', codigo, nome, uf: 'AL', uf_codigo: '27' })
const CIDADES = [cid('2704302', 'Maceió'), cid('2706703', 'Penedo'), cid('2700300', 'Arapiraca')]
const lugar = { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL', uf_codigo: '27' }
const rodar = (b, mais) => M.coletarMunicipios({ db: b.db, lugar, inst: 'gov', grupo: [], cidades: CIDADES, log: () => undefined, gravarLeituras: async () => ({ falhou: [] }), ...mais })

;(async () => {
  // 1. PNI: a leitura do estado separa cada município na mesma passada, e a soma das cidades bate com o estado
  const pni = require('./pni'), csv = ['co_municipio_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina;nu_idade_paciente',
    '270670;AL;Vacina BCG;Única;0', '270670;AL;Vacina BCG;Única;0', '270030;AL;Vacina BCG;Única;0', '270430;AL;Vacina tríplice viral;1ª dose;1', '261160;PE;Vacina BCG;Única;0'].join('\n'), arq = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'pni-teste-')), 'mes.csv')
  const arq2 = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'pni-teste-')), 'mes.csv')
  fs.writeFileSync(arq, csv)
  const mes = await pni.resumirMes(arq, lugar); fs.rmSync(path.dirname(arq), { recursive: true })
  assert.equal(mes.linhas, 4)
  assert.deepEqual(Object.keys(mes.cidades).sort(), ['270030', '270430', '270670'], 'cada município de Alagoas, e só de Alagoas')
  assert.equal(mes.cidades[270670].alvo.bcg, 2)
  assert.equal(Object.values(mes.cidades).reduce((s, c) => s + c.linhas, 0), mes.linhas, 'a soma das cidades é o estado')

  // o atalho da leitura do estado não pode perder linha: com aspas, com espaço, e "AL" no meio de outra palavra não conta
  fs.writeFileSync(arq2, ['co_municipio_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina;nu_idade_paciente', '"270670";"AL";"Vacina BCG";"Única";"0"', '270030; AL ;Vacina BCG;Única;0', '292740;BA;HOSPITAL SALVADOR;Única;0', '270030;AL;Vacina BCG;Única;0'].join('\n'))
  assert.equal((await pni.resumirMes(arq2, lugar)).linhas, 3); fs.rmSync(path.dirname(arq2), { recursive: true })

  // 2. a vacinação da cidade sai dos meses já separados, sem baixar nada, com a data em que o arquivo foi lido
  const lido = Date.now() - 2 * D, mesDe = (c) => ({ ...mes.cidades[c], versao: pni.VERSAO_LEITURA, lido_em: lido })
  const antesFetch = global.fetch; global.fetch = async (u) => { throw new Error('não podia ir à internet: ' + u) }
  const r = await pni.montarPniCidade(CIDADES[1], { mesesFeitos: { '2026-01': mesDe('270670') }, mesesDoEstado: ['2026-01', '2026-02'], nascidos: { serie: [{ ano: 2024, nascidos: 1200 }] } })
  global.fetch = antesFetch
  assert.equal(r.cobertura.bcg.doses, 2); assert.equal(r.cobertura.bcg.cobertura, 2, '2 doses em 100 nascidos por mês'); assert.equal(r.lido_em, lido); assert.deepEqual(r.meses_faltando, [2])
  await assert.rejects(pni.montarPniCidade(CIDADES[1], {}), /ainda não foi separada/)

  // 3. o robô grava cada fonte de cada cidade, com o nome dela, e não gera alerta
  const boa = { id: 'boa', nome: 'Boa', coletar: async (l) => ({ valor: Number(l.codigo), nan: NaN }) }
  const b = banco(); await rodar(b, { fontes: [boa] })
  const penedo = b.pegar('instituicoes_extensoes/uf-27/municipios/2706703/indicadores')
  assert.equal(penedo.boa.valor, 2706703); assert.equal(penedo.boa.local_nome, 'Penedo (AL)'); assert.equal(penedo.lugar.nome, 'Penedo'); assert.ok(penedo.boa.coletado_em)
  assert.equal(b.pegar('instituicoes_extensoes/uf-27/municipios/lista')['2706703'], 'Penedo')
  assert.doesNotMatch(ler('functions/municipios.js'), /require\('\.\/(?:alertas|porque|dono-aviso)'\)/, 'cidade do interior não pode mandar aviso para o Governador')

  // 4. falhou: fica o último dado bom, e a que falha não impede as outras
  boa.coletar = async (l) => { if (l.nome === 'Penedo') throw new Error('site fora'); return { valor: 1 } }
  const and = b.pegar('instituicoes_extensoes/uf-27/municipios_andamento/boa'); for (const k of Object.keys(and)) and[k].ok = and[k].em = Date.now() - 40 * D
  await rodar(b, { fontes: [boa] })
  assert.equal(b.pegar('instituicoes_extensoes/uf-27/municipios/2706703/indicadores/boa/valor'), 2706703, 'o último dado bom fica')
  assert.equal(b.pegar('instituicoes_extensoes/uf-27/municipios/2700300/indicadores/boa/valor'), 1)
  assert.match(b.pegar('instituicoes_extensoes/uf-27/municipios_andamento/boa/2706703/erro'), /site fora/)

  // 5. a vez: quem nunca teve primeiro, depois o mais antigo; dado novo espera; fonte com 8 falhas seguidas descansa
  const agora = Date.now(), f = { id: 'x' }
  assert.deepEqual(M.naVez(f, CIDADES, { 2704302: { em: agora - 35 * D, ok: agora - 35 * D }, 2706703: { em: agora - D, ok: agora - D } }, agora).map((c) => c.nome), ['Arapiraca', 'Maceió'])
  assert.equal(M.precisa(f, { em: agora - D, ok: agora - 9 * D }, agora, { ok: agora }), true, 'nascidos novos: refaz a vacinação')
  let n = 0; const muitas = Array.from({ length: 30 }, (_, k) => cid(String(2700000 + k), 'C' + k))
  await rodar(banco(), { cidades: muitas, fontes: [{ id: 'ruim', nome: 'Ruim', coletar: async () => { n++; throw new Error('fora do ar') } }] }); assert.equal(n, 8)
  // 6. prazo vencido: não começa nada
  n = 0; await rodar(banco(), { ate: Date.now() - 1, fontes: [{ id: 'y', nome: 'Y', coletar: async () => { n++; return {} } }] }); assert.equal(n, 0)

  // 7. mês do estado lido antes da separação é lido de novo; os dados do estado não se perdem se der errado
  const estado = { instituicoes_extensoes: { gov: { indicadores: { pni_meses: { '2026-01': { versao: pni.VERSAO_LEITURA, url: 'https://x/1.csv', linhas: 9 } } } } } }, b7 = banco(estado); let chamou = 0
  await rodar(b7, { fontes: [{ id: 'pni', nome: 'Vacinação (PNI)', coletar: async (l) => { assert.deepEqual(l.mesesDoEstado, ['2026-01']); return { valor: 1, lido_em: 123 } } }], pni: { VERSAO_LEITURA: pni.VERSAO_LEITURA, separarMeses: async (l, o) => { chamou++; assert.equal(Object.keys(o.mesesFeitos).length, 1); return { feitos: 0, faltam: 1 } } } })
  assert.equal(chamou, 1); assert.equal(b7.pegar('instituicoes_extensoes/gov/indicadores/pni_meses/2026-01/linhas'), 9)
  assert.equal(b7.pegar('instituicoes_extensoes/uf-27/municipios/2706703/indicadores/pni/coletado_em'), 123, 'a data é a da leitura do arquivo, não a da conta')

  // 8. arquivo grande: no lote é baixado uma vez para todas as cidades; fora do lote, nada fica guardado
  const lote = require('./lote'); let baixou = 0; const pega = () => lote.umaPorLote('a', async () => { baixou++; return Buffer.from('x') })
  await pega(); await pega(); assert.equal(baixou, 2)
  process.env.COLETA_LOTE = '1'; await pega(); await pega(); assert.equal(baixou, 3)
  await assert.rejects(lote.umaPorLote('b', async () => { throw new Error('caiu') })); assert.equal((await lote.umaPorLote('b', async () => Buffer.from('ok'))).toString(), 'ok', 'falha não fica guardada')
  const q = require('./queimadas'); let pedidos = 0
  const corpoCsv = 'id,lat,lon,data_hora_gmt,satelite,municipio,estado,pais,municipio_id,estado_id\n1,0,0,2026-01-05 16:00:00,AQUA_M-T,PENEDO,ALAGOAS,Brasil,2706703,27\n2,0,0,2026-01-06 16:00:00,AQUA_M-T,RECIFE,PERNAMBUCO,Brasil,2611606,26\n'
  const buscar = async (u) => { if (!/202601/.test(u)) return { status: 404 }; pedidos++; return { ok: true, status: 200, body: [Buffer.from(corpoCsv)] } }
  const focos = []; for (const c of CIDADES) focos.push((await q.coletarQueimadas(c, { buscar, hoje: new Date(2026, 0, 20) })).valor)
  delete process.env.COLETA_LOTE
  assert.deepEqual(focos, [0, 1, 0]); assert.equal(pedidos, 1, 'um download para as três cidades')

  // 9. toda fonte da coleta está decidida: ou vai para os municípios, ou está na lista das que não têm número por município
  const ids = coleta.FONTES.map((x) => x.id)
  for (const x of M.SEM_CIDADE) assert.ok(ids.includes(x), `${x} não existe mais na coleta`)
  for (const x of ['pni', 'sinan', 'sim', 'sih', 'cnes', 'educacao_inep', 'seguranca_sinesp', 'emprego_caged', 'cadunico', 'emendas', 'siconfi', 'cauc']) assert.ok(M.comCidade(coleta.FONTES).some((y) => y.id === x), `${x} tem que ser coletada em cada município`)
  // 10. quem dispara, quem lê
  const carona = require('./municipios-carona'), K = { FILAS: coleta.FILAS, PESADAS: coleta.PESADAS }
  // 11. sem gasto novo (dono 28/12): sem horário próprio, só no primeiro dia de coleta da semana e na quarta, e fecha junto com a coleta das 6h
  for (const a of ['gcp/rotina.sh', 'functions/coleta-sp.sh', '.github/workflows/coleta-dados.yml']) assert.doesNotMatch(ler(a), /municipios/i, `${a}: o robô dos municípios não pode ligar o computador do Google sozinho`)
  assert.match(ler('functions/coleta-rodar.js'), /finally \{ if \(municipios\) municipios\.parar\(\) \}/, 'a carona acaba quando a coleta das 6h acaba')
  const semana = Array.from({ length: 7 }, (_, d) => carona.diaDaCarona(Date.UTC(2026, 11, 27 + d, 9))); assert.deepEqual(semana, [false, true, false, true, false, false, false])
  let morto = ''; const filho = { connected: true, enviados: [], send(m) { this.enviados.push(m) }, on() {}, kill(s) { morto = s } }
  const c11 = carona.comecar({ emCurso: () => ['sih'], abrir: () => filho }); assert.deepEqual(filho.enviados[0], { emCurso: ['sih'] }); c11.parar(); assert.equal(morto, 'SIGKILL')
  carona.comecar({ emCurso: () => [], abrir: () => { throw new Error('sem memória') }, log: () => undefined }).parar() // não derruba a coleta
  assert.equal(carona.podeIr({ id: 'sim' }, false, ['sih'], K), false, 'o TABNET é da coleta das 6h primeiro'); assert.equal(carona.podeIr({ id: 'cnes' }, true, ['educacao_inep'], K), false); assert.equal(carona.podeIr({ id: 'cnes' }, true, ['pni'], K), true)
  // 12. o ritmo de cada fonte é o da publicação: nada é refeito todo dia
  for (const [f, d] of Object.entries(M.DIAS)) { assert.ok(d >= 7, f); assert.ok(ids.includes(f), `${f} não existe mais na coleta`) }
  for (const f of M.GRANDES_DEMAIS) assert.ok(!M.comCidade(coleta.FONTES).some((y) => y.id === f))
  assert.equal(JSON.parse(ler('firebase/database.rules.json')).rules.instituicoes_extensoes.$inst.municipios['.read'], 'auth != null')
  assert.match(ler('functions/coleta.js'), /gravarCidades: lugar\.tipo === 'estado'/, 'a coleta das 6h também separa a vacinação por município')
  console.log('Robô dos municípios: tudo certo.')
  process.exit(0)
})().catch((x) => { console.error(x); process.exit(1) })
