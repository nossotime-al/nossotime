/*
 * Pente-fino cruzado: uma FICHA por empresa em cada pasta (pago mês a mês, tipo de despesa, contratos) e regras fixas sobre ela.
 *
 * Dono 23/12: "os gastos da saúde do Estado é um caos, tem muita coisa errada e não tá pegando". Uma leitura de teste das 1.653
 * empresas do Estado achou o que as outras regras não olhavam, e ele decidiu: "ensine a um robô a fazer o que ela fez, treine ele com
 * essas regras e desligue a ia, não usaremos mais pra o pente fino". Aqui NÃO há chamada paga: só conta sobre o que os portais publicam.
 *
 * O que entrou por causa daquela leitura:
 *  - despesa de anos anteriores (serviço de outro ano, sem empenho na época certa), por empresa e por pasta;
 *  - o contrato, o ritmo e o acabado olhados DENTRO de cada pasta, e o cruzamento desses fatos: um sozinho é "de olho", dois são grave;
 *  - indenização e empresa privada paga como repasse a município.
 * Cuidados que ela ensinou: o portal do Estado repete o mesmo contrato em cada ano (conta uma vez), troca o subtipo das despesas de anos
 * anteriores (não vale como sinal) e tem contrato digitado com valor de poucos reais (não serve de comparação).
 */
const { chaveCredor, documentoNoNome, nomeCredor } = require('./pente-fino-portal')
const { ORGAO_OU_FOLHA, UG_DE_FORA, sem, marcarGrave, foraDoRitmo, reais, nomeMes } = require('./pente-fino-sinais')
const { pastaDoOrgao } = require('./pente-fino-pastas')

const MINIMO = 50e3
/** Limites das regras (em reais), calibrados com a leitura de 23/12. */
const REGRA = { anterior: 500e3, anterior_parte: 0.2, anterior_forte: 5e6, anterior_muito: 10e6, sem_contrato: 1e6, acima: 1.25, acima_sobra: 200e3, contrato_valido: 10e3, vencido: 500e3, vencido_dias: 30, vencido_forte_dias: 365, vencido_forte: 1e6, sem_contrato_forte: 5e6, acima_forte: 5e6, concentra: 0.05, concentra_valor: 10e6, de_uma_vez: 1e6, de_uma_vez_parte: 0.5, de_uma_vez_meses: 3, antes: 100e3, indenizacao: 500e3, domina: 0.5, domina_valor: 1e6, pasta: 5e6, pasta_parte: 0.2, pasta_forte: 50e6, pasta_forte_parte: 0.3 }
/** Sinais que contam o mesmo problema valem um só na hora de virar grave (igual aos tipos de pente-fino-sinais.js). */
const GRUPO = { sem_contrato: 'contrato', vencido: 'contrato', antes: 'contrato', acima: 'contrato', indenizacao: 'fora_do_ano', exercicio_anterior: 'fora_do_ano' }
/** Nome de órgão e de banco que os portais abreviam: não são empresa contratada. Só fica fora daqui; os alertas de antes seguem como estão. */
const PUBLICO = /^fundo\b|\bpref muni|unibanco|bradesco|santander/
const ANOS_ANTERIORES = /exercicios? anterior/
/** Dinheiro que sai por convênio, desapropriação ou auxílio: não passa pela lista de contratos, então a falta dele sozinha não é grave. */
const SEM_LISTA_DE_CONTRATO = /^(subvenc|contribuic|auxilio|outros auxilios|aquisicao de imoveis|sentencas|premiacoes)/
/** As duas primeiras palavras que identificam a empresa: servem para achar o contrato guardado com o nome escrito de outro jeito. */
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'ltda', 'sa', 'me', 'epp', 'eireli', 'cia', 'instituto', 'associacao', 'empresa', 'consorcio', 'cooperativa', 'fundacao', 'servicos', 'comercio', 'construtora', 'brasil', 'brasileiro', 'brasileira', 'centro', 'grupo'])
const raiz = (nome) => sem(nome).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((p) => p.length > 1 && !VAZIAS.has(p)).slice(0, 2).join(' ')

