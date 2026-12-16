/*
 * Item 1 da varredura de dados públicos (dono aprovou em 16/12): situação do cliente no CAUC do Tesouro Nacional.
 *
 * O CAUC diz se a cidade (ou o estado) está liberada para receber transferência voluntária da União (convênio, contrato de
 * repasse, emenda que não é PIX) e para pegar empréstimo com aval da União. São uns 30 requisitos: impostos e FGTS em dia,
 * prestação de contas, relatórios fiscais enviados, mínimos da saúde e da educação, Fundeb etc.
 *
 * Fonte: Tesouro Transparente, conjunto "CAUC" (planilha CSV com o Brasil inteiro, uma linha por ente, publicada todo dia útil):
 *   municípios: .../resource/07af297a-.../download/relatorio-situacao-de-varios-entes---municipios---uf-todas---abrangencia-1.csv
 *   estados:    .../resource/83d2fbd7-.../download/relatorio-situacao-de-varios-entes---estados-e-df---uf-todas---abrangencia-1.csv
 * Formato conferido em 16/12/2026: 3 linhas antes do cabeçalho ("Data da Pesquisa: 16/12/2026", tipo de ente, abrangência),
 * separador ";", colunas UF, Nome do Ente Federado, Código IBGE (7 números na cidade, 2 no estado), ..., Fonte e um código
 * por requisito (1.1 a 5.7; o estado tem também 4.3 e 5.8). Em cada requisito:
 *   data (dd/mm/aa) = em dia, válido até aquela data;   "!" = o CAUC não achou a comprovação (pendente);
 *   "Desabilitado" = o item não está sendo cobrado hoje, para ninguém.
 * Exemplo real (16/12/2026): Maceió com tudo em dia; Alagoas com 4 pendências (1.1, 1.5, 3.2.3 e 3.2.4).
 *
 * Só o cliente (regra do dono: nada de comparar com outras cidades). Travas (regra do Bloco 1: o último dado bom fica):
 * arquivo sem o cabeçalho, sem a data da pesquisa, com poucos entes ou sem o cliente = erro claro, o dado antigo continua.
 * Guarda desde quando cada item está pendente (pendente_desde), para a tela dizer "pendente há N dias".
 */
const PACOTE = 'https://www.tesourotransparente.gov.br/ckan/dataset/72b5f371-0c35-4613-8076-c99c821a6410'
const ARQUIVOS = {
  municipio: `${PACOTE}/resource/07af297a-5e59-494a-a88a-55ddfd2f4b01/download/relatorio-situacao-de-varios-entes---municipios---uf-todas---abrangencia-1.csv`,
  estado: `${PACOTE}/resource/83d2fbd7-4369-4935-85c2-366925cc5841/download/relatorio-situacao-de-varios-entes---estados-e-df---uf-todas---abrangencia-1.csv`,
}
// se o Tesouro trocar o endereço do arquivo, a lista do pacote (CKAN) diz o novo
const API_PACOTE = 'https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=72b5f371-0c35-4613-8076-c99c821a6410'
const LINK = 'https://www.gov.br/tesouronacional/pt-br/estados-e-municipios/cauc'
const MIN_ENTES = { municipio: 5000, estado: 27 }
const DIAS_AVISO = 15 // item que vence em até 15 dias aparece como "vence logo"
const FOLGA_DIAS = 5

