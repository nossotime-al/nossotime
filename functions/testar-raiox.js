/* Travas do Raio-x da saúde (11/12, pedido do dono: "toda correção com trava"). Rodam antes de publicar, sem internet
 * e sem o banco de verdade: os sites do Ministério e da ANS são de mentira, com respostas copiadas do jeito que eles mandam.
 *  - leitura do TABNET: código só quando começa com número, anos e meses dos arquivos, formulário de painel e da ANS;
 *  - filtro do lugar: cidade pelo código IBGE, estado pela UF nos formulários do Brasil inteiro;
 *  - câncer: o que é "no prazo" (até 60 dias) e o que é atraso;
 *  - planos de saúde: o número da tela é o trimestre mais novo;
 *  - atenção primária: cidade direto, estado = soma das cidades, mês sem dado tenta o anterior;
 *  - toda fonte nova está na coleta, no botão Atualizar e na fila do TABNET.
 * Rodar: node functions/testar-raiox.js (sai com código 1 se alguma trava falhar). */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const Module = require('module')

// pacotes do Firebase de mentira (coleta.js pede ao carregar; o teste não instala nada)
const vazio = new Proxy(function () {}, { get: () => vazio, apply: () => vazio })
const carregar = Module._load
Module._load = function (pedido, ...resto) {
  if (/^(firebase-admin|firebase-functions|@google-cloud\/functions-framework)/.test(pedido)) return vazio
  return carregar.call(this, pedido, ...resto)
}

const tn = require('./tabnet')
const rx = require('./raiox')
const sih = require('./sih')

let falhas = 0
const fila = []
const teste = (nome, fn) => fila.push([nome, fn])
const ler = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

/** Sites de mentira: cada pedido procura a primeira regra que bate no endereço. */
function sites(regras) {
  global.fetch = async (url, op = {}) => {
    const r = regras.find(([re]) => re.test(String(url)))
    if (!r) throw new Error('sem resposta de mentira para ' + url)
    const corpo = typeof r[1] === 'function' ? r[1](String(url), op.body) : r[1]
    const st = corpo && corpo.status ? corpo.status : 200
    const txt = corpo && corpo.status ? corpo.txt : corpo
    return { ok: st < 400, status: st, url, text: async () => (typeof txt === 'string' ? txt : JSON.stringify(txt)), json: async () => (typeof txt === 'string' ? JSON.parse(txt) : txt),
      arrayBuffer: async () => Buffer.from(typeof txt === 'string' ? txt : JSON.stringify(txt), 'latin1') }
  }
}

teste('TABNET: código só quando a linha começa com número', () => {
  const t = [['Estab', 'Internações'], ['2006510 HOSPITAL GERAL DO ESTADO', 10], ['..CENTRO DE SAUDE VILA', 3], ['28 a 364 dias', 4], ['Total', 17]]
  const l = tn.linhas(t)
  assert.strictEqual(l.length, 3, 'a linha Total não entra')
  assert.deepStrictEqual([l[0].codigo, l[0].nome], ['2006510', 'Hospital Geral do Estado'])
  assert.strictEqual(l[1].codigo, null, '"CENTRO DE SAUDE" não é código')
  assert.strictEqual(l[1].nome, 'Centro de Saude Vila', 'os pontos da frente saem')
  assert.strictEqual(tn.linhas(t, { codigo: false })[2].nome, '28 a 364 dias', 'faixa de idade não vira código')
})

teste('TABNET: anos e meses dos arquivos e dos nomes', () => {
  assert.strictEqual(tn.anoArquivo('nval99.dbf'), 1999)
  assert.strictEqual(tn.anoArquivo('obtAL22.dbf'), 2022)
  assert.strictEqual(tn.mesArquivo('qaAL2410.dbf'), '2024-10')
  assert.strictEqual(tn.mesArquivo('rsAL9912.dbf'), '1999-12', '99 é 1999, não 2099')
  assert.strictEqual(tn.mesTexto('Set/2026'), '2026-09')
  assert.strictEqual(tn.mesTexto('Dez/25'), '2025-12', 'ANS manda o ano com 2 números')
  assert.strictEqual(tn.anoTexto('2025'), 2025)
})