const curto = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const EMPRESA = /\b(ltda|eireli|epp|me|s\/?a|cia|servicos?|comercio|distribuid\w*|hospital\w*|clinica\w*|instituto|associacao|fundacao|cooperativa|santa casa|laborator\w*|industria|construt\w*|engenharia|transport\w*|medic\w*|farmac\w*|produtos|solucoes|tecnologia|consultoria|grupo|centro|sociedade)\b/

/**
 * Uma ficha por empresa em cada pasta. Folha, imposto, banco e outro órgão público ficam fora (não são compra; seguem no Fora da curva).
 * @param {{ pagos: object, itens?: object, contratos?: object[], sinais?: Map<string, string[]> }} d pagos {AAAA-MM: {linhas}}; itens {AAAA-MM: [órgão, credor, elemento, subelemento, valor, dias][]}
 */
function montarFichas({ pagos = {}, itens = {}, contratos = [], sinais = new Map() }, { area = null, minimo = MINIMO } = {}) {
  const meses = Object.keys(pagos).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort()
  const fichas = new Map(), pasta = new Map()
  const fora = { orgaos: 0, pessoas: 0, pequenas: 0, valor_pequenas: 0 }
  const daEmpresa = (credor, ug) => {
    const nome = sem(credor)
    if (!ug || UG_DE_FORA.test(sem(ug)) || /poder judiciario/.test(sem(ug))) return null
    const p = pastaDoOrgao(ug)
    if (area && p.chave !== area) return null
    const k = chaveCredor(credor) || nome
    return k ? { p, k, nome, id: `${p.chave}|${k}` } : null
  }
  for (const m of meses) for (const l of (pagos[m] && pagos[m].linhas) || []) {
    const v = Number(l.valor) || 0, e = v ? daEmpresa(l.credor, l.ug) : null
    if (!e) continue
    const f = fichas.get(e.id) || { chave: e.id, k: e.k, pasta: e.p.chave, credor: nomeCredor(l.credor) || l.credor, orgao: ORGAO_OU_FOLHA.test(e.nome) || PUBLICO.test(e.nome), total: 0, mes: {}, ugs: {}, dias: 0, quase: 0, tipos: {}, anterior: 0, anterior_meses: 0 }
    f.total += v; f.mes[m] = (f.mes[m] || 0) + v; f.ugs[l.ug] = (f.ugs[l.ug] || 0) + v
    f.dias += Number(l.n) || 0; f.quase += Number(l.quase) || 0
    fichas.set(e.id, f)
  }
  for (const m of meses) {
    const vistos = new Set()
    for (const [ug, credor, el, sub, v] of itens[m] || []) {
      const e = daEmpresa(credor, ug), f = e && fichas.get(e.id)
      if (!f) continue
      const t = `${el} > ${sub}`; f.tipos[t] = (f.tipos[t] || 0) + (Number(v) || 0)
      if (ANOS_ANTERIORES.test(sem(el))) { f.anterior += Number(v) || 0; if (!vistos.has(e.id)) { vistos.add(e.id); f.anterior_meses++ } }
    }
  }
  const porCredor = new Map()
  // o portal do Estado repete o mesmo contrato em cada ano: fica um só, com o maior valor e a última data de fim
  const unicos = new Map()
  for (const c of contratos) {
    const k = chaveCredor(c.credor), u = `${k}|${c.numero || c.cod || c.objeto}|${sem(c.orgao)}|${c.ini || ''}`, ja = unicos.get(u)
    if (k && !ja) unicos.set(u, { ...c })
    else if (k) { ja.valor = Math.max(Number(ja.valor) || 0, Number(c.valor) || 0); if (String(c.fim || '') > String(ja.fim || '')) ja.fim = c.fim }
  }
  for (const c of unicos.values()) { const k = chaveCredor(c.credor); porCredor.set(k, [...(porCredor.get(k) || []), c]) }
  const comRaiz = new Map(contratos.map((c) => [raiz(c.credor), c.credor]))
  const saida = []
  for (const f of fichas.values()) {
    if (f.orgao) { fora.orgaos++; continue }
    const cs = porCredor.get(f.k) || []
    if (!cs.length && !EMPRESA.test(sem(f.credor)) && documentoNoNome(f.credor)?.tipo !== 'cnpj') { fora.pessoas++; continue }
    if (f.total < minimo) { fora.pequenas++; fora.valor_pequenas += f.total; continue }
    f.contratos = cs
    if (!cs.length && raiz(f.credor)) f.parecido = comRaiz.get(raiz(f.credor)) || ''
    pasta.set(f.pasta, (pasta.get(f.pasta) || 0) + f.total)
    saida.push(f)
  }
  for (const f of saida) f.parte = f.total / pasta.get(f.pasta)
  // empresas do mesmo tipo de despesa lado a lado: é a comparação que mostra a que destoa
  const maior = (f) => Object.entries(f.tipos).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
  saida.sort((a, b) => a.pasta.localeCompare(b.pasta) || maior(a).localeCompare(maior(b)) || b.total - a.total)
  return { fichas: saida.map((f, i) => ({ ...f, n: i + 1, sinais: sinais.get(f.k) || [] })), meses, fora }
}

