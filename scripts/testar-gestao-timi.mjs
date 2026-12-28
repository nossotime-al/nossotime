// O Timi responde aos chefes e gabinetes sobre dados públicos, metas e pente-fino (dono 27/12 2h10). Leituras de exemplo da própria coleta;
// não toca no banco nem na internet. Rodar: node scripts/testar-gestao-timi.mjs (as travas também rodam). Com --ver, mostra as respostas.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { entender, gestao } from './agente-carregar.mjs'
import { base } from './testar-agente.mjs'

const require = createRequire(import.meta.url), { exemplos } = require('../functions/leitura-exemplos.js'), { montar, LEITURAS } = require('../functions/leitura.js')
const { assuntoDe, responderDados, responderMetas, responderPente, perguntaOQueEPente, leiturasDe } = gestao
const AGORA = Date.UTC(2026, 11, 27, 13), D = 864e5
const e = { ...exemplos('municipio'), educacao_inep: { coletado_em: AGORA - D, anos: { rendimento: 2025 }, cidade: { rendimento: { aprovacao: 90, reprovacao: 6, abandono: 2.1 } } } }
const leituras = {}
for (const q of Object.keys(LEITURAS)) { let l = null; try { l = montar(q, e, {}) } catch { /* quadro sem exemplo */ } if (l) leituras[q] = { ...l, coletado_em: l.coletado_em || AGORA - D } }
// a dengue vem do SINAN, em formato próprio: aqui basta a leitura pronta
const numero = (id, nome, frase, situacao = 'neutro', mais = {}) => ({ id, nome, frase, situacao, peso: 1, valor: 1, mostra: '1', prev: {}, ...mais })
leituras.datasus_sinan = { em: AGORA, fonte: 'SINAN, Ministério da Saúde', plural: '', coletado_em: AGORA - D, numeros: [numero('dengue', 'Casos de dengue', 'O número de casos de dengue subiu 12%: de 900 para 1.008 em 2026.', 'ruim', { mostra: '1.008', curta: { tom: 'ruim', forte: 'Subiu:', resto: 'estava em 900 no mesmo período de 2025.' } }), numero('tuberculose', 'Casos de tuberculose', 'O número de casos de tuberculose ficou estável em 610 em 2026.')] }
leituras.datasus_pni = { em: AGORA, fonte: 'PNI, Ministério da Saúde', plural: '', coletado_em: AGORA - D, numeros: [numero('bcg', 'BCG', 'A cobertura da vacina BCG está em 78,4% e a meta é 90%.', 'ruim', { mostra: '78,4%', meta_mostra: '90%' })] }
const AREA = { Saúde: 'datasus datasus2 vigitel srag samu farmacia denguebairros agua', Educação: 'educacao educmerenda gastoaluno vaar aprendizagem enem', 'Assistência social': 'assistencia beneficios atendsuas convivencia disque100 ivs fome', Segurança: 'seguranca cvli presidios homicidios guarda anuario armas', 'Dinheiro que chega': 'emendas emendaspix transferencias convenios propostas programas fundoafundo royalties repasses', 'Contas e compras': 'siconfi arrecadacao dividaativa cauc servidores compras ouvidoria', 'Obras e cidade': 'obras chuva risco', Mobilidade: 'frota transito rodovias acidentes leiseca', Habitação: 'favelas moradia mcmv', Saneamento: 'saneamento aguaesgoto praias lixo', 'Economia e população': 'emprego desemprego ibge bairros' }
const NOME = { emendas: 'Emendas parlamentares', cauc: 'Situação no CAUC', emprego: 'Emprego formal', desemprego: 'Desemprego do trimestre', educacao: 'Educação (INEP)', datasus2: 'DATASUS', arrecadacao: 'Arrecadação própria', bairros: 'População por bairro', homicidios: 'Homicídios: série longa e taxa', beneficios: 'Benefícios federais', lixo: 'Lixo e limpeza urbana', praias: 'Praias próprias para banho', repasses: 'Repasses do Estado', seguranca: 'Segurança pública' }
const fontes = Object.entries(AREA).flatMap(([assunto, l]) => l.split(' ').map((id) => ({ id, nome: NOME[id] ?? id, assunto })))
const resumo = [{ quadro: 'datasus_pni', pagina: 'datasus2', id: 'bcg', nome: 'BCG', mostra: '78,4%', tom: 'ruim', forte: 'Abaixo da meta' }, { quadro: 'cauc', pagina: 'cauc', id: 'p', nome: 'CAUC', mostra: '2', tom: 'ruim', forte: '2 pendências' }]
const dados = { fontes, leituras, resumo }, saude = { fontes: fontes.filter((f) => f.assunto === 'Saúde' || f.id === 'emendas'), leituras: leiturasDe(leituras, 'saude'), resumo: [] }
const meta = (id, titulo, mais) => ({ id, titulo, curto: titulo, prazo: AGORA + 300 * D, desde: AGORA - 100 * D, hoje: '40%', alvo: 'meta 60%', e: 'bom', chega: AGORA + 200 * D, quando: 'no prazo', alcancada: false, de: 'publico', fonte: 'INEP', pelo: 'numero', projetos: 0, rumo: 10, ...mais })
const metas = [meta('m1', 'Subir a alfabetização de 40% para 60%', { projetos: 2 }), meta('m2', 'Baixar a mortalidade infantil para 10', { hoje: '14', alvo: 'meta 10', e: 'pes', quando: '5 meses depois', chega: AGORA + 460 * D }), meta('m3', 'Reforma do mercado', { alcancada: true, quando: 'pronta', de: 'obra' })]
const compra = (objeto, sec, sec_nome, valor, nivel, risco, flag, fornecedor) => ({ objeto, sec, sec_nome, valor, nivel, risco, flags: flag ? [{ nome: flag }] : [], fornecedor, fornecedores: [], origem: 'portal' })
const pente = { coletado_em: AGORA - 4 * 3600e3, dinheiro: { contratado: { n: 80, valor: 412e6 }, pago: { n: 900, valor: 298e6, empresas: 210 } }, resumo: { compras: 812, valor: 412e6, graves: 2, atencao: 31, valor_graves: 18.4e6, secretarias: [{ sec: 'sms', nome: 'Secretaria de Saúde', n: 300, valor: 2e8, graves: 1 }, { sec: 'semed', nome: 'Secretaria de Educação', n: 200, valor: 9e7, graves: 1 }, { sec: 'cultura', nome: 'Fundação de Cultura', n: 20, valor: 4e6, graves: 0 }] },
  itens: [compra('Compra de medicamentos', 'sms', 'Secretaria de Saúde', 12e6, 'grave', 90, 'Sem licitação', 'Alfa Saúde Ltda'), compra('Merenda escolar', 'semed', 'Secretaria de Educação', 6.4e6, 'grave', 80, 'Preço acima da média', 'Beta Alimentos'), compra('Aluguel de carros', 'sms', 'Secretaria de Saúde', 2e6, 'atencao', 40, 'Prazo longo', 'Gama Veículos'), compra('Papel', 'cultura', 'Fundação de Cultura', 9000, 'ok', 0, '', 'Papelaria')],
  curva: { itens: [{ nome: 'Beta Alimentos', orgao: 'Secretaria de Educação', valor: 3e6, nivel: 'grave', explica: 'Recebeu 4 vezes a média do mês.' }] }, filtro: { absurdos: [{ titulo: 'Bufê para evento', orgao: 'Fundação de Cultura', valor: 240000, detalhe: 'Luxo.' }, { titulo: 'Compra de luvas', orgao: 'Secretaria de Saúde', valor: 90000, detalhe: 'Preço quatro vezes acima.' }] } }