teste('Formulário de painel: nome com espaço entre aspas e endereço no JavaScript', () => {
  const html = '<script>function OnButton1(){ document.Form1.action = "webtabx.exe?PAINEL_ONCO/X.def" }</script><form name="Form1">' +
    '<select name="Linha"><option value="Tempo|T|1">Tempo Tratamento</select>' +
    '<select name="SMunicípio da residência" multiple><option value="TODAS">Todas<option value="270430">270430 Maceió</select>' +
    '<select name="SMunicípio do tratamento" multiple><option value="TODAS">Todas<option value="270430">270430 Maceió</select></form>'
  const f = tn.lerForm(html)
  assert.strictEqual(f.acao, 'webtabx.exe?PAINEL_ONCO/X.def')
  assert.ok(f.campos['SMunicípio da residência'] && f.campos['SMunicípio do tratamento'], 'os dois campos de município ficam separados')
})

teste('Filtro do lugar: cidade pelo código, estado pela UF nos formulários do Brasil', () => {
  const op = (t) => ({ valor: t, texto: t })
  const f = { def: 'sinannet/cnv/tubercbr.def', c: { SMunicípio: [op('TODAS'), op('270030 Arapiraca'), op('270430 Maceió')], SUF_de_notificação: [op('TODAS'), op('26 Pernambuco'), op('27 Alagoas')] } }
  assert.strictEqual(Object.values(tn.filtroLugar(f, { tipo: 'municipio', codigo: '2704302', uf: 'AL' }))[0][0].texto, '270430 Maceió')
  assert.strictEqual(Object.values(tn.filtroLugar(f, { tipo: 'estado', codigo: '27', uf: 'AL' }))[0][0].texto, '27 Alagoas', 'governo não pode ver o Brasil inteiro')
  assert.deepStrictEqual(tn.filtroLugar({ ...f, def: 'sih/cnv/qial.def' }, { tipo: 'estado', codigo: '27', uf: 'AL' }), {}, 'formulário do estado já é do estado')
  assert.throws(() => tn.filtroLugar(f, { tipo: 'municipio', codigo: '9999999', uf: 'AL' }), /não está na lista/)
})

teste('Pedido sem coluna usa a opção "Não ativa" do próprio formulário', () => {
  const op = (v, t = v) => ({ valor: v, texto: t })
  const f = { c: { Linha: [op('a')], Coluna: [op('--Não-Ativa--', 'Não ativa'), op('b')], Incremento: [op('Casos')], Arquivos: [op('x.dbf')] }, k: { linha: 'Linha', coluna: 'Coluna', inc: 'Incremento', arq: 'Arquivos' } }
  const p = tn.pedido(f, { linha: op('a'), coluna: null, conteudos: [op('Casos')], arquivos: [op('x.dbf')] })
  assert.ok(p.includes('Coluna=--N%E3o-Ativa--'), p)
  assert.ok(p.includes('formato=prn'))
})

teste('Painel novo do DATASUS: tabela lida do gráfico (sem <pre>)', async () => {
  const html = "<script>var data = new google.visualization.DataTable(); data.addColumn('string','Tempo Tratamento'); data.addColumn('number','Casos'); data.addRows([ [' Total' ,{v: 5151.0 ,f: '5.151'} ] , [\"Até 30 dias\" ,{v: 559.0 ,f: '559'} ] , [\"31 - 60 dias\" ,{v: 268.0 ,f: '268'} ] , [\"Mais de 60\" ,{v: 525.0 ,f: '525'} ] , [\"Sem informação de tratamento\" ,{v: 3799.0 ,f: '3.799'} ] ]);</script>"
  const t = tn.lerPainel(html)
  assert.deepStrictEqual(t[0], ['Tempo Tratamento', 'Casos'])
  assert.deepStrictEqual(t[1], ['Total', 5151])
  assert.strictEqual(tn.linhas(t, { codigo: false }).length, 4, 'a linha Total não entra')
  const form = '<script>document.Form1.action = "webtabx.exe?PAINEL_ONCO/PAINEL_ONCOLOGIABR.def"</script><form name="Form1"><select name="Linha"><option value="T">Tempo Tratamento</select>' +
    '<select name="Coluna"><option value="--Não-Ativa--">Não ativa</select><select name="Incremento"><option value="Casos|= count(*)">Casos</select>' +
    '<select name="PAno do diagnóstico" multiple><option value="2026|2026|4">2026<option value="2025|2025|4">2025<option value="2024|2024|4">2024</select>' +
    '<select name="SMunicípio da residência" multiple><option value="TODAS_AS_CATEGORIAS__">Todas<option value="270430 MACEIO|270430|6">270430 MACEIO</select>' +
    '<select name="SMunicípio do tratamento" multiple><option value="TODAS_AS_CATEGORIAS__">Todas<option value="270430 MACEIO|270430|6">270430 MACEIO</select></form>'
  let corpo = ''
  sites([[/dhdat\.exe/, form], [/webtabx\.exe/, (u, b) => { corpo = b; return html }]])
  const c = await rx.coletarCancer({ tipo: 'municipio', codigo: '2704302', uf: 'AL' })
  assert.ok(/SMunic%ED%ADpio\+da\+resid%EAncia=270430|SMunic%EDpio\+da\+resid%EAncia=270430/.test(corpo), 'filtra a cidade de quem mora: ' + corpo)
  assert.strictEqual(c.no_prazo, 827); assert.strictEqual(c.atrasado, 525); assert.strictEqual(c.sem_informacao, 3799)
  assert.strictEqual(c.valor, 61.17, '% no prazo conta só quem tem data de tratamento')
  assert.deepStrictEqual(c.periodo, { de: 2025, ate: 2026 })
})

