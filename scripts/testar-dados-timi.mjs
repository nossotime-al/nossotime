// O Timi responde qualquer dado público, sem exceção, com a fonte e a hora da última atualização (dono 28/12). Coleta de exemplo, sem banco nem
// internet. Rodar: node scripts/testar-dados-timi.mjs (as travas também rodam). Com --ver, mostra as respostas. Página ou fonte nova: pôr em
// src/lib/agente/fontesDaPagina.ts; campo novo com nome estranho: src/lib/agente/rotulos.ts.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { detalhes, gestao, paginasDoTimi } from './agente-carregar.mjs'

const require = createRequire(import.meta.url), { montar, LEITURAS } = require('../functions/leitura.js')
const { responderQualquerDado, linhasDaFonte, pedeOResto, mostrarResto } = detalhes, { assuntoDe, leiturasDe, paginaDoQuadro } = gestao, { PAGINAS_DO_TIMI } = paginasDoTimi
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
// lida do arquivo: functions/coleta.js pede os pacotes do servidor, que as travas não têm
const fonteColeta = ler('functions/coleta.js'), iq = fonteColeta.indexOf('const QUADROS = {') + 'const QUADROS = '.length, QUADROS = Function(`return ${fonteColeta.slice(iq, fonteColeta.indexOf('}', iq) + 1)}`)()
const COLETA = Date.UTC(2026, 11, 28, 9, 12), exemplos = JSON.parse(ler('scripts/telas-vazias-exemplos.json'))
const tela = ler('src/telas/DadosTela.tsx'), PAGINAS = [...tela.slice(tela.indexOf('const FONTES = ['), tela.indexOf('] as const\ntype Fonte')).matchAll(/\{ id: '(\w+)', nome: '([^']+)'(?:(?!assunto|\}).)*(?:assunto: '([^']+)')?/g)].map(([, id, nome, assunto]) => ({ id, nome, assunto: assunto ?? '' })).filter((f) => !['metas', 'mais'].includes(f.id))

