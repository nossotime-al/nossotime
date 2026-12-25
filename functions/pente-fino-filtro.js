/*
 * Robô de filtro do pente-fino (dono 22/12: "Tem que ter um robô pra filtrar isso melhor, deve ter muita coisa boa que
 * não foi, coisa que estamos passando despercebido!" → "Pode montar" → "Já coloque ele pra trabalhar agora!").
 * Só dados do próprio portal da transparência do cliente, só leitura:
 *  - tipos: pagamentos por órgão, elemento e subelemento de despesa, mês a mês (consulta avançada do portal);
 *  - itens: pagamentos por órgão, empresa e subelemento, mês a mês (robô do computador do dono, dia a dia);
 *  - diretas: contratações diretas (dispensa e inexigibilidade) com o objeto;
 *  - atas: utilizações de atas de registro de preço por outros órgãos;
 *  - contratos: o objeto, o valor e a empresa de cada contrato do portal (Estado e Maceió).
 * Cada achado já sai com o lugar onde aparece (destino), para nada se repetir entre as abas:
 *  - 'absurdos': luxo ou supérfluo (subelemento, objeto da direta e objeto do contrato), compra fora da função do órgão,
 *    preço por unidade absurdo, quantidade absurda e fornecedor que não combina com o que recebeu;
 *  - 'curva': tipo de gasto que disparou no órgão (um mês mais de 2 vezes a média dos outros e R$ 50 mil a mais);
 *  - 'mesa': mesma dispensa repetida no mesmo órgão, ata usada por muitos órgãos e mesma empresa em ramos sem relação.
 * Regras aprovadas pelo dono em 22/12 (2 vezes e R$ 50 mil no Estado e na cidade). São pontos para conferir, não acusação.
 * Função pura: o robô do computador do dono (robo-portal-al.ps1) e a coleta de São Paulo só trazem as linhas.
 */