/** Os requisitos, com o nome oficial e o nome curto que o chefe entende. area = secretaria que cuida (Saúde, Educação). */
const ITENS = [
  ['1.1', 'Regularidade quanto a Tributos, a Contribuições Previdenciárias Federais e à Dívida Ativa da União', 'Impostos federais, INSS e dívida ativa da União'],
  ['1.2', 'Regularidade no pagamento de precatórios judiciais', 'Precatórios em dia'],
  ['1.3', 'Regularidade quanto a Contribuições para o FGTS', 'FGTS em dia'],
  ['1.4', 'Regularidade em relação à Adimplência Financeira em Empréstimos e Financiamentos concedidos pela União', 'Empréstimos da União em dia'],
  ['1.5', 'Regularidade perante o Poder Público Federal', 'Sem pendência com órgãos federais (Cadin)'],
  ['2.1.1', 'Regularidade quanto à Prestação de Contas de Recursos Federais recebidos anteriormente (SIAFI)', 'Prestação de contas de convênios antigos'],
  ['2.1.2', 'Regularidade quanto à Prestação de Contas de Recursos Federais recebidos anteriormente (Transferegov)', 'Prestação de contas de convênios (Transferegov)'],
  ['3.1.1', 'Publicação do Relatório de Gestão Fiscal (RGF)', 'Relatório de Gestão Fiscal publicado'],
  ['3.1.2', 'Encaminhamento do Relatório de Gestão Fiscal ao Siconfi', 'Relatório de Gestão Fiscal enviado ao Tesouro'],
  ['3.2.1', 'Publicação do Relatório Resumido de Execução Orçamentária (RREO)', 'Relatório do orçamento (RREO) publicado'],
  ['3.2.2', 'Encaminhamento do RREO ao Siconfi', 'Relatório do orçamento (RREO) enviado ao Tesouro'],
  ['3.2.3', 'Encaminhamento do Anexo 8 do RREO ao Siope', 'Gastos da educação informados ao SIOPE', 'educacao'],
  ['3.2.4', 'Encaminhamento do Anexo 12 do RREO ao Siops', 'Gastos da saúde informados ao SIOPS', 'saude'],
  ['3.3', 'Encaminhamento das Contas Anuais', 'Contas do ano enviadas'],
  ['3.4.1', 'Encaminhamento da Matriz de Saldos Contábeis Mensal', 'Contabilidade do mês enviada (matriz de saldos)'],
  ['3.4.2', 'Encaminhamento da Matriz de Saldos Contábeis de Encerramento', 'Contabilidade de fim de ano enviada'],
  ['3.5', 'Encaminhamento de Informações para o Cadastro da Dívida Pública (CDP)', 'Cadastro da dívida pública em dia'],
  ['3.6', 'Transparência da execução orçamentária e financeira em meio eletrônico de acesso público', 'Portal da transparência no ar'],
  ['3.7', 'Adoção de Sistema Integrado de Administração Financeira e Controle (Siafic)', 'Sistema financeiro único (Siafic)'],
  ['4.1', 'Exercício da Plena Competência Tributária', 'Cobra todos os impostos próprios'],
  ['4.2', 'Regularidade Previdenciária', 'Previdência própria em dia (CRP)'],
  ['4.3', 'Regularidade quanto à Concessão de Incentivos Fiscais', 'Incentivos fiscais regulares'],
  ['5.1', 'Aplicação Mínima de recursos em Educação', 'Mínimo da educação aplicado (25%)', 'educacao'],
  ['5.2', 'Aplicação Mínima de recursos em Saúde', 'Mínimo da saúde aplicado', 'saude'],
  ['5.3', 'Limite de Despesas com Parcerias Público-Privadas (PPP)', 'Limite de PPP respeitado'],
  ['5.4', 'Limite de operações de crédito, inclusive por antecipação de receita', 'Limite de empréstimos respeitado'],
  ['5.5', 'Regularidade na aplicação mínima do Fundeb para pagamento de profissionais da educação básica', 'Fundeb: mínimo nos salários dos professores', 'educacao'],
  ['5.6', 'Regularidade na aplicação mínima da complementação da União ao Fundeb em despesas de capital', 'Fundeb da União em obras e equipamentos', 'educacao'],
  ['5.7', 'Regularidade na aplicação de 50% da complementação VAAT do Fundeb na educação infantil', 'Fundeb VAAT: metade na educação infantil', 'educacao'],
  ['5.8', 'Regularidade na destinação mínima de recursos para a constituição do Fundeb', 'Repasse mínimo ao Fundeb', 'educacao'],
].map(([codigo, oficial, nome, area]) => ({ codigo, oficial, nome, area: area || null }))
const GRUPOS = { 1: 'Dívidas e tributos com a União', 2: 'Prestação de contas', 3: 'Relatórios e transparência', 4: 'Impostos e previdência', 5: 'Mínimos e limites da lei' }

let buscar = (url, op) => fetch(url, op)
let baixarArquivo = (url) => require('./rede').baixar(url, { timeout: 120000 })
/** Só para os testes: troca a internet por versões falsas. */
function _paraTeste({ fetch: f, baixar: b } = {}) { if (f) buscar = f; if (b) baixarArquivo = b }