/** Linhas de verdade onde o exemplo só diz "Exemplo": bairro, escola, hospital, contrato, obra. */
const cheio = (tipo) => {
  const d = structuredClone(exemplos[tipo])
  for (const [f, v] of Object.entries(d)) if (v && typeof v === 'object' && !['lugar', 'pni_meses'].includes(f)) { v.coletado_em = COLETA; if (!v.fonte || /^(?:Exemplo|Fonte oficial)$/.test(v.fonte)) v.fonte = `Fonte de ${f}` }
  d.cvli_bairros.bairros_cidades = [{ chave: 'maceio', nome: 'Maceió', total: { mes: 29, ano: 120 }, bairros: [{ nome: 'Benedito Bentes', chave: 'bb', mes: 10, ano: 23, mes_ano_passado: 6, ano_ano_passado: 19 }, { nome: 'Jacintinho', chave: 'j', mes: 4, ano: 15, mes_ano_passado: 5, ano_ano_passado: 17 }] }]
  d.bairros_populacao.blocos[0].barras = [{ nome: 'Benedito Bentes', n: 108000, txt: '108.000' }, { nome: 'Jatiúca', n: 42000, txt: '42.000' }]
  d.enem_escolas.escolas = [{ nome: 'Escola Estadual Moreira e Silva', rede: 'estadual', media: 498.3, participantes: 77 }, { nome: 'Escola Municipal Zumbi dos Palmares', rede: 'municipal', media: 471.9, participantes: 31 }]
  d.rx_hospitais.internacoes.unidades = [{ cnes: '1', nome: 'Hospital Geral do Estado', internacoes: 1830, valor: 4210000, dias: 11000, obitos: 140, media_dias: 6, mortalidade: 7.7 }, { cnes: '2', nome: 'Santa Casa de Misericórdia', internacoes: 940, valor: 2110000, dias: 4000, obitos: 41, media_dias: 4.3, mortalidade: 4.4 }]
  d.cnes.unidades = { 1: { cnes: '7', nome: 'UBS Aliomar de Almeida Lins', tipo: 'Unidade básica', endereco: 'Rua Dr. Zerbini, 10', bairro: 'Tabuleiro do Martins', fone: '(82) 3312-0000', turno: 'Manhã e tarde' } }
  d.compras_pncp.secretarias = { sms: { nome: 'Secretaria Municipal de Saúde', area: 'saude', total: 41e6, quantos: 88, vencem_60: 6, contratos: [{ id: 'a', objeto: 'Compra de insulina', fornecedor: 'Alfa Saúde Ltda', valor: 1254000, assinado: '2026-02-10', fim: '2027-02-10' }] }, semed: { nome: 'Secretaria Municipal de Educação', area: 'educacao', total: 63e6, quantos: 40, vencem_60: 2, contratos: [{ id: 'b', objeto: 'Reforma de escolas', fornecedor: 'Beta Engenharia', valor: 8300000, assinado: '2026-03-01', fim: '2026-12-31' }] } }
  d.munic_estrutura.blocos = { cultura: { edicao: 2024, titulo: 'Cultura', grupos: [{ titulo: 'Equipamentos', itens: [{ q: 'Tem biblioteca pública', a: 'Sim' }, { q: 'Tem museu', a: 'Sim, 4' }, { q: 'Tem teatro municipal', a: 'Não' }] }] }, esporte: { edicao: 2023, titulo: 'Esporte', grupos: [{ titulo: 'Estrutura', itens: [{ q: 'Tem ginásio poliesportivo', a: 'Sim' }] }] }, mulheres: { edicao: 2023, titulo: 'Mulheres', grupos: [{ titulo: 'Serviços', itens: [{ q: 'Tem casa abrigo para mulheres', a: 'Não' }] }] }, transporte: { edicao: 2024, titulo: 'Transporte', grupos: [{ titulo: 'Transporte coletivo', itens: [{ q: 'Tem ônibus intermunicipal', a: 'Sim' }] }] },
    ...Object.fromEntries(['riscos', 'habitacao', 'meio_ambiente', 'governanca', 'planejamento', 'direitos_humanos', 'primeira_infancia', 'agropecuaria'].map((k) => [k, { edicao: 2023, titulo: k.replace('_', ' '), grupos: [{ titulo: 'Gestão', itens: [{ q: `Tem plano de ${k.replace('_', ' ')}`, a: 'Sim' }] }] }])) }
  d.zarc.cidade = { culturas: 2, lista: [{ cultura: 'Milho', manejo: 'Sequeiro', janelas20: ['1º de abril a 10 de maio'] }, { cultura: 'Feijão', manejo: 'Sequeiro', janelas20: ['11 de maio a 30 de junho'] }] }
  d.chuva_defesa_civil.inmet.avisos = [{ id: '1', evento: 'Chuvas intensas', severidade: 'Perigo', inicio: '2026-12-28', fim: '2026-12-29', riscos: ['Alagamento'] }]
  d.chuva_defesa_civil.cemaden.alertas = [{ id: 'c', municipio: 'Maceió', evento: 'Deslizamento', nivel: 'Alto' }]
  d.sih.serie = [{ mes: '2026-07', internacoes: 5010, taxa_mortalidade: 6 }, { mes: '2026-08', internacoes: 5230, taxa_mortalidade: 6.1 }]
  d.sipia_conselho_tutelar ??= structuredClone(exemplos.municipio.sipia_conselho_tutelar); d.saude_bairros ??= structuredClone(exemplos.municipio.saude_bairros); d.ouvidoria_falabr ??= structuredClone(exemplos.municipio.ouvidoria_falabr)
  return d
}
export const monta = (tipo, area = null) => {
  const bruto = cheio(tipo), leituras = {}, lidas = []
  for (const q of Object.keys(LEITURAS)) { let l = null; try { l = montar(q, bruto, {}) } catch { /* sem exemplo */ } if (l) leituras[q] = { ...l, coletado_em: COLETA } }
  return { bruto, lidas, dados: { fontes: PAGINAS.filter((f) => !area || AREA[area].includes(f.id)), leituras: leiturasDe(leituras, area), resumo: [] }, area, estado: tipo === 'estado', ler: async (f) => { lidas.push(f); return f.split('/').reduce((o, k) => o?.[k], bruto) } }
}
const AREA = { saude: ['datasus', 'datasus2', 'emendas', 'compras', 'obras', 'siconfi', 'repasses', 'emendaspix', 'transferencias', 'convenios', 'cauc'] }
export async function perguntar(t, m, semOutra = true) { const a = assuntoDe(t); if (!a || a.assunto === 'pente') return null; return responderQualquerDado(t, { ...m, claro: a.claro, fundo: semOutra && a.pergunta }) }

