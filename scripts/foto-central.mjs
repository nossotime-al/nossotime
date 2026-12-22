// TEMPORÁRIO (ramo foto-central, nunca juntar): monta a "Prefeitura Demonstração" no emulador, com um plano de mentira,
// e fotografa a Central da gestão em cada aba, nos três modelos, no computador e no tablet deitado.
import { createRequire } from 'node:module'
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const admin = require('firebase-admin')
const demo = require('./demo.js')
const { chromium } = await import('playwright')

const NS = 'timeoperacao-eb6d2-default-rtdb'
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099'
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
admin.initializeApp({ projectId: 'timeoperacao-eb6d2', databaseURL: `http://127.0.0.1:9000?ns=${NS}`, credential: { getAccessToken: async () => ({ access_token: 'owner', expires_in: 3600 }) } })
const db = admin.database()
demo.usarLogin(() => admin.auth())
const DIA = 864e5, agora = Date.now()
for (const p of ['base', 'pessoas', 'trabalho', 'chamados']) await demo.PARTES[p](db, agora)
const SENHA = 'Demo-central-2026!'
await admin.auth().updateUser('demo-carlos-prado', { password: SENHA })

/* ---------- plano de mentira no Gabinete ---------- */
const INST = 'demonstracao', ORG = 'demo-gabinete'
const B = `instituicoes/${INST}/orgaos/${ORG}`
const carlos = { uid: 'demo-carlos-prado', nome: 'Carlos Prado' }, helena = { uid: 'demo-helena-duarte', nome: 'Helena Duarte' }
const foto = (cor) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fbde0"/><stop offset="1" stop-color="#dde9f2"/></linearGradient></defs><rect width="300" height="200" fill="url(#c)"/><rect y="130" width="300" height="70" fill="#9c8f74"/><rect x="40" y="70" width="90" height="60" fill="#cfc7b6"/><rect x="150" y="90" width="60" height="40" fill="${cor}"/><rect x="225" y="100" width="45" height="30" fill="#d9d2c4"/></svg>`)
const lugares = { maceio: [-9.6658, -35.7353], canapi: [-9.1194, -37.5967], arapiraca: [-9.7525, -36.6611], delmiro: [-9.3917, -37.9989], santana: [-9.3683, -37.2456], palmeira: [-9.4061, -36.6283], penedo: [-10.2903, -36.5856] }
const m = {}
let n = 0
function projeto(pid, prog, x) {
  const id = `demo-plano-${++n}`
  const ini = agora - x.ini * DIA, prazo = agora + x.prazo * DIA
  const regs = {}
  ;(x.fotos ?? []).forEach(([lugar, dias, quem, comFoto], k) => {
    const [lat, lng] = lugares[lugar]
    regs['r' + k] = { uid: helena.uid, nome: quem, em: agora - dias * DIA, tipo: 'progresso', texto: 'Atualização da obra', inc: 5, local: { lat, lng, prec: 12, em: agora - dias * DIA }, ...(comFoto ? { anexos: [{ url: foto(comFoto), nome: 'foto.svg', tipo: 'image/svg+xml' }] } : {}) }
  })
  m[`${B}/itens/${id}`] = JSON.parse(JSON.stringify({
    tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo: x.titulo, criador: carlos.uid, criador_nome: carlos.nome, prazo, criado_em: ini, atualizado_em: agora - (x.parado ?? 2) * DIA,
    status: x.feito >= 100 ? 'resolvido' : 'andamento', medida: 'pct', progresso: x.feito,
    participantes: { [helena.uid]: { nome: helena.nome, papel: 'destino', adicionado_por: carlos.uid, em: ini, aceito: true } }, responsavel: helena.uid, responsavel_nome: x.resp ?? helena.nome,
    plano: { pid, programa: prog, inicio: ini, orcamento: x.orc, fim_base: x.base != null ? agora + x.base * DIA : prazo, ...(x.lei ? { lei: { acao: x.lei, confirmado_por: 'Carlos', em: agora } } : {}), ...(x.conv ? { convenio: { numero: x.conv, confirmado_por: 'Carlos', em: agora } } : {}) },
    registros: regs, demo: true,
  }))
  m[`${B}/caixa/${carlos.uid}/${id}`] = ini
  return id
}
const planos = [
  { pid: 'demo-p1', objetivo: 'Zerar a fila da mamografia até julho', prazo: 200, ind: 'vacina_triplice_viral', progs: { p1: ['Atendimento', [
    { titulo: 'Mamógrafo móvel no Sertão', ini: 60, prazo: 40, feito: 62, orc: 900e3, lei: 'Saúde · Atenção Básica', conv: '922310', fotos: [['santana', 3, 'Rui Santos', '#b8b0a0']] },
    { titulo: 'Mutirão aos sábados', ini: 45, prazo: 30, feito: 85, orc: 120e3 },
    { titulo: 'Regulação por prioridade', ini: 40, prazo: 25, feito: 22, orc: 300e3, resp: 'Ana Costa', parado: 12 },
    { titulo: 'Agenda e aviso por WhatsApp', ini: 20, prazo: 60, feito: 30, orc: 80e3 },
  ]] } },
  { pid: 'demo-p2', objetivo: 'Água em todas as escolas do Sertão', prazo: 150, progs: { p1: ['Obras de água', [
    { titulo: 'Licitação dos poços', ini: 50, prazo: 5, feito: 25, orc: 50e3, resp: 'Marcos Lima', parado: 23, base: -10 },
    { titulo: 'Perfuração de 40 poços', ini: 12, prazo: 120, feito: 0, orc: 3.1e6, lei: 'Saneamento · Saneamento Básico Rural', conv: '918442', fotos: [['canapi', 16, 'Rui Santos', null]] },
    { titulo: 'Adutora do Agreste', ini: 70, prazo: 90, feito: 35, orc: 2.4e6, fotos: [['palmeira', 4, 'Lia Souza', '#c9c2b3'], ['delmiro', 20, 'Rui Santos', null]] },
  ]] } },
  { pid: 'demo-p3', objetivo: 'Escolas prontas para 2027', prazo: 120, progs: { p1: ['Reformas', [
    { titulo: 'Reforma EE Padre Brandão', ini: 80, prazo: 45, base: 24, feito: 38, orc: 1.4e6, lei: 'Educação · Ensino Fundamental', conv: '915001', fotos: [['maceio', 1, 'Carla Mendes', '#cfc7b6']] },
    { titulo: 'Climatização de 40 escolas', ini: 60, prazo: 70, feito: 52, orc: 2.0e6, fotos: [['arapiraca', 0, 'Lia Souza', '#d6d0c4']] },
    { titulo: 'Merenda sem falta', ini: 90, prazo: 100, feito: 64, orc: 1.1e6, fotos: [['penedo', 6, 'Carla Mendes', '#b8b0a0']] },
  ]] } },
]
for (const p of planos) {
  const progs = {}
  for (const [k, [nome, lista]] of Object.entries(p.progs)) { progs[k] = { nome, ordem: 1, itens: {} }; for (const x of lista) progs[k].itens[projeto(p.pid, k, x)] = true }
  m[`${B}/planos/${p.pid}`] = { objetivo: p.objetivo, prazo: agora + p.prazo * DIA, por: carlos.uid, em: agora - 90 * DIA, estado: 'valendo', programas: progs, aprovado_em: agora - 90 * DIA, aprovado_por: carlos.uid, ...(p.ind ? { indicador: p.ind } : {}) }
}
m[`${B}/promessas/pr1`] = { texto: 'Água em todas as escolas do Sertão', fonte: 'plano de governo registrado na eleição', por: 'Carlos', em: agora, itens: { 'demo-plano-5': true, 'demo-plano-6': true, 'demo-plano-7': true } }
m[`${B}/promessas/pr2`] = { texto: 'Nenhuma mulher esperando mais de 30 dias por mamografia', fonte: 'discurso de posse', por: 'Carlos', em: agora, itens: { 'demo-plano-1': true, 'demo-plano-2': true, 'demo-plano-3': true } }
m[`${B}/riscos/demo-plano-5`] = { resposta: 'Antecipar a licitação para 10 de janeiro', responsavel: 'Marcos Lima', ate: agora + 18 * DIA, por: 'Carlos', em: agora }
for (let k = 1; k <= 10; k++) m[`${B}/gestao_indice/${new Date(agora - k * DIA).toISOString().slice(0, 10)}`] = 60 + (k > 7 ? 0 : 3)
const X = `instituicoes_extensoes/${INST}`
m[`${X}/indicadores/pni`] = { cobertura: { 'triplice viral': { nome: 'Tríplice viral', cobertura: 78.4 }, polio: { nome: 'Pólio', cobertura: 84.1 } }, coletado_em: agora }
m[`${X}/metas/vacina_triplice_viral`] = { meta: 95, ate: 2027, base: 72, desde: agora - 200 * DIA, por: 'Carlos', em: agora - 200 * DIA }
m[`${X}/indicadores/siconfi`] = { periodo_rotulo: '6º bimestre de 2026', coletado_em: agora, areas: {
  saude: { nome: 'Saúde', dotacao: 1.21e9, empenhado: 8.1e8, liquidado: 7.3e8, subfuncoes: [{ nome: 'Atenção Básica', dotacao: 3.1e8, empenhado: 2.2e8 }, { nome: 'Assistência Hospitalar e Ambulatorial', dotacao: 6.4e8, empenhado: 4.7e8 }] },
  educacao: { nome: 'Educação', dotacao: 9.8e8, empenhado: 6.9e8, liquidado: 6.1e8, subfuncoes: [{ nome: 'Ensino Fundamental', dotacao: 4.1e8, empenhado: 3.0e8 }] },
  saneamento: { nome: 'Saneamento', dotacao: 4.4e7, empenhado: 3.1e6, subfuncoes: [{ nome: 'Saneamento Básico Rural', dotacao: 3.2e7, empenhado: 1.9e6 }] },
} }
m[`${X}/indicadores/convenios_federais`] = { coletado_em: agora, lista: [
  { numero: '918442', objeto: 'Perfuração de poços artesianos no sertão alagoano', situacao: 'Em execução', orgao: 'MIDR', convenente: '', ministerio: 'Ministério da Integração', valor: 2.1e6, liberado: 1e5, fim: '30/04/2027', dias: 129 },
  { numero: '922310', objeto: 'Aquisição de mamógrafo móvel para atendimento no sertão', situacao: 'Em execução', orgao: 'MS', convenente: '', ministerio: 'Ministério da Saúde', valor: 9e5, liberado: 5.5e5, fim: '31/12/2027', dias: 374 },
  { numero: '915001', objeto: 'Reforma e ampliação de escolas da rede', situacao: 'Em execução', orgao: 'FNDE', convenente: '', ministerio: 'Ministério da Educação', valor: 1.4e6, liberado: 0, fim: '15/02/2027', dias: 55 },
  { numero: '930120', objeto: 'Agenda e aviso por mensagem para consultas da rede de saúde', situacao: 'Em execução', orgao: 'MS', convenente: '', ministerio: 'Ministério da Saúde', valor: 2e5, liberado: 2e4, fim: '01/03/2027', dias: 69 },
] }
await db.ref().update(m)
console.log('dados de mentira prontos:', Object.keys(m).length, 'caminhos')