const crypto = require('crypto')
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
// sem acento e minúsculo, mas com pontos e vírgulas (para ler "1.000 kits")
const semP = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ºª°]/g, ' ').replace(/\s+/g, ' ').trim()
// dono 22/12: "disparou" é 2 vezes o normal e pelo menos R$ 50 mil a mais, no Estado e na cidade
const VEZES_CURVA = 2
const MIN_CURVA = 50e3
const MIN_ABSURDO = 50e3 // preço, quantidade e fornecedor que não combina: só a partir de R$ 50 mil
const LIMITE_DISPENSA = 65492.11 // limite de dispensa de 2026 para compras e serviços (Lei 14.133, art. 75, II)
// palavras de luxo e supérfluo (no subelemento, no objeto da direta ou do contrato), sempre em palavra inteira
const LUXO = new RegExp('\\b(' + [
  'lagostas?', 'camaroes', 'camarao', 'salmao', 'frutos do mar', 'churrascos?', 'picanhas?', 'file mignon', 'carnes? nobres?', 'caviar', 'bacalhau',
  'doces finos', 'bolos? decorados?', 'chocolates? finos?', 'cestas? natalinas?', 'cestas? de natal', 'panetones?',
  'vinhos?', 'espumantes?', 'champanhe', 'cervejas?', 'chopps?', 'whisk[yi]e?s?', 'cachacas? artesana(?:l|is)', 'bebidas? alcoolicas?',
  'joias?', 'joalheria', 'relogios?(?! de ponto| ponto| biometric)', 'perfumes?', 'cosmeticos?', 'maquiagem', 'gravatas?', 'ternos?', 'bolsas? de couro',
  'decoracao natalina', 'iluminacao (?:natalina|decorativa)', 'arvores? de natal', 'ornamentacao', 'arranjos? florais?', 'arranjos? de flores', 'coroas? de flores',
  'flores (?:naturais|ornamentais|artificiais)', '(?:aquisicao|fornecimento|compra) de flores', 'fogos de artificio', 'pirotecni\\w*', 'camarotes?', 'abadas?',
  'veiculos? de luxo', 'suvs? de luxo', 'blindagem', 'blindados?', 'iates?', 'spa', 'massagens?', 'estetica',
  'viagens? internaciona(?:l|is)', 'primeira classe', 'classe executiva', 'hote(?:l|is) de luxo', 'resorts?',
  'brindes?', 'lembrancas?', 'kits? personalizados?', 'canetas? personalizadas?', 'agendas? personalizadas?', 'trofeus?', 'medalhas?', 'placas? de homenagem',
  'homenage\\w*', 'souvenir\\w*', 'buffet', 'coquetel',
].join('|') + ')\\b')
// compras que só combinam com certos órgãos (fora deles = fora da função)
const FUNCAO = [
  { re: /\b(brinquedos?|inflaveis?|pula pula|fantasias?)\b/, ok: /educa|escola|crianca|assistencia|social|cultura|esporte|juventude|turismo|mulher|primeira infancia|lazer/ },
  { re: /\b(material esportivo|uniformes? esportivos?|bolas?|redes? de volei)\b/, ok: /esporte|educa|escola|juventude|policia|militar|bombeiro|seguranca|lazer|social/ },
  { re: /\b(instrumentos? musica\w*|equipamentos? de som)\b/, ok: /cultura|educa|escola|turismo|policia|militar|comunica|teatro|fundacao/ },
  { re: /\b(medicamentos?|material hospitalar|insumos hospitalares)\b/, ok: /saude|hospital|uncisal|ciencias da saude|policia|militar|bombeiro|prisional|ressocializa|socioeduca|assistencia|defesa civil|seguranca/ },
  // dono 22/12: helicóptero, aeronave e lancha só na segurança, na saúde, na defesa civil, na governadoria e na casa militar
  { re: /\b(helicopteros?|aeronaves?|lanchas?)\b/, ok: /seguranca|policia|bombeiro|defesa civil|saude|samu|governadoria|gabinete do governador|casa militar|gabinete militar|militar/ },
  // trio elétrico e abadá fora da cultura e do turismo
  { re: /\b(trios? eletricos?|abadas?)\b/, ok: /cultura|turismo|evento|carnaval|fmac|zumbi dos palmares|teatro/ },
  // academia e personal fora do esporte
  { re: /\b(academias? de ginastica|personal trainer)\b/, ok: /esporte|juventude|lazer|educa|policia|militar|bombeiro|saude/ },
]
// tipos de despesa que não são compra (pessoal, dívida, decisões judiciais e repasses): não entram no "disparou"
const NAO_E_COMPRA = /(vencimento|vantagen|provento|aposentadoria|reforma|pensao|pensoes|patronal|encargo|juros|amortizac|precatorio|sentenca|pequeno valor|contribuic|ferias|13 salario|decimo terceiro|indenizac|restituic|distribuic|transferenc|cota parte|repasse|auxilio|salario|subsidio|abono|gratificac|adicional|plano de saude|pasep|inss|fgts|imposto|taxa|emprestimo|financiamento|decisoes judiciais|decisao judicial|professores substitutos|contratacao por tempo|contratacoes por temp|pessoal|servidores|estagiario|bolsa)/
// objeto de contratação direta que só descreve um pagamento ou um credenciamento: não serve para "a mesma dispensa repetida"
const OBJETO_GENERICO = /^(referente|pgt|pagamento|pagto|liquidac|credenciamento|indenizac|ressarcimento)/
// a Câmara e o Tribunal aparecem no portal, mas não são da Prefeitura nem do Governo
const FORA_DO_EXECUTIVO = /camara municipal|assembleia|tribunal|ministerio publico|defensoria/
const nomeMes = (m) => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`
const reais = (v) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : v >= 1e4 ? `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil` : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
/** Mediana da lista ordenada `s` sem um valor `x` que está nela (os outros contratos do mesmo item), sem ordenar de novo. */
function medianaSem(s, x) {
  let lo = 0, hi = s.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < x) lo = m + 1; else hi = m }
  const n = s.length - 1
  if (n <= 0) return 0
  const em = (j) => s[j < lo ? j : j + 1]
  return n % 2 ? em((n - 1) / 2) : (em(n / 2 - 1) + em(n / 2)) / 2
}
const num = (v) => Number(v).toLocaleString('pt-BR')
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0 }

/**
 * Gasto absurdo forte (dono 23/12: "aperte geral ... algo ali realmente está errado"): é o que a aba mostra ao abrir; o resto fica em
 * "Ver todos". Preço, quantidade e escala a partir de R$ 500 mil; fora da função do órgão a partir de R$ 200 mil; gasto que pesa
 * demais só a partir de R$ 1 milhão e com mais um sinal junto (pesar mais que nos outros órgãos, sozinho, não quer dizer erro).
 */
const FORTE_ABSURDO = { valor: 500e3, funcao: 200e3, peso: 1e6 }
function absurdoForte(a) {
  const v = Number(a.valor) || 0
  if (a.regra === 'peso') return v >= FORTE_ABSURDO.peso && (a.sinais || 1) >= 2
  return v >= (a.regra === 'funcao' ? FORTE_ABSURDO.funcao : FORTE_ABSURDO.valor)
}

/** Código estável do caso (só a-z, 0-9 e hífen, até 120 letras): regra, órgão, título ou empresa e mês. */
function idDe(...partes) {
  const base = partes.filter((p) => p != null && p !== '').map((p) => sem(p).replace(/ /g, '-')).filter(Boolean).join('-').replace(/-+/g, '-')
  if (base.length <= 120) return base || 'caso'
  return `${base.slice(0, 111).replace(/-$/, '')}-${crypto.createHash('sha1').update(base).digest('hex').slice(0, 8)}`
}
/** Garante códigos únicos numa lista (o mesmo código duas vezes ganha -2, -3...). `vistos` vale entre listas. */
function codigosUnicos(lista, vistos = new Set()) {
  for (const a of lista) {
    let id = a.id && /^[a-z0-9-]{1,120}$/.test(a.id) ? a.id : idDe(a.regra, a.orgao, a.credor || a.titulo || a.nome, a.mes)
    if (vistos.has(id)) { let k = 2; while (vistos.has(`${id.slice(0, 115)}-${k}`)) k++; id = `${id.slice(0, 115)}-${k}` }
    vistos.add(id); a.id = id
  }
  return lista
}

/* ---------- ramos: o que a empresa diz que faz (pelo nome) e o que foi pago a ela (pelo subelemento) ---------- */
// a ordem conta para o gasto: o primeiro ramo que bate é o do subelemento
const RAMOS = {
  combustivel: { rotulo: 'combustível', nome: /\b(combustiveis|auto posto|petroleo|derivados de petroleo)\b|\bposto\b(?! de saude)/, gasto: /combustive|lubrificante/ },
  alimentos: { rotulo: 'alimentação', nome: /\b(alimentos|alimentacao|refeicoes|restaurante|lanchonete|padaria|panificadora|panificacao|cozinha|nutricao|hortifruti|frigorifico|carnes|mercadinho|supermercado|mercearia)\b/, gasto: /generos alimenticios|alimentacao|refeic|\blanches?\b|\balimentos\b/ },
  saude: { rotulo: 'saúde', nome: /\b(farmacia|drogaria|hospitalar|hospitalares|medicamentos|laboratorio|laboratorios|clinica|farma|medica|medicos|diagnostico|diagnosticos|odontologica|saude)\b/, gasto: /medicament|hospitalar|laboratori|farmac|odontolog|\bexames?\b|servicos medicos|material biologico/ },
  limpeza: { rotulo: 'limpeza', nome: /\b(limpeza|higienizacao|higiene|saneantes)\b/, gasto: /limpeza|higieniz|produtos de higiene/ },
  informatica: { rotulo: 'informática', nome: /\b(informatica|tecnologia|software|sistemas|computadores|telecom|telecomunicacoes|datacenter)\b/, gasto: /processamento de dados|informatica|software|tecnologia da informacao|computad|telecomunica/ },
  grafica: { rotulo: 'gráfica', nome: /\b(grafica|editora|comunicacao visual|impressao|impressos|copiadora|reprografia)\b/, gasto: /grafic|impress|reprograf|\blivros?\b|editora/ },
  publicidade: { rotulo: 'publicidade', nome: /\b(publicidade|marketing|propaganda|midia)\b/, gasto: /publicidade|propaganda|divulgac|marketing|\bmidia\b/ },
  eventos: { rotulo: 'eventos', nome: /\b(eventos?|buffet|festas?|producoes|promocoes|shows?|entretenimento|cerimonial)\b/, gasto: /festividade|homenage|buffet|coquetel|\beventos?\b|\bshows?\b|apresentac\w* artistic|cerimonial/ },
  bebidas: { rotulo: 'bebidas', nome: /\b(bebidas|cervejaria|adega)\b/, gasto: /bebida/ },
  joias: { rotulo: 'joias', nome: /\b(joalheria|joias|joalheiros?)\b/, gasto: /\bjoias?\b|joalheria/ },
  perfumaria: { rotulo: 'perfumaria', nome: /\b(perfumaria|perfumes|cosmeticos)\b/, gasto: /perfum|cosmetic/ },
  turismo: { rotulo: 'turismo e viagens', nome: /\b(turismo|viagens|agencia de viagens?)\b/, gasto: /passage|hospedage|agenciamento de viage/ },
  veiculos: { rotulo: 'veículos', nome: /\b(veiculos|locadora|automoveis|autopecas|auto pecas|motors|rent a car)\b/, gasto: /veicul|automove|meios de transporte/ },
  seguranca: { rotulo: 'segurança', nome: /\b(seguranca|vigilancia|monitoramento)\b/, gasto: /vigilancia|seguranca patrimonial|monitoramento/ },
  obras: { rotulo: 'construção', nome: /\b(construtora|construcoes|construcao|engenharia|pavimentacao|terraplenagem|incorporadora|edificacoes)\b/, gasto: /\bobras?\b|instalacoes|reforma|paviment|engenharia|material de construcao|manutencao (e conservacao )?de (bens )?imoveis/ },
}
// pares que combinam (além do mesmo ramo): quem faz um costuma fazer o outro
const PARES = new Set(['alimentos|eventos', 'grafica|publicidade', 'combustivel|veiculos', 'bebidas|eventos', 'alimentos|bebidas', 'eventos|publicidade', 'eventos|turismo',
  'informatica|seguranca', 'limpeza|saude', 'perfumaria|saude', 'limpeza|perfumaria', 'turismo|veiculos', 'limpeza|obras', 'alimentos|saude'])
const combinam = (a, b) => a === b || PARES.has([a, b].sort().join('|'))
const ramosDoNome = (nome) => { const n = sem(nome); return Object.keys(RAMOS).filter((r) => RAMOS[r].nome.test(n)) }
const ramoDoGasto = (texto) => { const t = sem(texto); if (!t || NAO_E_COMPRA.test(t)) return null; return Object.keys(RAMOS).find((r) => RAMOS[r].gasto.test(t)) || null }

/* ---------- quantidade e item no objeto do contrato ("aquisição de 35 unidades de veículos", "1.000 kits escolares") ---------- */
const MEDIDA = /^(unidades?|und|un|pecas?|pacotes?|caixas?|litros?|kg|quilos?)$/
const ITEM_UNIDADE = /^(kits?|refeicoes|marmitas?|marmitex|lanches?|cestas?)$/
const VAZIA = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'para', 'com', 'em', 'o', 'a', 'os', 'as', 'tipo', 'novo', 'novos', 'nova', 'novas', 'zero', 'km', 'marca', 'modelo', 'sendo', 'cada', 'aproximadamente', 'ate', 'no', 'na', 'nos', 'nas', 'ao', 'aos', 'um', 'uma',
  'material', 'materiais', 'servico', 'servicos', 'equipamento', 'equipamentos', 'produto', 'produtos', 'itens', 'item', 'aquisicao', 'fornecimento', 'contratacao', 'empresa', 'especializada', 'diversos', 'diversas', 'destinados', 'destinadas', 'destinado', 'destinada', 'unidade', 'unidades'])
// 22/12: "1ª RENOVAÇÃO" virava 1 unidade de "renovação" (R$ 78,6 mi por unidade): número ordinal e etapa do contrato não são quantidade
const NAO_E_ITEM = /^(meses|mes|dias?|anos?|horas?|por|mil|reais|rs|vezes|metros?|m2|km|cento|porcento|lotes?|itens?|a|o|renovac\w*|prorrogac\w*|aditiv\w*|etapas?|fases?|parcelas?|edic\w*|medic\w*|apostilament\w*|repactuac\w*|reajust\w*|termos?|alterac\w*)$/
const ANTES_NAO = /\b(lei|n|no|nr|numero|processo|contrato|pregao|lote|item|itens|art|artigo|decreto|edital|ata|inciso|paragrafo|portaria|resolucao|cnpj|cpf|sei|termo|aditivo|ano|exercicio|periodo|prazo|durante|ate|de|em|dia|desde|anexo|clausula|capitulo|versao|serie)\s*$/
const singular = (w) => w.replace(/oes$/, 'ao').replace(/^([a-z]{3,}[rlz])es$/, '$1').replace(/^([a-z]{3,}?)s$/, '$1')
/** A quantidade e o item escritos no objeto, ou null. item = 1 ou 2 primeiras palavras fortes depois do número e da unidade. */
function quantidadeDoObjeto(objeto) {
  // número ordinal (1º, 2ª, 3°) não é quantidade
  // endereço, rodovia e data não são quantidade (22/12: "Rua 10 de Novembro" virava 10 unidades e "AL-101" virava 101)
  const t = semP(String(objeto || '').replace(/\d+\s*[ºª°]/g, ' ')
    .replace(/\b(rua|r\.|avenida|av\.?|travessa|tv\.?|rodovia|estrada|al|br|ce|pe|se|ba|km|quadra|qd\.?|lote|lt\.?|conjunto|loteamento|setor)\s*[-–.:]?\s*\d+[a-z]?\b/gi, ' ')
    .replace(/\b\d{1,2}\s+de\s+(janeiro|fevereiro|marco|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/gi, ' '))
  for (const m of t.matchAll(/(^|[^\d/.,a-z])(\d{1,3}(?:\.\d{3})+|\d{1,7})(?![\d/]|[.,]\d)\s*(\([a-z ]+\)\s*)?([a-z][a-z ,.]{2,90})/g)) {
    const antes = t.slice(Math.max(0, m.index - 30), m.index + m[1].length).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    // "de" antes do número só vale depois de aquisição, fornecimento, locação ou compra ("aquisição de 35 unidades")
    if (ANTES_NAO.test(antes) && !/(aquisicao|fornecimento|locacao|compra|contratacao) de$/.test(antes)) continue
    const q = Number(m[2].replace(/\./g, ''))
    if (!(q >= 1)) continue
    let w = m[4].replace(/[,.].*$/, '').split(' ').filter(Boolean)
    let unidade = 'un'
    if (w[0] && MEDIDA.test(w[0])) { unidade = /^(kg|quilos?)$/.test(w[0]) ? 'kg' : /^litros?$/.test(w[0]) ? 'l' : 'un'; w = w.slice(1) }
    if (!w[0] || NAO_E_ITEM.test(w[0])) continue
    const fortes = w.filter((x) => (!VAZIA.has(x) && x.length >= 3) || ITEM_UNIDADE.test(x)).map(singular)
    if (!fortes.length) continue
    return { q, unidade, item: fortes.slice(0, 2).join(' '), chave2: `${unidade}:${fortes.slice(0, 2).join(' ')}`, chave1: `${unidade}:${fortes[0]}` }
  }
  return null
}

// ---- compra fora da escala do órgão (dono 22/12: "30 mil rosas por R$ 1 milhão"; "a gente tem que saber o que foi pago"; "Segue assim") ----
const VEZES_QTD = 10 // quantidade 10 vezes a normal do mesmo item
const VEZES_PRECO_ITEM = 3 // preço por unidade 3 vezes o normal do mesmo item
const MIN_ESCALA = 100e3 // quantidade fora da escala: só a partir de R$ 100 mil
const MIN_COMPARAVEIS = 4 // pelo menos 4 outras compras do mesmo item para saber o normal
const SERVICO_ITEM = /servic|obra|engenharia|manutenc|locac|assistenc|software|saas|licenc|consultor|curso|reforma|instalac|gravac|degravac|monitor|cessao|show|artistic|pavimenta|construc|limpeza|vigilanc|transporte|seguro|treinament|capacitac|evento|hosped|passage/
const VAZIA_ITEM = new Set('de da do das dos e para com em o a os as tipo no na nos nas ao um uma ou por sob sobre conforme natural material embalagem'.split(' '))
/** As duas primeiras palavras que dizem o item ("Água Mineral Natural, sem gás" → "agua mineral"). */
const chaveItem = (d) => sem(d).split(' ').filter((w) => w.length > 2 && !VAZIA_ITEM.has(w) && !/^\d/.test(w)).slice(0, 2).join(' ')
// a unidade do item como o PNCP escreve ("UNIDADE", "Metro Quadrado", "CX"...), num nome só, para comparar a mesma coisa
function unidadeDe(u) {
  const t = sem(u)
  if (!t) return ''
  if (/^(un|und|unid|unidade|unidades|peca|pc|pç)$/.test(t)) return 'un'
  if (/metro quadrado|^m2$/.test(t)) return 'm2'
  if (/metro cubico|^m3$/.test(t)) return 'm3'
  if (/quilometro|^km$/.test(t)) return 'km'
  if (/^(hora|horas|h|hr)$/.test(t)) return 'hora'
  if (/diaria|^dia$|^dias$/.test(t)) return 'dia'
  if (/^(mes|meses|mensal)$/.test(t)) return 'mes'
  if (/^(kg|quilo|quilograma)/.test(t)) return 'kg'
  if (/^(l|lt|litro)/.test(t)) return 'litro'
  if (/^(tonelada|t|ton)$/.test(t)) return 't'
  return t.split(' ').slice(0, 2).join(' ')
}
const MEDE = /^(m2|m3|km|hora|dia|kg|litro|t|metro|metro linear)$/
const orgaoConhecido = (o) => { const t = sem(o); return t.length >= 4 && !/^outros orgaos$/.test(t) }
const mesDe = (dia) => String(dia || '').slice(0, 7)
/**
 * Os itens com quantidade e preço das compras do PNCP (cache compras + vencedores), para comparar e para o histórico.
 * @returns {{ k: string, d: string, q: number, vu: number, compra: object, vencedores: string[] }[]}
 */
function itensDoPncp(compras, vencedores, chave = (id) => String(id).replace(/[./#$[\]]/g, '_')) {
  const out = []
  for (const c of Object.values(compras || {})) {
    const v = (vencedores || {})[chave(c.id)]
    if (!v) continue
    const nomes = [...new Set((v.res || []).map((r) => String(r.nome || '').trim()).filter(Boolean))]
    for (const it of v.itens || []) {
      const q = Number(it.q), d = String(it.d || ''), un = unidadeDe(it.un)
      // preço contratado do item quando o PNCP traz; se não, o previsto
      const r = (v.res || []).find((x) => x.n === it.n && Number(x.vuh) > 0)
      const vu = r ? Number(r.vuh) : Number(it.vu)
      if (!(q > 1 && vu > 0 && d)) continue
      // obra e serviço vêm como "1 unidade": só entram quando a unidade mede alguma coisa (m², km, hora, diária, litro...)
      if ((it.ms === 'S' || SERVICO_ITEM.test(sem(d))) && !MEDE.test(un)) continue
      const k = chaveItem(d)
      if (k) out.push({ k: un ? `${un}|${k}` : k, d, q, vu, un, cat: Number(it.cat) || 0, contratado_item: Boolean(r), compra: c, vencedores: r ? [...new Set((v.res || []).filter((x) => x.n === it.n).map((x) => x.nome))] : nomes })
    }
  }
  return out
}
/**
 * @param {{ proprios: ReturnType<typeof itensDoPncp>, referencia: { k: string, q: number, vu: number }[], pagos?: Record<string, { linhas?: { credor: string, ug?: string, valor: number }[] }>, chaveCredor?: (n: string) => string }} p
 */
function foraDaEscala({ proprios, referencia, pagos = {}, chaveCredor = (n) => sem(n) }, { agora = Date.now() } = {}) {
  const ref = new Map()
  for (const x of referencia || []) { const l = ref.get(x.k) || []; l.push(x); ref.set(x.k, l) }
  // pagamentos por empresa: cada mês e quem pagou
  const pg = new Map()
  for (const [m, x] of Object.entries(pagos || {})) for (const l of (x && x.linhas) || []) {
    if (!(Number(l.valor) > 0)) continue
    const k = chaveCredor(l.credor); const a = pg.get(k) || []; a.push({ m, ug: String(l.ug || ''), v: Number(l.valor) }); pg.set(k, a)
  }
  const achados = []; let naoBate = 0, semVencedor = 0
  for (const x of proprios || []) {
    if (!x.un) continue // item lido antes de 22/12, sem a unidade: só compara depois de ler de novo (lata x ml não é o mesmo)
    const outros = (ref.get(x.k) || []).filter((y) => !(y.q === x.q && y.vu === x.vu))
    if (outros.length < MIN_COMPARAVEIS) continue
    const vt = x.q * x.vu
    const mq = mediana(outros.map((y) => y.q)), mu = mediana(outros.map((y) => y.vu))
    const qtd = mq > 0 && x.q >= VEZES_QTD * mq && vt >= MIN_ESCALA, preco = mu > 0 && x.vu >= VEZES_PRECO_ITEM * mu && vt >= MIN_ABSURDO
    if (!qtd && !preco) continue
    const c = x.compra, desde = mesDe(c.dia)
    // o que foi pago à empresa vencedora desde a compra, mês a mês (qualquer órgão: a compra central serve vários)
    const meses = {}, quem = {}
    for (const n of x.vencedores) for (const p of pg.get(chaveCredor(n)) || []) if (p.m >= desde) { meses[p.m] = (meses[p.m] || 0) + p.v; quem[p.ug] = (quem[p.ug] || 0) + p.v }
    const pago = Object.values(meses).reduce((t, v) => t + v, 0)
    const previsto = Number(c.estimado) || 0, contratado = Number(c.homologado) || 0
    const idade = (agora - Date.parse(c.dia || new Date(agora).toISOString())) / (30 * 864e5)
    let pe
    if (pago >= Math.min(0.3 * vt, 1e6)) pe = 'pago'
    else if (!x.vencedores.length) { if (idade >= 4) { semVencedor++; continue } pe = 'previsto' }
    else if ((contratado && previsto && contratado < 0.1 * previsto) || idade >= 4) { naoBate++; continue } // o número publicado não bate com o contratado ou com o que foi pago
    else pe = 'contratado'
    const motivo = [qtd ? `${num(x.q)} unidades, ${Math.round(x.q / mq)} vezes a quantidade normal desse item (${num(Math.round(mq))})` : '', preco ? `${reais(x.vu)} cada, ${(x.vu / mu).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes o preço normal desse item (${reais(mu)})` : ''].filter(Boolean)
    const dia = String(c.dia || '').split('-').reverse().join('/')
    const estado = pe === 'pago' ? `Pago até agora: ${reais(pago)}.` : pe === 'contratado' ? `Contratado com ${x.vencedores.join(' e ')}${contratado ? ` (compra inteira: ${reais(contratado)})` : ''}. Nada pago a essa empresa desde a compra${pago ? ` além de ${reais(pago)}` : ''}.` : 'Só previsto: ainda sem vencedor no PNCP.'
    achados.push({ destino: 'absurdos', regra: 'escala', fonte: 'compra publicada no PNCP', orgao: String(c.sec_nome || '').trim(), titulo: x.d.slice(0, 160), valor: Math.round(vt), quantidade: x.q, unitario: Math.round(x.vu * 100) / 100,
      normal_q: Math.round(mq), normal_u: Math.round(mu * 100) / 100, vezes: Math.round(Math.max(qtd ? x.q / mq : 0, preco ? x.vu / mu : 0) * 10) / 10, comparados: outros.length,
      pe, previsto: Math.round(previsto), contratado: Math.round(contratado), pago: Math.round(pago), pagos_meses: Object.entries(meses).sort().map(([m, v]) => [m, Math.round(v)]),
      quem_pagou: Object.entries(quem).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([u, v]) => [u, Math.round(v)]), vencedor: x.vencedores.slice(0, 3).join(', '), credor: x.vencedores[0] || '',
      processo: String(c.id || ''), link: c.link || (c.cnpj && c.ano && c.seq ? `https://pncp.gov.br/app/editais/${c.cnpj}/${c.ano}/${c.seq}` : ''), modalidade: String(c.modalidade || ''), dia: c.dia || '',
      detalhe: `${String(c.modalidade || 'Compra').trim()} publicada em ${dia}: ${motivo.join('; ')}. Previsto ${reais(vt)} nesse item. ${estado}` })
  }
  return { achados, nao_bate: naoBate, sem_vencedor: semVencedor }
}

