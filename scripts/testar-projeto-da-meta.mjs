/* Trava (dono 28/12): a Central das metas do jeito que o dono pediu. Vários responsáveis, cobrar todos, a data da reunião vale sozinha, nada do
   monitoramento antigo, gasto lançado por um responsável, índice acompanhado até o chefe concluir e uma apresentação para cada reunião. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
globalThis.location ??= { hostname: '', search: '', hash: '' }
const v = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
const abrir = (c) => v.ssrLoadModule(c), ler = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8')
const D = 864e5, agora = Date.now()

/* responsáveis: quantos quiser; quem cobra, cobra todos */
const { quemCobrar } = await abrir('/src/lib/responsaveis.ts')
assert.equal(quemCobrar(['José Silva', 'Ana Lima', 'Rui Reis']), 'José, Ana e Rui', 'o botão Cobrar diz todos, não só o primeiro')
assert.equal(quemCobrar(['A', 'B', 'C', 'D', 'E']), 'os 5 responsáveis')
const arv = ler('src/telas/CentralArvore.tsx'), gestao = ler('src/telas/Gestao.tsx'), plano = ler('src/telas/Plano.tsx')
assert(/aria-label="Quem recebe a cobrança"/.test(arv), 'a cobrança mostra cada responsável')
assert(!/\.length (?:>=|>|===) 2 [^\n]*(?:limite|no máximo)/i.test(ler('src/telas/Responsaveis.tsx') + ler('src/telas/BuscaPessoa.tsx')), 'sem limite de responsáveis')

/* a data da reunião vale assim que é escolhida */
const corpo = plano.match(/export const comAData = [\s\S]*?\n}/)[0]
assert(/setL\(comAData\(l, novo, c, prazo\)\)/.test(plano) && /min=\{paraCampo\(Date\.now\(\)\)\} onChange=\{\(e\) => muda\(e\.target\.value, cada\)\}/.test(plano), 'escolher o dia já marca a reunião, sem outro botão')
assert(/sai: true/.test(corpo) && /t > agora/.test(corpo))

/* o que saiu não volta */
const central = ['CentralArvore', 'CentralLado', 'CentralCaminho', 'CentralReuniao', 'CentralProjeto', 'CentralMetas', 'CentralRelatorios', 'Gestao', 'PautaDaReuniao', 'banco/central'].map((n) => ler(`src/telas/${n}.tsx`)).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
for (const [nome, re] of [['Levar à reunião', />\s*Levar à reunião/], ['convênios de fora', /dinheiro de fora|conv[êe]nios? (?:que|para) (?:pode|pagar)/i], ['orçamento da lei', /or[çc]amento da lei/i], ['Pôr assunto', /AssuntosNoItem/]]) assert(!re.test(central), `"${nome}" saiu da Central e não volta`)
assert(/i\.formato === 'simples' && <AssuntosNoItem|formato === 'simples'[^\n]*AssuntosNoItem/.test(ler('src/telas/ItemTela.tsx')), 'assunto só no comando simples, não no projeto')