/* ---------- app e fotos ---------- */
execSync('npx vite build', { stdio: 'inherit' })
const prev = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'inherit' })
await new Promise((r) => setTimeout(r, 4000))
mkdirSync('fotos', { recursive: true })
const erros = []
const browser = await chromium.launch()
const ABAS = ['situacao', 'plano', 'dinheiro', 'riscos', 'territorio', 'relatorios']
const TELAS = [['computador', 1600, 900], ['tablet', 1194, 834]]
for (const ap of ['cockpit', 'aurora', 'marca']) for (const [tela, w, h] of TELAS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, bypassCSP: true, locale: 'pt-BR', timezoneId: 'America/Maceio' })
  await ctx.addInitScript((a) => { try { localStorage.setItem('nt-aparencia', a) } catch { /* */ } }, ap)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { console.log('erro na página:', e.message); erros.push(ap + ' ' + tela + ': ' + e.message) })
  await page.goto('http://localhost:4173/?emu&inst=demonstracao&org=demo-gabinete', { waitUntil: 'domcontentloaded' })
  try {
    await page.locator('input[type=email]').first().fill('carlos-prado@demo.nossotime.site', { timeout: 20000 })
    await page.locator('input[type=password]').first().fill(SENHA)
    await page.getByRole('button', { name: 'Entrar' }).first().click()
  } catch (x) { console.log('entrada:', x.message); await page.screenshot({ path: `fotos/_entrada-${ap}-${tela}.png` }) }
  await page.waitForTimeout(6000)
  for (const aba of ABAS) {
    await page.evaluate((a) => { location.hash = '#painel/central/' + a }, aba)
    await page.waitForTimeout(aba === 'territorio' ? 5000 : 2500)
    for (const t of ['Agora não', 'Fechar', 'Depois']) { const b = page.getByRole('button', { name: t, exact: true }); if (await b.count().catch(() => 0)) await b.first().click({ timeout: 1000 }).catch(() => {}) }
    await page.screenshot({ path: `fotos/${ap}-${tela}-${aba}.png`, fullPage: true })
  }
  if (ap === 'cockpit' && tela === 'computador') {
    for (const v of ['Quadro', 'Lista']) { await page.evaluate(() => { location.hash = '#painel/central/plano' }); await page.waitForTimeout(1500); await page.getByRole('tab', { name: v }).click().catch(() => {}); await page.waitForTimeout(1200); await page.screenshot({ path: `fotos/${ap}-${tela}-plano-${v.toLowerCase()}.png`, fullPage: true }) }
  }
  await ctx.close()
}
await browser.close();
(await import('node:fs')).writeFileSync('fotos/erros.txt', erros.join('\n') || 'nenhum erro')
prev.kill()
process.exit(0)