/** [pergunta, o que a resposta tem de dizer, a página, secretaria] */
export const CASOS = [
  ['quantas mortes violentas no Benedito Bentes?', /10|23/, 'cvli'], ['qual a população do Benedito Bentes?', /108\.000/, 'bairros'], ['quantos moradores tem a Jatiúca?', /42\.000/], ['qual a nota do ENEM da escola Moreira e Silva?', /498,3/, 'enem'], ['quantas internações teve o Hospital Geral do Estado?', /1\.830/, 'datasus'], ['quantas mortes na Santa Casa?', /41/, 'datasus'],
  ['qual o telefone da UBS Aliomar de Almeida Lins?', /3312-0000/, 'datasus'], ['qual o contrato da insulina?', /1,3 mi|1\.254\.000/, 'compras'], ['quanto a Alfa Saúde recebe?', /Insulina|insulina/i, 'compras'], ['quais contratos da secretaria de educação?', /Reforma de escolas|63 mi/, 'compras'],
  ['a cidade tem museu?', /Sim, 4/, 'cultura'], ['tem teatro municipal?', /não/i, 'cultura'], ['tem casa abrigo para mulheres?', /não/i, 'direitos'], ['tem ginásio poliesportivo?', /sim/i, 'esporte'], ['quando plantar milho?', /1º de abril/, 'zarc'], ['tem alerta de chuva?', /Deslizamento|Chuvas intensas/, 'chuva'],
  ['quantos homicídios em 2021?', /350/, 'homicidios'], ['quantas internações em agosto de 2026?', /5\.230/, 'datasus'], ['quantos roubos de veículo?', /\d/, 'seguranca'], ['quantos estupros?', /\d/], ['quantos passageiros no aeroporto?', /2\.310\.000|2,3 mi/, 'aeroporto'], ['quantos presos temos?', /5\.972/, 'presidios'], ['quantas motos tem na cidade?', /143\.455/, 'frota'],
  ['quantos guardas municipais?', /811/, 'guarda'], ['como está a obesidade?', /26,8%/, 'vigitel'], ['quantas praias impróprias?', /\d/, 'praias'], ['quantas pessoas moram em favela?', /158\.700/, 'favelas'], ['qual a nota no IDSC?', /44,1/, 'idsc'], ['quanto temos de crédito rural?', /24,5 mi/, 'credito'], ['quantos aposentados na previdência?', /5\.544/, 'previdencia'],
  ['quanto foi a exportação?', /US\$ 291 mi/, 'exportacoes'], ['quantas empresas ativas?', /118\.400/, 'empresascnpj'], ['qual a perda de água?', /48,7%/, 'aguaesgoto'], ['quantas denúncias no disque 100?', /1\.931/, 'disque100'], ['quantos projetos na Lei Rouanet?', /\d/, 'rouanet'], ['quanto recebemos de royalties?', /29,5 mi/, 'royalties'], ['quantos bens tombados em Maceió?', /2/, 'patrimonio'],
  ['quantas horas ficamos sem luz?', /18,3/, 'energia'], ['quantos pescadores registrados?', /2\.410/, 'pesca'], ['quem é o prestador de água?', /./, 'aguaesgoto'], ['quanto a prefeitura arrecadou de ISS?', /690 mi/, 'arrecadacao'], ['qual a dívida ativa?', /3,91 bi/, 'dividaativa'], ['quantos agentes comunitários?', /\d/], ['quantos focos de queimada?', /41/, 'queimadas'],
  // fotos do dono, 28/12 15h41: pedir para ver é perguntar
  ['Veja em dados públicos a quantidade de passageiros aeroporto de Maceió', /2\.310\.000/, 'aeroporto'], ['Timi, veja quantos passageiros teve o aeroporto de Maceió esse ano', /2\.310\.000/, 'aeroporto'], ['me passa o número de passageiros do aeroporto', /2\.310\.000/, 'aeroporto'], ['quantidade de passageiros aeroporto', /2\.310\.000/, 'aeroporto'],
  ['pesquise nos dados públicos quantos presos temos', /5\.972/, 'presidios'], ['procura nos dados públicos a população', /995\.134/, 'ibge'], ['veja o desemprego', /8,4%/, 'desemprego'], ['me traga os dados de emendas', /28,9 mi/, 'emendas'],
  ['quantos contratos vencem em 60 dias?', /87/, 'compras'], ['quais as pendências do CAUC?', /FGTS/, 'cauc'], ['quais obras paralisadas?', /Creche|7/, 'obras'], ['qual a população de Maceió?', /995\.134/, 'ibge'],
  // secretaria: das páginas que somam a cidade, só a linha da área dela
  ['quais contratos da secretaria de saúde?', /insulina|41 mi/i, 'compras', 'saude'], ['qual o contrato da reforma de escolas?', null, null, 'saude'],
]
/** A cor do dado (dono 28/12 11h33, foto): bom verde, regular amarelo, ruim vermelho, e o que não se mede sem cor. [pergunta, linha ('' = o número grande), cor] */
export const CORES = [
  ['dados do Anuário de Segurança Pública', 'Estelionato', 'bom'], ['dados do Anuário de Segurança Pública', 'Homicídios de mulheres', 'ruim'], ['quantas pendências no CAUC?', '', 'ruim'], ['como está o desemprego?', '', 'ruim'], ['quantos passageiros no aeroporto?', '', 'bom'],
  ['dados de Contas (Siconfi)', 'Gasto com pessoal', 'atencao'], ['dados de Contas (Siconfi)', 'Aplicado no ensino', 'ruim'], ['dados de Contas (Siconfi)', 'Fundeb nos salários', 'bom'], ['dados de Dengue por distrito e bairro', 'Casos prováveis', 'atencao'],
  // achado na coleta inteira, e não no resumo
  ['quantas mortes violentas no Benedito Bentes?', '', 'ruim'], ['quantas mortes violentas no Jacintinho?', '', 'bom'], ['quantas mortes na Santa Casa?', '', 'ruim'], ['quantos presos temos?', 'Ocupação', 'ruim'], ['qual a perda de água?', '', 'ruim'],
  // não se mede: só informa, é texto, já passou ou é de outro lugar
  ['qual a população de Maceió?', '', 'neutro'], ['quantas motos tem na cidade?', '', 'neutro'], ['quando plantar milho?', '', 'neutro'], ['tem teatro municipal?', '', 'neutro'], ['quantos homicídios em 2021?', '', 'neutro'], ['quantas mortes violentas no Benedito Bentes?', 'No mesmo mês do ano passado', 'neutro'], ['dados do Conselho Tutelar', 'Violações no Brasil', 'neutro'], ['qual o contrato da insulina?', '', 'neutro'],
]
const HORA = /Última atualização: 28\/12\/2026 às 06:12\./, FEIO = /undefined|NaN|\[object|—|\bIA\b|Gemini|Meta AI|coletado_em|Exemplo: Exemplo: Exemplo/
export async function testarDados(ver = false) {
  const falhas = [], m = monta('municipio'), e = monta('estado'), limpa = (t) => t.replace(/\u00a0/g, ' ')
  // 1) nenhuma página e nenhuma fonte de fora
  for (const f of PAGINAS) if (!PAGINAS_DO_TIMI[f.id]) falhas.push(`a página "${f.nome}" (${f.id}) não está em fontesDaPagina.ts: o Timi não responde sobre ela`)
  for (const [q, l] of Object.entries(QUADROS)) { const t = PAGINAS_DO_TIMI[q]?.fontes ?? []; for (const f of l) if (!t.includes(f)) falhas.push(`a fonte ${f} da página ${q} não está em fontesDaPagina.ts`) }
  // 2) toda página responde pelo nome, com número, fonte e hora, na cidade e no estado
  for (const [onde, x] of [['cidade', m], ['estado', e]]) for (const f of PAGINAS) {
    const r = await responderQualquerDado(`dados de ${f.nome}`, { ...x, claro: true, fundo: true }), t = limpa(r?.texto ?? '')
    if (ver && onde === 'cidade') console.log(`\n> dados de ${f.nome}\n[${r?.abrir}] ${t}`)
    if (!/Fontes?: /.test(t) || !HORA.test(t) || !/\d|sim|não/i.test(t.split('Font')[0])) falhas.push(`${onde}: "dados de ${f.nome}" sem número, fonte ou hora → ${t.slice(0, 200)}`)
    if (FEIO.test(t)) falhas.push(`${onde}: "dados de ${f.nome}" → texto quebrado: ${t.slice(0, 300)}`)
  }
  // 3) toda fonte vira linhas que dá para procurar, e cada linha com nome próprio é achada pelo nome
  let linhas = 0
  for (const x of [m, e]) for (const f of PAGINAS) for (const fonte of PAGINAS_DO_TIMI[f.id].fontes) {
    const l = linhasDaFonte(fonte, x.bruto[fonte], f); linhas += l.length
    if (!l.length) falhas.push(`a fonte ${fonte} (${f.id}) não virou nenhuma linha`)
    for (const r of l) for (const c of r.campos) if (FEIO.test(c.nome + ' ' + c.mostra) || /_/.test(c.nome)) falhas.push(`${fonte}: campo sem nome de gente: ${c.k} = ${c.nome}`)
  }
  // 4) as perguntas do dia a dia
  for (const [t, re, pagina, area] of CASOS) {
    const x = area ? monta('municipio', area) : m, r = await perguntar(t, x), s = limpa(r?.texto ?? '')
    if (ver) console.log(`\n> ${t}\n${r ? `[${r.abrir}] ${s}` : '(não achou)'}`)
    if (re === null ? /Beta|Reforma/.test(s) : !r || !re.test(s) || !HORA.test(s) || !/Fontes?: /.test(s) || (pagina && r.abrir !== `dados:${pagina}`)) falhas.push(`"${t}" → ${r ? `[${r.abrir}] ${s.slice(0, 260)}` : 'sem resposta'}`)
    if (r?.quadro && (r.quadro.linhas.length > 6 || JSON.stringify(r.quadro).length > 2200)) falhas.push(`"${t}" → resposta grande demais`)
  }
  // 4b) cada número com a sua cor
  const t27 = (id, titulo, uf, brasil) => ({ id, titulo, colunas: [], principal: { rotulo: 'Taxa 2025', uf, brasil, posicao: 9, estados: 27 } }), c = monta('municipio')
  c.bruto.anuario_fbsp.tabelas = [t27('estelionato', 'Estelionato e Estelionato por meio eletrônico', 780, 1019), t27('feminicidio', 'Homicídios de mulheres e feminicídios', 1.8, 1.4)]
  c.dados.leituras.anuario = { ...montar('anuario', c.bruto, {}), coletado_em: COLETA }; c.dados.lugar = { tipo: 'municipio', nome: 'Maceió' }
  for (const [t, nome, cor] of CORES) {
    const r = /^dados d/.test(t) ? await responderQualquerDado(t, { ...c, claro: true, fundo: true }) : await perguntar(t, c), l = nome ? [...(r?.quadro?.linhas ?? []), ...(r?.resto?.linhas ?? [])].find((x) => x.nome.startsWith(nome)) : r?.quadro
    if (ver) console.log(`cor: ${t} ${nome} → ${l?.tom}`)
    if (l?.tom !== cor) falhas.push(`"${t}" ${nome}: a cor devia ser ${cor} e veio ${l ? l.tom : 'sem a linha'}`)
  }
  // 5) lista grande: "mostra o resto" traz tudo, até o fim
  for (const t of ['mostra o resto', 'mais', 'os outros', 'e as outras?']) if (!pedeOResto(t)) falhas.push(`"${t}" não pede o resto da lista`)
  for (const t of ['mais dengue', 'como está a saúde?', 'resto da obra']) if (pedeOResto(t)) falhas.push(`"${t}" virou "mostra o resto"`)
  let r = await responderQualquerDado('dados do Raio-X do bairro', { ...m, claro: true, fundo: true }), voltas = 0; while (r?.resto && voltas++ < 20) r = mostrarResto(r.resto)
  if (!voltas || r?.resto || !HORA.test(limpa(r?.texto ?? ''))) falhas.push(`"mostra o resto" não chega ao fim da lista com a fonte e a hora (${voltas} voltas)`)
  // 6) no Governo, qualquer município do estado (dono 28/12)
  const { testarCidades } = await import('./testar-cidades-timi.mjs'), cid = await testarCidades(ver); falhas.push(...cid.falhas)
  return { falhas, total: PAGINAS.length * 2 + CASOS.length + CORES.length + cid.total, linhas }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = await testarDados(process.argv.includes('--ver')); for (const f of r.falhas) console.error('ERRO ' + f); console.log(`Timi e os dados públicos: ${PAGINAS.length} páginas, ${r.linhas} linhas procuráveis, ${r.total} perguntas, ${r.falhas.length} falhas.`); if (r.falhas.length) process.exit(1) }
