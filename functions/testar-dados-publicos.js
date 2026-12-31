/* Travas dos Dados públicos (11/12, pedido do dono): estes testes rodam antes de publicar e barram a volta dos erros que já
 * aconteceram no painel. Não usam internet nem o banco de verdade (banco de mentira em memória).
 *  - todo quadro que a tela mostra tem análise da IA (nada de erro ao clicar);
 *  - a IA analisa mesmo sem dado (fonte vazia entra como "sem_dado", nunca erro);
 *  - leitura do TABNET (acentos, códigos HTML, tabela nova do SISCAN), anos dos arquivos, prematuros, repasses pelo Tesouro;
 *  - coleta em paralelo: fonte lenta é cortada pelo limite e o último dado bom fica no painel.
 * Rodar: node functions/testar-dados-publicos.js (sai com código 1 se alguma trava falhar). */
const Module = require('module')
const fs = require('fs')
const path = require('path')
const assert = require('assert')

/* ---------- banco de mentira e pacotes de mentira (o teste roda sem instalar nada) */
const dados = {}
const pegarCaminho = (p) => p.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), dados)
// 17/12: como o banco de verdade, o falso recusa número inválido (NaN ou infinito) em set, update e push
function comoBanco(v, onde = 'value') {
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`set failed: value argument contains NaN in property '${onde}'`)
  if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) comoBanco(y, `${onde}.${k}`)
  return v
}
function ref(p) {
  const partes = p.split('/').filter(Boolean)
  const pai = () => partes.slice(0, -1).reduce((o, k) => (o[k] ||= {}), dados)
  const r = {
    get: async () => ({ val: () => (pegarCaminho(p) === undefined ? null : JSON.parse(JSON.stringify(pegarCaminho(p)))), exists: () => pegarCaminho(p) !== undefined }),
    set: async (v) => { comoBanco(v, p.replace(/\//g, '.')); pai()[partes.at(-1)] = JSON.parse(JSON.stringify(v)) },
    update: async (v) => { comoBanco(v, p.replace(/\//g, '.')); const o = (pai()[partes.at(-1)] ||= {}); Object.assign(o, JSON.parse(JSON.stringify(v))) },
    push: async (v) => { const id = 'id' + Math.random().toString(36).slice(2); await ref(`${p}/${id}`).set(v); return { key: id } },
    remove: async () => { delete pai()[partes.at(-1)] },
    child: (c) => ref(`${p}/${c}`),
    transaction: async (fn) => { const v = fn(pegarCaminho(p) ?? null); await r.set(v); return { committed: true, snapshot: { val: () => v } } },
    orderByChild: () => r, limitToLast: () => r, equalTo: () => r, startAt: () => r,
    once: async () => (await r.get()),
  }
  return r
}
const adminFalso = { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: { TIMESTAMP: 0, increment: (n) => n } }), auth: () => ({ verifyIdToken: async () => { throw new Error('sem login no teste') } }) }
// zip na memória (sem instalar nada): xlsxFalso monta a planilha e o robô lê pelas mesmas funções do adm-zip
const ZIPS = new Map()
function AdmZipFalso(buf) {
  const arquivos = buf ? ZIPS.get(buf.toString()) : new Map()
  if (!arquivos) throw new Error('zip não usado no teste')
  const entrada = (nome) => ({ entryName: nome, getData: () => arquivos.get(nome) })
  return {
    addFile: (nome, dado) => { arquivos.set(nome, dado) },
    toBuffer: () => { const id = `zip-falso-${ZIPS.size + 1}`; ZIPS.set(id, arquivos); return Buffer.from(id) },
    getEntry: (nome) => (arquivos.has(nome) ? entrada(nome) : null),
    getEntries: () => [...arquivos.keys()].map(entrada),
  }
}
const falsos = {
  'firebase-admin': adminFalso,
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  // item 5 da varredura (16/12): o teste da alfabetização e do SAEB monta planilhas .xlsx de verdade
  'adm-zip': AdmZipFalso,
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) {
  if (Object.prototype.hasOwnProperty.call(falsos, pedido)) return falsos[pedido]
  return carregar.call(this, pedido, ...resto)
}
global.fetch = async () => { throw new Error('sem internet no teste') }
// 15/12: a segunda chance da fonte que caiu espera 1 minuto na coleta de verdade; no teste, nada
process.env.COLETA_ESPERA_MS = '0'

/* ---------- testes */
const testes = []
const teste = (nome, fn) => testes.push([nome, fn])
const raiz = path.join(__dirname, '..')
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8')

const ia = require('./ia')
const coleta = require('./coleta')
const sih = require('./sih')
const sim = require('./sim')
const sinasc = require('./sinasc')
const siscan = require('./siscan')

/** Quadros que a tela mostra, lidos do próprio código da tela (se a tela ganhar quadro novo, a trava pega). */
function quadrosDaTela() {
  const tela = ler('src/telas/DadosTela.tsx')
  const bloco = (nome) => { const i = tela.indexOf(`const ${nome} = [`); assert.ok(i >= 0, `não achei ${nome} em DadosTela.tsx`); return tela.slice(i, tela.indexOf('] as const', i)) }
  const fontes = [...bloco('FONTES').matchAll(/\{ id: '([a-z_]+)'[^}]*\}/g)].filter((m) => !/breve: true/.test(m[0])).map((m) => m[1])
  // cartões da Saúde por assunto (11/12): src/telas/RaioxSaude.tsx, ASSUNTOS_SAUDE
  const rx = ler('src/telas/RaioxSaude.tsx')
  const ia0 = rx.indexOf('export const ASSUNTOS_SAUDE')
  assert.ok(ia0 >= 0, 'não achei ASSUNTOS_SAUDE em RaioxSaude.tsx')
  const saude = [...rx.slice(ia0, rx.indexOf('\n]\n', ia0)).matchAll(/\['([a-z_]+)', '/g)].map((m) => m[1])
  const cart = ler('src/telas/banco/cartoes.tsx')
  const i = cart.indexOf('function ResumoNumero')
  const numero = [...cart.slice(i, cart.indexOf('\n', cart.indexOf('const ops', i))).matchAll(/\['([a-z_]+)', '/g)].map((m) => m[1])
  return { fontes, saude, numero }
}

teste('todo quadro da tela tem análise da IA (não dá erro ao clicar)', () => {
  const { fontes, saude, numero } = quadrosDaTela()
  assert.ok(fontes.length >= 7 && saude.length >= 10 && numero.length >= 5, 'listas da tela vieram vazias')
  // Dono 16/12 ("todo painel tem que ter análise, mesmo que os números sejam fixos"): Metas também tem análise (antes ficava sem)
  const tela = ler('src/telas/DadosTela.tsx')
  assert.ok(/\{!\(saude && itemSaude\) && !\['transferencias', 'convenios', 'beneficios'\]\.includes\(atual\) && <BotoesAnalise/.test(tela), 'algum painel de Dados públicos ficou sem o botão da análise (Metas, Saúde ou outro)')
  // as três páginas federais põem a análise da página dentro do próprio painel
  const fed = ler('src/telas/RecursosFederais.tsx')
  for (const q of ['transferencias', 'convenios', 'beneficios']) assert.ok(fed.includes(`<AnalisePagina quadro="${q}"`), `a página ${q} ficou sem a análise da página`)
  for (const q of fontes) assert.ok(ia.QUADROS[q], `quadro "${q}" da tela não existe na IA`)
  for (const k of saude) assert.ok(ia.QUADROS['datasus_' + k], `saúde "${k}" da tela não tem análise própria na IA`)
  for (const f of numero) assert.ok(Object.prototype.hasOwnProperty.call(ia.FONTES_BANCO, f), `"${f}" do Banco de dados não existe na IA`)
})

teste('análise: quadro desconhecido explica com código e a função diz quais quadros conhece (16/12, "pedido inválido")', async () => {
  const src = fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')
  assert.ok(/tipo === 'quadros'\) return res\.json\(\{ quadros: Object\.keys\(QUADROS\)/.test(src), 'a função ia não responde mais a lista de quadros: o vigia ia-em-dia.yml fica cego')
  assert.ok(/ainda não tem análise no servidor \(código Q-/.test(src), 'quadro desconhecido voltou a cair no "Pedido inválido" sem explicação')
  const wf = fs.readFileSync(path.join(raiz, '.github/workflows/ia-em-dia.yml'), 'utf8')
  assert.ok(/node functions\/ia-em-dia\.js/.test(wf) && /publicar-acoes\.sh ia/.test(wf) && /cron:/.test(wf), 'o vigia que republica a função ia quando falta quadro sumiu')
  // Metas: a análise lê os números que ganham meta (e, no servidor, as metas salvas do cliente)
  assert.deepStrictEqual(ia.QUADROS.metas, ['educacao_inep', 'alfabetizacao', 'pni', 'siconfi'])
})

teste('IA e coleta usam os mesmos quadros e toda fonte existe na coleta', () => {
  const ids = new Set(coleta.FONTES.map((f) => f.id))
  for (const [q, fs] of Object.entries(coleta.QUADROS)) {
    assert.deepStrictEqual(ia.QUADROS[q], fs, `quadro "${q}" diferente entre IA e coleta`)
    for (const f of fs) assert.ok(ids.has(f), `fonte "${f}" do quadro "${q}" não existe na coleta`)
  }
  for (const [q, fs] of Object.entries(ia.QUADROS)) for (const f of fs) assert.ok(ids.has(f), `IA pede a fonte "${f}" (${q}) que a coleta não tem`)
})

teste('IA analisa mesmo sem dado: fonte vazia vira "sem_dado", nunca erro', async () => {
  dados.instituicoes_extensoes = { t1: { indicadores: { cnes: { unidades: [{ nome: 'UBS A' }], coletado_em: 1 }, pni: { erro: 'site fora', tentativa_em: Date.now() } } } }
  const base = ref('instituicoes_extensoes/t1')
  const saude = [...ia.QUADROS.datasus, ...(ia.QUADROS.datasus2 || [])] // saúde em duas páginas (11/12)
  const d = await ia.dadosDoQuadro(base, saude)
  assert.ok(d.cnes && !d.cnes.sem_dado, 'CNES com dado deveria ir inteiro')
  assert.strictEqual(d.pni.sem_dado, true); assert.match(d.pni.motivo, /falhou/)
  assert.strictEqual(d.sisvan.sem_dado, true); assert.match(d.sisvan.motivo, /ainda não coletado/)
  assert.strictEqual(Object.keys(d).length, saude.length)
  const ia_src = fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')
  assert.ok(!/status\(409\)[^\n]*(sem dado|nenhum dado|sem dados)/i.test(ia_src), 'voltou a recusar análise por falta de dado (409)')
})

teste('IA entende a resposta mesmo com texto em volta do JSON', () => {
  assert.deepStrictEqual(ia.lerJson('{"a":1}'), { a: 1 })
  assert.deepStrictEqual(ia.lerJson('```json\n{"a":1}\n```'), { a: 1 })
  assert.deepStrictEqual(ia.lerJson('Aqui está: {"a":{"b":2}} fim'), { a: { b: 2 } })
  assert.strictEqual(ia.lerJson('sem json'), null)
})

teste('TABNET: pedido vai em latin1 (senão vem "nenhum registro")', () => {
  assert.strictEqual(sih.latin1('Município=São Paulo'), 'Munic%EDpio=S%E3o+Paulo')
  assert.strictEqual(sih.latin1('Arquivos=spal2610.dbf'), 'Arquivos=spal2610.dbf')
  assert.strictEqual(sih.latin1('x=%E1'), 'x=%E1')
})

teste('TABNET: acentos em código HTML são lidos (colunas não trocam)', () => {
  assert.strictEqual(sih.entidades('Interna&ccedil;&otilde;es &#233; &Aacute;'), 'Internações é Á')
  const t = sih.lerTabela('<PRE>"M&ecirc;s";"Interna&ccedil;&otilde;es";"Valor total"\n"2026 Set";7484;15141451,06\n</PRE>')
  assert.deepStrictEqual(t[0], ['Mês', 'Internações', 'Valor total'])
  assert.deepStrictEqual(t[1], ['2026 Set', 7484, 15141451.06])
  assert.throws(() => sih.lerTabela('<p>Nenhum registro selecionado.</p>'), /Nenhum registro/i)
})

teste('TABNET: opção com espaço no valor é lida inteira', () => {
  const f = sih.lerFormulario('<form action="/cgi/tabcgi.exe?x"><select name="Linha"><option value="Mês/Ano processamento">M&ecirc;s/Ano</option></select></form>')
  const op = (f.campos.Linha || [])[0]
  assert.ok(op, 'opção não lida'); assert.strictEqual(op.valor, 'Mês/Ano processamento'); assert.strictEqual(op.texto, 'Mês/Ano')
})

teste('TABNET novo: nome de campo com espaço é lido inteiro ("PAno competencia")', () => {
  const f = sih.lerFormulario('<SELECT NAME="PAno competencia" ID="A" MULTIPLE><option value="2026|2026|4">2026</select><SELECT class="x" NAME="SMunic.de residencia"><option value="270430 MACEIO|270430|6">270430 MACEIO</select><select name=SMunic%EDpio><option value=1>x</select>')
  assert.deepStrictEqual(Object.keys(f.campos), ['PAno competencia', 'SMunic.de residencia', 'SMunic%EDpio'])
  assert.strictEqual(sih.latin1('PAno competencia=2026|2026|4'), 'PAno+competencia=2026%7C2026%7C4')
})

teste('SIM/SINASC: arquivo "99" é 1999 e "24" é 2024 (não pega ano errado)', () => {
  assert.strictEqual(sim.anoArquivo('dobral99.dbf'), 1999)
  assert.strictEqual(sim.anoArquivo('nval24.dbf'), 2024)
  assert.strictEqual(sim.anoArquivo('nval2023.dbf'), 2023)
})

teste('SINASC: prematuros contam 22 a 36 semanas ("De 32 a 36 semanas")', () => {
  for (const t of ['Menos de 22 semanas', 'De 22 a 27 semanas', 'De 28 a 31 semanas', 'De 32 a 36 semanas']) assert.ok(sinasc.prematuro(sih.sem(t)), t)
  for (const t of ['De 37 a 41 semanas', '42 semanas e mais', 'Ignorado']) assert.ok(!sinasc.prematuro(sih.sem(t)), t)
})

teste('SISCAN: tabela da tela nova do TABNET é lida', () => {
  const t = siscan.lerTabelaHtml('<table><tr><td>x</td></tr></table><table><tr><th>M&ecirc;s/Ano</th><th>Exames</th></tr><tr><td>Mar&ccedil;o/2026</td><td>1.234</td></tr><tr><td>Total</td><td>-</td></tr></table>')
  assert.deepStrictEqual(t, [['Mês/Ano', 'Exames'], ['Março/2026', 1234], ['Total', 0]])
  assert.strictEqual(sih.mesDe('MARÇO/2026'), '2026-03')
})

teste('SISCAN: tabela que vem dentro do gráfico do Google é lida', () => {
  const html = "data.addColumn('string', 'Mes/Ano competenc'); data.addColumn('number', 'Pacientes distintos'); data.addRows([ [\"DEZEMBRO/2025\" ,{v: 1965.0 ,f: '1.965'} ] , [\"MAR&Ccedil;O/2026\" ,{v: 2015.0 ,f: '2.015'} ] ]);"
  assert.deepStrictEqual(siscan.lerTabelaGoogle(html), [['Mes/Ano competenc', 'Pacientes distintos'], ['DEZEMBRO/2025', 1965], ['MARÇO/2026', 2015]])
  assert.strictEqual(siscan.lerTabelaGoogle('<table></table>'), null)
})

teste('SISCAN: exame publicado só por ano (citologia) guarda os totais por ano', () => {
  const r = siscan.resumirAno({ id: 'citologia', nome: 'Citologias', link: 'x' }, [['Ano', 'Pacientes'], ['2025', 900], ['2026', 700], ['Total', 1600]])
  assert.deepStrictEqual(r.por_ano, [{ ano: 2025, n: 900 }, { ano: 2026, n: 700 }]); assert.strictEqual(r.ano, 2026); assert.strictEqual(r.sem_serie, true)
})

teste('Repasses pelo Tesouro: soma só os meses do período (cota-parte ICMS e IPVA)', () => {
  const itens = [
    { cod_conta: 'RREO3CotaParteDoICMS', coluna: '<MR>', valor: 100 }, { cod_conta: 'RREO3CotaParteDoICMS', coluna: '<MR-1>', valor: 50 },
    { cod_conta: 'RREO3CotaParteDoICMS', coluna: '<MR-2>', valor: 999 }, { cod_conta: 'RREO3CotaParteDoIPVA', coluna: '<MR>', valor: 10 },
    { cod_conta: 'RREO3CotaParteDoICMS', coluna: 'TOTAL (ÚLTIMOS 12 MESES)', valor: 5000 }, { cod_conta: 'RREO3OutraReceita', coluna: '<MR>', valor: 7 },
  ]
  const r = coleta.cotasDoAno(itens, 1)
  assert.strictEqual(r.total, 160); assert.strictEqual(r.ate_mes, 2); assert.strictEqual(r.saude_minimo, 24)
})

teste('limite de tempo: fonte lenta é cortada com mensagem simples', async () => {
  const lenta = new Promise((ok) => setTimeout(ok, 5000))
  await assert.rejects(coleta.comLimite(lenta, 0.001, 'Vacinação'), /Vacinação demorou mais de 0.001 minutos; ficou o último dado/)
  assert.strictEqual(await coleta.comLimite(Promise.resolve(7), 1, 'x'), 7)
})

teste('coleta em paralelo: TABNET em fila, outras juntas, erro mantém o último dado', async () => {
  dados.instituicoes_extensoes = { t2: { indicadores: { sih: { internacoes: 99, coletado_em: 1 } } } }
  const ordem = []
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
  const f = (id, ms, falha) => ({ id, nome: id, coletar: async () => { ordem.push(`+${id}`); await espera(ms); ordem.push(`-${id}`); if (falha) throw new Error('site fora'); return { valor: 1 } } })
  const fontes = [f('sinasc', 30), f('sih', 30, true), f('cnes', 10), f('pni', 5)]
  const t0 = Date.now()
  const r = await coleta.coletarInstituicao('t2', [], Date.now(), null, { fontes, lugarPronto: { tipo: 'municipio', nome: 'Teste', uf: 'AL', codigo: '2704302' }, log: () => undefined })
  // TABNET (sinasc, sih) um de cada vez; CNES junto
  assert.ok(ordem.indexOf('-sinasc') < ordem.indexOf('+sih'), 'TABNET deveria ir em fila: ' + ordem)
  assert.ok(ordem.indexOf('+cnes') < ordem.indexOf('-sinasc'), 'CNES deveria rodar junto: ' + ordem)
  // vacinação espera os nascimentos (população-alvo)
  assert.ok(ordem.indexOf('-sinasc') < ordem.indexOf('+pni'), 'PNI deveria esperar o SINASC: ' + ordem)
  assert.ok(Date.now() - t0 < 200, 'demorou como se fosse uma de cada vez')
  const sihGravado = dados.instituicoes_extensoes.t2.indicadores.sih
  assert.strictEqual(sihGravado.internacoes, 99, 'erro apagou o último dado bom'); assert.match(sihGravado.erro, /site fora/)
  assert.ok(r.ok.includes('cnes') && r.falhou.some((x) => x.startsWith('sih')))
  assert.ok(Object.keys(r.tempos).length === 4, 'faltou o tempo de cada fonte no registro')
})

teste('coleta diária cabe no tempo: limites somados não passam da trava do GitHub', () => {
  const wf = ler('.github/workflows/coleta-dados.yml')
  const trava = Number((wf.match(/timeout-minutes:\s*(\d+)/) || [])[1])
  assert.ok(trava > 0, 'coleta-dados.yml sem timeout-minutes')
  // pior caso: a fila mais longa (TABNET) com todas as fontes no limite, ou a maior fonte sozinha (+ PNI depois do SINASC)
  const lim = (id) => coleta.LIMITE_MIN[id] || 10
  const tabnet = Object.keys(coleta.FILAS).reduce((n, id) => n + lim(id), 0)
  const maior = Math.max(...coleta.FONTES.map((f) => lim(f.id)), lim('sinasc') + lim('pni'), tabnet)
  assert.ok(maior + 5 <= trava, `pior caso ${maior} min não cabe na trava de ${trava} min`)
  const sp = ler('functions/publicar-coleta-sp.sh')
  assert.match(sp, /REG=southamerica-east1/, 'coleta do Google tem que ser em São Paulo (sites só abrem do Brasil)')
  const spMin = Number((sp.match(/--task-timeout=(\d+)m/) || [])[1])
  assert.ok(maior + 5 <= spMin, `pior caso ${maior} min não cabe no job de São Paulo (${spMin} min)`)
  assert.match(ler('.github/workflows/coleta-dados.yml'), /RESERVA:/, 'GitHub tem que ficar de reserva para não gastar minutos à toa')
  // o Cloud Scheduler só tem 3 despertadores grátis e já estão em uso: a coleta não cria o seu, quem chama é a rotina dos robôs
  assert.doesNotMatch(sp, /scheduler jobs (create|update)/, 'coleta de São Paulo não pode criar despertador (passaria dos 3 grátis)')
  assert.doesNotMatch(sp, /--source=/, 'sem Cloud Build: usa a imagem pública do Node')
  assert.match(ler('gcp/rotina.sh'), /disparar coleta-dados-sp southamerica-east1/, 'a rotina dos robôs tem que disparar a coleta de São Paulo')
})

teste('recursos federais: nome de ação com ponto ou barra não derruba a gravação no banco', () => {
  const federal = require('./federal')
  const r = federal.resumoMes([{ valor: 10, acao: 'Subvencao Economica (lei N. 10.973, de 2004)' }, { valor: 5, acao: 'Concursos (lei N. 13.756/2018) #$[x]' }],
    { tipo: 'municipio', codigo: '2704302' }, [])
  const chaves = []
  const andar = (o) => { for (const [k, v] of Object.entries(o || {})) { chaves.push(k); if (v && typeof v === 'object') andar(v) } }
  andar(r.proprio)
  for (const k of chaves) assert.ok(k && !/[.#$/[\]]/.test(k), `chave proibida no banco: ${k}`)
  assert.ok(chaves.some((k) => /10․973/.test(k)), 'o nome da ação tem que continuar legível')
})

teste('SISVAN não gasta 1 hora todo dia: só uma vez por semana e com vigia de relógio', () => {
  const rodar = ler('functions/coleta-rodar.js')
  assert.match(rodar, /const comSisvan = [^\n]*primeiroDesde\(1\)/, 'SISVAN tem que ficar só para o primeiro dia de coleta da semana')
  assert.match(rodar, /f\.id !== 'sisvan'/, 'nos outros dias a coleta tem que rodar sem o SISVAN')
  assert.match(ler('functions/sisvan.js'), /setInterval\(/, 'SISVAN precisa do vigia de relógio (leitura travada não manda pedaços)')
})

teste('vacinas (PNI): sem a API do portal, lê os arquivos pela página do conjunto', () => {
  const pni = require('./pni')
  const html = '<li><a class="heading" href="/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-2026/resource/86b38732-e1cb-4f4a-babe-0e4665c42fa2" title="Vacinação - Março 2026">Vacinação - Março 2026<span class="format-label">CSV</span></a></li>' +
    '<li><a class="heading" href="/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-2026/resource/5299fad5-ff8f-4e24-b5ed-877b3e78a349" title="Vacinação - Abril 2026">Vacinação - Abril 2026</a></li>'
  const r = pni.recursosDaPagina(html)
  assert.deepEqual(r.map((x) => x.mes), [3, 4])
  assert.match(r[0].pagina, /resource\/86b38732/)
  // página nova (11/12): nome antes, links só em botões "Explorar"; dois formatos do mesmo mês, fica o CSV
  const slug = '/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-2026/resource/'
  const item = (id, nome, fmt) => `<li class="item"><div><h4>${nome}</h4><span class="badge">${fmt}</span><p>Doses aplicadas em todo o Brasil, de janeiro em diante</p></div>` +
    `<div class="ml-auto"><div class="d-none d-md-block"><a class="br-button primary" href="${slug}${id}">Explorar</a></div>` +
    `<a class="br-button primary circle d-md-none" href="${slug}${id}"><i class="fas fa-eye"></i></a></div></li>`
  const nova = item('11111111-1111-1111-1111-111111111111', 'Vacinação - Março 2026', 'JSON') + item('22222222-2222-2222-2222-222222222222', 'Vacinação - Março 2026', 'CSV') +
    item('33333333-3333-3333-3333-333333333333', 'Vacinação - Abril 2026', 'CSV')
  const rn = pni.recursosDaPagina(nova)
  assert.deepEqual(rn.map((x) => x.mes), [3, 4], 'página nova: um recurso por mês')
  assert.match(rn[0].pagina, /2222/, 'página nova: o CSV do mês, não o JSON')
  assert.equal(pni.arquivoDaPagina('<a class="resource-url-analytics" href="https://arquivos.saude.gov.br/pni/vacinacao_mar_2026.csv.zip">Baixar</a>'), 'https://arquivos.saude.gov.br/pni/vacinacao_mar_2026.csv.zip')
})

teste('vacinas (PNI) no Google: lê o zip direto da rede, sem guardar na memória', async () => {
  const pni = require('./pni')
  const zlib = require('zlib')
  const csv = 'municipio;vacina;dose\n270430;PENTA;3a dose\n'.repeat(2000)
  const dados = zlib.deflateRawSync(Buffer.from(csv)), nome = Buffer.from('vacinacao_mar_2026.csv')
  const cab = Buffer.alloc(30)
  cab.writeUInt32LE(0x04034b50, 0); cab.writeUInt16LE(20, 4); cab.writeUInt16LE(8, 8); cab.writeUInt32LE(dados.length, 18)
  cab.writeUInt32LE(csv.length, 22); cab.writeUInt16LE(nome.length, 26)
  const zip = Buffer.concat([cab, nome, dados, Buffer.from('PK\u0001\u0002 diretorio do fim')])
  const antigo = globalThis.fetch
  globalThis.fetch = async () => new Response(new Blob([zip]).stream())
  try {
    let lido = ''
    for await (const p of await pni.fluxoCsv({ url: 'https://exemplo/vacinacao.zip' })) lido += p
    assert.equal(lido, csv, 'o CSV de dentro do zip tem que sair inteiro')
    globalThis.fetch = async () => new Response(csv)
    lido = ''
    for await (const p of await pni.fluxoCsv({ url: 'https://exemplo/vacinacao.csv' })) lido += p
    assert.equal(lido, csv, 'CSV sem zip também')
    // cabeçalho quebrado em duas linhas (arquivo de 2026)
    const quebrado = 'co_documento;co_municipio_paciente;co_etnia\n_indigena_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina;nu_idade_paciente\n' +
      '1;270430;;AL;PENTA;3a dose;0\n'.repeat(5)
    globalThis.fetch = async () => new Response(quebrado)
    const r = await pni.resumirMes({ url: 'https://exemplo/v.csv' }, { tipo: 'municipio', codigo: '2704302' })
    assert.equal(r.linhas, 5, 'cabeçalho quebrado em duas linhas tem que ser lido')
    const imuno = 'co_documento;co_municipio_paciente;sg_uf_paciente;sg_imunobiologico;ds_imunobiologico;ds_dose_vacina;nu_idade_paciente\n' + '1;270430;AL;PENTA;Penta;3a dose;0\n'.repeat(3)
    globalThis.fetch = async () => new Response(imuno)
    const r2 = await pni.resumirMes({ url: 'https://exemplo/v.csv' }, { tipo: 'municipio', codigo: '2704302' })
    assert.equal(r2.linhas, 3, 'arquivo que chama a vacina de imunobiológico tem que ser lido')
    // 20/12: o mês de Maceió veio em PDF no lugar da planilha; erro claro (o mês fica de fora 1 dia) e PDF nem entra na lista
    globalThis.fetch = async () => new Response('%PDF-1.5%\u00b5\u00b5\n1 0 obj<</Type/Catalog>>\n')
    await assert.rejects(pni.resumirMes({ url: 'https://exemplo/v.csv' }, { tipo: 'municipio', codigo: '2704302' }), /é um PDF/, 'PDF no lugar do CSV: erro claro')
    assert.ok(pni.ehPdf({ format: 'CSV', url: 'https://s3/x/dicionario.pdf' }) && !pni.ehPdf({ format: 'CSV', url: 'https://s3/x/vacinacao_mar_2026.csv.zip' }), 'recurso PDF fica fora da lista')
    assert.match(ler('functions/pni.js'), /const pdf = \/é um PDF\/[\s\S]{0,200}!pdf\) throw x/, 'mês em PDF não derruba a fonte: os outros meses seguem')
    // 19/12: a coleta inteira morreu sem memória no PNI do estado. Coluna trocada (cada linha uma "vacina" nova) vira erro
    // claro só desta fonte, e o download para; memória alta também.
    let trocado = 'co_municipio_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina\n'
    for (let i = 0; i < 3000; i++) trocado += `270430;AL;doc-${i};1a dose\n`
    globalThis.fetch = async () => new Response(trocado)
    await assert.rejects(pni.resumirMes({ url: 'https://exemplo/v.csv' }, { tipo: 'estado', codigo: '27', uf: 'AL' }), /colunas trocadas/, 'coluna trocada não pode encher a memória')
    assert.match(ler('functions/pni.js'), /process\.memoryUsage\(\)\.rss > MAX_MEMORIA/, 'o PNI tem que parar antes de derrubar a coleta por memória')
    assert.match(ler('functions/pni.js'), /finally \{ clearInterval\(vigia\); if \(!bruto\.destroyed\) bruto\.destroy\(\) \}/, 'leitura que para no meio tem que parar o download')
    // 19/12 (2ª queda): a memória cresce fora do laço; vigia de relógio corta o arquivo e o download
    assert.match(ler('functions/pni.js'), /const vigia = setInterval\([\s\S]{0,300}rss > MAX_MEMORIA/, 'o PNI precisa do vigia de memória por relógio')
    assert.match(ler('functions/pni.js'), /saida\.on\('close', \(\) => \{ if \(!corpo\.destroyed\) corpo\.destroy\(\) \}\)/, 'leitura cortada tem que parar o download')
    process.env.PNI_MAX_MEMORIA = '1'
    delete require.cache[require.resolve('./pni')]
    const pniBaixo = require('./pni')
    globalThis.fetch = async () => new Response(new ReadableStream({ pull(c) { return new Promise((ok) => setTimeout(() => { try { c.enqueue(new TextEncoder().encode('')) } catch {} ok() }, 50)) } }))
    await assert.rejects(pniBaixo.resumirMes({ url: 'https://exemplo/v.csv' }, { tipo: 'estado', codigo: '27', uf: 'AL' }), /GB de memória/, 'memória alta tem que cortar mesmo sem linha nova')
    delete process.env.PNI_MAX_MEMORIA
    delete require.cache[require.resolve('./pni')]
    // 19/12 (3ª queda): mês que estoura a memória fica de fora por 7 dias e não tem 2ª chance na rodada
    assert.match(ler('functions/pni.js'), /pulado_em && Date\.now\(\) - meses\[chave\]\.pulado_em < 7 \* 86400e3\) continue/, 'mês que estoura a memória tem que ser pulado')
    assert.match(ler('functions/coleta.js'), /!\/demorou mais de\|de memória\/\.test\(erro\)/, 'falta de memória não pode ganhar 2ª chance na mesma rodada')
    // 19/12 (4ª queda): mesmo cortando, a memória não voltava. No Google cada mês é lido num processo separado
    globalThis.fetch = antigo
    const csvPeq = 'co_municipio_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina\n' + '270430;AL;PENTA;1a dose\n'.repeat(10)
    const url = 'data:text/csv;base64,' + Buffer.from(csvPeq).toString('base64')
    const rSep = await pniBaixo.lerMesSeparado({ url }, { tipo: 'estado', codigo: '27', uf: 'AL' }, { limite: 800e6 })
    assert.equal(rSep.linhas, 10, 'o processo separado tem que devolver o mês lido')
    // arquivo que chega devagar e o filho acima do limite: para com erro de memória (o pai segue vivo)
    const http = require('http')
    const srv = http.createServer((q, res) => { res.write('co_municipio_paciente;sg_uf_paciente;ds_vacina;ds_dose_vacina\n'); const t = setInterval(() => res.write('270430;AL;PENTA;1a dose\n'), 100); res.on('close', () => clearInterval(t)) })
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
    try {
      await assert.rejects(pniBaixo.lerMesSeparado({ url: `http://127.0.0.1:${srv.address().port}/v.csv` }, { tipo: 'estado', codigo: '27', uf: 'AL' }, { limite: 1 }), /de memória/, 'processo separado acima do limite tem que parar com erro de memória')
    } finally { srv.closeAllConnections(); srv.close() }
    assert.match(ler('functions/pni.js'), /LER_DA_REDE \? await lerMesSeparado\(arq, lugar\)/, 'no Google o mês do PNI tem que ser lido em processo separado')
  } finally { globalThis.fetch = antigo }
  assert.match(ler('functions/pni.js'), /LER_DA_REDE \? \{ url: a\.url \}/, 'no Google o PNI não pode baixar para a pasta temporária (fica na memória)')
})

teste('botão Atualizar não estoura o tempo da função', () => {
  const src = fs.readFileSync(path.join(__dirname, 'coleta.js'), 'utf8')
  assert.ok(/fator:\s*FATOR_BOTAO/.test(src), 'Atualizar deveria rodar as fontes juntas com limite menor')
  const fator = Number((src.match(/const FATOR_BOTAO = ([\d.]+)/) || [])[1])
  const pub = ler('functions/publicar-acoes.sh') + ler('functions/publicar-whatsapp.sh')
  const tempos = [...pub.matchAll(/atualizarDados[^\n]*--timeout=(\d+)s/g)].map((m) => Number(m[1]))
  assert.ok(tempos.length, 'publicação do atualizarDados sem --timeout')
  assert.match(src, /SO_COLETA_DIARIA = \['sisvan'(, '[a-z_]+')*\]/, 'SISVAN (arquivo de 4,6 GB) não pode rodar pelo botão')
  assert.ok(coleta.SO_COLETA_DIARIA.includes('sisvan') && coleta.SO_COLETA_DIARIA.includes('emprego_caged'), 'SISVAN e Novo Caged (arquivos grandes) não podem rodar pelo botão')
  const pior = Math.max(...Object.values(coleta.QUADROS).map((fs) => fs.filter((id) => id !== 'sisvan')).map((fs) => {
    const tab = fs.filter((id) => coleta.FILAS[id]).reduce((n, id) => n + Math.max(1, Math.round((coleta.LIMITE_MIN[id] || 10) * fator)), 0)
    return Math.max(tab, ...fs.map((id) => Math.max(1, Math.round((coleta.LIMITE_MIN[id] || 10) * fator))))
  }))
  for (const t of tempos) assert.ok(pior * 60 <= t, `Atualizar pode levar ${pior} min e a função para em ${t / 60} min`)
})

teste('emendas: autor que passou a ser conferido não gera aviso de "emenda paga"', () => {
  // 11/12: a bancada entrou na coleta e as emendas antigas dela viraram aviso de pagamento novo
  const { COMPARAR, detalhesEmenda } = require('./alertas')
  const em = (codigo, autor, pago) => ({ codigo, autor, pago, empenhado: 2000, numero: codigo, ano: 2026, cargo: 'Bancada do estado', tipo: 'Emenda de Bancada', destino: 'MACEIÓ - AL' })
  const antigo = { coletado_em: 1, autores: [{ autor: 'Fulano' }], areas: { s: { nome: 'Saúde', emendas: [em('1', 'Fulano', 0)] } } }
  const novo = { areas: { s: { nome: 'Saúde', emendas: [em('1', 'Fulano', 500), em('9', 'Bancada de Alagoas', 1400)] } } }
  const l = COMPARAR.emendas(antigo, novo)
  assert.deepStrictEqual(l.map((a) => a.origem), ['Fulano'], 'só o pagamento novo de quem já era conferido')
  const t = detalhesEmenda(l[0], '11/12/2026')
  assert.ok(/Quem indicou: Fulano/.test(t) && /Para onde foi: Maceió \(AL\)/.test(t) && /pagos de/.test(t) && /De onde veio:/.test(t), 'aviso sem origem e destino: ' + t)
  assert.ok(!/[\n\t]/.test(t), 'WhatsApp não aceita quebra de linha no campo do modelo')
})

teste('todo aviso de dinheiro diz de onde veio, quem recebeu, o que é o valor e o total (dono 15/12)', () => {
  // 15/12: "Dinheiro da União · Saúde · Para: Maceió · Origem: Ministério da Saúde" deixava confuso de onde foi e para onde é
  const { detalhesRecurso, detalhesEmenda, detalhesConvenio } = require('./alertas')
  const { transferencias_federais } = require('./alertas-federais')
  const serie = (valor, quem, acoes) => [{ mes: '2026-12', mes_rotulo: 'dezembro de 2026', valor, quem, acoes }]
  const antigo = { ministerios: { saude: { serie: serie(1000, [{ nome: 'Fundo Municipal de Saude de Maceio', valor: 1000 }], [{ nome: 'Atenção Primária', valor: 1000 }]) } } }
  const novo = { rotulo: 'Transferências da União para Maceió', ministerios: { saude: { nome: 'Saúde', serie: serie(5000, [{ nome: 'Fundo Municipal de Saude de Maceio', valor: 5000 }], [{ nome: 'Atenção Primária', valor: 1500 }, { nome: 'Média e Alta Complexidade', valor: 3500 }]) } } }
  const [a] = transferencias_federais(antigo, novo)
  assert.strictEqual(a.valor, 4000)
  assert.deepStrictEqual(a.acoes.map((x) => x.valor), [500, 3500], 'Para quê tem que ser só o que entrou agora')
  const l = detalhesRecurso(a, '15/12/2026')
  for (const r of [/^De onde veio: Governo Federal, Ministério da Saúde/, /^Quem recebeu: Fundo Municipal de Saude de Maceio/, /^Área: Saúde/, /^Para quê: .*Média e Alta Complexidade/, /^O que é: dinheiro já transferido \(pago\)/, /^Total de dezembro de 2026 até agora/, /^Fonte: Portal da Transparência/])
    assert.ok(l.some((x) => r.test(x)), 'faltou ' + r + ' em ' + l.join(' | '))
  const est = detalhesRecurso({ tipo: 'repasse_estado', imposto: 'ICMS', ano: '2026', para: 'Maceió', valor: 10, total_ano: 100 }, '15/12/2026')
  assert.ok(/^De onde veio: Governo do Estado/.test(est[0]) && est.some((x) => /^Quem recebeu: Maceió/.test(x)) && est.some((x) => /^O que é:/.test(x)) && est.some((x) => /^Total de ICMS/.test(x)), est.join(' | '))
  const rec = detalhesRecurso({ tipo: 'receita', valor: 10, total_ano: 100, periodo_rotulo: '5º bimestre' }, '15/12/2026')
  assert.ok(rec.some((x) => /^De onde veio:/.test(x)) && rec.some((x) => /^Quem recebeu:/.test(x)) && rec.some((x) => /^O que é:/.test(x)), rec.join(' | '))
  for (const t of [detalhesEmenda({ tipo: 'emenda', titulo: 'Emenda 1/2026', origem: 'Fulano', destino: 'MACEIÓ - AL', valor: 5, pago_total: 5, empenhado: 9 }, 'x'),
    detalhesConvenio({ tipo: 'convenio', numero: '1', origem: 'Ministério X', convenente: 'Município de Maceió', onde: 'Maceió (AL)', valor: 5, liberado: 5, valor_total: 9 }, 'x')])
    for (const r of [/De onde veio:/, /O que é:/, /Total:/, /Fonte:/]) assert.match(t, r)
  for (const x of [...l, ...est, ...rec]) assert.ok(!/[\n\t]/.test(x), 'WhatsApp não aceita quebra de linha')
})

teste('aviso de dinheiro no WhatsApp: explicação corrida, sem repetir e sem "Todas as áreas" (dono 23/12)', () => {
  // 23/12: "tá muito confuso ainda" (Governo Federal, Governo Federal; Área: Todas as áreas; valores repetidos; sem acento)
  const { fraseWhats } = require('./aviso-whats')
  const { detalhesRecurso } = require('./alertas')
  const pdde = { tipo: 'transferencia', origem: 'Ministério da Educação', valor: 89676, para: 'Alagoas', mes_rotulo: 'dezembro de 2026', total_mes: 107624, area_nome: 'Educação',
    quem: [{ nome: 'Conselho Escolar da Escola Estadual do Caboclo', valor: 29892 }, { nome: 'Conselho Escolar da Escola Estadual Indigena Cacique Alfredo Celestino da Silva', valor: 29892 }],
    acoes: [{ nome: 'Dinheiro Direto Na Escola Para A Educacao Basica', valor: 89676 }] }
  const pen = { tipo: 'transferencia', origem: 'Governo Federal', valor: 7907508.95, para: 'Alagoas', mes_rotulo: 'dezembro de 2026', total_mes: 7907508.95, area_nome: 'Todas as áreas',
    quem: [{ nome: 'Fundo Penitenciario do Estado de Alagoas', valor: 7907508.95 }], acoes: [{ nome: 'Transferencias Aos Entes Federativos Para Aprimoramento do Sistema Penitenciario Nacional', valor: 7907508.95 }] }
  const t1 = fraseWhats(pdde), t2 = fraseWhats(pen)
  assert.match(t1, /^O Ministério da Educação pagou R\$\s?89\.676,00 em dezembro de 2026 ao Conselho Escolar/)
  assert.match(t1, /R\$\s?29\.892,00 para cada um/); assert.match(t1, /Indígena/); assert.match(t1, /Dinheiro Direto na Escola para a Educação Básica/)
  assert.match(t1, /já pagou R\$\s?107\.624,00 para Alagoas, contando este/)
  assert.match(t2, /^O Governo Federal pagou R\$\s?7\.907\.508,95 em dezembro de 2026 ao Fundo Penitenciário do Estado de Alagoas\. É do programa Aprimoramento do Sistema Penitenciário Nacional\./)
  for (const t of [t1, t2]) {
    assert.ok(!/Governo Federal, Governo Federal|Todas as áreas|Status atual|visto em|\(Alagoas\)|Transferencias|Penitenciario|Indigena|Educacao| · /.test(t), 'formato antigo voltou: ' + t)
    assert.ok(!/[\n\t]/.test(t) && !/ {4}/.test(t), 'WhatsApp não aceita quebra de linha, tab nem 4 espaços no campo')
    assert.match(t, /O dinheiro já foi pago, não é promessa\./); assert.match(t, /Veja no Painel, página Transferências da União\.$/)
  }
  assert.ok(!(t2.match(/7\.907\.508,95/g).length > 1), 'valor repetido: ' + t2)
  for (const a of [{ tipo: 'repasse_estado', imposto: 'ICMS', ano: '2026', para: 'Maceió', valor: 10, total_ano: 100 },
    { tipo: 'emenda', titulo: 'Emenda 1/2026', origem: 'Fulano', destino: 'MACEIÓ - AL', valor: 5, pago_total: 5, empenhado: 9 },
    { tipo: 'emenda_pix', codigo: '1', origem: 'Fulano', para: 'Município de Maceió', valor: 5, pago_total: 5, valor_plano: 9 },
    { tipo: 'convenio', numero: '1', origem: 'Ministério X', convenente: 'MUNICIPIO DE MACEIO', onde: 'Maceió (AL)', valor: 5, liberado: 5, valor_total: 9, fim: '2027-01-11' },
    { tipo: 'prazo_convenio', numero: '1', origem: 'Ministério X', convenente: 'Municipio de Maceio', onde: 'Maceió (AL)', valor: 9, liberado: 5, valor_total: 9, fim: '2027-01-11' }]) {
    const t = fraseWhats(a)
    assert.ok(t && /Veja no Painel, página /.test(t) && !/[\n\t]| · |Todas as áreas/.test(t), a.tipo + ': ' + t)
  }
  assert.strictEqual(fraseWhats({ tipo: 'receita' }), '', 'receita segue no texto de antes')
  assert.ok(!detalhesRecurso(pen, '23/12/2026').some((l) => /Governo Federal, Governo Federal/.test(l)), 'painel também sem repetir')
  // o envio usa a frase nova no campo 2 do modelo aprovado (aviso_trabalho)
  const fonte = ler('functions/alertas.js')
  assert.strictEqual((fonte.match(/fraseWhats\(alerta\) \|\| det/g) || []).length, 2, 'WhatsApp de dinheiro e convênio tem que usar a frase nova')
})

teste('convênios: só os do cliente, na pasta certa, e aviso com onde, quem recebe e fim', async () => {
  // 12/12: aviso de um convênio do Ministério dos Direitos Humanos chegou sem onde nem quem recebe; dono: "não quero
  // saber de outras informações a não ser dos clientes"
  process.env.PORTAL_TRANSPARENCIA_CHAVE ||= 'teste'
  const federal = require('./federal')
  const { COMPARAR, detalhesConvenio } = require('./alertas')
  const conv = (numero, convenente, orgao, fim) => ({ dimConvenio: { numero, objeto: 'APOIO A\nPROJETO' }, situacao: 'EM EXECUÇÃO', valor: 1000, valorLiberado: 400, dataFinalVigencia: fim,
    orgao: { descricao: orgao }, convenente: { nome: convenente }, municipioConvenente: { codigoIBGE: '2704302', nomeIBGE: 'MACEIÓ', uf: { sigla: 'AL' } } })
  const itens = [conv('03047/2026', 'ASSOCIACAO BENEFICENTE X', 'MINISTERIO DOS DIREITOS HUMANOS E CIDADANIA - UNIDADES COM VINCULO DIRETO', '2027-01-11'),
    conv('900001', 'MUNICIPIO DE MACEIO', 'MINISTERIO DOS DIREITOS HUMANOS E CIDADANIA - UNIDADES COM VINCULO DIRETO', '2027-01-11')]
  federal._paraTeste({ fetch: async (url) => ({ ok: true, status: 200, json: async () => (/pagina=1(&|$)/.test(url) && /convenios/.test(url) ? itens : []) }), espera: async () => {} })
  const c = await federal.coletarConvenios({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { hoje: new Date('2026-12-12T12:00:00Z') })
  assert.deepStrictEqual(c.lista.map((x) => x.numero), ['900001'], 'convênio de associação da cidade não é da prefeitura')
  assert.strictEqual(c.lista[0].ministerio, 'outras', 'Direitos Humanos e Cidadania não é Assistência Social')
  assert.strictEqual(federal.ministerioDe({ orgaoSuperior: { descricao: 'MINISTERIO DA CIDADANIA' } }), 'assistencia')
  const l = COMPARAR.convenios_federais({ coletado_em: 1, lista: [], terminando: [] }, c)
  assert.strictEqual(l.length, 1)
  const t = detalhesConvenio(l[0], '12/12/2026')
  for (const r of [/Onde: Maceió \(AL\)/, /Quem recebeu: Municipio de Maceio/, /De onde veio: Governo Federal/, /Para quê: APOIO A PROJETO/, /Vigência até 11\/01\/2027/, /Valor: R\$/]) assert.match(t, r, 'aviso sem o detalhe: ' + t)
  assert.ok(!/Vínculo Direto/i.test(t), 'nome do órgão tem que sair limpo: ' + t)
  assert.ok(!/[\n\t]/.test(t), 'WhatsApp não aceita quebra de linha no campo do modelo')
  const r = federal.resumoMes([{ valor: 10, favorecido: { descricao: 'ASSOCIACAO X' } }, { valor: 5, favorecido: { descricao: 'FUNDO MUNICIPAL DE SAUDE' } }, { valor: 3 }], { tipo: 'municipio', codigo: '2704302' }, [])
  assert.strictEqual(r.proprio.outras, 8, 'repasse a entidade privada não é dinheiro da prefeitura')
})

teste('conferência da coleta: roda sozinha, só cliente de verdade, e acha fonte que falhou, dado de outro e aviso incompleto', async () => {
  // 12/12, dono: "essas coisas tem gerar sozinho... não tem que ter comando nem aqui e nem no Claude"
  const { conferirCliente, montarAviso, ehTeste } = require('./conferencia-coleta')
  const fontes = [{ id: 'convenios_federais', nome: 'Convênios federais' }, { id: 'pni', nome: 'Vacinação (PNI)' }]
  const lugar = { tipo: 'municipio', nome: 'Maceió', uf: 'AL' }
  const conv = (numero, convenente, onde) => ({ numero, convenente, onde, objeto: 'Obra', valor: 1, fim: '2027-01-01' })
  // tudo certo: nenhum problema, nenhum aviso
  const bom = conferirCliente({ nome: 'Prefeitura de Maceió', resumo: { ok: ['convenios_federais'], falhou: [] }, lugar, fontes,
    dados: { convenios_federais: { lista: [conv('1', 'Municipio de Maceio', 'Maceió (AL)'), conv('2', 'Fundo Municipal de Saude de Maceio', 'Maceió (AL)')] },
      transferencias_federais: { favorecidos: [{ nome: 'Municipio de Maceio', valor: 10 }, { nome: 'Fundo Municipal de Saude', valor: 5 }] } },
    avisos: [{ tipo: 'convenio', titulo: 'Convênio 1', numero: '1', onde: 'Maceió (AL)', convenente: 'Municipio de Maceio', objeto: 'Obra', valor_total: 10, fim: '2027-01-01' },
      { tipo: 'transferencia', titulo: 'Dinheiro da União', para: 'Maceió', origem: 'Ministério da Saúde', valor: 5 }] })
  assert.deepStrictEqual(bom, [])
  assert.strictEqual(montarAviso([]), null, 'sem problema, nada de aviso ao dono')
  // problemas
  const p = conferirCliente({ nome: 'Prefeitura de Maceió', resumo: { ok: [], falhou: ['pni: o portal respondeu 404'] }, lugar, fontes,
    dados: { convenios_federais: { lista: [conv('03047/2026', 'Associacao Beneficente X', 'Maceió (AL)'), conv('9', 'Municipio de Arapiraca', 'Arapiraca (AL)')] },
      transferencias_federais: { favorecidos: [{ nome: 'Universidade Federal de Alagoas', valor: 3 }] } },
    avisos: [{ tipo: 'prazo_convenio', titulo: 'Convênio 03047/2026 termina em 30 dias', numero: '03047/2026', convenente: 'Associacao Beneficente X', valor_total: 10 },
      { tipo: 'emenda', titulo: 'Emenda 1', origem: 'Fulano', valor: 5, area_nome: 'Saúde' }] })
  const t = p.join(' | ')
  for (const r of [/Vacinação \(PNI\): não atualizou/, /convênio 03047\/2026 é de Associacao Beneficente X/, /convênio 9 é de Municipio de Arapiraca \(Arapiraca \(AL\)\)/,
    /Universidade Federal de Alagoas/, /saiu sem onde, para quê, a data de fim/, /"Emenda 1" saiu sem para onde/]) assert.match(t, r, 'faltou achar: ' + t)
  // governo: convênio de cidade ou de universidade não é do governo
  const g = conferirCliente({ nome: 'Governo de Alagoas', resumo: { ok: [], falhou: [] }, lugar: { tipo: 'estado', nome: 'Governo do Estado de Alagoas', uf: 'AL' }, fontes,
    dados: { convenios_federais: { lista: [conv('5', 'Estado de Alagoas', 'Estado de Alagoas'), { ...conv('6', 'Municipio de Penedo', 'Penedo (AL)'), cidade: '2706703' }] } } })
  assert.strictEqual(g.length, 1); assert.match(g[0], /convênio 6/)
  // lugar não achado: um aviso só, sem repetir cada fonte
  assert.strictEqual(conferirCliente({ nome: 'X', resumo: { falhou: ['lugar: Não achei a cidade'] }, lugar: null }).length, 1)
  // cliente de teste fica de fora
  assert.ok(ehTeste([{ id: 'robo-teste', teste_robo: true }]) && ehTeste([{ id: 'cliente-teste-prefeitura' }]) && !ehTeste([{ id: 'prefeitura-maceio' }]))
  // aviso ao dono: uma linha só (a Meta não aceita quebra de linha) e dentro do limite do modelo
  const a = montarAviso(Array.from({ length: 30 }, (_, i) => `problema número ${i} com um texto comprido para encher o limite do WhatsApp`))
  assert.ok(a.detalhes.length <= 900 && !/[\n\t]/.test(a.detalhes) && /E mais \d+/.test(a.detalhes), a.detalhes)
  // a coleta das transferências guarda quem recebeu (para a conferência), sem contar entidade privada
  const r = require('./federal').resumoMes([{ valor: 10, favorecido: { descricao: 'ASSOCIACAO X' } }, { valor: 5, favorecido: { descricao: 'FUNDO MUNICIPAL DE SAUDE' } }], { tipo: 'municipio', codigo: '2704302' }, [])
  assert.strictEqual(r.proprio.favorecidos.length, 1, 'associação não entra como quem recebeu')
  assert.match(r.proprio.favorecidos[0].nome, /fundo municipal de sa[uú]de/i)
})

teste('transferências: só o dinheiro do próprio cliente, por lista do que entra (14/12)', async () => {
  // 14/12: a conferência achou em Maceió repasses para a FAPEAL, um hospital de fundação e um centro social
  const federal = require('./federal')
  const f = (nome, valor = 10, extra = {}) => ({ valor, favorecido: { descricao: nome }, ...extra })
  const maceio = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }
  const r = federal.resumoMes([f('FUNDACAO DE AMPARO A PESQUISA DO ESTADO DE ALAGOAS', 394645.72), f('FUND HOSPITAL DA AGRO-IND DO ACUCAR E DO ALCOOL DE ALAGOAS', 195391.8),
    f('CENTRO DE FORMACAO E INCLUSAO SOCIAL INAE', 50000), f('CAMARA MUNICIPAL DE MACEIO'), f('UNIVERSIDADE FEDERAL DE ALAGOAS'), f('CONSORCIO INTERMUNICIPAL DO SUL'),
    f('MUNICIPIO DE MACEIO', 100), f('FUNDO MUNICIPAL DE SAUDE DE MACEIO', 50), f('PREFEITURA MUNICIPAL DE MACEIO', 20), f('SECRETARIA DE EDUCACAO DE MACEIO', 7), f('MACEIO', 3)], maceio, [])
  const nomes = r.proprio.favorecidos.map((x) => federal.daPrefeitura(x.nome, 'Maceió'))
  assert.ok(nomes.length === 5 && nomes.every(Boolean), 'só a prefeitura de Maceió: ' + JSON.stringify(r.proprio.favorecidos))
  assert.strictEqual(r.proprio.outras, 180, 'terceiros não somam no total da prefeitura')
  // Estado: governo fica, prefeituras vão para as cidades, terceiros saem
  const cidades = [{ codigo: '2700300', nome: 'Arapiraca' }]
  const e = federal.resumoMes([f('ESTADO DE ALAGOAS', 100), f('FUNDO ESTADUAL DE SAUDE', 40), f('FUNDO MUNICIPAL DE SAUDE DE ARAPIRACA', 30), f('HOSPITAL REGIONAL PRIVADO DE ARAPIRACA', 9, { municipio: { codigoIBGE: '2700300' } }),
    f('UNIVERSIDADE FEDERAL DE ALAGOAS', 9), f('PREFEITURA MUNICIPAL DE ARAPIRACA', 5, { municipio: { codigoIBGE: '2700300' } })], { tipo: 'estado', codigo: '27', nome: 'Governo do Estado de Alagoas', uf: 'AL' }, cidades)
  assert.strictEqual(e.proprio.outras, 140, 'governo: só estado e fundo estadual')
  assert.strictEqual(e.cidades['2700300'].outras, 35, 'cidade: só a prefeitura de Arapiraca')
  // a conferência usa a mesma régua: nada do que a coleta guarda pode ser marcado como "não é o cliente"
  const { doCliente } = require('./conferencia-coleta')
  for (const x of r.proprio.favorecidos) assert.ok(doCliente(x.nome, maceio), 'conferência e coleta discordam: ' + x.nome)
  for (const n of ['Fundacao de Amparo A Pesquisa do Estado de Alagoas', 'Camara Municipal de Maceio', 'Centro de Formacao e Inclusao Social Inae']) assert.ok(!doCliente(n, maceio), n)
  // mês guardado com a regra antiga é lido de novo (tira do painel o que já tinha entrado)
  assert.strictEqual(federal.VERSAO_TRANSF, 2)
  const src = fs.readFileSync(path.join(__dirname, 'federal.js'), 'utf8')
  assert.match(src, /g\.v === VERSAO_TRANSF/, 'mês guardado sem a versão nova tem que ser relido')
})

/* ---------- Sugestão 24 (dono 14/12): compras e contratos do PNCP, por secretaria, só do cliente */
const MACEIO = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }
const ENTE = '12200135000180'
const FUNDO = '11111111000191'
function pncpFalso({ zerado = false, vazio = false } = {}) {
  const resp = (status, corpo) => ({ status, ok: status >= 200 && status < 300, text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)) })
  const org = (cnpj, razao, esfera = 'M', poder = 'E') => ({ cnpj, razaoSocial: razao, esferaId: esfera, poderId: poder })
  const un = (nome, cod = '2704302') => ({ nomeUnidade: nome, codigoIbge: cod, municipioNome: 'Maceió', ufSigla: 'AL' })
  const compras = [
    { numeroControlePNCP: `${FUNDO}-1-000010/2026`, objetoCompra: 'Merenda escolar', valorTotalEstimado: 900000, modalidadeNome: 'Pregão Eletrônico', dataEncerramentoProposta: '2026-12-20T10:00:00', orgaoEntidade: org(FUNDO, 'FUNDO MUNICIPAL DE EDUCACAO'), unidadeOrgao: un('SECRETARIA MUNICIPAL DE EDUCACAO - SEMED') },
    { numeroControlePNCP: `${FUNDO}-1-000009/2026`, objetoCompra: 'Já fechou', valorTotalEstimado: 1, dataEncerramentoProposta: '2026-12-01T10:00:00', orgaoEntidade: org(FUNDO, 'FUNDO MUNICIPAL DE EDUCACAO'), unidadeOrgao: un('SEMED') },
    { numeroControlePNCP: '22222222000100-1-000001/2026', objetoCompra: 'Café da Câmara', valorTotalEstimado: 5000, dataEncerramentoProposta: '2026-12-22', orgaoEntidade: org('22222222000100', 'CAMARA MUNICIPAL DE MACEIO', 'M', 'L'), unidadeOrgao: un('CAMARA') },
    { numeroControlePNCP: '33333333000100-1-000001/2026', objetoCompra: 'Obra da universidade federal', valorTotalEstimado: 7000, dataEncerramentoProposta: '2026-12-22', orgaoEntidade: org('33333333000100', 'UNIVERSIDADE FEDERAL DE ALAGOAS', 'F'), unidadeOrgao: un('UFAL') },
  ]
  const contrato = (cnpj, seq, valor, unidade, razao, fim, extra = {}) => ({ numeroControlePNCP: `${cnpj}-2-${String(seq).padStart(6, '0')}/2026`, objetoContrato: `Contrato ${seq}`, valorGlobal: zerado ? 0 : valor, valorInicial: zerado ? 0 : valor,
    nomeRazaoSocialFornecedor: 'EMPRESA EXEMPLO LTDA', dataAssinatura: '2026-05-02', dataVigenciaFim: fim, tipoContrato: { nome: 'Contrato' }, orgaoEntidade: org(cnpj, razao), unidadeOrgao: un(unidade), ...extra })
  const pedidos = []
  const f = async (url) => {
    const u = new URL(url)
    pedidos.push(u.pathname + '?' + u.searchParams.toString())
    if (u.pathname.endsWith('/v1/contratacoes/proposta')) {
      if (!u.searchParams.get('codigoModalidadeContratacao')) return resp(400, { message: 'modalidade obrigatória' })
      return u.searchParams.get('codigoModalidadeContratacao') === '6' && !vazio ? resp(200, { data: compras, totalPaginas: 1 }) : resp(204)
    }
    if (u.pathname.endsWith('/v1/contratos')) {
      if (vazio || u.searchParams.get('dataInicial') !== '20261201') return resp(204)
      const cnpj = u.searchParams.get('cnpjOrgao')
      if (cnpj === ENTE) return resp(200, { data: [
        contrato(ENTE, 1, 550000, 'SECRETARIA MUNICIPAL DE INFRAESTRUTURA', 'MUNICIPIO DE MACEIO', '2027-01-20', { numeroRetificacao: 1 }),
        contrato(ENTE, 2, 120000, 'PREFEITURA MUNICIPAL DE MACEIO', 'MUNICIPIO DE MACEIO', '2027-09-01'),
        contrato(ENTE, 1, 500000, 'SECRETARIA MUNICIPAL DE INFRAESTRUTURA', 'MUNICIPIO DE MACEIO', '2027-01-20'),
      ], totalPaginas: 1 })
      if (cnpj === FUNDO) return resp(200, { data: [contrato(FUNDO, 3, 300000, 'SECRETARIA MUNICIPAL DE EDUCACAO - SEMED', 'FUNDO MUNICIPAL DE EDUCACAO', '2027-06-30')], totalPaginas: 1 })
      return resp(204)
    }
    return resp(404, {})
  }
  return { f, pedidos }
}

teste('PNCP: compras e contratos só do cliente, separados por secretaria', async () => {
  const pncp = require('./pncp')
  const { f, pedidos } = pncpFalso()
  pncp._paraTeste({ fetch: f, espera: async () => {} })
  const d = await pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora: Date.parse('2026-12-14T12:00:00Z') })
  // sem modalidade a API pediu uma: procurou por modalidade
  assert.ok(pedidos.some((p) => /codigoModalidadeContratacao=6/.test(p)), 'não procurou por modalidade')
  // compras: a Câmara, a universidade federal e a que já fechou ficam de fora
  assert.deepStrictEqual(d.compras.map((c) => c.objeto), ['Merenda escolar'])
  assert.strictEqual(d.compras[0].area, 'educacao')
  assert.strictEqual(d.compras[0].link, `https://pncp.gov.br/app/editais/${FUNDO}/2026/10`)
  // o fundo achado na compra entra na lista e os contratos dele são lidos
  assert.ok(d.cnpjs.some((o) => o.cnpj === FUNDO && o.esfera === 'M'), 'fundo da compra não entrou')
  assert.ok(!d.cnpjs.some((o) => o.cnpj === '22222222000100' || o.cnpj === '33333333000100'), 'Câmara ou órgão federal entrou')
  // retificação: fica a versão nova (550 mil), não soma as duas
  assert.strictEqual(d.total.quantos, 3)
  assert.strictEqual(d.total.valor, 550000 + 120000 + 300000)
  assert.strictEqual(d.total.vencem_60, 1)
  const inf = Object.values(d.secretarias).find((s) => /Infraestrutura/.test(s.nome))
  assert.ok(inf && inf.area === 'urbanismo' && inf.total === 550000 && inf.vencem_60 === 1, 'Infraestrutura errada')
  assert.strictEqual(inf.contratos[0].link, `https://pncp.gov.br/app/contratos/${ENTE}/2026/1`)
  // unidade genérica ("Prefeitura Municipal") vira o nome do órgão
  assert.ok(Object.values(d.secretarias).some((s) => s.nome === 'Municipio de Maceio' && s.total === 120000), 'unidade genérica não virou o órgão')
  const edu = Object.values(d.secretarias).find((s) => s.area === 'educacao')
  assert.ok(edu && edu.total === 300000, 'SEMED sem o contrato do fundo')
  assert.ok(!d.parcial && !d.pendentes)
  // secretário: só a pasta dele, na tela e na IA
  const r = pncp.recortar(d, 'educacao')
  assert.deepStrictEqual(Object.values(r.secretarias).map((s) => s.area), ['educacao'])
  assert.strictEqual(r.total.valor, 300000); assert.strictEqual(r.compras.length, 1); assert.ok(!r.cnpjs)
  assert.strictEqual(pncp.recortar(d, 'saude').total.valor, 0)
  assert.strictEqual(pncp.recortar(d, null), d)
  // a conferência aceita o que a coleta guardou e acusa órgão de outra esfera ou contrato solto
  const { conferirCliente } = require('./conferencia-coleta')
  const base = { nome: 'Maceió', resumo: { ok: [], falhou: [] }, lugar: MACEIO }
  assert.deepStrictEqual(conferirCliente({ ...base, dados: { compras_pncp: d } }), [])
  const ruim = JSON.parse(JSON.stringify(d))
  ruim.cnpjs.push({ cnpj: '33333333000100', nome: 'Universidade Federal', esfera: 'F' })
  ruim.secretarias.x = { nome: 'X', contratos: [{ id: '44444444000100-2-000001/2026', objeto: 'solto' }] }
  const p = conferirCliente({ ...base, dados: { compras_pncp: ruim } })
  assert.ok(p.some((x) => /não é da Prefeitura/.test(x)) && p.some((x) => /fora da lista/.test(x)), 'conferência não acusou: ' + p.join(' | '))
})

teste('PNCP: formato mudado, volta vazio ou nada achado mantém o último dado bom', async () => {
  const pncp = require('./pncp')
  const agora = Date.parse('2026-12-14T12:00:00Z')
  pncp._paraTeste({ fetch: pncpFalso({ zerado: true }).f, espera: async () => {} })
  await assert.rejects(pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora }), /mudou o formato/)
  pncp._paraTeste({ fetch: pncpFalso({ vazio: true }).f, espera: async () => {} })
  await assert.rejects(pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora, antigo: { total: { quantos: 40 } } }), /voltou vazio/)
  await assert.rejects(pncp.coletarPncp(MACEIO, { cnpjEnte: '', agora }), /Não achei a Prefeitura/)
  // prazo estourado: grava o que tem, marcado parcial, e o CNPJ que faltou vai primeiro na próxima rodada
  pncp._paraTeste({ fetch: pncpFalso().f, espera: async () => {} })
  const d = await pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora, prazoMs: -1 })
  assert.strictEqual(d.parcial, true); assert.deepStrictEqual(d.pendentes, [ENTE])
  // link só no formato do PNCP (nada montado de texto estranho)
  assert.strictEqual(pncp.linkPncp('x/../y', 'contrato'), '')
  assert.strictEqual(pncp.linkPncp(`${ENTE}-2-000123/2026`, 'contrato'), `https://pncp.gov.br/app/contratos/${ENTE}/2026/123`)
})

teste('PNCP: ligado na coleta, no botão e na IA; régua de área igual à da tela', async () => {
  const f = coleta.FONTES.find((x) => x.id === 'compras_pncp')
  assert.ok(f, 'compras_pncp fora da coleta')
  assert.deepStrictEqual(coleta.QUADROS.compras, ['compras_pncp'])
  assert.deepStrictEqual(ia.QUADROS.compras, ['compras_pncp'])
  assert.ok(coleta.LIMITE_MIN.compras_pncp > 0)
  const corpo = (src, nome) => { const i = src.indexOf(`function ${nome}(`); assert.ok(i >= 0, nome); return src.slice(src.indexOf('{', i), src.indexOf('\n}', i)).replace(/\s+/g, ' ') }
  assert.strictEqual(corpo(fs.readFileSync(path.join(__dirname, 'pncp.js'), 'utf8'), 'areaDoOrgao'), corpo(ler('src/telas/DadosTela.tsx'), 'areaDoOrgao'), 'área do secretário diferente entre a tela e a IA de compras')
  const src = fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')
  assert.match(src, /escopoMaisAreas\(u, inst, org, pedido, quadro\)/, 'compras na IA sem a área da tela')
  assert.match(src, /f === 'compras_pncp' \? require\('\.\/pncp'\)\.recortar/, 'IA de compras sem o recorte do secretário')
})

/* ---------- Sugestão 25 (dono escolheu a opção A, 15/12): gasto com educação e merenda */
const COD_MDE = 'MinimoAnualDasReceitasDeImpostosNaManutencaoEDesenvolvimentoDoEnsinoDemonstrativoSimplificado'
const COD_FUNDEB = 'MinimoAnualDoFUNDEBNaRemuneracaoDoMagisterioDemonstrativoSimplificado'
const anexo = (mde, fundeb, valor = 1000000) => [
  { cod_conta: COD_MDE, coluna: '% Aplicado', valor: mde }, { cod_conta: COD_MDE, coluna: '% Mínimo a Aplicar no Exercício', valor: 25 }, { cod_conta: COD_MDE, coluna: 'Valor Apurado Até o Bimestre', valor },
  { cod_conta: COD_FUNDEB, coluna: '% Aplicado', valor: fundeb }, { cod_conta: COD_FUNDEB, coluna: '% Mínimo a Aplicar no Exercício', valor: 70 },
]
const transfComMerenda = () => {
  const fed = require('./federal')
  const meses = ['202612', '202611', '202610', '202609', '202608', '202607', '202606', '202605', '202604', '202603', '202602', '202601']
  const resumos = Object.fromEntries(meses.map((m, i) => [m, { proprio: { acoes: { educacao: {
    'Apoio A Alimentacao Escolar Na Educacao Basica': i === 0 ? 0 : 100000,
    'Apoio Ao Transporte Escolar': 50000,
  } } } }]))
  return { merenda: fed.merendaDosMeses(meses, resumos), ministerios: { educacao: { total: 1700000 } } }
}

teste('Mapa da gestão (17/12): dinheiro da Saúde por bloco do SUS, pelo nome da ação; obra e remédio da atenção primária não viram atenção primária', () => {
  const fed = require('./federal')
  assert.strictEqual(fed.blocoSaudeDe('Piso Da Atenção Primária À Saúde'), 'primaria')
  assert.strictEqual(fed.blocoSaudeDe('Estruturação Da Rede De Serviços De Atenção Primária À Saúde'), 'estruturacao')
  assert.strictEqual(fed.blocoSaudeDe('Promoção Da Assistência Farmacêutica E Insumos Estratégicos Na Atenção Primária Em Saúde'), 'farmacia')
  assert.strictEqual(fed.blocoSaudeDe('Atenção À Saúde Da População Para Procedimentos Em Média E Alta Complexidade'), 'mac')
  assert.strictEqual(fed.blocoSaudeDe('Serviço De Atendimento Móvel De Urgência - Samu 192'), 'mac')
  const r = fed.blocosSaudeDosMeses(['202601', '202602'], { 202601: { proprio: { acoes: { saude: { 'Piso Da Atenção Primária À Saúde': 100, 'Algo Novo': 10 }, educacao: { 'Pnae': 999 } } } }, 202602: { proprio: { acoes: { saude: { 'Vigilância Em Saúde': 90 } } } } })
  assert.strictEqual(r.total, 200, 'só a Saúde entra, somando os meses')
  assert.deepStrictEqual(r.blocos.map((b) => b.id), ['primaria', 'vigilancia', 'outros'])
  assert.deepStrictEqual(r.outros, [{ nome: 'Algo Novo', valor: 10 }], 'o que não se encaixa aparece para o conserto')
  assert.strictEqual(fed.blocosSaudeDosMeses(['202601'], { 202601: { proprio: { acoes: {} } } }), null)
  assert.ok(ler('src/telas/RecursosFederais.tsx').includes('tf.saude_blocos'), 'a tela da Saúde mostra os blocos')
})

teste('Educação e merenda: merenda é só o PNAE, mês a mês, sem consulta nova', async () => {
  const fed = require('./federal')
  assert.ok(fed.ehMerenda('Apoio À Alimentação Escolar Na Educação Básica') && fed.ehMerenda('PNAE - Programa Nacional'))
  assert.ok(!fed.ehMerenda('Apoio ao Transporte Escolar') && !fed.ehMerenda('Dinheiro Direto na Escola'))
  const m = transfComMerenda().merenda
  assert.strictEqual(m.total, 1100000, 'transporte entrou na merenda ou faltou mês')
  assert.strictEqual(m.meses, 12); assert.strictEqual(m.serie[0].mes, '202601'); assert.strictEqual(m.ultimo.mes, '202611')
  assert.strictEqual(fed.merendaDosMeses(['202601'], { 202601: { proprio: { acoes: { educacao: { 'Apoio Ao Transporte Escolar': 5 } } } } }), null)
})

teste('Educação e merenda: mínimos da lei por ano, ano em curso e conta por aluno', async () => {
  const eg = require('./educacao-gasto')
  const pedidos = []
  const siconfi = async (c) => { pedidos.push(c); const a = Number(/an_exercicio=(\d+)/.exec(c)[1]); return anexo(24 + (a - 2022), 72, 9000000 + a) }
  const ultimo = { ano: 2026, periodo: 5, simplificado: anexo(21.5, 68) }
  const inep = { cidade: { matriculas: 50000 }, anos: { matriculas: 2025 }, rede: 'municipal' }
  const d = await eg.coletarEducacaoGasto(MACEIO, { siconfi, ultimo, inep, transf: transfComMerenda() })
  assert.deepStrictEqual(d.educacao.anos.map((l) => l.ano), [2022, 2023, 2024, 2025])
  assert.ok(pedidos.every((p) => /nr_periodo=6/.test(p) && /co_esfera=M/.test(p) && /id_ente=2704302/.test(p) && /RREO-Anexo%2014/.test(p)), 'pediu o relatório errado')
  assert.strictEqual(d.educacao.anos[0].mde.aplicado, 24); assert.strictEqual(d.educacao.anos[0].mde.minimo, 25)
  assert.strictEqual(d.educacao.atual.periodo_rotulo, '2026 até o 5º bimestre'); assert.strictEqual(d.educacao.atual.fundeb.aplicado, 68)
  assert.strictEqual(d.valor, 21.5, 'o número do quadro tem de ser o relatório mais novo')
  assert.deepStrictEqual(eg.abaixoDoMinimo(d), ['mde', 'fundeb'])
  assert.strictEqual(d.educacao.por_aluno.valor, Math.round((9000000 + 2025) / 50000)); assert.strictEqual(d.educacao.por_aluno.ano, 2025)
  assert.strictEqual(d.merenda.total, 1100000); assert.strictEqual(d.merenda.por_aluno_dia, Math.round((1100000 / 50000 / 200) * 100) / 100)
  // ano fechado: usa o próprio relatório do 6º bimestre, sem pedir de novo
  pedidos.length = 0
  const f = await eg.coletarEducacaoGasto(MACEIO, { siconfi, ultimo: { ano: 2025, periodo: 6, simplificado: anexo(26, 75) }, inep, transf: null })
  assert.ok(!f.educacao.atual && f.educacao.anos.at(-1).mde.aplicado === 26 && pedidos.length === 3 && !f.merenda)
  // Censo Escolar velho demais: sem conta por aluno (nada de número inventado)
  const v = await eg.coletarEducacaoGasto(MACEIO, { siconfi, ultimo, inep: { cidade: { matriculas: 50000 }, anos: { matriculas: 2019 } }, transf: null })
  assert.strictEqual(v.educacao.por_aluno, null)
  // estado: esfera E
  pedidos.length = 0
  await eg.coletarEducacaoGasto({ tipo: 'estado', codigo: '27', nome: 'Alagoas' }, { siconfi, ultimo, inep: null, transf: null })
  assert.ok(pedidos.length && pedidos.every((p) => /co_esfera=E/.test(p) && /id_ente=27/.test(p)))
  // agricultura familiar não é inventada: o FNDE não publica por cidade num formato legível
  assert.ok(!/agricultura|familiar/i.test(JSON.stringify(d)), 'apareceu agricultura familiar sem fonte')
})

teste('Educação e merenda: formato mudado ou nada achado mantém o último dado bom', async () => {
  const eg = require('./educacao-gasto')
  const ultimo = { ano: 2026, periodo: 5, simplificado: anexo(2150, 68) }
  await assert.rejects(eg.coletarEducacaoGasto(MACEIO, { siconfi: async () => [], ultimo, inep: null, transf: null }), /mudou o formato/)
  await assert.rejects(eg.coletarEducacaoGasto(MACEIO, { siconfi: async () => [], ultimo: null, inep: null, transf: null }), /Nem o Tesouro/)
  const t = transfComMerenda(); t.merenda.serie[3].valor = -1
  await assert.rejects(eg.coletarEducacaoGasto(MACEIO, { siconfi: async () => [], ultimo: null, inep: null, transf: t }), /negativo ou vazio/)
  // a conferência aceita o dado certo e acusa percentual fora de 0 a 100 ou merenda maior que toda a Educação
  const { conferirCliente } = require('./conferencia-coleta')
  const siconfi = async () => anexo(25.5, 72)
  const d = await eg.coletarEducacaoGasto(MACEIO, { siconfi, ultimo: { ano: 2026, periodo: 5, simplificado: anexo(21.5, 68) }, inep: null, transf: transfComMerenda() })
  const base = { nome: 'Maceió', resumo: { ok: [], falhou: [] }, lugar: MACEIO }
  const tf = transfComMerenda()
  assert.deepStrictEqual(conferirCliente({ ...base, dados: { educacao_gasto: d, transferencias_federais: tf } }), [])
  const ruim = JSON.parse(JSON.stringify(d)); ruim.educacao.anos[1].mde.aplicado = 250; ruim.merenda.total = 9e9
  const p = conferirCliente({ ...base, dados: { educacao_gasto: ruim, transferencias_federais: tf } })
  assert.ok(p.some((x) => /fora de 0 a 100/.test(x)) && p.some((x) => /passou de todo o dinheiro/.test(x)), 'conferência não acusou: ' + p.join(' | '))
})

teste('Educação e merenda: ligado na coleta depois das transferências, no botão e na IA', async () => {
  const ids = coleta.FONTES.map((x) => x.id)
  assert.ok(ids.includes('educacao_gasto'), 'educacao_gasto fora da coleta')
  assert.strictEqual(coleta.DEPOIS.educacao_gasto, 'transferencias_federais')
  assert.ok(ids.indexOf('transferencias_federais') >= 0 && ids.indexOf('transferencias_federais') < ids.indexOf('educacao_gasto'), 'educacao_gasto antes das transferências: a merenda nunca chegaria')
  assert.deepStrictEqual(coleta.QUADROS.educmerenda, ['educacao_gasto'])
  assert.deepStrictEqual(ia.QUADROS.educmerenda, ['educacao_gasto'])
  assert.ok(coleta.LIMITE_MIN.educacao_gasto > 0)
  // lê o dado guardado mesmo com erro de uma tentativa depois (o último dado bom continua valendo)
  dados.instituicoes_extensoes = { t: { indicadores: { educacao_inep: { cidade: { matriculas: 10 }, anos: { matriculas: 2025 }, erro: 'x' }, transferencias_federais: { ...transfComMerenda(), erro: 'falhou hoje' } } } }
  const f = coleta.FONTES.find((x) => x.id === 'educacao_gasto')
  const r = await f.coletar(MACEIO, { base: 'instituicoes_extensoes/t/indicadores', db: () => ({ ref }), grupo: [], antigo: null, limiteMs: 1 })
  assert.strictEqual(r.merenda.total, 1100000); assert.strictEqual(r.merenda.matriculas, 10)
  delete dados.instituicoes_extensoes
})


/* ---------- Sugestão 26 (15/12): emprego formal do Novo Caged (microdados do Ministério do Trabalho) */
const caged = require('./caged')
const CAB = '﻿competênciamov;região;uf;município;seção;subclasse;saldomovimentação;salário'
const linhaC = (comp, uf, mun, secao, mov, sal = '1500,00') => `${comp};2;${uf};${mun};${secao};0;${mov};${sal}`
async function* deTexto(linhas) { for (const l of linhas) yield l }

teste('Emprego formal: conta contratados, desligados, setores e salário por cidade e estado', async () => {
  const mov = [CAB,
    linhaC('202510', '27', '270430', 'G', '1', '2.100,50'), linhaC('202510', '27', '270430', 'G', '-1'), linhaC('202510', '27', '270430', 'F', '1'),
    linhaC('202510', '27', '270430', 'Q', '1', '0'), linhaC('202510', '27', '270430', 'C', '1', '999999'), linhaC('202510', '27', '270030', 'A', '1'),
    linhaC('202401', '27', '270430', 'G', '1'), linhaC('202510', '27', '270430', 'G', 'x'), '']
  const { soma, linhas } = await caged.contarTexto(deTexto(mov), 1, '202409')
  assert.strictEqual(linhas, 8)
  const m = caged.doLugar(soma, 'm:270430')['202510']
  assert.strictEqual(m.a, 4, 'contratados de Maceió'); assert.strictEqual(m.d, 1, 'desligados de Maceió')
  assert.deepStrictEqual(m.s.comercio, [1, 1]); assert.deepStrictEqual(m.s.construcao, [1, 0]); assert.deepStrictEqual(m.s.servicos, [1, 0]); assert.deepStrictEqual(m.s.industria, [1, 0])
  assert.strictEqual(m.sn, 2, 'salário zero e salário absurdo não entram na média'); assert.strictEqual(m.ss, 3600.5)
  assert.ok(!caged.doLugar(soma, 'm:270430')['202401'], 'mês antes da janela entrou')
  const uf = caged.doLugar(soma, 'uf:27')['202510']
  assert.strictEqual(uf.a, 5); assert.deepStrictEqual(uf.s.agro, [1, 0])
  // cancelados (EXC) entram com sinal trocado e não mexem no salário
  await caged.contarTexto(deTexto([CAB, linhaC('202510', '27', '270430', 'G', '1')]), -1, '202409', soma)
  const m2 = caged.doLugar(soma, 'm:270430')['202510']
  assert.strictEqual(m2.a, 3); assert.deepStrictEqual(m2.s.comercio, [0, 1]); assert.strictEqual(m2.sn, 2)
  assert.strictEqual(caged.chaveDe(MACEIO), 'm:270430')
  assert.strictEqual(caged.chaveDe({ tipo: 'estado', codigo: '27', uf: 'AL' }), 'uf:27')
  assert.deepStrictEqual(['A', 'B', 'E', 'F', 'G', 'H', 'U', 'Z'].map(caged.setorDaSecao), ['agro', 'industria', 'industria', 'construcao', 'comercio', 'servicos', 'servicos', null])
})

teste('Emprego formal: formato mudado ou arquivo vazio dá erro claro (o último dado bom continua)', async () => {
  await assert.rejects(() => caged.contarTexto(deTexto(['competênciamov;uf;município;seção;salário', linhaC('202510', '27', '270430', 'G', '1')])), /mudou o formato do Novo Caged/)
  await assert.rejects(() => caged.contarTexto(deTexto(['', ''])), /veio vazio/)
  const fonte = fs.readFileSync(path.join(__dirname, 'caged.js'), 'utf8')
  assert.ok(/MIN_LINHAS_MOV = 1e6/.test(fonte) && /linhas < MIN_LINHAS_MOV/.test(fonte), 'arquivo incompleto passaria como mês bom')
  assert.ok(/tipo !== 'MOV' && x\.codigo === 78/.test(fonte), 'falha de download do arquivo de cancelados seria ignorada')
  assert.ok(/codigo\) throw/.test(fonte), 'arquivo quebrado no 7z passaria')
})

teste('Emprego formal: soma as publicações (fora do prazo entra no mês certo) e o acumulado do ano', async () => {
  const g = {
    202508: { meses: { 202508: { a: 100, d: 80, ss: 3000, sn: 2, s: { comercio: [60, 50] } } } },
    202509: { meses: { 202509: { a: 90, d: 100, ss: 0, sn: 0, s: {} }, 202508: { a: 5, d: 1, ss: 0, sn: 0, s: { comercio: [5, 1] } } } },
    202510: { meses: { 202510: { a: 50, d: 40, ss: 1000, sn: 1, s: {} } } },
  }
  const r = caged.montar(g)
  assert.strictEqual(r.mes_mais_novo, '2025-10')
  assert.deepStrictEqual(r.meses.map((m) => [m.comp, m.adm, m.des, m.saldo]), [['2025-08', 105, 81, 24], ['2025-09', 90, 100, -10], ['2025-10', 50, 40, 10]])
  assert.strictEqual(r.meses[0].salario, 1500); assert.strictEqual(r.meses[1].salario, null)
  assert.deepStrictEqual(r.meses[0].setores.comercio, { adm: 65, des: 51, saldo: 14 })
  assert.deepStrictEqual(r.ano, { ano: 2025, meses: 3, adm: 245, des: 221, saldo: 24 })
  assert.strictEqual(caged.montar({}), null)
  assert.strictEqual(caged.mesAntes('202601', 2), '202511')
})

teste('Emprego formal: lê só o que falta, apaga mês velho, respeita o tempo e baixa uma vez para todos', async () => {
  const pubs = ['202510', '202509', '202508', '202507', '202506', '202505', '202504', '202503', '202502', '202501', '202412', '202411', '202410', '202409']
  const vistos = [], gravados = {}, apagados = []
  const contar = async (p) => { vistos.push(p); const { soma } = await caged.contarTexto(deTexto([CAB, linhaC(p, '27', '270430', 'G', '1')])); return soma }
  const r = await caged.coletarCaged(MACEIO, { guardadas: { 202509: { meses: { 202509: { a: 7, d: 0, ss: 0, sn: 0, s: {} } } }, 202301: { meses: {} } },
    listar: async () => pubs, contar, gravar: async (p, v) => { gravados[p] = v }, apagar: async (p) => apagados.push(p), limiteMs: 60e3 })
  assert.deepStrictEqual(apagados, ['202301'], 'mês fora da janela ficou no banco')
  assert.ok(!vistos.includes('202509'), 'baixou de novo mês já guardado'); assert.ok(!vistos.includes('202409'), 'leu mês fora da janela de 13')
  assert.strictEqual(vistos[0], '202510', 'o mês mais novo vem primeiro')
  assert.strictEqual(gravados['202510'].meses['202510'].a, 1)
  assert.strictEqual(r.meses.length, 12); assert.strictEqual(r.mes_mais_novo, '2025-10'); assert.strictEqual(r.faltam_ler, 0)
  // outra instituição na mesma coleta usa a mesma contagem (não baixa de novo)
  const antes = vistos.length
  await caged.coletarCaged({ tipo: 'estado', codigo: '27', uf: 'AL' }, { listar: async () => pubs, contar, limiteMs: 60e3 })
  assert.deepStrictEqual(vistos.slice(antes), ['202509'], 'baixou de novo para o segundo cliente (só o mês que ele não tinha pode baixar)')
  // sem tempo: lê só o mais novo agora e avisa que o resto chega depois
  const lento = await caged.coletarCaged(MACEIO, { listar: async () => ['209912', '209911', '209910'], limiteMs: 1,
    contar: async (p) => { await new Promise((ok) => setTimeout(ok, 5)); const { soma } = await caged.contarTexto(deTexto([CAB, linhaC(p, '27', '270430', 'G', '1')])); return soma } })
  assert.strictEqual(lento.publicacoes_lidas, 1); assert.strictEqual(lento.faltam_ler, 2); assert.ok(/Ainda faltam 2/.test(lento.aviso))
  // nada lido: erro (a coleta mantém o último dado bom)
  await assert.rejects(() => caged.coletarCaged(MACEIO, { listar: async () => ['209801'], contar: async () => { throw new Error('FTP fora do ar') } }), /FTP fora do ar/)
})

teste('Emprego formal: ligado na coleta só diária, no quadro da tela, na IA e na conferência', async () => {
  const f = coleta.FONTES.find((x) => x.id === 'emprego_caged')
  assert.ok(f, 'emprego_caged fora da coleta')
  assert.ok(coleta.SO_COLETA_DIARIA.includes('emprego_caged'), 'o botão Atualizar agora baixaria o Novo Caged inteiro')
  assert.ok(coleta.LIMITE_MIN.emprego_caged >= 30)
  assert.deepStrictEqual(coleta.QUADROS.emprego, ['emprego_caged']); assert.deepStrictEqual(ia.QUADROS.emprego, ['emprego_caged'])
  assert.ok(fs.readFileSync(path.join(__dirname, 'coleta-sp.sh'), 'utf8').includes('p7zip-full'), 'a coleta de São Paulo ficaria sem o 7z')
  const { conferirCliente } = require('./conferencia-coleta')
  const lugar = { tipo: 'municipio', nome: 'Maceió', uf: 'AL' }
  const mes = (comp, adm, des, saldo, setorAdm) => ({ comp, adm, des, saldo, setores: { comercio: { adm: setorAdm, des: 0, saldo: setorAdm } } })
  assert.deepStrictEqual(conferirCliente({ nome: 'Prefeitura de Maceió', resumo: { ok: [], falhou: [] }, lugar, dados: { emprego_caged: { meses: [mes('2025-10', 10, 4, 6, 3)] } } }), [])
  const ruim = conferirCliente({ nome: 'Prefeitura de Maceió', resumo: { ok: [], falhou: [] }, lugar, dados: { emprego_caged: { meses: [mes('2025-09', 10, 4, 5, 3), mes('2025-10', 10, 4, 6, 11)] } } })
  assert.strictEqual(ruim.length, 1); assert.ok(/Emprego formal.*2025-09, 2025-10/.test(ruim[0]), ruim[0])
})

const sinesp = require('./sinesp')
// linha da planilha do Sinesp já com o nome das colunas (o que linhasDaPlanilha entrega)
const linhaS = (uf, municipio, evento, mes, v, extra = {}) => ({ uf, municipio, evento, data_referencia: String(Math.round((Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, 1) - Date.UTC(1899, 11, 30)) / 864e5)), total_vitima: String(v), abrangencia: 'Estadual', ...extra })
// enche a planilha até o mínimo de linhas com linhas que não contam (evento fora da lista)
async function* planilha(linhas, encher = 100000) { for (const l of linhas) yield l; for (let k = 0; k < encher; k++) yield { uf: 'SP', municipio: 'SÃO PAULO', evento: 'Outro evento', data_referencia: '46023', abrangencia: 'Estadual' } }

teste('Segurança pública: lê a linha da planilha (texto embutido, compartilhado e sinais do XML) e a data do Excel', async () => {
  const row = '<row r="7"><c r="A7" t="inlineStr"><is><t>AL</t></is></c><c r="B7" t="inlineStr"><is><t>OLHO D&apos;ÁGUA DAS FLORES</t></is></c><c r="C7" t="s"><v>1</v></c><c r="D7" s="1" t="n"><v>46266</v></c><c r="K7" t="n"><v>3</v></c><c r="L7"/></row>'
  assert.deepStrictEqual(sinesp.lerLinha(row, ['x', 'Homicídio doloso']), { A: 'AL', B: "OLHO D'ÁGUA DAS FLORES", C: 'Homicídio doloso', D: '46266', K: '3' })
  assert.strictEqual(sinesp.mesDoExcel('46023'), '2026-01'); assert.strictEqual(sinesp.mesDoExcel('46296'), '2026-10'); assert.strictEqual(sinesp.mesDoExcel('abc'), null)
  assert.strictEqual(sinesp.chaveNome("Olho d'Água das Flores"), sinesp.chaveNome("OLHO D'ÁGUA DAS FLORES"))
  assert.strictEqual(sinesp.tituloCidade('SÃO MIGUEL DOS CAMPOS'), 'São Miguel dos Campos'); assert.strictEqual(sinesp.tituloCidade("OLHO D'ÁGUA DAS FLORES"), "Olho d'Água das Flores")
  assert.deepStrictEqual(sinesp.mesesEntre('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02'])
})

teste('Segurança pública: conta só as polícias do estado, soma as mortes violentas e separa a cidade do estado', async () => {
  const c = await sinesp.contarLinhas(planilha([
    linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2026-10', 5), linhaS('AL', 'MACEIÓ', 'Feminicídio', '2026-10', 1),
    linhaS('AL', 'MACEIÓ', 'Tentativa de homicídio', '2026-10', 2), linhaS('AL', 'MACEIÓ', 'Tentativa de homicídio', '2026-10', 3),
    linhaS('AL', 'ARAPIRACA', 'Roubo seguido de morte (latrocínio)', '2026-09', 1),
    linhaS('AL', 'NÃO INFORMADO', 'Arma de Fogo Apreendida', '2026-10', '', { total: '40' }), linhaS('AL', 'NÃO INFORMADO', 'Estupro de vulnerável', '2026-10', 7),
    linhaS('AL', 'MACEIÓ', 'Mandado de prisão cumprido', '2026-10', '', { total: '12' }),
    linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2026-10', 9, { abrangencia: 'Polícia Federal' }),
    linhaS('PE', 'RECIFE', 'Homicídio doloso', '2026-10', 30),
  ]))
  const al = c.lugares.get('AL|*').ind, mcz = c.lugares.get('AL|MACEIO').ind
  assert.deepStrictEqual(mcz.cvli, { '2026-10': 6 }, 'mortes violentas = homicídio + feminicídio (+ latrocínio + lesão)')
  assert.deepStrictEqual(mcz.tent_hom, { '2026-10': 5 }, 'duas linhas do mesmo mês têm que somar')
  assert.deepStrictEqual(mcz.mandados, { '2026-10': 12 }, 'mandado usa a coluna total')
  assert.deepStrictEqual(al.cvli, { '2026-10': 6, '2026-09': 1 }); assert.deepStrictEqual(al.armas, { '2026-10': 40 }); assert.deepStrictEqual(al.estupro, { '2026-10': 7 })
  assert.ok(!c.lugares.has('AL|NAOINFORMADO'), '"NÃO INFORMADO" virou cidade')
  assert.strictEqual(al.homicidio['2026-10'], 5, 'Polícia Federal entrou como polícia do estado')
  assert.deepStrictEqual(c.lugares.get('PE|*').ind.cvli, { '2026-10': 30 })
  assert.ok(c.meses.AL.includes('2026-10') && c.meses.AL.includes('2026-09'))
})

teste('Segurança pública: formato mudado, planilha curta ou arquivo que não é planilha dá erro claro (o último dado bom continua)', async () => {
  await assert.rejects(() => sinesp.contarLinhas(planilha([{ uf: 'AL', evento: 'Homicídio doloso', data_referencia: '46023', abrangencia: 'Estadual' }])), /mudou o formato da base do Sinesp \(sem a coluna municipio\)/)
  await assert.rejects(() => sinesp.contarLinhas(planilha([linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2026-10', 5)], 10)), /veio incompleta/)
  await assert.rejects(() => sinesp.linhasDaPlanilha(Buffer.from('<html>página de login</html>')).next(), /não veio como planilha/)
  const fonte = fs.readFileSync(path.join(__dirname, 'sinesp.js'), 'utf8')
  assert.ok(/r\.abrangencia !== 'Estadual'/.test(fonte), 'Polícia Federal e PRF entrariam como polícias do estado')
  assert.ok(/buf\.length < MIN_BYTES \|\| buf\.readUInt32LE\(0\) !== 0x04034b50/.test(fonte), 'página de erro do site passaria como planilha')
})

teste('Segurança pública: cada cliente pega só o dele, o ano novo sem planilha passa para o anterior e baixa uma vez para todos', async () => {
  sinesp.esquecerContas()
  const anos = { 2026: [
    linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2026-01', 10), linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2026-02', 8),
    linhaS('AL', 'RIO LARGO', 'Homicídio doloso', '2026-02', 2), linhaS('AL', 'NÃO INFORMADO', 'Roubo de veículo', '2026-02', '', { total: '30' }),
    linhaS('AL', 'MACEIÓ', 'Feminicídio', '2026-02', 0), linhaS('PE', 'RECIFE', 'Homicídio doloso', '2026-03', 50),
  ], 2025: [
    linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2025-01', 12), linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2025-02', 9), linhaS('AL', 'MACEIÓ', 'Homicídio doloso', '2025-12', 4),
    linhaS('AL', 'RIO LARGO', 'Homicídio doloso', '2025-02', 5), linhaS('AL', 'NÃO INFORMADO', 'Roubo de veículo', '2025-01', '', { total: '20' }),
  ] }
  const baixados = []
  const baixar = async (ano) => { baixados.push(ano); if (!anos[ano]) { const x = new Error('sem'); x.naoTem = true; throw x } return ano }
  const op = { baixar, ler: (ano) => planilha(anos[ano]), anos: async () => [2027, 2026, 2025, 2024] }
  const m = await sinesp.coletarSinesp(MACEIO, op)
  assert.strictEqual(m.escopo, 'municipio'); assert.strictEqual(m.mes_mais_novo, '2026-02', 'o mês mais novo é o do estado (PE já mandou março)')
  assert.strictEqual(m.meses[0], '2025-01'); assert.strictEqual(m.meses.length, 14)
  assert.deepStrictEqual(m.ind.cvli.slice(-2), [10, 8]); assert.strictEqual(m.ind.cvli[1], 9); assert.strictEqual(m.ind.cvli[11], 4)
  assert.ok(!('roubo_veic' in m.ind) && !m.cidades, 'Prefeitura recebeu dado do estado inteiro ou de outras cidades')
  assert.deepStrictEqual(m.resumo, { ano: 2026, de: '2026-01', ate: '2026-02', ind: Object.fromEntries(Object.entries(m.resumo.ind)) })
  assert.deepStrictEqual(m.resumo.ind.cvli, [18, 21], 'jan e fev de 2026 contra jan e fev de 2025')
  const e = await sinesp.coletarSinesp({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, op)
  assert.deepStrictEqual(e.resumo.ind.cvli, [20, 26]); assert.deepStrictEqual(e.resumo.ind.roubo_veic, [30, 20])
  assert.deepStrictEqual(e.cidades.map((c) => [c.nome, c.cvli]), [['Maceió', [18, 21]], ['Rio Largo', [2, 5]]])
  assert.ok(!e.cidades.some((c) => /Recife/.test(c.nome)), 'cidade de outro estado entrou')
  assert.deepStrictEqual(baixados, [2027, 2026, 2025], 'baixou de novo para o segundo cliente, ou não passou do ano sem planilha')
  await assert.rejects(() => sinesp.coletarSinesp({ tipo: 'municipio', nome: 'Cidade Que Não Existe', uf: 'AL' }, op), /Não achei Cidade Que Não Existe/)
  sinesp.esquecerContas()
  await assert.rejects(() => sinesp.coletarSinesp(MACEIO, { ...op, baixar: async () => { throw new Error('gov.br fora do ar') } }), /gov\.br fora do ar/)
  sinesp.esquecerContas()
})

teste('Segurança pública: ligado na coleta só diária, no quadro da tela, na IA e na conferência', async () => {
  const f = coleta.FONTES.find((x) => x.id === 'seguranca_sinesp')
  assert.ok(f, 'seguranca_sinesp fora da coleta')
  assert.ok(coleta.SO_COLETA_DIARIA.includes('seguranca_sinesp'), 'o botão Atualizar agora baixaria as planilhas do Sinesp')
  assert.ok(coleta.LIMITE_MIN.seguranca_sinesp >= 10)
  assert.deepStrictEqual(coleta.QUADROS.seguranca, ['seguranca_sinesp']); assert.deepStrictEqual(ia.QUADROS.seguranca, ['seguranca_sinesp'])
  assert.ok(/AREA_QUADRO\.seguranca = 'seguranca-publica'/.test(fs.readFileSync(path.join(__dirname, 'ia.js'), 'utf8')), 'o secretário de outra pasta receberia a análise da Segurança')
  const { conferirCliente } = require('./conferencia-coleta')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }
  const bom = { meses: ['2026-01', '2026-02'], ind: { cvli: [3, 2], homicidio: [2, 2], feminicidio: [1, 0], latrocinio: [0, 0], lesao: [0, 0] }, resumo: { ind: { cvli: [5, 4] } }, cidades: [{ nome: 'Maceió', cvli: [4, 3] }] }
  const conf = (sg) => conferirCliente({ nome: 'Governo de Alagoas', resumo: { ok: [], falhou: [] }, lugar, dados: { seguranca_sinesp: sg } })
  assert.deepStrictEqual(conf(bom), [])
  const naoFecha = conf({ ...bom, ind: { ...bom.ind, cvli: [3, 9] } })
  assert.ok(naoFecha.length === 1 && /Segurança pública: mortes violentas não fecham.*2026-02/.test(naoFecha[0]), naoFecha.join(' | '))
  const torto = conf({ ...bom, ind: { ...bom.ind, armas: [1, -2] } })
  assert.ok(torto.length === 1 && /negativos ou fora do tamanho em armas/.test(torto[0]), torto.join(' | '))
  const cidades = conf({ ...bom, cidades: [{ nome: 'Maceió', cvli: [4, 3] }, { nome: 'Arapiraca', cvli: [3, 0] }] })
  assert.ok(cidades.length === 1 && /as cidades somam 7 mortes violentas, mais que o estado inteiro \(5\)/.test(cidades[0]), cidades.join(' | '))
})


teste('fonte que cai: segunda chance na mesma rodada, conta as coletas seguidas e só avisa o dono na 3ª (dono 15/12)', async () => {
  const lugarPronto = { tipo: 'municipio', nome: 'Teste', uf: 'AL', codigo: '2704302' }
  const rodar = (fontes, so) => coleta.coletarInstituicao('t3', [], Date.now(), so || null, { fontes, lugarPronto, log: () => undefined })
  // conexão caiu uma vez: a segunda chance pega e não fica erro
  let vezes = 0
  const instavel = { id: 'emendas', nome: 'Emendas', coletar: async () => { if (vezes++ === 0) throw new Error('conexão caiu'); return { valor: 5 } } }
  dados.instituicoes_extensoes = { t3: { indicadores: {} } }
  let r = await rodar([instavel])
  assert.ok(r.ok.includes('emendas') && !r.falhou.length && vezes === 2, 'segunda chance não rodou: ' + JSON.stringify(r))
  // site fora do ar sempre: o dado bom fica, a conta sobe a cada coleta inteira
  const fora = { id: 'compras_pncp', nome: 'Compras e contratos', coletar: async () => { throw new Error('PNCP fora do ar (503)') } }
  dados.instituicoes_extensoes.t3.indicadores.compras_pncp = { valor: 7, coletado_em: Date.UTC(2026, 11, 12, 9) }
  for (let i = 1; i <= 3; i++) {
    r = await rodar([fora])
    assert.strictEqual(dados.instituicoes_extensoes.t3.indicadores.compras_pncp.falhas_seguidas, i)
    assert.strictEqual(r.seguidas.compras_pncp.n, i)
  }
  assert.strictEqual(dados.instituicoes_extensoes.t3.indicadores.compras_pncp.valor, 7, 'falha apagou o dado bom')
  // "Atualizar agora" (só algumas fontes) não conta como coleta seguida
  await rodar([fora], ['compras_pncp'])
  assert.strictEqual(dados.instituicoes_extensoes.t3.indicadores.compras_pncp.falhas_seguidas, 3)
  // voltou: a conta zera
  await rodar([{ id: 'compras_pncp', nome: 'Compras e contratos', coletar: async () => ({ valor: 8 }) }])
  const volta = dados.instituicoes_extensoes.t3.indicadores.compras_pncp
  assert.ok(volta.valor === 8 && !volta.erro && !volta.falhas_seguidas, 'dado bom tem que zerar a conta: ' + JSON.stringify(volta))
  // limite de tempo não ganha segunda chance (a coleta não pode passar da hora)
  assert.match(ler('functions/coleta.js'), /!\/demorou mais de(\|de memória)?\/\.test\(erro\)/)

  // conferência: 1ª e 2ª falha ficam quietas; 3ª avisa com fonte, desde quando, hora, motivo e data do último dado bom
  const { conferirCliente, avisarAgora } = require('./conferencia-coleta')
  const fontes = [{ id: 'compras_pncp', nome: 'Compras e contratos' }]
  const conf = (n) => conferirCliente({ nome: 'Prefeitura de Maceió', resumo: { ok: [], falhou: ['compras_pncp: PNCP fora do ar (503)'],
    seguidas: { compras_pncp: { n, desde: Date.UTC(2026, 11, 13, 9, 2), agora: Date.UTC(2026, 11, 15, 9, 5), ultimo_bom: Date.UTC(2026, 11, 12, 9) } } }, lugar: null, fontes })
  assert.deepStrictEqual(conf(1), []); assert.deepStrictEqual(conf(2), [])
  const t = conf(3).join(' | ')
  assert.match(t, /Compras e contratos: falhou 3 coletas seguidas \(desde 13\/12, 06:02; última tentativa 15\/12, 06:05\)\. Motivo: PNCP fora do ar \(503\)\. O quadro continua com o dado de 12\/12\/2026/, t)
  assert.deepStrictEqual(conf(4), [], 'não pode avisar todo dia depois da 3ª')
  assert.ok(avisarAgora(10) && avisarAgora(17) && !avisarAgora(11), 'lembrete a cada 7 coletas se continuar caída')
  // o quadro mostra o dado anterior com a data (tela)
  assert.match(ler('src/telas/Desatualizado.tsx'), /Mostrando o último dado bom, de/)
  for (const tela of ['DadosTela', 'RecursosFederais', 'ComprasContratos', 'EducacaoMerenda', 'EmpregoFormal', 'SegurancaPublica', 'RaioxSaude', 'DadosPublicos'])
    assert.match(ler(`src/telas/${tela}.tsx`), /<Desatualizado d=|<Desatualizado \/>|Desatualizado d=\{d\}/, `${tela} sem o aviso de dado anterior`)
})


teste('fontes de arquivo grande rodam no máximo 2 de cada vez, somando as instituições (dono 20/12)', async () => {
  // 20/12: ~30 fontes ao mesmo tempo encheram os 4 GiB em 2 minutos (registro de memória do PR 296)
  assert.ok(coleta.PESADAS_JUNTAS <= 2, 'no máximo 2 fontes pesadas juntas')
  const ids = coleta.FONTES.map((f) => f.id)
  for (const id of coleta.PESADAS) assert.ok(ids.includes(id), `PESADAS tem ${id}, que não é fonte`)
  for (const id of ['pni', 'sisvan', 'educacao_inep', 'seguranca_sinesp', 'emprego_caged', 'cadunico', 'cnes', 'boletins_sesau'])
    assert.ok(coleta.PESADAS.includes(id), `${id} baixa arquivo grande e tem que esperar a vez`)
  let agora = 0, pico = 0, leves = 0, picoLeves = 0
  const pesada = (id) => ({ id, nome: id, coletar: async () => { agora++; pico = Math.max(pico, agora); await new Promise((ok) => setTimeout(ok, 30)); agora--; return { valor: 1 } } })
  const leve = (id) => ({ id, nome: id, coletar: async () => { leves++; picoLeves = Math.max(picoLeves, leves); await new Promise((ok) => setTimeout(ok, 30)); leves--; return { valor: 1 } } })
  const fontes = [pesada('pni'), pesada('sisvan'), pesada('cadunico'), pesada('cnes'), leve('alfabetizacao'), leve('siconfi'), leve('cauc')]
  const lugarPronto = { tipo: 'municipio', nome: 'Teste', uf: 'AL', codigo: '2704302' }
  const rs = await Promise.all(['t-pes1', 't-pes2'].map((i) => coleta.coletarInstituicao(i, [], Date.now(), null, { fontes, lugarPronto, log: () => undefined })))
  assert.ok(pico <= 2, `rodaram ${pico} fontes pesadas juntas`)
  assert.ok(picoLeves >= 3, 'as fontes pequenas continuam juntas')
  for (const r of rs) assert.equal(r.ok.length, 7, JSON.stringify(r))
})


teste('fonte que estoura a memória ou quebra não derruba a coleta inteira (dono 20/12)', async () => {
  // 20/12: no domingo a coleta de São Paulo morreu (137) com escolas + SISVAN + CadÚnico juntos e todo o resto ficou sem rodar
  const os = require('os'), path = require('path'), fs = require('fs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'filho-'))
  const mod = path.join(dir, 'fontes.js')
  fs.writeFileSync(mod, `module.exports = [
    { id: 'pni', coletar: async () => { const a = []; for (;;) a.push(new Array(1e6).fill(Math.random())) } },
    { id: 'sisvan', coletar: async (l) => ({ valor: 7, lugar: l.codigo }) },
    { id: 'cadunico', coletar: async () => { setTimeout(() => { throw new Error('stream quebrou') }, 5); return new Promise(() => undefined) } },
  ]`)
  const antes = { ...process.env }
  Object.assign(process.env, { COLETA_ISOLAR: '1', COLETA_FILHO_FONTES: mod, COLETA_FILHO_MB: '48' })
  try {
    const nome = (id) => ({ id, nome: id, coletar: async () => { throw new Error('não devia rodar no processo principal') } })
    const leve = { id: 'alfabetizacao', nome: 'alfabetizacao', coletar: async () => ({ valor: 1 }) }
    const lugarPronto = { tipo: 'municipio', nome: 'Teste', uf: 'AL', codigo: '2704302' }
    const limite = { ...coleta.LIMITE_MIN }
    coleta.LIMITE_MIN.cadunico = 0.02 // 1,2 s (o limite mínimo é 1 min: usa fator)
    const r = await coleta.coletarInstituicao('t-filho', [], Date.now(), ['pni', 'sisvan', 'alfabetizacao'], { fontes: [nome('pni'), nome('sisvan'), leve], lugarPronto, log: () => undefined })
    Object.assign(coleta.LIMITE_MIN, limite)
    assert.deepStrictEqual(r.ok.sort(), ['alfabetizacao', 'sisvan'], JSON.stringify(r))
    assert.match(r.falhou.join(' | '), /pni: a fonte passou do limite de memória e parou sozinha; as outras fontes continuaram/)
    // erro solto dentro do processo da fonte não derruba esse processo (o pedido termina pelo limite de tempo)
    const p = coleta.noFilho({ id: 'cadunico' }, lugarPronto, { limiteMs: 1000 })
    const ganhou = await Promise.race([p.then(() => 'respondeu', () => 'falhou'), new Promise((ok) => setTimeout(() => ok('vivo'), 800))])
    assert.equal(ganhou, 'vivo')
    p.parar()
    const s = await coleta.noFilho({ id: 'sisvan' }, lugarPronto, {})
    assert.equal(s.valor, 7, 'processo da fonte responde depois de outro processo morrer')
  } finally {
    coleta.fecharFilhos()
    for (const k of ['COLETA_ISOLAR', 'COLETA_FILHO_FONTES', 'COLETA_FILHO_MB']) if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]
    fs.rmSync(dir, { recursive: true, force: true })
  }
  // o principal: cada fonte isolada, erro solto registrado e não fatal, prazo antes do limite do job
  const rodar = ler('functions/coleta-rodar.js')
  assert.match(rodar, /process\.env\.COLETA_ISOLAR = '1'/)
  assert.match(rodar, /process\.on\('uncaughtException'/)
  assert.match(rodar, /Promise\.race\(\[trabalho, fimDoPrazo\]\)/)
  assert.ok(Number((rodar.match(/COLETA_PRAZO_MIN \|\| (\d+)/) || [])[1]) < 90, 'prazo tem que fechar antes dos 90 min do job')
  assert.match(ler('functions/coleta-filho.js'), /oom_score_adj', '1000'/, 'sem memória, morre o processo da fonte, não o principal')
  for (const id of ['disque100', 'aeroporto', 'queimadas'])
    assert.ok(coleta.PESADAS.includes(id), `${id} baixa arquivo grande: roda isolada e espera a vez`)
})


teste('IPS Brasil: robô lê capitais, estados e Brasil do PDF do relatório geral (dono 20/12)', async () => {
  const m = require('./ips-brasil')
  const rel = m.acharRelatorio('<a href="/relatorios/download/IPSBrasil2026_RMETODOLOGICO_PT_DIGITAL.pdf"> <a href="/relatorios/download/IPSBrasil2025_Relatorio%20Geral.pdf"> <a href="/relatorios/download/IPSBrasil2026_Relatorio%20Geral.pdf"> <a href="/relatorios/download/SPI-Brazil2026_EN_digital.pdf">')
  assert.strictEqual(rel.ano, 2026, 'pega o relatório geral mais novo')
  assert.match(rel.url, /IPSBrasil2026_Relatorio%20Geral\.pdf$/)
  const ped = []
  const linha = (pagina, y, partes) => partes.forEach((s, k) => ped.push({ pagina, s, x: 50 + k * 80, y }))
  linha(5, 700, ['Quadro 3. Principais pontuações'])
  linha(5, 650, ['IPS BRASIL 2026', '68,37', '64,21', '61,89', '59,83', '57,93', '55,80', '53,44', '50,56', '46,50', '63,40'])
  linha(34, 700, ['Quadro 5.', 'Pontuações das capitais'])
  const ufs = Object.keys(m.UF_NOME)
  ufs.forEach((uf, k) => linha(34, 650 - k * 12, [String(k + 1), uf === 'AL' ? 'Maceió' : `Capital ${uf}`, uf, (70 - k / 2).toFixed(2).replace('.', ','), String(1 + Math.floor(k / 6))]))
  linha(39, 700, ['Quadro 11', 'Pontuação do IPS Brasil 2026 para as unidades federativas.'])
  ufs.forEach((uf, k) => linha(39, 650 - k * 12, [String(k + 1), m.UF_NOME[uf], (65 - k / 4).toFixed(2).replace('.', ',')]))
  const lido = m.lerRelatorio(ped)
  assert.strictEqual(lido.brasil, 63.4)
  assert.strictEqual(lido.capitais.length, 27)
  assert.strictEqual(lido.estados.length, 27)
  const cid = m.resumir(lido, { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, rel)
  assert.strictEqual(cid.cidade.nome, 'Maceió')
  assert.strictEqual(cid.estado.uf, 'AL')
  assert.ok(cid.capitais_regiao.every((c) => m.REGIAO[c.uf] === 'Nordeste') && cid.capitais_regiao.length === 9)
  const outra = m.resumir(lido, { tipo: 'municipio', codigo: '2700300', nome: 'Arapiraca', uf: 'AL' }, rel)
  assert.strictEqual(outra.cidade, null, 'cidade que não é capital não ganha a nota da capital')
  assert.match(outra.ficha_cidade, /scorecard\/2700300$/)
  const est = m.resumir(lido, { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, rel)
  assert.strictEqual(est.cidade, null)
  assert.strictEqual(est.estado.de, 27)
  assert.throws(() => m.lerRelatorio(ped.filter((p) => p.pagina !== 34)), /mudou de formato/, 'formato mudado dá erro claro (fica o último dado bom)')
})


teste('IDSC-BR: robô abre a base da página oficial e guarda só a cidade ou o estado (dono 20/12)', async () => {
  const m = require('./idsc')
  const zlib = require('zlib')
  const ods = Array.from({ length: 17 }, (_, k) => ({ n: k + 1, label: `ODS ${k + 1}` }))
  const ind = [{ ods: 1, n: 'Pobreza', u: '%', alvo: 0 }, { ods: 3, n: 'Vacina', u: '%', alvo: 95 }]
  const cid = [], val = [], serOds = [], hist = []
  for (let i = 0; i < 5100; i++) {
    const uf = i === 1 ? 'PE' : i < 103 ? 'AL' : i < 300 ? 'PE' : 'SP'
    const cod = i === 0 ? 2704302 : i === 1 ? 2611606 : 3500000 + i
    const nota = i === 0 ? 42.5 : i === 1 ? 60 : 30 + (i % 50)
    cid.push([cod, i === 0 ? 'Maceió' : `Cidade ${i}`, uf, 1000, nota, 0, 0, ods.map(() => nota), 0, 1, 0])
    val.push('12.5~A~r;97~B~g')
    serOds.push(ods.map(() => `${nota - 10},${nota}`).join(';'))
    hist.push(`2025,${nota - 1},10;2026,${nota},5`)
  }
  ;[...cid].sort((a, b) => b[4] - a[4]).forEach((c, k) => { c[5] = k + 1 })
  const base = { base: { cid, ind, ods, meta: { edicao: 2026, anos: [2024, 2025], fonte: 'IDSC-BR 2026' }, edicoes: [2025, 2026] }, val, serOds, hist, malha: '{}' }
  const html = `<script>const PAYLOAD_B64="${zlib.gzipSync(JSON.stringify(base)).toString('base64')}";</script>`
  const d = m.abrirBase(html)
  assert.ok(!d.malha, 'o mapa sai da memória')
  const c = m.resumir(d, { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }).cidade
  assert.strictEqual(c.idsc, 42.5)
  assert.strictEqual(c.nivel, 'Baixo')
  assert.strictEqual(c.posicao_capitais, 2, 'Maceió atrás de Recife entre as capitais da base')
  assert.deepStrictEqual(c.contagem, { g: 1, y: 0, o: 0, r: 1, sem: 0 })
  assert.strictEqual(c.grandes_desafios[0].nome, 'Pobreza')
  assert.strictEqual(c.grandes_desafios[0].ano, 2024, 'ano do indicador vem da letra (A = 1º ano)')
  assert.strictEqual(c.ods[0].anterior, 32.5, 'ODS comparado com a edição anterior, não com a primeira')
  assert.strictEqual(c.historico.length, 2)
  const e = m.resumir(d, { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }).estado
  assert.strictEqual(e.cidades, 102)
  assert.strictEqual(e.capital.nome, 'Maceió')
  assert.strictEqual(e.melhores.length, 5)
  assert.strictEqual(e.ufs, 3)
  assert.throws(() => m.abrirBase('<html>sem base</html>'), /mudou/, 'página mudada dá erro claro (fica o último dado bom)')
  // ligado na coleta, na tela, na análise e na conferência
  for (const f of ['ips_brasil', 'idsc']) assert.ok(coleta.FONTES.some((x) => x.id === f) && coleta.PESADAS.includes(f), `${f} na coleta e entre as pesadas`)
  assert.deepStrictEqual([coleta.QUADROS.ips, coleta.QUADROS.idsc], [['ips_brasil'], ['idsc']])
  const tela = ler('src/telas/DadosTela.tsx')
  assert.match(tela, /<PainelIps d=\{ips\} \/>/)
  assert.match(tela, /<PainelIdsc d=\{idsc\} \/>/)
  assert.match(ler('functions/conferir-paginas.js'), /'ibge', 'ips', 'idsc'/)
})


teste('Empresas pela base do CNPJ: abertas, fechadas, MEI e setores só do estado, sem guardar CNPJ (dono 20/12)', async () => {
  const m = require('./empresas-cnpj')
  const est = (basico, mf, sit, dataSit, inicio, cnae, uf, mun) => `"${basico}";"0001";"00";"${mf}";"FANTASIA";"${sit}";"${dataSit}";"00";"";"";"${inicio}";"${cnae}";"";"RUA";"X";"1";"";"CENTRO";"57000000";"${uf}";"${mun}";"";"";"";"";"";"";"";"";""`
  const arq1 = [
    est('11111111', '1', '02', '20260105', '20260105', '4711301', 'AL', '2785'), // aberta em 2026, comércio, ativa, MEI
    est('22222222', '1', '02', '20250310', '20250310', '5611201', 'AL', '2785'), // aberta em 2025, restaurante
    est('33333333', '1', '08', '20260220', '20190101', '4120400', 'AL', '2785'), // baixada em 2026
    est('44444444', '2', '02', '20240101', '20240101', '8630501', 'AL', '2785'), // filial ativa
    est('55555555', '1', '02', '20260301', '20260301', '0111301', 'AL', '2703'), // outra cidade
    est('66666666', '1', '02', '20260301', '20260301', '4711301', 'PE', '2531'), // outro estado: fora
    est('77777777', '1', '04', '20260101', '20200101', '4711301', 'AL', '2785'), // inapta
  ]
  async function* arquivos() { yield arq1 }
  const simples = ['"11111111";"S";"20260105";"00000000";"S";"20260105";"00000000"', '"22222222";"S";"20250310";"00000000";"S";"20250310";"20251231"', '"66666666";"N";"";"";"S";"20260301";"00000000"']
  const mun = new Map([['2785', 'MACEIO'], ['2703', 'ARAPIRACA']])
  const cid = await m.contar('AL', mun, arquivos(), async () => simples, { mesRef: '2026-12' })
  assert.ok(!JSON.stringify(cid).includes('11111111'), 'nenhum CNPJ fica guardado')
  assert.strictEqual(Object.keys(cid).length, 2, 'só cidades do estado')
  const r = m.resumir(cid, { tipo: 'municipio', nome: 'Maceió', uf: 'AL' }, { mesRef: '2026-12', pasta: '2026-12', nomes: new Map([['MACEIO', 'Maceió']]) })
  assert.strictEqual(r.ativas, 3)
  assert.strictEqual(r.filiais, 1)
  assert.strictEqual(r.mei, 1, 'MEI excluído não conta')
  assert.strictEqual(r.abertas_ano, 1)
  assert.strictEqual(r.fechadas_ano, 1)
  assert.strictEqual(r.inaptas, 1)
  assert.strictEqual(r.posicao_uf, 1)
  assert.strictEqual(r.cidades_uf[0].nome, 'Maceió', 'nome do IBGE com acento')
  assert.ok(r.setores.some((s) => s.nome === 'Comércio') && r.setores.some((s) => s.nome === 'Hotéis e restaurantes'))
  assert.ok(r.meses.every((x) => x.mes < '2026-12'), 'o mês da base (pela metade) não entra')
  const e = m.resumir(cid, { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }, { mesRef: '2026-12', pasta: '2026-12' })
  assert.strictEqual(e.ativas, 4)
  assert.strictEqual(e.abertas_ano, 2)
  await assert.rejects(() => m.contar('AL', mun, (async function* () { yield [est('1', '1', '02', '', '', '4711301', 'SP', '7107')] })(), async () => [], { mesRef: '2026-12' }), /formato mudou/)
  assert.deepStrictEqual(m.pastasDoMes([{ nome: '2026-11' }, { nome: '2026-12' }, { nome: 'leia-me.txt' }]), ['2026-12', '2026-11'])
  assert.ok(!m.pastaCompleta([{ nome: 'Estabelecimentos0.zip', tamanho: 9 }, { nome: 'Simples.zip' }, { nome: 'Municipios.zip' }]), 'pasta pela metade espera')
  assert.ok(coleta.PESADAS.includes('empresas_cnpj') && coleta.SO_COLETA_DIARIA.includes('empresas_cnpj'), 'arquivo grande: isolado e, no botão, vai para o job de São Paulo')
  assert.match(ler('src/telas/DadosTela.tsx'), /<PainelEmpresasCnpj d=\{empCnpj\} \/>/)
})


teste('Mapa de Empresas saiu da coleta e dos Dados públicos (dono 29/12: "Retire isso da coleta e dos dados públicos"): não volta', () => {
  assert.ok(!coleta.FONTES.some((f) => f.id === 'tempo_abertura'), 'a coleta não procura mais o boletim')
  for (const f of ['mapa-empresas.js', '../src/telas/TempoAbertura.tsx']) assert.ok(!fs.existsSync(`${__dirname}/${f}`), `${f} voltou`)
  for (const f of ['functions/coleta.js', 'functions/municipios.js', 'functions/ia.js', 'functions/leitura-outros.js', 'src/telas/DadosTela.tsx', 'src/lib/numerosMeta.ts', 'src/lib/agente/fontesDaPagina.ts']) assert.ok(!/tempo_abertura|TempoAbertura/.test(ler(f)), `${f} ainda usa o Mapa de Empresas`)
  assert.ok(!require('./paginas-dados.json').paginas.some((p) => p.id === 'abertura'), 'a página não aparece mais')
  assert.ok(coleta.FONTES.some((f) => f.id === 'empresas_cnpj'), 'empresas abertas, fechadas e MEI (Receita) continua')
})

teste('ENEM por escola (20/12): só concluintes com escola, média das 5 notas de quem fez os dois dias, escola com 10+ alunos, sem dado de participante', async () => {
  const m = require('./enem')
  const cab = 'NU_SEQUENCIAL;NU_ANO;CO_ESCOLA;CO_MUNICIPIO_ESC;NO_MUNICIPIO_ESC;CO_UF_ESC;SG_UF_ESC;TP_DEPENDENCIA_ADM_ESC;TP_LOCALIZACAO_ESC;TP_SIT_FUNC_ESC;CO_MUNICIPIO_PROVA;NO_MUNICIPIO_PROVA;CO_UF_PROVA;SG_UF_PROVA;TP_PRESENCA_CN;TP_PRESENCA_CH;TP_PRESENCA_LC;TP_PRESENCA_MT;CO_PROVA_CN;CO_PROVA_CH;CO_PROVA_LC;CO_PROVA_MT;NU_NOTA_CN;NU_NOTA_CH;NU_NOTA_LC;NU_NOTA_MT;X;NU_NOTA_REDACAO'
  const l = (seq, esc, mun, nomeMun, uf, rede, pres, notas, red) => `${seq};2025;${esc};${mun};${nomeMun};27;${uf};${rede};1;1;${mun};X;27;${uf};${pres};${pres};${pres};${pres};1;1;1;1;${notas.join(';')};;${red}`
  const linhas = [cab]
  for (let i = 0; i < 12; i++) linhas.push(l(i, '27001', '2704302', 'Maceió', 'AL', '2', '1', [500, 500, 500, 500], 500)) // escola estadual de Maceió, média 500
  for (let i = 0; i < 10; i++) linhas.push(l(100 + i, '27002', '2704302', 'Maceió', 'AL', '4', '1', [700, 700, 700, 700], 1000)) // privada, média 760
  for (let i = 0; i < 5; i++) linhas.push(l(200 + i, '27003', '2704302', 'Maceió', 'AL', '3', '1', [400, 400, 400, 400], 400)) // municipal com 5: fora da lista
  linhas.push(l(300, '27001', '2704302', 'Maceió', 'AL', '2', '0', ['', '', '', ''], '')) // faltou: só inscrito
  linhas.push(l(301, '', '', '', '', '', '1', [900, 900, 900, 900], 900)) // não informou escola: fora de tudo
  for (let i = 0; i < 1000; i++) linhas.push(l(400 + i, '35001', '3550308', 'São Paulo', 'SP', '2', '1', [550, 550, 550, 550], 550))
  async function* gerar() { for (const x of linhas) yield x }
  m._paraTeste({ edicao: async () => ({ ano: 2025, total: 1, data: 'x', entrada: {} }), linhas: () => gerar(), nomes: async () => new Map([['27002', 'COLEGIO X']]) })
  const r = await m.coletarEnem({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' })
  assert.ok(!JSON.stringify(r).includes('NU_SEQUENCIAL') && !/"(seq|sequencial)"/.test(JSON.stringify(r)), 'nenhum participante guardado')
  assert.strictEqual(r.cidade.participantes, 27)
  assert.strictEqual(r.cidade.inscritos, 28, 'quem faltou conta como inscrito')
  assert.strictEqual(r.escolas.length, 2, 'escola com menos de 10 alunos fica fora')
  assert.strictEqual(r.escolas[0].nome, 'COLEGIO X')
  assert.strictEqual(r.escolas[0].media, 760)
  assert.strictEqual(r.escolas[1].nome, 'Escola 27001', 'sem nome no INEP: mostra o código')
  assert.strictEqual(r.escolas[0].redacao_1000, 10)
  assert.strictEqual(r.estado.posicao, 1)
  assert.strictEqual(r.rede_cliente.rede, 'Municipal')
  assert.ok(r.cidade.por_rede.some((x) => x.rede === 'Privada' && x.media === 760))
  assert.strictEqual(r.brasil.participantes, 1027, 'Brasil só com quem informou a escola')
  const e = await m.coletarEnem({ tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }, { antigo: { serie: [{ ano: 2024, estado: 500 }] } })
  assert.strictEqual(e.rede_cliente.rede, 'Estadual')
  assert.deepStrictEqual(e.serie.map((s) => s.ano), [2024, 2025], 'série guarda o ano anterior')
  const mesmo = await m.coletarEnem({ tipo: 'estado', nome: 'Alagoas', uf: 'AL' }, { antigo: { ...e, coletado_em: 1 } })
  assert.strictEqual(mesmo.coletado_em, 1, 'mesmo arquivo: não baixa de novo')
  await assert.rejects(() => m.contar((async function* () { yield 'A;B;C' })(), 'AL'), /colunas do ENEM mudaram/)
  assert.ok(coleta.PESADAS.includes('enem_escolas') && coleta.SO_COLETA_DIARIA.includes('enem_escolas'))
  assert.match(ler('src/telas/DadosTela.tsx'), /<PainelEnem d=\{enem\} \/>/)
})

teste('IVS e IDHM (IPEA, 20/12): ano mais novo com dado, IVS menor = melhor, cidade do Censo 2010 guardada, sem desenho do mapa', async () => {
  const m = require('./ivs')
  const pedidos = []
  const ANOS = [{ id_ano: 14, label_ano: 2010, sigla: 'censo' }, { id_ano: 16, label_ano: 2023, sigla: 'pnad' }, { id_ano: 17, label_ano: 2024, sigla: 'pnad' }, { id_ano: 18, label_ano: 2025, sigla: 'pnad' }]
  const valor = (cod, ano, ind) => ({ '27': 0.25, '26': 0.22, '35': 0.15, '76': 0.19, '2704302': 0.39, '2700300': 0.45, '2611606': 0.35 })[cod] + (ano === 16 ? 0.01 : 0) + (ind >= 100 ? 0.5 : 0)
  const buscar = async (url, op) => {
    const b = JSON.parse(op.body)
    pedidos.push(b)
    if (url.endsWith('getAnos')) return { ok: true, json: async () => ANOS }
    const cods = b.tabela === 'estado' ? ['27', '26', '35', ...Array.from({ length: 20 }, (_, i) => String(50 + i))] : b.tabela === 'pais' ? ['76'] : ['2704302', '2700300', '2611606']
    const features = b.id_ano === 18 ? cods.map((c) => ({ properties: { codigo_ibge: c, valor: -1 } }))
      : cods.map((c) => ({ geometry: { coordinates: [[1, 2]] }, properties: { codigo_ibge: c, nome: c, sigla: c === '27' ? 'AL' : c, valor: String(valor(c, b.id_ano, b.cod_indicadores) || 0.3) } }))
    return { ok: true, json: async () => ({ shapesCamadaFeatures: [{ features }] }) }
  }
  const r = await m.coletarIvs({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }, { buscar })
  assert.strictEqual(r.estado.ano, 2024, '2025 sem dado (-1): fica com 2024')
  assert.strictEqual(r.estado.ano_anterior, 2023)
  assert.strictEqual(r.estado.ivs, 0.25)
  assert.strictEqual(r.estado.ivs_anterior, 0.26)
  assert.strictEqual(r.estado.ivs_faixa, 'Baixa')
  assert.ok(r.estado.ivs_posicao > 1, 'IVS: quem tem menor fica na frente')
  assert.strictEqual(r.estado.ivs_ranking[0].sigla, '35')
  assert.strictEqual(r.cidade.ivs, 0.39)
  assert.strictEqual(r.cidade.ivs_posicao_estado, 1)
  assert.strictEqual(r.cidade.ivs_cidades_estado, 2)
  assert.strictEqual(r.cidade.ivs_posicao_capitais, 2, 'Recife (0,35) antes de Maceió (0,39)')
  assert.ok(!JSON.stringify(r).includes('coordinates'), 'desenho do mapa não vai para o banco')
  assert.deepStrictEqual(r.serie.map((s) => s.ano), [2023, 2024])
  const antes = pedidos.filter((p) => p.tabela === 'municipio').length
  const r2 = await m.coletarIvs({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }, { buscar, antigo: r })
  assert.strictEqual(pedidos.filter((p) => p.tabela === 'municipio').length, antes, 'cidade do Censo 2010 não baixa de novo')
  assert.strictEqual(r2.cidade.ivs, 0.39)
  const g = await m.coletarIvs({ tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }, { buscar })
  assert.strictEqual(g.cidade, null)
  assert.match(ler('src/telas/DadosTela.tsx'), /<PainelIvs d=\{ivs\} \/>/)
})

teste('Insegurança alimentar (20/12): Brasil e região Norte (mesmo código 1) não se misturam, ano mais novo, CadÚnico da cidade', async () => {
  const m = require('./seguranca-alimentar')
  const l = (NC, D1C, ano, cat, v, sit = '6795', vr = '9784') => ({ NC, D1C, D2C: vr, D3C: ano, D4C: sit, D5C: cat, V: String(v) })
  const linhas = [{ NC: 'cab' }]
  for (const ano of ['2023', '2024']) {
    linhas.push(l('3', '27', ano, '109102', ano === '2024' ? 5 : 5.7), l('3', '27', ano, '109099', ano === '2024' ? 35 : 36.4))
    linhas.push(l('1', '1', ano, '109102', 3.2), l('1', '1', ano, '109099', 24.2), l('2', '1', ano, '109102', 9.9), l('2', '2', ano, '109102', 4.8))
    for (let i = 0; i < 40; i++) linhas.push(l('3', String(11 + (i % 5)), ano, '109099', 10 + i))
  }
  const buscar = async (url, op) => {
    if (url.includes('apisidra')) return { ok: true, json: async () => linhas }
    const fq = new URLSearchParams(op.body).getAll('fq')
    const docs = fq[0] === 'codigo_ibge:270430' ? [{ codigo_ibge: 270430, anomes_s: '202401', sisan_prop_fam_insan_grave_atualiz_cadun_d: 18.79 }]
      : [{ codigo_ibge: 270430, sisan_prop_fam_insan_grave_atualiz_cadun_d: 18.79 }, { codigo_ibge: 270030, sisan_prop_fam_insan_grave_atualiz_cadun_d: 9 }, { codigo_ibge: 27, sisan_prop_fam_insan_grave_atualiz_cadun_d: 1 }]
    return { ok: true, json: async () => ({ response: { docs } }) }
  }
  const r = await m.coletarSegurancaAlimentar({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }, { buscar })
  assert.strictEqual(r.estado.ano, 2024)
  assert.strictEqual(r.estado.total.grave.pct_domicilios, 5)
  assert.strictEqual(r.estado.anterior.total.grave.pct_domicilios, 5.7)
  assert.strictEqual(r.brasil.total.grave.pct_domicilios, 3.2, 'Brasil não pode virar a região Norte')
  assert.strictEqual(r.regiao.total.grave.pct_domicilios, 4.8)
  assert.strictEqual(r.cidade_cadunico.grave_pct, 18.79)
  assert.strictEqual(r.cidade_cadunico.posicao, 2, 'só cidades (código de 6 números) entram na posição')
  assert.strictEqual(r.cidade_cadunico.cidades, 2)
  assert.match(ler('src/telas/DadosTela.tsx'), /<PainelFome d=\{fome\} \/>/)
})

teste('Água de beber (SISAGUA, 20/12): colunas pelo nome, padrão da Portaria 888, só o estado, cabeçalho estranho vira aviso', async () => {
  const m = require('./sisagua')
  const fonteSis = require('fs').readFileSync(require('path').join(__dirname, 'sisagua.js'), 'utf8')
  assert.ok(/antigo\.leitura === LEITURA/.test(fonteSis), 'mudou a conta do SISAGUA: o arquivo já lido tem que ser lido de novo (20/12)')
  assert.ok(/arquivosPelasPaginas\(\)/.test(fonteSis) && /404/.test(fonteSis), 'API do portal com 404 tem que cair na leitura das páginas do site (20/12)')
  // 20/12: o arquivo real vem com nomes de banco (sg_uf, co_municipio_ibge, no_municipio...)
  { const r = await m.contar(['no_regiao;sg_uf;co_municipio_ibge;no_municipio;nu_ano;nu_mes;no_parametro;ds_resultado', 'NE;AL;270430;Maceió;2026;1;Turbidez;9'], 'AL'); assert.ok(r && JSON.stringify(r).includes('270430'), 'colunas com nome de banco (sg_uf) têm que ser lidas') }
  { // 20/12: arquivo resumido (parametro | campo | valor): soma as quantidades, total x fora
    const r = await m.contar(['sg_uf;co_municipio_ibge;no_municipio;nu_ano;nu_mes;parametro;campo;valor',
      'AL;270430;Maceió;2026;1;Turbidez;Número de amostras analisadas;100', 'AL;270430;Maceió;2026;1;Turbidez;Número de dados > 5,0 uT;7',
      'AL;270430;Maceió;2026;1;Turbidez;Número de dados > 1,0 uT;30', 'AL;270430;Maceió;2026;1;Turbidez;Número de dados <= 5,0 uT;93',
      'AL;270430;Maceió;2026;1;Turbidez;Mediana;0,8'], 'AL')
    const c = r.cidades['270430']
    assert.ok(c && c.total === 100 && c.fora === 7 && c.nome === 'Maceió', 'arquivo resumido do SISAGUA: soma amostras analisadas e fora do padrão')
  }
  const cab = 'Região;UF;Código IBGE;Município;Ano de referência;Mês de referência;Parâmetro;Resultado'
  const l = (uf, cod, mun, mes, par, res) => `NE;${uf};${cod};${mun};2026;${mes};${par};${res}`
  const linhas = [cab]
  for (let i = 0; i < 20; i++) linhas.push(l('AL', '270430', 'Maceió', '1', 'Coliformes totais', i < 2 ? 'PRESENÇA' : 'AUSÊNCIA'))
  for (let i = 0; i < 10; i++) linhas.push(l('AL', '270430', 'Maceió', '2', 'Turbidez (uT)', i < 1 ? '7,5' : '0,8'))
  for (let i = 0; i < 10; i++) linhas.push(l('AL', '270430', 'Maceió', '2', 'Cloro residual livre (mg/L)', i < 3 ? '0,1' : '1,2'))
  for (let i = 0; i < 40; i++) linhas.push(l('AL', '270030', 'Arapiraca', '1', 'Escherichia coli', i < 20 ? 'Presença' : 'Ausência'))
  linhas.push(l('PE', '261160', 'Recife', '1', 'Coliformes totais', 'PRESENÇA'))
  linhas.push(l('AL', '270430', 'Maceió', '1', 'Fluoreto', '9'))
  m._paraTeste({ lista: async () => [{ ano: 2026, url: 'u', alterado: 'x' }], linhas: () => (async function* () { yield* linhas })() })
  const r = await m.coletarSisagua({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' })
  assert.strictEqual(r.amostras, 40, 'outro estado e parâmetro fora da lista não entram')
  assert.strictEqual(r.fora, 6)
  assert.strictEqual(r.parametros.find((p) => p.id === 'cloro').fora, 3, 'cloro abaixo de 0,2 está fora')
  assert.strictEqual(r.parametros.find((p) => p.id === 'turbidez').fora, 1)
  assert.strictEqual(r.posicao, 2)
  assert.strictEqual(r.cidades_com_mais_problema[0].nome, 'Arapiraca')
  const e = await m.coletarSisagua({ tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' })
  assert.strictEqual(e.amostras, 80)
  m._paraTeste({ lista: async () => [{ ano: 2026, url: 'v', alterado: 'y' }], linhas: () => (async function* () { yield 'A;B;C'; yield '1;2;3' })() })
  await assert.rejects(() => m.coletarSisagua({ tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }), /cabeçalho: a \| b \| c/)
  assert.ok(coleta.SO_DO_BRASIL.includes('sisagua') && coleta.PESADAS.includes('sisagua'), 'portal da Saúde só abre do Brasil; arquivo grande')
  assert.match(ler('src/telas/DadosTela.tsx'), /<PainelSisagua d=\{sag\} \/>/)
})

teste('Empregos públicos (Atlas do Estado, IPEA, 20/12): estado por esfera e Poder, cidade por mil habitantes, RAIS incompleta vira alerta', async () => {
  const m = require('./empregos-publicos')
  const uf = m.tabela('ano;codigo;uf;vinculos_executivo_federal;vinculos_executivo_estadual;vinculos_executivo_municipal;vinculos_legislativo_federal;vinculos_legislativo_estadual;vinculos_legislativo_municipal;vinculos_judiciario_federal;vinculos_judiciario_estadual\n' +
    '2011;27;AL;100;400;1000;0;10;50;20;30\n2021;27;AL;100;500;2000;0;10;60;20;30\n2021;26;PE;300;900;3000;0;20;90;40;60')
  const e = m.resumirEstado(uf, 'AL')
  assert.strictEqual(e.ano, 2021)
  assert.strictEqual(e.total, 2720)
  assert.deepStrictEqual(e.nivel, { federal: 120, estadual: 540, municipal: 2060 })
  assert.strictEqual(e.ano_comparar, 2011)
  assert.strictEqual(e.posicao, 2)
  assert.strictEqual(m.num('2920.43'), 2920.43)
  assert.strictEqual(m.num('5439,31'), 5439.31)
  const cid = m.tabela('codigo;nome_municipio;ano;faixa;publico;federal;estadual;municipal;legislativo;executivo;judiciario\n2704302;Maceió;2021;5;1000;100;850;50;0;1000;0\n2700300;Arapiraca;2021;3;800;0;0;800;0;800;0\n2611606;Recife;2021;5;9;0;0;9;0;9;0')
  const c = m.resumirCidades(cid, '27', '2704302', { 270430: 100000, 270030: 20000 })
  assert.strictEqual(c.cidades_estado, 2, 'só as cidades do estado')
  assert.strictEqual(c.cidade.municipal_por_mil, 0.5)
  assert.strictEqual(c.cidade.posicao_municipal_por_mil, 2)
  assert.strictEqual(c.mais_por_mil[0].nome, 'Arapiraca')
  const fonte = require('fs').readFileSync(require('path').join(__dirname, 'empregos-publicos.js'), 'utf8')
  assert.ok(/alerta_rais/.test(fonte) && /get-opcoes-download-serie/.test(fonte), 'acha o arquivo pela lista da série e avisa RAIS incompleta')
})

teste('Acidentes nas rodovias federais (PRF, 20/12): link do ano pela página, ";" dentro de aspas, só o estado, mesmo período do ano anterior', async () => {
  const m = require('./acidentes-prf')
  const html = 'CSV de Acidentes 2026 (Agrupados por ocorrência) <a href="https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA/view">Baixar</a> CSV de Acidentes 2026 (Agrupados por pessoa) <a href="https://drive.google.com/file/d/BBBBBBBBBBBBBBBBBBBBBBBB/view">x</a> Acidentes 2025 (Agrupados por ocorrência) <a href="https://drive.google.com/file/d/CCCCCCCCCCCCCCCCCCCCCCCC/view">x</a>'
  assert.deepStrictEqual(m.linksDaPagina(html), { 2026: 'AAAAAAAAAAAAAAAAAAAAAAAA', 2025: 'CCCCCCCCCCCCCCCCCCCCCCCC' })
  assert.deepStrictEqual(m.partes('1;"a;b";"c"'), ['1', 'a;b', 'c'])
  const AdmZip = require('adm-zip')
  const csv = '"id";"data_inversa";"uf";"br";"km";"municipio";"causa_acidente";"tipo_acidente";"classificacao_acidente";"tracado_via";"mortos";"feridos_graves";"feridos"\r\n' +
    '1;2026-01-05;"AL";101;95,5;"MACEIÓ";"Velocidade";"Colisão";"x";"Aclive;Reta";1;2;3\r\n2;2026-02-01;"PE";101;1;"RECIFE";"x";"x";"x";"x";5;0;0\r\n3;05/03/2026;"AL";104;10;"RIO LARGO";"x";"x";"x";"x";0;1;1'
  const z = new AdmZip(); z.addFile('datatran2026.csv', Buffer.from(csv, 'latin1'))
  const l = m.lerAno(z.toBuffer(), 'AL')
  assert.strictEqual(l.length, 2, 'só o estado do cliente')
  assert.strictEqual(l[0].mun, 'MACEIO')
  assert.strictEqual(l[1].d, '2026-03-05', 'data DD/MM/AAAA também')
  const r = m.resumir({ 2025: [{ d: '2025-01-10', mortos: 2, graves: 0, feridos: 0, br: '101', km: 1, mun: 'X' }, { d: '2025-12-10', mortos: 9, graves: 0, feridos: 0, br: '101', km: 1, mun: 'X' }], 2026: l }, () => true)
  assert.strictEqual(r.mortos, 1)
  assert.strictEqual(r.mesmo_periodo_antes.mortos, 2, 'compara só até a mesma data do ano anterior')
})

teste('MapBiomas (20/12): acha as 2 planilhas na página, lê só o estado, cobertura natural sem água, desmatamento primário x secundário', async () => {
  const m = require('./mapbiomas')
  const html = '<tr><td>Cobertura</td><td>Biomas e Estados</td><td><a href="https://drive.google.com/uc?id=XXXXXXXXXXXXXXXXXXXXXXXX&#038;export=download">x</a></td></tr>' +
    '<tr><td>Cobertura</td><td>Biomas, Estados e Municípios</td><td><a href="https://drive.google.com/uc?id=1otOqymHuixvkRGVl65zTTNyfaHo46Gqk&#038;export=download">x</a></td></tr>' +
    '<tr><td>Idade da vegetação secundária</td><td>Municípios</td><td><a href="https://drive.google.com/uc?id=YYYYYYYYYYYYYYYYYYYYYYYY&#038;export=download">x</a></td></tr>' +
    '<a href="https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/MAPBIOMAS-BRAZIL-DEFORESTATION-ANNUAL-MUNICIPALITY-COLLECTION_11.xlsx">x</a>'
  const l = m.linksDaPagina(html)
  assert.ok(/id=1otOqymHuixvkRGVl65zTTNyfaHo46Gqk/.test(l.cobertura), 'cobertura por município, não a de estados nem a idade da vegetação')
  assert.ok(/DEFORESTATION-ANNUAL-MUNICIPALITY/.test(l.desmatamento))
  const cob = [
    { class_level_0: 'Natural', class_level_1: '1. Forest', class_level_2: '1.1. Forest Formation', class_level_4: '1.1. Forest Formation', y1985: '100', y2025: '80' },
    { class_level_0: 'Natural', class_level_1: '5. Water', class_level_2: '5.1. River, Lake and Ocean', class_level_4: '5.1. River, Lake and Ocean', y1985: '50', y2025: '50' },
    { class_level_0: 'Antropic', class_level_1: '4. Non vegetated area', class_level_2: '4.2. Urban Area', class_level_4: '4.2. Urban Area', y1985: '10', y2025: '30' },
    { class_level_0: 'Antropic', class_level_1: '3. Farming', class_level_2: '3.1. Pasture', class_level_4: '3.1. Pasture', y1985: '40', y2025: '40' }]
  const c = m.resumirCobertura(cob)
  assert.strictEqual(c.natural_ha, 80, 'água não conta como vegetação nativa')
  assert.strictEqual(c.urbano_inicio_ha, 10)
  assert.strictEqual(c.classes[0].nome, 'Floresta')
  const d = m.resumirDesmatamento([{ transition_class_name: 'Perda de Veg. Primária', class_level_4: '1.1. Forest Formation', y2024: '3', y2025: '2' }, { transition_class_name: 'Perda de Veg. Secundária', class_level_4: '1.1. Forest Formation', y2024: '1', y2025: '5' }])
  assert.deepStrictEqual([d.ano, d.total, d.primaria, d.secundaria, d.anterior.total], [2025, 7, 2, 5, 4])
  const AdmZip = require('adm-zip')
  const z = new AdmZip()
  z.addFile('xl/workbook.xml', Buffer.from('<workbook><sheets><sheet name="READ_ME" sheetId="1" r:id="rId1"/><sheet name="COVERAGE_11" sheetId="2" r:id="rId2"/></sheets></workbook>'))
  z.addFile('xl/_rels/workbook.xml.rels', Buffer.from('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'))
  z.addFile('xl/sharedStrings.xml', Buffer.from('<sst><si><t>state</t></si><si><t>geocode</t></si><si><t>Alagoas</t></si><si><t>Pernambuco</t></si><si><t>y2025</t></si></sst>'))
  z.addFile('xl/worksheets/sheet1.xml', Buffer.from('<sheetData></sheetData>'))
  z.addFile('xl/worksheets/sheet2.xml', Buffer.from('<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>4</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>2704302</v></c><c r="C2"><v>12.5</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>2611606</v></c><c r="C3"><v>9</v></c></row></sheetData>'))
  const linhas = m.linhasDoEstado(z.toBuffer(), /^COVERAGE/i, 'Alagoas')
  assert.deepStrictEqual(linhas, [{ state: 'Alagoas', geocode: '2704302', y2025: '12.5' }], 'só as linhas do estado')
})

teste('Patrimônio tombado (IPHAN, 20/12): cabeçalho na 2ª linha, tombado x em andamento x negado, cidade e posição do estado', async () => {
  const m = require('./patrimonio-iphan')
  const linhas = [['TRAMITAÇÃO', null, 'INFORMAÇÕES SOBRE O BEM'],
    ['Localização processo', 'Processo administrativo', 'UF', 'Município', 'Classificação', 'Nome atribuído', 'Processo "T"', 'Ano de abertura', 'Estágio da Instrução (Portaria 11/86)', 'Código SICG', 'x', 'x', 'x', 'x', 'x', 'Ano tombamento (inscrição)'],
    ['A', null, 'AL', 'Penedo', 'Edificação', 'Igreja A', '1', '1941', 'TOMBADO', 'c', null, null, null, null, null, '1941'],
    ['A', null, 'AL', 'Maceió', 'Conjunto Urbano', 'Vila B', '2', '1987', 'INSTRUÇÃO'],
    ['A', null, 'AL', 'Maceió', 'Edificação', 'Teatro C', '3', '1963', 'INDEFERIDO'],
    ['A', null, 'AL', 'Maceió', 'Acervo', 'Coleção D', '4', '2020', 'HOMOLOGADO'],
    ['A', null, 'AL', 'Maceió', 'Edificação', 'Casa E', '5', '1970', 'TOMBAMENTO CANCELADO'],
    ['A', null, 'PE', 'Recife', 'Edificação', 'Igreja F', '6', '1938', 'TOMBADO', 'c', null, null, null, null, null, '1938'],
    ['A', null, 'PE', 'Olinda', 'Edificação', 'Igreja G', '7', '1938', 'TOMBADO', 'c', null, null, null, null, null, '1938']]
  const r = m.resumir(m.bens(linhas), 'AL', 'Maceió')
  assert.strictEqual(r.brasil_tombados, 3)
  assert.strictEqual(r.estado.tombados, 1)
  assert.strictEqual(r.estado.posicao, 2)
  assert.strictEqual(r.cidade.tombados, 0)
  assert.strictEqual(r.cidade.em_andamento, 2, 'instrução e homologado contam como andamento; cancelado e negado não')
  assert.strictEqual(r.cidade.outros.length, 2)
  assert.strictEqual(r.estado.bens[0].ano, 1941)
})

teste('Calendário de plantio (ZARC, 20/12): fluxo filtra o estado, menor risco entre solos, janelas legíveis, safra certa', async () => {
  const z = require('./zarc')
  const decs = (a) => Array.from({ length: 36 }, (_, i) => a[i] ?? '').join(';')
  const h = 'Nome_cultura;SafraIni;SafraFin;Cod_Cultura;Cod_Ciclo;Cod_Solo;geocodigo;UF;municipio;Cod_Outros_Manejos;Nome_Outros_Manejos;Cod_Clima;Nome_Clima;Cod_Munic;Cod_Meso;Cod_Micro;Portaria;' + Array.from({ length: 36 }, (_, i) => 'dec' + (i + 1)).join(';')
  const r = (c, solo, geo, uf, mun, d) => `${c};2026;2027;1;20;${solo};${geo};${uf};${mun};1;Sequeiro;0;x;1;1;1;Portaria 10;` + decs(d)
  const a = Array(36).fill(''); for (let i = 9; i < 18; i++) a[i] = i < 12 ? 40 : 20
  const b = Array(36).fill(''); for (let i = 10; i < 15; i++) b[i] = 30
  const txt = [h, r('Milho', 1, '2704302', 'AL', 'Maceió', a), r('Milho', 2, '2704302', 'AL', 'Maceió', b), r('Feijão', 1, '2700300', 'AL', 'Arapiraca', a), r('Milho', 1, '2611606', 'PE', 'Recife', a)].join('\r\n')
  const lido = await z.lerFluxo([Buffer.from(txt, 'latin1')], 'AL', '2704302', '27')
  const res = z.resumir(lido, { ini: 2026, fim: 2027 })
  assert.strictEqual(res.estado.cidades, 2, 'Recife (PE) fica fora')
  assert.strictEqual(res.cidade.lista.length, 1)
  assert.strictEqual(res.cidade.lista[0].decs, '---------433222222------------------', 'menor risco de cada decêndio entre os solos')
  assert.deepStrictEqual(res.cidade.lista[0].janelas20, ['1º dec. de mai a 3º dec. de jun'])
  assert.ok(res.estado.lista.some((x) => x.cultura === 'Feijão'), 'acento do latin-1 preservado')
  assert.strictEqual(z.risco('2'), 30)
  const s = z.escolherSafra([{ name: 'Safra 2025/2026', url: 'https://x/b-2025-2026.csv' }, { name: 'Safra 2026/2027', url: 'https://x/a-2026-2027.csv' }, { name: 'Safra 2027/2028', url: 'https://x/c-2027-2028.csv' }], new Date('2026-12-20'))
  assert.strictEqual(s.ini, 2026, 'safra que já começou, não a do ano que vem')
})

teste('Empresas punidas (CGU, 20/12): CSV com ";" e quebra dentro de aspas, só sanções em vigor, Justiça fora do Executivo, nenhum nome guardado', async () => {
  const m = require('./cgu-sancoes')
  const AdmZip = require('adm-zip')
  const cab = '"CADASTRO";"CÓDIGO DA SANÇÃO";"TIPO DE PESSOA";"CPF OU CNPJ DO SANCIONADO";"NOME DO SANCIONADO";"CATEGORIA DA SANÇÃO";"DATA INÍCIO SANÇÃO";"DATA FINAL SANÇÃO";"ÓRGÃO SANCIONADOR";"UF ÓRGÃO SANCIONADOR";"ESFERA ÓRGÃO SANCIONADOR";"OBSERVAÇÕES"'
  const l = (tipo, cat, ini, fim, org, uf, esf) => `"CEIS";"1";"${tipo}";"123";"FULANO";"${cat}";"${ini}";"${fim}";"${org}";"${uf}";"${esf}";"linha 1\r\nlinha; 2"`
  const csv = [cab, l('J', 'Suspensão', '01/02/2026', '01/02/2027', 'Prefeitura Municipal de Maceió', 'AL', 'MUNICIPAL'),
    l('J', 'Suspensão', '01/02/2020', '01/02/2021', 'Prefeitura Municipal de Maceió', 'AL', 'MUNICIPAL'),
    l('F', 'Impedimento', '01/03/2025', '', 'Tribunal de Justiça do Estado de Alagoas / MACEIÓ', 'AL', 'ESTADUAL'),
    l('J', 'Impedimento', '01/03/2025', '01/03/2030', 'Secretaria de Estado da Saúde', 'AL', 'ESTADUAL'),
    l('J', 'Impedimento', '01/03/2025', '01/03/2030', 'Prefeitura de Recife', 'PE', 'MUNICIPAL'),
    l('J', 'Impedimento', '01/03/2025', '01/03/2030', 'Prefeitura de Olinda', 'PE', 'MUNICIPAL')].join('\r\n')
  const z = new AdmZip(); z.addFile('20261218_CEIS.csv', Buffer.from(csv, 'latin1'))
  const lista = m.sancoes(z.toBuffer())
  assert.strictEqual(lista.length, 6, 'quebra de linha e ";" dentro das aspas não partem a linha')
  assert.ok(!JSON.stringify(lista).includes('FULANO') && !JSON.stringify(lista).includes('"123"'), 'nome e documento do punido não são guardados')
  const r = m.resumir(lista, { uf: 'AL', cidade: 'Maceió', hoje: new Date('2026-12-20') })
  assert.strictEqual(r.estado.ativas, 3, 'sanção vencida fica fora; sem data final conta como em vigor')
  assert.strictEqual(r.estado.executivo_estadual, 1, 'Tribunal de Justiça não é o Executivo')
  assert.strictEqual(r.cidade.prefeitura, 1)
  assert.strictEqual(r.cidade.orgaos_da_cidade, 2)
  assert.strictEqual(r.estado.posicao, 1, 'AL tem 3 sanções de órgãos estaduais e municipais, PE 2')
  assert.strictEqual(r.estado.estados, 2)
})

teste('Pescadores do RGP (20/12): estado só no alto da 1ª página, número da página antes do nome, cabeçalho repetido, 3 tabelas juntas por cidade', async () => {
  const m = require('./rgp')
  const pg = (n, arr) => arr.map((s) => ({ pagina: n, s }))
  const ped = [
    ...pg(1, ['Sumário', 'Alagoas', '16']),
    ...pg(2, ['Alagoas', '2', 'Alagoas', 'Dados pessoais', 'Tabela 4 - Quantidade', 'Município', 'Número de registros', 'Feminino', 'Masculino', 'Idade', 'Alfabetizado', 'Capacitação', 'Maceió', '2055', '1288', '767', '51', '942', '134']),
    ...pg(3, ['3', 'Piaçabuçu', '3667', '1951', '1716', '45', '1000', '10']),
    ...pg(4, ['Alagoas', '4', 'Atividade pesqueira', 'Município', 'Artesanal', 'Industrial', 'Embarcado', 'Desembarcado', 'Doce', 'Salgada', 'Peixes', 'Crustáceos', 'Moluscos', 'Mariscos', 'Algas', 'Répteis', 'Quelônios',
      'Maceió', '2056', '0', '139', '1917', '1586', '757', '1287', '1304', '1000', '1507', '0', '0', '1', 'Piaçabuçu', '3666', '0', '0', '3666', '3000', '666', '3600', '1', '0', '0', '0', '0', '0']),
    ...pg(5, ['5', 'Ceará', 'Dados pessoais', 'Município', 'Número de registros', 'Feminino', 'Masculino', 'Idade', 'Alfabetizado', 'Capacitação', 'Acaraú', '1601', '573', '1028', '40', '900', '10']),
    ...pg(6, ['6', 'Município', 'Número de registros', 'Feminino', 'Masculino', 'Idade', 'Alfabetizado', 'Capacitação', 'Barro', '44', '11', '33', '52', '14', '0']),
  ]
  const t = m.lerTabelas(ped)
  assert.deepStrictEqual(Object.keys(t.AL).sort(), ['Maceió', 'Piaçabuçu'], 'cabeçalho e nome do estado não viram cidade')
  assert.deepStrictEqual(Object.keys(t.CE).sort(), ['Acaraú', 'Barro'], 'página sem o nome do estado continua no estado anterior')
  assert.strictEqual(t.AL['Maceió'].artesanal, 2056)
  const r = m.resumir(t, 'AL', 'Maceió')
  assert.strictEqual(r.estado.registros, 5722)
  assert.strictEqual(r.cidade.posicao, 2)
  assert.strictEqual(r.estado.posicao, 1)
})

teste('Anuário de Segurança (FBSP, 20/12): cabeçalho mesclado em 3 linhas não invade a coluna vizinha, taxa do ano mais novo, posição entre os estados', async () => {
  const m = require('./fbsp')
  const linhas = [['TABELA 01'], ['Mortes violentas intencionais (1)'], ['Brasil e UFs'], [],
    ['Brasil e Unidades da Federação', 'CVLI', '', '', '', 'Mortes Violentas Intencionais - MVI ', '', '', '', ''],
    ['', 'Homicídio Doloso', '', 'Latrocínio', '', '', '', '', '', ''],
    ['', 'Ns. Absolutos', '', 'Ns. Absolutos', '', 'Ns. Absolutos', '', 'Taxa (2)', '', 'Variação (%)'],
    ['', '2024 (3)', '2025', '2024 (3)', '2025', '2024 (3)', '2025', '2024 (3)', '2025', ''],
    ['Brasil', '100', '90', '5', '4', '110', '99', '20.8', '19.1', '-8.1'],
    ['Alagoas', '10', '9', '-', '1', '11', '10', '35.4', '33.1', '-6.6'],
    ['Bahia', '20', '19', '1', '1', '22', '20', '40', '36', '-10'],
    ['Pernambuco', '5', '5', '1', '1', '6', '6', '10', '9', '-10']]
  const t = m.lerTabela(linhas)
  assert.ok(t.colunas[8].startsWith('Mortes Violentas Intencionais - MVI · Taxa · 2025'), t.colunas[8])
  assert.ok(!t.colunas[6].includes('Latrocínio'), 'subtítulo do CVLI não invade a coluna do MVI: ' + t.colunas[6])
  assert.strictEqual(t.dados.AL[3], null, '"-" vira vazio')
  const r = m.resumir([{ id: 'mvi', ...t }], 'AL')
  assert.strictEqual(r[0].principal.uf, 33.1)
  assert.strictEqual(r[0].principal.posicao, 2)
  assert.strictEqual(r[0].principal.estados, 3)
})

teste('Ranking de transparência (PNTP, 20/12): texto "Macei√≥" consertado, capital pelo estado (Campo Grande de AL não é capital), posição e ciclo anterior', async () => {
  const m = require('./pntp')
  assert.strictEqual(m.conserta('Prefeitura Municipal de Macei√≥'), 'Prefeitura Municipal de Maceió')
  assert.strictEqual(m.conserta('Intermedi√°rio'), 'Intermediário')
  const cab = ['ano_exercicio', 'questionario_id', 'entidade_id', 'nome', 'uf', 'poder', 'esfera', 'indice_final', 'nivel_final']
  const l = (nome, uf, poder, esfera, ind, niv) => ['2026', '1', '1', nome, uf, poder, esfera, String(ind), niv]
  const linhas = [cab, l('Prefeitura Municipal de Macei√≥', 'AL', 'Executivo', 'Municipal', 87.91, 'Elevado'), l('Prefeitura Municipal de Campo Grande', 'AL', 'Executivo', 'Municipal', 13, 'Inicial'),
    l('Prefeitura Municipal de Campo Grande', 'MS', 'Executivo', 'Municipal', 99, 'Diamante'), l('Prefeitura Municipal de Arapiraca', 'AL', 'Executivo', 'Municipal', 90, 'Ouro'),
    l('C√¢mara Municipal de Macei√≥', 'AL', 'Legislativo', 'Municipal', 67, 'Intermedi√°rio'), l('Governo do Estado de Alagoas', 'AL', 'Executivo', 'Estadual', 61.9, 'Intermedi√°rio'), l('Governo do Estado de Goiás', 'GO', 'Executivo', 'Estadual', 100, 'Diamante')]
  const atual = m.orgaos(linhas)
  const r = m.resumir(atual, { uf: 'AL', cidade: 'Maceió', anterior: [{ ...atual[0], indice: 56.87 }] })
  assert.strictEqual(r.prefeitura.posicao_estado, 2)
  assert.strictEqual(r.prefeitura.de_capitais, 2, 'Campo Grande de AL não entra entre as capitais')
  assert.strictEqual(r.prefeitura.posicao_capitais, 2)
  assert.strictEqual(r.prefeitura.anterior, 56.87)
  assert.deepStrictEqual(r.outros.map((o) => o.nome), ['Câmara Municipal de Maceió'])
  assert.strictEqual(r.governo.posicao, 2)
})

teste('Praias do IMA (20/12): palavra partida no PDF ("Própri a"), região pela página, local até a coordenada, semanas seguidas impróprio', async () => {
  const m = require('./balneabilidade')
  const pg = (n, arr) => arr.map((s) => ({ pagina: n, s }))
  const ped = [...pg(1, ['REAB Nº/ANO:', '50/2026', 'DATA DE COLETA', ': 14/12/2026', 'PRAIAS DE MACEÍÓ / LOCAL DE COLETA', 'C', 'ATEGORIA',
    '23', 'Praia da Avenida/Av. da Paz, frente ao Posto SHELL', '-', '09°40’15,99”S; 035°44’25,40”W', 'Não', '27,0', '09:08', 'h', 'Imprópria',
    '24', 'Praia', 'da', 'Pajuçara/Av. Dr Antônio', '-', '09°40’13,56”S', 'Sim', '27,4', '09', ':1', 'h', 'Própri', 'a'])]
  const r = m.lerPontos(ped)
  assert.strictEqual(r.numero, '50/2026')
  assert.strictEqual(r.pontos.length, 2)
  assert.deepStrictEqual(r.pontos.map((p) => [p.ponto, p.regiao, p.propria]), [['23', 'Maceió', false], ['24', 'Maceió', true]])
  assert.strictEqual(r.pontos[0].local, 'Praia da Avenida/Av. da Paz, frente ao Posto SHELL')
  assert.strictEqual(r.pontos[1].chuva, true)
  const antes = { ...r, pontos: r.pontos.map((p) => ({ ...p })) }
  const res = m.resumir([{ ...r, data: '2026-12-14' }, { ...antes, data: '2026-12-07' }], 'Maceió')
  assert.strictEqual(res.cidade.improprios, 1)
  assert.strictEqual(res.pontos[0].semanas_impropria, 2)
  assert.strictEqual(res.serie[0].data, '2026-12-07', 'série do mais velho para o mais novo')
})

teste('Índice do ICMS (21/12): só o ICMS sem FUNDEB, parte de cada cidade no total e ranking', async () => {
  const c = require('./coleta')
  const linhas = [{ descricao_tipo_imposto: 'ICMS', total_valor: '1.000,00' }, { descricao_tipo_imposto: 'ICMS - FUNDEB', total_valor: '250,00' }, { descricao_tipo_imposto: 'IPVA', total_valor: '500,00' }]
  assert.strictEqual(c.icmsDasLinhas(linhas), 1000)
  assert.strictEqual(c.icmsDasLinhas([{ descricao_tipo_imposto: 'ICMS FUNDEB', total_valor: 80 }]), 80)
  const r = c.indicesDe([{ cod_ibge: '1', icms: 100 }, { cod_ibge: '2', icms: 300 }, { cod_ibge: '3', icms: 0 }])
  assert.strictEqual(r.total, 400)
  assert.deepStrictEqual(r.lista.map((v) => [v.cod_ibge, v.indice, v.posicao]), [['2', 75, 1], ['1', 25, 2]])
  assert.strictEqual(c.indicesDe([{ cod_ibge: '1', icms: 0 }]), null)
})

teste('PNCP (21/12): contrato de obra pela categoria (Obras, Serviços de Engenharia) ou pelo cadastro de investimentos (CIPI)', async () => {
  const p = require('./pncp')
  assert.strictEqual(p.ehObra({ categoriaProcesso: { nome: 'Obras' } }), true)
  assert.strictEqual(p.ehObra({ categoriaProcesso: { nome: 'Serviços de Engenharia' } }), true)
  assert.strictEqual(p.ehObra({ categoriaProcesso: { nome: 'Compras' } }), false)
  assert.strictEqual(p.ehObra({ categoriaProcesso: { nome: 'Compras' }, identificadorCipi: '12.34' }), true)
  assert.strictEqual(p.contratoDe({ numeroControlePNCP: 'x', categoriaProcesso: { nome: 'Obras' }, valorGlobal: 10 }).obra, true)
  assert.strictEqual('obra' in p.contratoDe({ numeroControlePNCP: 'y', categoriaProcesso: { nome: 'Serviços' }, valorGlobal: 10 }), false)
})

teste('Vigitel (21/12): prevalência com peso, posição entre capitais (1ª = melhor), capital do estado no governo', async () => {
  const v = require('./vigitel')
  assert.strictEqual(v.acharZip('<a href="vigitel-2006-2023-peso-rake-csv.zip"></a><a href="vigitel-2006-2024-peso-rake-csv.zip"></a>').ate, 2024)
  assert.deepStrictEqual(v.campos('1,"a,b",3'), ['1', 'a,b', '3'])
  async function* linhas() {
    yield 'ano,cidade,obesid_i,flvreco,pesorake2025'
    yield '2024,13,1,0,2'; yield '2024,13,0,1,2'; yield '2024,13,0,1,4' // Maceió: obesidade 2/8 = 25%, frutas 75%
    yield '2024,1,1,0,1'; yield '2024,1,1,1,1' // Aracaju: obesidade 100%, frutas 50%
    yield '2010,13,1,1,1' // fora da janela
  }
  const soma = await v.somar(linhas(), 2015)
  const r = v.resumir(soma, 13)
  const ob = r.indicadores.find((i) => i.id === 'obesid_i'), fr = r.indicadores.find((i) => i.id === 'flvreco')
  assert.strictEqual(ob.valor, 25); assert.strictEqual(ob.posicao, 1); assert.strictEqual(ob.de, 2)
  assert.strictEqual(fr.valor, 75); assert.strictEqual(fr.posicao, 1)
  assert.strictEqual(ob.capitais, 40) // (2 + 2) / (8 + 2)
  assert.strictEqual(v.capitalDe({ tipo: 'estado', codigo: '27' }).nome, 'Maceió')
  assert.strictEqual(v.capitalDe({ tipo: 'municipio', codigo: '2700300' }), null)
})

teste('SRAG (21/12): conta por residência no estado e na cidade, mortes, vírus, idade e semana; colunas sumidas dão erro claro', async () => {
  const m = require('./srag')
  async function* linhas() {
    yield '\uFEFF"DT_NOTIFIC";"SEM_PRI";"SG_UF";"CO_MUN_RES";"TP_IDADE";"NU_IDADE_N";"CLASSI_FIN";"EVOLUCAO"'
    yield '"01/01/2026";"1";"AL";"270430";"3";"70";"5";"2"'
    yield '"02/01/2026";"2";"AL";"270430";"2";"6";"1";"1"'
    yield '"02/01/2026";"2";"AL";"270030";"3";"30";"";"1"'
    yield '"02/01/2026";"2";"PE";"261160";"3";"30";"5";"2"'
  }
  const t = await m.contar(linhas(), 'AL')
  assert.strictEqual(t.lidas, 3)
  assert.strictEqual(t.estado.casos, 3); assert.strictEqual(t.estado.obitos, 1)
  const r = m.resumo(t.cidades['270430'], 1)
  assert.strictEqual(r.casos, 2); assert.strictEqual(r.obitos, 1); assert.strictEqual(r.letalidade, 50)
  assert.deepStrictEqual(r.idades, { ate4: 1, de5a59: 0, mais60: 1 })
  assert.deepStrictEqual(r.ate_semana, [1, 1])
  assert.strictEqual(r.classes.find((c) => c.classe === 'Covid-19').obitos, 1)
  assert.strictEqual(m.resumo(t.estado, 2).classes.find((c) => c.classe === 'Não especificado').casos, 1)
  async function* ruim() { yield 'A;B;C' }
  await assert.rejects(() => m.contar(ruim(), 'AL'), /colunas do SRAG/)
  // link velho do portal devolve XML do S3: erro claro e usa outro arquivo do mesmo ano
  async function* xml() { yield '<?xml version="1.0" encoding="UTF-8"?><Error><Code>AccessDenied</Code></Error>' }
  await assert.rejects(() => m.contar(xml(), 'AL'), /link quebrado/)
  m._paraTeste({ linhas: (u) => (/quebrado/.test(u) ? xml() : linhas()) })
  const ok = await m.lerAno({ ano: 2026, url: 'https://x/quebrado.csv', reservas: [{ ano: 2026, url: 'https://x/bom.csv' }] }, 'AL')
  assert.strictEqual(ok.a.url, 'https://x/bom.csv'); assert.strictEqual(ok.t.lidas, 3)
})

teste('Farmácia Popular (21/12): boletins por mês, tabela estado × ano pela posição, boletim só com imagem é pulado', async () => {
  const m = require('./farmacia-popular')
  const html = '<a href="https://www.gov.br/saude/pt-br/x/publicacoes/boletim-outubro-de-2026.pdf/view"></a><a href="https://www.gov.br/saude/pt-br/x/publicacoes/boletim-mensal-novembro-2026.pdf/view"></a>'
  const l = m.listarBoletins(html)
  assert.deepStrictEqual(l.map((b) => [b.mes, b.ano]), [[11, 2026], [10, 2026]])
  assert.ok(!/view$/.test(l[0].url))
  const ufs = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
  const ped = [{ pagina: 2, s: 'Quantidade de pessoas atendidas por região e estado', x: 30, y: 693 }, { pagina: 2, s: '2025', x: 412, y: 672 }, { pagina: 2, s: '2026', x: 498, y: 672 }, { pagina: 2, s: '2024', x: 327, y: 672 }]
  ufs.forEach((u, i) => { const y = 600 - i * 18; ped.push({ pagina: 2, s: u, x: 65, y }, { pagina: 2, s: '1.000', x: 319, y }, { pagina: 2, s: u === 'AL' ? '278.704' : '2.000', x: 403, y }, { pagina: 2, s: u === 'AL' ? '286.348' : '3.000', x: 492, y }) })
  const lido = m.lerBoletim(ped)
  assert.strictEqual(lido.programa.porUf.AL[2026], 286348)
  assert.strictEqual(lido.programa.porUf.AL[2025], 278704)
  assert.strictEqual(lido.programa.porUf.BA[2024], 1000)
  const r = m.resumir(lido, 'AL', { AL: 3200000, BA: 14000000 })
  assert.strictEqual(r.pessoas, 286348); assert.strictEqual(r.posicao, 1)
  assert.strictEqual(m.lerBoletim([]).programa, null)
})

teste('Internet fixa da Anatel (21/12): densidade com buracos fora da série, ranking no estado, % fibra e empresas', async () => {
  const a = require('./anatel')
  const dens = ['Ano;Mês;UF;Município;Código IBGE;Densidade;Nível Geográfico Densidade',
    '2026;10;Brasil;Brasil;0000000;26,6;Brasil', '2026;10;AL;AL;2700000;12,7;UF',
    '2026;10;AL;Maceió;2704302;22,9;Municipio', '2026;10;AL;"Olho d\'Água";2705606;46,9;Municipio', '2026;10;AL;Anadia;2700201;3,3;Municipio',
    '2025;12;AL;Maceió;2704302;0,0002;Municipio', '2022;12;AL;Maceió;2704302;18,6;Municipio', '2026;10;PE;Recife;2611606;30;Municipio'].join('\n')
  const d = a.lerDensidade(dens, 'AL', '2704302')
  assert.strictEqual(d.cidade, 22.9); assert.strictEqual(d.posicao, 2); assert.strictEqual(d.cidades, 3)
  assert.strictEqual(d.estado, 12.7); assert.strictEqual(d.brasil, 26.6)
  assert.deepStrictEqual(d.serie.map((p) => p.ano), [2022, 2026])
  assert.strictEqual(d.maiores[0].nome, "Olho d'Água")
  const col = ['CNPJ;Velocidade;Município;UF;Faixa de Velocidade;Tecnologia;Empresa;Porte da Prestadora;Tipo de Pessoa;Tipo de Produto;Código IBGE Município;Grupo Econômico;Meio de Acesso;2026-01;2026-02;2026-03',
    'x;100;Maceió;AL;> 34Mbps;FTTH;Claro;Grande;PF;INTERNET;2704302;TELECOM AMERICAS;Fibra;10;20;',
    'x;10;Maceió;AL;12Mbps a 34Mbps;CABLE;Loja;Pequeno;PF;INTERNET;2704302;OUTROS;Cabo Coaxial;5;5;',
    'x;10;Recife;PE;> 34Mbps;FTTH;Y;Pequeno;PF;INTERNET;2611606;OUTROS;Fibra;99;99;'].join('\n')
  const ac = a.lerAcessos(col, 'AL', '2704302')
  assert.strictEqual(ac.mes, '2026-02'); assert.strictEqual(ac.total, 25)
  assert.strictEqual(ac.fibra_pct, 80); assert.strictEqual(ac.empresas, 2); assert.strictEqual(ac.maiores[0].nome, 'TELECOM AMERICAS')
  assert.deepStrictEqual(ac.inicio_ano, { mes: '2026-01', total: 15 })
})

teste('Falta de luz ANEEL (21/12): média pesada por consumidores, ano = soma dos 12 meses, ranking das distribuidoras e conjuntos', async () => {
  const m = require('./aneel')
  async function* linhas() {
    yield '"DatGeracaoConjuntoDados";"IdeConjUndConsumidoras";"DscConjUndConsumidoras";"SigAgente";"NumCNPJ";"SigIndicador";"AnoIndice";"NumPeriodoIndice";"VlrIndiceEnviado"'
    yield ''
    for (let mes = 1; mes <= 12; mes++) {
      for (const [ag, id, nome, dec, n] of [['EQUATORIAL AL', '1', 'PAJUÇARA', '1,00', '100'], ['EQUATORIAL AL', '2', 'CORURIPE II', '4,00', '300'], ['COSERN', '9', 'NATAL', ',50', '1000'], ['CERAL-DIS', '7', 'X', '99,00', '10']]) {
        yield `"2026-12-05";"${id}";"${nome}";"${ag.padEnd(20)}";"0";"DEC";"2025";"${mes}";"${dec}"`
        yield `"2026-12-05";"${id}";"${nome}";"${ag.padEnd(20)}";"0";"FEC";"2025";"${mes}";",50"`
        yield `"2026-12-05";"${id}";"${nome}";"${ag.padEnd(20)}";"0";"NumCon";"2025";"${mes}";"${n}"`
        yield `"2026-12-05";"${id}";"${nome}";"${ag.padEnd(20)}";"0";"DECXP";"2025";"${mes}";"7,00"`
      }
    }
  }
  const lido = await m.ler(linhas(), 'EQUATORIAL AL', 2019)
  const r = m.resumir(lido, 'EQUATORIAL AL')
  // mês: (1×100 + 4×300)/400 = 3,25 h; ano: 12 × 3,25 = 39
  assert.strictEqual(r.no_ano.dec, 39); assert.strictEqual(r.no_ano.fec, 6)
  assert.strictEqual(r.ano, 2025); assert.deepStrictEqual(r.ultimo, { ano: 2025, mes: 12 })
  assert.strictEqual(r.de, 2) // cooperativa fora; só as distribuidoras dos estados
  assert.strictEqual(r.posicao, 2); assert.strictEqual(r.melhor.distribuidora, 'COSERN')
  assert.strictEqual(r.conjuntos[0].nome, 'Coruripe II'); assert.strictEqual(r.conjuntos[0].dec, 48)
  assert.strictEqual(r.consumidores, 400)
  async function* ruim() { yield '"A";"B"' }
  await assert.rejects(() => m.ler(ruim(), 'EQUATORIAL AL', 2019), /colunas da ANEEL/)
})

teste('gravação (21/12): campo undefined some antes de gravar (MCMV e queimadas falharam na atualização geral)', () => {
  const { semNumeroInvalido } = require('./coleta')
  const r = semNumeroInvalido({ a: 1, cidades: undefined, l: [1, undefined], o: { x: undefined, y: NaN } })
  assert.deepStrictEqual(r.valor, { a: 1, l: [1, null], o: { y: null } })
})

teste('certificado do INEP (21/12): falha passageira ao buscar o intermediário não fica guardada (ENEM no job de SP)', () => {
  const rede = require('fs').readFileSync(require('path').join(__dirname, 'rede.js'), 'utf8')
  assert.ok(/if \(pems\.length\) intermediarios\.set\(host, pems\)/.test(rede), 'rede.js só guarda a cadeia achada')
  const enem = require('fs').readFileSync(require('path').join(__dirname, 'enem.js'), 'utf8')
  assert.ok(/if \(pems\.length \|\| extra\.length\) agente = a/.test(enem), 'enem.js não guarda agente sem o intermediário')
})

teste('robô das escolas (INEP) guarda só o estado do cliente e lê cada tabela uma vez (dono 20/12)', async () => {
  // 20/12: o IDEB de todas as escolas do Brasil usava 1,7 GB (a cidade e o estado ao mesmo tempo: o dobro) e a coleta morria
  const inep = require('./inep')
  const manter = inep.doEstado({ tipo: 'estado', codigo: '27', uf: 'AL' })
  assert.ok(manter(['2', 'Nordeste', 'AL', '2704302', 'Maceió']), 'linha de Alagoas fica')
  assert.ok(manter(['27012345', 'ESCOLA X']), 'escola de Alagoas (código começa com 27) fica')
  assert.ok(!manter(['3550308', 'São Paulo', 'SP', '35012345']), 'linha de outro estado sai')
  const src = ler('functions/inep.js')
  for (const k of ['ideb-e', 'ideb-m', 'rend-e', 'rend-m', 'tdi-e', 'tdi-m', 'mat'])
    assert.ok(src.includes(`umaVez(\`${k}-\${uf}\``), `${k}: tabela tem que ser lida uma vez só para a cidade e o estado`)
  // 23/12: a comparação entre capitais passa outro filtro (linhasDe); sem filtro próprio, vale sempre o do estado
  assert.equal((src.match(/manter = lugar && doEstado\(lugar\)\) \{/g) || []).length, 2, 'o filtro do estado é o padrão')
  assert.equal((src.match(/linhasDoZip\(f\.buf, undefined, manter\)/g) || []).length, 2, 'IDEB e indicadores têm que filtrar o estado na leitura')
  assert.match(src, /Tabela_Escola_\\d\{4\}\(_v\\d\+\)\?\\\.csv\$/, 'o Censo 2025 chama Tabela_Escola_2025_V2.csv')
  assert.match(src, /setTimeout\(\(\) => cache\.delete\(url\), 3 \* 60e3\)/, 'arquivo grande do INEP não pode ficar na memória a coleta inteira')
  let n = 0
  const a = await Promise.all([inep.umaVez('t-x', async () => ++n), inep.umaVez('t-x', async () => ++n)])
  assert.deepEqual(a, [1, 1], 'umaVez lê uma vez só')
})


teste('coleta que cai se recupera sozinha: 4 GiB, rotina tenta de novo até 3 vezes no dia e avisa o dono (dono 19/12)', async () => {
  const { decidir, rodar } = require('./coleta-recuperar')
  const as = (dia, h, m = 0) => Date.UTC(2026, 11, dia, h + 3, m) // hora de Maceió
  // caso de 19/12 (aqui em 22/12, terça: 19/12 foi sábado, e sábado não tem mais coleta): a coleta das 6h morreu sem memória; a última boa foi ontem
  const caiu = { por_onde: { 'google-sao-paulo': { em: as(21, 6, 16) } }, em_andamento: { em: as(22, 6, 8) } }
  assert.strictEqual(decidir(caiu, as(22, 7, 7)).disparar, false, 'coleta com menos de 2 horas pode estar rodando: espera')
  assert.strictEqual(decidir(caiu, as(22, 9, 7)).disparar, true, 'coleta caída (marca velha) tem que ser disparada de novo')
  assert.strictEqual(decidir({ ...caiu, em_andamento: null }, as(22, 7, 7)).disparar, true, 'sem marca (a coleta avisou que caiu): tenta já')
  assert.strictEqual(decidir({ por_onde: { 'google-sao-paulo': { em: as(22, 6, 20) } } }, as(22, 9, 7)).disparar, false, 'coleta de hoje já terminou')
  assert.strictEqual(decidir({ por_onde: {} }, as(22, 5, 7)).disparar, false, 'antes das 7h não mexe (a das 6h ainda vai rodar)')
  assert.strictEqual(decidir({ por_onde: {}, recuperar: { '2026-12-22': 3 } }, as(22, 15, 7)).disparar, false, 'no máximo 3 por dia')
  // conta a tentativa e manda disparar; o --caiu tira a marca e avisa o dono
  dados.coleta_status = { ...caiu, em_andamento: null }
  const db = () => ({ ref })
  const avisos = []
  assert.strictEqual(await rodar({ db, avisar: async (t) => avisos.push(t), agora: as(22, 7, 7), log: () => undefined, argv: [] }), 'DISPARAR')
  assert.strictEqual(dados.coleta_status.recuperar['2026-12-22'], 1)
  dados.coleta_status.em_andamento = { em: as(22, 7, 8) }
  assert.strictEqual(await rodar({ db, avisar: async (t) => avisos.push(t), agora: as(22, 7, 20), log: () => undefined, argv: ['--caiu', '134'] }), 'CAIU')
  assert.ok(!dados.coleta_status.em_andamento, 'coleta que caiu tem que tirar a marca "em andamento"')
  assert.deepStrictEqual(avisos, ['A coleta de dados caiu'])
  // ligado nos lugares certos
  assert.match(ler('functions/publicar-coleta-sp.sh'), /--cpu=2 --memory=8Gi/, 'com 2 GiB (19/12) e 4 GiB (20/12, domingo com escolas e SISVAN) a coleta morreu sem memória')
  assert.match(ler('functions/coleta-sp.sh'), /--max-old-space-size=6144/, 'o Node tem que poder usar a memória do job')
  assert.match(ler('functions/coleta-sp.sh'), /node coleta-recuperar\.js --caiu/, 'coleta que morre tem que avisar e liberar a nova tentativa')
  assert.doesNotMatch(ler('functions/coleta-sp.sh'), /exec node coleta-rodar/, 'com exec o script não vê a coleta morrer')
  // 20/12: memória e fontes rodando a cada 15 s no registro, para achar a fonte que enche a memória
  assert.match(ler('functions/coleta-rodar.js'), /memória: \$\{mb\} MB · rodando:/)
  assert.match(ler('functions/coleta.js'), /EM_CURSO\.set\(`\$\{inst\} \$\{f\.id\}`/)
  assert.match(ler('gcp/rotina.sh'), /node coleta-recuperar\.js\)[^\n]*\n[^\n]*DISPARAR[^\n]*disparar coleta-dados-sp/, 'a rotina de hora em hora tem que disparar a coleta caída de novo')
})


teste('vigia da coleta: avisa quando a rotina do Google ou a coleta ficam 2 horas paradas, uma vez só (dono 15/12)', async () => {
  const { conferir, vigiar } = require('./vigia-coleta')
  const H = 3600e3
  const as = (dia, h, m = 0) => Date.UTC(2026, 11, dia, h + 3, m) // hora de Maceió
  const bom = { rotina_google: as(15, 9, 0), por_onde: { 'google-sao-paulo': { em: as(15, 6, 40) } }, ultima_rodada: { em: as(15, 6, 40), onde: 'google-sao-paulo' } }
  assert.deepStrictEqual(conferir(bom, as(15, 9, 25)), [], 'tudo em dia não pode avisar')
  // rotina parada há mais de 2 horas
  const parada = conferir({ ...bom, rotina_google: as(14, 10, 0) }, as(15, 9, 25))
  assert.ok(parada.some((p) => /Robôs do Google parados/.test(p.titulo) && /14\/12, 10:00/.test(p.texto)), JSON.stringify(parada))
  // caso de 15/12: a coleta das 6h não rodou (a última foi ontem); às 7h ainda não avisa, às 8h avisa
  const ontem = { ...bom, por_onde: { 'google-sao-paulo': { em: as(14, 6, 30) } } }
  assert.deepStrictEqual(conferir(ontem, as(15, 7, 25)).filter((p) => /6h/.test(p.titulo)), [])
  assert.ok(conferir(ontem, as(15, 8, 25)).some((p) => p.titulo === 'Coleta das 6h não rodou'))
  // a reserva do GitHub ter rodado não esconde que a principal falhou
  assert.ok(conferir({ ...ontem, ultima_rodada: { em: as(15, 7, 30), onde: 'github' } }, as(15, 8, 25)).some((p) => p.titulo === 'Coleta das 6h não rodou'))
  // nenhuma coleta em 26 horas; coleta travada
  assert.ok(conferir({ ...bom, ultima_rodada: { em: as(14, 6, 0) } }, as(15, 9, 0)).some((p) => /26 horas/.test(p.titulo)))
  assert.ok(conferir({ ...bom, em_andamento: { em: as(15, 6, 0), onde: 'google-sao-paulo' } }, as(15, 8, 25)).some((p) => /travou/.test(p.titulo)))
  // uma vez só: depois de avisar, a mesma falha não repete na hora seguinte
  dados.coleta_status = { ...ontem }
  const avisos = []
  const db = () => ({ ref })
  await vigiar({ db, avisar: async (t) => avisos.push(t), agora: as(15, 8, 25), log: () => undefined })
  await vigiar({ db, avisar: async (t) => avisos.push(t), agora: as(15, 9, 25), log: () => undefined })
  assert.deepStrictEqual(avisos, ['Coleta das 6h não rodou'])
  // ligado nos lugares certos
  assert.match(ler('.github/workflows/vigia-coleta.yml'), /cron: '25 \* \* \* \*'/)
  assert.match(ler('gcp/rotina.sh'), /vigia-coleta-rodar\.js --batida/)
  // 19/12: repositórios privados; nenhum job do Google pode baixar código do GitHub sem chave (parou a coleta e a rotina)
  for (const f of ['gcp/rotina.sh', 'gcp/robo-job.sh', 'functions/coleta-sp.sh', 'functions/publicar-coleta-sp.sh', '.github/workflows/robo-google.yml'])
    assert.doesNotMatch(ler(f), /codeload\.github\.com|raw\.githubusercontent\.com/, `${f} baixa do GitHub (repositório privado): use o balde (gcp/partida.sh)`)
  assert.match(ler('gcp/partida.sh'), /codigo%2Fnossotime\.tgz/)
  assert.match(ler('.github/workflows/codigo-google.yml'), /gs:\/\/timeoperacao-eb6d2-robo\/codigo\/nossotime\.tgz/)
  assert.ok(fs.existsSync(path.join(raiz, 'robo-telas/telas.mjs')), 'falta a cópia do robô de telas (robo-telas/)')
  // 16/12: o GitHub rodou o vigia 1 vez em 24 horas; a rotina do Google (toda hora) também confere
  assert.match(ler('gcp/rotina.sh'), /node vigia-coleta-rodar\.js\) \|\| true/, 'a rotina do Google tem que rodar o vigia da coleta toda hora')
  // 15/12: a varredura (35 min) não guardava nada no balde desde 11/12: a chave do começo vencia. Pega chave nova ao guardar.
  assert.match(ler('gcp/robo-job.sh'), /subir\(\) \{[^\n]*\n\s*TOK=\$\(token\)/, 'robo-job.sh: subir tem que pegar chave nova')
  assert.doesNotMatch(ler('gcp/robo-job.sh'), /curl -sf -X POST/, 'subir não pode falhar calado')
  assert.match(ler('functions/coleta-rodar.js'), /coleta_status\/por_onde\/\$\{ONDE\}/)
  // 15/12: a reserva atrasada do GitHub (rodou às 4h) achou que o Google tinha parado; a folga tem que ser de 26 horas
  assert.match(ler('functions/coleta-rodar.js'), /tempoDeColeta\(u\.em, Date\.now\(\)\) < 26 \* 3600e3/, 'reserva com menos de 26 horas dá alarme falso quando o GitHub atrasa')
})


teste('PNCP no limite (429) espera e tenta de novo; Transferências param antes do corte da coleta (dono 15/12)', async () => {
  const pncp = require('./pncp')
  const { f } = pncpFalso()
  let n429 = 0
  const esperas = []
  // os 2 primeiros pedidos de contratos voltam 429, como em 15/12
  const comLimite = async (url) => (/\/v1\/contratos/.test(url) && n429++ < 2 ? { status: 429, ok: false, headers: { get: () => null }, text: async () => 'Limite de requisições excedido' } : f(url))
  pncp._paraTeste({ fetch: comLimite, espera: async (ms) => { esperas.push(ms) } })
  const d = await pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora: Date.parse('2026-12-14T12:00:00Z') })
  assert.ok(d.total && d.total.quantos > 0, '429 derrubou a coleta do PNCP')
  assert.ok(esperas.includes(20000) && esperas.includes(40000), 'tem que esperar 20 s e 40 s depois do 429: ' + esperas.filter((x) => x >= 1000))
  // PNCP no limite o tempo todo: sem nenhum contrato lido, falha (e o último dado bom fica)
  pncp._paraTeste({ fetch: async (url) => (/\/v1\/contratos/.test(url) ? { status: 429, ok: false, headers: { get: () => '1' }, text: async () => '' } : f(url)), espera: async () => {} })
  await assert.rejects(pncp.coletarPncp(MACEIO, { cnpjEnte: ENTE, agora: Date.parse('2026-12-14T12:00:00Z') }), /429/)
  // Transferências: o prazo interno acaba antes do limite da coleta (75%), para gravar os meses lidos em vez de ser cortada
  assert.match(ler('functions/federal.js'), /limiteMs \? Math\.max\(60e3, Math\.round\(limiteMs \* 0\.75\)\)/)
})


/* ---------- 16/12 (dono): revisão das páginas 4 a 18 */
teste('Nutrição (SISVAN): lê o arquivo inteiro (não só o 1º pedaço), um download para todos e não trava (16/12)', async () => {
  const zlib = require('zlib')
  const { Readable } = require('stream')
  const sv = require('./sisvan')
  assert.doesNotMatch(ler('functions/sisvan.js'), /for await \(const \w+ of corpo\)/, 'ler o cabeçalho com "for await ... break" fecha o download (a Nutrição nunca teve dado)')
  const cab = '"CO_ACOMPANHAMENTO";"CO_MUNICIPIO_IBGE";"SG_UF";NU_FASE_VIDA;"DS_FASE_VIDA";"NU_COMPETENCIA";"CRI. IMC X IDADE";"ADO. IMC X IDADE";"CO_ESTADO_NUTRI_ADULTO";"CO_ESTADO_NUTRI_IDOSO";"CO_ESTADO_NUTRI_IMC_SEMGEST"'
  const linhas = [cab]
  for (let i = 0; i < 60000; i++) linhas.push(`"${(i * 2654435761) % 1e9}";` + (i % 3 === 0 ? '"270430";"AL";3;"5 anos a < 7 anos";"202303";"Obesidade";"";"";"";""' : i % 3 === 1 ? '"270030";"AL";7;"Adulto";"202304";"";"";"Eutrófico";"";""' : '"355030";"SP";7;"Adulto";"202304";"";"";"Obesidade";"";""'))
  const dadosZ = zlib.deflateRawSync(Buffer.from(linhas.join('\n') + '\n'))
  const nome = Buffer.from('sisvan.csv')
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt16LE(nome.length, 26); h.writeUInt16LE(0, 28)
  const zip = Buffer.concat([h, nome, dadosZ])
  assert.ok(zip.length > 3 * 16384, 'arquivo de teste pequeno demais')
  let aberturas = 0
  const abrir = async () => { aberturas++; const ped = []; for (let k = 0; k < zip.length; k += 4096) ped.push(zip.subarray(k, k + 4096)); return { ok: true, headers: { get: () => String(zip.length) }, body: Readable.from(ped) } }
  process.env.SISVAN_JUNTAR_MS = '20'
  const [mun, uf] = await Promise.all([sv.lerAnoJunto(2023, { tipo: 'municipio', codigo: '2704302', uf: 'AL' }, { abrir }), sv.lerAnoJunto(2023, { tipo: 'estado', codigo: '27', uf: 'AL' }, { abrir })])
  assert.strictEqual(mun.atendimentos, 20000, 'não contou todas as linhas da cidade: ' + mun.atendimentos)
  assert.strictEqual(mun.faixas.criancas.obesidade, 20000)
  assert.strictEqual(uf.atendimentos, 40000, 'estado tem que somar todas as cidades dele: ' + uf.atendimentos)
  assert.strictEqual(aberturas, 1, 'cada cliente baixou os 4,6 GB de novo: ' + aberturas)
  // arquivo que para de chegar: o vigia corta e dá erro claro, sem ficar preso até o limite da coleta
  process.env.SISVAN_VIGIA_MS = '30'; process.env.SISVAN_MAX_MIN = '0.002'
  const parado = async () => ({ ok: true, headers: { get: () => '999999999' }, body: new Readable({ read() {} }) })
  const t0 = Date.now()
  await assert.rejects(sv.lerAnoLugares(2023, [{ tipo: 'estado', codigo: '27', uf: 'AL' }], { abrir: parado }), /não termina/)
  assert.ok(Date.now() - t0 < 5000, 'leitura parada travou')
  delete process.env.SISVAN_VIGIA_MS; delete process.env.SISVAN_MAX_MIN
})

teste('Assistência (CadÚnico): famílias e pobreza vêm do mês mais novo publicado, nunca zero; reserva tenta amanhã (16/12)', async () => {
  const cu = require('./cadunico')
  const docs = [
    { anomes_s: '202611', codigo_ibge: '270430', cadunico_tot_fam_i: 0, cadunico_tot_fam_ext_pob_i: 0, qtd_familias_beneficiarias_bolsa_familia_i: 105606, valor_repassado_bolsa_familia_f: 82547128 },
    { anomes_s: '202610', codigo_ibge: '270430', cadunico_tot_fam_i: 210000, cadunico_tot_pes_i: 500000, cadunico_tot_fam_pob_i: 30000, cadunico_tot_fam_ext_pob_i: 90000, qtd_familias_beneficiarias_bolsa_familia_i: 104007, valor_repassado_bolsa_familia_f: 81567295 },
    { anomes_s: '202609', codigo_ibge: '270430', cadunico_tot_fam_i: 209000, cadunico_tot_pes_i: 499000, cadunico_tot_fam_pob_i: 30500, cadunico_tot_fam_ext_pob_i: 100000, qtd_familias_beneficiarias_bolsa_familia_i: 104306, valor_repassado_bolsa_familia_f: 70855144 },
  ]
  const antes = global.fetch
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ response: { docs } }) })
  try {
    const d = await cu.coletarCadunico({ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' }, {})
    assert.strictEqual(d.ultimo.familias, 210000, 'famílias do CadÚnico zeradas quando o mês novo só tem Bolsa Família')
    assert.strictEqual(d.ultimo.extrema_pobreza, 90000)
    assert.strictEqual(d.ultimo.bolsa_familias, 105606, 'Bolsa Família tem que ser do mês mais novo')
    assert.ok(d.ultimo.cad_mes_rotulo && /outubro/.test(d.ultimo.cad_mes_rotulo), 'a tela tem que dizer de que mês são os números do CadÚnico')
    assert.strictEqual(d.variacao_extrema, -10)
    assert.ok(!d.tentar_amanha, 'dado completo não precisa tentar amanhã')
    // formato de dez/2026: o MDS tirou o total de famílias e publica pessoas em pobreza (perfil do Bolsa Família)
    const novos = [
      { anomes_s: '202611', codigo_ibge: '270430', qtd_familias_beneficiarias_bolsa_familia_i: 105606, valor_repassado_bolsa_familia_f: 82547128, cadun_qtd_familias_cadastradas_pobreza_pbf_i: 109527 },
      { anomes_s: '202610', codigo_ibge: '270430', qtd_familias_beneficiarias_bolsa_familia_i: 106811, valor_repassado_bolsa_familia_f: 83433480, cadun_qtd_familias_cadastradas_pobreza_pbf_i: 108641, cadunico_tot_pes_ext_pob_pbf_i: 180788, cadunico_tot_pes_pob_pbf_i: 41836, cadunico_tot_pes_pob_e_ext_pob_pbf_i: 222624 },
      { anomes_s: '202609', codigo_ibge: '270430', qtd_familias_beneficiarias_bolsa_familia_i: 104306, valor_repassado_bolsa_familia_f: 70855144, cadun_qtd_familias_cadastradas_pobreza_pbf_i: 108000, cadunico_tot_pes_ext_pob_pbf_i: 182660, cadunico_tot_pes_pob_pbf_i: 42444, cadunico_tot_pes_pob_e_ext_pob_pbf_i: 225104 },
    ]
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ response: { docs: novos } }) })
    const e = await cu.coletarCadunico({ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' }, {})
    assert.strictEqual(e.ultimo.medida, 'pessoas', 'formato novo do MDS não reconhecido: a tela mostrava zero')
    assert.strictEqual(e.ultimo.extrema_pobreza, 180788)
    assert.strictEqual(e.ultimo.familias, 108641, 'famílias e pessoas têm que ser do mesmo mês')
    assert.ok(e.variacao_extrema != null && e.variacao_extrema < 0)
    assert.ok(ler('functions/cadunico.js').includes('cadunico_tot_pes_ext_pob_pbf_i'), 'robô sem os campos novos do MDS')
  } finally { global.fetch = antes }
  const { precisaColetar } = require('./coleta')
  const f = { intervaloDias: 7 }, agora = Date.now()
  assert.strictEqual(precisaColetar(f, { coletado_em: agora - 864e5 }, agora), false)
  assert.strictEqual(precisaColetar(f, { coletado_em: agora - 864e5, tentar_amanha: true }, agora), true, 'dado da reserva ficava 7 dias sem tentar o MDS de novo')
  assert.strictEqual(precisaColetar(f, { coletado_em: agora - 864e5, parcial: true }, agora), true, 'cidades pela metade ficavam 7 dias sem continuar')
  assert.strictEqual(precisaColetar(f, { coletado_em: agora - 864e5, erro: 'x' }, agora), true)
})

teste('Tudo dentro do Brasil: botão, WhatsApp, reserva e qualquer fonte nova coletam só em São Paulo (dono 16/12)', () => {
  // telas: o botão chama a função de São Paulo
  const telas = []
  const andar = (d) => { for (const n of fs.readdirSync(path.join(raiz, d))) { const p = path.join(d, n); if (fs.statSync(path.join(raiz, p)).isDirectory()) andar(p); else if (/\.(tsx?|js)$/.test(n)) telas.push(p) } }
  andar('src')
  for (const t of telas) {
    // região de cada endereço do botão: tem que ser São Paulo
    for (const m of ler(t).matchAll(/'https:\/\/([a-z0-9-]+)-timeoperacao-eb6d2\.cloudfunctions\.net\/(atualizarDados|coletaDados)'/g)) {
      assert.strictEqual(m[1], 'southamerica-east1', `${t}: botão Atualizar apontando para fora do Brasil (${m[1]})`)
    }
  }
  assert.match(ler('src/telas/DadosTela.tsx'), /^const URL_ATUALIZAR = 'https:\/\/southamerica-east1-timeoperacao-eb6d2\.cloudfunctions\.net\/atualizarDados'$/m, 'tela Dados públicos sem o botão de São Paulo')
  // publicação: atualizarDados só em São Paulo, com NA_BRASIL=1
  for (const sh of fs.readdirSync(path.join(raiz, 'functions')).filter((n) => /\.sh$/.test(n))) {
    const c = ler(`functions/${sh}`).replace(/\\\n/g, ' ')
    for (const m of c.matchAll(/gcloud functions deploy (atualizarDados|coletaDados)[^\n]*/g)) {
      if (sh === 'publicar-coleta.sh') continue // antigo: sai antes de publicar (exit 0 no começo)
      assert.match(m[0], /--region=southamerica-east1/, `${sh}: ${m[1]} publicado fora do Brasil`)
      assert.match(m[0], /NA_BRASIL=1|VARS_BR/, `${sh}: ${m[1]} sem NA_BRASIL=1`)
    }
  }
  assert.match(ler('functions/publicar-coleta.sh'), /^[^#\n]*exit 0/m, 'script antigo publicaria a coleta nos Estados Unidos')
  assert.match(ler('functions/publicar-coleta-sp.sh'), /REG=southamerica-east1/)
  // WhatsApp e reserva do GitHub: pedem a São Paulo, não coletam onde estão
  const w = ler('functions/whatsapp.js')
  assert.doesNotMatch(w, /coletarFonteAgora|\.rodada\(|coletarInstituicao/, 'WhatsApp coletando nos Estados Unidos')
  assert.match(w, /atualizarNoBrasil\(/)
  const y = ler('.github/workflows/coleta-dados.yml')
  assert.match(y, /SO_DECIDIR: '1'/, 'reserva do GitHub coletando fora do Brasil')
  assert.match(y, /gcloud run jobs execute coleta-dados-sp --region=southamerica-east1/)
  assert.doesNotMatch(y.replace(/- id: decidir[\s\S]*?SO_DECIDIR: '1'/, ''), /node coleta-rodar\.js/, 'reserva do GitHub coletando fora do Brasil')
  const r = ler('functions/coleta-rodar.js')
  assert.match(r, /!process\.env\.CLOUD_RUN_JOB && process\.env\.SO_DECIDIR !== '1' && process\.env\.FORA_DO_BRASIL !== '1'/, 'coleta-rodar.js sem a trava de fora do Brasil')
  const c = ler('functions/coleta.js')
  assert.match(c, /functions\.http\('coletaDados'[\s\S]{0,200}if \(!naBrasil\(\)\)/, 'coletaDados roda fora do Brasil')
  // fonte nova: todo arquivo que busca em site do governo só pode ser usado pelo motor da coleta (que só roda em São Paulo)
  const HOST = /https?:\/\/[a-z0-9.-]*(\.gov\.br|saude|datasus|ckan\.saude)/
  const arquivos = fs.readdirSync(path.join(raiz, 'functions')).filter((n) => /\.js$/.test(n) && !/^testar-|^sondar-|^conferir-/.test(n))
  const coletores = new Set(arquivos.filter((n) => HOST.test(ler(`functions/${n}`))).map((n) => n.replace(/\.js$/, '')))
  // quem pode usar um coletor: o próprio motor e os coletores, a coleta de São Paulo, a conferência e a análise (só leem funções puras)
  const motor = new Set(['coleta'])
  for (let mudou = true; mudou;) { mudou = false; for (const k of [...motor]) { if (!fs.existsSync(path.join(raiz, `functions/${k}.js`))) continue; for (const m of ler(`functions/${k}.js`).matchAll(/require\('\.\/([\w-]+)'\)/g)) if (!motor.has(m[1])) { motor.add(m[1]); mudou = true } } }
  const PODE = new Set([...coletores, ...motor, 'coleta-rodar', 'conferencia-coleta', 'ia', 'ia-federais', 'alertas', 'alertas-federais', 'index', 'whatsapp', 'arquivo', 'cobrancas', 'repeticoes', 'pergunta-projeto',
    // 19/12: pni-mes.js é o processo separado que o próprio pni.js abre (fork) dentro da coleta de São Paulo
    'pni-mes',
    // 20/12: coleta-filho.js é o processo separado que o próprio motor (coleta.js, noFilho) abre no job de São Paulo
    'coleta-filho',
    // 22/12: portal-amostra.js só roda dentro do job de São Paulo (coleta-sp.sh com AMOSTRA_PORTAL=1; fora dele, sai)
    'portal-amostra',
    // 28/12: robô dos municípios, de carona na coleta de São Paulo (coleta-rodar.js abre; sozinho, sai: conferido logo abaixo)
    'municipios', 'municipios-carona',
    // 29/12: diarios-antigos.js só lê dentro dos jobs de São Paulo, pelo nome do job (conferido logo abaixo)
    'diarios-antigos'])
  assert.match(ler('functions/diarios-antigos.js'), /const EM_SAO_PAULO = \['pente-fino-sp', 'coleta-dados-sp'\]/)
  assert.match(ler('functions/diarios-antigos.js'), /if \(!falta && !EM_SAO_PAULO\.includes\(process\.env\.CLOUD_RUN_JOB\)\) \{[^\n]*process\.exit\(1\)/, 'os diários antigos seriam lidos fora do Brasil')
  assert.match(ler('functions/municipios-carona.js'), /if \(!process\.env\.CLOUD_RUN_JOB \|\| !process\.send\) \{[^\n]*process\.exit\(1\)/, 'o robô dos municípios roda fora do Brasil')
  for (const n of arquivos) {
    const txt = ler(`functions/${n}`)
    for (const m of txt.matchAll(/require\('\.\/([\w-]+)'\)/g)) {
      if (coletores.has(m[1])) assert.ok(PODE.has(n.replace(/\.js$/, '')), `functions/${n} usa o coletor ${m[1]} fora do motor da coleta (rodaria fora do Brasil)`)
    }
    const semComent = txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    if (n !== 'coleta.js' && n !== 'coleta-rodar.js') assert.doesNotMatch(semComent, /\b(coletarFonteAgora|coletarInstituicao|rodada)\(/, `functions/${n} roda a coleta fora do motor de São Paulo`)
  }
  // todo coletor novo tem que estar ligado no motor (senão ninguém o roda em São Paulo)
  for (const k of coletores) if (!['coleta', 'tabnet', 'cobrancas', 'arquivo', 'repeticoes', 'semanal', 'whatsapp', 'ia'].includes(k)) {
    assert.ok(c.includes(`require('./${k}')`) || [...coletores].some((o) => o !== k && ler(`functions/${o}.js`).includes(`require('./${k}')`)), `coletor ${k} não está no motor da coleta`)
  }
})

teste('Vacinação: cobertura usa o último ano COMPLETO de nascidos e lê os meses que faltam no dia seguinte (16/12)', () => {
  const { anoCompletoSinasc } = require('./pni')
  const sn = [{ ano: 2022, nascidos: 13200 }, { ano: 2023, nascidos: 13100 }, { ano: 2024, nascidos: 12900 }, { ano: 2025, nascidos: 12971 }, { ano: 2026, nascidos: 8177 }]
  assert.strictEqual(sn[anoCompletoSinasc(sn)].ano, 2025, 'ano pela metade (2026) virou base da cobertura: deu 150%')
  assert.strictEqual(sn[anoCompletoSinasc(sn.slice(0, 4))].ano, 2025)
  // dose em código (arquivo de 2026): 38 é reforço (não 3ª dose), 9 é dose única, VFA é febre amarela
  const { doseTexto, VACINAS } = require('./pni')
  const conta = (sigla, cod) => VACINAS.filter((k) => k.busca.test(sigla.toLowerCase()) && k.dose.test(doseTexto(cod).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase())).map((k) => k.id)
  assert.deepStrictEqual(conta('PENTA', '38'), [], 'reforço (código 38) contava como 3ª dose da Penta')
  assert.deepStrictEqual(conta('PENTA', '3'), ['penta'])
  assert.deepStrictEqual(conta('BCG', '9'), ['bcg'], 'BCG dose única (código 9) não contava')
  assert.deepStrictEqual(conta('VFA', '9'), ['febre_amarela'], 'febre amarela (VFA) ficava sem número')
  assert.deepStrictEqual(conta('VFA', '38'), [], 'reforço da febre amarela não é a dose da cobertura')
  assert.deepStrictEqual(conta('ROTA', '2'), ['rotavirus'])
  for (const c of ['32', '39', '99']) assert.deepStrictEqual(conta('PENTA', c), [], `código ${c} contava como dose da Penta`)
  const pni = ler('functions/pni.js')
  assert.match(pni, /faltando\.length \? \{ parcial: true \}/, 'meses de vacinação por ler esperavam 7 dias (ficou só janeiro a março)')
  const tela = ler('src/telas/DadosTela.tsx')
  assert.match(tela, /crianças esperadas nesse período/, 'tela da vacinação sem a conta da cobertura')
  assert.match(tela, /Acima de 100% quer dizer/, 'tela da vacinação sem explicar cobertura acima de 100%')
})

teste('Transparência: todo quadro das páginas 4 a 18 diz a que período e lugar os números se referem (dono 16/12)', () => {
  const ref = ler('src/telas/Referente.tsx')
  for (const campo of ['periodo_rotulo', 'mes_rotulo', 'competencia', 'mes_mais_novo', 'ate_mes', 'local_nome']) assert.ok(ref.includes(campo), `Referente sem o campo ${campo}`)
  // toda tela que mostra "Coletado" (inclusive as que vierem): CAUC, Obras e as próximas também
  const comColeta = fs.readdirSync(path.join(raiz, 'src/telas')).filter((n) => /\.tsx$/.test(n) && /<span>Coletado/.test(ler(`src/telas/${n}`))).map((n) => n.replace(/\.tsx$/, ''))
  for (const t of ['DadosTela', 'RecursosFederais', 'ComprasContratos', 'EducacaoMerenda', 'RaioxSaude', 'EmpregoFormal', 'SegurancaPublica', 'Cauc', 'ObrasFederais']) assert.ok(comColeta.includes(t), `${t}.tsx sumiu da conferência`)
  for (const t of comColeta) {
    const c = ler(`src/telas/${t}.tsx`)
    assert.match(c, /<Referente d=/, `${t}.tsx sem a linha "Referente a ..."`)
    // toda linha "Coletado ..." tem o "Referente a" logo antes
    const linhas = c.split('\n')
    linhas.forEach((l, k) => { if (/<span>Coletado/.test(l) && !/<Referente/.test(l)) assert.ok(/<Referente/.test(linhas[k - 1] || ''), `${t}.tsx linha ${k + 1}: "Coletado em" sem o período ao lado`) })
  }
  // o motor grava o lugar em toda fonte
  assert.match(ler('functions/coleta.js'), /local_nome: lugar\.tipo === 'municipio'/, 'coleta parou de gravar o lugar de cada dado')
})

/* ---------- Item 1 da varredura (dono 16/12): CAUC do Tesouro */
const CAB_CAUC_M = ['1.1', '1.2', '1.3', '1.4', '1.5', '2.1.1', '2.1.2', '3.1.1', '3.1.2', '3.2.1', '3.2.2', '3.2.3', '3.2.4', '3.3', '3.4.1', '3.4.2', '3.5', '3.6', '3.7', '4.1', '4.2', '5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '5.7']
const CAB_CAUC_E = [...CAB_CAUC_M.slice(0, 21), '4.3', ...CAB_CAUC_M.slice(21), '5.8']
function csvCauc({ data, tipo, linhas, extras = 0 }) {
  const cab = ['UF', 'Nome do Ente Federado', 'Código IBGE', 'Código SIAFI', 'Região', 'População', 'Fonte', ...(tipo === 'estado' ? CAB_CAUC_E : CAB_CAUC_M)]
  const q = (v) => `"${v}"`
  const out = [`"Data da Pesquisa: ${data}"`, `"Tipo de Ente: ${tipo === 'estado' ? 'Estados e DF' : 'Municípios'}"`, '"Abrangência: CNPJ principal dos Entes Federados"', cab.map(q).join(';')]
  for (const l of linhas) out.push(l.map(q).join(';'))
  for (let i = 0; i < extras; i++) out.push(['XX', `Cidade ${i}`, String(1000000 + i), '1', 'NE', '1000', '', ...CAB_CAUC_M.map(() => '30/01/27')].map(q).join(';'))
  return Buffer.from(out.join('\r\n'), 'latin1')
}
// linhas reais de 15/12 (Maceió) e 16/12 (Alagoas), conferidas no Tesouro Transparente
const MACEIO_CAUC = ['AL', 'Maceió', '2704302', '2785', 'NE', '932608', '', '21/02/27', 'Desabilitado', '20/12/26', '15/12/26', '15/12/26', '15/12/26', '15/12/26', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/04/27', '31/12/26', '31/03/27', '15/12/26', '15/12/26', '15/12/26', '30/04/27', '28/05/27', '30/01/27', '15/12/26', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/01/27']
const ALAGOAS_CAUC = ['AL', 'Alagoas', '27', 'AL', 'NE', '3120922', '', '!', '16/12/26', '01/01/27', '16/12/26', '!', '16/12/26', '16/12/26', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '!', '!', '30/04/27', '31/12/26', '31/03/27', '16/12/26', '16/12/26', '16/12/26', '31/05/27', '26/01/27', '16/12/26', '30/01/27', '16/12/26', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/01/27', '30/04/27']

teste('CAUC: lê a planilha do Tesouro (Latin-1, aspas, 3 linhas antes do cabeçalho) e acha Maceió liberada', async () => {
  const cauc = require('./cauc')
  const p = cauc.lerPlanilha(csvCauc({ data: '15/12/2026', tipo: 'municipio', linhas: [MACEIO_CAUC], extras: 5000 }), 'municipio')
  assert.strictEqual(p.data, '2026-12-15'); assert.strictEqual(p.codigos.length, 28)
  const d = cauc.montar(p.entes.get('2704302'), p.data, p.codigos, null)
  assert.strictEqual(d.liberado, true); assert.strictEqual(d.pendentes, 0); assert.strictEqual(d.ente, 'Maceió')
  assert.strictEqual(d.itens.find((i) => i.codigo === '1.2').situacao, 'desabilitado')
  assert.strictEqual(d.itens.find((i) => i.codigo === '1.4').situacao, 'em_dia', 'data de hoje = conferido hoje, não "vence hoje"')
  assert.strictEqual(d.itens.find((i) => i.codigo === '3.4.1').situacao, 'em_dia', 'matriz até 31/12 (16 dias) ainda não é "vence logo"')
  assert.strictEqual(cauc.situacao('31/12/26', '2026-12-15').situacao, 'em_dia', '16 dias não é "vence logo"')
  assert.strictEqual(cauc.situacao('20/12/26', '2026-12-15').situacao, 'vence_logo')
  assert.strictEqual(cauc.situacao('13/12/26', '2026-12-15').situacao, 'em_dia', 'conferência de 2 dias antes (fim de semana) não é vencido')
  assert.strictEqual(cauc.situacao('01/12/26', '2026-12-15').situacao, 'vencido')
})

teste('CAUC: Alagoas com 4 pendências, desde quando, área de cada uma e avisos sem repetir', async () => {
  const cauc = require('./cauc')
  const alertas = require('./alertas')
  const p = cauc.lerPlanilha(csvCauc({ data: '16/12/2026', tipo: 'estado', linhas: [ALAGOAS_CAUC], extras: 30 }), 'estado')
  const d1 = cauc.montar(p.entes.get('27'), p.data, p.codigos, null)
  assert.strictEqual(d1.pendentes, 4); assert.strictEqual(d1.liberado, false)
  assert.deepStrictEqual(d1.itens.filter((i) => i.situacao === 'pendente').map((i) => i.codigo), ['1.1', '1.5', '3.2.3', '3.2.4'])
  assert.strictEqual(d1.itens.find((i) => i.codigo === '3.2.4').area, 'saude'); assert.strictEqual(d1.itens.find((i) => i.codigo === '3.2.3').area, 'educacao')
  assert.ok(d1.itens.some((i) => i.codigo === '5.8') && d1.itens.some((i) => i.codigo === '4.3'), 'estado tem 4.3 e 5.8')
  // no dia seguinte, a pendência continua: lembra desde quando
  const d2 = cauc.montar(p.entes.get('27'), '2026-12-20', p.codigos, d1)
  assert.strictEqual(d2.itens.find((i) => i.codigo === '1.1').pendente_desde, '2026-12-16'); assert.strictEqual(d2.itens.find((i) => i.codigo === '1.1').dias_pendente, 4)
  // avisa na primeira coleta (sem dado antigo) e a ref não muda no dia seguinte (não repete)
  const inst = 'gov-al-cauc'
  const n1 = await alertas.gerarAlertas(inst, 'cauc', null, d1)
  assert.ok(n1 >= 4, 'tem que avisar as 4 pendências já na primeira coleta: ' + n1)
  const n2 = await alertas.gerarAlertas(inst, 'cauc', { ...d1, coletado_em: 1 }, d2)
  // em 20/12 só entra o aviso novo da matriz do mês (vale até 31/12, faltam 11 dias); as pendências não repetem
  assert.strictEqual(n2, 1, 'a mesma pendência não pode avisar de novo')
  assert.ok(dados.instituicoes_extensoes[inst].alertas_recursos['cauc-vence-3_4_1-2026-12-31'], 'faltou o aviso da matriz que vence em 11 dias')
  const salvos = Object.values(dados.instituicoes_extensoes[inst].alertas_recursos)
  const saude = salvos.find((a) => a.ref === 'cauc-3.2.4-2026-12-16')
  assert.ok(saude && saude.area === 'saude' && /não recebe convênio/.test(saude.texto), 'aviso do SIOPS vai para a Saúde com a frase do que trava')
  // tudo resolvido: aviso de "tudo em dia" uma vez
  const ok = cauc.montar({ ...p.entes.get('27'), valores: Object.fromEntries(p.codigos.map((c) => [c, '30/01/27'])) }, '2026-12-22', p.codigos, d2)
  assert.strictEqual(ok.liberado, true)
  assert.strictEqual(await alertas.gerarAlertas(inst, 'cauc', { ...d2, coletado_em: 1 }, ok), 1)
})

teste('CAUC: formato mudado, planilha curta ou cliente ausente dá erro claro (o último dado bom continua)', async () => {
  const cauc = require('./cauc')
  assert.throws(() => cauc.lerPlanilha(Buffer.from('<html>erro</html>'), 'municipio'), /mudou o formato do CAUC/)
  assert.throws(() => cauc.lerPlanilha(csvCauc({ data: '15/12/2026', tipo: 'municipio', linhas: [MACEIO_CAUC] }), 'municipio'), /veio incompleta/)
  const sem = csvCauc({ data: '15/12/2026', tipo: 'municipio', linhas: [MACEIO_CAUC], extras: 5000 }).toString('latin1').replace('Data da Pesquisa: 15/12/2026', 'Pesquisa')
  assert.throws(() => cauc.lerPlanilha(Buffer.from(sem, 'latin1'), 'municipio'), /sem a data da pesquisa/)
  cauc.esquecer()
  cauc._paraTeste({ baixar: async () => csvCauc({ data: '15/12/2026', tipo: 'municipio', linhas: [MACEIO_CAUC], extras: 5000 }) })
  await assert.rejects(cauc.coletarCauc({ tipo: 'municipio', codigo: '2700300', nome: 'Arapiraca' }), /Não achei Arapiraca/)
  const d = await cauc.coletarCauc({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió' })
  assert.strictEqual(d.liberado, true)
  // ligado nos lugares certos: coleta, botão Atualizar agora, análise e conferência
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((f) => f.id === 'cauc'), 'cauc fora da coleta')
  assert.deepStrictEqual(coleta.QUADROS.cauc, ['cauc']); assert.deepStrictEqual(ia.QUADROS.cauc, ['cauc'])
  assert.match(ler('functions/conferencia-coleta.js'), /'seguranca_sinesp', 'cauc'[^\]]*\]\) dados\[id\]/)
})

/* ---------- Item 2 da varredura (dono 16/12): obras federais do Obrasgov.br */
function obrasFalso({ projetos, geos, execs = {}, formato = 'ok' }) {
  const pedidos = []
  const f = async (url) => {
    pedidos.push(url)
    const u = new URL(url)
    const pag = Number(u.searchParams.get('pagina') || 1), tam = Number(u.searchParams.get('tamanho_da_pagina') || 50)
    const pagina = (l) => ({ data: l.slice((pag - 1) * tam, pag * tam), total_pages: Math.max(1, Math.ceil(l.length / tam)), total_items: l.length, page_number: pag, page_size: tam })
    let corpo
    if (formato === 'torto') corpo = { resultado: [] }
    else if (u.pathname.endsWith('/projeto-investimento')) corpo = pagina(projetos)
    else if (u.pathname.endsWith('/geometria')) corpo = pagina(geos)
    else if (u.pathname.endsWith('/execucao-fisica')) corpo = pagina(execs[u.searchParams.get('id_projeto_investimento')] || [])
    return { ok: true, status: 200, json: async () => corpo }
  }
  return { f, pedidos }
}
const PROJ = (id, nome, situacao, extra = {}) => ({ id_projeto_investimento: id, desc_nome: nome, situacao, uf_principal: 'AL', especie_intervencao: 'Construção',
  dt_inicial_prevista: '2024-01-10', dt_final_prevista: '2025-06-30', investimentos_previstos: [{ vl_investimento_previsto: 1000000, desc_nome_fonte_recurso: 'Federal' }],
  repassadores: [{ organizacao_repassador: 'FNDE' }], tomadores: [{ organizacao_tomador: 'MUNICIPIO DE MACEIO', cnpj_tomador: '12.200.135/0001-80' }], ...extra })

teste('Obras federais: só as obras da cidade (mapa ou CNPJ), paradas primeiro, área certa e % feito', async () => {
  const obras = require('./obras')
  const projetos = [
    PROJ('1', 'Construção de creche Proinfância', 'Paralisada'),
    PROJ('2', 'UBS do bairro Jacintinho', 'Em execução', { repassadores: [{ organizacao_repassador: 'Fundo Nacional de Saúde' }], dt_final_prevista: '2027-12-31' }),
    PROJ('3', 'Pavimentação em Arapiraca', 'Em execução', { tomadores: [{ organizacao_tomador: 'MUNICIPIO DE ARAPIRACA', cnpj_tomador: '12.198.693/0001-58' }] }),
    PROJ('4', 'Quadra escolar coberta', 'Em execução', { tomadores: [] }), // sem mapa e sem CNPJ da prefeitura: fica fora da cidade
    PROJ('5', 'Sistema de esgoto', 'Em execução'), // sem mapa, mas a prefeitura é a tomadora: entra; prazo vencido = atrasada
    PROJ('6', 'Escola concluída', 'Concluída'),
  ]
  const geos = [{ id_projeto_investimento: '1', cod_ibge: 2704302, no_municipio: 'Maceió' }, { id_projeto_investimento: '2', cod_ibge: 2704302, no_municipio: 'Maceió' },
    { id_projeto_investimento: '3', cod_ibge: 2700300, no_municipio: 'Arapiraca' }, { id_projeto_investimento: '6', cod_ibge: 2704302, no_municipio: 'Maceió' }]
  const { f } = obrasFalso({ projetos, geos, execs: { 1: [{ percentual_execucao_fisica: 38.5, dt_atualizacao_execucao: '2026-03-01', motivos: [{ descricao_motivo: 'Abandono da empresa' }] }], 2: [{ percentual_execucao_fisica: 140 }] } })
  obras._paraTeste({ fetch: f, espera: async () => {}, agora: '2026-12-16T12:00:00Z' })
  const d = await obras.coletarObras({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { cnpjEnte: '12200135000180' })
  assert.deepStrictEqual(d.obras.map((o) => o.id), ['1', '5', '2', '6'], 'ordem: parada, atrasada, em execução, concluída; Arapiraca e a quadra sem dono ficam fora')
  const creche = d.obras[0]
  assert.strictEqual(creche.area, 'educacao'); assert.strictEqual(creche.percentual, 38.5); assert.deepStrictEqual(creche.motivos, ['Abandono da empresa'])
  assert.strictEqual(d.obras.find((o) => o.id === '2').area, 'saude'); assert.strictEqual(d.obras.find((o) => o.id === '2').percentual, 100, '% acima de 100 vira 100')
  assert.strictEqual(d.obras.find((o) => o.id === '5').area, 'saneamento'); assert.strictEqual(d.obras.find((o) => o.id === '5').atrasada, true)
  assert.strictEqual(d.total.paradas, 1); assert.strictEqual(d.total.valor_parado, 1000000); assert.strictEqual(d.total.quantas, 4)
  // estado: todas, com o resumo das cidades
  const e = await obras.coletarObras({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, {})
  assert.strictEqual(e.obras.length, 6); assert.strictEqual(e.cidades[0].nome, 'Maceió'); assert.strictEqual(e.cidades[0].paradas, 1)
})

teste('Obras federais: formato mudado ou estado sem obra dá erro claro; aviso quando a obra para ou passa do prazo, uma vez', async () => {
  const obras = require('./obras'), alertas = require('./alertas')
  obras._paraTeste({ fetch: obrasFalso({ projetos: [], geos: [], formato: 'torto' }).f, espera: async () => {} })
  await assert.rejects(obras.coletarObras({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, {}), /mudou o formato/)
  obras._paraTeste({ fetch: obrasFalso({ projetos: [], geos: [] }).f })
  await assert.rejects(obras.coletarObras({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, {}), /nenhuma obra de AL/)
  const antes = { coletado_em: 1, obras: [{ id: '1', nome: 'Creche', situacao: 'Em execução', area: 'educacao', valor: 1e6, cidades: ['Maceió'] }, { id: '2', nome: 'UBS', situacao: 'Em execução', area: 'saude', valor: 5e5, fim_previsto: '2026-12-10', atrasada: false }] }
  const depois = { obras: [{ ...antes.obras[0], situacao: 'Paralisada', percentual: 38, motivos: ['Abandono da empresa'] }, { ...antes.obras[1], atrasada: true }, { id: '9', nome: 'Nova', situacao: 'Paralisada', area: 'outros', valor: 1 }] }
  const inst = 'pref-obras'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'obras_federais', antes, depois), 2, 'obra nova na lista não é "parou agora"')
  assert.strictEqual(await alertas.gerarAlertas(inst, 'obras_federais', antes, depois), 0, 'não pode repetir')
  const a = dados.instituicoes_extensoes[inst].alertas_recursos['obra-1-Paralisada']
  assert.ok(a && a.area === 'educacao' && a.area_nome === 'Educação' && /Abandono da empresa/.test(a.texto) && /38% feita/.test(a.texto))
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((x) => x.id === 'obras_federais')); assert.deepStrictEqual(coleta.QUADROS.obras, ['obras_federais']); assert.deepStrictEqual(ia.QUADROS.obras, ['obras_federais'])
  assert.match(ler('functions/conferencia-coleta.js'), /'cauc', 'obras_federais'[^\]]*\]\) dados\[id\]/)
})

teste('Obras federais no Governo do Estado (dono 23/12): só avisa a obra com relação com o Estado; na prefeitura avisa todas', async () => {
  const obras = require('./obras'), alertas = require('./alertas')
  const P = (x) => ({ tomadores: [{ organizacao_tomador: 'MUNICIPIO DE ARAPIRACA' }], repassadores: [{ organizacao_repassador: 'Ministério das Cidades' }], investimentos_previstos: [{ desc_nome_fonte_recurso: 'Federal' }], ...x })
  assert.strictEqual(obras.temEstado(P()), false, 'convênio federal com município')
  assert.strictEqual(obras.temEstado(P({ investimentos_previstos: [{ desc_nome_fonte_recurso: 'Federal' }, { desc_nome_fonte_recurso: 'Estadual' }] })), true, 'tem dinheiro do Estado')
  assert.strictEqual(obras.temEstado(P({ repassadores: [{ organizacao_repassador: 'Secretaria de Estado da Infraestrutura' }] })), true)
  const O = (id, x) => ({ id, nome: 'Obra ' + id, situacao: 'Em execução', area: 'saude', valor: 1e6, cidades: ['Arapiraca'], ...x })
  const antes = { coletado_em: 1, obras: [O('1.27-01'), O('2.27-02', { do_estado: true }), O('3.27-03')] }
  const depois = { obras: [{ ...antes.obras[0], situacao: 'Paralisada' }, { ...antes.obras[1], situacao: 'Paralisada' }, { ...antes.obras[2], atrasada: true, fim_previsto: '2026-12-01' }] }
  // alerta antigo, de antes da regra
  await alertas.gerarAlertas('gov-obras', 'obras_federais', antes, depois)
  const nos = () => dados.instituicoes_extensoes['gov-obras'].alertas_recursos
  assert.strictEqual(Object.keys(nos()).length, 3)
  await alertas.gerarAlertas('gov-obras', 'obras_federais', antes, { ...depois, local: 'estado' })
  assert.deepStrictEqual(Object.entries(nos()).filter(([, a]) => !a.fora_do_alerta).map(([id]) => id), ['obra-2_27-02-Paralisada'], 'o antigo sem relação com o Estado sai das telas')
  assert.strictEqual(await alertas.gerarAlertas('gov-novo', 'obras_federais', antes, { ...depois, local: 'estado' }), 1)
  assert.strictEqual(await alertas.gerarAlertas('pref-novo', 'obras_federais', antes, { ...depois, local: 'cidade' }), 3)
  const L = require('./leitura'), d = (local) => ({ obras_federais: { local, coletado_em: 1, total: { paradas: 7 }, obras: [] } })
  const um = (local) => L.montar('obras', d(local), { hist: { '2026-12-01': { v: { paradas: 2 } } }, agora: Date.parse('2026-12-23T12:00:00Z') }).numeros[0]
  assert.strictEqual(um('estado').situacao, 'neutro'); assert.strictEqual(um('estado').valor, 7); assert.notStrictEqual(um('cidade').situacao, 'neutro')
})

// Item 3 (16/12): emendas PIX do Transferegov. Formato e números conferidos com Maceió de verdade (beneficiário 3932, plano 4855).
function pixFalso({ benef, planos, porPlano = {}, formato = 'ok' }) {
  const pedidos = []
  const pagina = (l) => ({ data: l, total_pages: 1, total_items: l.length, page_number: 1, page_size: l.length })
  const f = async (url) => {
    pedidos.push(url)
    const u = new URL(url), q = (k) => u.searchParams.get(k)
    if (formato === 'torto') return { ok: true, status: 200, json: async () => ({ itens: [] }) }
    let l = []
    if (u.pathname.endsWith('/beneficiarios-especiais')) l = benef
    else if (u.pathname.endsWith('/planos-acao-especiais')) l = planos.filter((p) => String(p.id_beneficiario) === q('id_beneficiario'))
    else if (u.pathname.endsWith('/executores-especiais')) l = (porPlano[q('id_plano_acao')] || {}).exec || []
    else if (u.pathname.endsWith('/empenhos-especiais')) l = (porPlano[q('id_plano_acao')] || {}).emp || []
    else if (u.pathname.endsWith('/documentos-habeis-especiais')) l = Object.values(porPlano).flatMap((x) => x.dh || []).filter((d) => String(d.id_empenho) === q('id_empenho'))
    else if (u.pathname.endsWith('/ordens-pagamentos-ordens-bancarias-especiais')) l = Object.values(porPlano).flatMap((x) => x.ob || []).filter((o) => String(o.id_dh) === q('id_dh'))
    else if (u.pathname.endsWith('/relatorios-gestao-novos-especiais')) l = Object.values(porPlano).flatMap((x) => x.rel || []).filter((r) => String(r.id_executor) === q('id_executor'))
    return { ok: true, status: 200, json: async () => pagina(l) }
  }
  return { f, pedidos }
}
const BENEF = [{ id_beneficiario: 3932, uf_beneficiario: 'AL', nome_beneficiario: 'MUNICIPIO DE MACEIO', cnpj_beneficiario: '12200135000180' },
  { id_beneficiario: 10290, uf_beneficiario: 'AL', nome_beneficiario: 'ESTADO DE ALAGOAS', cnpj_beneficiario: '12200176000176' },
  { id_beneficiario: 77, uf_beneficiario: 'AL', nome_beneficiario: 'MUNICIPIO DE ARAPIRACA', cnpj_beneficiario: '12198693000158' }]
const PLANO = (id, benef, extra = {}) => ({ id_plano_acao: id, codigo_plano_acao: `0903-${id}`, ano_plano_acao: 2025, situacao_plano_acao: 'CIENTE', id_beneficiario: benef,
  nome_parlamentar_emenda_plano_acao: 'Paulão', numero_emenda_parlamentar_plano_acao: '202029730007', valor_custeio_plano_acao: 0.0, valor_investimento_plano_acao: 100000.0,
  codigo_descricao_areas_politicas_publicas_plano_acao: '19-Ciência e Tecnologia / 572-Desenvolvimento Tecnológico e Engenharia', motivo_impedimento_plano_acao: null, nome_objeto: null, ...extra })
const PIX_PLANOS = [
  PLANO(4855, 3932),
  PLANO(98177, 3932, { ano_plano_acao: 2026, situacao_plano_acao: 'IMPEDIDO', nome_parlamentar_emenda_plano_acao: 'Dra. Eudócia', valor_investimento_plano_acao: 9527125, codigo_descricao_areas_politicas_publicas_plano_acao: null, nome_objeto: 'Custeio do Piso da Atenção Primária', motivo_impedimento_plano_acao: 'Plano de trabalho rejeitado' }),
  PLANO(75762, 3932, { nome_parlamentar_emenda_plano_acao: 'Rodrigo Cunha', valor_investimento_plano_acao: 4207136.67, codigo_descricao_areas_politicas_publicas_plano_acao: '15-Urbanismo / 451-Infra-Estrutura Urbana', nome_objeto: 'Áreas de lazer' }),
  PLANO(41494, 10290, { nome_parlamentar_emenda_plano_acao: 'Fernando Collor', valor_custeio_plano_acao: 4492809, valor_investimento_plano_acao: 892157, codigo_descricao_areas_politicas_publicas_plano_acao: '10-Saúde / 302-Assistência Hospitalar e Ambulatorial' }),
  PLANO(5000, 77, { situacao_plano_acao: 'IMPEDIDO', valor_investimento_plano_acao: 300000 }),
]
const PIX_POR_PLANO = {
  4855: { exec: [{ id_executor: 24004, nome_executor: 'Município de Maceió', objeto_executor: 'Modernização da gestão', id_plano_acao: 4855 }],
    emp: [{ id_empenho: 5233, valor_empenho: 100000.0, id_plano_acao: 4855 }], dh: [{ id_dh: 22920, valor_dh: 100000.0, id_empenho: 5233 }],
    ob: [{ id_op_ob: 1766, numero_ordem_bancaria: '2020OB801983', data_emissao_ob: '2020-12-24', id_dh: 22920 }],
    rel: [{ id_relatorio_gestao_novo: 28589, data_relatorio_gestao_novo: '2026-10-19', tipo_relatorio_gestao_novo: 'Final', valor_executado_relatorio_gestao_novo: 99889.78, valor_pendente_relatorio_gestao_novo: 110.22, situacao_relatorio_gestao_novo: 'Em elaboração', id_executor: 24004 }] },
  75762: { exec: [{ id_executor: 30001, nome_executor: 'Município de Maceió', id_plano_acao: 75762 }], emp: [{ id_empenho: 7001, valor_empenho: 4207136.67 }],
    dh: [{ id_dh: 8001, valor_dh: 2000000, id_empenho: 7001 }], ob: [{ numero_ordem_bancaria: '2025OB1', data_emissao_ob: '2025-11-03', id_dh: 8001 }] },
}

teste('Emendas PIX: planos da cidade, área pela função ou pelo objeto, pago só com ordem bancária, prestação de contas', async () => {
  const pix = require('./emendas-pix')
  const { f, pedidos } = pixFalso({ benef: BENEF, planos: PIX_PLANOS, porPlano: PIX_POR_PLANO })
  pix._paraTeste({ fetch: f, espera: async () => {} })
  const d = await pix.coletarEmendasPix({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { cnpjEnte: '12200135000180' })
  assert.strictEqual(d.beneficiario.id, 3932); assert.strictEqual(d.planos.length, 3, 'só os planos de Maceió'); assert.strictEqual(d.periodo_rotulo, 'planos de ação de 2025 a 2026')
  assert.deepStrictEqual(d.planos.map((p) => p.id), ['98177', '75762', '4855'], 'impedida primeiro, depois sem prestação de contas, depois as outras')
  const [imp, lazer, ti] = d.planos
  assert.strictEqual(imp.situacao, 'impedido'); assert.strictEqual(imp.area, 'saude', 'sem função: "Piso da Atenção Primária" é Saúde'); assert.strictEqual(imp.motivo, 'Plano de trabalho rejeitado')
  assert.ok(!pedidos.some((u) => /id_plano_acao=98177/.test(u)), 'plano impedido não gasta consulta de pagamento')
  assert.strictEqual(lazer.area, 'urbanismo'); assert.strictEqual(lazer.pago, 2000000); assert.strictEqual(lazer.prestacao, 'falta'); assert.strictEqual(lazer.pago_em, '2025-11-03')
  assert.strictEqual(ti.area, 'ciencia-e-tecnologia'); assert.strictEqual(ti.area_nome, 'Ciência e Tecnologia'); assert.strictEqual(ti.pago, 100000)
  assert.strictEqual(ti.prestacao, 'em_elaboracao'); assert.strictEqual(ti.relatorio.executado, 99889.78); assert.strictEqual(ti.executor, 'Município de Maceió')
  assert.strictEqual(d.resumo.impedidos, 1); assert.strictEqual(d.resumo.falta_prestar, 1); assert.strictEqual(d.resumo.pago, 2100000)
  assert.strictEqual(Math.round(d.resumo.valor), Math.round(9527125 + 4207136.67 + 100000))
  // estado: os planos do próprio Estado e quanto cada cidade recebeu
  const e = await pix.coletarEmendasPix({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, { cnpjEnte: '12200176000176', cidadesIbge: [{ codigo: '2704302', nome: 'Maceió' }, { codigo: '2700300', nome: 'Arapiraca' }] })
  assert.strictEqual(e.planos.length, 1); assert.strictEqual(e.planos[0].area, 'saude'); assert.strictEqual(e.planos[0].valor, 4492809 + 892157)
  assert.deepStrictEqual(e.cidades.map((c) => c.nome), ['Maceió', 'Arapiraca']); assert.strictEqual(e.cidades[1].impedidos, 1)
})

teste('Emendas PIX: formato mudado ou cliente ausente dá erro claro; pagamento sem tempo fica com o anterior; avisos uma vez', async () => {
  const pix = require('./emendas-pix'), alertas = require('./alertas')
  pix._paraTeste({ fetch: pixFalso({ benef: BENEF, planos: [], formato: 'torto' }).f, espera: async () => {} })
  await assert.rejects(pix.coletarEmendasPix({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, {}), /mudou o formato/)
  pix._paraTeste({ fetch: pixFalso({ benef: BENEF.slice(1), planos: PIX_PLANOS }).f })
  await assert.rejects(pix.coletarEmendasPix({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { cnpjEnte: '12200135000180' }), /Não achei Maceió/)
  // sem tempo: o pago vem da rodada anterior e o aviso diz que é parcial
  pix._paraTeste({ fetch: pixFalso({ benef: BENEF, planos: PIX_PLANOS, porPlano: PIX_POR_PLANO }).f })
  const antigo = { planos: [{ id: '75762', pago: 1500000, pago_em: '2025-10-01', executor: 'Município de Maceió', empenhado: 4207136.67, relatorio: null }] }
  const lento = await pix.coletarEmendasPix({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { cnpjEnte: '12200135000180', antigo, prazoMs: -1 })
  assert.strictEqual(lento.parcial, true); assert.strictEqual(lento.planos.find((p) => p.id === '75762').pago, 1500000)
  // avisos: pago novo (com as linhas de transparência), ficou impedido, recebeu e não prestou contas; nada repete
  const novo = await pix.coletarEmendasPix({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { cnpjEnte: '12200135000180' })
  const antes = { coletado_em: 1, planos: novo.planos.map((p) => (p.id === '75762' ? { ...p, pago: 1500000, prestacao: 'enviada' } : p.id === '98177' ? { ...p, situacao: 'ciente' } : p)) }
  const inst = 'pref-pix'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'emendas_pix', antes, novo), 3)
  assert.strictEqual(await alertas.gerarAlertas(inst, 'emendas_pix', antes, novo), 0, 'não pode repetir')
  const al = dados.instituicoes_extensoes[inst].alertas_recursos
  const pago = al['pix-75762-2000000']
  assert.ok(pago && pago.valor === 500000 && pago.area === 'urbanismo')
  assert.ok(pago.detalhes.some((l) => /^De onde veio: .*Rodrigo Cunha/.test(l)) && pago.detalhes.some((l) => /^Quem recebeu: Município de Maceió$/.test(l)) && pago.detalhes.some((l) => /^Total: /.test(l)) && pago.detalhes.some((l) => /^O que é: /.test(l)))
  assert.ok(/Plano de trabalho rejeitado/.test(al['pix-imp-98177-IMPEDIDO'].texto)); assert.ok(al['pix-prestar-75762'])
  assert.strictEqual(await alertas.gerarAlertas('pref-pix2', 'emendas_pix', null, novo), 0, 'primeira coleta não avisa')
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((x) => x.id === 'emendas_pix')); assert.deepStrictEqual(coleta.QUADROS.emendaspix, ['emendas_pix']); assert.deepStrictEqual(ia.QUADROS.emendaspix, ['emendas_pix'])
  assert.match(ler('functions/conferencia-coleta.js'), /'obras_federais', 'emendas_pix'[^\]]*\]\) dados\[id\]/)
})

// Item 4 (16/12): mortes violentas por bairro, do boletim mensal da SSP-AL (PDF). As linhas imitam o texto tirado do PDF
// (o pdfjs junta palavras na mesma altura; às vezes cola o número no nome: "RIO LARGO 2"). Números do boletim de abril de 2026.
const BAIRROS_1 = [['CRUZ DAS ALMAS', 0, 2], ['GARÇA TORTA', 0, 0], ['GUAXUMA', 0, 0], ['IPIOCA', 0, 5], ['JACARECICA', 0, 0], ['JARAGUÁ', 0, 0], ['JATIÚCA', 0, 2], ['MANGABEIRAS', 0, 0], ['PAJUÇARA', 0, 0], ['PESCARIA', 0, 0], ['PONTA VERDE', 0, 1], ['RIACHO DOCE', 0, 2]]
const BAIRROS_2 = [['BENEDITO BENTES', 10, 23], ['ANTARES', 1, 4], ['CIDADE UNIVERSITÁRIA', 3, 9], ['SANTOS DUMONT', 2, 6], ['CLIMA BOM', 1, 5]]
const BAIRROS_3 = [['TABULEIRO DO MARTINS', 3, 13], ['JACINTINHO', 4, 18], ['FEITOSA', 1, 6], ['SERRARIA', 1, 4], ['VERGEL DO LAGO', 2, 10], ['PONTAL DA BARRA', 0, 1], ['TRAPICHE DA BARRA', 2, 7]]
const ARAPIRACA = [['BAIXA GRANDE', 1, 4], ['CANAFÍSTULA', 0, 2], ['PRIMAVERA', 1, 3], ['OURO PRETO', 0, 1]]
function linhasBoletim({ trocar = false, maceioAno = 121, maceioMes = 30, extra = [] } = {}) {
  const l = (n, a, b) => (trocar ? `${n} ${b} ${a}` : `${n} ${a} ${b}`)
  const tab = (aisp, lista) => [`${aisp} AISP`, trocar ? 'BAIRRO JAN-ABR ABRIL' : 'BAIRRO ABRIL JAN-ABR', ...lista.map(([n, a, b]) => l(n, a, b)), l('TOTAL', lista.reduce((t, x) => t + x[1], 0), lista.reduce((t, x) => t + x[2], 0))]
  // Arapiraca: título "ARAPIRACA DETÉM CERCA DE..." e duas tabelas lado a lado, que o PDF junta numa linha só
  const ara = ['ARAPIRACA DETÉM CERCA DE 7% DAS MORTES DO ESTADO', trocar ? 'BAIRRO JAN-ABR ABRIL BAIRRO JAN-ABR ABRIL' : 'BAIRRO ABRIL JAN-ABR BAIRRO ABRIL JAN-ABR',
    `${l(...ARAPIRACA[0])} ${l(...ARAPIRACA[1])}`, `${l(...ARAPIRACA[2])} ${l(...ARAPIRACA[3])}`]
  return ['BOLETIM MENSAL CVLI ABRIL 2026', 'CVLI por RISP', '1ª RISP', 'CIDADE ABRIL JAN-ABR AISP', `MACEIÓ ${trocar ? `${maceioAno} ${maceioMes}` : `${maceioMes} ${maceioAno}`} 01ª a 08ª`, `${l('RIO LARGO', 2, 9)} 09ª`, `${l('BARRA DE SÃO MIGUEL', 3, 4)} 10ª`,
    '2ª RISP', `${l('ARAPIRACA', 2, 10)} 11ª`,
    'Bairros de Maceió', ...tab('1ª', BAIRROS_1), ...tab('2ª', BAIRROS_2), ...tab('3ª', BAIRROS_3), ...ara, ...extra, 'Homicídios por local', 'VIA PÚBLICA 20 70']
}
// O catálogo tem o boletim de abril de 2026 (b0) e o de abril de 2025 (b1), que dá a comparação com o ano anterior.
// O PDF falso de 2025 tem Maceió com 25 no mês e 125 no ano; o resto igual.
const NOMES_CVLI = ['boletim mensal cvli abril 2026', 'boletim mensal cvli abril 2025', 'boletim cvli mensal marco 2026', 'boletim mensal cvli setemrbo 2025']
function cvliFalso({ linhas, velho, nomes = NOMES_CVLI } = {}) {
  const pedidos = []
  const f = async (url) => {
    pedidos.push(url)
    if (/package_search/.test(url)) return { ok: true, status: 200, json: async () => ({ result: { results: [{ resources: nomes.map((n, k) => ({ name: n, format: 'PDF', url: `https://dados.al.gov.br/b${k}.pdf` })) }] } }) }
    const k = Number((url.match(/b(\d+)\.pdf$/) || [])[1] || 0)
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([k]).buffer }
  }
  return { f, pedidos, pdf: async (buf) => (buf[0] === 1 ? (velho || linhasBoletim({ maceioAno: 125, maceioMes: 25 })) : (linhas || linhasBoletim())) }
}
const M_CVLI = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }
const bairrosDe = (d, c) => (d.bairros_cidades.find((x) => x.chave === c) || {}).bairros

teste('Mortes por bairro: acha o boletim mais novo, lê bairros de Maceió e Arapiraca, cidades, e compara com o ano anterior', async () => {
  const cv = require('./cvli-bairros')
  cv._paraTeste({ enviados: async () => [] })
  assert.deepStrictEqual(cv.mesDoNome('boletim mensal cvli setemrbo 2025'), { ano: 2025, mes: 9 }); assert.deepStrictEqual(cv.mesDoNome('boletim cvli mensal marco 2026'), { ano: 2026, mes: 3 })
  assert.strictEqual(cv.mesDoNome('boletim anual cvli alagoas 2025'), null, 'boletim anual não é o mensal')
  const fake = cvliFalso()
  cv._paraTeste({ fetch: fake.f, pdf: fake.pdf })
  const d = await cv.coletarCvliBairros(M_CVLI, {})
  assert.ok(fake.pedidos.includes('https://dados.al.gov.br/b0.pdf'), 'baixa o de abril de 2026, o mais novo')
  assert.ok(fake.pedidos.includes('https://dados.al.gov.br/b1.pdf'), 'baixa o de abril de 2025 para comparar')
  assert.deepStrictEqual(d.bairros_cidades.map((c) => c.chave), ['maceio'], 'Prefeitura de Maceió vê só os bairros dela')
  const bm = bairrosDe(d, 'maceio')
  assert.strictEqual(bm.length, 24, 'TOTAL e linhas depois da tabela (homicídios por local) não entram')
  assert.deepStrictEqual(bm[0], { nome: 'Benedito Bentes', chave: 'benedito-bentes', aisp: '2ª', mes: 10, ano: 23, mes_ano_passado: 10, ano_ano_passado: 23 })
  assert.strictEqual(bm.find((b) => b.chave === 'cidade-universitaria').ano, 9, 'bairro que começa com "Cidade" não é o título da tabela das cidades')
  assert.strictEqual(cv.lerTabelas(['CVLI por RISP', 'CIDADE ABRIL/2026 JAN-ABR/2026 AISP', 'RIO LARGO 2 9 09ª']).cidades.length, 1)
  assert.strictEqual(bm.find((b) => b.chave === 'ipioca').ano, 5); assert.strictEqual(bm.find((b) => b.chave === 'jatiuca').nome, 'Jatiúca')
  const mc = d.bairros_cidades[0]
  assert.deepStrictEqual([mc.total.mes, mc.total.ano, mc.total.mes_ano_passado, mc.total.ano_ano_passado], [30, 121, 25, 125])
  assert.deepStrictEqual([d.cidade.mes, d.cidade.ano, d.cidade.ano_ano_passado], [30, 121, 125]); assert.strictEqual(d.comparado_com, 'abril de 2025')
  assert.strictEqual(d.mes_rotulo, 'abril de 2026'); assert.strictEqual(d.periodo_rotulo, 'janeiro a abril de 2026')
  assert.deepStrictEqual(mc.aisps.map((a) => [a.aisp, a.ano]), [['1ª', 12], ['2ª', 47], ['3ª', 59]])
  // colunas na outra ordem (acumulado primeiro): a leitura acerta sozinha, inclusive nas tabelas lado a lado
  cv._paraTeste({ pdf: cvliFalso({ linhas: linhasBoletim({ trocar: true }), velho: linhasBoletim({ trocar: true, maceioAno: 125, maceioMes: 25 }) }).pdf })
  const t = await cv.coletarCvliBairros(M_CVLI, {})
  assert.deepStrictEqual(bairrosDe(t, 'maceio')[0], bm[0])
  // Arapiraca: bairros das tabelas lado a lado
  cv._paraTeste({ pdf: fake.pdf })
  const ar = await cv.coletarCvliBairros({ tipo: 'municipio', codigo: '2700300', nome: 'Arapiraca', uf: 'AL' }, {})
  assert.deepStrictEqual(bairrosDe(ar, 'arapiraca').map((b) => [b.nome, b.mes, b.ano]), [['Baixa Grande', 1, 4], ['Primavera', 1, 3], ['Canafístula', 0, 2], ['Ouro Preto', 0, 1]])
  assert.strictEqual(ar.bairros_cidades[0].total.ano, 10); assert.strictEqual(ar.aviso, undefined)
  // Governo: as cidades, o estado e os bairros das duas cidades
  const e = await cv.coletarCvliBairros({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, {})
  assert.deepStrictEqual(e.cidades.map((c) => [c.nome, c.ano]), [['Maceió', 121], ['Arapiraca', 10], ['Rio Largo', 9], ['Barra de São Miguel', 4]])
  assert.deepStrictEqual([e.estado.mes, e.estado.ano, e.estado.mes_ano_passado, e.estado.ano_ano_passado], [37, 144, 32, 148])
  assert.deepStrictEqual(e.bairros_cidades.map((c) => c.chave), ['maceio', 'arapiraca'])
  // outra cidade: só o total dela, com aviso
  const rl = await cv.coletarCvliBairros({ tipo: 'municipio', codigo: '2707701', nome: 'Rio Largo', uf: 'AL' }, {})
  assert.deepStrictEqual([rl.cidade.mes, rl.cidade.ano, rl.bairros_cidades.length], [2, 9, 0]); assert.ok(/Maceió e Arapiraca/.test(rl.aviso))
  const pe = await cv.coletarCvliBairros({ tipo: 'municipio', codigo: '2611606', nome: 'Recife', uf: 'PE' }, {})
  assert.ok(/Alagoas/.test(pe.aviso) && pe.bairros_cidades === undefined)
  // sem o boletim do ano anterior no catálogo: tudo igual, só sem a comparação
  cv._paraTeste({ fetch: cvliFalso({ nomes: ['boletim mensal cvli abril 2026'] }).f })
  const s = await cv.coletarCvliBairros(M_CVLI, {})
  assert.strictEqual(s.comparado_com, null); assert.strictEqual(bairrosDe(s, 'maceio')[0].ano_ano_passado, null)
})

teste('Mortes por bairro: tabela sumida, colunas misturadas ou soma que não bate dá erro claro; mesmo boletim não baixa de novo; aviso do bairro acima da média', async () => {
  const cv = require('./cvli-bairros'), alertas = require('./alertas')
  cv._paraTeste({ fetch: cvliFalso().f, pdf: async () => linhasBoletim().slice(0, 12) })
  await assert.rejects(cv.coletarCvliBairros(M_CVLI, {}), /sem a tabela de bairros/)
  cv._paraTeste({ pdf: async () => linhasBoletim({ extra: ['4ª AISP', 'BAIRRO ABRIL JAN-ABR', 'POÇO 9 2'] }) })
  await assert.rejects(cv.coletarCvliBairros(M_CVLI, {}), /colunas do boletim de CVLI mudaram/)
  cv._paraTeste({ pdf: async () => linhasBoletim({ maceioAno: 200 }) })
  await assert.rejects(cv.coletarCvliBairros(M_CVLI, {}), /soma dos bairros de Maceió \(118\) não bate com o total da cidade \(200\)/)
  // boletim do ano passado com defeito: o deste ano entra sem a comparação
  const ruim = cvliFalso({ velho: linhasBoletim({ maceioAno: 300 }) })
  cv._paraTeste({ fetch: ruim.f, pdf: ruim.pdf })
  assert.strictEqual((await cv.coletarCvliBairros(M_CVLI, {})).comparado_com, null)
  cv._paraTeste({ fetch: cvliFalso({ nomes: ['boletim anual cvli 2025'] }).f })
  // 23/12 (dono: "tem que incluir, mesmo com o último dado"): site fora ou sem boletim = fica o último boletim oficial lido (abril de 2026)
  const lido = await cv.coletarCvliBairros(M_CVLI, {})
  assert.ok(lido.mes_ref === '2026-04' && lido.boletim.lido && /Não achei nenhum boletim mensal/.test(lido.site_fora) && /25 no mês e 107 no ano/.test(lido.aviso))
  const bl = bairrosDe(lido, 'maceio'), sm = (k) => bl.reduce((t, x) => t + x[k], 0)
  assert.ok(bl.length === 29 && sm('mes') === 25 && sm('ano') === 107 && bl[0].nome === 'Benedito Bentes' && bl[0].ano === 23, 'os 29 bairros do PDF, com a soma do boletim')
  assert.deepStrictEqual(lido.bairros_cidades[0].aisps.map((x) => `${x.mes}/${x.ano}`), ['0/12', '3/9', '1/7', '2/7', '5/16', '10/28', '1/6', '3/22'], 'soma de cada AISP igual à do boletim')
  const est = await cv.coletarCvliBairros({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, {})
  assert.ok(est.estado.mes === 65 && est.estado.ano === 289 && !est.cidades, 'governo: o total do estado é o do boletim')
  // página que já tem boletim mais novo nunca volta para o de abril
  await assert.rejects(cv.coletarCvliBairros(M_CVLI, { antigo: { mes_ref: '2026-06', bairros_cidades: [] } }), /Não achei nenhum boletim mensal/)
  // série: três meses antes com Benedito Bentes baixo; abril com 10 = acima do dobro da média
  const fake = cvliFalso()
  cv._paraTeste({ fetch: fake.f, pdf: fake.pdf })
  const serie = { '2026-01': { 'maceio__benedito-bentes': 3, maceio__jacintinho: 5 }, '2026-02': { 'maceio__benedito-bentes': 2, maceio__jacintinho: 4 }, '2026-03': { 'maceio__benedito-bentes': 4, maceio__jacintinho: 5 } }
  const antigo = { coletado_em: 1, mes_ref: '2026-03', serie_bairros: serie, bairros_cidades: [], boletim: { url: 'https://dados.al.gov.br/velho.pdf' } }
  const novo = await cv.coletarCvliBairros(M_CVLI, { antigo })
  assert.deepStrictEqual(Object.keys(novo.serie_bairros), ['2026-01', '2026-02', '2026-03', '2026-04']); assert.strictEqual(bairrosDe(novo, 'maceio')[0].media, 3)
  assert.strictEqual(novo.serie_bairros['2026-04']['maceio__benedito-bentes'], 10)
  assert.strictEqual(bairrosDe(novo, 'maceio').find((b) => b.chave === 'jacintinho').media, 4.7)
  const inst = 'pref-cvli'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'cvli_bairros', antigo, novo), 1, 'só Benedito Bentes (10 contra média 3); Jacintinho (4 contra 4,7) não')
  assert.strictEqual(await alertas.gerarAlertas(inst, 'cvli_bairros', antigo, novo), 0, 'não pode repetir')
  const a = dados.instituicoes_extensoes[inst].alertas_recursos['cvli-2026-04-maceio-benedito-bentes']
  assert.ok(a && a.area === 'seguranca-publica' && /10 mortes violentas em abril de 2026/.test(a.texto) && /mesmo período do ano passado: 23/.test(a.texto))
  // mesmo boletim: não baixa o PDF de novo e devolve o dado guardado
  const n = fake.pedidos.length
  const igual = await cv.coletarCvliBairros(M_CVLI, { antigo: { ...novo, coletado_em: 2 } })
  assert.strictEqual(fake.pedidos.length, n + 1, 'só consultou o catálogo'); assert.strictEqual(bairrosDe(igual, 'maceio').length, 24); assert.strictEqual(igual.coletado_em, undefined)
  // 17/12: certificado sem o intermediário = completa a cadeia (rede.js); outra falha = erro com o motivo de verdade
  const falha = (code) => async () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error(code), { code }) }) }
  const pelaRede = cv.comCadeia(falha('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), async () => Buffer.from('{"result":{"results":[]}}'))
  assert.deepStrictEqual(await (await pelaRede('https://dados.al.gov.br/x')).json(), { result: { results: [] } })
  await assert.rejects(cv.comCadeia(falha('ECONNRESET'), async () => null)('https://dados.al.gov.br/x'), /não respondeu \(ECONNRESET\)/)
  await assert.rejects(cv.comCadeia(falha('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), async () => null)('https://dados.al.gov.br/x'), /UNABLE_TO_VERIFY_LEAF_SIGNATURE/)
  // 17/12: site de Alagoas fora (corta máquina de nuvem) + boletim enviado pela página = o robô lê o enviado
  const enviado = (nome, k) => ({ caminho: `nossotime/governo-de-alagoas/sesp/boletins_cvli/${nome}`, nome, baixar: async () => Buffer.from([k]) })
  cv._paraTeste({ fetch: cv.comCadeia(falha('ECONNRESET'), async () => null), pdf: cvliFalso().pdf, enviados: async () => [enviado('1734400000000-boletim.pdf', 0), enviado('1734400000001-boletim-mensal-cvli-abril-2025.pdf', 1), enviado('1734400000002-foto.pdf', 9)] })
  const ev = await cv.coletarCvliBairros(M_CVLI, {})
  assert.strictEqual(ev.mes_ref, '2026-04', 'mês tirado do texto do PDF ("BOLETIM MENSAL CVLI ABRIL 2026")')
  assert.ok(ev.boletim.enviado && /^enviado:nossotime\//.test(ev.boletim.url) && /ECONNRESET/.test(ev.site_fora))
  assert.strictEqual(ev.comparado_com, 'abril de 2025', 'o do ano passado também pode ser enviado'); assert.strictEqual(bairrosDe(ev, 'maceio').length, 24)
  cv._paraTeste({ enviados: async () => [] })
  // 23/12: sem site e sem enviado, entra o último boletim oficial lido, com o motivo guardado (antes a página ficava vazia)
  const semSite = await cv.coletarCvliBairros(M_CVLI, {})
  assert.ok(semSite.boletim.lido && semSite.mes_ref === '2026-04' && /não respondeu \(ECONNRESET\)/.test(semSite.site_fora))
  cv._paraTeste({ fetch: fake.f })
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((x) => x.id === 'cvli_bairros')); assert.ok(coleta.SO_DO_BRASIL.includes('cvli_bairros'), 'dados.al.gov.br só abre do Brasil')
  assert.deepStrictEqual(coleta.QUADROS.cvli, ['cvli_bairros']); assert.deepStrictEqual(ia.QUADROS.cvli, ['cvli_bairros'])
  assert.match(ler('functions/conferencia-coleta.js'), /'emendas_pix', 'cvli_bairros'[^\]]*\]\) dados\[id\]/)
})

/* ---------- Item 5 da varredura (dono 16/12): Criança Alfabetizada, SAEB e estrutura das escolas */
function xlsxFalso(abas) {
  const z = new AdmZipFalso()
  const nomes = Object.keys(abas)
  const letra = (i) => String.fromCharCode(65 + i)
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  z.addFile('xl/workbook.xml', Buffer.from(`<workbook><sheets>${nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`))
  z.addFile('xl/_rels/workbook.xml.rels', Buffer.from(`<Relationships>${nomes.map((n, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`))
  nomes.forEach((n, i) => z.addFile(`xl/worksheets/sheet${i + 1}.xml`, Buffer.from(`<worksheet><sheetData>${abas[n].map((l, r) => `<row r="${r + 1}">${l.map((v, c) => typeof v === 'number' ? `<c r="${letra(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${letra(c)}${r + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`)))
  return z.toBuffer()
}
const ICA = xlsxFalso({ Resultados: [['Resultados e metas 2025'], ['CO_UF', 'CO_MUNICIPIO', 'NO_MUNICIPIO', 'REDE', 'PC_ALUNO_ALFABETIZADO_2024', 'PC_ALUNO_ALFABETIZADO_2025', 'META_FINAL_2025', 'PC_AVALIADOS_LP'],
  [27, 2704302, 'Maceió', 'Municipal', 58.2, 55.1, 62, 91.5], [27, 2700300, 'Arapiraca', 'Municipal', 70, 74.3, 68, 95], [27, 2704302, 'Maceió', 'Estadual', 50, 51, 60, 90], [26, 2611606, 'Recife', 'Municipal', 60, 61, 65, 90]] })
const SAEB = xlsxFalso({ Brasil: [['ID', 'DEPENDENCIA_ADM', 'CAPITAL', 'MEDIA_5_LP', 'MEDIA_5_MT'], ['BR', 'Municipal', 'Total', 210.4, 218.9], ['BR', 'Estadual', 'Total', 215, 220]],
  Estados: [['CO_UF', 'SG_UF', 'DEPENDENCIA_ADM', 'CAPITAL', 'MEDIA_5_LP', 'MEDIA_5_MT', 'MEDIA_9_LP'], [27, 'AL', 'Estadual', 'Total', 205, 207, 250], [27, 'AL', 'Estadual', 'Capital', 1, 1, 1]],
  Municípios: [['CO_UF', 'CO_MUNICIPIO', 'NO_MUNICIPIO', 'DEPENDENCIA_ADM', 'LOCALIZACAO', 'MEDIA_5_LP', 'MEDIA_5_MT', 'MEDIA_9_LP', 'MEDIA_9_MT'],
    [27, 2704302, 'Maceió', 'Total - Estadual e Municipal', 'Total', 199, 200, 240, 238], [27, 2704302, 'Maceió', 'Municipal', 'Total', 201.26, 204.9, 241, 236.5], [27, 2704302, 'Maceió', 'Municipal', 'Urbana', 1, 1, 1, 1]] })

teste('Educação: Criança Alfabetizada (revisão mais nova, rede municipal, meta) e SAEB por rede (aba certa) para cidade e estado', async () => {
  const ea = require('./educacao-aprendizagem')
  const pedidos = []
  ea._paraTeste({ ano: 2026, baixar: async (url) => { pedidos.push(url); if (/resultados_e_metas_municipios_2025_3\.xlsx$/.test(url)) return ICA; if (/saeb_2025_brasil_estados_municipios_censitario\.xlsx$/.test(url)) return SAEB; return null } })
  const d = await ea.coletarAprendizagem({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.ok(pedidos.indexOf(pedidos.find((u) => /_2025_5\.xlsx$/.test(u))) < pedidos.indexOf(pedidos.find((u) => /_2025_3\.xlsx$/.test(u))), 'revisão mais nova primeiro')
  const a = d.alfabetizacao
  assert.strictEqual(a.ano, 2025); assert.strictEqual(a.alfabetizados, 55.1); assert.strictEqual(a.meta, 62); assert.strictEqual(a.anterior, 58.2); assert.strictEqual(a.avaliados, 91.5)
  assert.deepStrictEqual(d.saeb.notas, { '5_LP': 201.3, '5_MT': 204.9, '9_LP': 241, '9_MT': 236.5 }, 'rede municipal, localização total'); assert.strictEqual(d.saeb.brasil['5_LP'], 210.4)
  assert.strictEqual(d.valor, 55.1); assert.match(d.periodo_rotulo, /Criança Alfabetizada 2025 e SAEB 2025/)
  const e = await ea.coletarAprendizagem({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' })
  assert.deepStrictEqual(e.alfabetizacao.cidades.map((c) => c.municipio), ['Maceió', 'Arapiraca'], 'só cidades de AL, rede municipal, a mais baixa primeiro')
  assert.strictEqual(e.alfabetizacao.abaixo_meta, 1); assert.deepStrictEqual(e.saeb.notas, { '5_LP': 205, '5_MT': 207, '9_LP': 250 }); assert.strictEqual(e.saeb.brasil['5_LP'], 215)
  // nenhum arquivo: erro claro
  ea._paraTeste({ baixar: async () => null })
  await assert.rejects(ea.coletarAprendizagem({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }), /nenhum arquivo do INEP|Educação \(aprendizagem\)/)
})

teste('Educação: estrutura das escolas no robô do INEP (vazio não vira "não tem", biblioteca ou sala de leitura) e aviso de ano novo sem repetir', async () => {
  const inep = require('./inep'), alertas = require('./alertas')
  const i = inep.infraDaEscola({ IN_INTERNET: '1', IN_BIBLIOTECA: '0', IN_SALA_LEITURA: '1', IN_ACESSIBILIDADE_INEXISTENTE: '1', IN_AGUA_POTAVEL: '', IN_ESGOTO_REDE_PUBLICA: '0' })
  assert.strictEqual(i.internet, true); assert.strictEqual(i.biblioteca, true); assert.strictEqual(i.acessibilidade, false); assert.strictEqual(i.agua, null); assert.strictEqual(i.esgoto, false)
  assert.match(ler('functions/inep.js'), /microdados_censo_escolar_\$\{a\}_\.zip/, 'o arquivo de 2025 tem _ no fim')
  const novo = { campos_saeb: { '5_LP': '5º ano · Português' }, alfabetizacao: { ano: 2025, ano_anterior: 2024, rede: 'municipal', alfabetizados: 55.1, meta: 62, anterior: 58.2 }, saeb: { ano: 2025, rede: 'municipal', notas: { '5_LP': 201 } } }
  const antigo = { coletado_em: 1, alfabetizacao: { ano: 2024 }, saeb: { ano: 2023, notas: { '5_LP': 205 } } }
  const inst = 'pref-educ'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'educacao_aprendizagem', antigo, novo), 2)
  assert.strictEqual(await alertas.gerarAlertas(inst, 'educacao_aprendizagem', { ...novo, coletado_em: 1 }, novo), 0, 'mesmo ano não avisa de novo')
  const a = dados.instituicoes_extensoes[inst].alertas_recursos['ica-2025']
  assert.ok(a && a.area === 'educacao' && /55,1%/.test(a.texto) && /meta: 62%/.test(a.texto), a && a.texto)
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((f) => f.id === 'educacao_aprendizagem')); assert.deepStrictEqual(ia.QUADROS.aprendizagem, ['educacao_aprendizagem', 'educacao_inep'])
  assert.match(ler('functions/conferencia-coleta.js'), /'educacao_aprendizagem'[^\]]*\]\) dados\[id\]/)
})

/* ---------- Item 6 da varredura (dono 16/12): contas de fim de mandato (RGF Anexos 2 e 5 do Siconfi e CAPAG) */
// linhas no formato real do Siconfi (conferido em arquivos do RGF de Roraima, 2016 e 2017)
const A2 = (coluna, cod_conta, conta, valor) => ({ anexo: 'RGF-Anexo 02', coluna, cod_conta, conta, valor })
const ANEXO2 = ['SALDO DO EXERCÍCIO ANTERIOR', 'Até o 2º Quadrimestre'].flatMap((c, k) => [
  A2(c, 'DividaConsolidada', 'DÍVIDA CONSOLIDADA - DC (I)', 1e9 + k * 1e8), A2(c, 'DividaConsolidadaLiquida', 'DÍVIDA CONSOLIDADA LÍQUIDA (DCL) (III) = (I - II)', 4e8 + k * 1e8),
  A2(c, 'RGF2ReceitaCorrenteLiquida', 'RECEITA CORRENTE LÍQUIDA - RCL', 4e9), A2(c, 'PercentualDaDCLSobreARCL', '% da DCL sobre a RCL (III/RCL)', 10 + k * 2.5),
  A2(c, 'LimiteDefinidoPorResolucaoDoSenadoFederal', 'LIMITE DEFINIDO POR RESOLUÇÃO DO SENADO FEDERAL', 120), A2(c, 'LimiteDeAlerta', 'LIMITE DE ALERTA (inciso III do § 1º do art. 59 da LRF)', 108)])
const A5 = (coluna, conta, valor) => ({ anexo: 'RGF-Anexo 05', coluna, cod_conta: 'x', conta, valor })
const COLS5 = { bruta: 'DISPONIBILIDADE DE CAIXA BRUTA (a)', b: 'De Exercícios Anteriores (b)', c: 'Do Exercício (c)', d: 'Restos a Pagar Empenhados e Não Liquidados de Exercícios Anteriores (d)',
  e: 'Demais Obrigações Financeiras (e)', f: 'DISPONIBILIDADE DE CAIXA LÍQUIDA (ANTES DA INSCRIÇÃO EM RESTOS A PAGAR NÃO PROCESSADOS DO EXERCÍCIO) (f) = (a - (b + c + d + e))',
  g: 'RESTOS A PAGAR EMPENHADOS E NÃO LIQUIDADOS DO EXERCÍCIO', h: 'DISPONIBILIDADE DE CAIXA LÍQUIDA (APÓS A INSCRIÇÃO EM RESTOS A PAGAR NÃO PROCESSADOS DO EXERCÍCIO)' }
const ANEXO5 = [['Total dos Recursos', [500, 50, 100, 30, 20, 300, 350, -50]], ['Transferências do FUNDEB', [100, 0, 50, 0, 0, 50, 80, -30]], ['Total dos Recursos Vinculados', [200, 0, 0, 0, 0, 200, 0, 200]]]
  .flatMap(([conta, v]) => ['bruta', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k, i) => A5(COLS5[k], conta, v[i] * 1e6)))
function contasFalso({ sem2 = false, capagNota = 'C' } = {}) {
  const f = async (url) => {
    const u = new URL(url)
    if (u.hostname === 'apidatalake.tesouro.gov.br') {
      const anexo = u.searchParams.get('no_anexo'), ano = u.searchParams.get('an_exercicio'), per = u.searchParams.get('in_periodicidade'), nr = u.searchParams.get('nr_periodo')
      let items = []
      if (anexo === 'RGF-Anexo 02' && !sem2 && ano === '2026' && per === 'Q' && nr === '2') items = ANEXO2
      if (anexo === 'RGF-Anexo 05' && ano === '2025' && per === 'Q' && nr === '3') items = ANEXO5
      return { ok: true, status: 200, json: async () => ({ items, hasMore: false }) }
    }
    return { ok: true, status: 200, json: async () => ({ success: true, result: { resources: [{ name: 'CAPAG Municípios - 01/03/2026', url: 'https://www.tesourotransparente.gov.br/ckan/a.csv', format: 'CSV' }, { name: 'CAPAG Municípios - 01/09/2026', url: 'https://www.tesourotransparente.gov.br/ckan/b.csv', format: 'CSV' }] } }) }
  }
  const baixar = async (url) => Buffer.from(/b\.csv$/.test(url)
    ? `Ano Base;Código IBGE;Município;UF;Indicador 1;Nota 1;Indicador 2;Nota 2;Indicador 3;Nota 3;CAPAG\n2025;2704302;Maceió;AL;0,32;A;0,97;C;0,4;A;${capagNota}\n2025;2700300;Arapiraca;AL;0,1;A;0,8;A;0,2;A;A`
    : 'velho;sem cabeçalho')
  return { f, baixar }
}

teste('Contas de fim de mandato: dívida do último quadrimestre, caixa e restos a pagar (total e fontes sem caixa) e CAPAG da edição mais nova', async () => {
  const cm = require('./contas-mandato')
  const x = contasFalso()
  cm._paraTeste({ fetch: x.f, baixar: x.baixar, agora: '2026-12-16T12:00:00Z' })
  const d = await cm.coletarContasMandato({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.strictEqual(d.divida.periodo_rotulo, '2º quadrimestre de 2026'); assert.strictEqual(d.divida.pct_dcl_rcl, 12.5); assert.strictEqual(d.divida.pct_dcl_rcl_antes, 10)
  assert.strictEqual(d.divida.limite_senado, 120); assert.strictEqual(d.divida.rcl, 4e9); assert.strictEqual(d.divida.divida_liquida, 5e8)
  assert.strictEqual(d.caixa.periodo_rotulo, '3º quadrimestre de 2025', 'caixa só sai no último relatório do ano')
  assert.strictEqual(d.caixa.caixa_bruto, 5e8); assert.strictEqual(d.caixa.obrigacoes, 2e8); assert.strictEqual(d.caixa.caixa_liquido_depois, -5e7); assert.strictEqual(d.caixa.restos_nao_processados_ano, 3.5e8)
  assert.deepStrictEqual(d.caixa.fontes_sem_caixa, [{ fonte: 'Transferências do FUNDEB', falta: 3e7 }], 'linha "Vinculados" não é fonte')
  assert.strictEqual(d.capag.nota, 'C'); assert.strictEqual(d.capag.pode_garantia, false); assert.strictEqual(d.capag.indicadores[1].nota, 'C'); assert.strictEqual(d.capag.indicadores[0].valor, 0.32)
  assert.match(d.capag.edicao, /01\/09\/2026/); assert.match(d.periodo_rotulo, /dívida: 2º quadrimestre de 2026; caixa e restos a pagar: 3º quadrimestre de 2025; CAPAG: ano-base 2025/)
  // parte que falha fica com o erro e o resto aparece
  const y = contasFalso({ sem2: true }); cm._paraTeste({ fetch: y.f, baixar: y.baixar })
  const e = await cm.coletarContasMandato({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.match(e.divida.erro, /Anexo 2/); assert.strictEqual(e.capag.nota, 'C')
  await assert.rejects(cm.coletarContasMandato({ tipo: 'municipio', codigo: '2700102', nome: 'Água Branca', uf: 'AL' }).then((r) => { if (r.capag.erro) throw new Error(r.capag.erro) }), /não está na planilha da CAPAG/)
})

teste('Contas de fim de mandato: avisos de CAPAG que mudou, restos a pagar sem caixa e dívida no alerta, uma vez por período', async () => {
  const cm = require('./contas-mandato'), alertas = require('./alertas')
  const x = contasFalso({ capagNota: 'C' }); cm._paraTeste({ fetch: x.f, baixar: x.baixar, agora: '2026-12-16T12:00:00Z' })
  const novo = await cm.coletarContasMandato({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  const antigo = { coletado_em: 1, capag: { nota: 'B', edicao: 'velha' }, caixa: { periodo_rotulo: '3º quadrimestre de 2024' }, divida: { periodo_rotulo: '1º quadrimestre de 2026' } }
  const inst = 'pref-contas'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'contas_mandato', antigo, novo), 2, 'CAPAG caiu de B para C e restos sem caixa (dívida longe do alerta)')
  assert.strictEqual(await alertas.gerarAlertas(inst, 'contas_mandato', antigo, novo), 0, 'não repete')
  const a = Object.values(dados.instituicoes_extensoes[inst].alertas_recursos).find((z) => z.tipo === 'restos_sem_caixa')
  assert.ok(a && /faltam R\$\s?50\.000\.000/.test(a.texto) && /art\. 42/.test(a.texto), a && a.texto)
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((f) => f.id === 'contas_mandato')); assert.deepStrictEqual(ia.QUADROS.contasmandato, ['contas_mandato'])
  assert.match(ler('functions/conferencia-coleta.js'), /'contas_mandato'[^\]]*\]\) dados\[id\]/)
})

/* ---------- Item 7 da varredura (dono 16/12): chuva e defesa civil (INMET, CEMADEN e Diário Oficial) */
const INMET_ATIVOS = { hoje: [
  { id: 56392, descricao: 'Chuvas Intensas', severidade: 'Perigo', aviso_cor: '#FFA500', inicio: '2026-12-16 10:00:00.0', fim: '2026-12-17 10:00:00.0', riscos: ['Chuva entre 30 e 60 mm/h.'], instrucoes: ['Evite enfrentar o mau tempo.', 'Desligue aparelhos elétricos.'],
    municipios: 'Maceió - AL (2704302), Rio Largo - AL (2707701), Recife - PE (2611606)', geocodes: '2704302,2707701,2611606' },
  { id: 56393, descricao: 'Acumulado de Chuva', severidade: 'Perigo Potencial', inicio: '2026-12-16 12:00', fim: '2026-12-17 00:00', riscos: [], instrucoes: [], municipios: 'Arapiraca - AL (2700300)', geocodes: '2700300' }],
  futuro: [{ id: 56392, descricao: 'Chuvas Intensas', severidade: 'Perigo', municipios: 'Maceió - AL', geocodes: '2704302' }] }
const CEMADEN_ATIVOS = { alertas: [{ cod_alerta: 9001, codibge: 2704302, municipio: 'MACEIÓ', uf: 'AL', evento: 'Movimento de Massa', nivel: 'Alto', status: 1, datahoracriacao: '2026-12-16 08:10' },
  { cod_alerta: 9002, codibge: 2704302, municipio: 'MACEIÓ', uf: 'AL', evento: 'Risco Hidrológico', nivel: 'Moderado', status: 0 }, { cod_alerta: 9003, codibge: 2611606, municipio: 'RECIFE', uf: 'PE', evento: 'Risco Hidrológico', nivel: 'Muito Alto', status: 1 }] }
const DOU_HTML = (itens) => `<html><script type="application/json" id="_br_com_seatecnologia_in_buscadou_BuscaDouPortlet_params">${JSON.stringify({ jsonArray: itens })}</script></html>`
const PORTARIA = (n, onde, data = '10/12/2026') => ({ title: `PORTARIA Nº ${n}, DE 9 DE DEZEMBRO DE 2026`, urlTitle: `portaria-n-${n}`, pubDate: data, hierarchyStr: 'Ministério da Integração e do Desenvolvimento Regional/Secretaria Nacional de Defesa Civil',
  content: `Reconhece a <span class='highlight'>situação de emergência</span> no Município de ${onde} - AL, em decorrência de chuvas intensas.` })
function chuvaFalso({ inmetFora = false, cemadenFora = false, dou = [PORTARIA(1, 'Maceió'), PORTARIA(2, 'Arapiraca'), { ...PORTARIA(3, 'Maceió'), hierarchyStr: 'Ministério da Saúde' }] } = {}) {
  return async (url) => {
    const u = new URL(url)
    if (u.hostname === 'apiprevmet3.inmet.gov.br') return inmetFora ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => INMET_ATIVOS }
    if (u.hostname === 'painelalertas.cemaden.gov.br') return cemadenFora ? { ok: false, status: 502 } : { ok: true, status: 200, json: async () => CEMADEN_ATIVOS }
    if (u.hostname === 'www.in.gov.br') return { ok: true, status: 200, text: async () => DOU_HTML(dou) }
    throw new Error('endereço inesperado ' + url)
  }
}

teste('Chuva e defesa civil: avisos do INMET e alertas do CEMADEN da cidade (código IBGE), do estado com as cidades, e portarias de reconhecimento', async () => {
  const ch = require('./chuva-defesa-civil')
  ch._paraTeste({ fetch: chuvaFalso(), agora: '2026-12-16T12:00:00Z' })
  const d = await ch.coletarChuvaDefesaCivil({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.deepStrictEqual(d.inmet.avisos.map((a) => a.id), ['56392'], 'Arapiraca fica fora; o mesmo aviso em hoje e futuro não repete')
  assert.strictEqual(d.inmet.avisos[0].inicio, '2026-12-16 10:00'); assert.strictEqual(d.inmet.avisos[0].link, 'https://avisos.inmet.gov.br/56392')
  assert.deepStrictEqual(d.cemaden.alertas.map((a) => a.id), ['9001'], 'só em vigor (status 1) e só da cidade')
  assert.deepStrictEqual(d.reconhecimentos.itens.map((r) => r.url.split('/').pop()), ['portaria-n-1'], 'só portaria da Defesa Civil e da cidade')
  assert.strictEqual(d.valor, 2); assert.match(d.periodo_rotulo, /avisos em vigor em 16\/12\/2026/)
  const e = await ch.coletarChuvaDefesaCivil({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' })
  assert.strictEqual(e.inmet.avisos.length, 2); assert.deepStrictEqual(e.inmet.avisos[0].cidades, ['Maceió', 'Rio Largo'], 'só as cidades de AL'); assert.strictEqual(e.inmet.avisos[0].quantas_cidades, 2)
  assert.strictEqual(e.cemaden.alertas.length, 1)
  // uma fonte fora: as outras aparecem; as duas fora: erro (o dado bom fica)
  ch._paraTeste({ fetch: chuvaFalso({ inmetFora: true }) })
  const p = await ch.coletarChuvaDefesaCivil({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.match(p.inmet.erro, /503/); assert.strictEqual(p.cemaden.alertas.length, 1)
  ch._paraTeste({ fetch: chuvaFalso({ inmetFora: true, cemadenFora: true }) })
  await assert.rejects(ch.coletarChuvaDefesaCivil({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }), /Chuva e defesa civil/)
  assert.throws(() => ch.lerBuscaDou('<html>sem nada</html>'), /mudou de formato/)
})

teste('Chuva e defesa civil: aviso de Perigo e risco Alto já na primeira coleta, um por aviso; portaria nova só depois da primeira coleta', async () => {
  const ch = require('./chuva-defesa-civil'), alertas = require('./alertas')
  ch._paraTeste({ fetch: chuvaFalso(), agora: '2026-12-16T12:00:00Z' })
  const d = await ch.coletarChuvaDefesaCivil({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  const inst = 'pref-chuva'
  assert.strictEqual(await alertas.gerarAlertas(inst, 'chuva_defesa_civil', null, d), 2, 'INMET Perigo + CEMADEN Alto; portaria antiga não avisa na primeira coleta')
  assert.strictEqual(await alertas.gerarAlertas(inst, 'chuva_defesa_civil', { ...d, coletado_em: 1 }, d), 0, 'não repete')
  ch._paraTeste({ fetch: chuvaFalso({ dou: [PORTARIA(1, 'Maceió'), PORTARIA(7, 'Maceió', '15/12/2026')] }) })
  const d2 = await ch.coletarChuvaDefesaCivil({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' })
  assert.strictEqual(await alertas.gerarAlertas(inst, 'chuva_defesa_civil', { ...d, coletado_em: 1 }, d2), 1, 'portaria nova avisa')
  const a = dados.instituicoes_extensoes[inst].alertas_recursos['inmet-56392']
  assert.ok(a && /O que fazer: Evite enfrentar o mau tempo/.test(a.texto), a && a.texto)
  const coleta = require('./coleta'), ia = require('./ia')
  assert.ok(coleta.FONTES.some((f) => f.id === 'chuva_defesa_civil')); assert.deepStrictEqual(ia.QUADROS.chuva, ['chuva_defesa_civil'])
  assert.match(ler('functions/conferencia-coleta.js'), /'chuva_defesa_civil'[^\]]*\]\) dados\[id\]/)
})

// 17/12 (dono: "Pode consertar"): o Obrasgov mandou coordenada que virava NaN e o banco recusava as obras inteiras nos dois clientes
teste('Obras federais: coordenada torta não derruba a coleta (fica sem ponto no mapa) e número inválido nunca chega ao banco', async () => {
  const obras = require('./obras')
  assert.deepStrictEqual(obras.pontoDaObra([{ latitude: '-9,6658', longitude: '-35,7353' }]), { lat: -9.6658, lng: -35.7353 }, 'vírgula decimal')
  assert.deepStrictEqual(obras.pontoDaObra([{ latitude: ' -9.6658 ', longitude: '-35.7353°' }]), { lat: -9.6658, lng: -35.7353 }, 'espaço e grau')
  assert.deepStrictEqual(obras.pontoDaObra([{ latitude: -35.7353, longitude: -9.6658 }]), { lat: -9.6658, lng: -35.7353 }, 'trocadas')
  assert.strictEqual(obras.pontoDaObra([{ latitude: '-9.66', longitude: 'abc' }]), null, 'texto que não é número')
  assert.strictEqual(obras.pontoDaObra([{ latitude: NaN, longitude: -35.7 }]), null, 'NaN')
  assert.strictEqual(obras.pontoDaObra([{ latitude: 0, longitude: 0 }]), null, 'zero não é ponto')
  assert.strictEqual(obras.pontoDaObra([{ latitude: 48.85, longitude: 2.35 }]), null, 'fora do Brasil')
  assert.deepStrictEqual(obras.pontoDaObra([{ latitude: 'x', longitude: 'y' }, { latitude: '-9.6', longitude: '-35.7' }]), { lat: -9.6, lng: -35.7 }, 'usa o próximo ponto bom')
  const projetos = [PROJ('1', 'Creche', 'Paralisada', { pins: [{ latitude: '-9.66', longitude: '-35,73.1' }] }), PROJ('2', 'UBS', 'Em execução', { pins: [{ latitude: '-9.6', longitude: 'n/d' }] })]
  const geos = [{ id_projeto_investimento: '1', cod_ibge: 2704302, no_municipio: 'Maceió' }, { id_projeto_investimento: '2', cod_ibge: 2704302, no_municipio: 'Maceió' }]
  obras._paraTeste({ fetch: obrasFalso({ projetos, geos }).f, espera: async () => {}, agora: '2026-12-17T12:00:00Z' })
  const lugarPronto = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }
  const fonte = coleta.FONTES.find((f) => f.id === 'obras_federais')
  const r = await coleta.coletarInstituicao('t-obras', [], Date.now(), null, { fontes: [fonte], lugarPronto, log: () => undefined })
  assert.ok(r.ok.includes('obras_federais'), 'obras não gravou: ' + r.falhou.join(' | '))
  const g = dados.instituicoes_extensoes['t-obras'].indicadores.obras_federais.obras
  for (const o of g) for (const k of ['lat', 'lng']) if (k in o) assert.ok(Number.isFinite(o[k]), `obra ${o.id} com ${k} inválido`)
  assert.strictEqual(g.find((o) => o.id === '2').lat, undefined, 'sem longitude boa a obra fica sem ponto')
})

teste('coleta: um número inválido (NaN) em qualquer fonte não derruba o dado inteiro; o resto é gravado', async () => {
  const fontes = [{ id: 'cnes', nome: 'cnes', coletar: async () => ({ valor: 7, taxa: NaN, lista: [{ a: 1, b: Infinity }], fundo: { c: -Infinity, d: 2 } }) }]
  const lugarPronto = { tipo: 'municipio', nome: 'Teste', uf: 'AL', codigo: '2704302' }
  const linhas = []
  const r = await coleta.coletarInstituicao('t-nan', [], Date.now(), null, { fontes, lugarPronto, log: (l) => linhas.push(l) })
  assert.ok(r.ok.includes('cnes'), 'fonte com NaN não gravou: ' + r.falhou.join(' | '))
  const g = dados.instituicoes_extensoes['t-nan'].indicadores.cnes
  assert.strictEqual(g.valor, 7); assert.strictEqual(g.fundo.d, 2); assert.strictEqual(g.lista[0].a, 1)
  assert.ok(!('taxa' in g) || g.taxa === null)
  assert.ok(linhas.some((l) => /3 número\(s\) inválido\(s\)/.test(l)), 'registro não contou os números tirados')
  assert.match(ler('functions/coleta.js'), /const limpo = semNumeroInvalido\(d\)[\s\S]{0,300}set\(\{ \.\.\.limpo\.valor,/, 'a gravação da coleta tem que passar pela limpeza')
})

teste('Mapa da gestão (17/12): gasto por tipo (subfunção) do Anexo 02, cada uma na sua área', () => {
  const L = (conta, col, valor, rotulo = 'Total das Despesas Exceto Intra-Orçamentárias') => ({ rotulo, coluna: col, cod_conta: 'RREO2TotalDespesas', conta, valor })
  const LIQ = 'DESPESAS LIQUIDADAS ATÉ O BIMESTRE (d)', EMP = 'DESPESAS EMPENHADAS ATÉ O BIMESTRE (b)'
  const itens = [
    L('DESPESAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)', LIQ, 999), L('Saúde', LIQ, 100), L('Atenção Básica', LIQ, 30), L('Assistência Hospitalar e Ambulatorial', LIQ, 60), L('FU10 - Administração Geral', LIQ, 10),
    L('Educação', LIQ, 50), L('Ensino Fundamental', LIQ, 40), L('FU12 - Demais Subfunções', LIQ, 10),
    L('Saúde', EMP, 120), L('Atenção Básica', EMP, 35),
    L('DESPESAS (INTRA-ORÇAMENTÁRIAS) (II)', LIQ, 5), L('Atenção Básica', LIQ, 777, 'Total das Despesas Intra-Orçamentárias'),
  ]
  const a = coleta.areasDoAnexo2(itens)
  assert.deepStrictEqual([a.saude.liquidado, a.saude.empenhado], [100, 120])
  assert.deepStrictEqual(a.saude.subfuncoes.map((x) => x.nome), ['Assistência Hospitalar e Ambulatorial', 'Atenção Básica', 'Administração Geral'], 'maior primeiro; tira o "FU10 -"')
  assert.deepStrictEqual([a.saude.subfuncoes[1].liquidado, a.saude.subfuncoes[1].empenhado], [30, 35], 'cada coluna segue a sua função')
  assert.deepStrictEqual(a.educacao.subfuncoes.map((x) => x.nome), ['Ensino Fundamental', 'Demais Subfunções'], 'subfunção da educação não cai na saúde')
  assert.ok(!a.saude.subfuncoes.some((x) => x.liquidado === 777), 'linha intra-orçamentária não entra')
  const tela = ler('src/telas/RaioxSaude.tsx')
  assert.ok(tela.includes("['rx_gasto',") && tela.includes("case 'rx_gasto': return") && /useNo<ContasSaude>\(`\$\{base\}\/siconfi`\)/.test(tela), 'cartão do gasto da saúde por tipo na página da Saúde')
})

teste('Mapa da gestão (19/12): Educação: alunos por turma, horas-aula e formação dos professores do INEP, rede da cidade ou do estado', () => {
  const inep = require('./inep')
  const L = (o) => ({ NO_CATEGORIA: 'Total', NO_DEPENDENCIA: 'Municipal', ...o })
  const mun = { ano: 2025, linhas: [L({ CO_MUNICIPIO: '2704302', NO_CATEGORIA: 'Urbana', FUN_AI_CAT_0: '99' }), L({ CO_MUNICIPIO: '2704302', NO_DEPENDENCIA: 'Estadual', FUN_AI_CAT_0: '50' }),
    L({ CO_MUNICIPIO: '2704302', CRE_CAT_0: '17.6', FUN_AI_CAT_0: '23', MED_CAT_0: '--' }), L({ CO_MUNICIPIO: '2700300', FUN_AI_CAT_0: '10' })] }
  assert.deepStrictEqual(inep.etapasDaLinha(inep.linhaTurma(mun, { tipo: 'municipio', codigo: '2704302' }, 'Municipal'), 'ATU'), { creche: 17.6, iniciais: 23 }, 'rede municipal, localização Total; "--" fica de fora')
  const uf = { ano: 2025, linhas: [{ UNIDGEO: 'Pernambuco', NO_CATEGORIA: 'Total', NO_DEPENDENCIA: 'Estadual', MED_CAT_1: '60' }, { UNIDGEO: 'Alagoas', NO_CATEGORIA: 'Total', NO_DEPENDENCIA: 'Estadual', MED_CAT_0: '30', MED_CAT_1: '77.6' }] }
  assert.deepStrictEqual(inep.etapasDaLinha(inep.linhaTurma(uf, { tipo: 'estado', codigo: '27' }, 'Estadual'), 'AFD'), { medio: 77.6 }, 'formação adequada = grupo 1 (_CAT_1), estado pelo nome da UF')
  assert.strictEqual(Object.keys(inep.NOMES_UF).length, 27, 'as 27 UFs (para clonar o cliente em outro estado)')
  const src = ler('functions/inep.js')
  assert.ok(/QT_MAT_EJA/.test(src) && /QT_MAT_ESP\$/.test(src) && /QT_MAT_FUND_INT/.test(src), 'EJA, especial e integral somados do Censo Escolar')
  assert.ok(/coletarTurma\(lugar\)\.catch/.test(src), 'falha na turma não derruba o resto do INEP')
  const ce = require('./censo-educacao')
  const ls = [{ chave: 'local', codigo: '2704302' }, { chave: 'estado', codigo: '27' }, { chave: 'brasil', codigo: '1' }]
  const f = ce.porLugar([{ D1C: '2704302', D4C: '99749', V: '23.60' }, { D1C: '27', D4C: '99749', V: '27.75' }, { D1C: '2704302', D4C: '2792', V: '83.98' }, { D1C: '9', D4C: '2792', V: '1' }, { D1C: '1', D4C: '99749', V: '..' }], ls, ce.FAIXAS_ESCOLA, 'D4C')
  assert.deepStrictEqual(f, { local: { de0a3: 23.6, de15a17: 83.98 }, estado: { de0a3: 27.75 } }, 'Censo: faixa e lugar certos; ".." do IBGE fica de fora')
  assert.ok(/censo-educacao'\)\.coletarCensoEducacao\(lugar\)\.catch/.test(src), 'Censo dentro da coleta da Educação, sem derrubar o INEP')
  const tela = ler('src/telas/DadosTela.tsx')
  assert.ok(/CRIANÇAS E JOVENS NA ESCOLA/.test(tela) && /QUEM SABE LER E ESCREVER, POR IDADE/.test(tela), 'quadros do Censo na Educação')
  assert.ok(/PROFESSORES COM FORMAÇÃO ADEQUADA/.test(tela) && /ALUNOS POR TURMA/.test(tela) && /HORAS DE AULA POR DIA/.test(tela) && /TEMPO INTEGRAL/.test(tela), 'quadros novos na página da Educação')
})

teste('Mapa da gestão (19/12): Educação por programa do FNDE (Fundeb, salário-educação, merenda, PNATE, PDDE), sem misturar com a Saúde', () => {
  const f = require('./federal')
  const resumos = { '202611': { proprio: { acoes: { educacao: { 'Complementação da União ao Fundo de Manutenção e Desenvolvimento da Educação Básica - FUNDEB': 1000, 'Transferência da Cota-Parte do Salário-Educação': 300,
    'Apoio à Alimentação Escolar na Educação Básica': 200, 'Apoio ao Transporte Escolar na Educação Básica': 100, 'Dinheiro Direto na Escola para a Educação Básica': 50, 'Ação nova sem nome conhecido': 10 }, saude: { 'Atenção Primária': 999 } } } } }
  const r = f.programasEducacaoDosMeses(['202611'], resumos)
  assert.deepStrictEqual(r.blocos.map((b) => b.id), ['fundeb', 'salario_educacao', 'pnae', 'pnate', 'pdde', 'outros'])
  assert.strictEqual(r.total, 1660, 'só a Educação entra na conta')
  assert.deepStrictEqual(r.outros.map((x) => x.nome), ['Ação nova sem nome conhecido'], 'ação que não bate aparece para a gente ajustar')
  assert.strictEqual(f.blocosSaudeDosMeses(['202611'], resumos).total, 999, 'saúde continua igual')
  assert.ok(/educacao_programas: educProgramas/.test(ler('functions/federal.js')) && /POR PROGRAMA DO FNDE/.test(ler('src/telas/RecursosFederais.tsx')), 'gravado e na tela da Educação')
})

teste('Mapa da gestão (19/12): Assistência: rede e equipe do SUAS, BPC, IGD-M, repasses do FNAS e saldo parado; estado soma as cidades', () => {
  const c = require('./cadunico')
  const docs = [
    { anomes_s: '202611', codigo_ibge: 270430, municipio: 'MACEIÓ', cadsuas_qtd_cras_i: 19, cadsuas_qtd_profissionais_cras_i: 388, igdm_f: 0 },
    { anomes_s: '202610', codigo_ibge: 270430, municipio: 'MACEIÓ', cadsuas_qtd_cras_i: 18, igdm_f: 0.79, suas_repasse_mun_vl_psb_f: 100, suas_saldo_cc_mun_vl_total_geral_f: 0 },
    { anomes_s: '202606', codigo_ibge: 270430, municipio: 'MACEIÓ', suas_saldo_cc_mun_vl_total_geral_f: 17383050, suas_repasse_mun_vl_psb_f: 50 },
    { anomes_s: '202410', codigo_ibge: 270430, municipio: 'MACEIÓ', suas_repasse_mun_vl_psb_f: 999 },
    { anomes_s: '202611', codigo_ibge: 270030, municipio: 'ARAPIRACA', cadsuas_qtd_cras_i: 6, igdm_f: 0.83 },
  ]
  const hoje = new Date(2026, 11, 19)
  const cid = c.resumoSuas(docs.filter((d) => d.codigo_ibge === 270430), { hoje })
  assert.deepStrictEqual([cid.rede.cras, cid.equipe.cras, cid.rede_mes], [19, 388, '202611'], 'o número mais novo de cada campo')
  assert.deepStrictEqual([cid.igd.valor, cid.saldo.total, cid.saldo_mes], [0.79, 17383050, '202606'], 'zero do mês novo não apaga o último número publicado')
  assert.strictEqual(cid.repasses.psb, 150, 'repasse soma só os últimos 12 meses')
  const est = c.resumoSuas(docs, { hoje })
  assert.deepStrictEqual([est.rede.cras, est.cidades, est.igd.valor, est.igd.piores[0].nome], [25, 2, 0.81, 'MACEIÓ'], 'estado soma as cidades; IGD-M é a média e mostra as piores')
  assert.ok(!c.CAMPOS_SUAS.includes('pbf_qtd_familias_sit_rua_benef_i'), 'situação de rua do MI Social não fecha (Penedo 1.810): fora até conferir')
  const ce = require('./censo-educacao')
  const dd = ce.porLugarVar([{ D1C: '2704302', D2C: '12785', D5C: '3302', V: '32695' }, { D1C: '2704302', D2C: '13403', D5C: '3302', V: '25.3' }, { D1C: '27', D2C: '11852', D5C: '95253', V: '3040036' }, { D1C: '2704302', D2C: '999', D5C: '3302', V: '1' }],
    [{ chave: 'local', codigo: '2704302' }, { chave: 'estado', codigo: '27' }])
  assert.deepStrictEqual(dd, { local: { de60mais: { com_deficiencia: 32695, pct: 25.3 } }, estado: { total: { pessoas: 3040036 } } }, 'Censo: deficiência e idosos por faixa e lugar')
  assert.ok(/coletarCensoAssistencia\(lugar\)/.test(ler('functions/cadunico.js')) && /IDOSOS E PESSOAS COM DEFICIÊNCIA/.test(ler('src/telas/DadosTela.tsx')), 'Censo na Assistência')
  assert.ok(/suas = await coletarSuas\(lugar\)/.test(ler('functions/cadunico.js')) && /<RedeSuas s=\{cu\.suas\}/.test(ler('src/telas/DadosTela.tsx')), 'na coleta (sem derrubar o CadÚnico) e na tela da Assistência')
})


teste('Robô de arquivos (dono 19/12): baixa, lê e APAGA o arquivo (mesmo se a leitura falhar); boletim da SESAU lido pelo resumo', async () => {
  const fs = require('fs')
  const r = require('./robo-arquivos')
  const falso = async () => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('%PDF falso').buffer })
  let caminho = null
  const v = await r.baixarLerApagar({ fonte: 'teste', url: 'https://exemplo.gov.br/a/b/arquivo.pdf', buscar: falso, tentativas: 1, ler: async (buf, c) => { caminho = c; assert.ok(fs.existsSync(c)); return { n: buf.length } } })
  assert.strictEqual(v.n, 10)
  assert.ok(caminho && !fs.existsSync(caminho), 'o arquivo foi apagado depois de lido')
  await assert.rejects(r.baixarLerApagar({ fonte: 'teste', url: 'https://exemplo.gov.br/x.pdf', buscar: falso, tentativas: 1, ler: async (b, c) => { caminho = c; throw new Error('formato mudou') } }), /formato mudou/)
  assert.ok(!fs.existsSync(caminho), 'apagado também quando a leitura falha')
  fs.mkdirSync(r.PASTA, { recursive: true })
  const velho = require('path').join(r.PASTA, 'sobrou.pdf')
  fs.writeFileSync(velho, 'x'); fs.utimesSync(velho, new Date(Date.now() - 2 * 3600e3), new Date(Date.now() - 2 * 3600e3))
  assert.ok(r.limparPasta() >= 1 && !fs.existsSync(velho), 'sobra de rodada que caiu é apagada na próxima')

  const b = require('./boletins-sesau')
  // pedaços (texto, x, y) como o pdfjs devolve a 1ª página do Informe das arboviroses Nº 7 (SE 01–24/2026)
  const P = (l) => l.map(([s, x, y]) => ({ pagina: 1, s, x, y }))
  const arbo = P([['Nº', 513, 735], ['7', 554, 735], ['Alagoas | SE 01–24 | 2026', 224, 699], ['Dengue', 29, 651], ['SE 17 a 20', 178, 609], ['873', 264, 609], ['SE 21 a 24', 178, 594], ['1051', 261, 594],
    ['3.042', 34, 573], ['20,4%', 178, 573], ['2', 359, 573], ['97,3', 483, 573], ['Casos', 41, 555], ['Óbitos', 347, 555], ['Prováveis', 32, 540], ['Confirmados', 330, 540],
    ['Zika', 29, 330], ['SE 21 a 24', 178, 285], ['3', 269, 285], ['38', 47, 255], ['-25,0%', 137, 255], ['5', 359, 255], ['1,2', 488, 255], ['Casos', 41, 237], ['Gestantes', 337, 237],
    ['Fonte: SINAN Online e Net. Dados tabulados em 30 de junho de 2026. Sujeitos à alteração.', 109, 156],
    ['Estágio Operacional do Estado conforme o Plano Estadual de Enfrentamento das Arboviroses', 88, 138], ['Dengue', 104, 105], ['Zika', 367, 102], ['Alerta', 109, 63], ['Normalidade', 342, 60]])
  const a = b.lerArboviroses(arbo)
  assert.deepStrictEqual([a.numero, a.se_ate, a.ano, a.tabulado_em], [7, 24, 2026, '30 de junho de 2026'])
  const [dg, zk] = a.doencas
  assert.deepStrictEqual([dg.casos, dg.variacao, dg.obitos, dg.incidencia, dg.estagio, dg.periodos[1].casos], [3042, 20.4, 2, 97.3, 'Alerta', 1051], 'dengue: número com ponto de milhar e vírgula')
  assert.deepStrictEqual([zk.casos, zk.variacao, zk.obitos, zk.gestantes, zk.estagio], [38, -25, null, 5, 'Normalidade'], 'zika: 3º número é de gestantes, não de óbitos')
  assert.throws(() => b.lerArboviroses(P([['Outro boletim', 10, 700]])), /mudou de formato/, 'formato novo não grava número errado')
  // vírus respiratórios Nº 8 (SE 01 a 35): laboratório com % à esquerda do vírus, sentinela com % à direita
  const resp = b.lerRespiratorios(P([['Nº', 489, 738], ['8', 525, 738], ['VÍRUS RESPIRATÓRIOS EM ALAGOAS - SE 01 a 35 / 2026', 161, 702], ['Covid-19', 255, 648],
    ['2.518', 93, 630], ['78,2', 191, 630], ['3', 387, 630], ['0,1%', 468, 630], ['SE 28 a 31', 89, 579], ['SE 32 a 35', 182, 579], ['SE 28 a 31', 368, 579], ['SE 32 a 35', 462, 579],
    ['61', 106, 561], ['17', 199, 561], ['0', 388, 561], ['0', 481, 561], ['-72,1%', 95, 534], ['Vigilância Laboratorial', 189, 486], ['Percentual de exames positivos painel viral / Agosto de 2026', 225, 462],
    ['654', 99, 441], ['SARS-CoV-2', 268, 441], ['VSR*', 454, 441], ['0,8 %', 219, 438], ['2,3 %', 406, 438], ['12,1 %', 214, 408], ['Influenza B', 268, 408], ['28,0 %', 400, 408], ['Rinovírus', 454, 408],
    ['SRAG', 268, 360], ['1.749', 140, 342], ['74', 430, 342], ['Casos SE 32 a 35 - 2026', 86, 321], ['193', 72, 297], ['Casos', 93, 297], ['39', 144, 297], ['9', 357, 297], ['1', 423, 297],
    ['48,7%', 81, 195], ['SRAG por Rinovírus', 121, 195], ['100,0%', 355, 195], ['SRAG por Rinovírus', 402, 195],
    ['Vigilância Sentinela de Síndrome Gripal', 127, 141], ['SARS-COV-2', 146, 114], ['5,9%', 286, 114], ['Influenza A', 363, 114], ['37,8%', 501, 114], ['1.811', 78, 105]]))
  assert.deepStrictEqual([resp.numero, resp.se_ate, resp.covid.casos, resp.covid.letalidade, resp.covid.variacao, resp.covid.periodos[1].casos], [8, 35, 2518, 0.1, -72.1, 17])
  assert.deepStrictEqual(resp.laboratorio.positivos.map((x) => [x.nome, x.pct]), [['SARS-CoV-2', 0.8], ['VSR', 2.3], ['Influenza B', 12.1], ['Rinovírus', 28]], '% certo de cada vírus')
  assert.deepStrictEqual([resp.srag.casos, resp.srag.obitos, resp.srag.recente.casos, resp.srag.recente.obitos, resp.srag.predominio_casos[0].pct, resp.srag.predominio_obitos[0].pct], [1749, 74, 193, 9, 48.7, 100])
  assert.deepStrictEqual([resp.sentinela.total, resp.sentinela.virus.map((x) => x.pct)], [1811, [5.9, 37.8]])
  // a página do site lista do mais velho para o mais novo: ordena pela pasta de envio e pelo número
  const h = b.acharBoletins('<a href="https://www.saude.al.gov.br/wp-content/uploads/2025/09/INFORME-ARBOVIROSES-no-16-de-2025.pdf">x</a><a href="https://www.saude.al.gov.br/wp-content/uploads/2026/10/INFORME-VIRUS-RESPIRATORIOS-No-07-10-08-2026.pdf">'
    + '<a href="https://www.saude.al.gov.br/wp-content/uploads/2026/10/INFORME-ARBOVIROSES-7.xlsx-INFORME-ARBOVIROSES-7.pdf"><a href="https://www.saude.al.gov.br/wp-content/uploads/2026/10/INFORME-VIRUS-RESPIRATORIOS-No-08-08-09-2026.pdf">')
  assert.ok(/ARBOVIROSES-7/.test(h.arboviroses[0].url) && /No-08/.test(h.respiratorios[0].url))
  const co = ler('functions/coleta.js')
  assert.ok(/id: 'boletins_sesau'/.test(co) && /SO_DO_BRASIL = \[[^\]]*'boletins_sesau'/.test(co) && /datasus2: \[[^\]]*'boletins_sesau'/.test(co) && /datasus2: \[[^\]]*'boletins_sesau'/.test(ler('functions/ia.js')), 'na coleta no Brasil, na página da Saúde e na análise')
  assert.ok(/'rx_boletim'/.test(ler('src/telas/RaioxSaude.tsx')) && /<BoletimEstado b=\{bol\}/.test(ler('src/telas/RaioxSaude.tsx')), 'cartão do boletim na Saúde')
  assert.ok(/timeadm\/robo_arquivos/.test(ler('functions/robo-arquivos.js')), 'registro do robô no Time ADM')
})

teste('Robô lê o mapa do boletim por cidade (dono 19/12: "tirar print e separar por cidade"): encaixa o mapa do IBGE e lê a cor de cada cidade', () => {
  const m = require('./mapas-pdf')
  // 5 cidades de formatos diferentes (não dá para encaixar em outra posição)
  const R = (codigo, x0, x1, y0, y1) => ({ codigo, aneis: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] })
  const geo = [R('1', -36, -35.7, -9, -9.4), R('2', -35.7, -35, -9, -9.4), R('3', -36, -35.4, -9.4, -10), R('4', -35.4, -35, -9.4, -9.7), R('5', -35.4, -35, -9.7, -10)]
  const cores = [[255, 255, 255], [190, 212, 125], [255, 253, 140], [255, 125, 125]]
  const faixa = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 1 }
  const W = 420, H = 330, s = 260, tx = 30, ty = 12
  const k = Math.cos((-9.5 * Math.PI) / 180)
  const px = Buffer.alloc(W * H * 3, 255)
  const pinta = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2] } }
  const X = (lon) => Math.round((lon * k - -36 * k) * s + tx), Y = (lat) => Math.round((-lat - 9) * s + ty)
  for (const c of geo) {
    const [[x0, y0], [x1], [, y1]] = [c.aneis[0][0], c.aneis[0][1], c.aneis[0][2]]
    for (let y = Y(y0); y <= Y(y1); y++) for (let x = X(x0); x <= X(x1); x++) pinta(x, y, (y === Y(y0) || y === Y(y1) || x === X(x0) || x === X(x1)) ? [70, 70, 70] : cores[faixa[c.codigo]])
  }
  // legenda: caixinhas com borda escura no canto de baixo, de cima para baixo
  cores.forEach((c, i) => { const y0 = 230 + i * 22; for (let y = y0; y <= y0 + 12; y++) for (let x = 6; x <= 36; x++) pinta(x, y, (y === y0 || y === y0 + 12 || x === 6 || x === 36) ? [40, 40, 40] : c) })
  const img = m.comoImagem(W, H, px, 3)
  assert.deepStrictEqual(m.legenda(img), cores, 'legenda: as 4 cores na ordem')
  const r = m.lerMapa(img, geo, ['a', 'b', 'c', 'd'])
  assert.ok(r.nota > 0.8, `encaixe ${r.nota}`)
  assert.deepStrictEqual(Object.fromEntries(r.cidades.map((c) => [c.codigo, c.faixa])), faixa, 'faixa certa de cada cidade')
  assert.throws(() => m.lerMapa(img, geo, ['a', 'b', 'c']), /legenda do mapa tem 4 faixas/, 'legenda diferente da esperada: não grava')
  assert.ok(/lerMapasArbo\(buf, malha\)/.test(ler('functions/boletins-sesau.js')) && /<MapasPorCidade a=\{a\}/.test(ler('src/telas/RaioxSaude.tsx')), 'mapas na coleta do boletim e no cartão')
})

teste('Mapa da rede de saúde (17/12: unidades e SAMU): pontos do CNES no cartão das unidades, SAMU/UPA em destaque', () => {
  const r = ler('src/telas/RaioxSaude.tsx')
  assert.ok(/<MapaRede rede=\{apoio\?\.rede\}/.test(r) && /<Unidades s=\{est\} prod=\{prod \?\? null\} estado=\{estado\} apoio=\{apoio\} \/>/.test(r), 'mapa dentro do cartão das unidades')
  assert.ok(/'42', '73'/.test(r) && /lat: num\(r\.NU_LATITUDE\)/.test(ler('functions/cnes.js')), 'SAMU (42) e UPA (73) no grupo de urgência; o CNES guarda o ponto')
})

teste('Presídios (mapa da gestão, Segurança): planilha do Sisdepen lida pelo robô; superlotação só com cela; cidade x estado', () => {
  const p = require('./presidios')
  const cab = ['ciclo', 'Referência', 'Tipo do Estabelecimento', 'Nome do Estabelecimento', 'UF', 'Município', 'Código IBGE', '1.3 Capacidade do estabelecimento | Masculino | Total', '1.3 Capacidade do estabelecimento | Feminino | Total', '4.1 População prisional | Presos provisórios (sem condenação) | Total', '4.1 População prisional | Total']
  const csv = [cab.join(';'), '19;2025/2;Cela física;"PRESÍDIO A; ""NOVO""";AL;Maceió;2704302.0;400.0;0.0;300.0;600',
    '19;2025/2;Cela física;PRESÍDIO B;AL;Arapiraca;2700300.0;100.0;20.0;10.0;60', '19;2025/2;Domiciliar com monitoramento;"MONITORAMENTO\nELETRÔNICO";AL;Maceió;2704302.0;0;0;0;900',
    '19;2025/2;Cela física;OUTRO ESTADO;PE;Recife;2611606.0;10;0;0;50'].join('\n')
  const u = p.lerBase(csv)
  assert.strictEqual(u.length, 4, 'aspas com ; e quebra de linha dentro do campo')
  assert.strictEqual(u[0].nome, 'PRESÍDIO A; "NOVO"')
  const e = p.resumo(u, { tipo: 'estado', uf: 'AL', codigo: '27' })
  assert.deepStrictEqual([e.unidades_cela, e.vagas, e.presos, e.ocupacao, e.falta_vagas, e.domiciliar.presos, e.domiciliar.monitorados, e.lista[0].nome], [2, 520, 660, 126.9, 140, 900, 900, 'PRESÍDIO A; "NOVO"'], 'estado: só celas na lotação, mais lotada primeiro')
  const m = p.resumo(u, { tipo: 'municipio', uf: 'AL', codigo: '2704302' })
  assert.deepStrictEqual([m.unidades_cela, m.ocupacao, m.pct_provisorios], [1, 150, 50], 'cidade: só as unidades da cidade')
  const c = p.acharCiclos('<a href="https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados/2025/18o-ciclo-base-de-dados-2025-1-semestre-retificado.csv/@@download/file">x</a><a href="/senappen/pt-br/servicos/sisdepen/bases-de-dados/2025/19o-ciclo-base-de-dados-2025-2-semestre.csv/@@download/file">')
  assert.deepStrictEqual([c[0].ciclo, c[0].url.startsWith('https://www.gov.br/'), c.length], [19, true, 2], 'o ciclo mais novo primeiro')
  assert.throws(() => p.lerBase('a;b\n1;2'), /mudou/, 'planilha com outro formato não grava número errado')
  assert.ok(/id: 'presidios'/.test(ler('functions/coleta.js')) && /QUADROS\.presidios/.test(ler('functions/ia.js')) && /<PainelPresidios d=\{pr\}/.test(ler('src/telas/DadosTela.tsx')), 'na coleta, na análise e na página da Segurança')
})

teste('Robô com dado novo coleta na próxima rodada mesmo sendo semanal (19/12: "não vejo nada que já entrou")', () => {
  const c = require('./coleta')
  const f = { id: 'x', intervaloDias: 7, versao: 'v2' }
  const agora = Date.now()
  assert.strictEqual(c.precisaColetar(f, { coletado_em: agora - 3600e3, versao_robo: 'v1' }, agora), true, 'versão mudou: coleta já')
  assert.strictEqual(c.precisaColetar(f, { coletado_em: agora - 3600e3, versao_robo: 'v2' }, agora), false, 'mesma versão: espera os 7 dias')
  assert.ok(c.FONTES.find((x) => x.id === 'cadunico').versao && c.FONTES.find((x) => x.id === 'educacao_inep').versao, 'CadÚnico e INEP com versão')
  assert.ok(/versao_robo: f\.versao/.test(ler('functions/coleta.js')), 'a versão é gravada junto do dado')
})

teste('Botão Atualizar atualiza toda fonte, inclusive arquivo grande (19/12: "independente de qual dia o dado vai atualizar")', () => {
  const co = ler('functions/coleta.js')
  assert.ok(/grandes\.push\(f\)/.test(co) && /await pedirJobBrasil\(inst, grandes\)/.test(co), 'arquivo grande: o botão pede ao job de São Paulo em vez de pular')
  assert.ok(!/SO_COLETA_DIARIA\.includes\(f\)[^\n]*recente: true/.test(co), 'não volta a dizer "já estava atualizado" sem atualizar')
  assert.ok(/process\.env\.FONTES/.test(ler('functions/coleta-rodar.js')), 'o job roda só as fontes pedidas daquele cliente')
  assert.ok(/if \(f\.intervaloDias && !lista\)/.test(co), 'botão ignora o "a cada 7 dias"')
  assert.ok(/x\.pedido\)/.test(ler('src/telas/DadosTela.tsx')), 'a tela avisa que o arquivo grande chega em alguns minutos')
})
teste('Homicídios (mapa da gestão, Segurança, 20/12): série por ano e sexo do SIM, taxa por 100 mil com população que falta entre os vizinhos', () => {
  const h = require('./homicidios')
  const s = h.serieDaTabela([['Ano do Óbito', 'Masc', 'Fem', 'Ign', 'Total'], ['2021', 900, 60, 0, 960], ['2023', 800, 40, 0, 840], ['Total', 1, 1, 1, 1]])
  assert.deepStrictEqual(s.map((x) => [x.ano, x.total, x.mulheres]), [[2021, 960, 60], [2023, 840, 40]], 'linha Total fora, mulheres pela coluna Feminino')
  assert.strictEqual(h.popDoAno({ 2021: 1000, 2024: 1300 }, 2022), 1100, 'ano sem estimativa = reta entre os vizinhos')
  assert.strictEqual(h.taxa(84, 1000000), 8.4)
  assert.strictEqual(h.jovens([{ nome: '15 a 19 anos', n: 10 }, { nome: '20 a 29 anos', n: 30 }, { nome: '30 a 39 anos', n: 99 }]), 40, 'jovens = 15 a 29')
  assert.ok(/Y35/.test(ler('functions/homicidios.js')) && /homicidios: 'tabnet'/.test(ler('functions/coleta.js')), 'critério do Atlas e na fila do TABNET (um pedido por vez)')
  assert.ok(/<PainelHomicidios d=\{hm\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.homicidios/.test(ler('functions/ia.js')), 'na página e na análise')
})

teste('Guarda municipal (MUNIC, 20/12): acha as perguntas pelo nome, conserta "Năo" e separa o ano de criação da guarda do conselho', () => {
  const g = require('./guarda-municipal')
  const ind = [{ id: 1, indicador: 'Segurança Pública', children: [
    { id: 2, indicador: 'Conselho municipal de segurança pública - existência', children: [{ id: 3, indicador: 'Ano de criação' }] },
    { id: 4, indicador: 'Guarda municipal', children: [{ id: 5, indicador: 'Guarda municipal - existência', children: [
      { id: 6, indicador: 'Ano de criação' }, { id: 7, indicador: 'Efetivo em 31 de dezembro de 2022:', children: [{ id: 8, indicador: 'Homens' }, { id: 9, indicador: 'Mulheres' }, { id: 10, indicador: 'Total' }] },
      { id: 11, indicador: 'Principais atividades:', children: [{ id: 12, indicador: '  Ronda escolar' }, { id: 13, indicador: 'Proteção ao patrimônio' }] }] }] }] }]
  const m = g.mapear(ind)
  assert.deepStrictEqual([m.ids.guarda, m.ids.ano_criacao, m.ids.efetivo, m.ids.conselho], [5, 6, 10, 2], 'ano de criação da guarda, não do conselho')
  const c = g.daCidade(m, { 2: 'Năo', 5: 'Sim', 6: '1989', 10: '647', 8: '523', 9: '124', 12: 'Sim', 13: 'Năo' })
  assert.deepStrictEqual([c.guarda, c.conselho, c.efetivo, c.ano_criacao, c.atividades], [true, false, 647, 1989, ['Ronda escolar']])
  assert.strictEqual(g.conserta('Năo'), 'Não')
  assert.ok(/<PainelGuarda d=\{gm\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.guarda/.test(ler('functions/ia.js')) && /'guarda'/.test(ler('functions/conferir-paginas.js')), 'na página, na análise e na conferência')
})
teste('Áreas de risco (Defesa civil, 20/12): setores do Serviço Geológico, muito alto primeiro, soma de pessoas e tipos', () => {
  const r = require('./risco-geologico')
  assert.strictEqual(r.nomeSgb('Maceió', 'al'), 'MACEIÓ (AL)', 'nome da cidade como o SGB grava')
  assert.strictEqual(r.bonito('SÃO JOSÉ DA LAJE (AL)'), 'São José da Laje')
  const ls = [{ num_setor: 'a', local: 'Grota', tipolo_g1: 'Deslizamento', grau_risco: 'Muito alto', num_pess: 60, num_domi: 9 }, { num_setor: 'b', local: 'Rio', tipolo_g1: 'Inundação', tipolo_g2: 'Deslizamento', grau_risco: 'Alto', num_pess: null, num_domi: 5 }].map(r.setor)
  assert.deepStrictEqual([ls[0].peso, ls[1].peso, ls[1].pessoas, ls[1].tipos], [2, 1, 0, ['Inundação', 'Deslizamento']], 'vazio vira 0, vários tipos no setor')
  const t = r.somar(ls)
  assert.deepStrictEqual([t.setores, t.muito_alto, t.pessoas, t.moradias, t.por_tipo[0]], [2, 1, 60, 14, { tipo: 'Deslizamento', setores: 2 }])
  assert.ok(/<PainelRisco d=\{rg\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.risco/.test(ler('functions/ia.js')) && /'risco'/.test(ler('functions/conferir-paginas.js')), 'na página, na análise e na conferência')
})

teste('Avisos de mau tempo no mar (Marinha, 20/12): só a área da costa do estado e só o texto em português', () => {
  const c = require('./chuva-defesa-civil')
  const html = '<p>ÁREA ECHO</p><p>AVISO NR 870/2026</p><p> AVISO DE RESSACA</p><p> EMITIDO ÀS 1200Z - SÁB - 19/DEZ/2026</p><p> LITORAL ENTRE SALVADOR E NATAL. ONDAS DE 2.5 METROS.</p><p> VÁLIDO ATÉ 211200Z.</p>' +
    '<p>ÁREA SUL OCEÂNICA</p><p>AVISO NR 862/2026</p><p> AVISO DE VENTO MUITO FORTE</p><p> EMITIDO ÀS 1700Z - SEX - 18/DEZ/2026</p><p> ÁREA OCEÂNICA.</p><p> VÁLIDO ATÉ 220000Z.</p><p>ECHO AREA</p><p>WARNING NR 870/2026</p>'
  const a = c.lerAvisosMar(html)
  assert.deepStrictEqual(Object.keys(a), ['ECHO', 'SUL OCEANICA'], 'área com acento não se junta à anterior; inglês fica de fora')
  assert.deepStrictEqual([a.ECHO[0].numero, a.ECHO[0].tipo, a.ECHO[0].valido_ate], ['870/2026', 'RESSACA', '211200Z'])
  assert.strictEqual(c.AREA_MAR.AL, 'ECHO', 'Alagoas fica na área ECHO (Salvador a Natal)')
  assert.throws(() => c.lerAvisosMar('<p>nada</p>'), /mudou/, 'página mudada dá erro claro')
})
teste('Seca do mês (Monitor de Secas da ANA, 20/12): faixas acumuladas, pior grau e resumo da região do estado', () => {
  const m = require('./seca-monitor')
  const x = m.lerMes({ mapa: { ano: 2026, mes: 11, final: true, sumario: '<p>Geral.</p>Na Região Nordeste, chuva abaixo da média.</p>Na Região Sul, chuva.</p>' },
    areas: [{ categoria: 'S4', area: 0 }, { categoria: 'S2', area: 4364 }, { categoria: 'S1', area: 10000 }, { categoria: 'S0', area: 10000 }, { categoria: 'S2', area: 1 }] })
  assert.deepStrictEqual([x.pct.S2, x.pct.S1, x.pct.S3, x.pior, x.so.S1, x.sem_seca], [43.64, 100, 0, 'S2', 56.36, 0], 'centésimos viram %, categoria repetida fica a 1ª, falta = 0')
  assert.strictEqual(m.trechoDaRegiao(x.sumario, '27'), 'Na Região Nordeste, chuva abaixo da média.', 'Alagoas (27) = Nordeste')
  assert.strictEqual(m.lerMes({ mapa: {} }), null)
  assert.ok(/<PainelSeca d=\{sec\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.seca/.test(ler('functions/ia.js')) && /'seca'/.test(ler('functions/conferir-paginas.js')), 'na página, na análise e na conferência')
})
teste('Frota de veículos (Mobilidade, 20/12): acha a planilha do mês pelo nome que muda todo ano e soma carros e motos', () => {
  const f = require('./frota')
  const p = f.acharPlanilhas('<a href="/x/Frota_por_municipio_e_tipo_Outubro_2026.xlsx/@@download/file"><a href="/x/Frota_por_municipio_e_tipo_Maro_2026.xlsx/@@download/file"><a href="/x/F_Frota_por_UF_Municipio_ANO_FAB_MOD_Outubro_2026.xlsx/@@download/file"><a href="/x/copy_of_FrotaporMunicpioeTipoSETEMBRO2026.xlsx/@@download/file">', 2026)
  assert.deepStrictEqual(p.map((x) => x.mes), [10, 9, 3], 'mês mais novo primeiro; "Maro" é março; planilha de ano de fabricação fica de fora')
  const cab = ['UF', 'MUNICIPIO', 'TOTAL', 'AUTOMOVEL', 'MOTOCICLETA', 'MOTONETA', 'ONIBUS', 'MICRO-ONIBUS']
  const linhas = [['Frota...'], cab, cab, ...Array.from({ length: 1000 }, (_, i) => ['XX', 'C' + i, 1, 1, 0, 0, 0, 0]), ['AL', 'MACEIO', 100, 50, 30, 10, 5, 5]]
  const ls = f.lerFrota(linhas)
  const m = ls.find((l) => l.cidade === 'MACEIO')
  assert.deepStrictEqual([m.total, f.agrupar(m.tipos).motos, f.agrupar(m.tipos).onibus], [100, 40, 10], 'cabeçalho repetido pulado; MICRO-ONIBUS conta como ônibus')
  assert.throws(() => f.lerFrota([['a', 'b']]), /mudou/)
  assert.throws(() => f.lerFrota([cab, ['AL', 'MACEIO', 1]]), /curta/, 'planilha curta não grava número errado')
  assert.ok(/<PainelFrota d=\{fr\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.frota/.test(ler('functions/ia.js')), 'na página e na análise')
})

teste('Mortes no trânsito (Mobilidade, 20/12): mesmo robô dos homicídios com acidentes de transporte (V01 a V99) e tipo de vítima', async () => {
  const h = require('./homicidios')
  const t = [['Ano do Óbito', 'Masc', 'Fem', 'Total'], ['2021', 300, 60, 360], ['2022', 310, 55, 365], ['2023', 320, 40, 360]]
  const pedidos = []
  const tab = async (q) => { pedidos.push(q.filtros[0][0]); if (/^Grande/.test(q.filtros[0][0])) throw new Error('sem'); if (q.coluna) return { tabela: t }
    if (q.linha[0] === 'Grupo CID-10') return { tabela: [['G', 'Óbitos'], ['Motociclista traumatizado em um acidente de transporte', 200], ['Pedestre traumatizado em um acidente de transporte', 100], ['Total', 300]] }
    return { tabela: [['x', 'Óbitos'], ['20 a 29 anos', 10], ['Total', 10]] } }
  const r = await h.coletarTransito({ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' }, { tab, buscar: async () => ({ ok: true, json: async () => [{}, { D3N: '2021', V: '1000000' }, { D3N: '2023', V: '1000000' }] }) })
  assert.deepStrictEqual([r.taxa, r.vitimas[0].nome, r.vitimas[0].pct], [36, 'Motociclista', 66.7])
  assert.ok(pedidos.includes('Grupo CID-10') && /V01 a V99/.test(r.criterio), 'sem o grande grupo, junta os grupos de cada vítima')
  assert.ok(/transito_obitos: 'tabnet'/.test(ler('functions/coleta.js')) && /tipo="transito"/.test(ler('src/telas/DadosTela.tsx')), 'na fila do TABNET e na página')
})
teste('Mortes no trânsito (trava 20/12): nome de grupo diferente no TABNET real não derruba a fonte; junta todo grupo de transporte, sem sequela', () => {
  const tb = require('./tabnet'), h = require('./homicidios')
  const ops = ['Todas as categorias', 'Agressões', 'Pedestre traum acid transp', 'Ocupante veíc transp pesado traum acid transp', 'Ocupante ônibus traumat acid transp',
    'Motociclista traum acid transp', 'Acidentes de transporte por água', 'Seqüelas de acidentes de transporte', 'Afogamento e submersão acidentais']
    .map((texto, i) => ({ texto, valor: i ? String(i) : 'TODAS_AS_CATEGORIAS__' }))
  const f = { def: 'sim/cnv/obt10al.def', c: { 'SGrupo_CID-10': ops } }
  const pegou = Object.values(tb.filtro(f, 'Grupo CID-10', h.GRUPO_TRANSPORTE))[0].map((o) => o.texto)
  assert.deepStrictEqual(pegou, ops.slice(2, 7).map((o) => o.texto), 'pega as 5 vítimas de transporte; fora agressão, sequela, afogamento e "todas"')
  assert.throws(() => tb.filtro(f, 'Grupo CID-10', /^nada$/), /sem opção/)
  const t = h.TRANSITO.filtros.map((x) => x[1])
  assert.ok(t.indexOf(h.GRUPO_TRANSPORTE) > 0 && t.indexOf(h.GRUPO_TRANSPORTE) < h.TRANSITO.filtros.length - 1, 'a busca pelo texto vem antes da lista de nomes fixos')
})
teste('Censo 2022 (Habitação e Saneamento, 20/12): esgoto e lixo somam as categorias pelo nome; nome da cidade sem a UF', () => {
  const c = require('./censo-moradia')
  const v = c.lerPercentuais({ 6805: [{ D1C: '1', D1N: 'Maceió - AL', D4N: 'Rede geral, rede pluvial ou fossa ligada à rede', V: '48.29' }, { D1C: '1', D1N: 'Maceió - AL', D4N: 'Rede geral ou pluvial', V: '40.9' },
    { D1C: '1', D1N: 'Maceió - AL', D4N: 'Fossa rudimentar ou buraco', V: '25.18' }, { D1C: '1', D1N: 'Maceió - AL', D4N: 'Vala', V: '2.64' }], 6892: [{ D1C: '1', D1N: 'Maceió - AL', D4N: 'Coletado', V: '97.69' }, { D1C: '1', D1N: 'Maceió - AL', D4N: 'Coletado no domicílio por serviço de limpeza', V: '90' }] })
  assert.deepStrictEqual([v['1'].nome, v['1'].esgoto_rede, v['1'].esgoto_ruim, v['1'].lixo_coletado], ['Maceió', 48.29, 27.82, 97.69], 'subcategoria não soma duas vezes')
  assert.strictEqual(c.nomeCidade('Olho d\'Água Grande (AL)'), "Olho d'Água Grande")
  assert.ok(/<PainelSaneamento d=\{sanea\}/.test(ler('src/telas/DadosTela.tsx')) && /<PainelFavelas d=\{fv\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.favelas/.test(ler('functions/ia.js')), 'nas páginas e na análise')
})
teste('Arrecadação própria (20/12): 12 meses do RREO Anexo 03 na ordem certa, por código da conta, cidade e estado', () => {
  const a = require('./arrecadacao')
  const it = []
  for (let i = 0; i <= 11; i++) it.push({ cod_conta: 'IPTULiquidoExcetoTransferenciasEFUNDEB', coluna: i ? `<MR-${i}>` : '<MR>', valor: 100 - i })
  it.push({ cod_conta: 'IPTULiquidoExcetoTransferenciasEFUNDEB', coluna: 'TOTAL (ÚLTIMOS 12 MESES)', valor: 1134 }, { cod_conta: 'ReceitaTributariaLiquidaExcetoTransferenciasEFUNDEB', coluna: 'TOTAL (ÚLTIMOS 12 MESES)', valor: 5000 })
  const r = a.lerAnexo(it, 'municipio', { ano: 2026, mes: 10 })
  assert.deepStrictEqual([r.iptu.meses[0], r.iptu.meses[11], r.iptu.total12, r.total.total12], [{ mes: '2025-11', valor: 89 }, { mes: '2026-10', valor: 100 }, 1134, 5000], 'MR-11 = 11 meses antes; MR = último mês')
  assert.ok(!r.icms && a.IMPOSTOS.estado.some(([k]) => k === 'icms'), 'cidade não lê ICMS; estado lê')
  assert.throws(() => a.lerAnexo([], 'municipio', { ano: 2026, mes: 10 }), /mudou/)
  assert.ok(/<PainelArrecadacao d=\{arr\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.arrecadacao/.test(ler('functions/ia.js')) && /'arrecadacao'/.test(ler('functions/conferir-paginas.js')), 'na página, na análise e na conferência')
})
teste('Servidores por vínculo (Pessoas, 20/12): acha o bloco de RH pelo nome, com o Total dentro ou logo depois do grupo', () => {
  const s = require('./servidores')
  const filhos = [{ id: 2, indicador: 'Estatutários' }, { id: 3, indicador: 'Somente comissionados' }, { id: 4, indicador: 'Sem vínculo permanente' }]
  const dentro = s.mapearRh([{ indicador: 'RECURSOS HUMANOS POR VÍNCULO', children: [{ id: 1, indicador: 'Composição do quadro de pessoal da administração direta', children: [...filhos, { id: 5, indicador: 'Total' }] },
    { id: 6, indicador: 'Composição do quadro de pessoal da administração indireta', children: [{ id: 7, indicador: 'Administração indireta - existência' }, { id: 8, indicador: 'Total' }] }] }])
  assert.deepStrictEqual([dentro.estatutarios, dentro.comissionados, dentro.sem_vinculo, dentro.total, dentro.indireta], [2, 3, 4, 5, 8])
  const depois = s.mapearRh([{ indicador: 'RECURSOS HUMANOS POR VÍNCULO', children: [{ id: 1, indicador: 'Composição do quadro de pessoal da administração direta', children: filhos }, { id: 9, indicador: 'Total' }] }])
  assert.strictEqual(depois.total, 9, 'ESTADIC 2024: Total logo depois do grupo')
  assert.strictEqual(s.mapearRh([{ indicador: 'Outra coisa' }]), null)
  assert.ok(/<PainelServidores d=\{srv\}/.test(ler('src/telas/DadosTela.tsx')) && /QUADROS\.servidores/.test(ler('functions/ia.js')) && /'servidores'/.test(ler('functions/conferir-paginas.js')), 'na página, na análise e na conferência')
})
teste('estrutura por área (MUNIC/ESTADIC, 20/12): nada pessoal do gestor, Sim/Não vira uma linha, cada página só o seu bloco', () => {
  const m = require('./munic-estrutura')
  for (const q of ['Sexo do(a) titular do órgão gestor', 'Idade do(a) titular', 'Cor/raça do(a) titular', 'Escolaridade do(a) titular do órgão gestor']) assert.ok(m.PESSOAL.test(q.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()), `"${q}" iria para a tela`)
  const bloco = { id: 1, indicador: 'Cultura', children: [
    { id: 2, indicador: 'Órgão gestor da cultura e perfil do gestor', children: [{ id: 3, indicador: 'Caracterização do órgão gestor' }, { id: 4, indicador: 'Sexo do(a) titular do órgão gestor' }] },
    { id: 5, indicador: 'Equipamentos', children: [{ id: 6, indicador: 'Existem no município:', children: [{ id: 7, indicador: 'Museus' }, { id: 8, indicador: 'Teatros' }, { id: 9, indicador: 'Cinemas' }] }] },
  ] }
  const g = m.montar(bloco, { 3: 'Secretaria exclusiva', 4: 'Feminino', 7: 'Sim', 8: 'Não', 9: 'Sim' })
  assert.strictEqual(g[0].titulo, 'Órgão gestor da cultura')
  assert.ok(!JSON.stringify(g).includes('Feminino'), 'perfil pessoal do gestor vazou para a tela')
  assert.deepStrictEqual(g[1].itens, [{ q: 'Existem no município', a: 'Museus · Cinemas' }])
  for (const q of ['direitos', 'cultura', 'esporte']) assert.deepStrictEqual(ia.QUADROS[q], ['munic_estrutura'])
  assert.deepStrictEqual(ia.QUADROS.agro, ['producao_agro', 'munic_estrutura'])
  for (const bs of Object.values(ia.BLOCOS_QUADRO)) for (const b of bs) assert.ok(m.BLOCOS[b], `bloco "${b}" não existe`)
  const tela = fs.readFileSync(path.join(__dirname, '../src/telas/DadosTela.tsx'), 'utf8')
  for (const [q, bs] of Object.entries(ia.BLOCOS_QUADRO)) assert.ok(tela.includes(`atual === '${q}' && <EstruturaMunic d={est} blocos={${JSON.stringify(bs).replace(/"/g, "'").replace(/,/g, ', ')}}`), `página "${q}" não mostra ${bs.join(', ')}`)
})

teste('produção do campo (IBGE PAM/PPM, 20/12): valor em R$ (IBGE manda em mil), subgrupo de rebanho não conta duas vezes', () => {
  const m = require('./producao-agro')
  const L = (D2C, D3C, D4C, D4N, V, MN) => ({ D2C, D3C, D4C, D4N, V, MN })
  const p = m.porProduto([L('214', '2025', '1', 'Cana-de-açúcar', '100', 'Toneladas'), L('215', '2025', '1', 'Cana-de-açúcar', '5', 'Mil Reais'), L('215', '2024', '1', 'Cana-de-açúcar', '4', 'Mil Reais'), L('215', '2025', '2', 'Milho', '-', 'Mil Reais')], 214, 215)
  const l = m.lista(p, 2025, 2024)
  assert.deepStrictEqual(l.map((x) => [x.nome, x.valor, x.valor_ant, x.qtd]), [['Cana-de-açúcar', 5000, 4000, 100]])
  assert.strictEqual(m.bonito('Suíno - total'), 'Porcos')
  assert.ok(/DENTRO = \/\^\(Suíno - matrizes\|Galináceos - galinhas\)\//.test(fs.readFileSync(path.join(__dirname, 'producao-agro.js'), 'utf8')), 'matrizes e galinhas iam somar duas vezes')
})

teste('economia (IBGE CEMPRE e PNAD, 20/12): campos pelo código da variável e só as seções da CNAE', () => {
  const m = require('./economia-ibge')
  const j = m.juntar([{ D2C: '707', D3C: '2024', D4N: 'G Comércio', V: '10' }, { D2C: '10143', D3C: '2024', D4N: 'G Comércio', V: '2000.5' }, { D2C: '367', D3C: '2024', V: '-' }])
  assert.deepStrictEqual(j, { 'Comércio': { 2024: { ocupados: 10, salario: 2000.5 } } })
  const src = fs.readFileSync(path.join(__dirname, 'economia-ibge.js'), 'utf8')
  assert.ok(src.includes("filter((x) => /^[A-Z]\\s/.test(x.D4N || ''))"), 'divisões da CNAE iam somar junto com as seções')
  for (const [q, f] of [['empresas', 'empresas_cempre'], ['desemprego', 'desemprego_pnad']]) assert.deepStrictEqual(ia.QUADROS[q], [f])
})

teste('exportações (Comex Stat, 20/12): mesmos meses nos dois anos, nome do produto curto, cidade pela /cities', async () => {
  const m = require('./exportacoes')
  const pedidos = []
  const buscar = async (url, o) => {
    if (url.endsWith('/general/dates/updated')) return { ok: true, json: async () => ({ data: { year: '2026', monthNumber: '11' } }) }
    const b = JSON.parse(o.body); pedidos.push([url, b])
    return { ok: true, json: async () => ({ data: { list: b.details.length ? [{ heading: 'Açúcares de cana; outros', country: 'China', metricFOB: '10' }] : [{ metricFOB: b.period.from.startsWith('2026') ? '120' : '100' }] } }) }
  }
  const d = await m.coletarExportacoes({ tipo: 'cidade', codigo: '2704302', nome: 'Maceió' }, { buscar })
  assert.strictEqual(d.var_exportacoes, 20)
  assert.ok(pedidos.every(([u, b]) => u.endsWith('/cities') && b.period.to.endsWith('-11') && b.filters[0].values[0] === 2704302), 'período ou lugar errado')
  assert.strictEqual(d.produtos[0].nome, 'Açúcares de cana')
  assert.ok(m.curto('x'.repeat(200)).length <= 70)
})

teste('fundo a fundo (Transferegov, 20/12): Prefeitura só o ente municipal da cidade; Governo os entes estaduais; saldo zero em tudo vira sem informação', async () => {
  const m = require('./fundo-a-fundo')
  const P = (id, tipo, cod, fim, valor) => ({ id_plano_acao: id, id_programa: 1, descricao_tipo_unidade_ente_plano_acao: tipo, codigo_ibge_municipio_ente_recebedor_plano_acao: cod, data_fim_vigencia_plano_acao: fim, valor_total_plano_acao: valor, situacao_plano_acao: 'AUTORIZADO', objetivos_plano_acao: 'x' })
  const planos = [P(1, 'Ente Municipal', 2704302, '2029-12-31', 10), P(2, 'Ente Estadual/Distrital', 2704302, '2029-12-31', 20), P(3, 'Ente Municipal', 2700300, '2029-12-31', 30)]
  const buscar = async (url) => ({ ok: true, json: async () => (url.includes('/planos-acao?') ? { data: planos, total_pages: 1 } : url.includes('/programas') ? { data: [{ nome_programa: 'PNAB', ano_programa: 2025 }] } : { data: [{ saldo_final_dado_bancario: 0 }] }) })
  const c = await m.coletarFundoAFundo({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { buscar, hoje: new Date('2026-12-20') })
  assert.deepStrictEqual([c.planos, c.valor, c.saldo_conta], [1, 10, null])
  const e = await m.coletarFundoAFundo({ tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }, { buscar, hoje: new Date('2026-12-20') })
  assert.deepStrictEqual([e.planos, e.valor], [1, 20])
})

teste('propostas de convênio (Transferegov, 20/12): só o próprio governo, grupos certos e proposta de teste "xxxx" fora', async () => {
  const m = require('./propostas-convenio')
  assert.deepStrictEqual(['Em Complementação pelo Estado/Município', 'Em Análise pelo Órgão Concedente', 'Aprovadas', 'Rejeitadas'].map(m.GRUPO), ['complementar', 'analise', 'aprovada', 'rejeitada'])
  const urls = []
  const P = (g, v, obj = 'obra') => ({ nr_proposta: g + v, sit_proposta_grupo: g, vl_repasse_prop: String(v), vl_contrapartida_prop: '0', objeto_proposta: obj })
  const buscar = async (u) => { urls.push(u); return { ok: true, json: async () => ({ data: u.includes('ano_prop=2026') ? [P('Em Complementação pelo Estado/Município', 10), P('Aprovadas', 5), P('Aprovadas', 7, 'xxxxxxxx')] : [], total_pages: 1 }) } }
  const d = await m.coletarPropostas({ tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, { buscar, hoje: new Date('2026-12-20') })
  assert.deepStrictEqual([d.total, d.valor, d.complementar.length], [2, 10, 1])
  assert.ok(urls.filter((u) => u.includes('/propostas?')).every((u) => u.includes('cod_munic_ibge=2704302') && u.includes(encodeURIComponent('Administração Pública Municipal'))), 'pegaria ONG ou outra cidade')
  assert.ok(urls.filter((u) => u.includes('/proponentes?')).every((u) => u.includes('cod_municipio_ibge=2704302') && u.includes(encodeURIComponent('Administração Pública Municipal'))), 'Novo PAC pegaria proponente de fora')
})

teste('previdência (ISP, 20/12): pega o resultado FINAL mais novo, nunca o preliminar; acha a aba pelo nome', () => {
  const m = require('./previdencia-isp')
  const html = '<a href="https://www.gov.br/x/ISP2026ResultadoFinal_17_12_2026.xlsx"></a><a href="https://www.gov.br/x/ISPVALIDAO_DE_DADOS_2026.xlsx"></a><a href="https://www.gov.br/x/resultado-final-isp-2025-_-publicado.xlsx"></a><a href="https://www.gov.br/x/ISP_2024RESULTADOPRELIMINARdivulgao.xlsx"></a>'
  assert.deepStrictEqual(m.acharPlanilha(html), { url: 'https://www.gov.br/x/ISP2026ResultadoFinal_17_12_2026.xlsx', ano: 2026 })
  assert.ok(/function folhaDaAba\(z, aba\)/.test(fs.readFileSync(path.join(__dirname, 'inep.js'), 'utf8')), 'leitor de planilha perdeu a escolha da aba')
})

teste('IFGF (Firjan, 20/12): usa o arquivo ativo (não o comentado) e os conceitos A a D da Firjan', () => {
  const m = require('./ifgf')
  const html = "$.ajax({\n  //url: '/data/files/5E/x/dados-2025.json',\n  url: '/data/files/E0/y/dados-2025-final.json',\n})"
  assert.strictEqual(m.acharJson(html), 'https://portal.firjan.com.br/data/files/E0/y/dados-2025-final.json')
  assert.deepStrictEqual([0.85, 0.7, 0.5, 0.2].map((v) => m.conceito(v)[0]), ['A', 'B', 'C', 'D'])
})

teste('dívida ativa (DCA, 20/12): soma curto e longo prazo pelo código da conta e não conta a linha "Consolidação" duas vezes', () => {
  const m = require('./divida-ativa')
  const ab = [
    { cod_conta: 'P1.1.2.5.0.00.00', valor: 100 }, { cod_conta: 'P1.1.2.5.1.00.00', valor: 100 },
    { cod_conta: 'P1.2.1.1.1.04.00', valor: 900 }, { cod_conta: 'P1.1.2.6.0.00.00', valor: 5 }, { cod_conta: 'P1.2.1.1.1.05.00', valor: 5 },
    { cod_conta: 'P1.2.1.1.1.99.00', valor: 700 },
  ]
  const ic = [{ cod_conta: 'RO1.1.0.0.00.0.0', coluna: 'Receitas Brutas Realizadas', valor: 500 }, { cod_conta: 'RO1.1.0.0.00.0.0', coluna: 'Deduções - FUNDEB', valor: 80 }]
  assert.deepStrictEqual(m.lerAno(ab, ic), { tributaria: 1000, nao_tributaria: 10, total: 1010, impostos_ano: 500 })
  assert.strictEqual(m.lerAno([], ic), null)
})

teste('impostos comparados (DCA, 20/12): usa a receita BRUTA (não a dedução do FUNDEB) e compara só com a mesma região', () => {
  const m = require('./impostos-comparados')
  const it = [{ cod_conta: 'RO1.1.0.0.00.0.0', coluna: 'Deduções - FUNDEB', valor: 9 }, { cod_conta: 'RO1.1.0.0.00.0.0', coluna: 'Receitas Brutas Realizadas', valor: 100 }, { cod_conta: 'RO1.1.1.2.50.0.0', coluna: 'Receitas Brutas Realizadas', valor: 30 }]
  assert.deepStrictEqual(m.lerReceitas(it, 'municipio'), { total: 100, iptu: 30, iss: 0, itbi: 0 })
  assert.strictEqual(Object.keys(m.CAPITAIS).filter((c) => c[0] === '2').length, 9, 'faltou capital do Nordeste')
  assert.strictEqual(Object.keys(m.ESTADOS).length, 27, 'faltou estado')
})

teste('moradia precária (Censo 2022, 20/12): soma só as paredes precárias e conta "mais de 3 por quarto"', () => {
  const m = require('./censo-moradia')
  const L = (cat, v) => ({ D1C: '1', D1N: 'X (AL)', D4C: cat, V: String(v) })
  const r = m.lerPrecarios([L('13233', 1000), L('73073', 900), L('73074', 10), L('73076', 5), L('13226', 5)], [L('71975', 2), L('71977', 1), L('3247', 50)], [L('73090', 40), L('73089', 100)], [L('1055', 300), L('73553', 20), L('73126', 600)])
  assert.strictEqual(r['1'].paredes_ruins, 20)
  assert.strictEqual(r['1'].cortico_degradado, 3)
  assert.strictEqual(r['1'].adensado_pct, 4)
  assert.strictEqual(r['1'].alugados_pct, 30)
})

teste('programas abertos (Transferegov, 20/12): só DISPONIBILIZADO com prazo aberto hoje, um por programa, voluntária primeiro', () => {
  const m = require('./programas-abertos')
  const L = (id, sit, ini, fim, e1, e2) => ({ id_programa: id, sit_programa: sit, nome_programa: 'P' + id, desc_orgao_sup_programa: 'M', dt_prog_ini_receb_prop: ini, dt_prog_fim_receb_prop: fim, dt_prog_ini_emenda_par: e1, dt_prog_fim_emenda_par: e2 })
  const r = m.abertos([L(1, 'DISPONIBILIZADO', null, null, '2026-01-01', '2026-12-31'), L(2, 'DISPONIBILIZADO', '2026-01-01', '2026-12-31'), L(2, 'DISPONIBILIZADO', '2026-01-01', '2026-12-31'),
    L(3, 'CADASTRADO', '2026-01-01', '2026-12-31'), L(4, 'DISPONIBILIZADO', '2026-01-01', '2026-06-30')], new Date('2026-12-20T12:00:00Z'))
  assert.deepStrictEqual(r.map((p) => p.id), [2, 1])
  assert.strictEqual(r[0].janelas.length, 1)
})

teste('lixo (SINISA, 20/12): acha a coluna pelo código do indicador e a média do estado é pesada pela população', () => {
  const m = require('./sinisa-residuos')
  const linhas = [['título'], ['RESPONDEU', 'CÓDIGO DO IBGE', 'MUNICÍPIO', 'UF', 'POPULAÇÃO TOTAL', 'IRS0002', 'IRS0001', 'IRS3002'],
    ['Sim', '2704302', 'Maceió', 'AL', '900', '100', '99', '0'], ['Sim', '2700102', 'Água Branca', 'AL', '100', '50', '9', '40'], ['Não', '2700201', 'Anadia', 'AL', '50', 'null', '', '']]
  const c = m.lerIndicadores(linhas)
  assert.strictEqual(c['2704302'].coleta_total, 99)
  assert.strictEqual(c['2700201'].coleta_total, null)
  const r = m.resumoEstado(Object.values(c))
  assert.strictEqual(r.coleta_total, 90)
  assert.deepStrictEqual(r.cidades_destino_inadequado.map((x) => x.nome), ['Água Branca'])
  assert.deepStrictEqual(r.nao_responderam, ['Anadia'])
  assert.strictEqual(m.acharZip('<a href="https://www.gov.br/x/2026/sinisa_residuos_planilhas_2025.zip">', 'https://www.gov.br/x/2026'), 'https://www.gov.br/x/2026/sinisa_residuos_planilhas_2025.zip')
})

teste('água e esgoto (SINISA, 20/12): coluna pelo código do indicador, acha os dois .rar e o .rar abre sem programa externo', () => {
  const m = require('./sinisa-agua-esgoto')
  const linhas = [['x'], ['cod_IBGE', 'Macrorregião', 'Município', 'UF', 'Capital', 'RM', 'CAD0002', 'CAD0003', 'CAD0005', 'CAD0006', 'IES0001', 'IES0007'],
    ['2704302', 'Nordeste', 'Maceió', 'AL', 'Sim', '', '', '', '', 'CASAL | BRK RMM', '40,39', '33.36']]
  const c = m.lerPlanilha(linhas, 'esgoto')['2704302']
  assert.strictEqual(c.esgoto_total, 40.39)
  assert.strictEqual(c.esgoto_tratado_domicilios, 33.36)
  assert.strictEqual(c.prestador_esgoto, 'CASAL e BRK RMM')
  const r = m.acharRars('<a href="/x/2026/PlanilhasAgua.rar"></a><a href="/x/2026/PlanilhasEsgotamentoSanitrio.rar"></a>', 'https://www.gov.br/x/2026')
  assert.ok(r.agua.endsWith('PlanilhasAgua.rar') && r.esgoto.endsWith('PlanilhasEsgotamentoSanitrio.rar'))
  assert.ok(require('./package.json').dependencies['node-unrar-js'], 'sem o leitor de .rar')
})

teste('agricultura familiar (MI Social, 20/12): PAA do ano = último mês acumulado de cada cidade; cisternas são estoque (não soma meses)', () => {
  const m = require('./agricultura-familiar')
  const r = m.resumir([
    { anomes_s: '202609', codigo_ibge: '1', recur_pagos_agricul_paa_f: 10, agricultores_fornec_paa_i: 2 }, { anomes_s: '202610', codigo_ibge: '1', recur_pagos_agricul_paa_f: 30, agricultores_fornec_paa_i: 3 },
    { anomes_s: '202610', codigo_ibge: '2', recur_pagos_agricul_paa_f: 5, agricultores_fornec_paa_i: 1 },
    { anomes_s: '202511', codigo_ibge: '1', qtd_cisternas_entregues_consumo_mds_i: 90 }, { anomes_s: '202611', codigo_ibge: '1', qtd_cisternas_entregues_consumo_mds_i: 100 }, { anomes_s: '202610', codigo_ibge: '1', qtd_cisternas_entregues_consumo_mds_i: 99 },
  ])
  assert.deepStrictEqual(r.anos.map((a) => [a.ano, a.valor, a.agricultores]), [[2026, 35, 4]])
  assert.strictEqual(r.cisternas.beber, 100)
  assert.strictEqual(r.cisternas.beber_12m_antes, 90)
})

teste('convivência (SISC, 20/12): usa só os meses com usuários e soma as cidades do mesmo mês', () => {
  const m = require('./convivencia')
  const r = m.resumir([{ anomes_s: '202609', codigo_ibge: '1' }, { anomes_s: '202608', codigo_ibge: '1', sisc_qtd_total_usuarios_i: 10, sisc_qtd_usuarios_trabalho_infantil_i: 2 },
    { anomes_s: '202608', codigo_ibge: '2', sisc_qtd_total_usuarios_i: 5 }, { anomes_s: '202611', codigo_ibge: '1', cadsuas_qtd_cras_i: 3 }])
  assert.deepStrictEqual(r.serie.map((x) => [x.mes, x.total]), [['202608', 15]])
  assert.strictEqual(r.serie[0].situacoes.usuarios_trabalho_infantil_i, 2)
  assert.strictEqual(r.cras, 3)
})

teste('gasto do Estado (Transparência AL, 20/12): soma por órgão, separa a folha e lê a área; prefeitura não é falha', async () => {
  const m = require('./despesa-estado')
  const r = m.lerOrgaos([
    { orgao_descricao: '21000 - SECRETARIA DE ESTADO DA SAÚDE', descricao_natureza2: '1 - PESSOAL E ENCARGOS SOCIAIS', empenhado: '100,00', liquidado: '90,00', pago: '80,00' },
    { orgao_descricao: '21000 - SECRETARIA DE ESTADO DA SAÚDE', descricao_natureza2: '3 - OUTRAS DESPESAS CORRENTES', empenhado: 50, liquidado: 40, pago: 20 },
    { orgao_descricao: 'SECRETARIA DE ESTADO DA EDUCAÇÃO', descricao_natureza3: 'PESSOAL E ENCARGOS SOCIAIS', empenhado: 10, liquidado: 10, pago: 10 },
  ])
  assert.strictEqual(r.orgaos[0].nome, 'Secretaria de Estado da Saúde')
  assert.strictEqual(r.orgaos[0].pago, 100); assert.strictEqual(r.orgaos[0].pessoal.pago, 80)
  assert.strictEqual(r.pessoal.pago, 90); assert.strictEqual(r.total.empenhado, 160)
  assert.deepStrictEqual(m.lerFuncoes([{ pt_funcao_id__descricao_funcao: '10 - SAÚDE', pago: '1.000,50' }]).map((f) => [f.nome, f.pago]), [['Saúde', 1000.5]])
  const u = m.urlConsulta('01/01/2026', '19/12/2026', ['orgao_descricao', 'descricao_natureza2'], 5000, 0)
  assert.ok(/visualizar=orgao_descricao&visualizar=descricao_natureza2/.test(u) && /valor=empenhado&valor=liquidado&valor=pago/.test(u))
  const p = await m.coletarDespesaEstado({ tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' })
  assert.strictEqual(p.so_estado, true)
  const co = ler('functions/coleta.js')
  assert.ok(/SO_DO_BRASIL = \[[^\]]*'despesa_estado'/.test(co), 'o portal de AL só abre do Brasil')
})

teste('royalties (Siconfi DCA I-C, 20/12): plano novo e antigo, receita bruta, uma vez cada conta', () => {
  const m = require('./royalties')
  const b = (cod_conta, valor, coluna = 'Receitas Brutas Realizadas') => ({ cod_conta, valor, coluna })
  const novo = m.lerAno([b('RO1.7.1.2.00.0.0', 30), b('RO1.7.1.2.52.0.0', 25), b('RO1.7.1.2.52.0.0', 25), b('RO1.7.1.2.52.0.0', 5, 'Deduções - FUNDEB'),
    b('RO1.7.1.2.51.0.0', 5), b('RO1.7.1.2.52.4.0', 18), b('RO1.0.0.0.00.0.0', 3000)])
  assert.strictEqual(novo.total, 30); assert.strictEqual(novo.petroleo, 25); assert.strictEqual(novo.minerais, 5); assert.strictEqual(novo.pct, 1)
  assert.deepStrictEqual(novo.detalhe, [{ nome: 'Fundo Especial do Petróleo (FEP)', valor: 18 }])
  const velho = m.lerAno([b('RO1.7.1.8.02.0.0', 21), b('RO1.7.1.8.02.2.0', 1), b('RO1.7.1.8.02.3.0', 9), b('RO1.7.1.8.02.6.0', 11), b('RO1.7.2.8.02.0.0', 2), b('RO1.7.2.8.02.3.0', 2)])
  assert.strictEqual(velho.total, 23); assert.strictEqual(velho.petroleo, 22); assert.strictEqual(velho.minerais, 1)
  assert.strictEqual(m.lerAno([]), null)
})

teste('queimadas (INPE, 20/12): só o satélite de referência, cidade pelo código no mensal e pelo nome no anual, mesmo período', async () => {
  const m = require('./queimadas')
  const lugar = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió' }
  assert.ok(m.doLugarMensal({ satelite: 'AQUA_M-T', municipio_id: '2704302', estado_id: '27' }, lugar))
  assert.ok(!m.doLugarMensal({ satelite: 'NOAA-21', municipio_id: '2704302', estado_id: '27' }, lugar), 'outro satélite não conta')
  assert.ok(m.doLugarAnual({ estado: 'ALAGOAS', municipio: 'MACEIÓ' }, lugar) && !m.doLugarAnual({ estado: 'PERNAMBUCO', municipio: 'MACEIÓ' }, lugar))
  const linhas = []
  for await (const l of m.linhasCsv([Buffer.from('id,data_pas\r\n1,2025-01-0'), Buffer.from('5 10:00:00\n2,2025-03-01 10:00:00\n')])) linhas.push(l)
  assert.deepStrictEqual(linhas.map((l) => l.data_pas), ['2025-01-05 10:00:00', '2025-03-01 10:00:00'])
  const c = m.novo(); m.contar(c, '2025-01-05', null); m.contar(c, '2025-03-01', null)
  assert.strictEqual(m.ateODia(c, '0228'), 1); assert.strictEqual(m.juntar([c, c]).meses[2], 2)
})

teste('queimadas (24/12): mês guardado volta do banco sem as listas vazias e a coleta da cidade não quebra', () => {
  const m = require('./queimadas')
  const c = m.novo(); m.contar(c, '2026-01-05', null)
  // o Firebase apaga lista vazia ao gravar
  const doBanco = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => !(v && typeof v === 'object' && !Object.keys(v).length)))
  assert.ok(!('cidades' in doBanco(c)))
  const j = m.juntar([doBanco(c), doBanco(m.novo())])
  assert.strictEqual(j.n, 1); assert.strictEqual(j.meses[0], 1); assert.strictEqual(m.ateODia(j, '0105'), 1)
})

teste('crédito rural (SICOR, 20/12): soma finalidades até o mês, Pronaf = programa 0001, cidade pelo nome sem acento', () => {
  const m = require('./credito-rural')
  const e = m.lerEstado([{ MesEmissao: '01', cdPrograma: '0001', nomePrograma: 'PRONAF - PROGRAMA NA...', VlCusteio: 10, QtdCusteio: 2, VlInvestimento: 5, QtdInvestimento: 1 },
    { MesEmissao: '02', cdPrograma: '0999', VlComercializacao: 20, QtdComercializacao: 1 }, { MesEmissao: '03', cdPrograma: '0001', VlCusteio: 100 }], 2)
  assert.strictEqual(e.total, 35); assert.strictEqual(e.pronaf, 15); assert.strictEqual(e.contratos, 4)
  assert.strictEqual(e.programas[0].nome, 'Sem programa (crédito comum)')
  const c = m.lerCidades([{ Municipio: 'MACEIÓ', MesEmissao: '01', cdPrograma: '0001', VlCusteio: 7, nomeProduto: '"CANA-DE-AÇÚCAR"' }], [{ Municipio: 'MACEIÓ', MesEmissao: '02', cdPrograma: '0999', VlInvest: 3 }], 12)
  assert.strictEqual(c.MACEIO.total, 10); assert.strictEqual(c.MACEIO.pronaf, 7); assert.strictEqual(c.MACEIO.nome, 'Maceió')
  assert.deepStrictEqual(Object.keys(c.MACEIO.produtos), ['Cana-de-açúcar', 'Outros'])
})

teste('Minha Casa, Minha Vida (20/12): número com ponto de milhar, código IBGE "270.430", não concluídos e FGTS por ano', () => {
  const m = require('./mcmv')
  const rows = m.lerCsv('"cod_ibge";"txt_nome_municipio";"txt_sigla_uf";"dt_assinatura";"txt_nome_empreendimento";"txt_modalidade";"txt_situacao_empreendimento";"qtd_uh";"qtd_uh_entregues";"qtd_uh_vigentes";"qtd_uh_distratadas";"val_contratado_total";"val_desembolsado"\r\n' +
    '270.430;Maceió;AL;"05/08/2010";A;FAR;Concluído;3.900;3.900;0;0;1.000,50;1.000,50\r\n270.430;Maceió;AL;"01/02/2024";B;FAR;Não Concluído;288;0;288;0;48.960.000;0\r\n270.030;Arapiraca;AL;"01/02/2012";C;RURAL;Não Concluído;10;5;5;0;10;10')
  const c = m.lerEmpreendimentos(rows, { tipo: 'municipio', codigo: '2704302' }, new Date('2026-12-20'))
  assert.strictEqual(c.contratadas, 4188); assert.strictEqual(c.entregues, 3900); assert.strictEqual(c.em_obra, 288); assert.strictEqual(c.desde_2023, 1); assert.strictEqual(c.atrasados_4_anos, 0)
  const e = m.lerEmpreendimentos(rows, { tipo: 'estado', codigo: '27' }, new Date('2026-12-20'))
  assert.strictEqual(e.empreendimentos, 3); assert.strictEqual(e.atrasados_4_anos, 1); assert.strictEqual(e.cidades[0].nome, 'Maceió')
  assert.ok(e.modalidades.some((x) => x.nome === 'Rural'), 'RURAL e Rural juntos')
  const f = m.lerFgts(m.lerCsv('"cod_ibge";"txt_uf";"num_ano_financiamento";"qtd_uh_financiadas";"vlr_financiamento";"vlr_subsidio"\n"270430";AL;"2025";4.208;714.450.696,27;75.483'), { tipo: 'municipio', codigo: '2704302' })
  assert.deepStrictEqual(f, [{ ano: 2025, uh: 4208, valor: 714450696.27, subsidio: 75483 }])
})

teste('aeroporto (ANAC, 20/12): soma embarcados e desembarcados, voos só na origem, mesmo período do ano anterior', async () => {
  const m = require('./aeroporto')
  const cab = '"EMPRESA_NOME";"ANO";"MES";"AEROPORTO_DE_ORIGEM_SIGLA";"AEROPORTO_DE_ORIGEM_NOME";"AEROPORTO_DE_ORIGEM_UF";"AEROPORTO_DE_DESTINO_SIGLA";"AEROPORTO_DE_DESTINO_NOME";"AEROPORTO_DE_DESTINO_UF";"NATUREZA";"PASSAGEIROS_PAGOS";"PASSAGEIROS_GRATIS";"CARGA_PAGA_KG";"CARGA_GRATIS_KG";"CORREIO_KG";"DECOLAGENS"'
  const l = (ano, mes, o, d, pax, voos) => `"AZUL";"${ano}";"${mes}";"${o}";"${o === 'SBMO' ? 'RIO LARGO' : 'GUARULHOS'}";"${o === 'SBMO' ? 'AL' : 'SP'}";"${d}";"${d === 'SBMO' ? 'RIO LARGO' : 'GUARULHOS'}";"${d === 'SBMO' ? 'AL' : 'SP'}";"DOMÉSTICA";"${pax}";"0";"10";"0";"0";"${voos}"`
  const txt = ['Atualizado em: 2026-12-20', cab, l(2026, 1, 'SBMO', 'SBGR', 100, 2), l(2026, 1, 'SBGR', 'SBMO', 120, 2), l(2025, 1, 'SBMO', 'SBGR', 50, 1), l(2025, 2, 'SBMO', 'SBGR', 999, 1)].join('\r\n')
  const acc = await m.lerFluxo([Buffer.from(txt.slice(0, 100)), Buffer.from(txt.slice(100))], 'AL', '202501')
  const r = m.resumir(acc.aeroportos.SBMO, acc.ultimo)
  assert.strictEqual(acc.ultimo, '202601'); assert.strictEqual(r.no_ano.pax, 220); assert.strictEqual(r.no_ano.voos, 2)
  assert.strictEqual(r.mesmo_periodo_anterior.pax, 50, 'só janeiro do ano anterior'); assert.strictEqual(r.nome, 'Rio Largo')
})

teste('VAAR do Fundeb (FNDE, 20/12): lê a lista com as 5 condições, fica com a portaria mais nova e acha a rede certa', () => {
  const m = require('./vaar')
  const lista = m.lerLista(m.linhasCsv('Lista;;;\r\nUF;Código IBGE;Entidade;Cond. I;Cond. II;Cond. III;Cond. IV;Cond. V;Habilitados?;Evoluiu Indicador de Atendimento?;Evoluiu Indicador de Aprendizagem?;Beneficiário?;Pendência Identificada\r\n' +
    'AL;2704302;MACEIO; Sim ; Sim ; Não ; Sim ; Sim ; Não Habilitado ; Sim ; Não ; Não Beneficiário ; Não cumprimento do art. 14, § 1º, III\r\nAL;2707701;RIO LARGO; Sim ; Sim ; Sim ; Sim ; Sim ; Habilitado ; Sim ; Sim ; Beneficiário ;\r\nAL;27;GOVERNO DO ESTADO; Sim ; Sim ; Sim ; Sim ; Sim ; Habilitado ; Não ; Sim ; Beneficiário ;'))
  assert.strictEqual(lista.length, 3)
  assert.deepStrictEqual(lista[0].condicoes, [true, true, false, true, true]); assert.strictEqual(lista[0].habilitado, false); assert.strictEqual(lista[0].beneficiario, false)
  assert.strictEqual(lista[2].habilitado, true); assert.strictEqual(lista[2].beneficiario, true); assert.strictEqual(lista[2].evoluiu_atendimento, false)
  const cab = m.linhasCsv('Anexo VI;;;;\nPortaria Interministerial nº 11, de 28 de Agosto de 2026;;;;\nUF;Ente;Código IBGE;"Coef\nAL;ALAGOAS;27;0,0078;59.884.942,2\nAL;RIO LARGO;2707701;0,0015;11.882.613,3')
  assert.strictEqual(m.dataDaPortaria(cab).chave, 20260828)
  const redes = { ...m.dataDaPortaria(cab), redes: m.lerRedes(cab) }
  assert.strictEqual(redes.redes['27'].valor, 59884942.2); assert.strictEqual(m.num('59427771.4'), 59427771.4); assert.strictEqual(m.num(' -   '), 0)
  const c = m.resumir({ lugar: { tipo: 'municipio', codigo: '2704302', nome: 'Maceió' }, ano: 2026, lista, indicadores: { 2704302: { atendimento: 0.97, aprendizagem: 1.56 } }, redes, nomes: { 2704302: 'Maceió' } })
  assert.strictEqual(c.beneficiario, false); assert.strictEqual(c.valor_previsto, 0); assert.strictEqual(c.condicoes[2].ok, false); assert.strictEqual(c.indicador_atendimento, 0.97)
  assert.strictEqual(c.estado.beneficiarias, 2); assert.strictEqual(c.estado.falhas_por_condicao.III, 1); assert.strictEqual(c.cidades_que_nao_recebem[0].nome, 'Maceió')
  assert.deepStrictEqual(c.cidades_que_nao_recebem[0].falhou, ['III']); assert.strictEqual(c.cidades_que_recebem[0].nome, 'Rio Largo')
  const e = m.resumir({ lugar: { tipo: 'estado', codigo: '27', nome: 'Alagoas' }, ano: 2026, lista, redes })
  assert.strictEqual(e.valor_previsto, 59884942.2); assert.strictEqual(e.rede, 'Rede estadual')
  const l = m.acharLinks('<a href="/fnde/x/listaentesbeneficiariosenaobeneficiariosacomplementacaovaardofundeb2026-iii.xlsx/@@download/file"></a><a href="/fnde/x/listaentesbeneficiariosenaobeneficiariosacomplementacaovaardofundeb2026-ii.csv/@@download/file"></a><a href="/fnde/x/6.RedesbeneficiadascoeficientesdedistribuioecomplementaoVAAR.csv/@@download/file"></a>')
  assert.ok(/\.csv\//.test(l.lista), 'prefere CSV'); assert.strictEqual(l.redes.length, 1); assert.ok(l.lista.startsWith('https://www.gov.br/'))
})

teste('Cadastur (Turismo, 20/12): escolhe o trimestre mais novo pelo nome, conta por cidade, soma leitos e não compara com planilha pela metade', () => {
  const m = require('./cadastur')
  assert.deepStrictEqual(m.trimestreDoNome('Terceiro Trimestre de 2026'), { ano: 2026, tri: 3, chave: 20263 })
  assert.strictEqual(m.trimestreDoNome('2015').chave, 20154)
  const e = m.escolherRecursos([{ name: 'Terceiro Trimestre 2025', url: 'a/x.xlsx' }, { name: 'Primeiro Trimestre 2023', url: 'b/x.xls' }, { name: 'Terceiro Trimestre 2026', url: 'c/x.xlsx' }, { name: 'Segundo Trimestre 2026', url: 'd/x.xlsx' }])
  assert.strictEqual(e.atual.url, 'c/x.xlsx'); assert.strictEqual(e.anterior.url, 'a/x.xlsx')
  const l = [['Atividade Turística', 'UF', 'Município', 'Tipo de Hospedagem', 'Unidade Habitacionais', 'Leitos'], ['MH', 'AL', 'Maceió', 'Hotel', '10', '20'], ['MH', 'AL', 'Maceió', 'Pousada', '5', '12'], ['MH', 'AL', 'Maragogi', 'Pousada', '3', '6'], ['MH', 'SP', 'Santos', 'Hotel', '9', '9']]
  const c = m.contar(l, 'AL')
  assert.strictEqual(c.brasil, 4); assert.strictEqual(c.estado, 3); assert.strictEqual(c.cidades.MACEIO.leitos, 32); assert.strictEqual(c.cidades.MACEIO.tipos.Pousada, 1)
  const r = m.resumir({ tipo: 'municipio', nome: 'Maceió' }, [{ id: 'mh', nome: 'Hospedagem', hospedagem: true, atual: c, anterior: m.contar(l.slice(0, 2), 'AL'), periodo: 'x' }, { id: 'g', nome: 'Guias', atual: m.contar(l.slice(0, 3), 'AL'), anterior: null, periodo: 'x' }])
  assert.strictEqual(r.total, 4); assert.strictEqual(r.total_anterior, 1); assert.strictEqual(r.comparavel, 2); assert.strictEqual(r.variacao, 100, 'só compara atividade com planilha do ano anterior')
  assert.strictEqual(r.hospedagem.leitos, 32); assert.strictEqual(r.posicao_no_estado, 1); assert.strictEqual(r.cidades[0].nome, 'Maceió')
  assert.ok(!JSON.stringify(r).includes('@'), 'nada de contato ou nome de prestador no banco')
})

teste('Lei Rouanet (SALIC, 20/12): ano "26" vira 2026, cidade pelo nome sem acento, proponente não vai para o banco', () => {
  const m = require('./rouanet')
  assert.strictEqual(m.anoCheio('26'), 2026); assert.strictEqual(m.anoCheio(''), null)
  const l = [
    { PRONAC: '1', nome: 'A', municipio: 'Maceió', ano_projeto: '26', valor_aprovado: 100, valor_captado: 0, situacao: 'Autorizada', segmento: 'Música', proponente: 'FULANO DE TAL', cgccpf: '12345678900' },
    { PRONAC: '2', nome: 'B', municipio: 'MACEIO', ano_projeto: '25', valor_aprovado: 50, valor_captado: 20, situacao: 'Autorizada', segmento: 'Teatro' },
    { PRONAC: '3', nome: 'C', municipio: 'VICOSA', ano_projeto: '26', valor_aprovado: 10, valor_captado: 1, situacao: 'Arquivado', segmento: 'Música' },
  ]
  const c = m.resumir(l, { tipo: 'municipio', nome: 'Maceió' }, new Date('2026-12-20'))
  assert.strictEqual(c.projetos, 2); assert.strictEqual(c.projetos_ano, 1); assert.strictEqual(c.aprovado_ano, 100); assert.strictEqual(c.captado_ano_anterior, 20)
  assert.strictEqual(c.posicao_no_estado, 1); assert.strictEqual(c.maiores[0].pronac, '1')
  assert.ok(!JSON.stringify(c).includes('FULANO') && !JSON.stringify(c).includes('12345678900'), 'proponente e CPF ficam fora')
  const e = m.resumir(l, { tipo: 'estado', nome: 'Alagoas' }, new Date('2026-12-20'))
  assert.strictEqual(e.projetos, 3); assert.strictEqual(e.cidades[1].nome, 'Vicosa'); assert.strictEqual(e.segmentos[0].nome, 'Música')
})

teste('Conab (20/12): número com vírgula ou ponto, insumo fora, troca de unidade não vira alta de 500%, cana do estado', () => {
  const m = require('./conab')
  assert.strictEqual(m.num('298,7'), 298.7); assert.strictEqual(m.num('19675.8'), 19675.8); assert.strictEqual(m.num(''), null)
  const rows = m.lerTxt('produto;classificao_produto;id_produto;nom_municipio;cod_ibge;uf;regiao;ano;mes;dsc_nivel_comercializacao;valor_produto_kg\n' +
    'ARROZ    ;LONGO FINO ;1;MACEIO-AL ;2704302 ;AL ;NE ;2025;11;VAREJO ;5,00\nARROZ    ;LONGO FINO ;1;MACEIO-AL ;2704302 ;AL ;NE ;2026;10;VAREJO ;5,50\nARROZ    ;LONGO FINO ;1;MACEIO-AL ;2704302 ;AL ;NE ;2026;11;VAREJO ;6,00\n' +
    'BANANA   ;NANICA ;2;MACEIO-AL ;2704302 ;AL ;NE ;2025;12;VAREJO ;0,80\nBANANA   ;NANICA ;2;MACEIO-AL ;2704302 ;AL ;NE ;2026;11;VAREJO ;5,32\n' +
    'UREIA    ;NÃO INFORMADO ;3;MACEIO-AL ;2704302 ;AL ;NE ;2026;11;PREÇO PAGO PELO PRODUTOR ;3,00\nMILHO ;EM GRÃOS ;4;MACEIO-AL ;2704302 ;AL ;NE ;2026;11;PREÇO RECEBIDO P/ PRODUTOR ;1,33')
  const p = m.resumirPrecos(rows, { tipo: 'municipio', codigo: '2704302' })
  assert.strictEqual(p.ultimo_mes, 202611); assert.strictEqual(p.varejo.length, 2); assert.strictEqual(p.produtor.length, 1, 'adubo (pago pelo produtor) fica fora')
  const arroz = p.varejo.find((x) => x.produto === 'Arroz')
  assert.strictEqual(arroz.var_base, 20); assert.strictEqual(arroz.base, 202511); assert.strictEqual(arroz.var_mes, 9.1)
  assert.strictEqual(p.varejo.find((x) => x.produto === 'Banana').var_base, null, 'troca de unidade não aparece como alta')
  const c = m.resumirCana(m.lerTxt('ano_agricola;dsc_safra_previsao;uf;produto;id_produto;area_plantada_mil_ha;producao_mil_t;dsc_situacao_levantamento;producao_acucar_mil_t;producao_etanol_anidro_mil_l;producao_etanol_hidratado_mil_l;producao_etanol_total_mil_l;produtcao_atr_kg_t\n2026/27 ;UNICA ;AL;CANA ;4238;311,8;18777.3;PREVISAO ;1481;1;2;512032.8;128.2\n2025/26 ;UNICA ;AL;CANA ;4238;293,1;18232;PREVISAO ;1539.5;1;2;496657.7;130.2'),
    m.lerTxt('ano_agricola;dsc_safra_previsao;uf;produto;id_produto;dsc_levantamento;id_levantamento;area_plantada_mil_ha;producao_mil_t;producao_acucar_mil_t;producao_etanol_anidro_mil_l;producao_etanol_hidratado_mil_l;producao_etanol_total_mil_l;produtcao_atr_kg_t\n2026/27 ;UNICA ;AL;CANA ;4238;2º LEV ;2;311.8;18777.3;1481;1;2;512032.8;128.2\n2026/27 ;UNICA ;AL;CANA ;4238;1º LEV ;1;292.5;18501.3;1648.3;1;2;447530.5;128.2'), 'AL')
  assert.strictEqual(c.serie[0].safra, '2025/26'); assert.strictEqual(c.serie[1].area_mil_ha, 311.8); assert.strictEqual(c.levantamento.numero, 2)
})

teste('Disque 100 (20/12): conta denúncia uma vez (várias linhas por hash), filtra a cidade, chave sem ponto ou barra, cache por publicação', async () => {
  const m = require('./disque100')
  assert.strictEqual(m.publicacaoDoNome('disque100-terceiro-trimestre-2026').chave, 202609)
  assert.strictEqual(m.publicacaoDoNome('segundo-semestre-de-2023').chave, 202312)
  const pubs = m.acharPublicacoes('"dados-abertos/disque100/primeiro-semestre-2024" "dados-abertos/disque100/disque100-terceiro-trimestre-2026" "dados-abertos/disque100/disque100-primeiro-semestre-2026"', 2)
  assert.deepStrictEqual(pubs.map((p) => p.slug), ['disque100-terceiro-trimestre-2026', 'disque100-primeiro-semestre-2026'])
  const cab = 'hash;Data_de_cadastro;UF;Município;Grupo_vulnerável;Cenário_da_violação;Relação_vítima_suspeito;Gênero_da_vítima;violacao'
  const txt = '\uFEFF' + [cab,
    'A;2026-07-01 10:00;AL;2704302 | MACEIÓ;VIOLÊNCIA CONTRA PESSOA IDOSA;ÓRGÃO/INSTITUIÇÃO;FILHO(A);FEMININO;INTEGRIDADE>FÍSICA>MAUS TRATOS',
    'A;2026-07-01 10:00;AL;2704302 | MACEIÓ;VIOLÊNCIA CONTRA PESSOA IDOSA;ÓRGÃO/INSTITUIÇÃO;FILHO(A);FEMININO;INTEGRIDADE>PSÍQUICA>AMEAÇA',
    'B;2026-08-02 10:00;AL;2700300 | ARAPIRACA;VIOLÊNCIA CONTRA A MULHER;CASA DA VÍTIMA;OUTROS;FEMININO;INTEGRIDADE>FÍSICA>LESÃO',
    'C;2026-08-02 10:00;PE;2611606 | RECIFE;VIOLÊNCIA CONTRA A MULHER;CASA DA VÍTIMA;OUTROS;FEMININO;INTEGRIDADE>FÍSICA>LESÃO'].join('\r\n')
  const a = await m.lerFluxo([Buffer.from(txt.slice(0, 50)), Buffer.from(txt.slice(50))], 'AL', '2704302')
  assert.strictEqual(a.total, 1, 'duas linhas do mesmo hash = 1 denúncia'); assert.strictEqual(a.violacoes, 2)
  assert.strictEqual(a.cidades['2700300'].denuncias, 1, 'ranking do estado conta as outras cidades')
  assert.ok(Object.keys(a.cenarios).every((k) => !/[.#$/[\]]/.test(k)), 'chave aceita pelo banco')
  const r = m.resumir([{ ...a, rotulo: 'x' }], { tipo: 'municipio', codigo: '2704302' })
  assert.strictEqual(r.denuncias_ano, 1); assert.strictEqual(r.grupos[0].nome, 'Violência contra pessoa idosa'); assert.strictEqual(r.tipos[0].nome, 'Integridade > Física')
  assert.strictEqual(r.variacao, null, 'sem o ano anterior inteiro não compara')
  const e = await m.lerFluxo([Buffer.from(txt)], 'AL', null)
  assert.strictEqual(e.total, 2)
})

teste('pente-fino dos contratos (21/12): alertas certos, secretário só a pasta, nada exclusivo em indicadores', () => {
  const pf = require('./pente-fino')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const c = (id, o) => ({ id, cnpj: '12200184000112', ano: 2026, seq: Number(id), sec: o.sec || 'gab', sec_nome: o.sec_nome || 'Gabinete Civil', area: o.area || null, objeto: o.objeto, mod: o.mod, modalidade: o.modalidade || 'Inexigibilidade', amparo: o.amparo || 'Lei 14.133/2021, Art. 74, caput', estimado: o.estimado || 0, homologado: o.homologado || 0, dia: o.dia, srp: !!o.srp })
  const compras = [
    c('1', { objeto: 'Apresentações artísticas na festa de emancipação de Viçosa', mod: 9, homologado: 1450000, dia: '2026-09-15' }),
    c('2', { objeto: 'Show no São João', mod: 9, homologado: 300000, dia: '2026-05-10' }),
    c('3', { objeto: 'Manutenção do sistema da folha', mod: 9, homologado: 1651650000, dia: '2026-03-18' }),
    c('4', { objeto: 'Motoristas terceirizados', mod: 8, modalidade: 'Dispensa', amparo: 'Lei 14.133/2021, Art. 75, VIII', homologado: 2.8e6, dia: '2026-11-26', sec: 'pc', sec_nome: 'Polícia Científica', area: 'seguranca-publica' }),
    c('5', { objeto: 'Motoristas terceirizados', mod: 8, modalidade: 'Dispensa', amparo: 'Lei 14.133/2021, Art. 75, VIII', homologado: 2.9e6, dia: '2026-11-27', sec: 'pc', sec_nome: 'Polícia Científica', area: 'seguranca-publica' }),
    c('6', { objeto: 'Medicamentos para hospital', mod: 6, modalidade: 'Pregão', amparo: 'Lei 14.133/2021, Art. 28, I', estimado: 5e6, homologado: 4e6, dia: '2026-06-01', sec: 'sesau', sec_nome: 'Secretaria de Saúde', area: 'saude' }),
    c('7', { objeto: 'Kits de limpeza', mod: 8, modalidade: 'Dispensa', amparo: 'Lei 14.133/2021, Art. 75, II', homologado: 28000, dia: '2026-05-08', sec: 'sesau', sec_nome: 'Secretaria de Saúde', area: 'saude' }),
  ]
  const venc = { 7: { itens: [], res: [{ cnpj: '20483193000100', nome: 'Empresa X', valor: 28000 }] } }
  const sancoes = { 20483193000100: [{ tipo: 'Declaração de Inidoneidade com prazo determinado', ini: '29/03/2022', fim: '', quem: 'Governo do Estado da Bahia', uf: 'BA', esfera: 'ESTADUAL', abr: 'Todas as Esferas em todos os Poderes' }] }
  const itens = pf.analisar(compras, venc, sancoes, lugar, { agora: Date.parse('2026-12-21T12:00:00Z') })
  const de = (id) => itens.find((i) => i.id === id)
  const nomes = (id) => de(id).flags.map((f) => f.nome)
  assert.deepStrictEqual(nomes('1'), ['Show ou patrocínio perto da eleição'], 'show a 19 dias da eleição de 2026')
  assert.ok(['1', '3', '4', '5'].every((id) => de(id).nivel === 'atencao'), 'dono 23/12: fora dos 13 sinais fica de olho (show, valor errado, emergência repetida)')
  assert.strictEqual(de('7').nivel, 'grave', 'empresa proibida de contratar continua grave')
  assert.deepStrictEqual(nomes('2'), ['Show, festa ou patrocínio sem licitação'], 'show longe da eleição é atenção')
  assert.ok(nomes('3').includes('Valor fora do normal'), 'R$ 1,65 bi de manutenção é erro de cadastro')
  assert.ok(nomes('4').includes('Emergência repetida') && nomes('5').includes('Emergência repetida'), 'duas emergências iguais no mesmo órgão')
  assert.deepStrictEqual(nomes('6'), [], 'pregão com 20% de desconto e remédio não tem alerta')
  assert.strictEqual(de('6').classe, 'essencial')
  assert.ok(nomes('7').includes('Empresa impedida de contratar'), 'inidônea vale em todas as esferas')
  assert.strictEqual(pf.diaEleicao(2026).toISOString().slice(0, 10), '2026-10-04')
  assert.ok(pf.anoDeEleicao(2026, 'estado') && !pf.anoDeEleicao(2026, 'municipio') && pf.anoDeEleicao(2028, 'municipio'))
  // dono 22/12: show vira cirurgias da fila e reforma do que já existe, nunca ambulância sem o custo de manter
  assert.deepStrictEqual(de('1').daria.map((e) => [e.id, e.n]), [['cirurgia_eletiva', 966], ['reforma_escola', 1], ['reforma_ubs', 3]], 'R$ 1,45 mi de show: 966 cirurgias da fila, 1 escola e 3 UBS reformadas')
  assert.deepStrictEqual(de('3').daria, [], 'valor errado não vira equivalência')
  const r = pf.resumir(itens)
  assert.strictEqual(r.pode_esperar.valor, 1750000, 'pode esperar = shows e patrocínios')
  // secretário da Saúde só vê a pasta dele
  const s = pf.recortar({ itens, resumo: r }, 'saude')
  assert.ok(s.itens.length === 2 && s.itens.every((i) => i.area === 'saude'))
  assert.strictEqual(pf.recortar({ itens, resumo: r }, null).itens.length, itens.length, 'chefe vê tudo')
  // exclusivo: o pente-fino fica em pentefino/{inst}, que as regras do banco não abrem; a fonte só devolve a contagem
  const regras = JSON.parse(ler('firebase/database.rules.json')).rules
  assert.ok(!regras.pentefino && !regras.pentefino_cache, 'pentefino/ não pode ganhar regra de leitura (fica fechado)')
  const src = ler('functions/pente-fino.js')
  assert.ok(/conferirSenhaDe\(db, u, b\.pin\)/.test(src), 'a função penteFino tem que conferir a senha de 6 dígitos (fora da entrada pelo Time ADM)')
  assert.ok(/return \{ valor: itens\.length, unidade: 'compras conferidas'/.test(src), 'indicadores/pente_fino só recebe a contagem')
})

teste('pente-fino, portal do próprio cliente (21/12): contratos e pagamentos viram alertas certos, sem acusar contrato antigo', () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal')
  const pf = require('./pente-fino')
  const lugar = { tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }
  ok(pt.portalDe(lugar) && pt.portalDe(lugar).tipo === 'maceio', 'Maceió tem portal configurado')
  ok(pt.portalDe({ tipo: 'estado', codigo: '27' }).tipo === 'alagoas', 'Estado de AL tem portal configurado')
  ok(pt.documentoNoNome('BCA PROPAGANDA LTDA, CNPJ 03.598.189/0002-35').doc === '03598189000235', 'acha o CNPJ dentro do nome do credor')
  ok(pt.documentoNoNome('JOÃO DA SILVA - CPF Nº 903.274.384-87').tipo === 'cpf', 'acha CPF')
  const portal = {
    ok: true, link: 'https://portal', nome: 'Portal',
    contratos: [
      { cod: 1, numero: '10', ano: 2026, credor: 'BCA PROPAGANDA LTDA, CNPJ 03.598.189/0002-35', objeto: 'PUBLICIDADE INSTITUCIONAL', ini: '2026-02-26', fim: '2027-02-25', assinado: '2026-02-26', valor: 7e7, orgao: 'SECRETARIA MUNICIPAL DE COMUNICACAO - SECOM', fiscal: 'FULANO' },
      { cod: 2, numero: '11', ano: 2026, credor: 'PJ REFEIÇÕES COLETIVAS LTDA', objeto: 'SERVIÇOS DE BUFFET', ini: '2026-08-04', fim: '2027-08-04', assinado: '2026-08-04', valor: 36488, orgao: 'SECRETARIA MUNICIPAL DE TURISMO - SEMTUR', fiscal: '' },
      { cod: 3, numero: '12', ano: 2026, credor: 'OBRAS XYZ LTDA', objeto: 'Construção de UBS', ini: '2026-01-01', fim: '2027-01-01', assinado: '2026-01-01', valor: 1e6, orgao: 'SECRETARIA MUNICIPAL DE SAUDE - SMS', fiscal: 'BELTRANO' },
      { cod: 4, numero: '13', ano: 2026, credor: 'GRAFICA DA CAMARA LTDA', objeto: 'Impressos', ini: '2026-01-01', fim: '2027-01-01', assinado: '2026-01-01', valor: 1e5, orgao: 'CAMARA MUNICIPAL DE MACEIO', fiscal: '' },
    ],
    antigos: [{ credor: 'LIMPEZA ANTIGA LTDA', valor: 5e7, fim: '2024-01-01' }],
    pagos: { '2026-11': { linhas: [
      { credor: 'AGENCIA UM BCA PROPAGANDA LTDA', ug: 'SECOM', valor: 2e6, n: 3 },
      { credor: 'SEM CONTRATO SERVICOS LTDA', ug: 'FUNDO MUNICIPAL DE SAUDE', valor: 3e6, n: 5 },
      { credor: 'LIMPEZA ANTIGA LTDA', ug: 'ALURB', valor: 9e6, n: 2 },
      { credor: 'OBRAS XYZ LTDA', ug: 'SMS', valor: 2e6, n: 2 },
      { credor: 'Folha de Pagamento do Municipio de Maceio', ug: 'SEMGE', valor: 9e7, n: 1 },
      { credor: 'EQUATORIAL ALAGOAS DISTRIBUIDORA DE ENERGIA S.A.', ug: 'SEMGE', valor: 5e6, n: 1 },
      { credor: 'EMPRESA DA CAMARA LTDA', ug: 'CAMARA MUNICIPAL DE MACEIO', valor: 5e6, n: 1 },
    ] } },
  }
  const { compras, vencedores } = pt.comprasDoPortal(portal, lugar, {})
  const itens = pf.analisar(compras, vencedores, {}, lugar, { agora: Date.parse('2026-12-21') })
  const de = (t) => itens.find((i) => i.objeto.includes(t))
  const nomes = (i) => (i ? i.flags.map((f) => f.nome) : [])
  ok(nomes(de('PUBLICIDADE')).includes('Publicidade'), 'publicidade de R$ 70 mi vira alerta')
  ok(nomes(de('BUFFET')).includes('Festa, evento ou buffet') && nomes(de('BUFFET')).includes('Contrato sem fiscal informado'), 'buffet sem fiscal: 2 alertas')
  ok(de('UBS') && !de('UBS').flags.length, 'obra com fiscal e paga dentro do contrato fica sem alerta')
  ok(!itens.some((i) => /camara/i.test(i.objeto + i.sec_nome + (i.fornecedor || ''))), 'Câmara Municipal fica de fora (não é da Prefeitura)')
  ok(nomes(de('SEM CONTRATO')).includes('Pago sem contrato publicado no portal'), 'pago a empresa sem contrato no portal vira alerta')
  ok(!/so_abriu/.test(require('fs').readFileSync(__dirname + '/pente-fino-portal.js', 'utf8')), 'Estado não fica mais só no "abriu": a leitura do portal de AL está ligada (dono 21/12)')
  ok(!itens.some((i) => i.objeto.startsWith('Pagamentos a AGENCIA UM BCA')), 'casa "AGENCIA UM BCA PROPAGANDA" com o contrato da "BCA PROPAGANDA"')
  // dono 23/12 ("Estamos falhando"): antes ficava calada; agora aparece de olho, dizendo que o contrato achado já acabou
  ok(de('LIMPEZA ANTIGA') && !JSON.stringify(de('LIMPEZA ANTIGA')).includes('Pago sem contrato publicado'), 'empresa com contrato antigo não é acusada de "sem contrato"')
  ok(!de('Folha de Pagamento') && !de('EQUATORIAL'), 'folha e conta de luz não entram como compra')
  ok(vencedores['portal-1'] && vencedores['portal-1'].res[0].cnpj === '03598189000235', 'CNPJ do contrato vai para a checagem de empresas punidas')
  const v1 = pt.vigia({ ok: false, nome: 'Portal AL', link: 'x', erro: 'fechado', tentado_em: 200 }, { fechado_desde: 100, lido_em: 50 })
  ok(v1.fechado_desde === 100 && v1.lido_em === 50 && v1.ok === false, 'vigia guarda desde quando o portal está fechado')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(src.includes('portal.coletarPortal(') && src.includes('portal: vigia'), 'o robô do pente-fino lê o portal do cliente e grava o vigia')
  const tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  ok(tela.includes('pedirSenha(') && tela.includes('URL_PENTE_FINO') && !/localStorage|sessionStorage/.test(tela), 'tela abre só com a senha e não guarda nada no aparelho')
  ok(!/\bIA\b|intelig[eê]ncia artificial/i.test(tela.replace(/\/\*[\s\S]*?\*\//g, '')), 'tela não fala em IA')
  const mesa = require('fs').readFileSync(__dirname + '/../src/telas/MesaEditavel.tsx', 'utf8')
  ok(/nDados > 0 && <button className="livro-num livro-cofre"[^\n]*#pentefino/.test(mesa), 'botão "Contratos" com cadeado na contagem das páginas, só para quem vê dados')
  const app = require('fs').readFileSync(__dirname + '/../src/App.tsx', 'utf8')
  ok(/rota === 'pentefino' && veDados/.test(app), 'rota #pentefino só para quem vê dados')
})

teste('pente-fino, portal de Alagoas por São Paulo (dono 21/12): um mês por vez, campo do credor lido da página, sem acusar à toa', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal')
  const pf = require('./pente-fino')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const pedidos = []
  const resp = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) })
  const buscar = async (url) => {
    pedidos.push(url)
    if (url.endsWith('/despesa/despesas-por-contratos/')) return resp('<select name="visualizar"><option value="orgao_descricao">Órgão</option><option value="credor_descricao">Credor</option></select><script>fetch("/despesa/json-despesa-contratos/")</script>')
    if (/\/despesa\/(consulta-avancada|despesas-por-favorecido|despesas-por-credor)\//.test(url)) return resp('', 404)
    if (url.includes('json-despesa-avancada-filtro')) {
      const u = new URL(url)
      ok(u.searchParams.getAll('visualizar').includes('credor_descricao'), 'usa o campo do credor que a página oferece')
      ok(Number(u.searchParams.get('limit')) <= 500, 'pedaço pequeno: no máximo 500 linhas por pedido')
      const off = Number(u.searchParams.get('offset'))
      if (off > 0) return resp({ rows: [] })
      return resp({ rows: [
        { orgao_descricao: 'SECRETARIA DE ESTADO DA SAUDE', credor_descricao: 'SEM CONTRATO SERVICOS LTDA', pago: '250.000,00' },
        { orgao_descricao: 'SECRETARIA DE ESTADO DA SAUDE', credor_descricao: 'GANHOU NO PNCP LTDA', pago: 100000 },
      ] })
    }
    if (url.includes('json-despesa-contratos')) {
      // o filtro por data não traz nada; o filtro por ano traz (o robô tenta os jeitos e fica com o que trouxe)
      if (url.includes('data_registro')) return resp({ rows: [] })
      if (url.includes('ano=') && !url.includes('offset=500')) return resp({ total: 1, lista: [{ numero_contrato: '7/2026', credor_descricao: 'OBRA AL LTDA', objeto: 'Reforma de escola', valor_global: '1.000.000,00', orgao_descricao: 'SECRETARIA DE ESTADO DA EDUCACAO', fiscal_nome: 'FULANO' }] })
      return resp({ rows: [] })
    }
    throw new Error('endereço inesperado ' + url)
  }
  const r = await pt.coletarPortal(lugar, { buscar, agora: Date.parse('2026-12-21T12:00:00Z') })
  ok(r && r.ok, 'portal de AL lido')
  ok(Object.keys(r.pagos).length === 13, 'pagamentos desde dez/2025 (13 meses em 21/12/2026), um mês por vez')
  const meses = pedidos.filter((u) => u.includes('json-despesa-avancada-filtro')).map((u) => new URL(u).searchParams.get('data_registro_dti_'))
  ok(new Set(meses).size === 13, 'cada pedido de pagamento cobre um mês só')
  ok(r.campo_credor === 'credor_descricao', 'diz o campo do credor usado')
  ok(r.contratos.length === 1 && r.contratos[0].fiscal === 'FULANO' && r.contratos[0].valor === 1e6 && !r.sem_contratos_no_portal, 'contratos do Estado: tenta outro filtro quando a data não traz nada e lê fiscal e valor')
  ok(r.pago_lido === 4550000, 'registra o total pago lido, para conferir que os valores vieram (13 meses x R$ 350 mil)')
  // segunda rodada: meses fechados não são lidos de novo (só o atual e o anterior)
  pedidos.length = 0
  await pt.coletarPortal(lugar, { buscar, cachePagos: r.pagos, agora: Date.parse('2026-12-21T12:00:00Z') })
  ok(pedidos.filter((u) => u.includes('json-despesa-avancada-filtro') && new URL(u).searchParams.get('offset') === '0').length === 2, 'mês fechado fica guardado: só o mês atual e o anterior são lidos de novo')
  const { compras, vencedores } = pt.comprasDoPortal({ ...r, contratos: [], sem_contratos_no_portal: true }, lugar, { contratadosPncp: [{ cnpj: '1', nome: 'GANHOU NO PNCP LTDA', valor: 5e6 }] })
  const itens = pf.analisar(compras, vencedores, {}, lugar, { agora: Date.parse('2026-12-21') })
  const nomes = (t) => ((itens.find((i) => i.objeto.includes(t)) || {}).flags || []).map((f) => f.nome)
  ok(nomes('SEM CONTRATO').includes('Pago sem contrato publicado no PNCP'), 'Estado: pago sem contrato conferido com as compras do PNCP')
  ok(!itens.some((i) => i.objeto.includes('GANHOU NO PNCP')), 'quem ganhou no PNCP e foi pago dentro do valor não é acusado')
  ok(/conferidos com as compras do PNCP/.test(pt.vigia({ ...r, sem_contratos_no_portal: true }, null).aviso || ''), 'a página diz que os contratos do portal não abriram e com o que foi conferido')
  const vg = pt.vigia({ ...r, sem_contratos_no_portal: true, tentado_em: 1, lidos_agora: 3, pagos: { a: 1, b: 1, c: 1 } }, null)
  ok(vg.leitura.pct === 25 && vg.leitura.pct_dia === 25 && vg.leitura.dias_para_terminar === 3, 'leitura em partes: 3 de 12 meses = 25%, 25% por dia, termina em 3 dias')
  const vg2 = pt.vigia({ ...r, tentado_em: 2, lidos_agora: 3, pagos: Object.fromEntries([...'abcdef'].map((k) => [k, 1])) }, vg)
  ok(vg2.leitura.pct === 50 && vg2.leitura.rodadas.length === 2 && vg2.leitura.dias_para_terminar === 2, 'cada dia soma a sua parte e guarda a data de cada leitura')
  ok((require('fs').readFileSync(__dirname + '/pente-fino-portal.js', 'utf8').match(/lidosAgora\+\+/g) || []).length === 3, 'Maceió e Estado contam o que cada rodada leu (mesma leitura em partes)')
  const tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  ok(tela.includes('textoLeitura(') && tela.includes('role="progressbar"'), 'a página mostra quanto já foi lido, por dia, e quando termina')
  // portal que não responde: erro claro, nada inventado
  const tentou = []
  const caiu = () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNRESET' }; return e }
  const fora = await pt.coletarPortal(lugar, { buscar: async (u) => { tentou.push(u); throw caiu() }, agora: Date.parse('2026-12-21T12:00:00Z'), esperas: [0, 0] })
  ok(fora && fora.ok === false && /não deixou o robô entrar|não mostrou o campo|nenhum mês/.test(fora.erro), 'portal fora do ar vira aviso claro, sem dado inventado')
  // 22/12: a rodada das 01h56 caiu com "fetch failed" sem dizer por quê
  ok(/ECONNRESET/.test(fora.motivo) && /ECONNRESET/.test(pt.vigia(fora, null).motivo), 'o registro e o vigia guardam o motivo exato da falha (ECONNRESET, ETIMEDOUT...)')
  ok(tentou.some((u) => u.startsWith('https://')) && tentou.some((u) => u.startsWith('http://')) && tentou.length === 6, 'tenta https e http, 3 vezes cada, antes de desistir')
  const voltou = []
  let n = 0
  const r3 = await pt.coletarPortal(lugar, { buscar: async (u, op) => { voltou.push(u); if (u.startsWith('https://') && n++ < 1) throw caiu(); return buscar(u, op) }, agora: Date.parse('2026-12-21T12:00:00Z'), esperas: [0] })
  ok(r3.ok && Object.keys(r3.pagos).length === 13, 'quando a primeira tentativa cai, o portal abre pelo outro endereço e a leitura segue inteira')
  // 22/12 (dono: "colete uma quantidade pequena de amostra só pra ver se funciona")
  pedidos.length = 0
  const am = await pt.coletarPortal(lugar, { buscar, agora: Date.parse('2026-12-21T12:00:00Z'), amostra: true, esperas: [0] })
  ok(am.ok && Object.keys(am.pagos).length === 1 && pedidos.filter((u) => u.includes('json-despesa-avancada-filtro')).length === 1, 'amostra: 1 dia de pagamentos e 1 página só')
  const dAm = pedidos.find((u) => u.includes('json-despesa-avancada-filtro'))
  ok(new URL(dAm).searchParams.get('data_registro_dti_') === '20/12/2026' && new URL(dAm).searchParams.get('data_registro_dtf_') === '20/12/2026', 'a amostra é um dia só (ontem, no horário de Maceió)')
  const linhasAm = []
  const sa = await require('./portal-amostra').rodarAmostra({ buscar: async (u, op) => { const x = await buscar(u, op); return x }, log: (t) => linhasAm.push(t) })
  ok(sa.ok && sa.com_valor === 2 && sa.contratos === 1 && linhasAm.some((t) => /ABRIU/.test(t)), 'a amostra diz se abriu, quantos vieram e se os valores vieram preenchidos')
  const sh = require('fs').readFileSync(__dirname + '/coleta-sp.sh', 'utf8')
  ok(/process\.env\.CLOUD_RUN_JOB/.test(require('fs').readFileSync(__dirname + '/portal-amostra.js', 'utf8')), 'a amostra só roda no job de São Paulo (dentro do Brasil)')
  ok(sh.indexOf('AMOSTRA_PORTAL') > 0 && sh.indexOf('AMOSTRA_PORTAL') < sh.indexOf('node coleta-rodar.js'), 'a amostra roda antes da coleta e não grava nada')
})

teste('pente-fino, Diário Oficial de AL (dono 21/12): extratos, fiscais, leitura em partes e nada derruba a coleta', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const d = require('./pente-fino-diario')
  const pt = require('./pente-fino-portal')
  const texto = `DIÁRIO OFICIAL ESTADO DE ALAGOAS Maceió - quinta-feira, 10 de dezembro de 2026
SECRETARIA DE ESTADO DA SAÚDE
EXTRATO DO CONTRATO Nº 45/2026 CONTRATANTE: SECRETARIA DE ESTADO DA SAÚDE - SESAU CONTRATADA: LIMPA TUDO SERVIÇOS LTDA, CNPJ 12.345.678/0001-90 OBJETO: Prestação de serviços de limpeza nas unidades. VALOR GLOBAL: R$ 1.200.000,00 VIGÊNCIA: 12 meses FISCAL DO CONTRATO: MARIA DA SILVA, matrícula 123
EXTRATO DO 1º TERMO ADITIVO AO CONTRATO Nº 45/2026 CONTRATANTE: SECRETARIA DE ESTADO DA SAÚDE CONTRATADA: LIMPA TUDO SERVIÇOS LTDA OBJETO: Acréscimo de 25%. VALOR: R$ 300.000,00
EXTRATO DO CONTRATO Nº 7/2026 CONTRATANTE: SECRETARIA DE ESTADO DO TURISMO CONTRATADA: SHOW E EVENTOS LTDA OBJETO: Show artístico na festa de São João. VALOR: R$ 500.000,00
PORTARIA Nº 99 O Secretário resolve designar JOSE DOS SANTOS, matrícula 456, para atuar como fiscal do Contrato nº 7/2026.`
  ok(d.dataDaEdicao(texto) === '2026-12-10', 'lê a data da edição no cabeçalho')
  const r = d.lerEdicao(texto)
  ok(r.extratos.length === 3, 'acha os 3 extratos (2 contratos e 1 aditivo)')
  ok(r.extratos[0].contratada === 'LIMPA TUDO SERVIÇOS LTDA' && r.extratos[0].cnpj === '12345678000190' && r.extratos[0].valor === 1200000, 'empresa, CNPJ e valor do extrato')
  ok(/MARIA DA SILVA/.test(r.extratos[0].fiscal), 'fiscal escrito no extrato')
  ok(r.fiscais.length === 1 && r.fiscais[0].contrato === '7/2026' && /JOSE DOS SANTOS/.test(r.fiscais[0].nome), 'fiscal nomeado em portaria')
  const contratos = d.contratosDoDiario({ ok: true, extratos: r.extratos, fiscais: r.fiscais })
  const limpeza = contratos.find((c) => c.numero === '45/2026')
  ok(limpeza && limpeza.valor === 1500000, 'aditivo soma ao contrato da mesma empresa e número')
  ok(/JOSE DOS SANTOS/.test(contratos.find((c) => c.numero === '7/2026').fiscal), 'fiscal da portaria entra no contrato')
  // leitura em partes: edições falsas 100 a 109; a 104 está fora do ar; 2 rodadas
  const edicoes = { 105: texto, 106: texto.replace('10 de dezembro', '11 de dezembro'), 107: texto, 108: texto, 109: texto }
  const buscar = async (url) => {
    const id = Number(url.split('/').pop())
    const existe = id >= 51503 && id <= 51509
    return { ok: existe, status: existe ? 200 : 404, headers: { get: () => 'application/pdf' }, body: { cancel: async () => {} } }
  }
  // o PDF falso é texto puro: troca o leitor de PDF só no teste
  const compras0 = (cs) => pt.comprasDoPortal({ ok: true, link: 'x', contratos: cs, antigos: [], pagos: {} }, { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }, {}).compras
  const mod = require('./pente-fino-diario')
  const r1 = await mod.coletarDiario({ buscar, baixar: async (id) => { const t = edicoes[id - 51400]; if (!t) throw new Error('HTTP 404'); return { texto: t } }, cache: { mais_nova: 51503, mais_velha_janela: 51503, janela_conferida: true, historico: '2025-12-01' }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, _texto: (b) => b.texto })
  ok(r1.ok && r1.mais_nova === 51509, 'acha a edição mais nova andando para frente')
  ok(r1.lidas === r1.total && r1.total === 7, 'lê da mais nova até a mais velha da janela, guardando cada edição')
  ok(r1.extratos.length === 15, '5 edições com 3 extratos cada (as que não existem ficam marcadas e não voltam)')
  const pedidos = []
  await mod.coletarDiario({ buscar, baixar: async (id) => { pedidos.push(id); return { texto: edicoes[id - 51400] || '' } }, cache: { mais_nova: r1.mais_nova, mais_velha_janela: r1.mais_velha_janela, janela_conferida: true, historico: '2025-12-01', edicoes: r1.edicoes }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, _texto: (b) => b.texto })
  ok(pedidos.length === 0, 'na rodada seguinte não baixa de novo o que já leu (só edições novas)')
  const v = mod.vigiaDiario({ ...r1, lidas_agora: 7 }, null)
  ok(v.leitura.pct === 100 && v.leitura.unidade === 'edições', 'a página mostra quanto do Diário já foi lido')
  const caiu = await mod.coletarDiario({ buscar: async () => { throw new Error('ECONNRESET') }, baixar: async () => { throw new Error('ECONNRESET') }, cache: {}, agora: Date.parse('2026-12-21'), ate: Date.now() + 5e3, _texto: (b) => b.texto })
  ok(caiu && caiu.ok === false && /não respondeu/.test(caiu.erro), 'Diário fora do ar não derruba o pente-fino (vira aviso)')
  ok(!compras0(contratos).some((c) => c.origem === 'portal' && /LIMPA TUDO/.test(c.fornecedor) && c.extra.some((e) => e.nome === 'Contrato sem fiscal informado')), 'contrato do Diário com fiscal não vira "sem fiscal"')
  // Diário + PNCP no "pago sem contrato": quem aparece em qualquer fonte não é acusado
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const portal = { ok: true, link: 'x', contratos: contratos, somar_pncp: true, fontes_contrato: 'no portal, no Diário Oficial nem no PNCP', antigos: [], pagos: { '2026-12': { linhas: [
    { credor: 'LIMPA TUDO SERVIÇOS LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 1.4e6, n: 2 },
    { credor: 'NINGUEM SABE LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 2e6, n: 1 },
  ] } } }
  const { compras } = pt.comprasDoPortal(portal, lugar, { contratadosPncp: [] })
  ok(!compras.some((c) => /LIMPA TUDO/.test(c.objeto) && c.origem === 'pagamentos'), 'pago dentro do contrato do Diário não é acusado')
  ok(compras.some((c) => /NINGUEM SABE/.test(c.objeto) && c.extra.some((e) => /em nenhuma fonte/.test(e.nome))), 'pago sem contrato em nenhuma fonte vira alerta')
  ok(compras.some((c) => /SHOW/.test(c.fornecedor) && c.extra.some((e) => /Festa/.test(e.nome))), 'show em festa do Diário vira alerta')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  // 21/12: a rodada inteira lia o Diário sem guardar nada até o fim e a memória subia até 5 GB: 0 edições no cache.
  const salvos = []
  const bus30 = async (url) => { const id = Number(url.split('/').pop()); const e = id <= 52097; return { ok: e, status: e ? 200 : 404, headers: { get: () => 'application/pdf' }, body: { cancel: async () => {} } } }
  const ed30 = Object.fromEntries(Array.from({ length: 30 }, (_, k) => [52097 - k, 'Maceió - segunda-feira, 21 de dezembro de 2026\nEXTRATO DE CONTRATO']))
  const rs = await mod.coletarDiario({ buscar: bus30, baixar: async (id) => ({ texto: ed30[id] || '' }), cache: { mais_nova: 52097, mais_velha_janela: 52068, janela_conferida: true, historico: '2025-12-01' }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, _texto: (b) => b.texto, salvar: async (x) => { salvos.push(Object.keys(x.edicoes).length) }, pausa: 0 })
  ok(salvos.length >= 2 && salvos[0] === 10, `o Diário guarda o que leu a cada 10 edições (${salvos.join(', ')}), não só no fim`)
  const cheia = await mod.coletarDiario({ buscar: bus30, baixar: async (id) => ({ texto: ed30[id] || '' }), cache: { mais_nova: 52097, mais_velha_janela: 52068, janela_conferida: true, historico: '2025-12-01' }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, _texto: (b) => b.texto, memMax: 100, _mem: () => 6000, pausa: 0 })
  ok(cheia.ok && cheia.parcial && cheia.lidas_agora === 0, 'com a memória cheia o Diário para, guarda e continua amanhã (não derruba a coleta)')
  // 21/12: 395 edições falharam com "doc.destroy is not a function" (pdfjs 6). O leitor de verdade lê um PDF de verdade.
  const pdfFalso = (txt) => { const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    const st = `BT /F1 12 Tf 40 700 Td (${txt}) Tj ET`; objs[3] = `<< /Length ${st.length} >>\nstream\n${st}\nendstream`
    let b = '%PDF-1.4\n'; const off = []; objs.forEach((x, k) => { off.push(b.length); b += `${k + 1} 0 obj\n${x}\nendobj\n` })
    const x = b.length; b += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`
    return Buffer.from(b, 'latin1') }
  // o leitor de verdade precisa do pdfjs (instalado na coleta e aqui no computador; a conferência do GitHub não instala)
  let temPdfjs = true
  try { require.resolve('pdfjs-dist/package.json', { paths: [__dirname] }) } catch { temPdfjs = false }
  const fonteDio = require('fs').readFileSync(__dirname + '/pente-fino-diario.js', 'utf8')
  ok(/await tarefa\.destroy\(\)/.test(fonteDio) && !/doc\.destroy\(/.test(fonteDio), 'o PDF é fechado pela tarefa de abrir (pdfjs 6 não tem doc.destroy)')
  if (temPdfjs) {
    const txPdf = await mod.textoDoPdf(pdfFalso('Maceio - segunda-feira, 21 de dezembro de 2026'))
    ok(/21 de dezembro de 2026/.test(txPdf), 'o leitor de PDF de verdade abre, lê e fecha a edição (pdfjs 6)')
    const real = await mod.coletarDiario({ buscar: bus30, baixar: async () => pdfFalso('Maceio - segunda-feira, 21 de dezembro de 2026'), cache: { mais_nova: 52097, mais_velha_janela: 52095, janela_conferida: true, historico: '2025-12-01' }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, pausa: 0 })
    ok(real.ok && real.lidas_agora === 3 && !/falha/.test(JSON.stringify(real.erro || '')), `edições lidas com o leitor de verdade: ${real.lidas_agora} de 3`)
  }
  // 22/12: edição com outra data no começo (lei citada de 2025) cortou a janela para 201 edições
  ok(mod.diaEsperado(52097) === '2026-12-21' && Math.abs(Date.parse(mod.diaEsperado(51503)) - Date.parse('2026-04-17')) < 5 * 864e5, 'a numeração do Diário dá a data esperada de cada edição')
  const curta = await mod.coletarDiario({ buscar: bus30, baixar: async (id) => ({ texto: id === 52090 ? 'Lei de 15 de dezembro de 2024' : 'Maceió - segunda-feira, 21 de dezembro de 2026' }), cache: { mais_nova: 52097, mais_velha_janela: 51902 }, agora: Date.parse('2026-12-21'), ate: Date.now() + 3e3, _texto: (b) => b.texto, pausa: 0 })
  ok(curta.mais_velha_janela < 51300 && curta.edicoes[52089], 'data citada no texto não corta a janela, e janela guardada curta demais volta para os 12 meses')
  // 22/12: extrato do Diário aparecia como "Portal da transparência" e abria o portal
  const doDio = pt.comprasDoPortal({ ok: true, link: 'https://portal', contratos: d.contratosDoDiario({ ok: true, extratos: r.extratos, fiscais: r.fiscais }), antigos: [], pagos: {} }, { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }, {}).compras
  ok(doDio.length && doDio.every((c) => c.origem === 'diario' && /diario\.imprensaoficial/.test(c.link)), 'extrato do Diário fica com a etiqueta Diário Oficial e o link do Diário')
  const comEd = d.contratosDoDiario({ ok: true, extratos: r.extratos.map((x) => ({ ...x, edicao: 51600 })), fiscais: r.fiscais })
  ok(comEd.every((c) => c.link === `${d.BASE}/viewPdf/51600`), '"Ver na fonte" do extrato abre a edição do Diário de onde ele veio')
  // regras novas das despesas (22/12): só com o que o portal mostra, sem acusar à toa
  const credor = (n, valor, ugs, meses) => ({ credor: 'X LTDA', valor, n, ugs: new Map(ugs), meses: new Map(meses) })
  const nomes = (l) => l.map((f) => f.nome).join(' | ')
  ok(/Muitos pagamentos pequenos/.test(nomes(pt.regrasDespesa(credor(40, 1.2e6, [['A', 1.2e6]], [['2026-01', 1e5], ['2026-02', 1e5], ['2026-03', 1e6]]), 0))), 'muitos pagamentos abaixo do limite de dispensa, sem contrato, viram ponto de atenção')
  ok(!/pequenos/.test(nomes(pt.regrasDespesa(credor(40, 1.2e6, [['A', 1.2e6]], []), 900000))), 'com contrato publicado, pagamento pequeno não vira alerta')
  ok(/Vários órgãos/.test(nomes(pt.regrasDespesa(credor(3, 3e6, [['A', 1e6], ['B', 1e6], ['C', 1e6]], []), 0))) && !/Vários órgãos/.test(nomes(pt.regrasDespesa(credor(3, 3e6, [['A', 1e6], ['B', 1e6], ['C', 1e6]], []), 3e6))), 'vários órgãos pagando a mesma empresa só pesa sem contrato')
  ok(/dezembro/.test(nomes(pt.regrasDespesa(credor(5, 2e6, [['A', 2e6]], [['2026-10', 2e5], ['2026-11', 2e5], ['2026-12', 1.6e6]]), 2e6))) && !/num mês só|dezembro/.test(nomes(pt.regrasDespesa(credor(5, 2e6, [['A', 2e6]], [['2026-10', 7e5], ['2026-11', 7e5], ['2026-12', 6e5]]), 2e6))), 'metade do ano pago num mês só vira ponto de atenção; ritmo normal não')
  const srcPf = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/link: c\.link \|\| linkDe\(c\)/.test(srcPf), 'o item usa o link da própria fonte (Diário ou portal) antes do PNCP')
  // 22/12: com o Diário primeiro, o portal ficou sem tempo e a página perdeu os alertas do portal e do Diário
  const srcT = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/Date\.now\(\) \+ 12 \* 60e3/.test(srcT) && /ate: Math\.max\(ate, Date\.now\(\) \+ 15 \* 60e3\)/.test(srcT), 'Diário com até 12 minutos e portal com no mínimo 15 por rodada')
  ok(/const ptUso = pt && pt\.ok \? pt : \{ ok: true,/.test(srcT) && /pagos: cache\.portal_pagos \|\| \{\}/.test(srcT) && /comprasDoPortal\(ptUso,/.test(srcT), 'portal fora do ar: ficam os pagamentos da última leitura boa e os extratos do Diário, mesmo sem leitura boa')
  ok(!/db\.ref\(`pentefino_cache\/\$\{inst\}`\)\.set\(/.test(srcT), 'gravar as compras não apaga o Diário nem o campo do credor guardados (update, não set)')
  ok(/credorGuardado/.test(srcT) && /\[pente_fino\] resumo/.test(srcT), 'o campo do credor fica guardado e o registro termina com o resumo')
  // 22/12 (dono): histórico desde 01/12/2025; a janela não apaga mais o que passou dos 12 meses
  ok(pt.mesesDoHistorico(new Date(Date.UTC(2026, 11, 21))) === 13 && pt.mesesDoHistorico(new Date(Date.UTC(2027, 5, 1))) === 19 && pt.mesesDoHistorico(new Date(Date.UTC(2026, 0, 5))) === 12, 'meses lidos: de dez/2025 até hoje')
  const antigo = await mod.coletarDiario({ buscar: bus30, baixar: async () => ({ texto: '' }), cache: { mais_nova: 52097, mais_velha_janela: 52090, janela_conferida: true }, agora: Date.parse('2026-12-21'), ate: Date.now() + 1, _texto: (b) => b.texto, pausa: 0 })
  ok(antigo.mais_velha_janela === mod.idDoDia('2025-12-01') && antigo.historico === '2025-12-01', 'o Diário guardado antes do histórico vai até 01/12/2025')
  const srcH = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/m < total; m\+\+/.test(srcH) && /portal\.mesesDoHistorico\(hoje\)/.test(srcH), 'compras do PNCP também desde dez/2025')
  let pedidos429 = 0
  const r429 = await mod.coletarDiario({ buscar: bus30, baixar: async () => { pedidos429++; if (pedidos429 === 1) throw new Error('HTTP 429'); return { texto: 'Maceió - segunda-feira, 21 de dezembro de 2026' } }, cache: { mais_nova: 52097, mais_velha_janela: 52097, janela_conferida: true, historico: '2025-12-01' }, agora: Date.parse('2026-12-21'), ate: Date.now() + 60e3, _texto: (b) => b.texto, pausa: 0, pausa429: 10 })
  ok(r429.lidas_agora === 1, 'pedido limitado (HTTP 429) espera e tenta de novo')
  ok(/page\.cleanup\(\)/.test(require('fs').readFileSync(__dirname + '/pente-fino-diario.js', 'utf8')), 'cada página do PDF sai da memória depois de lida')
  ok(/Date\.now\(\) \+ 12 \* 60e3/.test(src) && /salvar: guardarDiario/.test(src), 'o Diário tem no máximo 12 minutos por rodada e guarda no caminho')
  ok(src.indexOf('diario.coletarDiario(') > 0 && src.indexOf('diario.coletarDiario(') < src.indexOf('await comprasDoMes(') && src.indexOf('diario.coletarDiario(') < src.indexOf('portal.coletarPortal('), 'o Diário vai primeiro na rodada do Estado (no fim só sobravam 5 minutos)')
  ok(src.includes('diario.coletarDiario(') && src.includes('diario: vigiaDio'), 'o robô do pente-fino lê o Diário e grava o vigia')
})

teste('pente-fino: Diário Oficial do Município de Maceió (dono 22/12: "Pode, nessa ordem")', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const g = require('./pente-fino-sigpub')
  const d = require('./pente-fino-diario')
  const pt = require('./pente-fino-portal')
  const sumula = `Alagoas, 21 de Dezembro de 2026 • Diário Oficial Eletrônico do Município de Maceió • ANO XXXI | Nº 7548
SÚMULA DO 4º TERMO ADITIVO AO CONTRATO Nº 030/2023 PROCESSO: 5800.96048/2026 CONTRATANTE: SECRETARIA MUNICIPAL DE SAÚDE CONTRATADA: CR OXIGÊNIO GASES E EQUIPAMENTOS LTDA, CNPJ 11.222.333/0001-44 OBJETO: fornecimento de gás medicinal. VALOR: R$ 2.400.000,00 VIGÊNCIA: 13/01/2027 a 13/01/2028
SÚMULA DO 1º TERMO ADITIVO AO CONTRATO Nº 0265/2025 LOCATÁRIA: SECRETARIA MUNICIPAL DE INFRAESTRUTURA LOCADOR: PEDRO PEDROSA CALADO NETO OBJETO: locação de imóvel. VALOR MENSAL: R$ 33.691,46
SÚMULA DO CONTRATO Nº 12/2026 firmado entre o Município de Maceió e a empresa LUZ FORTE ILUMINAÇÃO LTDA para manutenção da iluminação pública, no valor de R$ 5.000.000,00.`
  const r = d.lerEdicao(sumula)
  ok(r.extratos.length === 3, 'lê "SÚMULA" (Maceió) como lê "EXTRATO" (Estado)')
  ok(r.extratos[0].contratada === 'CR OXIGÊNIO GASES E EQUIPAMENTOS LTDA' && r.extratos[0].numero === '030/2023' && r.extratos[0].valor === 2400000 && r.extratos[0].tipo === 'aditivo', 'empresa, número e valor da súmula de aditivo')
  ok(r.extratos[1].contratada === 'PEDRO PEDROSA CALADO NETO' && /INFRAESTRUTURA/.test(r.extratos[1].contratante), 'locador e locatária (aluguel)')
  ok(r.extratos[2].contratada === 'LUZ FORTE ILUMINAÇÃO LTDA' && r.extratos[2].valor === 5e6, 'súmula em texto corrido: "a empresa ... LTDA"')
  ok(d.lerEdicao('EXTRATO DO CONTRATO Nº 1/2026 CONTRATADA: X LTDA VALOR: R$ 1,00').extratos.length === 1, 'o Diário do Estado continua lendo "EXTRATO"')
  // calendário falso: token na página, cookie da visita, JSON por dia (regular e extra)
  const pedidos = []
  const buscar = async (url, op = {}) => {
    pedidos.push({ url, op })
    if (!op.method) return { ok: true, status: 200, text: async () => '<input type="hidden" id="calendar__token" name="calendar[_token]" value="TOK123">', headers: { getSetCookie: () => ['PHPSESSID=abc; path=/; HttpOnly'] } }
    const q = new URLSearchParams(op.body)
    const dia = `${q.get('calendar[year]')}-${String(q.get('calendar[month]')).padStart(2, '0')}-${String(q.get('calendar[day]')).padStart(2, '0')}`
    const extra = url.endsWith('/extra')
    const tem = !extra && (dia === '2026-12-21' || dia === '2026-12-18')
    return { ok: true, status: 200, text: async () => JSON.stringify(tem ? { url_arquivos: 'https://arquivos/', edicao: [{ link_diario: 'ed-' + dia, numero_edicao: dia === '2026-12-21' ? '7548' : '7547' }] } : { error: 'sem edição' }) }
  }
  const baixados = []
  const r1 = await g.coletarSigpub('maceio', { buscar, baixar: async (url) => { baixados.push(url); return { texto: sumula } }, _texto: (b) => b.texto, agora: Date.parse('2026-12-21T15:00:00Z'), cache: { dias: Object.fromEntries(g.diasDoHistorico(Date.parse('2026-12-21T15:00:00Z')).filter((x) => x < '2026-12-15').map((x) => [x, { vazio: true }])) }, pausa: 0 })
  ok(r1.ok && r1.total === g.diasDoHistorico(Date.parse('2026-12-21T15:00:00Z')).length && r1.lidas === r1.total, 'lê dia a dia de hoje até 01/12/2025 e conta quanto já leu')
  const post = pedidos.find((p) => p.op.method === 'POST')
  ok(/calendar%5B_token%5D=TOK123/.test(post.op.body) && post.op.headers.Cookie === 'PHPSESSID=abc', 'manda o token com o cookie da mesma visita')
  ok(pedidos.some((p) => p.url.endsWith('/materia/calendario/extra')), 'procura também a edição extra do dia')
  ok(baixados.length === 2 && baixados.includes('https://arquivos/ed-2026-12-21.pdf'), 'baixa só os dias com edição, pelo arquivo que o calendário dá')
  ok(r1.extratos.length === 6 && r1.extratos.every((x) => x.link && x.dia && x.edicao), 'cada súmula leva o dia, o número e o arquivo da edição')
  baixados.length = 0
  const r2 = await g.coletarSigpub('maceio', { buscar, baixar: async (url) => { baixados.push(url); return { texto: sumula } }, _texto: (b) => b.texto, agora: Date.parse('2026-12-21T20:00:00Z'), cache: { dias: r1.dias }, pausa: 0 })
  ok(r2.ok && baixados.length === 0, 'na rodada seguinte não baixa de novo o que já leu (hoje e ontem só olham o calendário)')
  const caiu = await g.coletarSigpub('maceio', { buscar: async () => { throw new Error('ECONNRESET') }, agora: Date.parse('2026-12-21'), pausa: 0 })
  ok(!caiu.ok && /não respondeu/.test(caiu.erro), 'diário fora do ar vira aviso no vigia, não derruba a rodada')
  const contratos = d.contratosDoDiario(r1)
  const gas = contratos.find((c) => c.numero === '030/2023')
  ok(gas && gas.link === 'https://arquivos/ed-2026-12-21.pdf' && gas.assinado === '2026-12-18', '"Ver na fonte" abre o PDF da edição; o dia é o da primeira publicação')
  ok(new Set(contratos.map((c) => c.cod)).size === contratos.length, 'dois contratos com o mesmo número e empresas diferentes não se misturam')
  const compras = pt.comprasDoPortal({ ok: true, link: 'https://portal', contratos, antigos: [], pagos: {} }, { tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }, {}).compras
  ok(compras.every((c) => c.origem === 'diario' && c.dia), 'entram na Mesa com a etiqueta "Diário Oficial" e o dia (o filtro de período usa)')
  const vg = d.vigiaDiario(r1, null)
  ok(vg.fonte_nome === 'Diário Oficial do Município' && vg.leitura.unidade === 'dias', 'o vigia mostra o Diário do Município e a leitura em dias')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/sigpub\.coletarSigpub\(/.test(src) && /Date\.now\(\) \+ 10 \* 60e3/.test(src) && src.indexOf('sigpub.coletarSigpub(') < src.indexOf('await comprasDoMes('), 'Maceió lê o Diário do Município no começo da rodada, com até 10 minutos')
  ok(g.ENTIDADE['2704302'] === 'maceio', 'Maceió aponta para o diário dela')
  ok(/noPortal\.has/.test(src), 'contrato que já está no portal não entra de novo pelo Diário')
})

teste('Diários: o leitor 3 entende os títulos de verdade e não inventa publicação (30/12)', () => {
  const ok = (c, m) => assert.ok(c, m)
  const d = require('./pente-fino-diario'), pt = require('./pente-fino-portal')
  const um = (x) => { const r = d.lerEdicao(x); assert.equal(r.extratos.length + r.conferir.length, 1, x.slice(0, 80)); return r.extratos[0] || { contratada: '' } }
  const casos = [
    ['SÚMULA DO 02º (SEGUNDO) TERMO ADITIVO AO TERMO DO CONTRATO DE Nº. 12/2025 DAS PARTES: O MUNICÍPIO DE MACEIÓ/SEMINFRA e o CONSÓRCIO SOL, inscrito no CNPJ/MF sob o nº. 1 DO OBJETO: prazo', 'aditivo', 'CONSÓRCIO SOL'],
    ['SÚMULA DO TERMO DE APOSTILAMENTO AO CONTRATO DE Nº. 8/2025 ADMINISTRAÇÃO PÚBLICA: O MUNICÍPIO DE MACEIÓ, inscrito no CNPJ OSC: INSTITUTO LUA, credenciada para serviços VALOR: R$ 9,00', 'apostila', 'INSTITUTO LUA'],
    ['EXTRATO DO CENTÉSIMO TRIGÉSIMO QUINTO TERMO DE APOSTILAMENTO DO CONTRATO Nº 5/2020 CONTRATADA: UNIÃO PRODUÇÕES LTDA, inscrito no CNPJ', 'apostila', 'UNIÃO PRODUÇÕES LTDA'],
    ['EXTRATO DO CONTRATO Nº. 9/2026 QUE ENTRE SI CELEBRAM O INSTITUTO ZUMBI DOS PALMARES - IZP E A SRª ANA LUA PARA PRESTAÇÃO DE SERVIÇO', 'contrato', 'ANA LUA'],
    ['torna público o EXTRATO DE CONTRATO Nº 7/2026 CONTRATANTE: O ESTADO CONTRATADA: LUA LTDA OBJETO: cadeiras', 'contrato', 'LUA LTDA'],
    ['EXTRATO Nº 12/2026-CPL DO CONTRATO Nº 8/2026 CONTRATADA: SOL LTDA OBJETO: mesas', 'contrato', 'SOL LTDA'],
    ['EXTRATO DO CONVÊNIO Nº 3/2026 CELEBRADO ENTRE O ESTADO DE ALAGOAS E O MUNICÍPIO DE PILAR, OBJETO: praça', 'contrato', 'MUNICÍPIO DE PILAR'],
  ]
  for (const [x, tipo, nome] of casos) { const e = um(x); ok(e.contratada === nome && e.tipo === tipo, `${nome} (${tipo}): veio ${e.contratada} (${e.tipo})`) }
  ok(um(casos[1][0]).valor === 0, 'apostila não soma valor ao contrato')
  // a frase do prazo cortava o contrato em dois e criava 1.850 publicações falsas
  const f = d.lerEdicao('EXTRATO DO CONTRATO Nº 1/2026 CONTRATADA: SOL LTDA OBJETO: luvas VIGÊNCIA: 12 meses da publicação do extrato contratual no Diário Oficial do Estado. VALOR GLOBAL: R$ 50,00')
  ok(f.extratos.length === 1 && f.extratos[0].valor === 50 && !f.conferir.length, 'frase no meio do contrato não é título')
  // conselhos escolares e atas não viram compra picada; prefeitura do interior não entra no Estado
  const merenda = (n) => ({ tipo: 'contrato', numero: `${n}/2026`, contratante: 'CONSELHO ESCOLAR A', contratada: 'COOPERATIVA SOL', cnpj: '11222333000144', objeto: 'gêneros da agricultura familiar', valor: 60000, dia: '2026-03-01' })
  const lista = (l, lugar) => pt.comprasDoPortal({ ok: true, link: '', pagos: {}, contratos: d.contratosDoDiario({ ok: true, fiscais: [], extratos: l }) }, lugar, {}).compras
  const al = { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }
  const r = lista([1, 2, 3, 4].map(merenda), al)
  ok(r.length === 4 && !r.some((c) => c.extra.some((x) => x.nome === pt.COMPRA_PICADA)), 'merenda de conselho escolar não é compra picada')
  ok(lista([{ ...merenda(5), contratante: 'Prefeitura Municipal de Murici; CNPJ 1' }], al).length === 0, 'contrato de prefeitura do interior fica fora do Estado')
  const cs = d.contratosDoDiario({ ok: true, fiscais: [], extratos: [merenda(6), { ...merenda(7), tipo: 'ata', valor: 9e6 }, { ...merenda(8), contratante: 'Prefeitura Municipal de Murici' }] })
  ok(pt.dinheiroDoPortal({ contratos: cs, pagos: {} }, al).contratado.valor === 60000, 'ata e prefeitura do interior não somam no contratado da capa')
  // republicado por incorreção soma uma vez; aditivo soma; o contrato nº 1 de cada conselho escolar é um contrato
  const cont = (x) => d.contratosDoDiario({ ok: true, fiscais: [], extratos: x })
  const obra = { ...merenda(9), contratante: 'SEINFRA', objeto: 'obra', valor: 100 }
  const o = cont([obra, obra, { ...obra, tipo: 'aditivo', valor: 25 }, { ...obra, tipo: 'aditivo', valor: 25 }])
  ok(o.length === 1 && o[0].valor === 150, 'contrato republicado não soma em dobro, aditivo soma')
  const esc = cont([merenda(1), { ...merenda(1), contratante: 'CONSELHO ESCOLAR B' }])
  ok(esc.length === 2 && new Set(esc.map((c) => c.cod)).size === 2, 'conselhos escolares diferentes não se misturam')
})

teste('Diários: uma procura por dia, texto guardado, nada pulado e releitura de fundo (dono 29/12)', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const d = require('./pente-fino-diario'), g = require('./pente-fino-sigpub'), x = require('./diario-textos'), tc = require('./pente-fino-tce')
  // nada some: sem empresa vai para conferir; título fora do padrão também; o que tem empresa entra
  const l = d.lerEdicao(`EXTRATO DO CONTRATO Nº 9/2026 CONTRATANTE: SESAU OBJETO: compra de luvas VALOR: R$ 90.000,00
EXTRATO CONTRATUAL Nº 77/2026 OBJETO: reforma de escola VALOR: R$ 10,00
EXTRATO DO CONTRATO Nº 8/2026 CONTRATANTE: SEDUC CONTRATADO(A): ESCOLA NOVA LTDA OBJETO: cadeiras VALOR: R$ 5,00
EXTRATO DO CONTRATO Nº 7/2026 que celebram o Estado de Alagoas e BOA OBRA CONSTRUÇÕES LTDA, valor R$ 7,00
EXTRATO DE ATA DE REUNIÃO do conselho de cultura`)
  ok(l.extratos.length === 2 && l.extratos.some((e) => e.contratada === 'ESCOLA NOVA LTDA') && l.extratos.some((e) => /BOA OBRA CONSTRUÇÕES LTDA/.test(e.contratada)), 'CONTRATADO(A) e nome da empresa sem rótulo são lidos')
  ok(l.conferir.length === 2 && l.conferir.some((c) => c.numero === '9/2026' && /luvas/.test(c.trecho)) && l.conferir.some((c) => /reforma/.test(c.trecho)), 'o que não entendeu vai para conferir com o texto (ata de reunião não)')
  // uma vez por dia
  const seis = Date.parse('2026-12-29T09:10:00Z')
  ok(x.jaViuHoje({ visto_em: seis }, seis + 14 * 3600e3) && !x.jaViuHoje({ visto_em: seis }, seis + 24 * 3600e3) && !x.jaViuHoje({ visto_em: 0 }, seis) && !x.jaViuHoje({}, seis), 'às 13h e às 20h já viu; no dia seguinte procura de novo; se falhou, tenta de novo')
  const texto = 'Maceió - segunda-feira, 21 de dezembro de 2026\nEXTRATO DO CONTRATO Nº 1/2026 CONTRATADA: X LTDA VALOR: R$ 1,00\nEXTRATO DO CONTRATO Nº 2/2026 OBJETO: sem empresa'
  let idas = 0
  const site = async (url) => { idas++; const e = Number(url.split('/').pop()) <= 52097; return { ok: e, status: e ? 200 : 404, headers: { get: () => 'application/pdf' }, body: { cancel: async () => {} } } }
  const guardados = new Map()
  const op = { buscar: site, baixar: async () => ({ texto }), _texto: (b) => b.texto, pausa: 0, agora: seis }
  const c0 = { mais_nova: 52095, mais_velha_janela: 52095, janela_conferida: true, historico: '2025-12-01' }
  const r1 = await d.coletarDiario({ ...op, cache: c0, guardarTexto: async (id, t) => { guardados.set(id, t) } })
  ok(r1.ok && r1.visto_em > 0 && r1.lidas_agora === 3 && guardados.size === 3 && r1.edicoes[52097].txt && r1.ultima === '2026-12-21', 'edição nova: lê, guarda o texto e sabe a data da mais nova')
  ok(r1.conferir.length === 3 && r1.conferir[0].link.includes('/viewPdf/'), 'cada publicação para conferir leva o link da edição')
  idas = 0
  const r2 = await d.coletarDiario({ ...op, cache: r1, so_cache: true })
  ok(idas === 0 && r2.ok && r2.so_cache && r2.extratos.length === 3, 'na mesma data não vai ao site, e os contratos lidos continuam na rodada')
  const fora = await d.coletarDiario({ ...op, buscar: async () => { throw new Error('ECONNRESET') }, cache: { ...r1, visto_em: 5 } })
  ok(fora.ok && /não abriu/.test(fora.aviso) && fora.extratos.length === 3 && !(fora.visto_em > 5), 'site fora do ar avisa, não perde os contratos e tenta na próxima rodada')
  const gfora = await g.coletarSigpub('maceio', { buscar: async () => { throw new Error('ECONNRESET') }, cache: { dias: { '2026-12-21': { edicoes: [{ numero: '1', url: 'u', extratos: [{ contratada: 'X' }] }] } } }, pausa: 0 })
  ok(gfora.ok && gfora.aviso && gfora.extratos.length === 1, 'Maceió também não perde os contratos com o site fora do ar')
  let idasTce = 0
  const rt = await tc.coletarTce({ tipo: 'estado', nome: 'Alagoas' }, { buscar: async () => { idasTce++; throw new Error('x') }, cache: { mais_nova: 10300, mais_velha: 10299, visto_em: 9, edicoes: { 10300: { v: 2 } } }, so_cache: true })
  ok(idasTce === 0 && rt.ok && rt.visto_em === 9, 'TCE: idem, sem ir ao site')
  const v1 = d.vigiaDiario(r1, null), v2 = d.vigiaDiario({ ...r2, visto_em: r1.visto_em }, v1)
  ok(v1.conferir.total === 3 && v2.lido_em === r1.visto_em && v2.leitura.rodadas.length === v1.leitura.rodadas.length, 'a tela mostra quantas conferir e a hora da leitura de verdade')
  const { recortar } = require('./pente-fino')
  const pf = { itens: [], diario: v1 }
  ok(!recortar(pf, 'saude', 'Saúde').diario.conferir && recortar(pf, null).diario.conferir.total === 3, 'secretário não recebe a lista da prefeitura inteira; o chefe recebe')
  // balde de mentira, com o gzip de verdade
  const disco = new Map()
  const balde = { file: (n) => ({ save: async (b) => { disco.set(n, b) }, download: async () => { if (!disco.has(n)) throw Object.assign(new Error('no'), { code: 404 }); return [disco.get(n)] } }) }
  const arq = x.arquivoNoBalde('al', balde)
  await arq.gravar(1, 'ação'); ok(await arq.ler(1) === 'ação' && await arq.ler(2) === null && disco.has('diario-textos/al/1.txt.gz'), 'guarda compactado e lê de volta')
  // releitura: a 1ª vez baixa e guarda; versão nova do leitor relê do guardado, sem baixar
  let baixou = 0
  const eds = { 52097: { dia: '2026-12-21', extratos: [] }, 52096: { vazio: true }, 52095: { dia: '2026-12-21' } }
  const fundo = (extra = {}) => x.relerDeFundo({ nome: 'teste', arquivo: arq, versao: d.VERSAO_LEITOR, lerEdicao: d.lerEdicao, lerTexto: (b) => b.texto, pausa: 0, _mem: () => 1,
    pendentes: d.pendentesDoDiario(eds, { pegar: async () => { baixou++; return { texto } }, gravar: async (id, e) => { eds[id] = e } }), ...extra })
  const f1 = await fundo()
  ok(f1.relidas === 2 && baixou === 2 && eds[52097].txt && eds[52097].dia === '2026-12-21' && eds[52097].conferir.length === 1, 'as já lidas são relidas uma vez, com o texto guardado e a data mantida')
  eds[52097].v = 1
  const f2 = await fundo()
  ok(f2.relidas === 1 && baixou === 2 && eds[52097].v === d.VERSAO_LEITOR, 'leitor melhorou: relê pelo texto guardado, sem baixar de novo')
  // antes de dez/2025: para trás até 2020, só arquivo; para quando o site não tem mais
  let est = null
  const f3 = await fundo({ antigos: d.antigosDoDiario(51173, d.diaEsperado(51170), async (id) => { if (id === 51172) throw new Error('HTTP 404'); return { texto } }), salvarEstado: async (e) => { est = e } })
  ok(f3.antigas >= 2 && est.antigos.fim && est.antigos.n === f3.antigas && est.antigos.dia === d.diaEsperado(51170) && disco.has('diario-textos/al/51171.txt.gz') && !eds[51171], 'edições antigas vão só para o arquivo, não para a Mesa')
  const f4 = await fundo({ antigos: async (e) => ({ achadas: [], estado: { id: (e.id || 9999) - 1 } }), salvarEstado: async (e) => { est = e } })
  ok(f4.antigas === 0 && est.antigos.sem_mais && est.antigos.vazias === x.VAZIAS_MAX, 'site sem edição antiga: para sozinho')
  // custo zero: para com a rodada, com a memória cheia e perto do limite grátis
  let voltas = 0
  const f5 = await fundo({ antigos: async (e) => ({ achadas: [{ id: ++voltas, buf: { texto } }], estado: { id: 1 } }), parar: () => voltas >= 2 })
  const f6 = await fundo({ antigos: async () => ({ achadas: [{ id: 5, buf: { texto } }], estado: {} }), estado: { bytes: x.LIMITE_BYTES } })
  const f7 = await fundo({ antigos: async () => ({ achadas: [{ id: 5, buf: { texto } }], estado: {} }), _mem: () => 5000 })
  ok(f5.antigas === 2 && f6.antigas === 0 && f7.antigas === 0 && x.LIMITE_BYTES < 5e9, 'para com a rodada, com a memória cheia e antes dos 5 GB grátis')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/finally \{\s*fundo\.parar = true/.test(src) && (src.match(/so_cache: textos\.jaViuHoje\(/g) || []).length === 3, 'o serviço de fundo para junto com a rodada, e os 3 diários procuram uma vez por dia')
  ok(!/antigosDo(?:Diario|Sigpub)/.test(src) && (src.match(/diario_textos`\)\.update\(\{ bytes/g) || []).length === 2, 'os antigos têm rodada separada: a das 6h, 13h e 20h não lê nem apaga o ponto deles')
  // só os antigos (todo dia às 8h, até concluir): 6 meses por vez, continua de onde parou, a edição que não abre fica anotada e não trava
  const an = require('./diarios-antigos')
  const bd = { 'pentefino_cache/al/diario/mais_velha_janela': 51173, 'pentefino/al/lugar/nome': 'Alagoas', 'pentefino/mcz/lugar/nome': 'Maceió', 'pentefino_cache/fim/diario_textos': { antigos: { fim: true } }, 'pentefino_cache/fim/diario/mais_velha_janela': 9 }
  const db = { ref: (c) => ({ get: async () => ({ val: () => bd[c] ?? null }), set: async (v) => { bd[c] = JSON.parse(JSON.stringify(v)) } }) }
  let forado = false
  const siteA = async (u) => { if (forado || u.endsWith('/51100')) throw new Error('HTTP 500'); return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1) } }
  const falta = () => an.oQueFalta(db, ['al', 'mcz', 'fim'], siteA)
  const nomes = new Set(), opA = { arquivo: { gravar: async (i) => { nomes.add(i); return 10 } }, lerTexto: async () => 'x', pausa: 0, _mem: () => 1 }
  const an1 = await falta()
  ok(an1.map((i) => i.pasta).join() === 'al,maceio', 'lê Alagoas e Maceió, e não volta no que já concluiu')
  const guardado = () => bd['pentefino_cache/al/diario_textos'].antigos
  await an.lerAntigos(db, an1[0], opA)
  const meio = JSON.stringify(guardado())
  ok(guardado().dia <= '2025-06-02' && guardado().dia > '2025-05-25' && nomes.has(51099) && !nomes.has(51100) && guardado().puladas.length === 1, '6 meses por vez, e a que não abriu fica anotada')
  forado = true; await an.lerAntigos(db, (await falta())[0], opA)
  ok(JSON.stringify(guardado()) === meio, 'site fora do ar não perde o lugar nem pula edição')
  forado = false
  for (let i = 0; i < 20 && !guardado().fim; i++) await an.lerAntigos(db, (await falta())[0], opA)
  ok(guardado().fim && guardado().dia >= x.DESDE && guardado().puladas[0].vezes === 3 && (await falta()).length === 1, 'chega a 2020, tenta de novo a que não abriu e conclui')
  // 29/12: a rodada do pente-fino ficou com 3 minutos e só relia 7 edições; esta relê as de dez/2025 para cá no tempo que sobra
  const edsP = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [52000 + i, { dia: '2026-12-01', extratos: [] }]))
  bd['pentefino_cache/al/diario/edicoes'] = edsP
  db.ref = ((ref) => (c) => ({ ...ref(c), update: async (v) => { bd[c] = { ...bd[c], ...v } } }))(db.ref)
  const comP = (await falta()).find((i) => i.pasta === 'al')
  ok(comP && !comP.antigos && comP.pendentes.length === 12, 'antigos concluídos, mas com edição para reler: continua ligando')
  const antesP = JSON.stringify(guardado()), rp = await an.lerDiario(db, comP, { ...opA, lerTexto: async () => texto })
  ok(rp.releitura.relidas === 12 && bd['pentefino_cache/al/diario/edicoes/52000'].txt && bd['pentefino_cache/al/diario/edicoes/52000'].conferir.length === 1 && JSON.stringify(guardado()) === antesP, 'relê com o leitor novo, grava na edição e não mexe no ponto dos antigos')
  bd['pentefino_cache/al/diario/edicoes'] = Object.fromEntries(Object.entries(edsP).slice(0, an.POUCAS))
  ok(!(await falta()).some((i) => i.pasta === 'al'), 'poucas edições ficam para a rodada do pente-fino')
})

teste('pente-fino: portal do cliente que não abre avisa o dono na hora (dono 22/12: "está fechando para a coleta")', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const { problemasDaRodada } = require('./pente-fino-conferir')
  const desde = Date.parse('2026-12-22T04:00:00Z')
  const ps = problemasDaRodada({
    'governo-de-alagoas': { lugar: { nome: 'Alagoas' }, portal: { ok: false, tentado_em: desde + 600e3, erro: 'O portal não deixou o robô entrar hoje', motivo: 'fetch failed: ECONNRESET', fechado_desde: desde + 600e3 } },
    'prefeitura-maceio': { lugar: { nome: 'Maceió' }, portal: { ok: true, tentado_em: desde + 300e3, meses_pagos: 13, contratos: 394 } },
    'velho': { lugar: { nome: 'Outro' }, portal: { ok: false, tentado_em: desde - 3600e3, erro: 'x' } },
    'vazio': { lugar: { nome: 'Vazio' }, portal: { ok: true, tentado_em: desde + 1, meses_pagos: 0 } },
  }, desde)
  ok(ps.length === 2, 'avisa só o que deu errado nesta rodada (portal fechado e portal sem pagamentos)')
  ok(/Alagoas/.test(ps[0].titulo) && /ECONNRESET/.test(ps[0].detalhe), 'o aviso diz o cliente e o motivo exato')
  ok(/0 meses de pagamentos/.test(ps[1].detalhe), 'portal que abre vazio também avisa')
  const yml = require('fs').readFileSync(__dirname + '/../.github/workflows/pente-fino.yml', 'utf8')
  ok(/--wait/.test(yml) && /pente-fino-conferir-rodar\.js/.test(yml) && /WHATSAPP_TOKEN/.test(yml) && /if: always\(\)/.test(yml), 'o robô do pente-fino espera a rodada de São Paulo e confere os portais, mesmo se a rodada falhar')
  ok(yml.indexOf('actions/checkout') < yml.indexOf('google-github-actions/auth'), 'o checkout vem antes do login no Google (depois, apagava a credencial)')
})

teste('pente-fino: rodada que não roda avisa o dono e é pedida de novo (22/12, GitHub pulou 13h, 20h e 6h)', async () => {
  const { decidirRodada } = require('./pente-fino-vigia-rodada')
  const H = 3600e3, seis = Date.parse('2026-12-22T09:00:00Z')
  // o caso de hoje: a última rodada foi às 02h18 de Maceió e às 7h31 ainda não tinha a das 6h
  const d1 = decidirRodada(Date.parse('2026-12-22T05:40:00Z'), null, seis + 1.5 * H + 60e3)
  assert.ok(d1.disparar && d1.avisar && d1.rodada === seis && d1.vezes === 1 && /06h/.test(d1.motivo), 'às 7h30 avisa e pede a rodada das 6h de novo')
  const marca = { rodada: d1.rodada, vezes: 1 }
  assert.ok(!decidirRodada(0, marca, seis + 2 * H).disparar, 'não pede em dobro na hora seguinte')
  const d2 = decidirRodada(0, marca, seis + 3 * H)
  assert.ok(d2.disparar && d2.avisar && d2.vezes === 2, '3 horas depois pede pela segunda vez')
  assert.ok(!decidirRodada(0, { rodada: seis, vezes: 2 }, seis + 5 * H).disparar, 'depois de 2 vezes só espera a próxima')
  assert.ok(!decidirRodada(seis + 20 * 60e3, null, seis + 2 * H).disparar, 'rodada que gravou não avisa')
  assert.ok(!decidirRodada(seis + 20 * 60e3, null, seis + 60 * 60e3).avisar, 'antes de 1h30 do horário não avisa (a rodada leva uns 20 minutos)')
  const d3 = decidirRodada(seis + 20 * 60e3, null, Date.parse('2026-12-23T01:00:00Z'))
  assert.ok(d3.disparar && /20h/.test(d3.motivo), 'a das 20h que não rodou também avisa (passa da meia-noite UTC)')
  // 22/12 (dono: "enquanto meu computador tiver ligado ele vai revendo e filtrando de novo")
  const { pedirPorLeitura } = require('./pente-fino-vigia-rodada')
  const dez = seis + 5 * H // 11h de Maceió, fora das rodadas fixas
  assert.ok(pedirPorLeitura(dez - 20 * 60e3, dez - 7 * H, 0, dez).disparar, 'leitura nova do computador depois da última rodada: pede a rodada para o filtro rodar de novo')
  // corte de gasto 3 (dono 22/12, "Aplicar os 4"): rodada extra pela leitura nova no máximo a cada 6 horas
  assert.ok(!pedirPorLeitura(dez - 20 * 60e3, dez - 3 * H, 0, dez).disparar, 'rodada extra menos de 6 horas depois da última')
  assert.ok(!pedirPorLeitura(dez - 3 * 60e3, dez - 3 * H, 0, dez).disparar, 'espera o robô terminar de mandar (10 minutos sem leitura nova)')
  assert.ok(!pedirPorLeitura(dez - 4 * H, dez - 3 * H, 0, dez).disparar, 'leitura velha (antes da última rodada) não pede nada')
  assert.ok(!pedirPorLeitura(dez - 20 * 60e3, dez - 3 * H, dez - 30 * 60e3, dez).disparar, 'não pede em dobro enquanto a rodada pedida pode estar rodando')
  assert.ok(!pedirPorLeitura(seis + 20 * 60e3, seis - 3 * H, 0, seis + 40 * 60e3).disparar, 'na hora da rodada fixa não pede outra')
  const fs = require('fs')
  assert.ok(/pentefino_rodada\/leitura_nova/.test(fs.readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8')) && /pedirPorLeitura\(nova, ultima, pedido/.test(fs.readFileSync(__dirname + '/pente-fino-vigia-rodada.js', 'utf8')), 'toda leitura nova do robô marca a hora e a vigia de hora em hora pede a rodada')
  assert.ok(!/passa de novo amanhã/.test(fs.readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')) && /revê a cada 2 horas enquanto o computador do robô estiver ligado/.test(fs.readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')), 'a página não diz mais "passa de novo amanhã às 6h"')
})

teste('pente-fino: robô de filtro acha luxo, fora da função, tipo de gasto que disparou, dispensa repetida e ata de muitos (dono 22/12: "Pode montar")', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const { filtrar } = require('./pente-fino-filtro')
  const tipos = {}
  for (const m of ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05']) tipos[m] = [
    ['SECRETARIA DA FAZENDA', 'MATERIAL DE CONSUMO', 'BRINQUEDOS E INFLAVEIS', 9000],
    ['GABINETE DO GOVERNADOR', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS  BEBIDAS ALCOOLICAS', 8000],
    ['SECRETARIA DA SAUDE', 'OUTROS SERVICOS DE TERCEIROS  PESSOA JURIDICA', 'LOCACAO DE VEICULOS', m === '2026-03' ? 2000000 : 200000],
    ['SECRETARIA DE EDUCACAO', 'MATERIAL DE CONSUMO', 'BRINQUEDOS E INFLAVEIS', 9000],
    ['ALAGOAS PREVIDENCIA', 'APOSENTADORIAS', 'APOSENTADORIAS E REFORMAS', m === '2026-01' ? 9e7 : 1e7],
  ]
  const diretas = [1, 2, 3].map((k) => ({ ano: '2026', tipo: 'DISPENSA', numero: 'P' + k, objeto: 'AQUISICAO DE AGUA MINERAL PARA O GABINETE DO SECRETARIO', orgao__descricao_orgao: 'SECRETARIA X' }))
    .concat([1, 2, 3].map((k) => ({ ano: '2026', tipo: 'DISPENSA', numero: 'R' + k, objeto: 'REFERENTE AO PAGAMENTO DA NOTA FISCAL DO MES', orgao__descricao_orgao: 'SECRETARIA Y' })))
    .concat([{ ano: '2026', tipo: 'DISPENSA', numero: 'L1', objeto: 'CONTRATACAO DE SERVICO DE BUFFET COM LAGOSTA PARA EVENTO', orgao__descricao_orgao: 'CASA CIVIL' }, { ano: '2019', tipo: 'DISPENSA', numero: 'V', objeto: 'VINHOS', orgao__descricao_orgao: 'VELHO' }])
  const atas = ['A', 'B', 'C', 'D', 'E'].map((o) => ({ ano: '2026', numero_pregao: '12/2026', objeto: 'MATERIAL DE EXPEDIENTE', orgao__sigla: o }))
  const r = filtrar({ tipos, diretas, atas }, { tipo: 'estado' }, { agora: Date.parse('2026-06-15T12:00:00Z') })
  ok(r.absurdos.some((a) => a.regra === 'funcao' && /FAZENDA/.test(a.orgao)) && !r.absurdos.some((a) => a.regra === 'funcao' && /EDUCACAO/.test(a.orgao)), 'brinquedo na Fazenda é fora da função; na Educação não')
  // dono 22/12 ("não valendo só a palavra"; "Segue assim"): palavra sozinha não vira gasto absurdo
  ok(!r.absurdos.some((a) => a.regra === 'luxo') && !r.absurdos.some((a) => /BEBIDAS ALCOOLICAS|LAGOSTA/.test(a.titulo)), 'bebida alcoólica e lagosta só pela palavra não viram gasto absurdo')
  ok(!r.absurdos.some((a) => /VINHOS/.test(a.titulo)), 'contratação de 2019 não entra (só desde dez/2025)')
  ok(r.curva.length === 1 && r.curva[0].vezes >= 9 && /mar\/2026/.test(r.curva[0].titulo), 'tipo de gasto que disparou num mês vai para o Fora da curva')
  ok(!r.curva.some((a) => /APOSENTADORIAS/.test(a.titulo)), 'aposentadoria, salário e dívida não são compra: não entram no "disparou"')
  ok(!r.mesa.some((a) => /SECRETARIA Y/.test(a.orgao)), 'objeto que só descreve um pagamento não conta como dispensa repetida')
  ok(r.mesa.some((a) => a.regra === 'dispensa_repetida' && a.vezes === 3) && r.mesa.some((a) => a.regra === 'ata_muitos' && a.vezes === 5), 'dispensa repetida e ata de 5 órgãos vão para a Mesa')
  const chaves = [...r.absurdos, ...r.curva, ...r.mesa].map((a) => `${a.regra}|${a.orgao}|${a.titulo}`)
  ok(new Set(chaves).size === chaves.length, 'nada se repete')
  const e = require('./pente-fino-entrada')
  ok(e.somarTipos([['A', 'E', 'S', '1.000,50'], ['A', 'E', 'S', '10,00'], ['', 'E', 'S', '5,00']]).length === 1 && e.somarTipos([['A', 'E', 'S', '1.000,50'], ['A', 'E', 'S', '10,00']])[0][3] === 1010.5, 'a entrada soma os tipos de despesa do mês')
  const ent = require('fs').readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8'), ps = require('fs').readFileSync(__dirname + '/../robo-computador/robo-portal-al.ps1', 'utf8')
  ok(/b\.acao === 'tipos'/.test(ent) && /b\.acao === 'diretas' \|\| b\.acao === 'atas'/.test(ent) && /acao = 'tipos'/.test(ps) && /json-contratacoes-diretas/.test(ps) && /json-utilizacoes-arp/.test(ps) && !/-Method (Post|Put|Delete)[^\n]*\$portal/.test(ps), 'o robô do computador lê os tipos, as diretas e as atas e só escreve na entrada do Nosso Time')
  ok(/Aceita 'itens'/.test(ps) && /acao = 'itens'/.test(ps) && /acao = 'estado'/.test(ps) && /visualizar=orgao_descricao&visualizar=nome_favorecido&visualizar=descricao_natureza6&visualizar=descricao_natureza/.test(ps) && /data_registro_dti_=\$d&data_registro_dtf_=\$d/.test(ps) && /\$LIMITE \/ 2 -and \$v -lt \$LIMITE/.test(ps) && /\$LIMITE = 65492\.11/.test(ps) && /if \(\$nLinhas -eq 0\)/.test(ps), 'robô do computador lê dia a dia com órgão, empresa e tipo juntos (dias, maior dia e dias perto do limite da dispensa) e não manda mês vazio por cima do guardado')
  const pf = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/gastos: null, filtro, curva, sem_regra: null, recorte: area/.test(pf) && /return \{ \.\.\.resto, itens,/.test(pf), 'secretário recebe só os casos da pasta dele (dono 23/12) e não vê o balanço nem a lista sem regra do governo inteiro')
})

teste('pente-fino: contratos do Estado com os nomes de campo do portal de hoje (amostra pelo Chrome do dono, 22/12)', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal')
  // linha real do portal em 22/12 (json-despesa-contratos), com tipo_favorecido "PJ" antes do nome
  const linha = { prazo_contratual: ' DIAS', data_celebracao: '10/02/2026', objeto: '2 SERVIÇOS DE APOIO ADMINISTRATIVO E LIMPEZA E CONSERVAÇÃO', val_total: '335.198,10', tipo_favorecido: 'PJ', data_conclusao: '', ano_exercicio: 2026, hasFile: true, cpf_cnp_favorecido: '07638154000152', data_inicio_vigencia: '10/02/2026', descricao_ug: 'FUNDO ESTADUAL DE DEFESA DO CONSUMIDOR', contrato: '18003407', ug: '540547', nome_favorecido: 'RELUZIR SERVICOS TERCEIRIZADOS LTDA', numero_processo: '540573-287/2018', data_fim_vigencia: '09/02/2027' }
  const antigo = { ...linha, contrato: '1', data_celebracao: '01/01/2019', data_inicio_vigencia: '01/01/2019', data_fim_vigencia: '31/12/2020' }
  const resp = (corpo, status = 200) => ({ ok: status < 400, status, json: async () => corpo, text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) })
  const pedidos = []
  const buscar = async (url) => {
    pedidos.push(url)
    if (url.endsWith('/despesa/despesas-por-contratos/')) return resp('<script>fetch("/despesa/json-despesa-contratos/")</script>')
    if (url.endsWith('/despesa/consulta-avancada/')) return resp('<input name="visualizar" value="orgao_descricao"><input name="visualizar" value="nome_favorecido"><input name="valor" value="pago">')
    if (/despesas-por-(favorecido|credor)/.test(url)) return resp('', 404)
    if (url.includes('json-despesa-avancada-filtro')) {
      if (new URL(url).searchParams.getAll('visualizar').includes('credor_descricao')) return resp('erro', 500)
      return resp({ total: 1, rows: Number(new URL(url).searchParams.get('offset')) ? [] : [{ codigo_favorecido: '07638154000152', nome_favorecido: 'RELUZIR SERVICOS TERCEIRIZADOS LTDA', orgao_descricao: 'SECRETARIA DE ESTADO DA SAUDE', valor_pago: '816.310,98' }] })
    }
    if (url.includes('json-despesa-contratos')) return url.includes('?limit') ? resp({ total: 2, rows: new URL(url).searchParams.get('offset') === '0' ? [linha, antigo] : [] }) : resp('erro', 500)
    throw new Error('endereço inesperado ' + url)
  }
  const c = pt.contratoAL ? pt.contratoAL(linha) : null
  const r = await pt.coletarPortal({ tipo: 'estado', codigo: '27', uf: 'AL', nome: 'Alagoas' }, { buscar, agora: Date.parse('2026-12-21T12:00:00Z'), credorGuardado: 'credor_descricao', esperas: [0] })
  ok(r.ok && r.campo_credor === 'nome_favorecido', 'usa o campo do credor que a página mostra hoje (nome_favorecido), não o guardado de antes')
  const pago = Object.values(r.pagos)[0].linhas[0]
  ok(pago && pago.valor === 816310.98, 'o valor pago vem de valor_pago')
  const k = r.contratos[0]
  ok(r.contratos.length === 1 && k.valor === 335198.1 && k.orgao === 'FUNDO ESTADUAL DE DEFESA DO CONSUMIDOR' && /^RELUZIR/.test(k.credor) && /CNPJ 07638154000152/.test(k.credor) && k.numero === '18003407', 'contrato: valor, órgão, empresa com CNPJ e número certos (antes vinha valor zero e credor "PJ")')
  ok(k.assinado === '2026-02-10' && k.fim === '2027-02-09' && k.fiscal_desconhecido, 'datas em aaaa-mm-dd; sem campo de fiscal no portal, não acusa "sem fiscal"')
  ok(r.antigos.length === 1 && !r.campos_mudaram, 'contrato que acabou antes de dez/2025 fica só para conferir pagamentos')
  ok(pedidos.filter((u) => u.includes('json-despesa-contratos')).every((u) => !/ano=|data_registro/.test(u)), 'contratos: lê sem filtro primeiro (com filtro o portal dá erro 500)')
  // trava: se o portal mudar os nomes de novo, a rodada avisa
  const mudou = await pt.coletarPortal({ tipo: 'estado', codigo: '27', uf: 'AL', nome: 'Alagoas' }, { buscar: async (u, op) => u.includes('json-despesa-contratos') && u.includes('?limit') ? resp({ total: 12, rows: new URL(u).searchParams.get('offset') === '0' ? Array.from({ length: 12 }, (_, i) => ({ contrato: String(i), nome_favorecido: 'X LTDA', outro_valor: '1,00', outro_orgao: 'Y' })) : [] }) : buscar(u, op), agora: Date.parse('2026-12-21T12:00:00Z'), esperas: [0] })
  ok(/12 de 12 contratos sem valor/.test(mudou.campos_mudaram || ''), 'contratos sem valor ou sem órgão viram aviso de campos mudados')
  const { problemasDaRodada } = require('./pente-fino-conferir')
  ok(problemasDaRodada({ al: { lugar: { nome: 'Alagoas' }, portal: { ...pt.vigia({ ...mudou, tentado_em: 5 }, null) } } }, 1).some((p) => /mudou o nome dos campos/.test(p.titulo)), 'e o dono é avisado no WhatsApp na hora')
})

teste('pente-fino: entrada protegida do robô do computador do dono (dono 22/12: "Usa meu Chrome", "Pode montar")', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const e = require('./pente-fino-entrada')
  const crypto = require('crypto')
  // banco de mentira
  const dados = {}
  const pega = (p) => p.split('/').reduce((o, k) => (o == null ? undefined : o[k]), dados)
  const poe = (p, v) => { const ks = p.split('/'); let o = dados; for (const k of ks.slice(0, -1)) o = o[k] = o[k] || {}; if (v == null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)) }
  const db = { ref: (p) => ({ get: async () => ({ val: () => pega(p) ?? null }), set: async (v) => poe(p, v), remove: async () => poe(p, null) }) }
  ok(!e.chaveConfere('chave-errada-de-teste-123456') && !e.chaveConfere(''), 'chave errada não entra')
  ok(!/[A-Za-z0-9_-]{43}/.test(require('fs').readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8').replace(/[0-9a-f]{64}/g, '')), 'a chave do robô não fica no código (só o resumo dela)')
  const r401 = await e.entrada(db, 'chave-errada-de-teste-123456', { inst: e.INST, acao: 'meses' })
  ok(r401.status === 401, 'sem a chave certa, nada é lido nem gravado')
  // com a chave certa (o teste troca o resumo por um conhecido)
  const chave = 'chave-de-teste-' + 'x'.repeat(30)
  const orig = e.chaveConfere
  const mod = { ...e }
  const ent = async (b) => { const fs = require('fs'); const src = fs.readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8').replace(/RESUMO_CHAVE = '[0-9a-f]{0,64}'/, `RESUMO_CHAVE = '${crypto.createHash('sha256').update(chave).digest('hex')}'`); const m = { exports: {} }; new Function('require', 'module', 'exports', '__dirname', src)(require, m, m.exports, __dirname); return m.exports.entrada(db, chave, b, Date.parse('2026-12-22T12:00:00Z')) }
  ok((await ent({ inst: 'prefeitura-maceio', acao: 'meses' })).status === 400, 'só o cliente do Estado')
  const m1 = await ent({ inst: e.INST, acao: 'meses' })
  ok(m1.status === 200 && m1.corpo.meses.length === 13 && m1.corpo.meses[0] === '2026-12' && m1.corpo.meses.includes('2025-12'), 'na primeira vez pede os 13 meses desde dez/2025')
  const p = await ent({ inst: e.INST, acao: 'pagos', mes: '2026-10', linhas: [{ nome_favorecido: 'X LTDA', orgao_descricao: 'SAUDE', valor_pago: '1.000,50' }, { nome_favorecido: 'X LTDA', orgao_descricao: 'SAUDE', valor_pago: '2.000,00' }, { nome_favorecido: 'FOLHA', orgao_descricao: 'SAUDE', valor_pago: '0,00' }] })
  ok(dados.pentefino_rodada && dados.pentefino_rodada.leitura_nova === Date.parse('2026-12-22T12:00:00Z'), 'leitura gravada marca a hora da leitura nova (para o filtro rodar de novo)')
  ok(p.corpo.linhas === 1 && dados.pentefino_cache[e.INST].portal_pagos['2026-10'].linhas[0].valor === 3000.5 && dados.pentefino_cache[e.INST].portal_pagos['2026-10'].linhas[0].n === 2, 'pagamentos do mês somados por empresa e órgão, como a coleta de São Paulo grava')
  const m2 = await ent({ inst: e.INST, acao: 'meses' })
  ok(m2.corpo.meses.includes('2026-10') && m2.corpo.meses.includes('2026-12') && m2.corpo.meses.includes('2026-11'), 'mês lido há menos de 60 dias do fim dele é lido de novo (o Estado lança pagamentos com atraso: out e nov vieram pela metade em 22/12)')
  await ent({ inst: e.INST, acao: 'pagos', mes: '2026-09', linhas: [{ nome_favorecido: 'X LTDA', orgao_descricao: 'SAUDE', valor_pago: '10,00' }] })
  const m3 = await ent({ inst: e.INST, acao: 'meses' })
  ok(!m3.corpo.meses.includes('2026-09') && m3.corpo.meses.includes('2026-08'), 'mês lido mais de 60 dias depois do fim fica guardado; o que falta continua sendo pedido')
  ok((await ent({ inst: e.INST, acao: 'pagos', mes: '../x', linhas: [] })).status === 400, 'mês inválido não grava')
  const linha = { contrato: '18003407', nome_favorecido: 'RELUZIR SERVICOS TERCEIRIZADOS LTDA', cpf_cnp_favorecido: '07638154000152', val_total: '335.198,10', descricao_ug: 'FUNDO ESTADUAL DE DEFESA DO CONSUMIDOR', data_celebracao: '10/02/2026', data_fim_vigencia: '09/02/2027', objeto: 'LIMPEZA' }
  await ent({ inst: e.INST, acao: 'contratos', parte: 0, linhas: [linha, linha] })
  await ent({ inst: e.INST, acao: 'contratos', parte: 1, linhas: [linha] })
  await ent({ inst: e.INST, acao: 'contratos', parte: 2, linhas: [linha] })
  await ent({ inst: e.INST, acao: 'contratos', parte: 1, ultima: true, linhas: [{ ...linha, contrato: '9' }] })
  const pc = await e.leituraDoComputador(db, e.INST)
  ok(pc && pc.todos.length === 3 && pc.todos[0].valor === 335198.1 && pc.todos[0].orgao === 'FUNDO ESTADUAL DE DEFESA DO CONSUMIDOR', 'contratos lidos com valor e órgão; partes velhas depois da última são apagadas')
  ok(await e.leituraDoComputador(db, 'prefeitura-maceio') === null, 'a leitura do computador vale só para o Estado')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/req\.get\('X-Robo-Chave'\)/.test(src) && src.indexOf("req.get('X-Robo-Chave')") < src.indexOf('verifyIdToken'), 'a função penteFino aceita o robô pela chave, antes de pedir login e senha do app')
  ok(/leituraDoComputador\(db, inst\)/.test(src) && /pt && !pt\.ok/.test(src), 'quando São Paulo não abre o portal, a rodada usa a leitura do computador do dono')
  const ps = require('fs').readFileSync(__dirname + '/../robo-computador/robo-portal-al.ps1', 'utf8')
  ok(/X-Robo-Chave/.test(ps) && /chave\.txt/.test(ps) && !/[A-Za-z0-9_-]{43}/.test(ps.replace(/https?:\/\/\S+/g, '').replace(/\$CHAVE_PUBLICA = '<RSAKeyValue>[^']*'/, '')), 'o robô do computador lê a chave do arquivo dele, nunca do código')
  ok(/json-despesa-contratos\/\?limit=500/.test(ps) && /nome_favorecido/.test(ps) && /valor_pago/.test(ps), 'o robô usa os campos do portal de hoje')
  const bat = require('fs').readFileSync(__dirname + '/../robo-computador/instalar.bat', 'utf8')
  ok(/Programs\\Startup/.test(bat) && !/schtasks \/Create/.test(bat) && /RandomNumberGenerator/.test(bat) && /Get-FileHash -Algorithm SHA256/.test(bat), 'sem horário (dono 22/12): o robô roda quando o Windows abre, sem Agendador e sem administrador; a chave nasce no computador do dono')
  // dono 22/12: "enquanto meu computador estiver ligado ele pode ficar rodando e revisando" e "já ver qual foi a última data coletada"
  ok(/-AoLigar/.test(bat) && /ultima-leitura\.txt/.test(ps) && /while \(\$true\)/.test(ps) && /INTERVALO_HORAS \* 3600/.test(ps) && /Mutex/.test(ps) && /acao = 'meses'/.test(ps), 'ao ligar, lê o que falta desde a última leitura e depois revisa de tempos em tempos enquanto o computador está ligado (uma leitura por vez)')
  ok(/robo-portal-al\.ps1"\r?\n/.test(bat) && /type "%PASTA%\\robo-portal-al\.log"/.test(bat), 'a instalação já faz a primeira leitura e mostra o resultado')
  ok(!e.chaveConfere('qualquer-chave-de-teste-123456789'), 'chave qualquer não entra, só a do computador do dono')
  const { problemasDaRodada } = require('./pente-fino-conferir')
  ok(problemasDaRodada({ al: { lugar: { nome: 'Alagoas' }, portal: { ok: true, tentado_em: 100 * 3600e3, meses_pagos: 13, por_computador_em: 50 * 3600e3 } } }, 0).some((x) => /computador não mandou/.test(x.titulo)), 'se o computador não mandar leitura por mais de um dia, avisa no WhatsApp')
})

teste('pente-fino do Estado: contrato sem data não puxa punição antiga nem entra como de agora (22/12: 1.790 alertas)', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal')
  ok(pt.antigoAL({ ano: '2018', fim: '', ini: '', assinado: '' }) && !pt.antigoAL({ ano: '2026', fim: '', ini: '', assinado: '' }) && !pt.antigoAL({ ano: '2018', fim: '2027-01-01' }), 'sem data nenhuma e de antes de 2025 = antigo; com vigência até depois de dez/2025 continua valendo')
  const pf = require('./pente-fino')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const compras = [{ id: 'portal-1', origem: 'portal', sec: 'x', sec_nome: 'X', objeto: 'LIMPEZA', mod: 0, modalidade: 'Contrato nº 1/2026', amparo: '', estimado: 1e5, homologado: 1e5, dia: '', srp: false, fornecedor: 'EMPRESA X LTDA', vigencia: ['', ''], extra: [] }]
  const venc = { 'portal-1': { itens: [], res: [{ cnpj: '11222333000144', nome: 'EMPRESA X LTDA', valor: 1e5 }] } }
  const sancoes = { 11222333000144: [{ tipo: 'Suspensão', quem: 'Outro órgão', ini: '01/01/2019', fim: '01/01/2020' }] }
  const itens = pf.analisar(compras, venc, sancoes, lugar, { agora: Date.parse('2026-12-22') })
  ok(!itens[0].flags.some((f) => /punida/i.test(f.nome)), 'punição que acabou em 2020 não vira alerta num contrato sem data')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/alertas de \$\{lugar\.nome\} por tipo/.test(src), 'o registro da rodada conta os alertas por tipo (para achar ruído)')
})

teste('pente-fino: Diário do TCE-AL com decisões sobre o cliente (dono 22/12: "Só o 1")', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const t = require('./pente-fino-tce')
  const est = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const mcz = { tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }
  const texto = `Maceió, 10 de dezembro de 2026
ACÓRDÃO: ACOPLE-CARAB-130/2026
Processo: TC/34.015829/2026
Assunto: Representação
Interessado: Empresa Alfa LTDA.
Jurisdicionado: Agência de Modernização da Gestão de Processos - AMGESP
REPRESENTAÇÃO COM PEDIDO DE MEDIDA CAUTELAR. Pregão Eletrônico nº 90.207/2026, valor estimado R$ 84.117.812,70. Decide DEFERIR a medida cautelar e determinar a SUSPENSÃO do certame.
PROCESSO: N.º TC-11165/2026
UNIDADE: PREFEITURA MUNICIPAL DE MACEIÓ
ASSUNTO: PRESTAÇÃO DE CONTAS DE GESTÃO.
Julgar IRREGULARES as contas e aplicar multa ao gestor.
PROCESSO: N.º TC-2000/2026
UNIDADE: PREFEITURA MUNICIPAL DE PENEDO
ASSUNTO: DENÚNCIA sobre licitação.
PROCESSO: N.º TC-3000/2026
UNIDADE: SECRETARIA DE ESTADO DA SAÚDE
ASSUNTO: Aposentadoria. Registro do ato.`
  const e1 = t.lerEdicaoTce(texto, est)
  ok(e1.length === 1 && e1[0].nome === 'TCE suspendeu ou mandou parar' && e1[0].valor === 84117812.7 && /AMGESP/.test(e1[0].jurisdicionado), 'Estado: cautelar que suspende pregão da AMGESP entra como grave, com valor')
  const e2 = t.lerEdicaoTce(texto, mcz)
  ok(e2.length === 1 && e2[0].nome === 'TCE julgou irregular', 'Maceió: contas irregulares da Prefeitura entram; Penedo e aposentadoria ficam de fora')
  ok(!t.doCliente('PREFEITURA MUNICIPAL DE PENEDO', est) && t.doCliente('SECRETARIA DE ESTADO DA SAÚDE', est) && !t.doCliente('SECRETARIA DE ESTADO DA SAÚDE', mcz), 'cada cliente só vê o que é dele')
  // dono 23/12 ("Irregular com zero?"): aposentadoria e reserva com a palavra "irregular" no texto não é "julgou irregular"
  const caso = (assunto, corpo) => t.lerEdicaoTce(`PROCESSO: N.º TC-4000/2026\nUNIDADE: POLÍCIA MILITAR DO ESTADO DE ALAGOAS / ALAGOAS PREVIDÊNCIA\nASSUNTO: ${assunto}\n${corpo}`, est).map((d) => d.nome)
  const RES = 'APOSENTADORIA/RESERVAS/PENSÕES - TRANSFERÊNCIA PARA RESERVA'
  ok(!caso(RES, 'Ordenar o registro do ato. A constatação posterior de irregularidade permite rever a decisão. Contas julgadas irregulares sujeitam o gestor a multa.').length, 'reserva registrada não entra')
  assert.deepStrictEqual(caso(RES, 'Decide NEGAR o registro do ato de transferência.'), ['TCE negou o registro'])
  for (const x of ['Não foram encontradas irregularidades na prestação.', 'O Tribunal não julgou irregulares as contas.', 'Eventual ato irregular será apurado.',
    // frases de verdade da edição 10290 (acórdão da AMGESP e representações)
    'A inabilitação da licitante em razão do descumprimento das cláusulas editalícias não pode ser considerada irregular', 'até que sejam corrigidas as irregularidades apontadas', 'supostas irregularidades/ilegalidades no edital do Pregão Eletrônico nº 12/2025']) ok(!caso('Prestação de contas', x).length, x)
  for (const x of ['ACORDAM em julgar IRREGULARES as contas.', 'Contas julgadas irregulares, com débito.', 'Decide considerar irregulares as contas do exercício.']) assert.deepStrictEqual(caso('Prestação de contas', x), ['TCE julgou irregular'], x)
  const resp = (ok2, corpo) => ({ ok: ok2, status: ok2 ? 200 : 404, headers: { get: () => 'application/pdf' }, body: { cancel: async () => {} }, arrayBuffer: async () => new ArrayBuffer(1) })
  const buscar = async (url) => { const id = Number(url.split('/').pop()); return resp(id >= 10290 && id <= 10295) }
  const r = await t.coletarTce(est, { buscar, baixar: async (id) => ({ id }), _texto: (b) => b.id === 10290 ? 'Maceió, 06 de novembro de 2025' : texto, pausa: 0 })
  ok(r.ok && r.decisoes.length === 5 && r.decisoes.every((d) => d.link.endsWith(`/viewPdf/${d.edicao}`)), 'lê da edição mais nova até dez/2025 e cada decisão abre a edição na fonte')
  const velho = { mais_nova: 10295, mais_velha: 10291, edicoes: Object.fromEntries([1, 2, 3, 4, 5].map((k) => [10290 + k, { dia: '2026-12-10', decisoes: [{ processo: 'TC-1', nome: 'TCE julgou irregular', nivel: 'grave', valor: 0 }] }])) }
  const semTempo = await t.coletarTce(est, { buscar, cache: velho, ate: 0, pausa: 0 })
  ok(semTempo.ok && semTempo.decisoes.length === 0, 'o "irregular" da regra antiga some antes mesmo de a edição ser relida')
  const relido = await t.coletarTce(est, { buscar, cache: velho, baixar: async (id) => ({ id }), _texto: () => texto, pausa: 0 })
  ok(relido.lidas_agora === 5 && relido.decisoes.length === 5 && relido.decisoes.every((d) => d.nome === 'TCE suspendeu ou mandou parar'), 'edição da regra antiga é lida de novo')
  const fora = await t.coletarTce(est, { buscar: async () => { throw new Error('ECONNRESET') }, pausa: 0 })
  ok(!fora.ok && /não abriu/.test(fora.erro), 'se o site do TCE recusar a coleta, vira aviso no vigia e nada é contornado')
  const { secretariaDe } = require('./pncp')
  const its = t.comprasDoTce(r, secretariaDe)
  ok(its.length === 5 && its.every((i) => i.origem === 'tce' && i.extra[0].nivel === 'grave'), 'decisões viram itens da Mesa com etiqueta TCE-AL')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/tce\.coletarTce\(lugar/.test(src) && /Date\.now\(\) \+ 5 \* 60e3/.test(src) && /\.\.\.doTce\]/.test(src), 'a rodada lê o TCE com até 5 minutos e põe as decisões na Mesa')
  const tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  ok(/i\.origem === 'tce' && <span className="pf-chip n">TCE-AL<\/span>/.test(tela) && /d\.tce\.nome/.test(tela), 'a tela mostra a etiqueta TCE-AL e o vigia do TCE')
})

teste('pente-fino: show pequeno da Secretaria de Cultura não vira alerta de festa (22/12: 1.559 alertas no Estado)', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const k = (objeto, orgao, valor) => ({ cod: objeto.slice(0, 8) + valor, numero: '1/2026', ano: '2026', credor: 'X LTDA', objeto, ini: '', fim: '', assinado: '2026-05-01', valor, orgao, fiscal: '', fiscal_desconhecido: true })
  const { compras } = pt.comprasDoPortal({ ok: true, link: 'x', contratos: [k('contratacao da banda artistas do sertao para apresentacao musical', 'SECRETARIA DE ESTADO DA CULTURA', 30000), k('show de carnaval', 'SECRETARIA DE ESTADO DA CULTURA', 900000), k('servico de buffet', 'SECRETARIA DE ESTADO DA SAUDE', 20000)], antigos: [], pagos: {} }, lugar, {})
  const festa = (i) => compras[i].extra.some((f) => f.nome === 'Festa, evento ou buffet')
  ok(!festa(0), 'banda de R$ 30 mil da Cultura: é o trabalho dela, não vira alerta')
  ok(festa(1), 'show de R$ 900 mil da Cultura passa do limite de dispensa: vira alerta')
  ok(festa(2), 'buffet da Saúde vira alerta mesmo pequeno')
})

teste('gasto do Estado (dono 21/12): consulta mês a mês, porque o ano inteiro de uma vez derrubava a coleta', async () => {
  const m = require('./despesa-estado')
  const pedidos = []
  const buscar = async (url) => { pedidos.push(new URL(url)); return { ok: true, json: async () => ({ rows: [{ orgao_descricao: '21000 - SECRETARIA DE ESTADO DA SAÚDE', empenhado: 10, liquidado: 5, pago: 2 }] }) } }
  const rows = await m.consultarPorMes(new Date(2026, 0, 1), new Date(2026, 2, 20), ['orgao_descricao'], buscar)
  assert.strictEqual(pedidos.length, 3, 'janeiro a março: 3 pedidos, um por mês')
  assert.ok(pedidos.every((u) => Number(u.searchParams.get('limit')) <= 1000), 'no máximo 1.000 linhas por pedido')
  assert.strictEqual(pedidos[2].searchParams.get('data_registro_dtf_'), '20/03/2026', 'o último mês para no dia pedido')
  assert.strictEqual(m.lerOrgaos(rows).total.pago, 6, 'soma os meses')
})

teste('gasto do Estado (trava 23/12): portal que corta conexão não derruba a fonte; troca http/https e espera, e o erro diz o motivo', async () => {
  const m = require('./despesa-estado')
  const pedidos = []
  let n = 0
  const buscar = async (url) => { pedidos.push(new URL(url).protocol); if (++n <= 3) { const e = new Error('fetch failed'); e.cause = { code: 'ECONNRESET' }; throw e }
    return { ok: true, json: async () => ({ rows: [{ orgao_descricao: 'SECRETARIA DE ESTADO DA SAÚDE', empenhado: 10, liquidado: 5, pago: 2 }] }) } }
  const rows = await m.consultarPorMes(new Date(2026, 0, 1), new Date(2026, 0, 20), ['orgao_descricao'], buscar, [0, 0, 0, 0, 0, 0, 0])
  assert.strictEqual(m.lerOrgaos(rows).total.pago, 2, '3 conexões cortadas e a 4ª tentativa lê')
  assert.ok(pedidos.includes('http:') && pedidos.includes('https:'), 'tenta http e https')
  const sempre = async () => { const e = new Error('fetch failed'); e.cause = { code: 'UND_ERR_CONNECT_TIMEOUT' }; throw e }
  await assert.rejects(m.consultarPorMes(new Date(2026, 0, 1), new Date(2026, 0, 20), ['orgao_descricao'], sempre, [0, 0, 0, 0, 0, 0, 0]), /8 tentativas \(.*UND_ERR_CONNECT_TIMEOUT/, 'erro com o motivo real, sem "só abre do Brasil"')
})

teste('gasto do Estado (dono 23/12): a coleta não vai mais ao portal; a página usa o pago por órgão que o computador do dono manda', async () => {
  const m = require('./despesa-estado')
  const meses = {
    '2026-01': { em: 1, linhas: [['21000 - SECRETARIA DE ESTADO DA SAÚDE', 'VENCIMENTOS E VANTAGENS FIXAS - PESSOAL CIVIL', 'SALARIO', '100,00'], ['21000 - SECRETARIA DE ESTADO DA SAÚDE', 'MATERIAL DE CONSUMO', 'REMEDIO', 50], ['SECRETARIA DE ESTADO DA EDUCAÇÃO', 'OBRIGAÇÕES PATRONAIS', 'INSS', 10]] },
    '2026-02': { em: 2, linhas: [['SECRETARIA DE ESTADO DA SAÚDE', 'OUTROS SERVIÇOS DE TERCEIROS - PESSOA FÍSICA', 'X', 40]] },
    '2025-01': { em: 0, linhas: [['SECRETARIA DE ESTADO DA SAÚDE', 'MATERIAL DE CONSUMO', 'X', 75]] },
  }
  const r = m.doComputador(meses, { nome: 'Alagoas' }, new Date(2026, 1, 20))
  assert.deepStrictEqual([r.total.pago, r.pessoal.pago, r.orgaos[0].nome, r.orgaos[0].pago, r.orgaos[0].pessoal.pago], [200, 110, 'Secretaria de Estado da Saúde', 190, 100], 'soma os meses; pessoa física não é folha')
  assert.strictEqual(r.orgaos[0].variacao, 100, 'variação só com o mês fechado que existe nos dois anos (jan: 150 contra 75)')
  assert.ok(r.so_pago && r.funcoes.length === 0 && !('empenhado' in r && r.empenhado), 'não inventa empenhado nem área')
  const db = { ref: (c) => ({ get: async () => ({ val: () => (/portal_tipos$/.test(c) ? meses : null) }) }) }
  let foiAoPortal = 0
  const portal = async () => { foiAoPortal++; throw new Error('não devia ir ao portal') }
  const x = await m.coletarDespesaEstado({ tipo: 'estado', uf: 'AL', nome: 'Alagoas', codigo: '27' }, { buscar: portal, hoje: new Date(2026, 1, 20), db })
  assert.ok(x.por_computador && x.total.pago === 200, 'a página sai do que o computador do dono mandou')
  assert.strictEqual(foiAoPortal, 0, 'dono 23/12: a coleta não busca mais o gasto por secretaria no portal')
  // 23/12: na coleta ctx.db é uma FUNÇÃO que devolve o banco; a 1ª rodada caiu com "db.ref is not a function"
  const fonte = require('./coleta').FONTES.find((f) => f.id === 'despesa_estado')
  const y = await fonte.coletar({ tipo: 'estado', uf: 'AL', nome: 'Alagoas', codigo: '27' }, { db: () => db })
  assert.ok(y.por_computador, 'a coleta entrega o banco (db()) para a fonte')
})

teste('pente-fino: comparações realistas (dono 22/12: custo de manter, economia, por área, nunca o mesmo trio)', () => {
  const pf = require('./pente-fino')
  const cm = require('./pente-fino-comparar')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }
  const c = (id, o) => ({ id, cnpj: '1', ano: 2026, seq: 1, sec: o.sec || 'x', sec_nome: o.sec_nome || 'Gabinete Civil', area: o.area || null, objeto: o.objeto, mod: o.mod || 6, modalidade: 'Pregão', amparo: '', estimado: 0, homologado: o.v, dia: '2026-06-01', srp: false })
  const it = pf.analisar([
    c('orto', { objeto: 'Pagamentos a NOTNUCLEO DE ORTOPEDIA E TRAUMATOLOGIA LTDA', sec_nome: 'Secretaria de Estado da Saúde', area: 'saude', v: 26823664 }),
    c('merenda', { objeto: 'Fornecimento de gêneros alimentícios para a merenda escolar', sec_nome: 'Secretaria de Estado da Educação', area: 'educacao', v: 9.8e6 }),
    c('show', { objeto: 'Show no São João', mod: 9, v: 132.1e6 }),
    c('limpeza', { objeto: 'Serviço de limpeza e conservação', v: 5e6 }),
    c('sesau', { objeto: 'Pagamentos a EMPRESA X LTDA', sec_nome: 'Secretaria de Estado da Saúde', area: 'saude', v: 3e6 }),
  ], {}, {}, lugar, { agora: Date.parse('2026-12-21T12:00:00Z') })
  const de = (id) => it.find((i) => i.id === id)
  // o caso do dono: ortopedia na Saúde não é "Apoio" nem "mantém a máquina funcionando", e compara primeiro com cirurgia ortopédica
  assert.strictEqual(de('orto').categoria, 'saude_especializada')
  assert.ok(de('orto').necessidade.rotulo !== 'Apoio' && /media e alta complexidade|média e alta complexidade/.test(de('orto').necessidade.texto), 'ortopedia é saúde de média e alta complexidade')
  assert.ok(!/maquina|máquina/i.test(de('orto').impacto) && /fila/.test(de('orto').impacto), 'impacto da ortopedia fala da fila, não da máquina')
  assert.strictEqual(de('orto').daria[0].id, 'cirurgia_orto', 'ortopedia compara primeiro com cirurgias ortopédicas da fila')
  assert.strictEqual(de('sesau').categoria, 'saude', 'pagamento sem nome claro na Saúde é saúde, não apoio')
  // nenhum texto de nenhum tipo diz "mantém a máquina funcionando" nem fala em IA
  for (const [k, t] of Object.entries(cm.TEXTOS)) assert.ok(!/mantém a máquina|\bIA\b|intelig[eê]ncia artificial/i.test(t.rotulo + t.texto + t.impacto), `texto de ${k} sem frase pronta nem IA`)
  // todo tipo tem texto, grupo e lista
  assert.deepStrictEqual(Object.keys(cm.TEXTOS).sort(), Object.keys(cm.CLASSE).sort())
  assert.deepStrictEqual(Object.keys(cm.ORDEM).sort(), Object.keys(cm.CLASSE).sort())
  // régua: toda comparação tem fonte; média marcada "aproximado"; nada que cria gasto fixo sem o custo de manter e o período
  for (const r of cm.REGUA) {
    assert.ok(r.fonte && r.fonte.length > 20 && r.nota, `${r.id} tem fonte e conta`)
    if (r.aprox) assert.ok(/aproximado/.test(r.fonte), `${r.id} aproximado está escrito na fonte`)
    if (/ambul[aâ]nc|viatura/i.test(r.nome)) assert.ok(/1 ano/.test(r.nome) && /por m[eê]s/.test(r.nota) && /manter/.test(r.nota) && r.valor > 289e3 * 1.5, `${r.id}: ambulância só com 1 ano de equipe, combustível e manutenção`)
    if (/\bUBS\b|escola|creche/i.test(r.nome)) assert.ok(/já existe/.test(r.nome), `${r.id}: UBS, escola ou creche só reformando o que já existe (obra nova vira gasto fixo)`)
    if (/professor|equipe|m[eé]dico/i.test(r.nome)) assert.ok(/1 ano/.test(r.nome) && /todo ano|1 ano|1º ano/.test(r.nota), `${r.id}: pessoal só com o período escrito`)
  }
  assert.ok(!cm.REGUA.some((r) => r.id === 'ubs' || r.id === 'creche' || r.id === 'ambulancia'), 'UBS e creche novas e ambulância sem custeio saíram da régua')
  // nunca o mesmo trio para tudo: cada tipo, com o mesmo valor, monta a sua lista
  const listas = new Set(Object.keys(cm.ORDEM).map((k) => cm.comparar(26.8e6, k, { lugar }).map((e) => e.id).join(',')))
  assert.ok(listas.size >= 6, `tipos diferentes dão listas diferentes (${listas.size})`)
  assert.notDeepStrictEqual(de('orto').daria.map((e) => e.id), de('show').daria.map((e) => e.id))
  assert.notDeepStrictEqual(de('merenda').daria.map((e) => e.id), de('limpeza').daria.map((e) => e.id))
  assert.strictEqual(de('merenda').daria[0].id, 'reforma_escola', 'merenda compara primeiro com a própria área (escola)')
  // valor grande não vira número fora da realidade: respeita o teto de cada comparação
  for (const i of it) for (const e of i.daria) { const r = cm.REGUA.find((x) => x.id === e.id); assert.ok(!r.teto || e.id === 'farmacia' || e.n <= r.teto, `${e.id} ${e.n} passa do teto`) }
  const r = pf.resumir(it, lugar)
  assert.ok(r.pode_esperar.daria.length === 3 && r.pode_esperar.daria.every((e) => e.id !== 'ambulancia_ano' || e.n <= 50), 'dinheiro que pode esperar vira usos de uma vez')
  assert.ok(r.pode_esperar.daria.some((e) => e.id === 'farmacia' && /todo o estado/.test(e.nome)), 'farmácia básica em tempo da rede inteira do estado')
  const fn = ler('functions/pente-fino.js')
})

teste('pente-fino: salvar para monitorar e marcar certo ou errado (dono 22/12), por cliente e pela mesma senha da página', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const mk = require('./pente-fino-marcas')
  const pf = require('./pente-fino')
  const ap = require('./apagar')
  // id do caso: o mesmo jeito na tela e no servidor
  ok(mk.idCaso('F:3:Secretaria de Saúde:2026-06') === 'f-3-secretaria-de-saude-2026-06' && mk.ID_RE.test(mk.idCaso('x'.repeat(300))) && mk.idCaso('x'.repeat(300)).length === 120, 'id sem acento, minúsculo, com traço e até 120 letras')
  const tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  const corpo = (t) => (t.match(/\.normalize\('NFD'\)[^\n]*?\.replace\(\/-\+\$\/, ''\)/) || [''])[0]
  ok(corpo(tela) && corpo(tela) === corpo(require('fs').readFileSync(__dirname + '/pente-fino-marcas.js', 'utf8')), 'a tela faz o id do caso igual ao servidor')
  const vis = mk.idsVisiveis({ itens: { a: { id: 'I1' } }, curva: { itens: [{ id: 'c1' }] }, filtro: { curva: [{ id: 't1' }, { orgao: 'Saúde', mes: '2026-06', titulo: 'Diárias' }], absurdos: [{ id: 'a1' }] }, sem_regra: { itens: [{ id: 's1' }] } })
  ok(['i1', 'c1', 't1', 't-saude-2026-06-diarias', 'a1', 's1'].every((k) => vis.has(k)), 'casos de todas as abas contam como visíveis (lista que o banco guardou como objeto também)')
  // banco de mentira: dois clientes, um chefe em cada, um secretário da Saúde no primeiro
  const it = (id, area, valor) => ({ id, area, sec: area, sec_nome: area, objeto: 'Compra ' + id, valor, flags: [{ nome: 'Sem licitação', nivel: 'atencao', texto: 'x' }], origem: 'portal' })
  await ref('pentefino/inst-a').set({ itens: [it('i1', 'saude', 100), it('i2', 'educacao', 200)], resumo: {}, sem_regra: { itens: [{ id: 's1', titulo: 'Maior contrato', orgao: 'Saúde', valor: 9e6, motivo: 'o maior' }] } })
  await ref('pentefino/inst-b').set({ itens: [it('j1', 'saude', 300)], resumo: {} })
  await ref('instituicoes/inst-a/gabinete/u-chefe-a').set(true)
  await ref('instituicoes/inst-b/gabinete/u-chefe-b').set(true)
  await ref('instituicoes/inst-a/orgaos/org-saude/membros/u-sec').set({ ativo: true, tipo: 'secretario', nome: 'Ana Saúde' })
  await ref('instituicoes/inst-a/orgaos/org-saude/config/nome').set('Secretaria de Estado da Saúde')
  await ref('instituicoes/inst-a/orgaos/org-gab/membros/u-chefe-a').set({ ativo: true, tipo: 'prefeito', nome: 'Chefe A' })
  const authAntes = adminFalso.auth, senhaAntes = ap.conferirSenhaDe
  const tokens = { 'tk-a': { uid: 'u-chefe-a', email: 'a@exemplo.test' }, 'tk-b': { uid: 'u-chefe-b', email: 'b@exemplo.test', name: 'Chefe B' }, 'tk-sec': { uid: 'u-sec', email: 's@exemplo.test' }, 'tk-fora': { uid: 'u-fora', email: 'f@exemplo.test' } }
  adminFalso.auth = () => ({ verifyIdToken: async (t) => { if (!tokens[t]) throw new Error('token'); return tokens[t] } })
  ap.conferirSenhaDe = async (_db, _u, pin) => { if (pin !== '123456') throw Object.assign(new Error('Senha errada.'), { codigo: 403 }) }
  const chamar = async (tk, body) => {
    const res = { c: 200, j: null, status(c) { this.c = c; return this }, json(j) { this.j = j; return this }, set() { return this }, send() { return this } }
    await pf.tratar({ method: 'POST', get: (h) => ({ Authorization: 'Bearer ' + tk }[h] || ''), body: { pin: '123456', ...body } }, res)
    return res
  }
  try {
    const salvarI2 = { inst: 'inst-a', org: 'org-gab', acao: 'salvar', id: 'i2', aba: 'mesa', titulo: 'T'.repeat(500), orgao: 'Educação', credor: 'Empresa X', valor: 200 }
    let r = await chamar('tk-a', { ...salvarI2, pin: '000000' })
    ok(r.c === 403 && !dados.pentefino_salvos, 'senha errada: nada é salvo (a mesma senha da página)')
    r = await chamar('tk-fora', salvarI2)
    ok(r.c === 403 && !dados.pentefino_salvos, 'quem não abre o pente-fino do cliente não salva nada nele')
    r = await chamar('tk-b', salvarI2)
    ok(r.c === 403 && !dados.pentefino_salvos, 'chefe de outro cliente não salva no cliente dos outros')
    r = await chamar('tk-a', salvarI2)
    const g = dados.pentefino_salvos['inst-a'].i2
    ok(r.c === 200 && r.j.salvos.i2 && g.titulo.length === 200 && g.valor === 200 && g.por === 'Chefe A' && g.por_uid === 'u-chefe-a' && g.salvo_em > 0 && !r.j.salvos.i2.por_uid, 'chefe salva: guarda título até 200 letras, valor, quem e quando (sem mostrar o código de quem)')
    ok((await chamar('tk-a', { ...salvarI2, valor: '200' })).c === 400, 'valor tem que ser número')
    ok((await chamar('tk-a', { ...salvarI2, aba: 'qualquer' })).c === 400, 'aba fora da lista não entra')
    ok((await chamar('tk-a', { ...salvarI2, id: 'I2/../x' })).c === 400, 'id fora do jeito do servidor não entra')
    ok((await chamar('tk-a', { ...salvarI2, id: 'nao-existe' })).c === 404, 'caso que não está no pente-fino de hoje não é salvo')
    r = await chamar('tk-b', { inst: 'inst-b', org: 'org-x' })
    ok(r.c === 200 && Object.keys(r.j.salvos).length === 0 && r.j.marcas && Object.keys(r.j.marcas).length === 0, 'cada cliente vê só os seus salvos')
    r = await chamar('tk-a', { inst: 'inst-a', org: 'org-gab' })
    ok(r.c === 200 && r.j.salvos.i2 && r.j.itens.length === 2, 'a página do cliente já vem com os salvos dele')
    // secretário: só o que é da pasta
    r = await chamar('tk-sec', { inst: 'inst-a', org: 'org-saude' })
    ok(r.c === 200 && r.j.quem === 'pasta' && !r.j.salvos.i2, 'secretário não vê o salvo de outra pasta')
    ok((await chamar('tk-sec', { ...salvarI2, org: 'org-saude' })).c === 404, 'secretário não salva caso de outra pasta')
    ok((await chamar('tk-sec', { inst: 'inst-a', org: 'org-saude', acao: 'tirar', id: 'i2' })).c === 403 && dados.pentefino_salvos['inst-a'].i2, 'secretário não tira o salvo de outra pasta')
    r = await chamar('tk-sec', { inst: 'inst-a', org: 'org-saude', acao: 'salvar', id: 'i1', aba: 'mesa', titulo: 'Compra i1', orgao: 'Saúde', valor: 100 })
    ok(r.c === 200 && r.j.salvos.i1 && r.j.salvos.i1.por === 'Ana Saúde' && !r.j.salvos.i2, 'secretário salva o que é da pasta dele, com o nome dele')
    // marcar certo ou errado
    r = await chamar('tk-a', { inst: 'inst-a', org: 'org-gab', acao: 'marcar', id: 's1', marca: 'errado', regra: 'sem_regra', aba: 'sem_regra', titulo: 'Maior contrato', palavra: 'p'.repeat(300) })
    const m = dados.pentefino_marcas['inst-a'].s1
    ok(r.c === 200 && m.marca === 'errado' && m.palavra.length === 120 && m.por_uid === 'u-chefe-a' && r.j.marcas.s1, 'chefe marca caso errado (palavra até 120 letras)')
    ok((await chamar('tk-a', { inst: 'inst-a', org: 'org-gab', acao: 'marcar', id: 's1', marca: 'talvez', aba: 'sem_regra' })).c === 400, 'marca só certo ou errado')
    r = await chamar('tk-a', { inst: 'inst-a', org: 'org-gab', acao: 'marcar', id: 's1', marca: null })
    ok(r.c === 200 && !dados.pentefino_marcas['inst-a'].s1 && !r.j.marcas.s1, 'tocar de novo tira a marca')
    ok((await chamar('tk-a', { inst: 'inst-a', org: 'org-gab', acao: 'apagar_tudo', id: 'i1' })).c === 400, 'ação desconhecida não faz nada')
    // limite de salvos por cliente
    const muitos = {}; for (let k = 0; k < mk.LIMITE_SALVOS; k++) muitos['x' + k] = { aba: 'mesa', titulo: 't', valor: 1, salvo_em: 1, por: 'p', por_uid: 'u' }
    await ref('pentefino_salvos/inst-b').set(muitos)
    await ref('instituicoes/inst-b/gabinete/u-chefe-b').set(true)
    ok((await chamar('tk-b', { inst: 'inst-b', org: 'org-x', acao: 'salvar', id: 'j1', aba: 'mesa', titulo: 't', orgao: 'o', valor: 1 })).c === 409, `no máximo ${mk.LIMITE_SALVOS} salvos por cliente`)
    r = await chamar('tk-a', { inst: 'inst-a', org: 'org-gab', acao: 'tirar', id: 'i2' })
    ok(r.c === 200 && !dados.pentefino_salvos['inst-a'].i2 && Object.keys(dados.pentefino_salvos['inst-b']).length === mk.LIMITE_SALVOS, 'tirar mexe só no cliente aberto')
  } finally { adminFalso.auth = authAntes; ap.conferirSenhaDe = senhaAntes; delete dados.pentefino_salvos; delete dados.pentefino_marcas }
  const regras = JSON.parse(ler('firebase/database.rules.json')).rules
  ok(!regras.pentefino_salvos && !regras.pentefino_marcas, 'salvos e marcas ficam fechados no banco (só pela função penteFino)')
})

teste('pente-fino: filtro forte (dono 22/12): objeto do contrato, empresa, quantidade, 4 critérios da curva, 2x e R$ 50 mil, cruzamentos do portal', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const fl = require('./pente-fino-filtro'), cv = require('./pente-fino-curva'), pt = require('./pente-fino-portal'), pfm = require('./pente-fino')
  const lugar = { tipo: 'estado', nome: 'Alagoas', uf: 'AL', codigo: '27' }
  const agora = Date.parse('2026-12-22T12:00:00Z')
  const K = (cod, objeto, orgao, valor, credor = 'FORNECEDORA X LTDA', extra = {}) => ({ cod: String(cod), numero: String(cod), ano: '2026', credor, objeto, ini: '', fim: '', assinado: '2026-03-10', valor, orgao, fiscal: '', fiscal_desconhecido: true, processo: '', ...extra })
  // contratos: luxo e fora da função pelo objeto, preço e quantidade fora do normal
  const pickup = (cod, q, valor) => K(cod, `AQUISICAO DE ${q.toLocaleString('pt-BR')} UNIDADES DE VEICULOS TIPO PICKUP 4X4`, 'SECRETARIA DE ESTADO DA AGRICULTURA', valor, `LOCADORA ${cod} LTDA`)
  const contratos = [
    K(1, 'AQUISICAO DE CESTAS NATALINAS PARA SERVIDORES', 'SECRETARIA DE ESTADO DA FAZENDA', 300000),
    K(2, 'LOCACAO DE HELICOPTERO PARA TRANSPORTE', 'SECRETARIA DE ESTADO DA FAZENDA', 900000),
    K(3, 'LOCACAO DE HELICOPTERO PARA RESGATE', 'POLICIA MILITAR DE ALAGOAS', 900000),
    K(4, 'RELOGIO DE PONTO BIOMETRICO', 'SECRETARIA DE ESTADO DA FAZENDA', 90000),
    K(5, 'VINHOS FINOS', 'SECRETARIA DE ESTADO DA FAZENDA', 90000, 'X LTDA', { assinado: '2025-05-01' }),
    K(6, 'AQUISICAO DE ABADAS PARA O CARNAVAL', 'SECRETARIA DE ESTADO DA FAZENDA', 90000),
    pickup(11, 10, 2.5e6), pickup(12, 10, 2.4e6), pickup(13, 12, 3e6), pickup(14, 8, 2e6), pickup(15, 10, 2.6e6),
    pickup(16, 10, 1.5e7), pickup(17, 1000, 2.5e8),
  ]
  // pagamentos por empresa e subelemento (robô do computador do dono)
  const itens = { '2026-03': [
    ['SECRETARIA DE ESTADO DA SAUDE', 'JOALHERIA OURO FINO LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 80000, 5],
    ['SECRETARIA DE ESTADO DA SAUDE', 'RESTAURANTE SABOR LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 80000, 5],
    ['SECRETARIA DE ESTADO DA SAUDE', 'BUFFET FESTA BOA EVENTOS LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 80000, 5],
    ['SECRETARIA DE ESTADO DA SAUDE', 'GRAFICA ALFA LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 60000, 3],
    ['SECRETARIA DE ESTADO DA SAUDE', 'GRAFICA ALFA LTDA', 'MATERIAL DE CONSUMO', 'COMBUSTIVEIS E LUBRIFICANTES AUTOMOTIVOS', 60000, 3],
    ['SECRETARIA DE ESTADO DA SAUDE', 'GRAFICA ALFA LTDA', 'OUTROS SERVICOS DE TERCEIROS PESSOA JURIDICA', 'SERVICOS DE PROCESSAMENTO DE DADOS', 60000, 3],
    ['SECRETARIA DE ESTADO DA SAUDE', 'JOALHERIA OURO FINO LTDA', 'VENCIMENTOS E VANTAGENS FIXAS', 'VENCIMENTOS', 900000, 1],
  ] }
  // tipo de gasto que disparou: 2 vezes e R$ 50 mil a mais (mar/2026 de 100 mil para 250 mil; abr/2026 só 30 mil a mais)
  const tipos = {}
  for (const m of ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) tipos[m] = [
    ['SECRETARIA DE ESTADO DA SAUDE', 'MATERIAL DE CONSUMO', 'MATERIAL DE EXPEDIENTE', m === '2026-03' ? 250000 : 100000],
    ['SECRETARIA DE ESTADO DA CULTURA', 'MATERIAL DE CONSUMO', 'MATERIAL GRAFICO', m === '2026-04' ? 50000 : 20000],
    ['SECRETARIA DE ESTADO DA EDUCACAO', 'MATERIAL DE CONSUMO', 'GENEROS DE ALIMENTACAO', m === '2025-12' ? 400000 : 100000],
  ]
  const r = fl.filtrar({ tipos, itens, contratos }, lugar, { agora })
  const ab = (re, regra) => r.absurdos.filter((a) => (!regra || a.regra === regra) && re.test(`${a.titulo} ${a.credor || ''}`))
  ok(!ab(/CESTAS NATALINAS/).length && !ab(/./, 'luxo').length, 'cesta natalina só pela palavra não vira gasto absurdo (dono 22/12: "não valendo só a palavra")')
  ok(ab(/HELICOPTERO PARA TRANSPORTE/, 'funcao').length === 1 && !ab(/HELICOPTERO PARA RESGATE/).length, 'helicóptero na Fazenda é fora da função; na Polícia Militar não')
  ok(ab(/ABADAS/).length <= 1 && !ab(/ABADAS/, 'luxo').length, 'abadá na Fazenda: no máximo um cartão, nunca pela palavra sozinha')
  ok(!ab(/RELOGIO DE PONTO/).length && !ab(/VINHOS/).length, 'relógio de ponto não é luxo; contrato de antes de dez/2025 não entra')
  ok(ab(/./, 'preco').length === 1 && ab(/./, 'preco')[0].contrato === '16' && /por unidade/.test(ab(/./, 'preco')[0].detalhe) && ab(/./, 'preco')[0].comparados === 6, 'preço por unidade 5 vezes o normal do mesmo item vira gasto absurdo')
  ok(ab(/./, 'quantidade').length === 1 && ab(/./, 'quantidade')[0].contrato === '17', 'quantidade 10 vezes o normal do mesmo item vira gasto absurdo')
  ok(!ab(/./, 'fornecedor').length, 'empresa pelo nome não vira mais gasto absurdo (dono 22/12: "tá indo mais pelo nome")')
  ok(!ab(/RESTAURANTE|BUFFET/, 'fornecedor').length && !ab(/VENCIMENTOS/).length, 'restaurante e buffet com comida combinam; folha não é compra')
  const emTudo = r.mesa.find((a) => a.regra === 'mesma_empresa')
  ok(emTudo && /GRAFICA ALFA/.test(emTudo.credor) && emTudo.ramos.length === 3 && !ab(/GRAFICA ALFA/).length, 'mesma empresa em 3 ramos sem relação vai para a Mesa, e o fornecedor que não combina dela não se repete nos absurdos')
  ok(r.curva.length === 2 && r.curva.some((c) => /EXPEDIENTE em mar\/2026/.test(c.titulo)) && r.curva.some((c) => c.mes === '2025-12') && !r.curva.some((c) => /GRAFICO/.test(c.titulo)), 'tipo de gasto que disparou: 2 vezes e R$ 50 mil a mais (30 mil a mais não entra)')
  ok(fl.VEZES_CURVA === 2 && fl.MIN_CURVA === 50e3 && cv.VEZES === 2 && cv.MINIMO.estado === 1e6 && cv.MINIMO.municipio === 1e6, 'régua do dono: tipo de gasto 2 vezes e R$ 50 mil; empresa e órgão 2 vezes e R$ 1 milhão (23/12)')
  // cruzamento do calendário: dezembro = corrida de fim de ano; 3 meses antes da eleição = perto da eleição
  const perto = (mes) => { const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7)); if (!pfm.anoDeEleicao(a, 'estado')) return false; const d = pfm.diaEleicao(a).getTime(); return Date.UTC(a, m - 1, 1) <= d && Date.UTC(a, m, 0) >= d - 92 * 864e5 }
  const cal = cv.marcarCalendario([...r.curva, { regra: 'empresa', orgao: 'SAUDE', credor: 'Y LTDA', mes: '2026-08', sinais: [], explica: '' }, { regra: 'empresa', orgao: 'SAUDE', credor: 'Z LTDA', mes: '2026-05', sinais: [] }], perto)
  ok(cal.find((c) => c.mes === '2025-12').regra === 'fim_de_ano' && cal.find((c) => c.mes === '2025-12').nivel === 'atencao' && cal.find((c) => c.mes === '2025-12').criterio === 'tipo_disparou', 'tipo de gasto que disparou em dezembro vira corrida de fim de ano (a data sozinha não deixa grave, 23/12)')
  ok(cal.find((c) => c.credor === 'Y LTDA').regra === 'eleicao' && cal.find((c) => c.credor === 'Z LTDA').regra === 'empresa' && !perto('2027-08'), 'empresa que disparou nos 3 meses antes da eleição vira "perto da eleição"; fora disso continua')
  ok(cv.marcarCalendario([{ regra: 'empresa', orgao: 'A', credor: 'B', mes: '2026-12' }, { regra: 'nova', orgao: 'A', credor: 'B', mes: '2026-12' }]).length === 1, 'um caso só por órgão, mês e empresa')
  // fora da curva da empresa com a régua de 23/12 (2 vezes o normal já com o atraso, e R$ 1 milhão de sobra)
  const pagosC = {}
  for (const m of ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04']) pagosC[m] = { linhas: [{ credor: 'DISPAROU LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: m === '2025-12' ? 2600000 : 1000000, n: 1 }] }
  const fc = cv.foraDaCurva(pagosC, [], lugar, { agora })
  ok(fc.itens.some((i) => i.regra === 'empresa' && i.mes === '2025-12'), 'empresa que recebeu 2,6 vezes o normal num mês dispara')
  ok(cv.marcarCalendario(fc.itens).some((i) => i.regra === 'fim_de_ano' && i.criterio === 'empresa'), 'e em dezembro vira corrida de fim de ano')
  // Mesa: compra picada pelos dias, por contratos, pago por órgão sem contrato, contrato que cresceu, mesma empresa em tudo
  const portal = { ok: true, link: 'https://portal', antigos: [], contratos: [
    ...[1, 2, 3].map((k) => K(`m${k}`, 'AQUISICAO DE GENEROS ALIMENTICIOS PARA A MERENDA ESCOLAR', 'SECRETARIA DE ESTADO DA EDUCACAO', 40000, 'MERENDA BOA LTDA', { processo: '900/2026' })),
    K('e1', 'SERVICOS DE LIMPEZA', 'SECRETARIA DE ESTADO DA EDUCACAO', 2e6, 'CONTRATADA SERVICOS LTDA'),
    K('c1', 'CONSTRUCAO DA ESCOLA', 'SECRETARIA DE ESTADO DA INFRAESTRUTURA', 500000, 'OBRAS BETA LTDA', { processo: '123/2026', assinado: '2026-01-10' }),
    K('c2', 'AMPLIACAO DA ESCOLA', 'SECRETARIA DE ESTADO DA INFRAESTRUTURA', 400000, 'OBRAS BETA LTDA', { processo: '123/2026', assinado: '2026-05-10' }),
    ...[1, 2, 3, 4, 5].map((k) => K(`n${k}`, 'MATERIAL DE ESCRITORIO', 'SECRETARIA DE ESTADO DO TURISMO', 100000, `PAPELARIA ${k} LTDA`)),
    K('n6', 'CONSULTORIA', 'SECRETARIA DE ESTADO DO TURISMO', 900000, 'CONSULTORIA GRANDE LTDA'),
    K('s1', 'SERVICOS GERAIS', 'SECRETARIA DE ESTADO DA SAUDE', 6e6, 'SEM CASO NENHUM LTDA'),
  ], pagos: {
    '2026-03': { linhas: [
      { credor: 'PICADA COMERCIO LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 150000, n: 4, max: 45000, quase: 4 },
      { credor: 'GRANDE NUM DIA LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 150000, n: 4, max: 80000, quase: 3 },
      { credor: 'CONTRATADA SERVICOS LTDA', ug: 'SECRETARIA DE ESTADO DA FAZENDA', valor: 300000, n: 2, max: 150000, quase: 0 },
      { credor: 'CONTRATADA SERVICOS LTDA', ug: 'SECRETARIA DE ESTADO DA EDUCACAO', valor: 900000, n: 2, max: 450000, quase: 0 },
      { credor: 'GRAFICA ALFA LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 180000, n: 9, max: 30000, quase: 0 },
      { credor: 'SEM CASO NENHUM LTDA', ug: 'SECRETARIA DE ESTADO DA SAUDE', valor: 5e6, n: 2, max: 2.5e6, quase: 0 },
    ] },
  } }
  const { compras } = pt.comprasDoPortal(portal, lugar, { filtroMesa: r.mesa.concat([{ id: 'dispensa-repetida-x', regra: 'dispensa_repetida', orgao: 'SECRETARIA X', titulo: 'AQUISICAO DE AGUA', ano: '2026', vezes: 3, numeros: ['1', '2', '3'], detalhe: '3 dispensas.' }]) })
  const flags = (re) => compras.filter((c) => re.test(`${c.objeto} ${c.fornecedor}`)).flatMap((c) => c.extra.map((f) => f.nome))
  const picada = compras.find((c) => /PICADA/.test(c.fornecedor))
  ok(picada && picada.extra.length === 1 && picada.extra[0].nome === 'Possível compra picada' && picada.extra[0].nivel === 'grave' && /4 dias/.test(picada.extra[0].texto) && /75, §1º/.test(picada.extra[0].texto), 'compra picada pelos dias entra na Mesa mesmo abaixo de R$ 1 mi (grave, com a lei)')
  ok(!flags(/GRANDE NUM DIA/).length && !flags(/./).includes('Muitos pagamentos pequenos'), 'um dia acima do limite não é compra picada; com a leitura dia a dia a regra de antes não se repete')
  const cm = compras.filter((c) => /^portal-m/.test(c.id))
  ok(cm.length === 1 && cm[0].homologado === 120000 && cm[0].juntos.join() === 'm2,m3' && cm[0].modalidade === '3 contratos em 2026' && cm[0].extra.some((f) => f.nome === 'Possível compra picada' && f.nivel === 'atencao' && /3 contratos parecidos/.test(f.texto) && /mesmo processo/.test(f.texto)), 'três contratos do mesmo objeto, órgão e empresa: UM caso com a soma; mesmo processo fica de olho')
  // dono 23/12 ("pode apertar"): grave só com 3 contratos ou mais, o dobro do limite e processos diferentes
  const pic = (n, valor, processo) => pt.comprasDoPortal({ ...portal, pagos: {}, contratos: Array.from({ length: n }, (_, k) => K(`q${k}`, 'AQUISICAO DE AGUA MINERAL EM GARRAFAO', 'SECRETARIA DE ESTADO DA EDUCACAO', valor, 'AGUA BOA LTDA', { processo: processo || `${k}/2026` })) }, lugar, {}).compras
  const fp = (l) => l[0].extra.find((f) => f.nome === 'Possível compra picada')
  ok(pic(4, 40000).length === 1 && fp(pic(4, 40000)).nivel === 'grave' && fp(pic(2, 60000)).nivel === 'atencao' && fp(pic(3, 25000)).nivel === 'atencao' && fp(pic(4, 40000, '9/2026')).nivel === 'atencao', 'compra picada: 4 de R$ 40 mil é grave; 2 contratos, soma perto do limite ou mesmo processo ficam de olho')
  ok(pt.semRegra({ ...portal, pagos: {} }, { itensMesa: cm.map((c) => ({ ...c, flags: c.extra })) }).itens.every((x) => !/^m/.test(x.contrato)), 'contrato que entrou no caso junto não aparece como "sem alerta"')
  // Gastos absurdos: a aba abre só com o forte
  ok([[{ regra: 'escala', valor: 6e5 }, true], [{ regra: 'escala', valor: 9e4 }, false], [{ regra: 'funcao', valor: 25e4 }, true], [{ regra: 'peso', valor: 3e6, sinais: 1 }, false], [{ regra: 'peso', valor: 3e6, sinais: 2 }, true]].every(([a, e]) => fl.absurdoForte(a) === e) && r.absurdos.every((a) => a.nivel), 'absurdo forte: valor alto, e gasto que pesa demais só com mais um sinal')
  // grave precisa de um sinal de dinheiro que saiu errado: dois de apoio sozinhos ficam de olho
  const sn = require('./pente-fino-sinais'), g = (...t) => sn.marcarGrave(t.map((tipo) => ({ tipo, nivel: 'atencao' }))).some((f) => f.nivel === 'grave')
  ok(!g('dono', 'domina') && !g('empresa', 'dono') && g('dono', 'contrato') && g('repetido', 'fim_de_ano') && !g('contrato', 'contrato'), 'apoio com apoio não é grave; apoio com dinheiro errado é')
  ok(!compras.filter((c) => /^portal-m/.test(c.id)).some((c) => c.extra.some((f) => /cresceu/.test(f.nome))), 'grupo que é compra picada não vira também "contrato que cresceu"')
  ok(flags(/CONTRATADA SERVICOS/).includes('Pago por órgão sem contrato com ele') && /FAZENDA/.test(compras.find((c) => c.origem === 'pagamentos' && /CONTRATADA/.test(c.fornecedor || '')).extra.find((f) => /sem contrato com ele/.test(f.nome)).texto) && !/EDUCACAO pagou/.test(compras.find((c) => c.origem === 'pagamentos' && /CONTRATADA/.test(c.fornecedor || '')).extra.find((f) => /sem contrato com ele/.test(f.nome)).texto), 'empresa com contrato na Educação, paga pela Fazenda sem contrato: ponto de atenção só da Fazenda')
  ok(compras.filter((c) => /^portal-c/.test(c.id)).every((c) => c.extra.some((f) => f.nome === 'Contrato que cresceu no mesmo processo' && /80% a mais/.test(f.texto))), 'contratos do mesmo processo que passam de 1,25 vez o primeiro e R$ 100 mil a mais')
  const gr = compras.filter((c) => /GRAFICA ALFA/.test(c.fornecedor || ''))
  ok(gr.length === 1 && gr[0].extra.some((f) => f.nome === 'Mesma empresa em ramos sem relação') && gr[0].origem === 'pagamentos', 'mesma empresa em tudo: um item só, de pagamentos, na Mesa')
  ok(compras.some((c) => c.id === 'filtro-dispensa-repetida-x' && c.extra[0].nome === 'Dispensa repetida no mesmo órgão'), 'dispensa repetida vira item da Mesa com código estável')
  // uma aba só: a empresa que está na Mesa não aparece no fornecedor que não combina, nem no fora da curva
  const naMesa = pt.empresasComCaso(compras.filter((c) => c.extra.length).map((c) => c.fornecedor))
  ok(naMesa('GRAFICA ALFA LTDA') && !naMesa('JOALHERIA OURO FINO LTDA') && !r.absurdos.some((a) => a.regra === 'fornecedor' && naMesa(a.credor)), 'cada caso aparece numa aba só (a Mesa ganha)')
  // lista do que nenhuma regra pegou
  const itensMesa = compras.map((c) => ({ ...c, flags: c.extra }))
  const sr = pt.semRegra(portal, { itensMesa, curva: [], absurdos: r.absurdos })
  ok(sr.itens.some((i) => i.tipo === 'pagamento' && /SEM CASO NENHUM/.test(i.credor) && i.motivo === 'Maior pagamento do órgão sem alerta'), 'maior pagamento do órgão sem caso entra na lista sem regra')
  ok(!sr.itens.some((i) => /PICADA|GRAFICA ALFA/.test(i.credor)), 'empresa com caso não entra na lista sem regra')
  ok(sr.itens.some((i) => i.tipo === 'contrato' && i.contrato === 'n6' && /9 vezes maior que o normal do órgão/.test(i.motivo)), 'contrato 9 vezes o normal do órgão, sem caso, entra na lista sem regra')
  ok(!sr.itens.some((i) => /^m\d/.test(i.contrato || '')), 'contrato com caso na Mesa não entra')
  // códigos estáveis e únicos
  const todos = [...r.absurdos, ...r.curva, ...r.mesa, ...fc.itens, ...sr.itens]
  ok(todos.every((a) => /^[a-z0-9-]{1,120}$/.test(a.id)), 'todo caso tem código só com a-z, 0-9 e hífen, até 120 letras')
  const vistos = new Set(); for (const l of [r.absurdos, r.curva, r.mesa, fc.itens, sr.itens]) fl.codigosUnicos(l, vistos)
  ok(new Set(todos.map((a) => a.id)).size === todos.length, 'códigos únicos no cliente')
  ok(fl.filtrar({ tipos, itens, contratos }, lugar, { agora }).absurdos.map((a) => a.id).join() === r.absurdos.map((a) => a.id).join(), 'o mesmo dado dá o mesmo código (estável entre rodadas)')
  ok(fl.idDe('x'.repeat(300)).length <= 120, 'código longo é cortado com um resumo')
  // a rodada liga tudo e o secretário da pasta não vê
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  ok(/filtroMod\.filtrar\(\{ \.\.\.\(lf \|\| \{\}\), contratos: ptUso\.contratos \|\| \[\], pncp: \{ proprios, referencia, pagos: pagosEscala/.test(src) && /filtroMesa: filtro \? filtro\.mesa : \[\]/.test(src) && /curvaMod\.foraDaCurva\(ptUso\.pagos/.test(src) && /juntarSinaisDasEmpresas\(\[/.test(src) && /marcarCalendario\(fc\.itens, pertoDaEleicao\)/.test(src) && /portal\.semRegra\(ptUso/.test(src) && /sem_regra: semRegra/.test(src) && /filtro, curva, sem_regra: null, recorte: area/.test(src) && /pastasMod\.curvaDasPastas\(\{ pagos: ptUso\.pagos/.test(src), 'a rodada roda o filtro (Estado e Maceió), a curva (a geral e a de cada pasta), o calendário e a lista sem regra')
  ok(src.indexOf('filtroMod.filtrar(') < src.indexOf('portal.comprasDoPortal(ptUso'), 'o filtro roda antes da Mesa para os casos dele entrarem nela')
  // Maceió: sem a leitura dia a dia, a regra de antes continua (muitos pagamentos pequenos)
  const credor = (n, valor) => ({ credor: 'X', valor, n, ugs: new Map([['A', valor]]), meses: new Map() })
  ok(/Muitos pagamentos pequenos/.test(pt.regrasDespesa(credor(40, 1.2e6), 0).map((f) => f.nome).join()) && !pt.regrasDespesa({ ...credor(40, 1.2e6), temDia: true, picada: [] }, 0).length, 'sem a leitura dia a dia fica a regra de antes; com ela, só a compra picada')
  ok(pt.contratoAL({ contrato: '1', nome_favorecido: 'X LTDA', numero_processo: '540573-287/2018', val_total: '1,00', descricao_ug: 'A' }).processo === '540573-287/2018', 'o contrato do Estado traz o número do processo')
})

teste('pente-fino: sinais de coisa errada (dono 23/12): atraso descontado, repetido, fim de ano, domínio, datas do contrato e cadastro da empresa', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const pt = require('./pente-fino-portal'), sn = require('./pente-fino-sinais'), cv = require('./pente-fino-curva'), em = require('./pente-fino-empresas'), pf = require('./pente-fino')
  const agora = Date.parse('2026-12-23T12:00:00Z'), UG = 'SECRETARIA MUNICIPAL DE SAUDE', M = 1e6
  const meses = ['2025-12', ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)]
  const serie = (credor, l, ug = UG) => l.map((valor, i) => [meses[i], { credor, ug, valor, n: 1 }]).filter(([, x]) => x.valor)
  const monta = (...ls) => { const p = Object.fromEntries(meses.map((m) => [m, { linhas: [] }])); for (const [m, x] of ls.flat()) p[m].linhas.push(x); return p }
  const roda = (p, antes = {}) => sn.sinaisDosPagamentos(p, { antes, agora, chaveCredor: pt.chaveCredor })
  const nomes = (r, re) => [...r.empresas.values()].filter((c) => re.test(c.credor)).flatMap((c) => c.flags.map((f) => f.nome))
  // ritmo com atraso
  const r = roda(monta(serie('ATRASADA LTDA', [M, M, M, 0, 0, 3 * M, M, M, M]), serie('SALTOU LTDA', [M, M, M, M, 5 * M, M, M, M]), serie('INSS', [M, M, M, M, 5 * M, M, M, M]), serie('CORRENTE LTDA', [M, M, M, M, M, M, M, M, M, M, M, M, 9 * M])))
  ok(!nomes(r, /ATRASADA/).includes('Pagamento fora do ritmo'), 'ficou 2 meses sem receber e recebeu tudo junto: não é alerta')
  ok(nomes(r, /SALTOU/).includes('Pagamento fora do ritmo') && /não havia atraso/.test([...r.empresas.values()].find((c) => /SALTOU/.test(c.credor)).flags[0].texto), 'recebeu todo mês e saltou 5 vezes: alerta')
  ok(r.orgaos.length === 1 && r.orgaos[0].credor === 'INSS' && !nomes(r, /INSS/).length, 'INSS não some: vai para o bloco de órgãos')
  ok(sn.mesAMes({ '2026-01': 5, '2026-03': 7 }, ['2025-12', '2026-01', '2026-02', '2026-03'])['2026-02'] === 0, 'o gráfico mostra o mês sem pagamento como zero')
  ok(!nomes(r, /CORRENTE/).includes('Pagamento fora do ritmo'), 'mês ainda aberto não conta')
  // o atraso de antes de dez/2025 também desconta, e os meses de antes não viram caso
  const dez = monta(serie('OBRA LTDA', [4 * M, M, M, M, M]))
  const antes = { '2025-08': { linhas: [{ credor: 'OBRA LTDA', ug: UG, valor: M }] }, '2025-09': { linhas: [] }, '2025-10': { linhas: [] }, '2025-11': { linhas: [] } }
  ok(nomes(roda(dez), /OBRA/).includes('Pagamento fora do ritmo') && !nomes(roda(dez, antes), /OBRA/).includes('Pagamento fora do ritmo'), 'atraso de set a nov/2025 explica o pagamento grande de dezembro')
  // repetido e fim de ano, a partir das linhas do portal
  const L = (numeroPagamento, data, valorPago, nomeCredor = 'DOBRO LTDA') => ({ numeroPagamento, data: `${data} 00:00:00`, valorPago, valorAnulado: 0, nomeCredor, descricaoUnidadeGestora: UG })
  const s = pt.somarPagos([L('1', '2025-12-23', 2 * M), L('2', '2025-12-23', 2 * M), L('2', '2025-12-23', 2 * M), L('3', '2025-12-10', 40000), L('4', '2025-12-10', 40000)])
  ok(s.length === 1 && s[0].rep.length === 1 && s[0].rep[0][2] === 2 && s[0].fim10 === 6 * M, 'mesma ordem de pagamento duas vezes não conta; abaixo de R$ 50 mil também não; 10 últimos dias somados')
  const rep = roda({ '2025-12': { linhas: s } })
  ok(['Mesmo valor pago mais de uma vez no dia', 'Correria de fim de ano', 'Uma empresa domina o órgão'].every((n) => nomes(rep, /DOBRO/).includes(n)) && [...rep.empresas.values()][0].flags.some((f) => f.nivel === 'grave'), 'repetido + fim de ano + domina = grave')
  // dono 27/12 ("Fazer os dois"): de 1º a 15 de janeiro entra na corrida, e vale o dezembro mais novo dizendo que se repetiu
  const j = pt.somarPagos([L('9', '2026-01-10', 3 * M, 'JANEIRO LTDA'), L('10', '2026-01-20', M, 'JANEIRO LTDA')])
  ok(j[0].jan15 === 3 * M && !j[0].fim10, 'pago de 1º a 15 de janeiro somado; depois do dia 15 não')
  const fc = (dez, hoje = agora) => sn.sinaisDosPagamentos(Object.assign(monta(serie('VIRADA LTDA', [M / 2, 0, 0, 0, 0, M / 4, M / 4, M / 4, M / 4, M / 4, M / 4, M / 4, M])), dez), { antes: {}, agora: hoje, chaveCredor: pt.chaveCredor })
  const comFim = (m, f) => ({ [m]: { linhas: [{ credor: 'VIRADA LTDA', ug: UG, valor: f, n: 1, ...(m.endsWith('-12') ? { fim10: f } : { jan15: f }) }] } })
  const so2025 = fc({ ...comFim('2025-12', 2 * M), ...comFim('2026-01', 2 * M) })
  const f25 = [...so2025.empresas.values()].find((c) => /VIRADA/.test(c.credor)).flags.find((f) => f.tipo === 'fim_de_ano')
  ok(f25 && /já em janeiro/.test(f25.texto) && /22 de dezembro e 15 de janeiro/.test(f25.texto), 'gasto de dezembro pago em janeiro entra na corrida e o texto diz isso')
  const sozinhoJan = fc({ ...comFim('2026-01', 1.2 * M) }), grande = fc({ '2025-12': { linhas: [{ credor: 'VIRADA LTDA', ug: UG, valor: 10 * M, n: 1 }] }, ...comFim('2026-01', 1.2 * M) })
  const fj = (r) => (([...r.empresas.values()].find((c) => /VIRADA/.test(c.credor)) || { flags: [] }).flags.find((f) => f.tipo === 'fim_de_ano'))
  ok(fj(sozinhoJan) && /junho de 2025 a 15 de janeiro de 2026/.test(fj(sozinhoJan).texto) && !fj(grande), 'o pago em janeiro conta para o dezembro de antes, com a mesma régua: com o semestre grande não vira corrida')
  const doisAnos = fc({ ...comFim('2025-12', 2 * M), '2026-12': { linhas: [{ credor: 'VIRADA LTDA', ug: UG, valor: 3 * M, n: 1, fim10: 3 * M }] } }, Date.parse('2027-01-05T12:00:00Z'))
  const caso = [...doisAnos.empresas.values()].find((c) => /VIRADA/.test(c.credor)), f26 = caso.flags.find((f) => f.tipo === 'fim_de_ano')
  ok(f26 && /junho de 2026/.test(f26.texto) && /já tinha acontecido em dezembro de 2025/.test(f26.texto) && caso.mes === '2026-12', 'em janeiro vale o dezembro mais novo, e diz que já tinha corrido no ano anterior')
  // datas do contrato
  const lugar = { tipo: 'municipio', nome: 'Maceió', uf: 'AL', codigo: '2704302' }
  const K = (cod, credor, ini, fim, valor, orgao = UG) => ({ cod, numero: String(cod), ano: 2026, credor, objeto: 'SERVICOS', ini, fim, assinado: ini, valor, orgao, fiscal: 'FULANO DE TAL' })
  const portal = { ok: true, link: 'x', antigos: [{ credor: 'VELHA SERVICOS LTDA', valor: M, fim: '2024-01-01', orgao: UG }], contratos: [K(1, 'VENCIDA SERVICOS LTDA', '2025-01-01', '2026-02-01', 20 * M), K(2, 'ANTES SERVICOS LTDA', '2026-06-01', '2027-06-01', 20 * M), K(3, 'APRESSADA SERVICOS LTDA', '2026-10-01', '2027-10-01', 2 * M), K(4, 'DOBROU SERVICOS LTDA', '2025-12-01', '2027-12-01', 10 * M), K(5, 'INSTITUTO VENCIDO', '2025-01-01', '2026-02-01', 20 * M)],
    pagos: monta(serie('VENCIDA SERVICOS LTDA', [M, M, M, M, M, M, M, M]), serie('ANTES SERVICOS LTDA', [M, M, M, M, M, M, M, M]), serie('APRESSADA SERVICOS LTDA', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, M, M]), serie('DOBROU SERVICOS LTDA', [2 * M, 2 * M, 2 * M, 2 * M, 2 * M, 2 * M, 2 * M, 2 * M, 2 * M, 2 * M]), serie('VELHA SERVICOS LTDA', [M, M, M, M]), serie('INSTITUTO VENCIDO', [M, M, M, M, M, M, M, M])) }
  const { compras, vencedores } = pt.comprasDoPortal(portal, lugar, { agora })
  const f = (re) => compras.filter((c) => c.origem === 'pagamentos' && re.test(c.fornecedor)).flatMap((c) => c.extra)
  ok(f(/^VENCIDA/).some((x) => x.nome === 'Contrato vencido e ainda recebendo') && f(/INSTITUTO/).some((x) => x.nome === 'Contrato vencido e ainda recebendo'), 'vencido em fev/2026 e recebendo até julho: empresa e instituto')
  ok(f(/VELHA/).map((x) => x.nome).join() === 'Só tem contrato que já acabou' && f(/VELHA/)[0].nivel === 'atencao' && !f(/VELHA/)[0].tipo, 'contrato que acabou antes de dez/2025: de olho, nunca grave sozinho')
  ok(f(/^ANTES/).some((x) => x.nome === 'Recebeu antes do contrato') && !f(/^ANTES/).some((x) => /vencido/.test(x.nome)), 'recebeu antes do primeiro contrato')
  ok(f(/APRESSADA/).some((x) => x.nome === 'Contrato quase todo pago antes da hora'), 'contrato 100% pago com um quarto do prazo')
  ok(f(/DOBROU/).some((x) => x.nome === 'Pago acima do contrato' && x.nivel === 'grave'), 'contrato de 10 milhões e já recebeu 20: grave (exemplo do dono)')
  // dono 23/12: só os mais gritantes levam a marca de Gastos absurdos, na Mesa e no Fora da curva; o secretário recebe a marca junto
  const an = pf.analisar(compras, vencedores, {}, lugar, { agora }), marca = (re) => (an.find((i) => i.origem === 'pagamentos' && re.test(i.fornecedor)) || {}).absurdo
  ok(marca(/DOBROU/) === 'dobro' && !marca(/^ANTES/), 'dobro do contrato é gritante; um sinal comum só fica na Mesa')
  const cg = cv.foraDaCurva(monta(serie('GRITANTE LTDA', [M / 2, M / 2, M / 2, M / 2, 12 * M, M / 2]), serie('SALTOU LTDA', [M, M, M, M, 5 * M, M]), serie('INSS', [M / 2, M / 2, M / 2, M / 2, 12 * M, M / 2])), [], lugar, { agora }).itens
  const daCurva = (re) => cg.find((i) => re.test(i.credor || '')) || {}
  ok(daCurva(/GRITANTE/).absurdo === 'ritmo' && daCurva(/SALTOU/).id && !daCurva(/SALTOU/).absurdo && daCurva(/INSS/).id && !daCurva(/INSS/).absurdo, '10 vezes e R$ 5 mi é gritante; 5 vezes não; órgão e INSS nunca')
  // a empresa que está na Mesa também aparece no Fora da curva, e o sinal de pagamento dela vai no caso da Mesa
  const p2 = { ...portal, contratos: [], antigos: [], pagos: monta(serie('SALTOU SERVICOS LTDA', [M, M, M, M, 9 * M, M, M])) }
  const s2 = roda(p2.pagos)
  const c2 = pt.comprasDoPortal(p2, lugar, { sinais: s2.empresas, agora }).compras
  ok(c2.length === 1 && c2[0].extra.some((x) => x.nome === 'Pagamento fora do ritmo') && c2[0].extra.some((x) => x.nivel === 'grave'), 'sem contrato e fora do ritmo: um caso só na Mesa, grave')
  const naMesa = pf.analisar(c2, {}, {}, lugar, { agora })
  const tb = (mesa) => cv.foraDaCurva(p2.pagos, mesa, lugar, { agora, sinais: s2 }).itens.filter((i) => i.grupo === 'empresa')
  ok(tb(naMesa).length === 1 && tb(naMesa)[0].tambem && !tb(naMesa)[0].absurdo && tb([]).length === 1 && !tb([])[0].tambem, 'quem está na Mesa também aparece no Fora da curva, com o aviso (dono 23/12: "só tem 3")')
  // dono 23/12: 13º, abono e precatório do Fundef não são gasto errado; folha que passa de 3 vezes continua no Fora da curva
  const pv = (x) => (cv.gastoPrevisto({ mes: '2025-12', vezes: 2.1, ...x }) || {}).tipo
  ok(pv({ credor: 'FOLHA DE PAGAMENTO' }) === 'decimo' && pv({ credor: 'INATIVOS E PENSIONI' }) === 'decimo' && pv({ credor: 'FOLHA DE PAGAMENTO', mes: '2026-09' }) === undefined && pv({ credor: 'FOLHA DE PAGAMENTO', vezes: 4 }) === undefined && pv({ credor: 'FUNDEF PRECATORIOS', mes: '2026-05', vezes: 30 }) === 'precatorio' && pv({ credor: 'SECRETARIA DE ESTADO DA EDUCACAO', vezes: 12 }) === 'decimo' && pv({ credor: 'ESTADO DE ALAGOAS', vezes: 12 }) === 'decimo' && pv({ credor: 'SECRETARIA DE ESTADO DA EDUCACAO', mes: '2026-04', vezes: 12 }) === undefined && pv({ credor: 'ABC OBRAS LTDA' }) === undefined, 'gasto previsto')
  const dz = cv.marcarCalendario([{ regra: 'empresa', credor: 'FOLHA DE PAGAMENTO', orgao: 'EDUCACAO', mes: '2025-12', vezes: 2.2, nivel: 'grave', sinais: [], explica: '' }])[0]
  ok(dz.previsto === 'decimo' && dz.nivel === 'atencao' && dz.regra === 'empresa', 'dezembro com 13º não vira corrida de fim de ano nem grave')
  // dono 23/12 ("mais de 9 mil pagamentos e só tem isso errado?"): o que ficava calado agora aparece, sem virar grave à toa
  const so = (credor, l) => pt.comprasDoPortal({ ...portal, contratos: [], antigos: [], pagos: monta(serie(credor, l)) }, lugar, { agora }).compras.flatMap((c) => c.extra)
  const q = 150e3
  ok(so('MENOR SERVICOS LTDA', [q, q, q]).some((x) => /^Pago sem contrato/.test(x.nome) && x.nivel === 'atencao' && !x.tipo), 'R$ 450 mil sem contrato: de olho (o piso era R$ 1 mi)')
  ok(!so('MIUDA SERVICOS LTDA', [q]).length, 'abaixo de R$ 200 mil continua fora')
  ok(so('INSTITUTO DO BEM', [M, M]).map((x) => x.nome).join() === 'Recebe sem contrato publicado' && !so('INSTITUTO DO BEM', [q, q, q]).length, 'instituto com R$ 1 mi ou mais sem contrato: de olho')
  ok(!so('ALUGUEL SOCIAL - CPF', [M, M]).length && !so('INSS', [M, M]).length && !so('FOLHA DE PAGAMENTO', [M, M]).length, 'ajuda social, INSS e folha não são acusados')
  ok(pf.MAX_CASOS >= 2500, 'a tela recebe todos os casos, não só 600')
  { const z = {}, rs = { set: (k, v) => { z[k] = v; return rs }, type: () => rs, send: (b) => { z.b = b }, json: (b) => { z.j = b } }
    pf.mandar({ get: () => 'gzip, br' }, rs, { a: 1 })
    ok(z['Content-Encoding'] === 'gzip' && JSON.parse(require('zlib').gunzipSync(z.b)).a === 1, 'resposta grande vai comprimida')
    pf.mandar({ get: () => '' }, rs, { a: 2 }); ok(z.j.a === 2, 'quem não aceita comprimido recebe normal') }
  // capa (dono 23/12, modelo A): contratado e pago separados, sem somar o mesmo dinheiro duas vezes
  { const din = pt.dinheiroDoPortal({ contratos: [K(1, 'A LTDA', '2026-01-01', '2027-01-01', 5 * M), K(2, 'B LTDA', '2024-01-01', '2027-01-01', 3 * M, 'SECRETARIA MUNICIPAL DE EDUCACAO'), K(3, 'ERRO LTDA', '2026-01-01', '2027-01-01', 2e9), K(4, 'C LTDA', '2026-01-01', '2027-01-01', M, 'CAMARA MUNICIPAL')],
      pagos: monta(serie('A LTDA', [M, M]), serie('FOLHA DE PAGAMENTO', [4 * M]), serie('B LTDA', [M], 'SECRETARIA MUNICIPAL DE EDUCACAO')) })
    ok(din.contratado.valor === 8 * M && din.contratado.n === 3 && din.contratado.fora === 1 && din.contratado.novos_valor === 5 * M, 'contratado: sem a Câmara e sem o erro de cadastro de R$ 2 bi')
    ok(din.pago.valor === 7 * M && din.pago.empresas === 3 * M && din.pago.orgaos === 4 * M, 'pago: empresas de um lado, folha e órgãos do outro')
    const pfd = { itens: [], dinheiro: din, lugar }, chefe = pf.recortar(pfd, null), edu = pf.recortar(pfd, 'educacao')
    ok(!('areas' in chefe.dinheiro) && edu.dinheiro.contratado.valor === 3 * M && edu.dinheiro.pago.valor === M && !JSON.stringify(edu).includes('saude'), 'a pasta recebe só o dinheiro dela')
    ok(pf.recortar({ itens: [], lugar }, 'saude').dinheiro === null && pt.dinheiroDoPortal({}) === null, 'sem dado novo, a capa antiga continua') }
  // cadastro da empresa
  { const boa = '11111111000191', ruins = Array.from({ length: 5 }, (_, i) => `9999999${i}000100`)
    const busca = (st) => async (u) => ({ ok: u.endsWith(boa), status: u.endsWith(boa) ? 200 : st, json: async () => ({ razao_social: 'BOA', qsa: [] }) })
    const a = await em.coletarEmpresas([...ruins, boa], { buscar: busca(404), agora })
    ok(a.lidos === 1 && a.guardadas === 1, 'CNPJ que não existe no começo da fila não para a leitura dos outros (Estado, 0 lidas em toda rodada)')
    const b1 = await em.coletarEmpresas([...ruins, boa], { buscar: busca(500), agora })
    ok(b1.lidos === 0 && b1.nao_abriram === 5, 'fonte fora do ar: para depois de 5')
    const b2 = await em.coletarEmpresas([...ruins, boa], { buscar: busca(500), agora: agora + 36e5, cache: b1.empresas })
    ok(b2.lidos === 1 && !em.sinaisDasEmpresas([{ cnpj: ruins[0], id: 'x', nome: 'x', valor: 9e6, dia: '2026-01-01' }], b2.empresas).length, 'na rodada seguinte os que falharam esperam e a fila anda') }
  ok(em.matrizDe('03598189000235') === '03598189000154' && em.matrizDe('00000000000272') === '00000000000191', 'CNPJ da matriz com os dígitos certos')
  const base = { razao_social: 'NOVA LTDA', data_inicio_atividade: '2025-06-01', capital_social: 10000, descricao_situacao_cadastral: 'ATIVA', data_situacao_cadastral: '2025-06-01', qsa: [{ nome_socio: 'Fulano', cnpj_cpf_do_socio: '***1***' }] }
  const cad = { '11111111000191': base, '22222222000191': { ...base, razao_social: 'OUTRA LTDA', data_inicio_atividade: '2000-01-01', capital_social: 9e9 }, '33333333000191': { ...base, razao_social: 'FECHADA LTDA', data_inicio_atividade: '2000-01-01', qsa: [], capital_social: 9e9, descricao_situacao_cadastral: 'BAIXADA', data_situacao_cadastral: '2026-03-01' } }
  let pedidos = 0
  const buscar = async (u) => { pedidos++; const n = u.slice(-14); const j = u.includes('brasilapi') ? null : cad[n] || cad[Object.keys(cad).find((k) => k.slice(0, 8) === n.slice(0, 8))]; return { ok: Boolean(j), json: async () => j } }
  const ce = await em.coletarEmpresas(Object.keys(cad), { buscar, agora })
  ok(ce.lidos === 3 && !JSON.stringify(ce.empresas).includes('Fulano'), 'lê pela segunda fonte quando a primeira não abre, e não guarda o nome do sócio')
  const antesP = pedidos; await em.coletarEmpresas(Object.keys(cad), { buscar, agora, cache: ce.empresas })
  ok(pedidos === antesP, 'cadastro guardado não é lido de novo antes de 90 dias')
  const si = em.sinaisDasEmpresas(Object.keys(cad).map((cnpj, i) => ({ cnpj, id: `c${i}`, nome: cad[cnpj].razao_social, valor: 2e6, dia: '2026-01-10', fim: '2027-01-10' })), ce.empresas)
  const de = (id) => si.filter((x) => x.id === id).map((x) => x.flag.nome)
  ok(de('c0').includes('Empresa nova com contrato grande') && de('c0').includes('Empresa pequena demais para o contrato') && de('c0').includes('Empresas do mesmo dono'), 'empresa nova, pequena e com sócio em outra contratada')
  ok(de('c1').join() === 'Empresas do mesmo dono' && de('c2').join() === 'Empresa com CNPJ fechado', 'sócio em comum dos dois lados; CNPJ baixado com contrato valendo')
  // o sinal do cadastro cai no caso de pagamentos da empresa, sem repetir
  const cs = [{ id: 'a', origem: 'portal', extra: [] }, { id: 'p', origem: 'pagamentos', fornecedor: 'NOVA LTDA', extra: [{ tipo: 'contrato', nome: 'x', nivel: 'atencao' }] }]
  const fl = { tipo: 'empresa', nome: 'Empresa nova com contrato grande', nivel: 'atencao' }
  ok(pf.juntarSinaisDasEmpresas(cs, [{ id: 'a', nome: 'NOVA LTDA', flag: fl }, { id: 'a', nome: 'NOVA LTDA', flag: fl }]) === 1 && cs[1].extra.length === 2 && cs[1].extra[0].nivel === 'grave' && !cs[0].extra.length, 'dois tipos de sinal no mesmo caso = grave')
  ok(vencedores && typeof vencedores === 'object', 'vencedores continuam saindo')
})

teste('pente-fino: entrada do computador do dono com itens por dia, estado e listas a mais (dono 22/12: filtro forte)', async () => {
  const ok = (c, m) => assert.ok(c, m)
  const crypto = require('crypto')
  const dados = {}
  const pega = (p) => p.split('/').reduce((o, k) => (o == null ? undefined : o[k]), dados)
  const poe = (p, v) => { const ks = p.split('/'); let o = dados; for (const k of ks.slice(0, -1)) o = o[k] = o[k] || {}; if (v == null) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)) }
  const lidos = []
  const db = { ref: (p) => ({ get: async () => { lidos.push(p); return { val: () => pega(p) ?? null } }, set: async (v) => poe(p, v), remove: async () => poe(p, null) }) }
  const chave = 'chave-de-teste-' + 'y'.repeat(30)
  const src = require('fs').readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8').replace(/RESUMO_CHAVE = '[0-9a-f]{0,64}'/, `RESUMO_CHAVE = '${crypto.createHash('sha256').update(chave).digest('hex')}'`)
  const m = { exports: {} }; new Function('require', 'module', 'exports', '__dirname', src)(require, m, m.exports, __dirname)
  const e = m.exports
  const ent = (b) => e.entrada(db, chave, { inst: e.INST, ...b }, Date.parse('2026-12-22T12:00:00Z'))
  const itens = [['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 1000.5, 3], ['SECRETARIA DE ESTADO DA SAUDE', 'Y LTDA', 'MATERIAL DE CONSUMO', 'GENEROS ALIMENTICIOS', 500, 1], ['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 'MATERIAL DE CONSUMO', 'MATERIAL DE LIMPEZA', 200, 1]]
  const pagos = [['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 1200.5, 4, 600, 0], ['SECRETARIA DE ESTADO DA SAUDE', 'Y LTDA', 500, 1, 500, 0]]
  const r = await ent({ acao: 'itens', mes: '2026-03', completo: true, itens, pagos })
  const c = dados.pentefino_cache[e.INST]
  ok(r.status === 200 && c.portal_itens['2026-03'].itens.length === 3 && c.portal_itens['2026-03'].completo === true && c.portal_itens['2026-03'].por === 'computador do dono', 'itens do mês guardados com "completo" e de onde vieram')
  ok(c.portal_pagos['2026-03'].linhas[0].credor === 'X LTDA' && c.portal_pagos['2026-03'].linhas[0].ug === 'SECRETARIA DE ESTADO DA SAUDE' && c.portal_pagos['2026-03'].linhas[0].n === 4 && c.portal_pagos['2026-03'].linhas[0].max === 600 && c.portal_pagos['2026-03'].linhas[0].quase === 0, 'pagamentos do mês no formato da rodada, com o maior dia e os dias perto do limite')
  ok(c.portal_tipos['2026-03'].linhas.length === 2 && c.portal_tipos['2026-03'].linhas.find((l) => l[2] === 'GENEROS ALIMENTICIOS')[3] === 1500.5, 'tipos de despesa do mês somados dos itens (o filtro de antes continua)')
  ok(c.portal_itens_indice['2026-03'].completo === true && c.portal_itens_indice['2026-03'].em > 0, 'índice pequeno do mês para o "estado"')
  // dono 27/12: o robô novo manda o 7º campo (22 a 31/12 ou 1º a 15/01); o robô antigo, com 6, continua aceito
  ok((await ent({ acao: 'itens', mes: '2025-12', completo: true, itens, pagos: [['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 1200.5, 4, 600, 0, 900]] })).status === 200 && dados.pentefino_cache[e.INST].portal_pagos['2025-12'].linhas[0].fim10 === 900, 'dezembro guarda o que saiu de 22 a 31')
  ok((await ent({ acao: 'itens', mes: '2026-01', completo: true, itens, pagos: [['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 1200.5, 4, 600, 0, 700]] })).status === 200 && dados.pentefino_cache[e.INST].portal_pagos['2026-01'].linhas[0].jan15 === 700, 'janeiro guarda o que saiu de 1º a 15')
  ok((await ent({ acao: 'itens', mes: '2026-04', completo: true, itens, pagos: [['SECRETARIA DE ESTADO DA SAUDE', 'X LTDA', 1200.5, 4, 600, 0, 700]] })).status === 200 && !('fim10' in dados.pentefino_cache[e.INST].portal_pagos['2026-04'].linhas[0]) && !('jan15' in dados.pentefino_cache[e.INST].portal_pagos['2026-04'].linhas[0]), 'outros meses não guardam corrida')
  const robo = require('fs').readFileSync(__dirname + '/../robo-computador/robo-portal-al.ps1', 'utf8')
  ok(/\$corrida = \(\(\$dia\.Month -eq 12\) -and \(\$dia\.Day -ge 22\)\) -or \(\(\$dia\.Month -eq 1\) -and \(\$dia\.Day -le 15\)\)/.test(robo) && /\[math\]::Round\(\$p\[4\], 2\)\) \}\)/.test(robo), 'o robô do computador manda o que saiu de 22/12 a 15/01 (sem isso o Estado nunca tem corrida de fim de ano)')
  for (const m of ['2025-12', '2026-01', '2026-04']) for (const k of ['portal_itens', 'portal_pagos', 'portal_tipos', 'portal_itens_indice']) delete dados.pentefino_cache[e.INST][k][m]
  for (const [b, msg] of [
    [{ acao: 'itens', mes: '2026-03', itens, pagos }, 'sem "completo"'],
    [{ acao: 'itens', mes: '26-03', completo: true, itens, pagos }, 'mês inválido'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens: [['A', 'B', 'C', 'D', '1.000,00', 1]], pagos }, 'valor em texto'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens: [['A', 'B', 'C', 'D', NaN, 1]], pagos }, 'valor que não é número'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens: [['A', 'B', 'C', 1000, 1]], pagos }, 'linha curta'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens, pagos: 'x' }, 'pagos que não é lista'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens: Array(30001).fill(itens[0]), pagos }, 'mais de 30 mil itens'],
    [{ acao: 'itens', mes: '2026-03', completo: true, itens, pagos: Array(20001).fill(pagos[0]) }, 'mais de 20 mil pagos'],
  ]) ok((await ent(b)).status === 400, `recusa ${msg}`)
  ok(dados.pentefino_cache[e.INST].portal_itens['2026-03'].itens.length === 3, 'pedido recusado não grava nada')
  // o teste do robô (Aceita): {teste, mes 'x', parte -1, nome 'x', linhas []} é recusado sem gravar, e o erro não diz "desconhecida" nem "chave"
  const antes = JSON.stringify(dados)
  for (const acao of ['itens', 'lista']) {
    const t = await ent({ acao, teste: true, mes: 'x', parte: -1, nome: 'x', linhas: [] })
    ok(t.status === 400 && !/desconhecida|chave/i.test(t.corpo.erro), `o teste do robô para "${acao}" é recusado sem dizer "desconhecida" (o robô entende que já existe)`)
  }
  ok(JSON.stringify(dados) === antes, 'o teste do robô não grava nada')
  ok(/desconhecida/.test((await ent({ acao: 'nao-existe' })).corpo.erro), 'ação que não existe continua dizendo "desconhecida"')
  await ent({ acao: 'itens', mes: '2026-04', completo: false, itens, pagos })
  // listas a mais: só as 6 do dono, até 40 campos, texto até 300 letras, só número, texto e sim/não
  ok((await ent({ acao: 'lista', nome: 'folha', parte: 0, linhas: [] })).corpo.erro === 'lista inválida' && (await ent({ acao: 'lista', nome: 'emendas', parte: -1, linhas: [] })).corpo.erro === 'parte inválida' && (await ent({ acao: 'lista', nome: 'emendas', parte: 401, linhas: [] })).status === 400 && (await ent({ acao: 'lista', nome: 'emendas', parte: 0, linhas: Array(1001).fill({}) })).status === 400, 'só as listas do dono, partes de 0 a 400, até 1.000 linhas')
  const larga = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`campo_${i}`, i]))
  await ent({ acao: 'lista', nome: 'emendas', parte: 0, linhas: [{ ...larga }, { texto: 'a'.repeat(500), 'com.ponto': 1, obj: { x: 1 }, sim: true }] })
  await ent({ acao: 'lista', nome: 'emendas', parte: 1, linhas: [{ a: 1 }] })
  await ent({ acao: 'lista', nome: 'emendas', parte: 2, linhas: [{ a: 1 }] })
  await ent({ acao: 'lista', nome: 'emendas', parte: 1, ultima: true, linhas: [{ a: 2 }, { a: 3 }] })
  const em = dados.pentefino_cache[e.INST].portal_listas.emendas
  ok(Object.keys(em.partes[0][0]).length === 40 && em.partes[0][1].texto.length === 300 && em.partes[0][1].com_ponto === 1 && !('obj' in em.partes[0][1]) && em.partes[0][1].sim === true, 'linha limpa: 40 campos, texto até 300, chave sem ponto, sem objeto dentro')
  ok(!em.partes[2] && em.n === 4 && em.em > 0, 'na última parte apaga as velhas depois dela e conta as linhas')
  // estado: o que já está guardado, com leituras pequenas
  lidos.length = 0
  const st = await ent({ acao: 'estado' })
  ok(st.corpo.pagos_meses.join() === '2026-03,2026-04', 'estado diz os meses de pagamentos já guardados')
  ok(st.status === 200 && st.corpo.itens['2026-03'].completo === true && st.corpo.itens['2026-04'].completo === false && st.corpo.listas.emendas > 0 && st.corpo.listas.imoveis === 0 && 'contratos_em' in st.corpo && 'diretas_em' in st.corpo && 'atas_em' in st.corpo, 'estado diz cada mês guardado (completo ou não), contratos, diretas, atas e listas')
  ok(lidos.every((p) => !/portal_itens$|portal_pagos(\/20\d\d-\d\d)?$|portal_listas\/[a-z_]+$|portal_listas\/[a-z_]+\/partes/.test(p)), 'estado não lê o cache grande (só o índice e as datas)')
  const lf = await e.leituraDoFiltro(db, e.INST)
  ok(lf.itens['2026-03'].length === 3 && lf.tipos['2026-03'].length === 2 && lf.listas.emendas.n === 4 && !lf.listas.imoveis, 'a rodada recebe os itens por mês e a contagem das listas')
  ok(e.LISTAS.join() === 'restos_a_pagar,restos_pagos,emendas,convenios,imoveis,mobiliario', 'as 6 listas a mais do dono')
  ok((await ent({ acao: 'tipos', mes: '2026-05', linhas: [['A', 'E', 'S', '10,00']] })).status === 200 && (await ent({ acao: 'meses' })).status === 200, 'as ações de antes continuam')
})

teste('pente-fino: "1ª renovação" não vira quantidade no preço por unidade (22/12, R$ 78,6 mi por unidade de "renovação")', async () => {
  const fl = require('./pente-fino-filtro')
  assert.strictEqual(fl.quantidadeDoObjeto('SERVIÇOS DE MELHORIAS DA MOBILIDADE NAS VIAS URBANAS DA REGIÃO NORTE DO ESTADO DE ALAGOAS. - 1ª RENOVAÇÃO'), null, 'ordinal e renovação não são quantidade')
  assert.strictEqual(fl.quantidadeDoObjeto('LOCAÇÃO DE VEÍCULOS - 2A PRORROGAÇÃO'), null, 'prorrogação não é item')
  assert.strictEqual((fl.quantidadeDoObjeto('AQUISIÇÃO DE 35 UNIDADES DE VEÍCULOS TIPO FURGÃO') || {}).q, 35, 'quantidade de verdade continua lida')
})

teste('robô do computador se atualiza sozinho só com versão assinada (dono 22/12: "Faz assim")', async () => {
  const fs = require('fs'), crypto = require('crypto')
  const ps = fs.readFileSync(__dirname + '/../robo-computador/robo-portal-al.ps1', 'utf8')
  assert.ok(/\$CHAVE_PUBLICA = '<RSAKeyValue><Modulus>[A-Za-z0-9+\/=]{300,}<\/Modulus><Exponent>AQAB<\/Exponent><\/RSAKeyValue>'/.test(ps), 'o robô tem só a chave pública')
  assert.ok(!/PRIVATE KEY|<D>|<P>|<Q>/.test(ps), 'nenhuma parte da chave privada no robô')
  assert.ok(/\$rsa\.VerifyData\(\$novo, 'SHA256', \$assin\)/.test(ps) && /if \(-not \$ok -or \(Sha256Hex \$novo\) -ne \[string\]\$r\.versao\)/.test(ps) && /Move-Item -LiteralPath \$tmp -Destination \$script -Force/.test(ps), 'só troca o arquivo quando a assinatura e o resumo batem')
  assert.ok(/acao = 'versao'/.test(ps) && /\n    Atualiza\n/.test(ps), 'confere a versão a cada ciclo')
  const src = fs.readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8')
  assert.ok(/b\.acao === 'versao'/.test(src) && /pentefino_robo\/versao/.test(src) && /const ACOES_SEM_MARCA = \['meses', 'estado', 'versao'\]/.test(src), 'a entrada entrega a versão assinada e não conta como leitura nova')
  const wf = fs.readFileSync(__dirname + '/../.github/workflows/robo-assinar.yml', 'utf8'), as = fs.readFileSync(__dirname + '/../scripts/robo-assinar.mjs', 'utf8')
  assert.ok(/secrets\.ROBO_ASSINATURA/.test(wf) && /robo-computador\/robo-portal-al\.ps1/.test(wf) && /sign\('sha256', arquivo/.test(as), 'o robô de publicação assina com o segredo a cada mudança do robô')
  // a assinatura do Node (RSA, SHA-256, PKCS#1 v1.5) é a que o .NET confere
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const d = Buffer.from('teste'), sig = crypto.sign('sha256', d, privateKey)
  assert.ok(crypto.verify('sha256', d, publicKey, sig) && !crypto.verify('sha256', Buffer.from('teste!'), publicKey, sig), 'assinatura confere e recusa arquivo mexido')
  // a chave do gerar-chave.bat vem no formato do Windows (<RSAKeyValue>); o robô de publicação lê esse formato e confere com a chave do robô
  const { chavePrivada, chavePublicaDoRobo } = await import('../scripts/robo-chave.mjs')
  const j = privateKey.export({ format: 'jwk' }), x = (v) => Buffer.from(v, 'base64url').toString('base64')
  const xml = `<RSAKeyValue><Modulus>${x(j.n)}</Modulus><Exponent>${x(j.e)}</Exponent><P>${x(j.p)}</P><Q>${x(j.q)}</Q><DP>${x(j.dp)}</DP><DQ>${x(j.dq)}</DQ><InverseQ>${x(j.qi)}</InverseQ><D>${x(j.d)}</D></RSAKeyValue>`
  const robo = `$CHAVE_PUBLICA = '<RSAKeyValue><Modulus>${x(j.n)}</Modulus><Exponent>${x(j.e)}</Exponent></RSAKeyValue>'`
  const s2 = crypto.sign('sha256', Buffer.from(robo), chavePrivada(xml))
  assert.ok(crypto.verify('sha256', Buffer.from(robo), chavePublicaDoRobo(robo), s2), 'chave do Windows assina e a chave do robô confere')
  assert.ok(chavePublicaDoRobo(ps), 'a chave pública do robô de verdade é lida')
  assert.ok(/verify\('sha256', arquivo, chavePublicaDoRobo/.test(as) && /process\.exit\(1\)/.test(as), 'publicação para se a assinatura não bater com a chave do robô')
  assert.ok(/functions\/pente-fino\*\.js/.test(fs.readFileSync(__dirname + '/../.github/workflows/publicar-funcoes-senha.yml', 'utf8')), 'mudança na entrada do robô publica a função penteFino sozinha')
  const gk = fs.readFileSync(__dirname + '/../robo-computador/gerar-chave.bat', 'utf8')
  const gps = Buffer.from(gk.match(/-EncodedCommand (\S+)/)[1], 'base64').toString('utf16le')
  assert.ok(/ToXmlString\(\$true\)/.test(gps) && /Clipboard\]::SetText\(\$privada\)/.test(gps) && !/Write-Host[^\n]*\$privada|WriteAllText\([^\n]*\$privada|Out-File/.test(gps), 'a chave secreta só vai para a área de transferência, nunca para a tela ou arquivo')
})

teste('pente-fino: compra fora da escala do órgão com o histórico do dinheiro (dono 22/12: "30 mil rosas por R$ 1 milhão", "Segue assim")', async () => {
  const fl = require('./pente-fino-filtro')
  const agora = Date.parse('2026-12-22T12:00:00Z')
  const C = (id, sec, dia, estimado, homologado) => ({ id, sec_nome: sec, dia, estimado, homologado, modalidade: 'Pregão - Eletrônico', cnpj: '12345678000199', ano: 2026, seq: Number(id.slice(1)) })
  const compras = { c1: C('c1', 'Secretaria de Cultura', '2026-11-10', 1e6, 1e6), c2: C('c2', 'Secretaria de Saúde', '2026-02-01', 152e6, 152e6), c3: C('c3', 'Agência Reguladora', '2026-11-01', 31e6, 1.3e6), c4: C('c4', 'Secretaria de Turismo', '2026-03-01', 9e5, 9e5) }
  const vencedores = { c1: { itens: [{ q: 30000, vu: 33.3, d: 'Rosa vermelha natural', un: 'UNIDADE' }], res: [{ nome: 'Flora Ltda' }] }, c2: { itens: [{ q: 19000000, vu: 8, d: 'Água mineral sem gás', un: 'UNIDADE' }], res: [{ nome: 'O Amigão Ltda' }] },
    c3: { itens: [{ q: 4950000, vu: 6.02, d: 'Impressão de jornal', un: 'UNIDADE' }], res: [{ nome: 'Cepal' }] }, c4: { itens: [{ q: 2000, vu: 450, d: 'Rosa vermelha natural', un: 'UNIDADE' }], res: [{ nome: 'Rosas SA' }] } }
  const proprios = fl.itensDoPncp(compras, vencedores)
  const ref = [...proprios, ...[1, 2, 3, 4, 5].flatMap((k) => [{ k: 'un|rosa vermelha', q: 200 + k, vu: 5 + k / 10 }, { k: 'un|agua mineral', q: 1000 + k, vu: 8 }, { k: 'un|impressao jornal', q: 500 + k, vu: 6 }])]
  const pagos = { '2026-05': { linhas: [{ credor: 'O AMIGAO LTDA', ug: 'SAUDE', valor: 20000 }] }, '2026-03': { linhas: [{ credor: 'ROSAS SA', ug: 'TURISMO', valor: 900000 }] } }
  const r = fl.foraDaEscala({ proprios, referencia: ref, pagos, chaveCredor: (n) => fl.sem(n).replace(/\b(ltda|sa)\b/g, '').trim() }, { agora })
  const por = (re) => r.achados.find((a) => re.test(a.titulo))
  assert.ok(por(/Rosa/) && por(/Rosa/).pe === 'contratado' && /30\.000 unidades/.test(por(/Rosa/).detalhe) && por(/Rosa/).regra === 'escala', '30 mil rosas de R$ 1 milhão contratadas: quantidade fora da escala, com o pé do dinheiro')
  const t = r.achados.find((a) => a.orgao === 'Secretaria de Turismo')
  assert.ok(t && t.pe === 'pago' && t.pago === 900000 && t.pagos_meses.length === 1 && /vezes o preço normal/.test(t.detalhe), 'rosa a R$ 450 já paga: preço fora do normal, com cada mês pago')
  assert.ok(!por(/Água/) && !por(/jornal/) && r.nao_bate === 2, 'número do PNCP que não bate com o contratado ou com o que foi pago não vira gasto absurdo (água de 19 milhões, jornal de 4,95 milhões)')
  assert.ok(!fl.itensDoPncp({ x: C('x1', 'S', '2026-11-01', 1e8, 1e8) }, { x: { itens: [{ q: 1, vu: 1e8, d: 'Obras civis públicas' }, { q: 50, vu: 1e6, d: 'Serviço de manutenção predial' }], res: [{ nome: 'A' }] } }).length, 'obra e serviço não entram na comparação por unidade')
  const f = fl.filtrar({ contratos: [{ objeto: 'AQUISICAO DE MEDICAMENTOS', orgao: 'Outros órgãos', valor: 28.59, credor: 'X', assinado: '2026-05-01' }, { objeto: 'LOCAÇÃO DO IMÓVEL NA RUA 10 DE NOVEMBRO, 256', orgao: 'SECRETARIA DE RESSOCIALIZACAO', valor: 241650, credor: 'Y', assinado: '2026-05-01' }] }, { tipo: 'municipio' }, { agora })
  assert.ok(!f.absurdos.length, 'órgão desconhecido e preço de item lido como valor do contrato não viram fora da função (Maceió 22/12); endereço não é quantidade')
  assert.ok(!fl.quantidadeDoObjeto('IMPLANTAÇÃO DE VIAS DUPLAS DA RODOVIA AL-101 NORTE') && !fl.quantidadeDoObjeto('LOCAÇÃO DO IMÓVEL NA RUA 10 DE NOVEMBRO, 256'), '"AL-101" e "Rua 10 de Novembro" não são quantidade')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8'), tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  assert.ok(/pentefino_referencia\/\$\{inst\}/.test(src) && /chaveCredor: portal\.chaveCredor/.test(src), 'a rodada compara com os itens de todos os clientes e cruza com os pagamentos')
  assert.ok(/escala: 'Fora da escala do órgão'/.test(tela) && /Pagamentos à empresa desde a compra/.test(tela) && /'Em que pé está'/.test(tela), 'a tela mostra em que pé está o dinheiro e cada mês pago')
})

teste('pente-fino: peso do gasto no órgão, sem a função do próprio órgão, e mais de um sinal no topo (dono 22/12: "Segue assim")', async () => {
  const fl = require('./pente-fino-filtro')
  const itens = {}
  const orgs = ['SECRETARIA DE ESTADO DO TURISMO', 'DEPARTAMENTO DE ESTRADAS DE RODAGEM', 'GABINETE CIVIL', ...Array.from({ length: 12 }, (_, i) => `SECRETARIA ${i}`)]
  for (const m of ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) itens[m] = orgs.flatMap((o) => [
    [o, 'EMPRESA COMUM LTDA', 'MATERIAL DE CONSUMO', 'MATERIAL DE EXPEDIENTE', 2e6, 10],
    ...(o.includes('TURISMO') ? [[o, 'MOLLITIAM INVESTIMENTOS LTDA', 'INVESTIMENTOS', 'TERRENOS GLEBAS', m === '2026-04' ? 30e6 : 1e6, 1]] : []),
    ...(o.includes('RODAGEM') ? [[o, 'CONSTRUTORA X LTDA', 'INVESTIMENTOS', 'OBRAS PUBLICAS DE USO COMUM DO POVO', 40e6, 5]] : []),
    ...(o.includes('GABINETE') ? [[o, 'PADRAO EVENTOS LTDA', 'OUTROS SERVICOS', 'FESTIVIDADES E HOMENAGENS', 3e6, 4], [o, 'FUNDO FINANCEIRO', 'APORTE', 'APORTE AO FUNDO FINANCEIRO RPPS', 9e6, 1]] : []),
  ])
  const pagos = { '2026-04': { linhas: [{ credor: 'PADRAO EVENTOS LTDA', valor: 15e6 }] } }
  const contratos = [{ credor: 'PADRAO EVENTOS LTDA', valor: 100000, fim: '2027-01-01' }]
  const r = fl.pesoNoOrgao(itens, { pagos, contratos, chaveCredor: (n) => fl.sem(n).replace(/\bltda\b/, '').trim() })
  const t = r.find((x) => /TERRENOS/.test(x.titulo)), g = r.find((x) => /FESTIVIDADES/.test(x.titulo))
  assert.ok(t && t.empresas[0][0] === 'MOLLITIAM INVESTIMENTOS LTDA' && t.sinais === 2 && /só em abr\/2026/.test(t.detalhe), 'terreno no Turismo pesa demais no órgão e o pico do mês soma um sinal')
  assert.ok(g && g.sinais === 2 && /contratos no portal/.test(g.detalhe), 'festa no Gabinete Civil com pago acima do contrato soma dois sinais')
  assert.ok(!r.some((x) => /OBRAS PUBLICAS/.test(x.titulo)) && !r.some((x) => /APORTE|EXPEDIENTE/.test(x.titulo)), 'obra no DER é a função do órgão; aporte a fundo não é compra; gasto comum não entra')
  const f = fl.filtrar({ itens, contratos, pncp: { proprios: [], referencia: [], pagos, chaveCredor: (n) => fl.sem(n).replace(/\bltda\b/, '').trim() } }, { tipo: 'estado' }, { agora: Date.parse('2026-12-22T12:00:00Z') })
  assert.ok(f.absurdos.length >= 2 && f.absurdos[0].sinais >= 2, 'no topo dos gastos absurdos fica quem junta mais de um sinal')
  // PNCP: todos os itens, com a unidade e o preço contratado
  const it = fl.itensDoPncp({ a: { id: 'a', sec_nome: 'S', dia: '2026-11-01' } }, { a: { v: 2, itens: [{ n: 1, q: 10, vu: 100, d: 'Camiseta de algodão', un: 'UNIDADE', ms: 'M' }, { n: 2, q: 500, vu: 40, d: 'Pavimentação asfáltica', un: 'Metro Quadrado', ms: 'S' }, { n: 3, q: 1, vu: 9e6, d: 'Obra de escola', un: 'UNIDADE', ms: 'S' }], res: [{ nome: 'X', n: 1, vuh: 80 }] } })
  assert.ok(it.length === 2 && it[0].k === 'un|camiseta algodao' && it[0].vu === 80 && it[1].k.startsWith('m2|'), 'item com unidade na chave, preço contratado no lugar do previsto, serviço medido em m² entra e obra de 1 unidade não')
  const src = require('fs').readFileSync(__dirname + '/pente-fino.js', 'utf8')
  assert.ok(/const VERSAO_ITENS = 2/.test(src) && /\.slice\(0, 50\)\) \{/.test(src) && /un: curto\(it\.unidadeMedida, 30\)/.test(src) && /ja && ja\.v === VERSAO_ITENS/.test(src) && /outras\.slice\(MAIORES_COM_VENCEDOR\)/.test(src), 'a rodada lê todos os itens de todas as compras do PNCP, com a unidade, e relê as lidas antes')
  assert.ok(/\(vc\.itens \|\| \[\]\)\.slice\(0, 4\)\) if \(it\.vt > 5e8/.test(src) && /\(\(vc && vc\.itens\) \|\| \[\]\)\.slice\(0, 4\)\.map/.test(src), 'os sinais da Mesa continuam olhando só os 4 primeiros itens')
  const tela = require('fs').readFileSync(__dirname + '/../src/telas/PenteFino.tsx', 'utf8')
  assert.ok(/peso: 'Gasto que pesa demais no órgão'/.test(tela) && /\(n0\(y\.sinais\) \|\| 1\) - \(n0\(x\.sinais\) \|\| 1\)/.test(tela) && /Pago mês a mês nesse gasto/.test(tela), 'a tela mostra o peso, os sinais e o pago mês a mês, com mais sinais no topo')
})

teste('robô do computador: conta antes da vírgula fica entre parênteses (dono 22/12: "diretas falhou ... op_Subtraction")', async () => {
  const ps = require('fs').readFileSync(__dirname + '/../robo-computador/robo-portal-al.ps1', 'utf8')
  // no PowerShell a vírgula vem antes do menos: "@(X - 1, Y)" vira "X - (1, Y)" e quebra; tem que ser "@((X - 1), Y)"
  const ruins = ps.split('\n').filter((l) => !/^\s*#/.test(l) && /[)\w]\s*[-+*/]\s*\d+\s*,\s*[(\w$]/.test(l.replace(/'[^']*'|"[^"]*"/g, '')))
  assert.ok(!ruins.length, 'conta sem parênteses antes de vírgula: ' + ruins.join(' | '))
  assert.ok(/foreach \(\$ano in @\(\(\(Get-Date\)\.Year - 1\), \(Get-Date\)\.Year\)\)/.test(ps), 'os anos das diretas e atas: o passado e o atual')
})

teste('pente-fino: pasta abre mesmo com item sem alerta (dono 22/12: Saúde de Maceió pelo Time ADM "Não deu para abrir agora")', async () => {
  const { recortar, resumir } = require('./pente-fino')
  const pf = { lugar: { tipo: 'municipio', nome: 'Maceió' }, itens: [{ area: 'saude', valor: 1000, nivel: 'grave', sec: 'sms', sec_nome: 'Saúde', flags: [{ nome: 'Show', peso: 3 }] }, { area: 'saude', valor: 500, nivel: 'ok', sec: 'sms', sec_nome: 'Saúde' }, { area: 'educacao', valor: 9, sec: 'semed', sec_nome: 'Educação' }] }
  const v = recortar(pf, 'saude')
  assert.ok(v.itens.length === 2 && v.itens.every((i) => Array.isArray(i.flags)) && v.resumo && v.filtro === null, 'o banco não guarda lista vazia: item sem "flags" não derruba a pasta')
  assert.doesNotThrow(() => resumir([{ valor: 1, nivel: 'ok' }], null), 'o resumo aguenta item sem alerta')
})

teste('pente-fino: secretário vê o Fora da curva e os Absurdos só da pasta dele (dono 23/12: "Sim")', () => {
  const { recortar } = require('./pente-fino'), { daPasta, curvaDasPastas } = require('./pente-fino-pastas'), portal = require('./pente-fino-portal')
  const lugar = { tipo: 'municipio', nome: 'Maceió' }, M = 1e6, agora = Date.parse('2026-12-20T12:00:00Z')
  const EDU = 'SECRETARIA MUNICIPAL DE EDUCAÇÃO', SAU = 'FUNDO MUNICIPAL DE SAÚDE', FAZ = 'SECRETARIA MUNICIPAL DE FAZENDA - SEFAZ'
  const pagos = {}
  for (const [k, m] of ['2025-12', ...Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)].entries()) {
    pagos[m] = { linhas: [{ credor: 'ALFA LTDA', ug: SAU, valor: M, n: 1 }, { credor: 'ALFA LTDA', ug: EDU, valor: k === 6 ? 9 * M : M, n: 1 }, { credor: 'BETA SA', ug: FAZ, valor: k === 8 ? 8 * M : M, n: 1 }] }
  }
  const pastas = curvaDasPastas({ pagos, lugar, agora })
  const pf = { lugar, itens: [{ area: 'saude', sec_nome: 'Saúde', valor: 1 }, { area: null, sec_nome: 'Secretaria Municipal de Fazenda - Sefaz', valor: 2 }], curva: { itens: [], fonte: 'Portal' }, curva_pastas: pastas, dinheiro: portal.dinheiroDoPortal({ contratos: [], pagos }),
    filtro: { curva: [{ id: 'c', orgao: SAU }], absurdos: [{ id: 'a1', orgao: SAU }, { id: 'a2', orgao: EDU }, { id: 'a3', orgao: FAZ }], mesa: [{ orgao: EDU }] } }
  const edu = recortar(pf, 'educacao'), sau = recortar(pf, 'saude'), faz = recortar(pf, 'org:x', 'Secretaria Municipal de Fazenda'), chefe = recortar(pf, null)
  const alfa = edu.curva.itens.find((c) => c.credor === 'ALFA LTDA' && c.regra !== 'domina')
  assert.ok(alfa && alfa.valor === 9 * M && alfa.media === M && !JSON.stringify(edu).includes('SAÚDE'), 'Educação: a conta é só com o que ela pagou, sem o dinheiro da Saúde')
  assert.ok(!sau.curva.itens.some((c) => c.regra === 'empresa' || c.regra === 'mes'), 'Saúde não recebe o caso que é da Educação')
  assert.deepStrictEqual([edu, sau, faz].map((v) => v.filtro.absurdos.map((a) => a.id).join()), ['a2', 'a1', 'a3'], 'absurdos: cada um com os seus')
  assert.ok(!edu.filtro.mesa && edu.filtro.curva.length === 0 && sau.filtro.curva.length === 1 && edu.gastos === null && edu.sem_regra === null)
  assert.ok(faz.itens.length === 1 && faz.curva.itens.length && faz.dinheiro.pago.valor === 19 * M, 'pasta sem área conhecida (Fazenda) é achada pelo nome')
  assert.ok([edu, sau, faz, chefe].every((v) => !('curva_pastas' in v)), 'a parte das outras pastas nunca sai do servidor')
  assert.strictEqual(recortar({ ...pf, curva_pastas: undefined }, 'saude').curva, null, 'dado de antes da rodada: sem conta por pasta, não mostra a do governo inteiro')
  // o nome não abre a pasta dos outros
  const q = (nome, area = 'org:x') => daPasta({ area, nome })
  assert.ok(!q('Secretaria Municipal')(FAZ, null) && !q('')(FAZ, null) && !q('Secretaria de Governo')(FAZ, null) && !q('Secretaria de Fazenda')(EDU, 'educacao') && !q('Educação', 'educacao')(FAZ, null))
  assert.ok(q('SEFAZ')(FAZ, null) && q('Secretaria de Fazenda (SEFAZ)')(FAZ, null) && q('Secretaria do Trabalho', 'trabalho')('Secretaria Municipal do Trabalho, Emprego e Economia Solidaria', null))
})

teste('robô do computador: a cada 2 horas os meses recentes, uma vez por dia o ano todo (dono 22/12: "Faz assim")', async () => {
  const e = require('./pente-fino-entrada')
  const agora = Date.parse('2026-12-22T18:00:00Z'), h = 3600e3
  const meses = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']
  const guardados = Object.fromEntries(meses.map((m) => [m, { em: agora - 2 * h }]))
  const lidoHoje = Object.fromEntries(meses.map((m) => [m, { em: agora - 5 * h }]))
  const r1 = e.mesesParaLer(guardados, agora, lidoHoje)
  assert.ok(r1.length < meses.length && r1.includes('2026-12') && r1.includes('2026-11'), 'lido o ano todo há 5 horas: só os meses recentes')
  const r2 = e.mesesParaLer(guardados, agora, { ...lidoHoje, '2026-02': { em: agora - 21 * h } })
  assert.ok(r2.length === meses.length, 'um mês lido há mais de 20 horas: o ano todo volta')
  assert.ok(e.RELER_TUDO_HORAS === 20, 'a releitura do ano todo é uma vez por dia')
  const src = require('fs').readFileSync(__dirname + '/pente-fino-entrada.js', 'utf8')
  assert.ok(/mesesParaLer\(guardados, agora, indice\)/.test(src) && /portal_itens_indice`\)\.get\(\)/.test(src), 'a entrada pede ao robô o ano todo quando chega a hora')
})

/* ---------- 23/12 (dono: "Coloque no app os dados novos e coloque na coleta por SP"): varredura de fontes oficiais */
const NOVAS_23 = { denguebairros: 'dengue_bairros', samu: 'sesau_samu_violencia', gastoaluno: 'siope_indicadores', atendsuas: 'suas_atendimentos', armas: 'sinarm_armas', acidentes: 'renaest_acidentes', leiseca: 'lei_seca', conselhotutelar: 'sipia_conselho_tutelar', saudebairro: 'saude_bairros', ouvidoria: 'ouvidoria_falabr', remedios: 'remedios_estoque', cargadocente: 'trabalho_docente', socioeducativo: 'sinase_adolescentes', estruturabairro: 'bairros_estrutura', pix: 'pix_cidade', bairros: 'bairros_populacao' }
const MCZ = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, ALA = { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' }
const bloco = (d, re) => d.blocos.find((b) => re.test(b.titulo || ''))
teste('Varredura 23/12: cada fonte nova está na coleta de São Paulo, na análise, na tela e na conferência; arquivo grande não derruba o resto', async () => {
  const c = require('./coleta'), ia = require('./ia'), tela = ler('src/telas/DadosTela.tsx'), conf = ler('functions/conferir-paginas.js'), src = ler('functions/coleta.js')
  for (const [q, f] of Object.entries(NOVAS_23)) {
    assert.ok(c.FONTES.some((x) => x.id === f), f); assert.ok(c.SO_DO_BRASIL.includes(f), f + ' em São Paulo')
    assert.deepStrictEqual(c.QUADROS[q], [f]); assert.deepStrictEqual(ia.QUADROS[q], [f])
    assert.ok(tela.includes(`{ id: '${q}', nome: '`) && tela.includes(`${q}: useNo<DadosOficiais>(\`\${base}/${f}\`)`) && conf.includes(`'${q}'`), q + ' na tela')
  }
  for (const f of ['renaest_acidentes', 'suas_atendimentos']) { assert.match(src, new RegExp(`PESADAS = \\[[^\\]]*'${f}'`)); assert.match(src, new RegExp(`SO_COLETA_DIARIA = \\[[^\\]]*'${f}'`)) }
})
teste('Varredura 23/12: armas da Polícia Federal só com meses fechados, contra os mesmos meses do ano anterior', async () => {
  const m = require('./sinarm'); require('./painel-oficial').esquecer()
  const cab = { REGISTROS: 'ANO_EMISSAO;MES_MISSAO;UF;MUNICIPIO;STATUS_REGISTRO;ESPECIE_ARMA;MARCA_ARMA;CALIBRE_ARMA;SEXO;CATEGORIA;TOTAL', PORTES: 'ANO_EMISSAO;MES_MISSAO;UF;MUNICIPIO;TIPO;STATUS;ABRANGENCIA;ESPECIE_ARMA;MARCA_ARMA;CALIBRE_ARMA;SEXO;TOTAL', OCORRENCIAS: 'ANO_OCORRENCIA;MES_OCORRENCIA;UF;MUNICIPIO;ESPECIE_ARMA;MARCA_ARMA;CALIBRE_ARMA;TIPO_OCORRENCIA;MAIS_1000_MIL_HAB;TOTAL' }
  m._paraTeste({ texto: async (u) => {
    const q = u.split('/').at(-2), a = u.match(/(20\d\d)\.csv/)[1], n = a === '2026' ? 4 : 5
    const l = { REGISTROS: (mes, cid, t) => `${a};${mes};AL;${cid}   ;Ativo;Pistola ;X;.380;M;Cidadão ;${t}`, PORTES: (mes, cid, t) => `${a};${mes};AL;${cid};Funcional;Ativo;Estadual;;;;M;${t}`, OCORRENCIAS: (mes, cid, t) => `${a};${mes};AL;${cid};Pistola;X;.380;Furto de Arma de Fogo ;S;${t}` }[q]
    return [cab[q], l('01', 'MACEIÓ', n), l('11', 'MACEIÓ', n), l('12', 'MACEIÓ', 50), l('01', 'ARAPIRACA', 9), ...(q === 'OCORRENCIAS' ? [`${a};01;AL;MACEIÓ;Pistola;X;.380;  ;S;900`] : [])].join('\r\n')
  } })
  const d = await m.coletarSinarm(MCZ, { agora: new Date('2026-12-23T12:00:00Z') })
  assert.ok(d.valor === 8 && d.periodo_rotulo === 'janeiro a novembro de 2026' && d.blocos[0].kpis[0].r === 'armas registradas, 20% a menos que em 2025', JSON.stringify(d.blocos[0]))
  assert.strictEqual(d.blocos[0].kpis[2].v, '8', 'ocorrência sem tipo (carga antiga) fica fora')
  assert.strictEqual((await m.coletarSinarm(ALA, { agora: new Date('2026-12-23T12:00:00Z') })).valor, 17)
})
teste('Terceira leva 23/12: Pix só com mês fechado, contra o mesmo mês do ano anterior; estado soma as cidades', async () => {
  const m = require('./pix-cidade'); require('./painel-oficial').esquecer()
  const l = (AnoMes, Municipio_Ibge, v) => ({ AnoMes, Municipio_Ibge, Municipio: Municipio_Ibge === 2704302 ? 'MACEIÓ' : 'ARAPIRACA', VL_PagadorPF: v, VL_RecebedorPJ: v, QT_PagadorPF: 1, QT_PES_PagadorPF: 10, QT_PES_RecebedorPJ: 5 })
  m._paraTeste({ json: async (u) => { assert.match(u, /DataBase='202511'&\$filter=Estado_Ibge%20eq%2027&/); return { value: [l(202612, 2704302, 1e6), l(202611, 2704302, 3e9), l(202511, 2704302, 2e9), l(202611, 2700300, 1e9)] } } })
  const agora = new Date('2026-12-23T12:00:00Z'), c = await m.coletarPixCidade(MCZ, { agora }), e = await m.coletarPixCidade(ALA, { agora })
  assert.ok(c.valor === 3e9 && c.periodo_rotulo === 'novembro de 2026' && c.blocos[0].kpis[0].r === 'recebidos pelas empresas no mês, 50% a mais que em novembro de 2025' && !c.blocos[0].kpis[0].ruim, JSON.stringify(c))
  assert.ok(e.valor === 4e9 && bloco(e, /CIDADES/).barras.length === 2)
})
teste('Terceira leva 23/12: carga dos professores usa a rede certa (municipal na cidade, estadual no governo) e compara com o ano anterior', async () => {
  const m = require('./trabalho-docente'); require('./painel-oficial').esquecer()
  const cab = ['CO_MUNICIPIO', 'NO_CATEGORIA', 'NO_DEPENDENCIA'], ied = [1, 2, 3, 4, 5, 6].map((k) => `FUN_CAT_${k}`), ird = [1, 2, 3, 4].map((k) => `EDU_BAS_CAT_${k}`)
  m._paraTeste({ arquivo: async (u) => (/2026/.test(u) ? null : u) })
  m._abrir((u, chave) => { const g = /IED/.test(u), a = /2025/.test(u) ? 0 : 1, cs = g ? ied : ird, mk = (dep, vs) => Object.fromEntries([...cab.map((c, i) => [chave.test('UNIDGEO') && c === 'CO_MUNICIPIO' ? 'UNIDGEO' : c, [chave.test('UNIDGEO') ? 'Alagoas' : '2704302', 'Total', dep][i]]), ...cs.map((c, i) => [c, String(vs[i])])]); return [mk('Municipal', g ? [20, 20, 20, 30, 5 - a, 5] : [5, 15, 60, 20]), mk('Estadual', g ? [0, 0, 50, 30, 10, 10] : [5, 35, 50, 10])] })
  const agora = new Date('2026-12-23T12:00:00Z'), c = await m.coletarTrabalhoDocente(MCZ, { agora }), e = await m.coletarTrabalhoDocente(ALA, { agora })
  assert.ok(c.valor === 10 && c.ano === 2025 && /1 ponto a mais que em 2024/.test(c.blocos[0].kpis[0].r) && c.blocos[0].kpis[1].v === '80%', JSON.stringify(c.blocos[0]))
  assert.ok(e.valor === 20 && /rede estadual/.test(e.periodo_rotulo))
})
teste('Terceira leva 23/12: o que tem em cada bairro junta as planilhas; uma fora do ar não derruba, sem escolas ou saúde falha', async () => {
  const m = require('./bairros-estrutura'), po = require('./painel-oficial'); po.esquecer()
  const csv = (cab, ...ls) => [cab, ...ls].map((l) => l.map((x) => `"${x}"`).join(',')).join('\n')
  let semSaude = false
  m._paraTeste({ texto: async (u) => {
    if (/2118711417/.test(u)) return csv(['ESCOLA', 'BAIRRO'], ['A', 'Poço'], ['B', 'Pajuçara'], ['C', 'Não informado'])
    if (/1892473997/.test(u)) { if (semSaude) throw new Error('fora'); return csv(['UNIDADE DE SAÚDE', 'BAIRRO'], ['U', 'Poço']) }
    if (/2072502705/.test(u)) return csv(['PROJETO', 'BAIRRO', 'FASE'], ['P1', 'Poço', 'Em Execução'], ['P2', 'Poço', 'Não Iniciado'])
    if (/132474675/.test(u)) return csv(['ARENINHA', 'BAIRRO', 'STATUS DE EXECUÇÃO DA OBRA'], ['X', 'Poço', 'Inaugurada'], ['Y', 'Poço', 'A Licitar'])
    throw new Error('fora do ar')
  } })
  const d = await m.coletarBairrosEstrutura(MCZ), poco = d.bairros.find((x) => x.nome === 'Poço')
  assert.ok(d.valor === 3 && poco.escolas === 1 && poco.projetos === 2 && d.blocos[0].kpis.some((k) => k.v === '1 de 2'), JSON.stringify(d))
  assert.deepStrictEqual(bloco(d, /SEM UNIDADE DE SAÚDE/).barras, [{ nome: 'Pajuçara', n: 1 }]); assert.deepStrictEqual(bloco(d, /OBRA EM EXECUÇÃO/).barras, [{ nome: 'Poço', n: 1 }])
  semSaude = true; po.esquecer(); await assert.rejects(m.coletarBairrosEstrutura(MCZ), /não abriram/)
})
teste('Terceira leva 23/12: estoque de remédios acha as colunas pelo nome, separa o que vence, e formato desconhecido falha com o cabeçalho', async () => {
  const m = require('./remedios-estoque'), po = require('./painel-oficial'); po.esquecer()
  const usar = (ls, url) => m._paraTeste({ arquivo: async () => ({ url, dia: '2026-08-06' }), linhas: async function* () { yield* ls } })
  usar(['DT_POSICAO_ESTOQUE;SG_UF;CO_MUNICIPIO_IBGE;CO_CNES;NO_FANTASIA;DS_PRODUTO;QT_ESTOQUE;DT_VALIDADE', '2026-08-06;AL;270430;1;UBS A;DIPIRONA;100;2026-09-01', '2026-08-06;AL;270430;1;UBS A;INSULINA;7;2026-07-01', '2026-08-06;AL;270030;2;UBS B;DIPIRONA;50;2027-09-01', '2026-08-06;SP;355030;3;UBS C;DIPIRONA;999;2027-09-01'], 'u1')
  const d = await m.coletarRemediosEstoque(MCZ)
  assert.ok(d.valor === 2 && d.periodo_rotulo === 'posição de 6 de agosto de 2026' && d.blocos[0].kpis[2].v === '1' && d.blocos[0].kpis[3].v === '1', JSON.stringify(d.blocos))
  assert.strictEqual(bloco(await m.coletarRemediosEstoque(ALA), /MAIS UNIDADES/).barras[0].n, 2)
  // 24/12: a base real traz posição antiga, lote repetido e quantidade digitada errado (bilhões): nada disso pode ir para a tela
  const l = (cnes, dia, lote, validade, qtd) => ({ ibge: '270430', cnes, unidade: `UBS ${cnes}`, remedio: 'DIPIRONA', lote, validade, qtd, dia })
  const r = m.resumir([l('1', '2026-06-06', 'A', '2026-07-01', 26638166388), l('1', '2026-06-06', 'A', '2026-07-01', 26638166388), l('1', '2026-05-01', 'B', '2026-05-30', 9), l('2', '2026-06-01', 'C', '2026-01-01', 5), l('3', '2025-01-01', 'D', '2026-07-01', 5)], MCZ, {})
  assert.deepStrictEqual(r.blocos[0].kpis.map((k) => k.v), ['1', '2', '1', '1']); assert.ok(!/26638166388|26\.638/.test(JSON.stringify(r)))
  assert.ok((await m.coletarRemediosEstoque({ ...MCZ, codigo: '2799999' })).so_outro, 'cidade que não mandou o estoque não vira zero')
  // 24/12: o arquivo real vem em Latin-1; o leitor entrega um byte por letra e o nome sai com acento nos dois casos
  for (const [i, cod] of ['latin1', 'utf8'].entries()) {
    po.esquecer(); usar(['DT_POSICAO_ESTOQUE;CO_MUNICIPIO_IBGE;CO_CNES;DS_PRODUTO;QT_ESTOQUE;DT_VALIDADE', '20260606;270430;1;ÁCIDO FÓLICO;10;2026/07/01'].map((x) => Buffer.from(x, cod).toString('latin1')), `ac${i}`)
    const a = await m.coletarRemediosEstoque(MCZ)
    assert.ok(/^ácido fólico$/i.test(bloco(a, /VENCE EM 90/).barras[0].nome) && a.periodo_rotulo === 'posição de 6 de junho de 2026', JSON.stringify(a))
  }
  po.esquecer(); usar(['a;b;c', '1;2;3'], 'u2'); await assert.rejects(m.coletarRemediosEstoque(MCZ), /cabeçalho: a \| b \| c/)
})
teste('Terceira leva 23/12: SINASE com as tabelas fechando no total do estado', async () => {
  const { UFS, coletarSinase } = require('./sinase')
  for (const d of Object.values(UFS)) for (const l of [['internacao', 'provisoria', 'sancao', 'semiliberdade'], ['meninos', 'meninas'], ['preto', 'pardo', 'branco', 'indigena'], ['frequencia', 'irregular', 'fora_escola']]) assert.strictEqual(l.reduce((t, k) => t + d[k], 0), d.total, l.join())
  assert.strictEqual((await coletarSinase(MCZ)).blocos[0].kpis[1].v, '31,4%')
})
teste('Quarta leva 24/12: saúde por bairro fecha com os totais do relatório da Secretaria', async () => {
  const { CIDADES, coletarSaudeBairros } = require('./saude-bairros')
  for (const c of Object.values(CIDADES)) {
    const s = (k) => c.bairros.reduce((t, b) => t + b[k], 0)
    assert.strictEqual(s(2) + c.bebes.sem_bairro, c.bebes.total); assert.strictEqual(s(3) + c.hanseniase.sem_bairro, c.hanseniase.casos)
    assert.ok(c.bairros.every((b) => b[4] <= b[3] && b[1] >= 1 && b[1] <= c.distritos.length) && new Set(c.bairros.map((b) => b[0])).size === c.bairros.length)
  }
  const d = await coletarSaudeBairros(MCZ)
  assert.deepStrictEqual(bloco(d, /BEBÊS/).barras[0], { nome: 'Benedito Bentes', n: 110 }); assert.strictEqual(d.blocos[0].kpis[2].v, '83,8%')
  assert.ok((await coletarSaudeBairros({ tipo: 'municipio', codigo: '2700300', nome: 'Arapiraca', uf: 'AL' })).so_outro)
})
teste('Quarta leva 24/12: ouvidoria só com mês fechado, pelo lugar do problema, contra os mesmos meses; janeiro mostra o ano anterior', async () => {
  const m = require('./ouvidoria'), po = require('./painel-oficial'); po.esquecer()
  const cab = 'data registro;município manifestação;uf do município manifestação;tipo manifestação;nome órgão;município do órgão;assunto;dias para resolução;dias de atraso;esfera'
  const l = (data, cid, tipo, org, cidOrg, assunto, dias, esf) => `${data};${cid};AL;${tipo};${org};${cidOrg};${assunto};${dias};;${esf}`
  const anos = { 2025: [cab, l('05/11/2025', 'MACEIÓ', 'Reclamação', 'INSS', 'BRASÍLIA', 'Benefícios', 10, 'Federal'), l('05/12/2025', 'MACEIÓ', 'Reclamação', 'INSS', 'BRASÍLIA', 'Benefícios', 10, 'Federal')],
    2026: [cab, l('05/11/2026', 'MACEIÓ', 'Reclamação', 'Prefeitura Municipal', 'MACEIÓ', 'Buraco', 4, 'Municipal'), l('06/11/2026', 'MACEIÓ', 'Denúncia', 'INSS', 'BRASÍLIA', 'Benefícios', 30, 'Federal'), l('07/11/2026', 'PENEDO', 'Elogio', 'INMEQ', 'MACEIÓ', 'Balança', 2, 'Estadual'), l('01/12/2026', 'MACEIÓ', 'Reclamação', 'INSS', 'BRASÍLIA', 'Benefícios', 1, 'Federal'), '03/11/2026;RECIFE;PE;Reclamação;INSS;BRASÍLIA;X;1;;Federal'] }
  let gerado = 202612
  m._paraTeste({ abrir: async () => ({ anos: { 2025: 2025, 2026: 2026 }, gerado }), linhas: async function* (a) { yield* anos[a] } })
  const agora = new Date('2026-12-24T12:00:00Z'), c = await m.coletarOuvidoria(MCZ, { agora }), e = await m.coletarOuvidoria(ALA, { agora })
  assert.ok(c.valor === 2 && c.periodo_rotulo === 'janeiro a novembro de 2026' && /100% a mais que em 2025/.test(c.blocos[0].kpis[1].r) && c.blocos[0].kpis[2].v === '1', JSON.stringify(c.blocos))
  assert.ok(e.valor === 3 && e.blocos[0].kpis[2].v === '1' && bloco(e, /CIDADES/).barras.length === 2)
  gerado = 202701; po.esquecer(); assert.strictEqual((await m.coletarOuvidoria(MCZ, { agora: new Date('2027-01-05T12:00:00Z') })).periodo_rotulo, 'janeiro a dezembro de 2026')
  anos[2026][0] = 'a;b;c'; po.esquecer(); await assert.rejects(m.coletarOuvidoria(MCZ, { agora }), /mudou \(sem data/)
})
teste('Quinta leva 24/12: conselho tutelar tem todo estado e todo mês, e compara só os mesmos meses', async () => {
  const d = require('./sipia-dados'), { coletarSipia } = require('./sipia'), cru = Object.keys(d.meses.AL)
  assert.strictEqual(Object.keys(d.meses).length, 27)
  for (const m of Object.values(d.meses)) assert.ok(Object.keys(m).join() === cru.join() && Object.values(m).every((v) => v.length === d.categorias.length && v.every(Number.isInteger)))
  assert.ok(cru.every((a, i) => !i || Number(a) - Number(cru[i - 1]) === 1 || (a.endsWith('01') && cru[i - 1].endsWith('12'))), 'mês faltando')
  assert.deepStrictEqual(d.meses.AL[202611], [151, 18, 89, 41, 0, 0, 0])
  const a = await coletarSipia(ALA), k = a.blocos[0].kpis
  assert.ok(a.valor === 3792 && k[0].antes.v === 2879 && /32% a mais que em 2025/.test(k[0].r) && k[1].v === '299' && k[1].antes.v === 196, JSON.stringify(k))
  assert.ok((await coletarSipia({ tipo: 'estado', codigo: '99', nome: 'X', uf: 'XX' })).so_outro)
})
teste('Segunda leva 23/12: Lei Seca lê a aba do ano, não deixa aba nova copiada pela metade apagar mês lido e soma recusa, multa e prisão', async () => {
  const m = require('./lei-seca'); require('./painel-oficial').esquecer()
  const cab = '"Ano","Mês","Ações Lei Seca","Veículos Abordados","Testes de Alcoolemia Realizados","Recusas ao teste de alcoolemia","ADM (nível etílico","Prisões em flagrante","Veículos removidos aos pátios\n","CNHs","CRLVs","Situações","Infrações de Trânsito"'
  const jan = '"2024","Jan ","20","2.773","2.843","35","14","16","108","2","0","96","404"', aba = (n, g) => `items.push({name: "${n}", pageUrl: "x", gid: "${g}"})`
  m._paraTeste({ texto: async (u) => (/htmlview/.test(u) ? aba('MENSAL 2024', 1) + aba('2024', 2) + aba('2025', 3) : /gid=2$/.test(u) ? [cab, jan, '"2024","Mar","42","2121","2322","31","20","13","200","1","0","64","833"', '"","Total","62","1","1","1","1","1","1","1","1","1","1"'].join('\n') : [cab, jan.replace('"35"', '"999"'), '"2024","Nov","","","","","","","","","","",""'].join('\n')) })
  const d = await m.coletarLeiSeca(MCZ)
  assert.ok(d.valor === 129 && d.ano === 2024 && d.periodo_rotulo === 'janeiro a março de 2024, estado inteiro' && d.blocos[0].kpis[0].v === '5.165', JSON.stringify(d))
  assert.deepStrictEqual(bloco(d, /MÊS A MÊS/).barras.map((x) => [x.nome, x.n]), [['Janeiro', 65], ['Março', 64]])
  assert.ok((await m.coletarLeiSeca({ ...MCZ, uf: 'PE' })).so_outro)
})
teste('Varredura 23/12: CRAS, CREAS e Centro POP só do estado certo (população 27xxxx de outra cidade não entra), acompanhamento em média por mês', async () => {
  const m = require('./suas-atendimentos'); require('./painel-oficial').esquecer()
  const l = (o) => ({ mes: '1', IBGE: '270430', municipio: "'MACEIO'", 'Município': 'Maceió', NU_IDENTIFICADOR: 'a', nome_unidade: "'CRAS POÇO'", a1: '10', c1: '100', c6: '3', ...o })
  const cras = [l({}), l({ mes: '2', a1: '20' }), l({ IBGE: '210530', 'Município': 'Imperatriz', NU_IDENTIFICADOR: 'z', c1: '999' }), l({ IBGE: '270030', 'Município': 'Arapiraca', NU_IDENTIFICADOR: 'b', c1: '7' })]
  const p = m.acharPlanilhas('<a href="https://r/2024/RMA_CRAS_Criterios_2024_x.xlsx"><a href="https://r/2025/RMA_CRAS_Criterios_2025_x.xlsx"><a href="https://r/RMA_CREAS_criterios_2025_y.xlsx">')
  assert.ok(p.cras.ano === 2025 && p.creas.ano === 2025 && !p.pop)
  const d = m.resumir({ cras }, MCZ, 2025), e = m.resumir({ cras }, ALA, 2025)
  assert.ok(d.valor === 200 && bloco(d, /^CRAS/).kpis[1].v === '15' && bloco(d, /EM CADA CRAS/).barras[0].nome === 'Cras Poço'.replace('Cras', 'CRAS'), JSON.stringify(d.blocos))
  assert.deepStrictEqual(bloco(e, /POR CIDADE/).barras.map((x) => x.nome), ['Maceió', 'Arapiraca'])
})
teste('Varredura 23/12: dengue por distrito lê o gráfico, confere a soma e usa o ano anterior quando a página do ano não existe', async () => {
  const m = require('./dengue-bairros'); require('./painel-oficial').esquecer()
  assert.strictEqual(m.acharBoletim('<a href="https://p/Boletim-ate-SE-9.pdf"><a href="https://p/Boletim-ate-a-SE-53.pdf"><a href="https://p/Infografico-21-Dengue.pdf">').se, 53)
  const p = (pagina, x, y, s) => ({ pagina, x, y, s })
  const graf = (v) => v.flatMap((n, i) => [p(1, 315, 230 - i * 13, `${i + 1}º`), p(1, 400, 230 - i * 13, String(n))])
  const pdf = (v) => [p(1, 60, 752, 'Boletim Epidemiológico - N° 29, Dezembro/2025'), p(1, 238, 698, '(SE) 1 A 53'), p(1, 309, 259, 'Gráfico 3 - casos prováveis de dengue por'), p(1, 309, 249, 'Distrito Sanitário, Maceió'), ...graf(v), p(1, 53, 142, 'No mesmo período de 2024 registraram-se 7.340'), p(2, 43, 639, 'Total 2.772 26 2.746 0'), p(4, 40, 525, 'hab. Entre os bairros destacam-se: Centro (1459,11/100'), p(4, 40, 514, 'mil hab.), Pitanguinha (887,76/100 mil hab)')]
  const d = m.lerBoletim(pdf([269, 257, 251, 228, 427, 306, 754, 137]))
  assert.ok(d.dengue === 2772 && d.graves === 26 && d.antes === 7340 && d.se === 53 && d.distDengue[0].nome === '7º distrito' && d.destaques[0][0].n === 1459, JSON.stringify(d))
  assert.strictEqual(m.lerBoletim(pdf([1, 2, 3, 4, 5, 6, 7, 8])).distDengue, null, 'gráfico que não soma o total não entra')
  const pedidas = []
  m._paraTeste({ pagina: async (u) => { pedidas.push(u); return /2026$/.test(u) ? '' : '<a href="https://p/Boletim-ate-a-SE-53.pdf">' }, pdf: async () => d })
  const r = await m.coletarDengueBairros(MCZ, { agora: new Date('2026-12-23T12:00:00Z') })
  assert.ok(pedidas.length === 2 && r.valor === 2772 && /último boletim por distrito/.test(r.aviso) && r.periodo_rotulo === 'semanas 1 a 53 de 2025')
  assert.ok((await m.coletarDengueBairros({ tipo: 'municipio', codigo: '2611606', nome: 'Recife', uf: 'PE' })).so_outro)
})
teste('Varredura 23/12: boletins de violência da SESAU e SAMU (só Maceió e Arapiraca têm central)', async () => {
  const m = require('./saude-boletins-al'); require('./painel-oficial').esquecer()
  const txt = 'da série histórica de 2021 a 2025 (Mapa 1). sendo os municípios com os maiores números de registros por residência, em ordem decrescente: Maceió (1.744), Arapi- raca (384), Marechal Deodoro (193) e Teotônio Vilela (138) (Mapa 2).'
  const d = m.lerCidades(txt)
  assert.deepStrictEqual([d.de, d.ate, d.cidades.map((c) => c.nome).join(), d.cidades[0].n], [2021, 2025, 'Maceió,Arapiraca,Marechal Deodoro,Teotônio Vilela', 1744])
  assert.throws(() => m.lerCidades('texto sem lista'), /mudou de formato/)
  m._paraTeste({ pagina: async () => '<a href="https://s/uploads/2025/05/BOLETIM-MAIO-LARANJA.pdf"><a href="https://s/uploads/2026/05/BOLETIM-EPIDEMIOLOGICO-MAIO-LARANJA-OF.pdf">', pdf: async (u) => { assert.match(u, /2026\/05/); return d } })
  const r = await m.coletarSaudeBoletinsAl(MCZ)
  assert.ok(r.valor === 14604 && /1\.744/.test(JSON.stringify(r.blocos)) && !/Arapiraca \(m/.test(JSON.stringify(r.blocos[0])))
  assert.strictEqual((await m.coletarSaudeBoletinsAl(ALA)).valor, 14604 + 6712)
})
teste('Varredura 23/12: SIOPE não mostra campo zerado como gasto zero e compara com as cidades; população por bairro soma certo', async () => {
  const s = require('./siope'), b = require('./bairros-populacao'); require('./painel-oficial').esquecer()
  const i = (c, v) => ({ COD_EXIB: c, VAL_INDI: String(v) })
  s._paraTeste({ buscar: async (ano, p, uf, f) => (/Municipal/.test(f) ? [{ COD_MUNI: 270430, NOM_MUNI: 'Maceió', VAL_INDI: '15864' }, { COD_MUNI: 270030, NOM_MUNI: 'Arapiraca', VAL_INDI: '17000' }, { COD_MUNI: 1, NOM_MUNI: 'Zerada', VAL_INDI: '0' }] : ano === 2025 && p === 6 ? [i('1.1', 25.21), i('1.2', 60), i('4.8', 15864.08), i('4.3', 0)] : ano === 2026 && p === 4 ? [i('1.1', 24.12)] : []) })
  const d = await s.coletarSiope(MCZ, { agora: new Date('2026-12-23T12:00:00Z') })
  assert.ok(d.valor === 15864 && d.blocos[0].kpis[1].ruim && !bloco(d, /2026, ATÉ O 4/).kpis[0].ruim && !JSON.stringify(d.blocos).includes('Ensino médio') && /2ª de 2/.test(bloco(d, /CIDADES DO ESTADO/).nota), JSON.stringify(d.blocos))
  const csv = ['"Nº","BAIRRO","SEXO","FAIXA ETÁRIA","POPULAÇÃO"', ...Array.from({ length: 25 }, (_, k) => `"${k}","Bairro ${k}","Feminino","1 a 4 anos","4.000"\n"${k}","Bairro ${k}","Masculino","70 anos ou mais","1000"`)].join('\n')
  const l = b.lerCsv(csv)
  assert.ok(l.length === 25 && l[0].total === 5000 && l[0].mulheres === 4000 && l[0].criancas === 4000 && l[0].idosos === 1000)
  assert.throws(() => b.lerCsv(csv.split('\n').slice(0, 9).join('\n')), /incompleta/)
})
teste('Varredura 23/12: acidentes do RENAEST com o mesmo período do ano anterior, bairro e não baixa o mesmo arquivo de novo', async () => {
  const m = require('./renaest'); require('./painel-oficial').esquecer()
  assert.strictEqual(m.maisNovo({ result: { resources: [{ name: 'RENAEST - Mensal - 12-2025', url: 'https://d/a.zip' }, { name: 'RENAEST - Mensal - 07-2026', url: 'https://d/b.zip' }] } }).mes, '2026-07')
  const cab = 'num_acidente;data_acidente;uf_acidente;ano_acidente;mes_acidente;codigo_ibge;dia_semana;fase_dia;tp_acidente;bairro_acidente;qtde_acidente;qtde_feridosilesos;qtde_obitos'
  let lidas = 0
  m._paraTeste({ bairros: async () => ({ bairros: [{ nome: 'Jatiúca' }] }), arquivo: async () => ({ mes: '2026-07', url: 'https://d/b.zip' }), linhas: async function* () { lidas++; yield cab; yield '1;x;AL;2026;02;2704302;SEXTA-FEIRA;NOITE;COLISAO;JATIUCA;1;2;1'; yield '2;x;AL;2026;03;2704302;SEXTA-FEIRA;NOITE;COLISAO;NAO INFORMADO;1;2;0'; yield '3;x;AL;2025;03;2704302;SEXTA-FEIRA;MANHA;COLISAO;POCO;1;2;0'; yield '4;x;AL;2025;11;2704302;SEXTA-FEIRA;MANHA;COLISAO;POCO;1;2;0'; yield '5;x;AL;2026;03;2700300;SABADO;MANHA;QUEDA;;1;0;1' } })
  const d = await m.coletarRenaest(MCZ)
  assert.ok(d.valor === 2 && d.acidentes_antes === 1 && d.mortes === 1 && d.periodo_rotulo === 'janeiro a março de 2026' && /50% dos acidentes/.test(bloco(d, /BAIRROS COM MAIS ACIDENTES/).nota), JSON.stringify(d))
  assert.strictEqual(bloco(d, /BAIRROS COM MAIS ACIDENTES/).barras[0].nome, 'Jatiúca', 'nome do bairro com acento')
  // ano que chegou pela metade não vira "caiu 86%": fica o último ano completo, com aviso
  const x = (ano, n) => ({ ano, mes: 12, cod: '2704302', dia: 'SABADO', fase: 'NOITE', tipo: 'QUEDA', bairro: 'POCO', n, feridos: 0, mortes: 1 })
  const p = m.resumir([x(2023, 1815), x(2024, 1487), x(2025, 203)], MCZ)
  assert.ok(p.ano === 2024 && p.valor === 1487 && p.acidentes_antes === 1815 && /registros de 2025 ainda não chegaram inteiros/.test(p.aviso) && bloco(p, /ANO A ANO/).barras[2].nome === '2025 (incompleto)', JSON.stringify(p))
  const igual = await m.coletarRenaest(MCZ, { antigo: { ...d, coletado_em: 1 } })
  assert.ok(lidas === 1 && igual.valor === 2 && !('coletado_em' in igual))
})
teste('Varredura 23/12: Sinesp mostra suicídio, morte no trânsito e a esclarecer por cidade, desaparecidos só no estado', async () => {
  const s = require('./sinesp')
  for (const k of ['suicidio', 'transito', 'esclarecer']) assert.ok(s.DA_CIDADE.includes(k) && s.INDS.includes(k))
  assert.ok(s.INDS.includes('desaparecidas') && !s.DA_CIDADE.includes('desaparecidas'))
  assert.ok(!s.PARTES_CVLI.some((k) => ['suicidio', 'transito', 'esclarecer'].includes(k)), 'não entram na conta das mortes violentas')
})

teste('pente-fino cruzado: regras fixas por empresa e pasta, sem IA; um fato é "de olho", dois são grave (dono 23/12)', () => {
  const F = require('./pente-fino-cruzado'), SES = 'SECRETARIA DE ESTADO DA SAÚDE', agora = Date.parse('2026-04-15T12:00:00Z')
  const l = (credor, valor, ug = SES) => ({ credor, ug, valor, n: 2 }), igual = (...linhas) => Object.fromEntries(['2026-01', '2026-02', '2026-03'].map((m) => [m, { linhas }]))
  const pagos = igual(l('HOSPITAL ALFA LTDA', 3e6), l('BETA COMERCIO LTDA', 300e3), l('GAMA SERVICOS LTDA', 500e3), l('DELTA OBRAS LTDA', 900e3), l('EPSILON LTDA', 700e3), l('INATIVOS E PENSIONI', 9e6), l('FUNDO MUNI SAUDE X', 9e6), l('MARIA DE SOUZA', 90e3), l('ZETA LTDA', 10e3))
  const itens = { '2026-01': [[SES, 'HOSPITAL ALFA LTDA', 'DESPESAS DE EXERCICIOS ANTERIORES', 'LOCAÇÃO DE BENS IMÓVEIS DEA', 3e6, 1], [SES, 'DELTA OBRAS LTDA', 'DESPESAS DE EXERCICIOS ANTERIORES', 'LOCAÇÃO DE BENS IMÓVEIS DEA', 900e3, 1]] }
  const ct = (credor, numero, valor, fim = '2026-12-31', ini = '2025-01-01') => ({ credor, numero, orgao: SES, ini, fim, valor, objeto: 'x' })
  const beta = ct('BETA COMERCIO LTDA', '7', 200e3)
  // o portal repete o mesmo contrato em cada ano: conta uma vez só; contrato de poucos reais é erro de digitação e não serve de conta
  const contratos = [beta, { ...beta }, { ...beta }, ct('GAMA SERVICOS LTDA', '8', 9e6), ct('DELTA OBRAS LTDA', '9', 9e6), ct('EPSILON LTDA', '10', 300, '2025-10-20')]
  const r = F.casosCruzados({ pagos, itens, contratos }, { agora }), de = (n) => r.casos.find((c) => c.credor.startsWith(n))
  assert.strictEqual(r.fichas, 5, 'folha, fundo público, pessoa física e valor pequeno ficam fora')
  assert.deepStrictEqual([de('HOSPITAL').nivel, de('HOSPITAL').sinais], ['grave', ['exercicio_anterior', 'sem_contrato', 'domina']])
  assert.deepStrictEqual([de('BETA').nivel, de('BETA').sinais], ['grave', ['acima']], 'recebeu 4,5 vezes o contrato')
  assert.strictEqual(de('GAMA'), undefined, 'contrato que cobre o pago não vira caso')
  assert.deepStrictEqual([de('DELTA').nivel, de('DELTA').sinais], ['atencao', ['exercicio_anterior']], 'um fato comum sozinho não é grave')
  assert.deepStrictEqual([de('EPSILON').nivel, de('EPSILON').sinais], ['atencao', ['vencido']], 'contrato acabado há menos de 1 ano fica de olho')
  assert.ok(/Recebeu R\$ 9 mi desta pasta: R\$ 3 mi \(33% do que recebeu\) saíram como despesa de anos anteriores/.test(de('HOSPITAL').texto), de('HOSPITAL').texto)
  // empresa que já tem caso na pasta: o alerta entra nele, o grave que existia fica, e os dois se cruzam na regra do grave
  const pasta = () => ({ chave: 'saude', nome: 'Saúde', area: 'saude' })
  const caso = (fornecedor, flag) => ({ id: fornecedor, origem: 'pagamentos', sec: 'saude', fornecedor, extra: [{ peso: 1, texto: 'x', ...flag }] })
  const velho = caso('BETA COMERCIO LTDA', { nome: 'Compra picada', nivel: 'grave', tipo: 'picado' }), delta = caso('DELTA OBRAS LTDA', { nome: 'Empresas do mesmo dono', nivel: 'atencao', tipo: 'dono' }), compras = [velho, delta]
  const n = F.juntarCruzados(compras, r, { pasta, agora })
  assert.deepStrictEqual(n, { novos: 2, somados: 2, pastas: 0 })
  assert.ok(velho.extra.length === 2 && velho.extra[0].nivel === 'grave' && delta.extra.some((f) => f.nivel === 'grave') && compras.length === 4)
  assert.ok(new Set(compras.map((c) => c.id)).size === compras.length)
  // a pasta que paga muita dívida de anos anteriores vira um caso só
  const p = F.casosCruzados({ pagos: igual(l('HOSPITAL ALFA LTDA', 90e6)), itens: { '2026-01': [[SES, 'HOSPITAL ALFA LTDA', 'DESPESAS DE EXERCICIOS ANTERIORES', '', 90e6, 1]] }, contratos }, { agora }).pastas
  assert.ok(p.length === 1 && p[0].nivel === 'grave' && p[0].empresas === 1)
  // dono 23/12 ("achando muito pouco pro Estado todo, bilhões"): fatos de muito dinheiro que são graves sozinhos
  const so = (nome, x) => F.casosCruzados({ pagos: igual(l(nome, 3e6), l('OUTRA LTDA', 30e6)), itens: x.itens || {}, contratos: [ct('OUTRA LTDA', '1', 900e6), ...(x.contratos || [])] }, { agora }).casos.find((c) => c.credor === nome)
  assert.strictEqual(so('CAPA SISTEMAS LTDA', { contratos: [ct('CAPA SISTEMAS LTDA', '2', 90e6, '2024-01-06', '2022-01-01')] }).nivel, 'grave', 'milhões mais de 1 ano depois do fim do contrato')
  assert.strictEqual(so('ALFA MATERIAIS LTDA', {}).nivel, 'grave', 'R$ 5 mi ou mais sem contrato encontrado')
  assert.deepStrictEqual([so('NORTE SUL OBRAS LTDA', { contratos: [ct('NORTE SUL ENGENHARIA E OBRAS SA', '3', 90e6)] })].map((c) => [c.nivel, /nome parecido/.test(c.texto)])[0], ['atencao', true], 'nome parecido na lista: fica de olho')
  assert.strictEqual(so('INSTITUTO BETA', { itens: { '2026-01': [[SES, 'INSTITUTO BETA', 'SUBVENCOES SOCIAIS', 'x', 9e6, 1]] } }).nivel, 'atencao', 'convênio não passa pela lista de contratos')
  const uma = F.casosCruzados({ pagos: { '2026-02': { linhas: [l('LIVROS LTDA', 3e6), l('OUTRA LTDA', 30e6)] } }, contratos: [ct('LIVROS LTDA', '4', 9e6), ct('OUTRA LTDA', '1', 900e6)] }, { agora }).casos.find((c) => c.credor === 'LIVROS LTDA')
  assert.deepStrictEqual([uma.nivel, uma.sinais, uma.tipo], ['atencao', ['de_uma_vez'], null], 'milhões de uma vez só: de olho, nunca grave sozinho')
})

teste('pente-fino: Maceió relê todos os meses uma vez por dia, e mês que voltar vazio não apaga o guardado (dono 23/12: "não é só uma vez e deixar pra lá")', async () => {
  const pt = require('./pente-fino-portal'), agora = Date.parse('2026-12-15T12:00:00Z')
  let lidos = 0, linhas = [{ x: 1 }]
  const buscar = async (u) => ({ ok: true, json: async () => { if (!String(u).includes('credores_pago')) return []; lidos++; return linhas } })
  const lugar = { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, roda = (cachePagos) => { lidos = 0; return pt.coletarPortal(lugar, { buscar, agora, ate: Date.now() + 60e3, cachePagos, cacheAntes: Object.fromEntries(['06', '07', '08', '09', '10', '11'].map((m) => [`2025-${m}`, { linhas: [] }])) }) }
  const com = (em, l) => Object.fromEntries(Object.entries(um.pagos).map(([m, x]) => [m, { ...x, em, linhas: l }]))
  const um = await roda({})
  assert.strictEqual(Object.keys(um.pagos).length, 13, 'dez/2025 a dez/2026'); assert.strictEqual(lidos, 13)
  await roda(com(agora - 3600e3, [{ credor: 'A', ug: 'B', valor: 1, n: 1 }])); assert.strictEqual(lidos, 2, 'lido há 1 hora: só o mês atual e o anterior')
  linhas = []
  const r = await roda(com(agora - 30 * 3600e3, [{ credor: 'A', ug: 'B', valor: 1, n: 1 }])); assert.strictEqual(lidos, 13, 'lido ontem: todos de novo')
  assert.strictEqual(r.pagos['2026-01'].linhas.length, 1, 'mês que voltou vazio fica com a leitura guardada')
})

teste('pente-fino: a rodada não chama IA nenhuma e o job não leva a chave (dono 23/12: "desligue a ia, não usaremos mais pra o pente fino")', () => {
  const ler = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8')
  for (const f of fs.readdirSync(__dirname).filter((x) => /^pente-fino.*\.js$/.test(x) && x !== 'pente-fino.js')) assert.ok(!/gemini|generativelanguage|anthropic|require\('\.\/ia'\)/i.test(ler(f)), `${f} chama IA`)
  const s = ler('pente-fino.js')
  assert.ok(!/comLimite|lerJson|gemini/i.test(s), 'pente-fino.js chama IA')
  // "Mais explicação" sai das regras, com os números do caso
  const { explicarPelasRegras: ex } = require('./pente-fino-explica')
  const caso = { id: 'a', origem: 'pagamentos', objeto: 'Pagamentos a X LTDA', sec_nome: 'Saúde', valor: 2e6, contratado: 1e6, fornecedor: 'X LTDA', orgaos: [{ nome: 'SESAU', valor: 2e6 }], n_orgaos: 1, flags: [{ nome: 'Só tem contrato que já acabou', nivel: 'grave', texto: 'Acabou em 2022.' }] }
  const g = { elemento: 39, nome: 'Serviços', valor: 5e6, por_habitante: 10, mediana: 4, sinais: ['subiu'], explica: null }
  const e = ex({ itens: [caso], gastos: { ano: 2025, grupo: 'as capitais', itens: [g] } }, 'a').explicacao
  assert.ok(/R\$\s2\.000\.000/.test(e.resumo) && /200%/.test(e.comparacao) && /aditivo de prazo/.test(e.o_que_pedir[0]) && e.por_que_atencao[0].includes('Acabou em 2022') && e.o_que_fazer[0].quem === 'Saúde')
  assert.ok(/R\$\s10 por habitante/.test(ex({ itens: [], gastos: { ano: 2025, grupo: 'as capitais', itens: [g] } }, 'g:39').explicacao.comparacao) && ex({ itens: [] }, 'z') === null)
  for (const f of ['publicar-coleta-sp.sh', '../.github/workflows/pente-fino.yml']) assert.ok(!/GEMINI/.test(ler(f)), `${f} leva a chave`)
  assert.ok(/juntarCruzados\(doPortal\.compras/.test(s), 'a rodada usa o pente-fino cruzado')
})

;(async () => {
  let falhas = 0
  for (const [nome, fn] of testes) {
    try { await fn(); console.log(`ok   ${nome}`) } catch (x) { falhas++; console.log(`FALHOU ${nome}\n       ${x.message}`) }
  }
  console.log(falhas ? `\n${falhas} trava(s) falharam.` : `\nTodas as ${testes.length} travas passaram.`)
  process.exit(falhas ? 1 : 0)
})()