/** O Tesouro publica em Latin-1 ou UTF-8 (muda de tempos em tempos): lê os dois. */
function texto(buf) {
  const u = buf.toString('utf8')
  return u.includes('�') ? buf.toString('latin1') : u
}
/** Uma linha do CSV com ";" e campos entre aspas. */
function campos(linha) {
  const out = []
  let atual = '', aspas = false
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]
    if (aspas) {
      if (c === '"' && linha[i + 1] === '"') { atual += '"'; i++ } else if (c === '"') aspas = false
      else atual += c
    } else if (c === '"') aspas = true
    else if (c === ';') { out.push(atual.trim()); atual = '' } else atual += c
  }
  out.push(atual.trim())
  return out
}
const semAcento = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** "16/12/26" ou "16/12/2026" → "2026-12-16". */
function dataIso(t) {
  const m = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)
  if (!m) return null
  const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}
const dias = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 864e5)

/** Lê a planilha inteira: data da pesquisa, cabeçalho e uma linha por ente (código IBGE → valores). */
function lerPlanilha(buf, tipo) {
  const linhas = texto(buf).split(/\r?\n/)
  let data = null, cab = null, k = 0
  for (; k < Math.min(linhas.length, 30); k++) {
    const l = linhas[k]
    const d = l.match(/Data da Pesquisa:\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i)
    if (d) data = dataIso(d[1])
    const c = campos(l)
    if (c[0] && semAcento(c[0]) === 'uf' && c.some((x) => /codigo ibge/.test(semAcento(x)))) { cab = c; break }
  }
  if (!cab) throw new Error('O Tesouro mudou o formato do CAUC (não achei o cabeçalho com UF e Código IBGE)')
  if (!data) throw new Error('O Tesouro mudou o formato do CAUC (sem a data da pesquisa)')
  const col = (re) => cab.findIndex((x) => re.test(semAcento(x)))
  const cIbge = col(/codigo ibge/), cNome = col(/nome do ente/), cUf = col(/^uf$/)
  const cItens = cab.map((x, i) => [x.trim(), i]).filter(([x]) => /^\d(\.\d){1,2}$/.test(x))
  if (cItens.length < 20) throw new Error(`O Tesouro mudou o formato do CAUC (só ${cItens.length} requisitos no cabeçalho)`)
  const entes = new Map()
  for (const l of linhas.slice(k + 1)) {
    if (!l.trim()) continue
    const c = campos(l)
    const ibge = String(c[cIbge] || '').replace(/\D/g, '')
    if (!ibge) continue
    entes.set(ibge, { nome: c[cNome], uf: c[cUf], valores: Object.fromEntries(cItens.map(([cod, i]) => [cod, (c[i] || '').trim()])) })
  }
  if (entes.size < MIN_ENTES[tipo]) throw new Error(`A planilha do CAUC veio incompleta (${entes.size} entes)`)
  return { data, entes, codigos: cItens.map(([cod]) => cod) }
}

/** Situação de um requisito: em_dia, vence_logo, vencido, pendente, desabilitado ou sem_info. */
function situacao(valor, data) {
  const v = String(valor || '').trim()
  if (v === '!') return { situacao: 'pendente', validade: null }
  if (/^desabilitad/i.test(v)) return { situacao: 'desabilitado', validade: null }
  const iso = dataIso(v)
  if (!iso) return { situacao: 'sem_info', validade: null }
  const falta = dias(data, iso)
  // os itens que o Tesouro confere todo dia trazem a data da última conferência, que pode ser de 1 ou 2 dias antes
  // da pesquisa (fim de semana, feriado): só conta como vencido depois de uma folga de 5 dias
  if (falta < -FOLGA_DIAS) return { situacao: 'vencido', validade: iso }
  if (falta < 0) return { situacao: 'em_dia', validade: iso }
  // "data de hoje" = conferido hoje pelo Tesouro (os itens que ele confere todo dia); não é "vence hoje"
  if (falta > 0 && falta <= DIAS_AVISO) return { situacao: 'vence_logo', validade: iso, dias: falta }
  return { situacao: 'em_dia', validade: iso }
}
const PROBLEMA = new Set(['pendente', 'vencido'])