const dias = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5
const pct = (x) => `${Math.round(100 * x)}%`
/** Fatos que só somam: sozinhos, ou só entre eles, ficam de olho. */
const SO_SOMA = new Set(['domina', 'concentra', 'de_uma_vez'])
/** O alerta das outras regras que já diz o mesmo fato. */
const JA_DITO = { ritmo: /fora do ritmo/i, sem_contrato: /sem contrato publicado/i, acima: /pago acima do contrato/i, vencido: /já acabou|vencido e ainda/i, antes: /antes do contrato/i, domina: /domina o órgão/i, de_uma_vez: /quase tudo num mês/i }
const NOME_DO_SINAL = [['fechada', /cnpj fechado|impedida de contratar/i]]

/** Os fatos de uma ficha: { sinal, texto }. O texto diz a conta, com os números do portal. */
function fatosDaFicha(f, meses, { atual, totalDaPasta = 0 } = {}) {
  const out = [], add = (sinal, texto, x = {}) => out.push({ sinal, texto, ...x })
  const cs = f.contratos, soma = cs.reduce((t, c) => t + (Number(c.valor) || 0), 0)
  if (f.anterior >= REGRA.anterior && (f.anterior >= REGRA.anterior_parte * f.total || f.anterior >= REGRA.anterior_forte)) add('exercicio_anterior', `${reais(f.anterior)} (${pct(f.anterior / f.total)} do que recebeu) saíram como despesa de anos anteriores, em ${f.anterior_meses} ${f.anterior_meses === 1 ? 'mês' : 'meses'}`, { forte: f.anterior >= REGRA.anterior_muito || (f.anterior >= REGRA.anterior_forte && f.anterior >= REGRA.anterior_parte * f.total) })
  const tem = out.length > 0
  if (!cs.length) { if (f.total >= (tem ? REGRA.anterior : REGRA.sem_contrato)) {
    const convenio = Object.entries(f.tipos).filter(([t]) => SEM_LISTA_DE_CONTRATO.test(sem(t))).reduce((t, [, v]) => t + v, 0) >= f.total / 2
    add('sem_contrato', f.parecido ? `nenhum contrato com este nome foi encontrado, mas há um com nome parecido (${curto(f.parecido, 60)})` : 'nenhum contrato desta empresa foi encontrado', { forte: !convenio && !f.parecido && f.total >= REGRA.sem_contrato_forte })
  } } else {
    // valor pago nesta pasta contra TODOS os contratos da empresa: a conta mais a favor dela
    if (soma >= REGRA.contrato_valido && f.total > (tem ? 1.1 : REGRA.acima) * soma && f.total - soma >= REGRA.acima_sobra) add('acima', `os contratos encontrados somam ${reais(soma)}`, { forte: (f.total >= 2 * soma && f.total - soma >= 500e3) || f.total - soma >= REGRA.acima_forte })
    const fins = cs.map((c) => c.fim).filter(Boolean).sort(), fim = fins[fins.length - 1]
    if (fim && fins.length === cs.length) {
      const depois = meses.filter((m) => dias(`${m}-01`, fim) > REGRA.vencido_dias).reduce((t, m) => t + (f.mes[m] || 0), 0)
      // menos de 1 ano depois do fim costuma ser aditivo que o portal não mostrou: sozinho ou cruzado com o ritmo, fica de olho
      if (depois >= REGRA.vencido) add('vencido', `o último contrato acabou em ${fim.split('-').reverse().join('/')} e ${reais(depois)} saíram depois disso`, { forte: meses.filter((m) => dias(`${m}-01`, fim) > REGRA.vencido_forte_dias).reduce((t, m) => t + (f.mes[m] || 0), 0) >= REGRA.vencido_forte, recente: !meses.some((m) => (f.mes[m] || 0) > 0 && dias(`${m}-01`, fim) > REGRA.vencido_forte_dias) })
    }
    const inis = cs.map((c) => c.ini).filter(Boolean).sort()
    if (inis.length === cs.length) {
      const antes = meses.filter((m) => dias(inis[0], `${m}-28`) > 31).reduce((t, m) => t + (f.mes[m] || 0), 0)
      if (antes >= REGRA.antes) add('antes', `${reais(antes)} saíram antes do primeiro contrato, que começa em ${inis[0].split('-').reverse().join('/')}`)
    }
  }
  const fechados = meses.filter((m) => !atual || m < atual), [r] = foraDoRitmo(fechados.map((m) => f.mes[m] || 0))
  if (r) add('ritmo', `recebeu ${reais(r.pago)} em ${nomeMes(fechados[r.i])}, quando o normal é ${reais(r.normal)} por mês${r.falta > 0 ? `, já descontados ${reais(r.falta)} atrasados` : ''}`)
  const tipo = (re) => Object.entries(f.tipos).filter(([t]) => re.test(sem(t))).reduce((t, [, v]) => t + v, 0)
  const ind = tipo(/^indeniza/)
  if (ind >= REGRA.indenizacao) add('indenizacao', `${reais(ind)} saíram como indenização, que é pagamento sem contrato valendo`, { forte: ind >= 1e6 && ind >= f.total / 2 })
  const repasse = tipo(/fundo a fundo/)
  if (repasse >= REGRA.indenizacao && /\b(ltda|eireli|epp|me|s\/?a|hospitalar)\b/.test(sem(f.credor))) add('tipo_errado', `${reais(repasse)} foram lançados como repasse a município, mas quem recebeu é uma empresa`)
  if (totalDaPasta && f.total >= REGRA.domina_valor && f.total >= REGRA.domina * totalDaPasta) add('domina', `leva ${pct(f.total / totalDaPasta)} do que a pasta paga a empresas`)
  if (totalDaPasta && f.total >= REGRA.concentra_valor && f.total >= REGRA.concentra * totalDaPasta && f.total < REGRA.domina * totalDaPasta) add('concentra', `fica com ${pct(f.total / totalDaPasta)} do que a pasta paga a empresas`)
  const pagos = Object.values(f.mes).filter((v) => v > 0), maiorMes = Math.max(0, ...pagos)
  if (maiorMes >= REGRA.de_uma_vez && pagos.length <= REGRA.de_uma_vez_meses && maiorMes >= REGRA.de_uma_vez_parte * f.total) add('de_uma_vez', `${reais(maiorMes)} saíram num mês só, e ela só recebeu em ${pagos.length} ${pagos.length === 1 ? 'mês' : 'meses'}`)
  // o que as outras regras já provaram sobre a empresa entra só para cruzar; o texto delas já está no caso
  for (const [k, re] of NOME_DO_SINAL) if (f.sinais.some((s) => re.test(String(s).split(': ')[0]))) out.push({ sinal: k, texto: '', antigo: true })
  return out
}

