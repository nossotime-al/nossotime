/* Trava (dono 27/12): a pauta e a apresentação da reunião das metas, e quem faz a ata já entra na reunião, passa ou pede substituição. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
// abre os arquivos do app fora do navegador (nada aqui usa o banco)
globalThis.location ??= { hostname: '', search: '', hash: '' }
const v = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
const { quemFazAtaJaEsta } = await v.ssrLoadModule('/src/lib/ata.ts')
const { MODELO_PADRAO, MODELOS_REUNIAO, paradasDe, preenchido, slidesDaPauta, slidesDaReuniao } = await v.ssrLoadModule('/src/lib/slidesReuniao.ts')

const D = 864e5, agora = Date.parse('2026-12-27T12:00:00-03:00'), quando = Date.parse('2026-12-30T15:00:00-03:00')
/* quem faz a ata */
const r = { id: 'r', ata_de: { id: 'jose', nome: 'José' }, participantes: { jose: { nome: 'José', status: 'convidado' }, ana: { nome: 'Ana', status: 'convidado' } } }
assert.equal(quemFazAtaJaEsta(r).participantes.jose.status, 'participando', 'marcado para a ata: já está na reunião, sem aceitar')
assert.equal(quemFazAtaJaEsta(r).participantes.ana.status, 'convidado', 'os outros continuam respondendo')
/* as paradas */
const et = (l) => Object.fromEntries(l.map((f, i) => ['e' + i, { texto: 'Etapa ' + (i + 1), ordem: i, ...(f ? { feito: { uid: 'j', nome: 'José', em: agora - (9 - i) * D, prova: { texto: 'Foi entregue' } } } : {}) }]))
const projeto = (id, cs, feito, extra = {}) => ({ i: { id, titulo: 'Projeto ' + id, prazo: agora + 60 * D, criado_em: agora - 60 * D, status: 'andamento', responsavel_nome: 'Paulo', etapas: { cartoes: Object.fromEntries(cs.map((c, i) => ['c' + i, { titulo: 'Fase ' + (i + 1), ordem: i, etapas: et(c) }])) }, ...extra }, plano: { id: 'm' }, l: { feito, previsto: feito, e: 'bom', atraso: 0 }, ini: agora - 60 * D })
const x = projeto('a', [[1, 1], [1, 1], [1, 1, 0], [0]], 70)
assert.deepEqual(paradasDe(x).l.map((p) => p.e), ['pronta', 'pronta', 'agora', 'depois'])
assert.equal(paradasDe(x).valor, '67%', 'a % é a da fase de agora')
assert.deepEqual(paradasDe(projeto('b', [[1, 0, 0]], 33)).l.map((p) => p.e), ['pronta', 'agora', 'depois'], 'sem fases, as próprias etapas')
/* a apresentação completa */
const pauta = [{ t: 'Um', ponto: 'Decidir a data', quem: 'Paulo' }, { t: 'Dois' }, { t: 'Três' }, { t: 'Quatro' }, { t: 'Cinco' }]
const antes = [{ id: 'd', titulo: 'Entregar', status: 'andamento', prazo: agora - D, responsavel_nome: 'Ana' }]
const s = slidesDaReuniao({ quando, assunto: 'Reunião de monitoramento: Exames', pauta, projs: [x], antes, ultima: agora - 2 * D }, agora)
assert.deepEqual(s.map((y) => y.tipo), ['andamento', 'lista', 'lista', 'lista', 'pauta', 'pauta', ...Array(5).fill('assunto')], 'andamento, o que ficou pronto, o combinado antes, a pauta e cada assunto')
assert.match(s[0].titulo.join(' '), /Duas fases prontas\. A de agora está em 67%\./)
assert.match(s.find((y) => y.k.startsWith('antes')).linhas[0].d, /Não cumprida/)
assert.equal(new Set(s.map((y) => y.k)).size, s.length, 'cada slide tem a própria chave')
const so = slidesDaPauta({ quando, assunto: 'x', pauta }, agora)
assert.ok(so.every((y) => y.tipo === 'pauta' || y.tipo === 'assunto'), 'só a pauta: nada das metas')
assert.deepEqual(so.filter((y) => y.tipo === 'pauta').flatMap((y) => y.linhas.map((l) => l.n)), [1, 2, 3, 4, 5], 'nenhum assunto some')
assert.equal(slidesDaPauta({ quando: agora + 36e5, assunto: 'x', pauta }, agora)[0].titulo.startsWith('Pauta de hoje'), true)
assert.ok(preenchido(pauta[0]) && !preenchido(pauta[1]), 'preenchido é dizer o que decidir')
// muitas fases: a de agora e a próxima sempre aparecem, no máximo cinco paradas
const longo = slidesDaReuniao({ quando, assunto: 'x', pauta: [], projs: [projeto('c', [[1], [1], [1], [1], [1], [1], [0], [0], [0]], 60)] }, agora)[0]
assert.equal(longo.paradas.length, 5); assert.ok(longo.paradas.some((p) => p.e === 'agora') && longo.paradas.some((p) => p.e === 'depois')); assert.equal(longo.antes, 3)
// vários projetos: todos na lista, mesmo com muitos
const muitos = slidesDaReuniao({ quando, assunto: 'x', pauta: [], projs: Array.from({ length: 12 }, (_, i) => projeto('p' + i, [[1, 0]], 50)) }, agora)
assert.equal(muitos.filter((y) => y.k.startsWith('projs')).flatMap((y) => y.linhas).length, 12)
/* escolha do dono em 27/12: os três modelos, Caminho já marcado */
assert.equal(MODELO_PADRAO, 'caminho'); assert.deepEqual(MODELOS_REUNIAO.map((m) => m.nome), ['Caminho', 'Cartas', 'Letreiro'])
/* nas telas */
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), dados = ler('src/lib/dados.ts'), tela = ler('src/telas/PautaDaReuniao.tsx')
assert.match(dados, /if \(r\.ata_de\) participantes\[r\.ata_de\.id\] = \{ nome: r\.ata_de\.nome, status: 'participando' \}/, 'ao marcar, quem faz a ata já entra')
for (const t of ['Passar para outra pessoa', 'Pedir substituição', 'Falar a pauta', 'Prefiro escrever', 'Confira antes de guardar', 'Apresentação completa', 'Só a pauta', 'Você já está na reunião']) assert.ok(tela.includes(t), `falta “${t}” no cartão da pauta`)
assert.ok(ler('src/telas/Reunioes.tsx').includes('<PautaDaReuniao'), 'o cartão fica na página da reunião')

for (const t of ['apresentação da reunião', 'passar a ata']) assert.ok(ler('src/lib/agente/manual.ts').includes(`'${t}'`), `o Timi precisa saber de “${t}”`)
console.log('pauta e apresentação da reunião: ok')
await v.close(); process.exit(0)