// ---- peso do gasto no órgão (dono 22/12: "entender o que é cada coisa, o que é absurdo e o que não é"; "Segue assim") ----
// quanto um tipo de gasto pesa em tudo o que o órgão pagou a empresas, contra o peso dele nos outros órgãos
const VEZES_PESO = 10 // 10 vezes o peso que esse gasto tem em 9 de cada 10 outros órgãos
const MIN_FATIA = 0.02 // pelo menos 2% do que o órgão pagou
const MIN_PESO = 500e3
const MIN_ORGAO = 5e6 // só órgãos que pagaram mais de R$ 5 mi em compras entram na comparação
// o que não é compra (repasse, aporte, fundo, banco, plantão, subvenção): não entra
const PUBLICO_PESO = /previd|fundo|secretaria|governo|estado de alagoas|prefeitura|municipio|tribunal|assembleia|predio|folha|programa|plantao|plantoes|banco|caixa econ|equatorial|brk ambiental|casal/
const NAO_E_COMPRA_PESO = /aporte|fundo|capital|rpps|equaliza|bancari|instituic|plantao|plantoes|subvenc|contribui|obrigac|sentenc|despesas de exercicios|indeniz|ressarc|restitu/
// o que é a função do próprio órgão (obra no DER, propaganda na Comunicação, comida no presídio): não é absurdo
const PROPRIO_DO_ORGAO = [
  [/obra|estudos e projetos|instalac|pavimenta|engenharia/, /estrada|rodagem|infraestrutura|infra estrutura|transporte|educa|saude|ressocializ|seguranca|recursos hidricos|hidric|habitac|cidades|desenvolvimento urbano/],
  [/publicidade|audio video|propaganda|comunicac/, /comunica|turismo/],
  [/medic|hospital|odontolog|laborator|farmac/, /saude|uncisal|ciencias da saude|hemo|policia cientifica/],
  [/generos de alimentac|alimentac|refeic/, /ressocializ|educa|saude|assistencia|seguranca|policia|bombeiro|crianca|adolescente/],
  [/combustive|lubrificante|agua e esgoto|energia eletrica|telefonia|telecomunic|correio|postais/, /moderniza|amgesp|tecnologia em informatica|itec|gestao/],
  [/aeronave|taxi aereo|locacao de bens moveis/, /aviac|aereo/],
  [/vigilancia|seguranca/, /seguranca|policia|ressocializ/],
  [/software|informatica|processamento de dados|tecnologia da informac/, /tecnologia|informatica|itec|fazenda|moderniza/],
  [/material didatic|livro|escolar|ensino|selecao e treinamento|capacitac/, /educa|universidade|ensino|escola/],
  [/maquinas e equipamentos agricola|sementes|insumos agricola|corretivo|fertiliz/, /agricultura|desenvolvimento rural|agropecuar|abastecimento/],
]
function pesoNoOrgao(itens, { pagos = {}, contratos = [], chaveCredor = (n) => sem(n) } = {}) {
  const org = new Map(), sub = new Map(), emp = new Map(), meses = new Map()
  for (const [m, l] of Object.entries(itens || {})) for (const [o, c, el, s, t] of l || []) {
    const tipo = String(s || el || '').trim(), v = Number(t)
    if (!(v > 0) || !o || NAO_E_COMPRA.test(sem(`${el} ${s}`)) || NAO_E_COMPRA_PESO.test(sem(tipo))) continue
    org.set(o, (org.get(o) || 0) + v)
    const k = `${o}|${tipo}`; sub.set(k, (sub.get(k) || 0) + v)
    const ke = `${k}|${c}`; emp.set(ke, (emp.get(ke) || 0) + v)
    const km = `${k}|${m}`; meses.set(km, (meses.get(km) || 0) + v)
  }
  const grandes = [...org].filter(([, v]) => v >= MIN_ORGAO).map(([o]) => o)
  if (grandes.length < 10) return []
  // contratos e pagamentos por empresa, para o sinal "pago acima do contrato"
  const contr = new Map(); for (const x of contratos || []) if (Number(x.valor) > 0 && (!x.fim || x.fim >= '2025-12-01')) { const kc = chaveCredor(x.credor); contr.set(kc, (contr.get(kc) || 0) + Number(x.valor)) }
  const pagoEmp = new Map(); for (const x of Object.values(pagos || {})) for (const l of (x && x.linhas) || []) { const kc = chaveCredor(l.credor); pagoEmp.set(kc, (pagoEmp.get(kc) || 0) + (Number(l.valor) || 0)) }
  const out = []
  for (const [k, v] of sub) {
    const [o, tipo] = k.split('|')
    if (!grandes.includes(o) || v < MIN_PESO) continue
    const fatia = v / org.get(o)
    if (fatia < MIN_FATIA) continue
    const st = sem(tipo), so = sem(o)
    if (PROPRIO_DO_ORGAO.some(([t, g]) => t.test(st) && g.test(so))) continue
    const outras = grandes.filter((x) => x !== o).map((x) => (sub.get(`${x}|${tipo}`) || 0) / org.get(x)).sort((a, b) => a - b)
    const p90 = outras[Math.floor(outras.length * 0.9)] || 0
    if (fatia < VEZES_PESO * Math.max(p90, 0.001)) continue
    const empresas = [...emp].filter(([ke]) => ke.startsWith(`${k}|`)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ke, ve]) => [ke.slice(k.length + 1), Math.round(ve)])
    if (empresas[0] && empresas[0][1] >= 0.5 * v && PUBLICO_PESO.test(sem(empresas[0][0]))) continue // pago a órgão público ou concessionária
    const sinais = [`${tipo} é ${(fatia * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% de tudo o que ${o} pagou a empresas; em 9 de cada 10 outros órgãos fica abaixo de ${(p90 * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`]
    for (const [nome] of empresas) {
      const kc = chaveCredor(nome), ct = contr.get(kc) || 0, pe = pagoEmp.get(kc) || 0
      if (ct > 0 && pe >= 2 * ct && pe - ct >= 2e6) { sinais.push(`${nome} recebeu ${reais(pe)} desde dez/2025 e tem ${reais(ct)} em contratos no portal`); break }
    }
    const ms = [...meses].filter(([km]) => km.startsWith(`${k}|`)).map(([km, vm]) => [km.slice(k.length + 1), Math.round(vm)]).sort()
    const media = ms.length > 1 ? ms.reduce((t, [, x]) => t + x, 0) / ms.length : 0
    const pico = ms.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0])
    if (ms.length >= 4 && pico[1] >= 4 * media * (ms.length - 1) / ms.length && pico[1] >= 1e6) sinais.push(`${reais(pico[1])} só em ${nomeMes(pico[0])}, quando a média do órgão nesse gasto é ${reais(media)} por mês`)
    out.push({ destino: 'absurdos', regra: 'peso', fonte: 'pagamentos do portal por empresa e tipo de despesa', orgao: o, titulo: tipo, valor: Math.round(v), fatia: Math.round(fatia * 1000) / 1000, fatia_outros: Math.round(p90 * 1000) / 1000,
      empresas, credor: empresas[0] ? empresas[0][0] : '', pagos_meses: ms, pe: 'pago', pago: Math.round(v), sinais: sinais.length, motivos: sinais,
      detalhe: `${sinais.join('. ')}. Pago desde ${nomeMes(ms[0] ? ms[0][0] : '')}: ${reais(v)}${empresas.length ? `, a maior parte para ${empresas.map(([n, x]) => `${n} (${reais(x)})`).join(', ')}` : ''}.` })
  }
  return out
}