const NOME = { acima: 'Recebeu acima dos contratos', exercicio_anterior: 'Muito pago como dívida de anos anteriores', indenizacao: 'Pago por indenização', sem_contrato: 'Recebeu sem contrato encontrado', vencido: 'Recebendo com contrato vencido', antes: 'Recebeu antes do contrato', tipo_errado: 'Tipo de despesa não combina', ritmo: 'Pagamento fora do ritmo na pasta', domina: 'Uma empresa domina a pasta', concentra: 'Muito dinheiro numa empresa só', de_uma_vez: 'Milhões pagos de uma vez' }
const CONFERIR = { acima: 'os aditivos e a nota de cada pagamento', exercicio_anterior: 'o processo de reconhecimento da dívida e por que não foi empenhada no ano certo', indenizacao: 'o processo da indenização', sem_contrato: 'o contrato, convênio ou credenciamento', vencido: 'o aditivo ou o contrato novo', antes: 'o que cobria o serviço antes do contrato', tipo_errado: 'a classificação da despesa', ritmo: 'as notas e as medições do mês', domina: 'se houve disputa', concentra: 'se houve disputa e o que foi entregue', de_uma_vez: 'a entrega e o recebimento do material ou serviço' }
/** Do mais sério para o menos: o primeiro dá nome ao alerta. */
const ORDEM = Object.keys(NOME)