teste('Câncer: até 60 dias é no prazo; mais de 60 é atraso; sem informação à parte', () => {
  const f = rx.faixaTempo
  assert.deepStrictEqual(['0 a 30 dias', '31 a 60 dias', 'Mais de 60 dias', '61 a 90 dias', 'Sem informação de tratamento'].map(f), ['no_prazo', 'no_prazo', 'atrasado', 'atrasado', 'sem'])
})

teste('Planos de saúde: o número da tela é o trimestre mais novo', async () => {
  const form = '<FORM ACTION="/anstabnet/cgi-bin/tabnet?dados/tabnet_02.def" METHOD=POST><SELECT NAME="Linha"><OPTION VALUE="Município">Município</SELECT>' +
    '<SELECT NAME="Coluna"><OPTION VALUE="--Não-Ativa--">Não ativa<OPTION VALUE="Competência">Competência</SELECT>' +
    '<SELECT NAME="Incremento"><OPTION VALUE="Assistência_Médica">Assistência Médica</SELECT>' +
    '<SELECT NAME="Arquivos" MULTIPLE><OPTION VALUE="tb_br_2609.dbf">Set/2026<OPTION VALUE="tb_br_2606.dbf">Jun/2026<OPTION VALUE="tb_br_2512.dbf">Dez/2025</SELECT>' +
    '<SELECT NAME="SUF" MULTIPLE><OPTION VALUE="TODAS_AS_CATEGORIAS__">Todas<OPTION VALUE="27">Alagoas</SELECT></FORM>'
  const tabela = '<pre>"Município";"Set/26";"Jun/26";"Dez/25";"Total"\n"270430 Maceió";284646;289144;285166;858956\n"270030 Arapiraca";1000;900;800;2700\n"Total";285646;290044;285966;861656\n</pre>'
  let corpo = ''
  sites([[/tabnet_02\.def$/, (u, b) => { if (b) { corpo = b; return tabela } return form }]])
  const c = await rx.coletarPlanos({ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' })
  assert.strictEqual(c.valor, 284646, 'pegou um trimestre velho')
  assert.deepStrictEqual(c.serie.map((x) => x.competencia), ['Dez/25', 'Jun/26', 'Set/26'])
  assert.ok(/SUF=27/.test(corpo), 'filtra o estado: ' + corpo)
  const e = await rx.coletarPlanos({ tipo: 'estado', codigo: '27', uf: 'AL', nome: 'Alagoas' })
  assert.strictEqual(e.valor, 285646, 'estado = linha Total')
})

teste('Atenção primária: cidade direto, estado soma as cidades, mês sem dado tenta o anterior', async () => {
  const cidade = (cod, pop, cap, esf) => ({ coMunicipioIbge: cod, qtPopulacao: pop, qtCapacidadeEquipe: cap, qtCobertura: Math.round((cap / pop) * 10000) / 100, qtEsf: esf, qtEap20: 1, qtEap30: 0, qtEcr: 1, qtEapp20: 0, qtEapp30: 0 })
  sites([
    [/competencias-cnes$/, ['202609', '202610', '202608']],
    [/cobertura\/aps.*nuCompInicio=202610/, []],
    [/cobertura\/aps.*coMunicipio=270430.*202609/, [cidade('270430', 1000, 600, 10)]],
    [/cobertura\/aps.*nuCompInicio=202609/, [cidade('270430', 1000, 600, 10), cidade('270030', 1000, 1400, 5)]],
    [/cobertura\/acs/, [{ qtPopulacao: '1,000', qtAcsAtivoAb: '50', qtCoberturaAcsAb: '300' }]],
  ])
  const c = await rx.coletarAps({ tipo: 'municipio', codigo: '2704302', uf: 'AL' })
  assert.strictEqual(c.valor, 60)
  assert.strictEqual(c.competencia, '2026-09', 'outubro veio vazio: usa setembro')
  assert.strictEqual(c.acs.cobertura, 30, 'número com vírgula de milhar lido certo')
  const e = await rx.coletarAps({ tipo: 'estado', codigo: '27', uf: 'AL' })
  assert.strictEqual(e.valor, 80, 'estado = (600 + 1000) / 2000: cidade com equipe sobrando conta só a própria população')
  assert.strictEqual(e.equipes.esf, 15)
})

teste('Mapa da gestão (17/12): mortes por aids (SIM, CID B20 a B24) entram nas outras doenças; filtro com outro nome tenta o próximo', async () => {
  const form = (grupo) => '<FORM ACTION="tabcgi.exe?sim/cnv/obt10al.def" METHOD=POST><SELECT NAME="Linha"><OPTION VALUE="Ano_do_Óbito">Ano do Óbito</SELECT>' +
    '<SELECT NAME="Coluna"><OPTION VALUE="--Não-Ativa--">Não ativa</SELECT><SELECT NAME="Incremento"><OPTION VALUE="Óbitos_p/Residênc">Óbitos p/Residênc</SELECT>' +
    '<SELECT NAME="Arquivos" MULTIPLE><OPTION VALUE="obtal24.dbf">2024<OPTION VALUE="obtal23.dbf">2023</SELECT>' +
    '<SELECT NAME="SMunicípio" MULTIPLE><OPTION VALUE="TODAS_AS_CATEGORIAS__">Todas<OPTION VALUE="270430">270430 Maceió</SELECT>' +
    `<SELECT NAME="S${grupo}" MULTIPLE><OPTION VALUE="TODAS_AS_CATEGORIAS__">Todas<OPTION VALUE="1">Tuberculose<OPTION VALUE="2">Doença pelo vírus da imunodeficiência humana [HIV]</SELECT></FORM>`
  const tabela = '<pre>"Ano do Óbito";"Óbitos p/Residênc"\n"2023";61\n"2024";55\n"Total";116\n</pre>'
  let corpo = ''
  sites([[/obt10al\.def$/, (u, b) => { if (b) { corpo = b; return tabela } return form('Grupo_CID-10') }]])
  const x = await rx.obitosAids({ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' }, 'al')
  assert.deepStrictEqual([x.id, x.medida, x.ultimo.ano, x.ultimo.n], ['aids_obitos', 'mortes', 2024, 55])
  assert.ok(/SGrupo_CID-10=2/.test(corpo) && !/SGrupo_CID-10=1/.test(corpo), 'filtra só o grupo do HIV: ' + corpo)
  assert.ok(/SMunic%EDpio=270430/.test(corpo), 'filtra a cidade')
  const tela = ler('src/telas/RaioxSaude.tsx')
  assert.ok(/\{x\.medida \?\? 'casos'\}/.test(tela), 'a tela diz "mortes" na aids, não "casos"')
  assert.ok(/obitosAids\(lugar, u\)/.test(fs.readFileSync(path.join(__dirname, 'raiox.js'), 'utf8')), 'aids dentro de coletarDoencas')
})

teste('Mapa da gestão (17/12): nota das equipes da atenção primária (pagamento do Ministério), cidade e estado', async () => {
  const cid = (nome, q, v, a100, a75) => ({ noMunicipio: nome, dsClassificacaoQualidadeEsfEap: q, dsClassificacaoVinculoEsfEap: v, dsFaixaIndiceEquidadeEsfEap: 'ESTRATO 4',
    qtEsfTotalPgto: a100 + a75, qtEsf100pcPgto: a100, qtEsf75pcPgto: a75, qtEsf50pcPgto: 0, qtEsf25pcPgto: 0, vlFixoEsf: 100, vlVinculoEsf: 50, vlQualidadeEsf: 40, vlTotalEsf: 190,
    dsClassificacaoQualidadeEmulti: 'BOM', dsClassificacaoQualidadeEsb40h: 'ÓTIMO; BOM', vlPagamentoEsb40hQualidade: 10, vlPagamentoEsbChDifQualidade: 5 })
  const resumo = [{ dsPlanoOrcamentario: 'Agentes Comunitários de Saúde', vlEfetivoRepasse: 300, vlDesconto: 0 }, { dsPlanoOrcamentario: 'Equipes eSF', vlEfetivoRepasse: 900, vlDesconto: -20 }, { dsPlanoOrcamentario: 'Incentivo', vlEfetivoRepasse: 0, vlDesconto: 0 }]
  let pedidos = []
  sites([
    [/data\/anos$/, [2025, 2026]],
    [/parcelas\?ano=2026/, ['202611', '202610', 'xx']],
    [/pagamento\?.*nuParcelaInicio=202611/, (u) => { pedidos.push(u); return { pagamentos: [], resumosPlanosOrcamentarios: [] } }],
    [/pagamento\?.*coMunicipio=270430.*202610/, (u) => { pedidos.push(u); return { pagamentos: [cid('MACEIO', 'BOM', 'BOM', 10, 2)], resumosPlanosOrcamentarios: resumo } }],
    [/pagamento\?.*202610/, { pagamentos: [cid('MACEIO', 'BOM', 'BOM', 10, 2), cid('ARAPIRACA', 'REGULAR', 'BOM', 5, 0), cid('PENEDO', 'ÓTIMO', 'SUFICIENTE', 3, 0)], resumosPlanosOrcamentarios: resumo }],
  ])
  const c = await rx.coletarNotaAps({ tipo: 'municipio', codigo: '2704302' })
  assert.strictEqual(c.parcela, '2026-10', 'parcela de novembro veio vazia: usa outubro')
  assert.ok(pedidos.every((u) => /coMunicipio=270430&/.test(u)), 'cidade pede só a cidade (código de 6 dígitos)')
  assert.deepStrictEqual([c.qualidade, c.vinculo, c.esf.a100, c.esf.a75], ['BOM', 'BOM', 10, 2])
  assert.deepStrictEqual([c.repasse, c.descontos], [1200, 20], 'repasse soma os planos; desconto vem positivo')
  assert.deepStrictEqual(c.planos.map((x) => x.nome), ['Equipes eSF', 'Agentes Comunitários de Saúde'], 'plano com zero sai; maior primeiro')
  assert.strictEqual(c.bucal.qualidade, 15)
  const e = await rx.coletarNotaAps({ tipo: 'estado', codigo: '27' })
  assert.strictEqual(e.qualidade, null, 'estado não tem uma nota só')
  assert.deepStrictEqual(e.notas_qualidade, { BOM: 1, REGULAR: 1, 'ÓTIMO': 1 })
  assert.deepStrictEqual(e.abaixo_de_bom.map((x) => x.nome), ['ARAPIRACA', 'PENEDO'], 'cidade com qualidade OU vínculo abaixo de bom aparece')
  assert.strictEqual(e.esf.pagas, 20)
  const tela = ler('src/telas/RaioxSaude.tsx'), ia = fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')
  assert.ok(tela.includes("['rx_nota',") && tela.includes("case 'rx_nota': return") && ia.includes("rx_nota: ['rx_aps'"), 'cartão da nota na tela e na análise do time')
  assert.ok(/nota = await coletarNotaAps\(lugar\)/.test(fs.readFileSync(path.join(__dirname, 'raiox.js'), 'utf8')), 'a nota vem junto da cobertura da APS')
})

teste('Mapa da gestão (17/12): gravidez na adolescência por faixa ou idade a idade; saúde mental e bucal na tela', () => {
  const t = [['Idade mãe', '2023', '2024', 'Total'], ['Menor de 10 anos', 0, 1, 1], ['10 a 14 anos', 30, 25, 55], ['15 a 19 anos', 800, 760, 1560], ['20 a 24 anos', 2000, 1900, 3900], ['Idade ignorada', 3, 2, 5], ['Total', 2833, 2688, 5521]]
  const s = rx.maesAdolescentes(t)
  assert.deepStrictEqual(s.map((x) => x.ano), [2023, 2024], 'a coluna Total não vira ano')
  assert.deepStrictEqual([s[1].ate14, s[1].de15a19, s[1].nascidos], [26, 760, 2688], 'menor de 10 entra nas meninas até 14; a linha Total não soma de novo')
  const i = rx.maesAdolescentes([['Idade', '2024'], ['14 anos', 5], ['15 anos', 40], ['19 anos', 90], ['20 anos', 300], ['Total', 435]])[0]
  assert.deepStrictEqual([i.ate14, i.de15a19, i.pct], [5, 130, 31.03], 'idade a idade: 20 anos não é adolescente')
  const src = fs.readFileSync(path.join(__dirname, 'raiox.js'), 'utf8')
  assert.ok(/bucal: soma\(pega\(/.test(src), 'a produção separa a saúde bucal')
  const tela = ler('src/telas/RaioxSaude.tsx'), ia = fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')
  for (const k of ['rx_adolesc', 'rx_mental', 'rx_bucal']) {
    assert.ok(tela.includes(`['${k}',`), `${k} está nos assuntos da Saúde`)
    assert.ok(tela.includes(`case '${k}': return`), `${k} tem tela`)
    assert.ok(ia.includes(`${k}: [`), `${k} tem a análise do time`)
  }
})

teste('Toda fonte nova está na coleta, no botão Atualizar, na IA e na fila do TABNET', () => {
  const coleta = require('./coleta')
  const ia = require('./ia')
  const ids = new Set(coleta.FONTES.map((f) => f.id))
  const noBotao = new Set(Object.values(coleta.QUADROS).flat())
  for (const f of rx.FONTES_RAIOX) {
    assert.ok(ids.has(f.id), `${f.id} fora da coleta`)
    assert.ok(noBotao.has(f.id), `${f.id} fora do botão Atualizar`)
    assert.ok(coleta.LIMITE_MIN[f.id], `${f.id} sem limite de tempo`)
  }
  for (const id of ['rx_hospitais', 'rx_estrutura', 'rx_producao', 'rx_evitaveis', 'rx_vida', 'rx_doencas', 'rx_cancer']) assert.strictEqual(coleta.FILAS[id], 'tabnet', `${id} tem de ir na fila do TABNET (um pedido por vez)`)
  // cartões da tela: todo cartão do raio-x abre a análise da IA com a fonte certa
  const tela = ler('src/telas/RaioxSaude.tsx')
  const cartoes = [...tela.slice(tela.indexOf('export const ASSUNTOS_SAUDE'), tela.indexOf('export const RAIOX_IDS')).matchAll(/\['(rx_[a-z]+)', '/g)].map((m) => m[1])
  assert.ok(cartoes.length >= 15, 'cartões do raio-x sumiram da tela')
  for (const k of cartoes) assert.ok((ia.QUADROS['datasus_' + k] || []).every((f) => ids.has(f)) && ia.QUADROS['datasus_' + k], `cartão ${k} sem análise na IA`)
  // saúde abre a lista base (dono 11/12); para o chefe, os principais vêm antes desde 23/12 (src/lib/ordemDados.ts)
  const dados = ler('src/telas/DadosTela.tsx')
  const ordem = [...dados.slice(dados.indexOf('const FONTES = ['), dados.indexOf('] as const')).matchAll(/id: '([a-z0-9_]+)'/g)].map((m) => m[1])
  // Metas (sugestão 22) fica na grade de Dados públicos e não vira página do painel: fora da conta das páginas
  assert.ok(/f\.id !== 'metas'/.test(dados.slice(dados.indexOf('export const fontesDados'))), 'Metas virou página do painel e empurrou a saúde')
  assert.deepStrictEqual(ordem.filter((id) => id !== 'metas').slice(0, 2), ['datasus', 'datasus2'], 'saúde tem de abrir a lista base dos dados')
})

teste('Só dado agregado: nenhuma fonte do raio-x pede dado de paciente', () => {
  const src = fs.readFileSync(path.join(__dirname, 'raiox.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'tabnet.js'), 'utf8')
  assert.ok(!/\b(cpf|cns|cart[aã]o sus|nome do paciente|prontu[aá]rio)\b/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'apareceu campo de paciente')
})

;(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); console.log('ok  ', nome) } catch (x) { falhas++; console.log('FALHOU', nome, '\n      ', x.message) }
  }
  console.log(falhas ? `\n${falhas} trava(s) do raio-x falharam.` : `\nTodas as ${fila.length} travas do raio-x passaram.`)
  process.exit(falhas ? 1 : 0)
})()