/** O contrato vale desde dez/2025 (pela data de assinatura ou de início; sem data, pelo ano: 2025 em diante). */
const contratoNoPeriodo = (c, desde) => { const d = c.assinado || c.ini; return d ? d >= `${desde}-01` : Number(c.ano) >= 2025 }

/**
 * @param {{ tipos?: Record<string, [string, string, string, number][]>, itens?: Record<string, [string, string, string, string, number, number][]>,
 *   diretas?: object[], atas?: object[], contratos?: object[] }} d
 *   tipos: por mês (AAAA-MM), linhas [órgão, elemento, subelemento, valor pago]
 *   itens: por mês, linhas [órgão, empresa, elemento, subelemento, total, dias com pagamento]
 *   contratos: no formato de contratoAL (pente-fino-portal.js): objeto, orgao, credor, valor, numero, ano, assinado, ini, cod, processo
 * @param {{ tipo: string }} lugar
 * @param {{ desde?: string, agora?: number }} op
 */
function filtrar(d, lugar, { desde = '2025-12', agora = Date.now() } = {}) {
  const achados = []
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7)
  const meses = Object.keys(d.tipos || {}).filter((m) => m >= desde).sort()
  const fechados = meses.filter((m) => m < atual)
  // 1) por órgão e subelemento: luxo, fora da função e tipo de gasto que disparou
  const grupos = new Map()
  for (const m of meses) for (const [org, el, sub, v] of d.tipos[m] || []) {
    if (!org || !(Number(v) > 0)) continue
    const k = `${org}|${sub || el}`
    const g = grupos.get(k) || { orgao: org, elemento: el, sub: sub || el, meses: {}, total: 0 }
    g.meses[m] = (g.meses[m] || 0) + Number(v); g.total += Number(v); grupos.set(k, g)
  }
  for (const g of grupos.values()) {
    const s = sem(g.sub), o = sem(g.orgao)
    // dono 22/12 ("não valendo só a palavra"; "Segue assim"): palavra sozinha (medalha, brinde, perfume) não vira gasto absurdo;
    // fora da função do órgão só entra com valor alto e órgão conhecido
    if (g.total >= MIN_ABSURDO && orgaoConhecido(g.orgao)) for (const f of FUNCAO) if (f.re.test(s) && !f.ok.test(o)) achados.push({ destino: 'absurdos', regra: 'funcao', fonte: 'tipo de despesa', orgao: g.orgao, titulo: `${g.sub}`, valor: Math.round(g.total), meses: Object.fromEntries(Object.entries(g.meses).map(([m, v]) => [m, Math.round(v)])), detalhe: `${g.orgao} pagou "${g.sub}", que não combina com a função do órgão.` })
    const base = NAO_E_COMPRA.test(s) ? [] : fechados.filter((m) => g.meses[m])
    if (base.length >= 4) {
      for (const m of base) {
        const outros = base.filter((x) => x !== m).map((x) => g.meses[x])
        const media = outros.reduce((t, x) => t + x, 0) / outros.length
        if (media > 0 && g.meses[m] > VEZES_CURVA * media && g.meses[m] - media >= MIN_CURVA) {
          achados.push({ destino: 'curva', regra: 'tipo_disparou', fonte: 'tipo de despesa', orgao: g.orgao, titulo: `${g.sub} em ${nomeMes(m)}`, valor: Math.round(g.meses[m]), media: Math.round(media), vezes: Math.round((g.meses[m] / media) * 10) / 10, mes: m,
            detalhe: `${g.orgao} pagou ${(g.meses[m] / media).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes a média dos outros meses em "${g.sub}".` })
        }
      }
    }
  }
  // 2) contratações diretas: a mesma dispensa repetida no mesmo órgão
  const anoMin = Number(desde.slice(0, 4))
  const diretas = (d.diretas || []).filter((x) => Number(x.ano) >= anoMin)
  const rep = new Map()
  for (const x of diretas) {
    const ob = sem(x.objeto), org = String(x.orgao__descricao_orgao || x.orgao || '').trim()
    // contratação direta não traz valor: sem valor não há gasto absurdo (dono 22/12: palavra sozinha não conta)
    if (/dispensa/i.test(x.tipo || '') && ob.length >= 12 && !OBJETO_GENERICO.test(ob)) {
      const k = `${sem(org)}|${ob.split(' ').slice(0, 8).join(' ')}|${x.ano}`
      const l = rep.get(k) || { orgao: org, objeto: String(x.objeto || '').trim(), ano: x.ano, n: 0, numeros: [] }
      l.n++; l.numeros.push(String(x.numero || '').trim()); rep.set(k, l)
    }
  }
  for (const l of rep.values()) if (l.n >= 3) achados.push({ destino: 'mesa', regra: 'dispensa_repetida', fonte: 'contratação direta', orgao: l.orgao, titulo: l.objeto.slice(0, 160), ano: String(l.ano), numeros: l.numeros.filter(Boolean).slice(0, 8), detalhe: `${l.n} dispensas do mesmo objeto em ${l.ano} no mesmo órgão. Dividir para fugir da licitação é proibido (Lei 14.133, art. 75, §1º).`, vezes: l.n })
  // 3) ata usada por muitos órgãos
  const atas = new Map()
  for (const x of (d.atas || []).filter((a) => Number(a.ano) >= anoMin)) {
    const k = sem(x.numero_pregao)
    if (!k) continue
    const a = atas.get(k) || { pregao: String(x.numero_pregao).trim(), objeto: String(x.objeto || '').trim(), orgaos: new Set(), n: 0 }
    a.orgaos.add(String(x.orgao__sigla || x.orgao__descricao_orgao || '').trim()); a.n++; atas.set(k, a)
  }
  for (const a of atas.values()) if (a.orgaos.size >= 5) achados.push({ destino: 'mesa', regra: 'ata_muitos', fonte: 'uso de ata', orgao: [...a.orgaos].slice(0, 6).join(', '), titulo: a.objeto.slice(0, 160), processo: a.pregao, detalhe: `A ata do pregão ${a.pregao} foi usada ${a.n} vezes por ${a.orgaos.size} órgãos. Conferir se a quantidade comprada cabe na ata e se o preço continua bom.`, vezes: a.orgaos.size })
  // 4) contratos do portal (dono 22/12): fora da função pelo objeto (com valor alto), preço por unidade e quantidade fora do normal
  const contratos = (d.contratos || []).filter((c) => c && c.objeto && contratoNoPeriodo(c, desde) && !FORA_DO_EXECUTIVO.test(sem(c.orgao)))
  const comQtd = []
  for (const c of contratos) {
    const ob = sem(c.objeto), org = String(c.orgao || '').trim(), v = Number(c.valor) || 0
    const ref = { fonte: 'contrato', orgao: org, titulo: String(c.objeto).trim().slice(0, 160), valor: Math.round(v), credor: String(c.credor || '').trim().slice(0, 140), processo: String(c.processo || '').trim(), contrato: String(c.cod || c.numero || ''), dia: String(c.assinado || c.ini || '') } // dia: filtro de período da tela
    const qual = `Contrato ${String(c.numero || c.cod || '').trim()} de ${org}${ref.credor ? ` com ${ref.credor}` : ''}${v ? `, de ${reais(v)}` : ''}.`
    if (v >= MIN_ABSURDO && orgaoConhecido(org)) for (const f of FUNCAO) if (f.re.test(ob) && !f.ok.test(sem(org))) achados.push({ destino: 'absurdos', regra: 'funcao', ...ref, detalhe: `${qual} O objeto não combina com a função do órgão.` })
    const q = v > 0 ? quantidadeDoObjeto(c.objeto) : null
    if (q) comQtd.push({ q, ref, qual, v, u: v / q.q })
  }
  const porChave = (k) => { const m = new Map(); for (const x of comQtd) { const l = m.get(x.q[k]) || []; l.push(x); m.set(x.q[k], l) } return m }
  const g2 = porChave('chave2'), g1 = porChave('chave1')
  for (const x of comQtd) {
    // compara com o mesmo item (2 palavras); se não tiver 5 parecidos, com a primeira palavra
    const grupo = (g2.get(x.q.chave2) || []).length >= 6 ? g2.get(x.q.chave2) : (g1.get(x.q.chave1) || []).length >= 6 ? g1.get(x.q.chave1) : null
    if (!grupo || x.v < MIN_ABSURDO) continue
    const outros = grupo.length - 1
    if (!grupo.su) { grupo.su = grupo.map((y) => y.u).sort((a, b) => a - b); grupo.sq = grupo.map((y) => y.q.q).sort((a, b) => a - b) }
    const medU = medianaSem(grupo.su, x.u), medQ = medianaSem(grupo.sq, x.q.q)
    const un = x.q.unidade === 'kg' ? 'quilo' : x.q.unidade === 'l' ? 'litro' : 'unidade'
    if (medU > 0 && x.u >= 5 * medU) achados.push({ destino: 'absurdos', regra: 'preco', ...x.ref, item: x.q.item, quantidade: x.q.q, unitario: Math.round(x.u * 100) / 100, mediana: Math.round(medU * 100) / 100, comparados: outros, vezes: Math.round((x.u / medU) * 10) / 10,
      detalhe: `${reais(x.u)} por ${un} (${x.q.q.toLocaleString('pt-BR')} de "${x.q.item}" por ${reais(x.v)}), contra ${reais(medU)} em outros ${outros} contratos do mesmo item. ${x.qual}` })
    if (medQ > 0 && x.q.q >= 10 * medQ) achados.push({ destino: 'absurdos', regra: 'quantidade', ...x.ref, item: x.q.item, quantidade: x.q.q, mediana: Math.round(medQ), comparados: outros, vezes: Math.round((x.q.q / medQ) * 10) / 10,
      detalhe: `${x.q.q.toLocaleString('pt-BR')} de "${x.q.item}", contra ${Math.round(medQ).toLocaleString('pt-BR')} no normal de outros ${outros} contratos do mesmo item. ${x.qual}` })
  }
  // 5) pagamentos por empresa e subelemento (robô do computador do dono): fornecedor que não combina e mesma empresa em tudo
  const porItem = new Map() // empresa|órgão|subelemento
  const porEmpresa = new Map() // empresa → ramo → valor
  for (const m of Object.keys(d.itens || {}).filter((x) => x >= desde)) for (const l of d.itens[m] || []) {
    const [org, credor, el, sub, total] = l || []
    const v = Number(total) || 0
    if (!credor || !(v > 0)) continue
    const texto = sub || el
    const k = `${sem(credor)}|${sem(org)}|${sem(texto)}`
    const x = porItem.get(k) || { credor: String(credor), orgao: String(org || ''), sub: String(texto || ''), valor: 0 }
    x.valor += v; porItem.set(k, x)
    const r = ramoDoGasto(texto)
    if (!r) continue
    const e = porEmpresa.get(sem(credor)) || { credor: String(credor), ramos: {}, orgaos: new Set() }
    e.ramos[r] = (e.ramos[r] || 0) + v; e.orgaos.add(String(org || '')); porEmpresa.set(sem(credor), e)
  }
  const emTudo = new Set()
  for (const [k, e] of porEmpresa) {
    // ramos de pelo menos R$ 20 mil, do maior para o menor; só conta o ramo que não combina com nenhum já contado
    const escolhidos = []
    for (const [r, v] of Object.entries(e.ramos).filter(([, v]) => v >= 20e3).sort((a, b) => b[1] - a[1])) if (escolhidos.every((x) => !combinam(x.r, r))) escolhidos.push({ r, v })
    if (escolhidos.length < 3) continue
    emTudo.add(k)
    const lista = escolhidos.map((x) => `${RAMOS[x.r].rotulo} (${reais(x.v)})`).join(', ')
    achados.push({ destino: 'mesa', regra: 'mesma_empresa', fonte: 'pagamentos por tipo de despesa', orgao: [...e.orgaos].slice(0, 3).join(', '), credor: e.credor, titulo: e.credor, valor: Math.round(escolhidos.reduce((t, x) => t + x.v, 0)), ramos: escolhidos.map((x) => RAMOS[x.r].rotulo),
      detalhe: `Recebeu desde ${nomeMes(desde)} por ${escolhidos.length} ramos que não têm relação entre si: ${lista}. Conferir se a empresa tem estrutura e licença para tudo isso.` })
  }
  for (const x of porItem.values()) {
    if (x.valor < MIN_ABSURDO || emTudo.has(sem(x.credor))) continue // a mesma empresa em tudo já vai para a Mesa: aqui não repete
    const nomes = ramosDoNome(x.credor), g = ramoDoGasto(x.sub)
    if (!nomes.length || !g || nomes.some((r) => combinam(r, g))) continue
    // dono 22/12 ("tá indo mais pelo nome"; "não valendo só a palavra"): a empresa pelo nome não vira mais gasto absurdo
    continue
  }
  // 6) compra fora da escala do órgão pelo item (dono 22/12: "30 mil rosas por R$ 1 milhão"; "Segue assim"), com o histórico:
  // previsto, contratado e pago. Número do PNCP que não bate com o que foi contratado ou pago não vira gasto absurdo (fica contado).
  const escala = d.pncp ? foraDaEscala(d.pncp, { agora }) : { achados: [], nao_bate: 0, sem_vencedor: 0 }
  achados.push(...escala.achados)
  // 7) peso do gasto no órgão, pelos pagamentos dia a dia (dono 22/12: "Segue assim"); um sinal a mais sobe o caso
  achados.push(...pesoNoOrgao(d.itens, { pagos: d.pncp && d.pncp.pagos, contratos, chaveCredor: d.pncp && d.pncp.chaveCredor }))
  // nada se repete: o mesmo achado (regra, órgão, título, contrato) entra uma vez só
  const vistos = new Set()
  const unicos = achados.filter((a) => { const k = `${a.regra}|${sem(a.orgao)}|${sem(a.titulo)}|${a.contrato || ''}`; if (vistos.has(k)) return false; vistos.add(k); return true })
  // dono 22/12: no topo quem junta mais de um sinal; depois o maior valor
  unicos.sort((a, b) => (b.sinais || 1) - (a.sinais || 1) || (b.valor || 0) - (a.valor || 0) || (b.vezes || 0) - (a.vezes || 0))
  for (const a of unicos) a.id = idDe(a.regra, a.orgao, a.credor || a.titulo, a.mes || a.contrato || a.processo)
  codigosUnicos(unicos)
  for (const a of unicos) if (a.destino === 'absurdos') a.nivel = absurdoForte(a) ? 'grave' : 'atencao'
  // até 600 gastos absurdos e 300 tipos de gasto fora da curva (os maiores; o total fica contado)
  const LIMITE = { absurdos: 600, curva: 300, mesa: 2000 }
  const por = (dest) => unicos.filter((a) => a.destino === dest).slice(0, LIMITE[dest])
  return { absurdos: por('absurdos'), curva: por('curva'), mesa: por('mesa'), total: unicos.length, total_absurdos: unicos.filter((a) => a.destino === 'absurdos').length, total_curva: unicos.filter((a) => a.destino === 'curva').length, meses: meses.length, diretas: diretas.length, atas: (d.atas || []).length, contratos: contratos.length, meses_itens: Object.keys(d.itens || {}).length, escala_nao_bate: escala.nao_bate, escala_sem_vencedor: escala.sem_vencedor }
}

module.exports = { filtrar, absurdoForte, FORTE_ABSURDO, pesoNoOrgao, VEZES_PESO, MIN_FATIA, MIN_PESO, foraDaEscala, itensDoPncp, chaveItem, unidadeDe, orgaoConhecido, VEZES_QTD, VEZES_PRECO_ITEM, MIN_ESCALA, LUXO, FUNCAO, RAMOS, NAO_E_COMPRA, VEZES_CURVA, MIN_CURVA, MIN_ABSURDO, LIMITE_DISPENSA, ramosDoNome, ramoDoGasto, combinam, quantidadeDoObjeto, idDe, codigosUnicos, sem, mediana, medianaSem }