/** Os casos de todas as fichas. Grave: um fato muito forte, ou dois problemas diferentes, um deles de dinheiro errado. */
function casosCruzados(d, { agora = Date.now(), area = null } = {}) {
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7), { fichas, meses } = montarFichas(d, { area })
  return { ...casosDasFichas(fichas, meses, atual), fichas: fichas.length }
}

/** Só a conta, sobre fichas já montadas. */
function casosDasFichas(fichas, meses, atual) {
  const daPasta = new Map()
  for (const f of fichas) { const p = daPasta.get(f.pasta) || { total: 0, anterior: 0, empresas: 0, orgao: '', maior: 0 }; p.total += f.total; p.anterior += f.anterior; if (f.anterior) p.empresas++; if (f.total > p.maior) { p.maior = f.total; p.orgao = maiorUg(f) } daPasta.set(f.pasta, p) }
  const casos = []
  for (const f of fichas) {
    const fatos = fatosDaFicha(f, meses, { atual, totalDaPasta: daPasta.get(f.pasta).total }), novos = ORDEM.map((s) => fatos.find((x) => x.sinal === s && !x.antigo)).filter(Boolean)
    // só conta para o grave o que esta ficha prova; os outros sinais da empresa se cruzam em marcarGrave, na hora de juntar. "Domina" soma, sozinho não
    const pesam = fatos.filter((x) => !x.recente && !['concentra', 'de_uma_vez'].includes(x.sinal) && (!x.antigo || x.sinal === 'fechada'))
    const grave = novos.some((x) => !SO_SOMA.has(x.sinal) && !x.recente) && (pesam.some((x) => x.forte) || new Set(pesam.map((x) => GRUPO[x.sinal] || x.sinal)).size >= 2)
    // o caso que outra regra já conta, sem nada novo, não aparece duas vezes
    if (!novos.length || (!grave && novos.every((x) => (JA_DITO[x.sinal] || /(?!)/).test(f.sinais.map((t) => String(t).split(': ')[0]).join('|'))))) continue
    casos.push({ chave: f.chave, k: f.k, credor: f.credor, pasta: f.pasta, orgao: maiorUg(f), valor: Math.round(f.total), pagamentos: f.dias, meses: Object.fromEntries(Object.entries(f.mes).map(([m, v]) => [m, Math.round(v)])), nivel: grave ? 'grave' : 'atencao', tipo: TIPO(novos), sinais: novos.map((x) => x.sinal),
      texto: `Recebeu ${reais(f.total)} desta pasta: ${novos.map((x) => x.texto).join('; ')}. Conferir ${[...new Set(novos.slice(0, 2).map((x) => CONFERIR[x.sinal]))].join(' e ')}.` })
  }
  const pastas = [...daPasta].filter(([, p]) => p.anterior >= REGRA.pasta && p.anterior >= REGRA.pasta_parte * p.total).map(([pasta, p]) => ({ pasta, ...p, nivel: p.anterior >= REGRA.pasta_forte && p.anterior >= REGRA.pasta_forte_parte * p.total ? 'grave' : 'atencao' }))
  return { casos, pastas }
}
/** O tipo que este alerta leva para marcarGrave: ali ele se cruza com os outros sinais da empresa (dono, empresa pequena, picado...). */
const TIPO = (novos) => { const x = novos.find((y) => !y.recente && !['concentra', 'de_uma_vez'].includes(y.sinal)); return x ? GRUPO[x.sinal] || x.sinal : null }
const maiorUg = (f) => Object.entries(f.ugs).sort((a, b) => b[1] - a[1])[0][0]