/* o responsável financeiro */
const { financeiroDe, financeiroEntre, custoDe, gastoTotal, lerReais } = await abrir('/src/lib/financeiro.ts')
const eq = [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Bia' }]
assert.equal(financeiroEntre(eq, 'x'), null, 'de fora da equipe não vale'); assert.equal(financeiroEntre(eq, 'b').id, 'b'); assert.equal(financeiroEntre([eq[0]]).id, 'a', 'um responsável só: é ele')
assert.equal(financeiroDe({ plano: { pid: 'm', financeiro: { id: 'z', nome: 'Zé' } }, responsaveis: { a: 'Ana', b: 'Bia' } })?.id === 'z', false, 'quem saiu da equipe deixa de lançar')
assert.equal(gastoTotal({ gastos: { x: { v: 10.1, t: 'aaa', em: 1 }, y: { v: 20.2, t: 'bbb', em: 2 }, z: { v: 5, t: 'ccc', em: 3, tirado: { em: 4, uid: 'a' } } } }), 30.3, 'o tirado não conta'); assert(custoDe([]))
assert.equal(lerReais('R$ 1.234,50'), 1234.5)
assert(/<QuemLanca/.test(plano) && /<GastoDoProjeto/.test(gestao) && /<GastoDoProjeto/.test(ler('src/telas/ItemTela.tsx')))

/* o índice até a conclusão; quem conclui é o chefe que criou */
const { serieDaMeta, chegouNaMeta, faltaQuemAlimenta, desenhoDaLinha } = await abrir('/src/lib/indiceMeta.ts'), { quemFinaliza } = await abrir('/src/lib/conclusao.ts')
const meta = { de: 'mao', nome: 'Espera', base: 90, meta: 30, u: '', casas: 0, sentido: 'descer', desde: agora - 60 * D, atual: 28, leituras: { a: { v: 60, em: agora - 30 * D, por: 'Bia' }, b: { v: 28, em: agora - D, por: 'Bia' } } }
const s = serieDaMeta(meta); assert(s.pontos.length >= 2 && chegouNaMeta(s, 28) && !chegouNaMeta(s, 60)); assert(desenhoDaLinha(s))
const proj = { id: 'p', plano: { pid: 'm' }, responsaveis: { a: 'Ana' }, indice: { pid: 'm', de: 'mao' } }
assert.equal(faltaQuemAlimenta(proj), true, 'índice que o Nosso Time não mede: a primeira etapa pede a pessoa'); assert.equal(faltaQuemAlimenta({ ...proj, indice: { pid: 'm', de: 'publico' } }), false); assert.equal(faltaQuemAlimenta({ ...proj, indice: { ...proj.indice, quem: { id: 'a', nome: 'Ana' } } }), false)
const ms = [{ id: 'c1', nome: 'C1', ativo: true, tipo: 'secretario' }, { id: 'c2', nome: 'C2', ativo: true, tipo: 'secretario' }]
assert.equal(quemFinaliza({ por: 'c1' }, ms).id, 'c1'); assert.equal(quemFinaliza({ por: 'saiu' }, ms), null)
assert(/PedirQuemAlimenta/.test(ler('src/telas/EtapaDoTime.tsx')) && /<IndiceDaMeta/.test(ler('src/telas/EtapaDoTime.tsx')) && /<IndiceDaMeta/.test(ler('src/telas/CentralProjeto.tsx')))
assert(/indice-meta-rodar/.test(ler('gcp/rotina.sh')), 'o robô lê os índices de tempo em tempo')

/* uma apresentação para cada reunião */
const ap = await abrir('/src/lib/apresReuniao.ts'), { slidesDaReuniao, slidesDaPauta } = await abrir('/src/lib/slidesReuniao.ts')
const r1 = { id: 'r1', meta: 'm', quando: agora - 9 * D }, r2 = { id: 'r2', meta: 'm', quando: agora + D }, outra = { id: 'r3', meta: 'x', quando: agora - D }, r4 = { id: 'r4', meta: 'm', quando: agora + 9 * D }
assert.equal(ap.primeiraDaMeta(r1, [r1, r2, outra], agora), true); assert.equal(ap.primeiraDaMeta(r2, [r1, r2, outra], agora), false); assert.equal(ap.primeiraDaMeta(r4, [r2, r4], agora), true, 'a que ainda não aconteceu não conta como já feita')
assert.deepEqual(ap.daMeta([r1, outra, r2], 'm').map((x) => x.id), ['r2', 'r1'], 'o histórico só traz as desta meta')
const telas = ap.guardarTelas([{ tipo: 'capa', t: ' Menos espera ', b: '' }, { tipo: 'lista', t: 'Fazer', l: ['Abrir', ' ', 'x'.repeat(300)] }, { tipo: 'texto', t: '  ', b: 'some' }, { tipo: 'numero', t: 'Dias', v: '28' }])
assert.deepEqual(Object.keys(telas), ['0', '1', '2'], 'tela sem título não vai'); assert.equal(telas[1].l.length, 2); assert.equal(telas[1].l[1].length, 200)
const base = { quando: agora, assunto: 'R', pauta: [{ t: 'Um' }] }, projs = [{ i: { id: 'p', titulo: 'P', prazo: agora + D, criado_em: agora - D, status: 'andamento', etapas: { cartoes: { a: { titulo: 'F', ordem: 1, etapas: { x: { texto: 'E', ordem: 1 } } } } } }, l: { feito: 10, previsto: 20 } }]
const tipos = (x) => slidesDaReuniao(x).map((y) => y.tipo), nTelas = (x) => tipos(x).filter((t) => t === 'tela').length
assert.equal(nTelas({ ...base, projs, apres: { em: 1, primeira: true, telas } }), 3); assert(!tipos({ ...base, projs, apres: { em: 1, primeira: true, telas } }).includes('andamento'), 'a primeira fala do objetivo')
assert(tipos({ ...base, projs, apres: { em: 1, telas } }).includes('andamento'), 'as outras mostram como está hoje'); assert(!tipos({ ...base, projs, encerrada: true, apres: { em: 1, telas } }).includes('andamento'), 'a que passou fica como foi')
assert.equal(slidesDaPauta(base)[0].tipo, 'pauta')
assert(ap.mexeNaApres({ criador: 'a', status: 'agendada', ata_de: { id: 'b' } }, { id: 'b', tipo: 'setor' })); assert(!ap.mexeNaApres({ criador: 'a', status: 'agendada' }, { id: 'c', tipo: 'setor' }))
assert(ap.telasSozinho({ assunto: 'R', quando: agora, primeira: true, projs }).length >= 2, 'nenhuma reunião fica sem apresentação')
for (const f of ['CentralArvore', 'CentralProjeto', 'ItemTela']) assert(/<ReunioesDaMeta/.test(ler(`src/telas/${f}.tsx`)), `${f}: as reuniões e as apresentações ficam na gestão do projeto`)

/* Dados públicos: o botão de concordar fica em destaque e sempre à vista */
const css = ler('src/telas/apresentacao.css')
assert(/className="apx-ok"/.test(ler('src/telas/Apresentacao.tsx')) && /\.apx-ok \{ position: sticky; bottom: 0/.test(css) && /\.apx-ok \.p \{[^}]*min-height: 6\dpx/.test(css), '"Concordo: enviar, marcar a reunião e montar" em destaque')
await v.close()
console.log('projeto da meta (dono 28/12): ok')
process.exit(0)
