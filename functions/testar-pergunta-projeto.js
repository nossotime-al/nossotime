/*
 * Trava do robô que pergunta à equipe e avisa antes do atraso (dono 23/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-pergunta-projeto.js"
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava-default-rtdb' })
const { rodar } = require('./pergunta-projeto')
const D = 864e5
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
;(async () => {
  const db = admin.database(), quarta = Date.UTC(2026, 11, 16, 12) // 9h em Maceió
  const et = (feitas) => ({ cartoes: { c1: { titulo: 'Obra', ordem: 1, etapas: Object.fromEntries(['Projeto', 'Telhado', 'Elétrica', 'Pintura', 'Entrega'].map((texto, k) => ['e' + k, { texto, ordem: k, ...(k < feitas ? { feito: { uid: 'r1', nome: 'Carlos', em: quarta - 9 * D, prova: { texto: 'feito ok sim' } } } : {}) }])) } } })
  const item = (titulo, x = {}) => ({ tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo, criador: 'chefe', criador_nome: 'Ana', criado_em: quarta - 60 * D, status: 'andamento', prazo: quarta + 40 * D,
    participantes: { r1: { nome: 'Carlos', papel: 'destino' }, chefe: { nome: 'Ana', papel: 'destino' } }, plano: { pid: 'p1', programa: 'p1', inicio: quarta - 60 * D }, etapas: et(2),
    registros: { a: { uid: 'r1', nome: 'Carlos', em: quarta - 9 * D, tipo: 'etapa' }, b: { uid: 'chefe', nome: 'Ana', em: quarta - D, tipo: 'cobranca' } }, ...x })
  const itens = { parado: item('Reforma'), fechado: item('Fechado', { status: 'resolvido' }), novo: item('Com novidade', { registros: { a: { em: quarta - 2 * D, tipo: 'comentario' } }, etapas: et(4) }), fora: item('Fora do plano') }
  const monta = (demo) => ({ config: { orgaos: { o: true } }, orgaos: { o: { membros: { chefe: { ativo: true, nome: 'Ana' }, r1: { ativo: true, nome: 'Carlos' } }, planos: { p1: { estado: 'valendo', por: 'chefe', objetivo: 'x', programas: { p1: { nome: 'x', ordem: 1, itens: { parado: true, fechado: true, novo: true, sumiu: true } } } }, p2: { estado: 'arquivado', programas: { p1: { itens: { fora: true } } } } }, itens } }, demo })
  await db.ref().set({ timeadm: { clientes: { a: { id: 'i' }, b: { id: 'd', demo: true } } }, instituicoes: { i: monta(false), d: monta(true) } })
  const ler = async (p) => (await db.ref(p).get()).val(), base = 'instituicoes/i/orgaos/o'
  const cedo = await rodar(quarta - 5 * 3600e3), sabado = await rodar(quarta + 3 * D)
  ver('nada de noite nem no fim de semana', cedo.perguntas + cedo.avisos + sabado.perguntas + sabado.avisos === 0)
  const [a, b] = await Promise.all([rodar(quarta), rodar(quarta)])
  ver('duas rodadas juntas: uma pergunta e um aviso só', a.perguntas + b.perguntas === 1 && a.avisos + b.avisos === 1)
  const i = await ler(`${base}/itens/parado`), ar = Object.values(await ler(`${base}/avisos/r1`) || {}), ac = Object.values(await ler(`${base}/avisos/chefe`) || {})
  ver('pergunta a etapa da vez, só ao responsável (nunca a quem mandou)', i.pergunta.etapa.texto === 'Elétrica' && Object.keys(i.pergunta.para).join() === 'r1' && i.pergunta.dias === 9)
  ver('aviso do responsável e do chefe, um de cada', ar.length === 1 && /^Aguardando sua resposta\..*etapa "Elétrica" terminou/.test(ar[0].texto) && ac.length === 1 && /^Atraso previsto de 50 dias/.test(ac[0].texto) && i.previa.para === 'chefe')
  ver('fechado, com novidade e fora do plano ficam quietos', !(await ler(`${base}/itens/fechado/pergunta`)) && !(await ler(`${base}/itens/novo/pergunta`)) && !(await ler(`${base}/itens/fora/pergunta`)))
  ver('cliente de demonstração não recebe nada', !(await ler('instituicoes/d/orgaos/o/avisos')))
  const c = await rodar(quarta + 3600e3), d = await rodar(quarta + D)
  ver('não repete na mesma hora nem no dia seguinte', c.perguntas + c.avisos + d.perguntas + d.avisos === 0)
  await db.ref(`${base}/itens/parado/pergunta/resposta`).set({ uid: 'r1', nome: 'Carlos', em: quarta + D, tipo: 'nao', para: quarta + 15 * D })
  await rodar(quarta + 14 * D)
  const calado = (await ler(`${base}/itens/parado/pergunta`)).em === quarta
  await rodar(quarta + 19 * D)
  ver('disse a data: espera ela passar para perguntar de novo', calado && (await ler(`${base}/itens/parado/pergunta`)).em === quarta + 19 * D)
  // o Prefeito deu o projeto a um secretário: mora na Saúde, a pergunta vai para lá e o aviso volta para o Gabinete
  const longe = (o) => ({ config: { gabinete_org: 'gab', orgaos: { gab: 'Gabinete', saude: 'Saúde', edu: 'Educação' } }, orgaos: {
    gab: { membros: { chefe: { ativo: true, nome: 'Ana' } } }, edu: { membros: { chefe: { ativo: true } } }, saude: { membros: { r1: { ativo: true, nome: 'Carlos' } }, itens: { longe: item('Reforma da UBS') } },
    [o]: { membros: { chefe: { ativo: true, nome: 'Ana' } }, planos: { p1: { estado: 'valendo', por: 'chefe', objetivo: 'x', fora: { longe: 'saude' }, programas: { p1: { nome: 'x', ordem: 1, itens: { longe: true } } } } } } } })
  await db.ref('instituicoes/i').set(longe('gab'))
  await rodar(quarta)
  const l = await ler('instituicoes/i/orgaos/saude/itens/longe'), av = Object.values(await ler('instituicoes/i/orgaos/gab/avisos/chefe') || {})
  ver('projeto na pasta do secretário: ele é perguntado lá e o chefe avisado no Gabinete', Boolean(l.pergunta && l.pergunta.para.r1 && l.previa && l.previa.para === 'chefe') && Boolean(await ler('instituicoes/i/orgaos/saude/avisos/r1')) && av.length === 1 && !av[0].item)
  await db.ref('instituicoes/i').set(longe('edu'))
  await rodar(quarta)
  ver('secretaria comum não alcança projeto de outra', !(await ler('instituicoes/i/orgaos/saude/itens/longe')).pergunta)
  // dono 27/12: a meta que terminou avisa o chefe uma vez por motivo; "seguir medindo" cala por 30 dias
  const meta = (x) => ({ estado: 'valendo', por: 'ajuda', objetivo: 'Meta', prazo: quarta + 90 * D, ...x })
  await db.ref('instituicoes/i').set({ config: { orgaos: { o: true } }, orgaos: { o: { membros: { chefe: { ativo: true, nome: 'Ana', tipo: 'secretario' }, ajuda: { ativo: true, nome: 'Bia', tipo: 'gabinete' } }, itens: { fim: item('Fim', { status: 'resolvido' }) }, planos: {
    bateu: meta({ objetivo: 'Bateu', meta: { de: 'mao', base: 90, meta: 30, atual: 28 } }), feitos: meta({ objetivo: 'Feitos', programas: { p1: { itens: { fim: true } } } }), venceu: meta({ objetivo: 'Venceu', prazo: quarta - D }),
    segue: meta({ objetivo: 'Segue', prazo: quarta - D, adiada: { em: quarta - 5 * D, motivo: 'prazo' } }), anda: meta({ objetivo: 'Anda' }), ja: meta({ objetivo: 'Ja', prazo: quarta - D, estado: 'concluida' }) } } } })
  const avs = async (u) => Object.values(await ler(`${base}/avisos/${u}`) || {}).map((x) => `${x.titulo}: ${x.texto.split('.')[0]}`).sort().join('|')
  await rodar(quarta)
  ver('meta que terminou: avisa quem conclui (o chefe, não a equipe), com o motivo', (await avs('chefe')) === 'Bateu: Meta alcançada|Feitos: Projetos terminados|Venceu: Prazo encerrado' && !(await avs('ajuda')))
  await rodar(quarta + D)
  ver('meta que terminou: não repete no dia seguinte', (await avs('chefe')).split('|').length === 3)
  await rodar(quarta + 26 * D)
  ver('"seguir medindo": volta a avisar só depois de 30 dias', (await avs('chefe')).includes('Segue: Prazo encerrado') && (await avs('chefe')).split('|').length === 4)
  console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\nTudo certo'); process.exit(falhas.length ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