/** O mesmo caminho da tela (src/telas/gestaoTimi.ts), com os dados de exemplo. */
const responde = (t, d = dados, antes) => { if (perguntaOQueEPente(t)) return { assunto: 'explica' }; const a = assuntoDe(t, antes); if (!a) return null; const r = a.assunto === 'pente' ? responderPente(t, pente, AGORA) : (a.assunto === 'metas' ? responderMetas(t, metas) : null) ?? responderDados(t, d, a.claro); return r && { assunto: a.assunto, ...r } }

/** Usados também em scripts/testar-memoria-timi.mjs. */
export { dados as DADOS, responde }

/** [frase, assunto (null = não é daqui), o que o texto tem de dizer, a página do botão, dados, assunto de antes] */
export const CASOS = [
  ['Como está o pente fino de hoje', 'pente', /^2 casos graves, somando R\$ 18,4 mi[\s\S]*31 de olho[\s\S]*medicamentos[\s\S]*hoje, às 06:00/, 'pente'], ['pente-fino', 'pente', /casos graves/], ['me mostra o pente fino', 'pente', /casos graves/], ['Tem contrato suspeito?', 'pente', /casos graves/],
  ['como está o pente fino da saúde', 'pente', /^1 caso grave: Secretaria de Saúde[\s\S]*medicamentos/], ['o que o pente fino achou da Beta Alimentos?', 'pente', /^R\$ 6,4 mi em 1 registro/], ['quais os gastos absurdos?', 'pente', /Bufê/], ['o que está fora da curva?', 'pente', /4 vezes a média/], ['quais secretarias têm mais casos graves no pente fino?', 'pente', /Saúde: 1/],
  ['quanto foi pago no pente fino?', 'pente', /^R\$ 298 mi pagos/], ['tem algo de foguete no pente fino?', 'pente', /Não achei "foguete"/], ['e na educação?', 'pente', /caso grave: Secretaria de Educação/, 'pente', dados, 'pente'], ['o que é o pente fino?', 'explica'],
  // foto do dono, 28/12 15h42: a fala veio torta, e o absurdo é o da saúde, não o de outro órgão
  ...['Falo maior absurdo na saúde no pente fino', 'Falo maior absurdo na saúde no pente fino gastos', 'Qual o maior absurdo na saúde?', 'fala do maior gasto absurdo da saúde'].map((t) => [t, 'pente', /^Compra de luvas: R\$ 90 mil[\s\S]*Secretaria de Saúde/, 'pente']),
  ['qual o maior absurdo?', 'pente', /^Bufê para evento: R\$ 240 mil/], ['gastos absurdos na educação', 'pente', /Nenhum gasto absurdo sobre "educação"/], ['verifica o pente fino da saúde', 'pente', /caso grave: Secretaria de Saúde/], ['olha no pente fino os gastos da educação', 'pente', /caso grave: Secretaria de Educação/],
  ['veja com a Ana o relatório', null], ['veja o estoque de vacinas até sexta, Ana', null],
  ['como estão as metas?', 'metas', /no prazo[\s\S]*mortalidade/, ''], ['metas', 'metas', /prazo/], ['Em quais metas eu fui marcado?', null], ['quais metas estão atrasadas?', 'metas', /1 meta que pede atenção, de 3[\s\S]*mortalidade/], ['alguma meta foi alcançada?', 'metas', /mercado/], ['como está a meta da alfabetização?', 'metas', /para 60%: 40%[\s\S]*2 projetos cuidam/], ['qual a meta de vacinação?', 'metas', /^BCG: 78,4%[\s\S]*Meta: 90%/, 'dados:datasus2'],
  ['como está a dengue?', 'dados', /Casos de dengue: 1\.008\. Subiu, era 900[\s\S]*SINAN/, 'dados:datasus2'], ['dengue', 'dados', /dengue/], ['quantos casos de dengue temos', 'dados', /1\.008/], ['quanto temos de emendas?', 'dados', /R\$ 28,9 mi/, 'dados:emendas'], ['quanto chegou de emenda parlamentar', 'dados', /R\$ 28,9 mi/], ['como está a cobertura de vacina', 'dados', /BCG/],
  ['como está a educação?', 'dados', /^Educação:/], ['e a saúde?', 'dados', /^Saúde:/], ['como está a segurança', 'dados', /^Segurança:/], ['quantos homicídios?', 'dados', /homicídios|violentas/i], ['como está a violência?', 'dados', /^Segurança/], ['quantas famílias recebem bolsa família?', 'dados', /103\.083/, 'dados:assistencia'], ['quantas pessoas em extrema pobreza?', 'dados', /180\.788/],
  ['como está o CAUC?', 'dados', /pendência|CAUC/, 'dados:cauc'], ['como está o desemprego?', 'dados', /desemp/i, 'dados:desemprego'], ['quantos mortos nas rodovias federais?', 'dados', /rodovias/, 'dados:rodovias'], ['qual a taxa de reprovação?', 'dados', /reprova/i, 'dados:educacao'], ['feminicídios', 'dados', /feminic/i], ['me mostra a arrecadação', 'dados', /./, 'dados:arrecadacao'],
  ['o que está ruim nos dados públicos?', 'dados', /BCG: 78,4%[\s\S]*CAUC/, 'dados'], ['como estão os dados públicos?', 'dados', /pede você hoje/], ['dados públicos', 'dados', /pede você hoje/], ['dados da dengue', 'dados', /1\.008/], ['quais os dados de marcianos', 'dados', /Não achei esse dado/],
  // fotos do dono, 27/12 10h13
  ['Como está os dados do data sus hoje e o que está mais grave', 'dados', /^Saúde:[\s\S]*pedem atenção/], ['data sus', 'dados', /^Saúde:/], ['datasus', 'dados', /^Saúde:/], ['como está o SUS?', 'dados', /^Saúde:/], ['o que está mais grave na saúde?', 'dados', /^Saúde:/], ['o que está mais grave nos dados públicos?', 'dados', /BCG: 78,4%/],
  ['cobertura vacinal', 'dados', /78,4%/, 'dados:datasus2'], ['Como está o índice da vacinação', 'dados', /78,4%/], ['Como está a segurança em Alagoas', 'dados', /^Segurança:/], ['quantos casos graves de dengue?', 'dados', /26/], ['dados do CadÚnico', 'dados', /Cadastro Único/], ['como está o fundeb?', 'dados', /Fundeb/], ['como está a mortalidade no trânsito?', 'dados', /trânsito/],
  // secretário(a) só ouve do que é da pasta dele(a)
  ['quanto temos de emendas?', 'dados', /ainda não mandou os números de "Emendas parlamentares"/, 'dados:emendas', saude], ['quantos homicídios?', null, null, null, saude], ['dados dos homicídios', 'dados', /Não achei esse dado/, 'dados', saude], ['como está a dengue?', 'dados', /1\.008/, 'dados:datasus2', saude], ['como está a segurança?', 'dados', /não fazem parte da sua secretaria/, 'dados', saude],
  // o que é do trabalho da pessoa continua com o agente de regras
  // foto do dono, 27/12 12h46: o atraso é o da pessoa, não o do tratamento de câncer, mesmo depois de falar de um dado
  ...['O que tem atrasado pra mim ?', 'o que tenho atrasado', 'tem algo atrasado?', 'tem coisa vencida', 'o que está pendente pra mim', 'o que tem urgente pra mim', 'o que falta pra mim fazer', 'quem está atrasado', 'o que eu devo', 'o que está parado', 'o que tem de novo', 'qual o mais atrasado'].map((t) => [t, null, null, null, dados, 'dados']),
  ['me mostra pra mim a dengue', 'dados', /1\.008/],
  ['o que está atrasado?', null], ['quais comandos estão com o Marcos?', null], ['tem reunião amanhã?', null], ['Ana, levantar o estoque de vacinas até sexta', null], ['cria uma meta de vacinação', null], ['como crio uma meta?', null], ['manda a Ana ver os gastos absurdos', null], ['quem está online?', null], ['obrigado', null], ['sim', null], ['bom dia', null], ['o que eu tenho para hoje?', null], ['me lembra de votar amanhã', null], ['cobra o Carlos do mutirão', null], ['como está o mutirão?', null], ['quem é a Ana?', null], ['aceito', null], ['quais as minhas demandas?', null],
]
export function testarGestao(ver = false) {
  const falhas = []
  for (const [t, assunto, re, abrir, d, antes] of CASOS) {
    const r = responde(t, d, antes); if (r?.texto) r.texto = r.texto.replace(/\u00a0/g, ' '); if (ver) console.log(`\n> ${t}\n${r ? `[${r.assunto} → ${r.abrir}] ${r.texto ?? ''}` : '(não é daqui)'}`)
    if ((r?.assunto ?? null) !== assunto || (re && !re.test(r.texto)) || (abrir != null && r.abrir !== abrir)) falhas.push(`"${t}" → ${JSON.stringify(r)}`)
    if (r?.quadro && (r.quadro.linhas.length > 6 || JSON.stringify(r.quadro).length > 1500)) falhas.push(`"${t}" → resposta grande demais`)
    if (r?.texto && /undefined|NaN|null|\[object|—|\bIA\b|Gemini|Meta AI/.test(r.texto)) falhas.push(`"${t}" → texto quebrado: ${r.texto}`)
  }
  // o agente de regras não pode transformar pergunta sobre a gestão em comando, nem sozinho nem com uma pergunta dele no ar
  for (const [t, assunto] of CASOS) if (assunto) { const r = entender(t, base); if (r && r.j.formato !== 'resposta') falhas.push(`"${t}" virou ${r.j.formato}`) }
  return { falhas, total: CASOS.length }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = testarGestao(process.argv.includes('--ver')); for (const f of r.falhas) console.error('ERRO ' + f); console.log(`${r.total - r.falhas.length} de ${r.total} perguntas certas.`); if (r.falhas.length) process.exit(1) }