/** Monta o que vai para o banco a partir da linha do cliente. antigo = o que estava salvo (para lembrar desde quando está pendente). */
function montar(ente, data, codigos, antigo) {
  const velhos = new Map(((antigo && antigo.itens) || []).map((i) => [i.codigo, i]))
  const itens = []
  for (const codigo of codigos) {
    const base = ITENS.find((i) => i.codigo === codigo) || { codigo, oficial: `Requisito ${codigo}`, nome: `Requisito ${codigo}`, area: null }
    const s = situacao(ente.valores[codigo], data)
    const it = { codigo, nome: base.nome, oficial: base.oficial, area: base.area, grupo: GRUPOS[codigo[0]] || 'Outros', valor_original: ente.valores[codigo] || '', ...s }
    if (PROBLEMA.has(s.situacao)) {
      const v = velhos.get(codigo)
      it.pendente_desde = v && PROBLEMA.has(v.situacao) && v.pendente_desde ? v.pendente_desde : data
      it.dias_pendente = dias(it.pendente_desde, data)
    }
    itens.push(it)
  }
  const conta = (sit) => itens.filter((i) => i.situacao === sit).length
  const pendentes = itens.filter((i) => PROBLEMA.has(i.situacao)).length
  return {
    valor: pendentes, unidade: pendentes === 1 ? 'pendência' : 'pendências',
    liberado: pendentes === 0, pendentes, vence_logo: conta('vence_logo'), em_dia: conta('em_dia'), desabilitados: conta('desabilitado'),
    data_pesquisa: data, ente: ente.nome, uf: ente.uf, itens,
    // quando ficou regular de novo (para o aviso "voltou a ficar liberado")
    liberado_desde: pendentes === 0 ? (antigo && antigo.liberado && antigo.liberado_desde ? antigo.liberado_desde : data) : null,
    fonte: 'Tesouro Nacional · CAUC (Tesouro Transparente)', link: LINK,
    aviso: 'Pendência no CAUC impede convênio e transferência voluntária da União (não impede as transferências obrigatórias, como FPM, SUS e Fundeb).',
  }
}

/** Endereço do arquivo: o de sempre; se não vier, pergunta ao pacote do CKAN qual é o novo. */
async function baixarCsv(tipo) {
  let buf = await baixarArquivo(ARQUIVOS[tipo]).catch(() => null)
  if (buf && buf.length > 1000) return buf
  const r = await buscar(API_PACOTE, { signal: AbortSignal.timeout(60000) }).catch(() => null)
  const j = r && r.ok ? await r.json().catch(() => null) : null
  const quer = tipo === 'estado' ? /estados/ : /municipios/
  const rec = ((j && j.result && j.result.resources) || []).find((x) => /csv/i.test(x.format || x.url || '') && quer.test(semAcento(`${x.name} ${x.url}`)))
  if (rec && rec.url) buf = await baixarArquivo(rec.url).catch(() => null)
  if (!buf || buf.length < 1000) throw new Error('O site do Tesouro Transparente não entregou a planilha do CAUC')
  return buf
}

// a planilha é a mesma para todos os clientes: baixa uma vez por rodada
const cache = new Map()
function planilha(tipo) {
  if (!cache.has(tipo)) cache.set(tipo, baixarCsv(tipo).then((b) => lerPlanilha(b, tipo)).catch((x) => { cache.delete(tipo); throw x }))
  return cache.get(tipo)
}
function esquecer() { cache.clear() }

async function coletarCauc(lugar, { antigo } = {}) {
  const tipo = lugar.tipo === 'estado' ? 'estado' : 'municipio'
  const { data, entes, codigos } = await planilha(tipo)
  const codigo = String(lugar.codigo || '').replace(/\D/g, '')
  const ente = entes.get(codigo) || entes.get(codigo.slice(0, 6)) // o Tesouro às vezes usa 6 números
  if (!ente) throw new Error(`Não achei ${lugar.nome} (código ${codigo}) na planilha do CAUC`)
  return montar(ente, data, codigos, antigo)
}

module.exports = { coletarCauc, lerPlanilha, situacao, montar, campos, dataIso, ITENS, GRUPOS, LINK, ARQUIVOS, esquecer, _paraTeste }