/**
 * Põe os casos na Mesa. Só SOMA: o alerta que já existia fica como está. Empresa que já tem caso na mesma pasta ganha o alerta nele;
 * se não, entra um caso novo, com os sinais de pagamento dela.
 */
function juntarCruzados(compras, { casos = [], pastas = [] }, { sinais = new Map(), link = '', agora = Date.now(), pasta }) {
  const doPagamento = new Map(compras.filter((c) => c.origem === 'pagamentos').map((c) => [chaveCredor(c.fornecedor), c]))
  const dia = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10), id = (t) => t.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 120)
  const base = (p, valor) => ({ sec: p.chave, sec_nome: p.nome, area: p.area, mod: 0, modalidade: 'Pagamentos (desde dez/2025)', amparo: '', estimado: valor, homologado: valor, dia, srp: false, link })
  let novos = 0, somados = 0
  for (const c of casos) {
    const p = pasta(c.orgao), flag = { ...(c.tipo ? { tipo: c.tipo } : {}), peso: c.nivel === 'grave' ? 35 : 20, nivel: c.nivel, nome: NOME[c.sinais[0]], texto: `${curto(p.nome, 60)}: ${c.texto}` }
    const ja = doPagamento.get(c.k)
    if (ja && ja.sec === p.chave) { ja.extra = marcarGrave([...(ja.extra || []), flag]); somados++; continue }
    const extra = [flag, // com caso em outra pasta, só vem o que é da empresa inteira (dono e cadastro); o resto fica no caso dela
      ...(ja ? (ja.extra || []).filter((f) => f.tipo === 'dono' || f.tipo === 'empresa') : (sinais.get(c.k) || {}).flags || []).map((f) => ({ ...f }))]
    compras.push({ ...base(p, c.valor), id: id(`pasta-${c.chave}`), origem: 'pagamentos', pagamentos: c.pagamentos, orgaos: [{ nome: curto(c.orgao, 80), valor: c.valor }], n_orgaos: 1, contratado: 0, meses: c.meses, objeto: `Pagamentos a ${curto(c.credor, 100)}`, fornecedor: curto(c.credor, 120), extra: marcarGrave(extra) })
    novos++
  }
  for (const x of pastas) {
    const p = pasta(x.orgao), v = Math.round(x.anterior)
    compras.push({ ...base(p, v), id: id(`anteriores-${x.pasta}`), origem: 'portal', objeto: `Dívidas de anos anteriores pagas a empresas: ${curto(p.nome, 80)}`, fornecedor: '', extra: [{ peso: x.nivel === 'grave' ? 40 : 25, nivel: x.nivel, nome: 'Pasta pagando muita dívida de anos anteriores', texto: `${reais(x.anterior)} dos ${reais(x.total)} pagos a empresas (${pct(x.anterior / x.total)}) saíram como despesa de anos anteriores, para ${x.empresas} empresas. É serviço de outro ano que não foi empenhado na época certa. Pedir a lista dos processos de reconhecimento de dívida.` }] })
  }
  return { novos, somados, pastas: pastas.length }
}

module.exports = { casosDasFichas, REGRA, NOME, MINIMO, montarFichas, fatosDaFicha, casosCruzados, juntarCruzados }
