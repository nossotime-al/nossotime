/* Travas dos cortes de gasto do Google Cloud (dono 22/12: "Aplicar os 4"). Sem banco e sem internet: carrega os módulos com
 * pacotes de mentira e confere que o gasto não volta.
 *  1. Cliente de teste (robô de telas) não paga leitura do Gemini de novo e não roda a coleta pelo "Atualizar".
 *  2. O texto da análise leva só os números (sem vazios nem marcas internas) e o banco do painel reaproveita a resposta do dia.
 *  3. A leitura do computador só pede rodada do filtro quando o dado mudou, e no máximo a cada 6 horas.
 * Rodar: node functions/testar-custo.js */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const Module = require('module')

// banco de mentira em memória
const banco = new Map()
const ref = (p) => ({
  get: async () => ({ val: () => (banco.has(p) ? JSON.parse(JSON.stringify(banco.get(p))) : null), exists: () => banco.has(p) }),
  set: async (v) => { banco.set(p, v) },
  child: (c) => ref(`${p}/${c}`),
  transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) },
})
const db = { ref }
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => db, { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  'adm-zip': function AdmZip() {},
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) {
  if (Object.prototype.hasOwnProperty.call(falsos, pedido)) return falsos[pedido]
  return carregar.call(this, pedido, ...resto)
}

let leiturasPagas = 0
global.fetch = async () => { leiturasPagas++; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }) } }
process.env.GEMINI_CHAVE = 'teste'

const ler = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8')

;(async () => {
  const ia = require('./ia')

  // 1. cliente de teste
  assert.ok(ia.ehClienteTeste('robo-teste') && ia.ehClienteTeste('cliente-teste-prefeitura'), 'cliente de teste não reconhecido')
  assert.ok(!ia.ehClienteTeste('prefeitura-maceio') && !ia.ehClienteTeste('estado-al') && !ia.ehClienteTeste('testemunha'), 'cliente real tratado como teste')
  await ia.comLimite('robo-teste', 'pergunta', 100, true, { parte: 'analise' })
  await ia.comLimite('robo-teste', 'outra pergunta', 100, true, { parte: 'analise' })
  await ia.comLimite('robo-teste', 'mais uma', 100, true, { parte: 'analise' })
  assert.strictEqual(leiturasPagas, 1, `cliente de teste pagou ${leiturasPagas} leituras do Gemini (o certo é 1 a cada 30 dias por tipo)`)
  await ia.comLimite('prefeitura-maceio', 'pergunta', 100, true, { parte: 'analise' })
  await ia.comLimite('prefeitura-maceio', 'pergunta', 100, true, { parte: 'analise' })
  assert.strictEqual(leiturasPagas, 3, 'cliente real deixou de receber análise nova')
  const coleta = ler('coleta.js')
  const corpo = coleta.slice(coleta.indexOf("functions.http('atualizarDados'"), coleta.indexOf("functions.http('coletaDados'"))
  assert.ok(/if \(\/\(\^\|-\)teste\(-\|\$\)\/\.test\(inst\)\) return res\.json\(\{ fontes: fontes\.map/.test(corpo), 'o "Atualizar" voltou a coletar no cliente de teste')
  assert.ok(corpo.indexOf('teste(-|$)/.test(inst)') < corpo.indexOf('pedirJobBrasil('), 'a saída do cliente de teste tem que vir antes do pedido do job de São Paulo')

  // 2. texto enxuto e banco do painel
  const e = ia.enxuto({ a: 1.23456789, b: null, c: '', d: [], e: {}, tentativa_em: 1, versao_robo: 'x', local_codigo: 2, f: 'texto', g: 10, coletado_em: 5 })
  assert.deepStrictEqual(e, { a: 1.23457, f: 'texto', g: 10, coletado_em: 5 }, 'o texto da análise voltou a levar vazios ou marcas internas')
  const iaTxt = ler('ia.js')
  assert.ok(/ja\.dia === hojeMaceio\(\)/.test(iaTxt) && /iaBanco\(u, inst, org, pedido, fonte, \(req\.body \|\| \{\}\)\.nova === true, \(req\.body \|\| \{\}\)\.pergunta\)/.test(iaTxt), 'o banco do painel deixou de reaproveitar a resposta do dia')
  const tela = fs.readFileSync(path.join(__dirname, '../src/telas/banco/ia.tsx'), 'utf8')
  assert.ok(/pedirIABanco\(tipo, fonte, Boolean\(r\)\)/.test(tela), '"Perguntar de novo" deixou de pedir resposta nova')

  // 3. filtro do pente-fino
  const { pedirPorLeitura } = require('./pente-fino-vigia-rodada')
  const agora = Date.UTC(2026, 11, 22, 19, 0) // 16h de Maceió, fora das fixas
  assert.strictEqual(pedirPorLeitura(agora - 20 * 60e3, agora - 2 * 3600e3, 0, agora).disparar, false, 'rodada extra antes de 6 horas da última')
  assert.strictEqual(pedirPorLeitura(agora - 20 * 60e3, agora - 7 * 3600e3, 0, agora).disparar, true, 'leitura nova de verdade depois de 6 horas não pediu rodada')
  const ent = require('./pente-fino-entrada')
  const a = ent.impressao({ inst: 'x', acao: 'pagos', mes: '2026-11', linhas: [[1, 2]] })
  const b = ent.impressao({ inst: 'x', acao: 'pagos', mes: '2026-11', linhas: [[1, 2]] })
  const c = ent.impressao({ inst: 'x', acao: 'pagos', mes: '2026-11', linhas: [[1, 3]] })
  const d = ent.impressao({ inst: 'x', acao: 'pagos', mes: '2026-10', linhas: [[1, 2]] })
  assert.ok(a.parte === b.parte && a.conteudo === b.conteudo && a.conteudo !== c.conteudo && a.parte !== d.parte, 'impressão da leitura errada')
  const entTxt = ler('pente-fino-entrada.js')
  assert.ok(/if \(antes !== conteudo\) \{\s*await ref\.set\(conteudo\)\s*await db\.ref\('pentefino_rodada\/leitura_nova'\)\.set\(agora\)/.test(entTxt), 'leitura repetida voltou a pedir rodada do filtro')

  console.log('ok   cortes de gasto: cliente de teste sem gasto, análise enxuta, banco do dia, filtro só com dado novo')
  process.exit(0)
})().catch((x) => { console.error('FALHA', x.message); process.exit(1) })
