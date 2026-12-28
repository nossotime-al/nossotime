/*
 * A explicação do número nos outros dados públicos (dono 23/12: "Não é bom já colocar também nos outros. O que a gente fez na
 * saúde agora e na educação"). Mesmo contrato de LEITURAS em functions/leitura.js, que junta este arquivo: cada quadro diz de onde
 * vem, e `ler` devolve os números da página com o rumo bom (sobe ou cai), a história e o que comparar.
 *
 * Regras daqui:
 *  - alias é o COMEÇO do texto que a página escreve embaixo do número; a tela só liga quando o texto e o valor batem;
 *  - número que soma desde janeiro (ou do último ano ainda aberto) usa `ate`: só compara com o mesmo período do ano anterior,
 *    nunca com a coleta da semana passada, porque ele sempre cresce;
 *  - meta só entra quando é da lei ou da própria fonte. Média do Brasil, do estado ou da região é comparação (`contra`), não meta;
 *  - perguntas de sim ou não (estrutura da cidade) não têm número e ficam fora.
 */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ehNum = (v) => typeof v === 'number' && Number.isFinite(v)
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter(Boolean)
const mesRef = (m) => { const x = String(m || '').match(/^(\d{4})-?(\d\d)$/); return x && MESES[Number(x[2]) - 1] ? `${MESES[Number(x[2]) - 1]} de ${x[1]}` : String(m || '') }
const minus = (t) => String(t).charAt(0).toLowerCase() + String(t).slice(1)
const PCT = '%', RS = 'R$', CAI = 'cai', SOBE = 'sobe'

/** Um número da página. a: como ele entra na frase ("A taxa de desemprego", "O número de focos"). */
const N = (id, a, nome, alias, valor, resto = {}) => ({ id, a, nome, alias: [].concat(alias), valor, ...resto })
/** Valor de antes, só quando existe de verdade */
const era = (v, ref) => (ehNum(v) && ref ? { v, ref: String(ref) } : null)
/** Soma desde janeiro: só vale contra o mesmo período do ano anterior */
const ate = (v, ano) => ({ acumula: true, antes: ano ? era(v, `mesmo período de ${ano - 1}`) : null })
/** História por ano que termina exatamente no valor mostrado; se não bater, fica sem história em vez de mostrar outra */
const anos = (serie, campo, valor, k = 'ano') => {
  const s = lista(serie).filter((y) => y[k] && ehNum(y[campo])).map((y) => ({ t: String(y[k]), v: y[campo] })).sort((x, y) => (x.t < y.t ? -1 : 1))
  while (s.length && ehNum(valor) && Math.abs(s[s.length - 1].v - valor) > Math.max(0.0006, Math.abs(valor) * 0.0005)) s.pop()
  return s.length > 1 ? { passo: 'ano', serie: s } : {}
}
/** Comparação com uma média: { v, nome: 'a média do Brasil' } */
const media = (v, nome) => (ehNum(v) ? { contra: { v, nome } } : {})
/** Dono 23/12: obra federal com município é assunto do prefeito. No Governo do Estado o número fica na página, sem entrar em
 *  "Precisa de você hoje"; a obra em que o Estado participa avisa pelo alerta dela (functions/alertas.js). */
const doEstado = (d) => d.local === 'estado'
const DIZ_PARADAS = { forte: 'Paradas:', resto: 'paralisadas ou inacabadas no Obrasgov.' }
/** Posição em que 1º é o melhor */
const lugar = (p, de, onde) => (ehNum(p) && ehNum(de) && de > 1 ? { posicao: { p, de, onde } } : {})

/* ---------------------------------------------- páginas de blocos (functions/painel-oficial.js) */
/** "R$ 15.864" · "25,2%" · "2.772" → número e unidade; texto que não é só um número fica fora */
function lerValor(t) {
  const m = String(t ?? '').trim().match(/^(R\$\s?)?(-?\d[\d.]*(?:,\d+)?)(%)?$/)
  return m ? { valor: Number(m[2].replace(/\./g, '').replace(',', '.')), u: m[1] ? RS : m[3] ? PCT : '', casas: (m[2].split(',')[1] || '').length } : null
}
/** Os números grandes do topo da página. regras: [começo do texto, { a, nome, bom, meta, ... }]; o que não tem regra fica como está. */
function oficiais(d, regras, { acumula = true } = {}) {
  return lista(d && d.blocos).flatMap((b) => lista(b.kpis).map((k) => {
    const r = String(k.r || ''), regra = regras.find(([re]) => re.test(r)), x = lerValor(k.v)
    if (!regra || !x) return null
    const { se, ...o } = regra[1]
    if (se && !se(b)) return null
    const texto = r.replace(/\s*\(.*$/, '').replace(/,.*$/, '')
    const doTexto = r.match(/\(([\d.]+) no mesmo período do ano anterior\)/)
    const antes = k.antes && ehNum(k.antes.v) ? era(k.antes.v, k.antes.ref) : doTexto ? era(lerValor(doTexto[1]).valor, `mesmo período de ${d.ano - 1}`) : null
    return { id: `${b.titulo || ''} ${texto}`, nome: o.nome || texto.charAt(0).toUpperCase() + texto.slice(1), a: o.a || `O número de ${minus(texto)}`, alias: [texto], valor: x.valor, u: x.u, casas: x.casas, ref: d.ano ? String(d.ano) : '', acumula, ...(antes ? { antes } : {}), ...(k.ruim ? { fora: true } : {}), ...o }
  })).filter(Boolean)
}
const oficial = (fonte, rotulo, plural, regras, op) => ({ fontes: [fonte], fonte: rotulo, plural, ler: (n) => oficiais(n[fonte], regras, op) })

/* ---------------------------------------------- mortes por ano (homicídios e trânsito) */
const mortes = (fonte, coisa, setor) => ({ fontes: [fonte], fonte: 'SIM, Ministério da Saúde', plural: 'números', ler: ({ [fonte]: d }) => (!d || !d.ano ? [] : [
  N('taxa', `A taxa de ${coisa} por 100 mil habitantes`, `${coisa.charAt(0).toUpperCase()}${coisa.slice(1)} por 100 mil habitantes`, `${coisa} por 100 mil`, d.taxa, { bom: CAI, casas: 1, ref: String(d.ano), ...anos(d.serie, 'taxa', d.taxa), setor }),
  N('total', `O número de ${coisa}`, `Total de ${coisa}`, `${coisa} em`, d.total, { bom: CAI, ref: String(d.ano), ...anos(d.serie, 'total', d.total), setor }),
  N('mulheres', `O número de mulheres mortas`, `Mulheres mortas`, ['mulheres', 'mulheres mortas'], d.mulheres, { bom: CAI, ref: String(d.ano), ...anos(d.serie, 'mulheres', d.mulheres), setor }),
]) })

/* ---------------------------------------------- Segurança (Sinesp): soma do ano contra os mesmos meses do ano anterior, igual à tela */
const SINESP = {
  cvli: ['Mortes violentas', 'O número de mortes violentas'], tent_hom: ['Tentativas de homicídio', 'O número de tentativas de homicídio'], feminicidio: ['Feminicídios', 'O número de feminicídios'], roubo_veic: ['Roubos de veículo', 'O número de roubos de veículo'],
  armas: ['Armas apreendidas', 'O número de armas apreendidas', SOBE], mandados: ['Mandados de prisão cumpridos', 'O número de mandados de prisão cumpridos', SOBE], transito: ['Mortes no trânsito', 'O número de mortes no trânsito'], suicidio: ['Suicídios', 'O número de suicídios'],
  esclarecer: ['Mortes a esclarecer', 'O número de mortes a esclarecer'], desaparecidas: ['Pessoas desaparecidas', 'O número de pessoas desaparecidas'], roubo_carga: ['Roubos de carga', 'O número de roubos de carga'], roubo_banco: ['Roubos a banco', 'O número de roubos a banco'],
  incendios: ['Incêndios combatidos', 'O número de incêndios combatidos'], resgates: ['Buscas e salvamentos', 'O número de buscas e salvamentos', null],
}
function lerSinesp({ seguranca_sinesp: d }) {
  const meses = lista(d && d.meses).map(String), ult = (d && d.mes_mais_novo) || meses[meses.length - 1]
  if (!ult || !d.ind) return []
  const ano = ult.slice(0, 4), antes = String(Number(ano) - 1)
  const doAno = meses.map((m, k) => (m.startsWith(ano) ? k : -1)).filter((k) => k >= 0), doAntes = doAno.map((k) => meses.indexOf(antes + meses[k].slice(4)))
  const completo = doAntes.every((k) => k >= 0)
  const nome = MESES[Number(ult.slice(-2)) - 1]
  return Object.entries(SINESP).filter(([id]) => d.ind[id]).map(([id, [n, a, bom]]) => {
    const s = d.ind[id], soma = (ks) => ks.reduce((t, k) => t + (Number(s[k]) || 0), 0)
    return N(id, a, n, [`${n} em ${ano}`, n], soma(doAno), { bom: bom === undefined ? CAI : bom, ref: `janeiro a ${nome} de ${ano}`, acumula: true, antes: completo ? era(soma(doAntes), `mesmo período de ${antes}`) : null, setor: 'seguranc|prevenc|guarda|inteligencia' })
  }).filter((x) => x.valor || x.antes)
}

/* ---------------------------------------------- Emprego (Caged): saldo de 12 meses, o mês e o salário */
function lerCaged({ emprego_caged: d }) {
  const m = lista(d && d.meses).filter((x) => x.comp), u = m[m.length - 1]
  if (!u) return []
  const antes = m.find((x) => x.comp === `${Number(u.comp.slice(0, 4)) - 1}${u.comp.slice(4)}`), ref = mesRef(u.comp)
  const doze = m.length >= 12 ? m.slice(-12).reduce((t, x) => t + (x.saldo || 0), 0) : null
  const s = (k) => ({ sazonal: true, serie: m.filter((x) => ehNum(x[k])).map((x) => ({ t: x.comp, ref: mesRef(x.comp), v: x[k] })), antes: antes ? era(antes[k], mesRef(antes.comp)) : null, setor: 'trabalh|empreg|econom|desenvolv' })
  return [
    N('doze', 'O saldo de vagas com carteira em 12 meses', 'Vagas com carteira em 12 meses', 'em 12 meses', doze, { bom: SOBE, ref, setor: 'trabalh|empreg|econom|desenvolv' }),
    N('mes', 'O saldo de vagas com carteira no mês', 'Vagas com carteira no mês', ['saldo', 'vagas'], u.saldo, { bom: SOBE, ref, ...s('saldo') }),
    N('contratados', 'O número de contratados no mês', 'Contratados no mês', 'contratados', u.adm, { bom: SOBE, ref, ...s('adm') }),
    N('desligados', 'O número de desligados no mês', 'Desligados no mês', 'desligados', u.des, { bom: CAI, ref, ...s('des') }),
    N('salario', 'O salário médio de quem foi contratado', 'Salário médio de quem foi contratado', 'salario medio', u.salario, { u: RS, bom: SOBE, ref, ...s('salario') }),
  ]
}

/* ---------------------------------------------- Vigitel: 1ª = melhor das capitais */
const lerVigitel = ({ vigitel: d }) => lista(d && d.indicadores).filter((i) => i.id && i.nome).map((i) => {
  const s = anos(i.serie, 'valor', i.valor)
  return N(i.id, `A parte de adultos com ${minus(i.nome)}`, i.nome, [`${i.nome} (${i.ano})`, i.nome], i.valor, { u: PCT, bom: i.bom ? SOBE : CAI, ref: String(i.ano), ...s, ...(s.serie ? {} : { antes: i.antes ? era(i.antes.valor, i.antes.ano) : null }), ...lugar(i.posicao, i.de, 'entre as capitais'), ...media(i.capitais, 'a média das capitais'), setor: 'epidemi|vigil|cronic|promoc' })
})

const LEITURAS_OUTROS = {
  /* Saúde e água de beber */
  vigitel: { fontes: ['vigitel'], fonte: 'Vigitel, Ministério da Saúde', plural: 'fatores de risco', ler: lerVigitel },
  srag: { fontes: ['srag'], fonte: 'SIVEP-Gripe, Ministério da Saúde', plural: 'números', ler: ({ srag: d }) => { const l = d && d.local, a = (d && d.antes) || {}; return !l ? [] : [
    N('casos', 'O número de internações por SRAG', 'Internações por SRAG', 'internacoes por srag', l.casos, { bom: CAI, ref: `${d.ano} até a semana ${d.ultima_semana}`, ...ate(a.casos, a.ano && a.ano + 1), setor: 'epidemi|vigil' }),
    N('obitos', 'O número de mortes por SRAG', 'Mortes por SRAG', 'mortes', l.obitos, { bom: CAI, ref: `${d.ano} até a semana ${d.ultima_semana}`, ...ate(a.obitos, a.ano && a.ano + 1), setor: 'epidemi|vigil' }),
    N('letalidade', 'A parte dos internados que morreu', 'Internados que morreram', 'dos internados morreram', l.letalidade, { u: PCT, bom: CAI, acumula: true, ref: String(d.ano), antes: a.casos ? era(Math.round((a.obitos / a.casos) * 1000) / 10, `mesmo período de ${a.ano}`) : null, setor: 'epidemi|vigil' }),
  ] } },
  samu: oficial('sesau_samu_violencia', 'Secretaria de Estado da Saúde', 'números', [
    [/^atendimentos na região/, { bom: null, setor: 'urg|samu|hospital' }], [/^notificações em/, { a: 'O número de notificações de violência', bom: CAI, fora: false, setor: 'epidemi|vigil' }]]),
  farmacia: { fontes: ['farmacia_popular'], fonte: 'Farmácia Popular, Ministério da Saúde', plural: 'números', ler: ({ farmacia_popular: d }) => { const l = d && d.local, g = l && l.dignidade; return !l ? [] : [
    N('pessoas', 'O número de pessoas atendidas pela Farmácia Popular', 'Pessoas atendidas', 'pessoas atendidas', l.pessoas, { bom: SOBE, acumula: true, ref: String(l.ano || ''), ...anos(l.serie, 'pessoas', l.pessoas), setor: 'farmac|assistencia farm' }),
    N('por_mil', 'O atendimento da Farmácia Popular por mil habitantes', 'Atendidos por mil habitantes', 'por mil habitantes', l.por_mil, { bom: SOBE, casas: 1, acumula: true, ref: String(l.ano || ''), ...lugar(l.posicao, l.de, 'entre os estados'), setor: 'farmac|assistencia farm' }),
    N('dignidade', 'O número de pessoas com absorvente de graça', 'Pessoas com absorvente de graça', 'pessoas com absorvente', g && g.pessoas, { bom: SOBE, acumula: true, ref: String((g && g.ano) || ''), antes: g ? era(g.antes, g.ano - 1) : null, setor: 'farmac|mulher' }),
  ] } },
  agua: { fontes: ['sisagua'], fonte: 'SISAGUA, Ministério da Saúde', plural: 'análises', ler: ({ sisagua: d }) => (!d ? [] : [
    N('fora', 'A parte das amostras de água fora do padrão', 'Amostras de água fora do padrão', 'das amostras fora do padrao', d.fora_pct, { u: PCT, bom: CAI, acumula: true, ref: String(d.ano || ''), setor: 'vigil|ambient|sanea' }),
    ...lista(d.parametros).filter((p) => p.amostras).map((p) => N(`p_${p.id}`, `A parte das amostras fora do padrão em ${minus(p.nome)}`, `${p.nome}: fora do padrão`, p.nome, p.fora_pct, { u: PCT, bom: CAI, acumula: true, ref: String(d.ano || ''), setor: 'vigil|ambient|sanea' })),
  ]) },
  denguebairros: oficial('dengue_bairros', 'Boletim da Prefeitura de Maceió', 'números', [
    [/^casos prováveis de dengue/, { a: 'O número de casos prováveis de dengue', nome: 'Casos prováveis de dengue', bom: CAI, setor: 'epidemi|vigil|endemi|zoono' }],
    [/^casos prováveis de chikungunya/, { a: 'O número de casos prováveis de chikungunya', nome: 'Casos prováveis de chikungunya', bom: CAI, setor: 'epidemi|vigil|endemi|zoono' }],
    [/^casos graves de dengue/, { a: 'O número de casos graves de dengue', nome: 'Casos graves de dengue', bom: CAI, setor: 'epidemi|vigil|endemi|zoono' }]]),

  /* Educação */
  gastoaluno: oficial('siope_indicadores', 'SIOPE, FNDE', 'números', [
    [/^dos impostos aplicados no ensino/, { se: (b) => /^ANO FECHADO/.test(b.titulo || ''), a: 'A parte dos impostos aplicada no ensino', nome: 'Impostos aplicados no ensino', bom: SOBE, meta: 25, nota: 'A Constituição manda aplicar pelo menos 25% dos impostos no ensino.', setor: 'financ|orcament|contab' }],
    [/^do Fundeb pago a profissionais/, { se: (b) => /^ANO FECHADO/.test(b.titulo || ''), a: 'A parte do Fundeb paga a profissionais da educação', nome: 'Fundeb pago a profissionais da educação', bom: SOBE, meta: 70, nota: 'A lei do Fundeb manda pagar pelo menos 70% a profissionais da educação.', setor: 'financ|orcament|pessoal' }],
    [/^do Fundeb sem gastar/, { se: (b) => /^ANO FECHADO/.test(b.titulo || ''), a: 'A parte do Fundeb sem gastar no ano', nome: 'Fundeb sem gastar no ano', bom: CAI, meta: 10, setor: 'financ|orcament' }]]),
  vaar: { fontes: ['vaar'], fonte: 'FNDE', plural: 'números', ler: ({ vaar: d }) => (!d || !d.ano ? [] : [
    N('previsto', 'O valor do VAAR previsto', 'VAAR previsto', 'previsto em', d.valor_previsto, { u: RS, bom: SOBE, ref: String(d.ano), antes: era(d.valor_anterior, d.ano_anterior), setor: 'financ|pedagog|ensino' }),
  ]) },

  /* Assistência social */
  assistencia: { fontes: ['cadunico'], fonte: 'Cadastro Único, MDS', plural: 'números', ler: ({ cadunico: d }) => {
    const u = d && d.ultimo, p = d && d.anterior
    if (!u) return []
    // o cadastro já contou famílias e hoje conta pessoas: só compara igual com igual
    const igual = (m) => (m.medida || 'familias') === (u.medida || 'familias'), rot = (m) => m.mes_rotulo || mesRef(m.mes)
    const s = (k, todos) => { const l = lista(d.serie).filter((m) => m.mes && ehNum(m[k]) && (todos || igual(m))).map((m) => ({ t: String(m.mes), ref: mesRef(m.mes), v: m[k] })); return l.length > 1 && l[l.length - 1].v === u[k] ? { passo: 'mes', serie: l } : { antes: p && (todos || igual(p)) ? era(p[k], rot(p)) : null } }
    const pes = u.medida === 'pessoas', o = { bom: CAI, ref: rot(u), setor: 'cadastro|social|protecao|basica' }
    return [
      N('extrema', `O número de ${pes ? 'pessoas' : 'famílias'} em extrema pobreza`, `${pes ? 'Pessoas' : 'Famílias'} em extrema pobreza`, ['em extrema pobreza', 'pessoas em extrema pobreza', 'extrema pobreza'], u.extrema_pobreza, { ...o, ...s('extrema_pobreza') }),
      N('pobreza', `O número de ${pes ? 'pessoas' : 'famílias'} em pobreza`, `${pes ? 'Pessoas' : 'Famílias'} em pobreza`, ['em pobreza', 'pessoas em pobreza', 'pobreza'], u.pobreza, { ...o, ...s('pobreza') }),
      N('familias', 'O número de famílias no Cadastro Único', 'Famílias no Cadastro Único', ['familias no cadunico', 'familias cadastradas'], u.familias, { ...o, bom: null, ...s('familias') }),
      N('bolsa', 'O número de famílias com Bolsa Família', 'Famílias com Bolsa Família', 'familias recebendo', u.bolsa_familias, { ...o, bom: null, ...s('bolsa_familias', true) }),
      N('bolsa_valor', 'O valor pago do Bolsa Família', 'Valor do Bolsa Família no mês', 'pagos em', u.bolsa_valor, { ...o, u: RS, bom: null, ...s('bolsa_valor', true) }),
    ]
  } },
  beneficios: { fontes: ['beneficios_federais'], fonte: 'Portal da Transparência', plural: 'benefícios', ler: ({ beneficios_federais: d }) => {
    const NOMES = { bolsa_familia: 'Bolsa Família', bpc: 'BPC', pe_de_meia: 'Pé-de-Meia', gas_do_povo: 'Gás do Povo', seguro_defeso: 'Seguro-Defeso', garantia_safra: 'Garantia-Safra' }
    return Object.entries((d && d.programas) || {}).filter(([, p]) => p && !p.sem_dado).flatMap(([k, p]) => { const nome = NOMES[k] || k; return [
      N(`${k}_quem`, `O número de ${p.quem || 'pessoas'} com ${nome}`, `${nome}: ${p.quem || 'pessoas'} no mês`, `${p.quem || 'pessoas'} no mes`, p.beneficiados, { ref: mesRef(p.mes), setor: 'social|beneficio|cadastro' }),
      N(`${k}_valor`, `O valor pago de ${nome}`, `${nome}: valor no mês`, 'pagos em', p.valor, { u: RS, ref: mesRef(p.mes), setor: 'social|beneficio|cadastro' }),
    ] })
  } },
  atendsuas: oficial('suas_atendimentos', 'Registro Mensal de Atendimentos, MDS', 'números', [
    [/^pessoas vítimas de violência/, { bom: CAI, setor: 'especial|creas|social' }], [/^(atendimentos|famílias|visitas|casos|pessoas)/, { setor: 'social|basica|especial|cras|creas' }]]),
  convivencia: { fontes: ['convivencia_scfv'], fonte: 'SISC, MDS', plural: 'números', ler: ({ convivencia_scfv: d }) => { const s = lista(d && d.serie).filter((y) => y.mes && ehNum(y.total)).map((y) => ({ t: String(y.mes), ref: mesRef(y.mes), v: y.total })); return !d ? [] : [
    N('total', 'O número de pessoas no serviço de convivência', 'Pessoas no serviço de convivência', 'pessoas atendidas', d.total, { bom: SOBE, ref: d.mes_rotulo, ...(s.length > 1 ? { serie: s } : {}), antes: era(d.total_ano_anterior, d.mes_anterior), setor: 'social|basica|cras|convivencia' }),
    N('prioritarios', 'O número de pessoas em situação prioritária atendidas', 'Pessoas em situação prioritária', 'em situacao prioritaria', d.prioritarios, { ref: d.mes_rotulo, setor: 'social|basica|cras|convivencia' }),
    N('por_cras', 'A média de pessoas por CRAS', 'Pessoas por CRAS', 'pessoas por cras', d.por_cras, { ref: d.mes_rotulo, setor: 'social|basica|cras|convivencia' }),
  ] } },
  disque100: { fontes: ['disque100'], fonte: 'Disque 100, Ministério dos Direitos Humanos', plural: 'números', ler: ({ disque100: d }) => (!d || !d.ano ? [] : [
    N('denuncias', 'O número de denúncias no Disque 100', 'Denúncias no Disque 100', 'denuncias em', d.denuncias_ano, { bom: CAI, ref: `janeiro a ${MESES[(d.ate_mes || 1) - 1]} de ${d.ano}`, ...ate(d.denuncias_mesmo_periodo_anterior, d.ano), nota: 'Mais denúncia também pode ser mais gente avisando.', setor: 'direitos|social|especial|mulher|crian' }),
  ]) },
  ivs: { fontes: ['ivs_idhm'], fonte: 'IPEA', plural: 'índices', ler: ({ ivs_idhm: d }) => { const e = d && d.estado, c = d && d.cidade, b = (d && d.brasil) || {}; const ant = (e && e.ano_anterior) || (lista(d && d.serie).slice(-2)[0] || {}).ano; return [
    ...(e ? [N('ivs', 'A vulnerabilidade social do estado (IVS)', 'IVS do estado', 'ivs do estado', e.ivs, { casas: 3, bom: CAI, ref: String(e.ano || ''), ...anos(d.serie, 'ivs', e.ivs), ...(anos(d.serie, 'ivs', e.ivs).serie ? {} : { antes: era(e.ivs_anterior, ant) }), ...media(b.ivs, 'a média do Brasil'), ...lugar(e.ivs_posicao, e.estados, 'entre os estados') }),
      N('idhm', 'O IDHM do estado', 'IDHM do estado', 'idhm do estado', e.idhm, { casas: 3, bom: SOBE, ref: String(e.ano || ''), ...anos(d.serie, 'idhm', e.idhm), ...(anos(d.serie, 'idhm', e.idhm).serie ? {} : { antes: era(e.idhm_anterior, ant) }), ...media(b.idhm, 'a média do Brasil'), ...lugar(e.idhm_posicao, e.estados, 'entre os estados') }),
      N('pobreza', 'A parte da população vulnerável à pobreza', 'Vulneráveis à pobreza no estado', 'vulneraveis a pobreza', e.vulneraveis_pobreza, { u: PCT, bom: CAI, ref: String(e.ano || ''), ...media(b.vulneraveis_pobreza, 'a média do Brasil') }),
      N('vida', 'A esperança de vida no estado', 'Esperança de vida, em anos', 'esperanca de vida', e.esperanca_vida, { casas: 1, bom: SOBE, ref: String(e.ano || ''), ...media(b.esperanca_vida, 'a média do Brasil') }),
      N('renda', 'A renda por pessoa no estado', 'Renda por pessoa no estado', 'renda por pessoa', e.renda_per_capita, { u: RS, bom: SOBE, ref: String(e.ano || ''), ...media(b.renda_per_capita, 'a média do Brasil') })] : []),
    ...(c ? [N('ivs_cidade', 'A vulnerabilidade social da cidade (IVS)', 'IVS da cidade', 'ivs', c.ivs, { casas: 3, bom: CAI, ref: String(c.ano || ''), ...lugar(c.ivs_posicao_capitais, 27, 'entre as capitais') }),
      N('idhm_cidade', 'O IDHM da cidade', 'IDHM da cidade', 'idhm', c.idhm, { casas: 3, bom: SOBE, ref: String(c.ano || ''), ...lugar(c.idhm_posicao_capitais, 27, 'entre as capitais') })] : []),
  ] } },
  fome: { fontes: ['seguranca_alimentar'], fonte: 'IBGE e Cadastro Único', plural: 'números', ler: ({ seguranca_alimentar: d }) => {
    const e = d && d.estado, a = (e && e.anterior) || {}, t = (e && e.total) || {}, at = a.total || {}, b = ((d && d.brasil) || {}).total || {}, c = d && d.cidade_cadunico
    const v = (o, k) => o[k] && o[k].pct_domicilios
    return [
      N('grave', 'A parte dos lares do estado em insegurança grave (fome)', 'Lares em insegurança grave (fome)', 'em inseguranca grave', v(t, 'grave'), { u: PCT, bom: CAI, ref: String((e && e.ano) || ''), antes: era(v(at, 'grave'), a.ano), ...media(v(b, 'grave'), 'a média do Brasil'), setor: 'alimentar|nutri|social' }),
      N('inseguranca', 'A parte dos lares do estado com alguma insegurança alimentar', 'Lares com insegurança alimentar', 'dos lares do estado', v(t, 'inseguranca'), { u: PCT, bom: CAI, ref: String((e && e.ano) || ''), antes: era(v(at, 'inseguranca'), a.ano), ...media(v(b, 'inseguranca'), 'a média do Brasil'), setor: 'alimentar|nutri|social' }),
      N('cidade', 'A parte das famílias do CadÚnico da cidade em insegurança grave', 'Famílias do CadÚnico em insegurança grave', 'das familias do cadunico', c && c.grave_pct, { u: PCT, bom: CAI, ref: mesRef(c && c.mes), ...media(c && c.media_estado, 'a média do estado'), setor: 'alimentar|nutri|social' }),
    ]
  } },

  /* Segurança e trânsito */
  seguranca: { fontes: ['seguranca_sinesp'], fonte: 'Sinesp, Ministério da Justiça', plural: 'números', ler: lerSinesp },
  cvli: { fontes: ['cvli_bairros'], fonte: 'Boletim mensal da SSP-AL', plural: 'números', ler: ({ cvli_bairros: d }) => { const c = d && (d.cidade || d.estado); return !c || !d.mes_ref ? [] : [
    N('mes', 'O número de mortes violentas no mês', 'Mortes violentas no mês', ['mortes violentas'], c.mes, { bom: CAI, ref: d.mes_rotulo, sazonal: true, antes: era(c.mes_ano_passado, 'mesmo mês do ano anterior'), setor: 'seguranc|prevenc|guarda|inteligencia' }),
    N('ano', 'O número de mortes violentas no ano', 'Mortes violentas no ano', ['mortes no ano'], c.ano, { bom: CAI, ref: d.periodo_rotulo, acumula: true, antes: era(c.ano_ano_passado, 'mesmo período do ano anterior'), setor: 'seguranc|prevenc|guarda|inteligencia' }),
  ] } },
  homicidios: mortes('homicidios', 'homicídios', 'seguranc|prevenc|guarda|inteligencia'),
  transito: mortes('transito_obitos', 'mortes no trânsito', 'transito|mobilidade|transporte'),
  presidios: { fontes: ['presidios'], fonte: 'SENAPPEN', plural: 'números', ler: ({ presidios: d }) => (!d ? [] : [
    N('ocupacao', 'A ocupação dos presídios', 'Vagas ocupadas nos presídios', 'das vagas ocupadas', d.ocupacao, { u: PCT, bom: CAI, meta: 100, ref: d.referencia || d.periodo_rotulo, setor: 'penal|prision|ressocial' }),
    N('falta', 'O número de presos acima das vagas', 'Presos acima do número de vagas', 'presos acima', d.falta_vagas, { bom: CAI, ref: d.referencia || d.periodo_rotulo, setor: 'penal|prision|ressocial' }),
    N('provisorios', 'A parte dos presos sem condenação', 'Presos sem condenação', 'presos sem condenacao', d.pct_provisorios, { u: PCT, bom: CAI, ref: d.referencia || d.periodo_rotulo, setor: 'penal|prision|ressocial' }),
  ]) },
  guarda: { fontes: ['guarda_municipal'], fonte: 'IBGE, MUNIC', plural: 'números', ler: ({ guarda_municipal: d }) => (!d ? [] : [
    N('efetivo', 'O número de guardas municipais', 'Guardas municipais', ['guardas', 'guardas municipais somados'], d.efetivo ?? d.efetivo_total, { bom: SOBE, ref: String(d.edicao || ''), setor: 'guarda|seguranc' }),
    N('por_10mil', 'O número de guardas para cada 10 mil moradores', 'Guardas para cada 10 mil moradores', 'guardas para cada', d.guardas_10mil, { casas: 1, bom: SOBE, ref: String(d.edicao || ''), setor: 'guarda|seguranc' }),
    N('com_plano', 'O número de cidades com plano municipal de segurança', 'Cidades com plano de segurança', 'cidades com plano', d.com_plano, { bom: SOBE, ref: String(d.edicao || ''), setor: 'seguranc|prevenc' }),
  ]) },
  anuario: { fontes: ['anuario_fbsp'], fonte: 'Anuário Brasileiro de Segurança Pública', plural: 'números', ler: ({ anuario_fbsp: d }) => lista(d && d.tabelas).filter((t) => t.id && t.principal).map((t) => {
    const bom = /^armas/.test(t.id) ? SOBE : /desaparecid/.test(t.id) ? null : CAI, p = t.principal, taxa = /taxa/i.test(p.rotulo || '')
    // "Estelionato: 780" parecia quantidade, e é taxa (dono compartilhou assim em 28/12)
    return N(t.id, `${taxa ? 'A taxa' : 'O número'} do estado em ${minus(t.titulo)}`, taxa ? `${t.titulo} (taxa)` : t.titulo, t.titulo, p.uf, { bom, casas: 1, ref: String(d.ano_dados || ''), ...(taxa ? media(p.brasil, 'a média do Brasil') : {}), setor: 'seguranc|prevenc|inteligencia' })
  }) },
  armas: oficial('sinarm_armas', 'SINARM, Polícia Federal', 'números', [
    [/^armas registradas/, { a: 'O número de armas registradas', nome: 'Armas registradas' }], [/^portes emitidos/, { a: 'O número de portes emitidos', nome: 'Portes de arma emitidos' }],
    [/^armas furtadas/, { a: 'O número de armas furtadas, roubadas ou perdidas', nome: 'Armas furtadas, roubadas ou perdidas', bom: CAI, setor: 'seguranc|inteligencia' }]]),
  rodovias: { fontes: ['acidentes_prf'], fonte: 'Polícia Rodoviária Federal', plural: 'números', ler: ({ acidentes_prf: d }) => {
    const l = d && (d.cidade || d.estado), a = (l && l.mesmo_periodo_antes) || {}, s = 'transito|mobilidade|transporte|rodovi'
    return !l || !l.ano ? [] : [
      N('mortos', 'O número de mortos nas rodovias federais', 'Mortos nas rodovias federais', 'mortos', l.mortos, { bom: CAI, ref: String(l.ano), ...ate(a.mortos, l.ano), setor: s }),
      N('acidentes', 'O número de acidentes nas rodovias federais', 'Acidentes nas rodovias federais', 'acidentes', l.acidentes, { bom: CAI, ref: String(l.ano), ...ate(a.acidentes, l.ano), setor: s }),
      N('graves', 'O número de feridos graves nas rodovias federais', 'Feridos graves nas rodovias federais', 'feridos graves', l.graves, { bom: CAI, ref: String(l.ano), ...ate(a.graves, l.ano), setor: s }),
      N('feridos', 'O número de feridos nas rodovias federais', 'Feridos nas rodovias federais', 'feridos no total', l.feridos, { bom: CAI, ref: String(l.ano), ...ate(a.feridos, l.ano), setor: s }),
    ]
  } },
  acidentes: oficial('renaest_acidentes', 'RENAEST, Senatran', 'números', [
    [/^acidentes/, { a: 'O número de acidentes de trânsito', nome: 'Acidentes de trânsito', bom: CAI, setor: 'transito|mobilidade|transporte' }],
    [/^mortes/, { a: 'O número de mortes nos acidentes de trânsito', nome: 'Mortes nos acidentes de trânsito', bom: CAI, setor: 'transito|mobilidade|transporte' }]]),
  leiseca: oficial('lei_seca', 'Detran Alagoas', 'números', [
    [/^testes de bafômetro/, { a: 'O número de testes de bafômetro', nome: 'Testes de bafômetro', bom: SOBE, setor: 'transito|detran' }],
    [/^motoristas flagrados/, { a: 'O número de motoristas flagrados na Lei Seca', nome: 'Motoristas flagrados na Lei Seca', bom: CAI, fora: false, setor: 'transito|detran' }],
    [/^presos em flagrante/, { a: 'O número de presos em flagrante na Lei Seca', nome: 'Presos em flagrante na Lei Seca', bom: null, setor: 'transito|detran' }]]),
  frota: { fontes: ['frota_veiculos'], fonte: 'Senatran', plural: 'números', ler: ({ frota_veiculos: d }) => (!d ? [] : [
    N('total', 'O número de veículos', 'Veículos', 'veiculos', d.total, { ref: d.mes, antes: era(d.ano_anterior && d.ano_anterior.total, 'mesmo mês do ano anterior'), setor: 'transito|mobilidade|transporte' }),
    N('motos', 'A parte de motos na frota', 'Motos na frota', 'sao motos', d.pct_motos, { u: PCT, ref: d.mes, setor: 'transito|mobilidade|transporte' }),
    N('por_mil', 'O número de veículos para cada mil moradores', 'Veículos para cada mil moradores', 'veiculos para cada', d.por_mil_habitantes, { ref: d.mes, setor: 'transito|mobilidade|transporte' }),
  ]) },

  /* Dinheiro que chega */
  emendas: { fontes: ['emendas'], fonte: 'Portal da Transparência', plural: 'números', ler: ({ emendas: d }) => { const t = d && d.total; return !t ? [] : [
    N('empenhado', 'O valor de emendas empenhado', 'Emendas empenhadas', 'empenhado', t.empenhado, { u: RS, bom: SOBE, acumula: true, setor: 'orcament|planej|convenio|captac' }),
    N('pago', 'O valor de emendas pago', 'Emendas pagas', 'pago', t.pago, { u: RS, bom: SOBE, acumula: true, setor: 'orcament|planej|convenio|captac' })] } },
  emendaspix: { fontes: ['emendas_pix'], fonte: 'Transferegov', plural: 'números', ler: ({ emendas_pix: d }) => { const r = d && d.resumo; return !r ? [] : [
    N('valor', 'O valor das emendas PIX', 'Emendas PIX', 'emendas pix', r.valor, { u: RS, setor: 'orcament|planej|convenio|captac' })] } },
  transferencias: { fontes: ['transferencias_federais'], fonte: 'Portal da Transparência', plural: 'ministérios', ler: ({ transferencias_federais: d }) => Object.entries((d && d.ministerios) || {}).filter(([, m]) => m && ehNum(m.total)).flatMap(([k, m]) => { const s = lista(m.serie).filter((y) => y.mes && ehNum(y.valor)), u = s[s.length - 1]; return [
    N(`${k}_total`, `O dinheiro federal de ${m.nome} em 12 meses`, `${m.nome}: 12 meses`, 'nos ultimos', m.total, { u: RS, bom: SOBE, ref: d.ate_mes_rotulo, setor: 'financ|orcament|convenio' }),
    ...(u ? [N(`${k}_mes`, `O dinheiro federal de ${m.nome} no mês`, `${m.nome}: no mês`, 'em ', u.valor, { u: RS, bom: SOBE, ref: u.mes_rotulo || mesRef(u.mes), sazonal: true, serie: s.map((y) => ({ t: String(y.mes), ref: mesRef(y.mes), v: y.valor })), setor: 'financ|orcament|convenio' })] : []),
  ] }) },
  convenios: { fontes: ['convenios_federais'], fonte: 'Transferegov', plural: 'números', ler: ({ convenios_federais: d }) => { const v = d && d.vigentes; return !v ? [] : [
    N('vigentes', 'O número de convênios em vigor', 'Convênios em vigor', 'em vigor', v.quantos, { bom: SOBE, setor: 'convenio|captac|planej' }),
    N('valor', 'O valor combinado nos convênios em vigor', 'Valor combinado nos convênios', 'valor combinado', v.valor, { u: RS, bom: SOBE, setor: 'convenio|captac|planej' }),
    N('liberado', 'O valor já liberado nos convênios em vigor', 'Valor já liberado nos convênios', 'ja liberado', v.liberado, { u: RS, bom: SOBE, setor: 'convenio|captac|planej' })] } },
  propostas: { fontes: ['propostas_convenio'], fonte: 'Transferegov', plural: 'números', ler: ({ propostas_convenio: d }) => (!d || !ehNum(d.total) ? [] : [
    N('complementar', 'O número de propostas esperando o governo complementar', 'Propostas esperando complementação', 'esperando o governo complementar', (lista(d.grupos).find((g) => g.grupo === 'complementar') || { n: 0 }).n, { bom: CAI, setor: 'convenio|captac|planej' }),
    N('valor', 'O valor em análise ou esperando complementação', 'Valor em análise', 'em analise ou esperando', d.valor, { u: RS, setor: 'convenio|captac|planej' }),
    N('total', 'O número de propostas em 3 anos', 'Propostas em 3 anos', 'propostas nos ultimos', d.total, { bom: SOBE, setor: 'convenio|captac|planej' }),
  ]) },
  programas: { fontes: ['programas_abertos'], fonte: 'Transferegov', plural: 'números', ler: ({ programas_abertos: d }) => (!d ? [] : [
    N('total', 'O número de programas federais abertos', 'Programas federais abertos', 'programas abertos', d.total, { setor: 'convenio|captac|planej' }),
    N('voluntaria', 'O número de programas que aceitam proposta voluntária', 'Programas com proposta voluntária', 'aceitam proposta voluntaria', d.voluntaria, { setor: 'convenio|captac|planej' }),
  ]) },
  fundoafundo: { fontes: ['fundo_a_fundo'], fonte: 'Transferegov', plural: 'números', ler: ({ fundo_a_fundo: d }) => (!d ? [] : [
    N('ativos', 'O número de planos em vigência', 'Planos em vigência', 'planos em vigencia', d.ativos, { setor: 'financ|convenio' }),
    N('saldo', 'O saldo em conta dos planos em vigência', 'Saldo em conta dos planos', 'saldo em conta', d.saldo_conta, { u: RS, setor: 'financ|convenio' }),
  ]) },
  royalties: { fontes: ['royalties'], fonte: 'Siconfi, Tesouro Nacional', plural: 'números', ler: ({ royalties: d }) => (!d || !d.ano ? [] : [
    N('total', 'O valor recebido de royalties', 'Royalties recebidos no ano', 'recebidos no ano', d.total, { u: RS, bom: SOBE, ref: String(d.ano), ...anos(d.serie, 'total', d.total), antes: era(d.total_anterior, d.ano_anterior), setor: 'financ|receita|tribut' }),
    N('pct', 'A parte dos royalties nas receitas', 'Royalties nas receitas correntes', 'das receitas correntes', d.pct, { u: PCT, ref: String(d.ano), setor: 'financ|receita|tribut' }),
  ]) },
  repasses: { fontes: ['repasses_estado'], fonte: 'Transparência de Alagoas', plural: 'números', ler: ({ repasses_estado: d }) => {
    const as = Object.keys((d && d.por_ano) || {}).sort(), ano = as[as.length - 1], a = ano && d.por_ano[ano]
    if (!a) return []
    // o ano ainda aberto não tem o mesmo período do ano anterior guardado: sem comparação
    const o = { u: RS, bom: SOBE, acumula: true, ref: `${ano}${a.periodo_rotulo ? `, ${a.periodo_rotulo}` : ''}`, setor: 'financ|receita|tribut' }
    return [N('total', 'O total repassado pelo Estado', 'Total repassado pelo Estado', 'total repassado', a.total, o), ...lista(a.tipos).map((t) => N(`t_${t.tipo}`, `O repasse de ${t.tipo}`, t.tipo, t.tipo, t.valor, o))]
  } },

  /* Contas */
  siconfi: { fontes: ['siconfi'], fonte: 'Siconfi, Tesouro Nacional', plural: 'números', ler: ({ siconfi: d }) => {
    if (!d) return []
    const m = d.minimos || {}, p = d.pessoal, fechou = Number(d.periodo) === 6, ref = d.periodo_rotulo, s = 'financ|contab|orcament|fazenda'
    // antes do 6º bimestre o ano está aberto: abaixo do mínimo ainda não é descumprir
    const min = (id, a, nome, alias, x, lei, nota) => N(id, a, nome, alias, x && x.aplicado, { u: PCT, casas: 1, bom: SOBE, acumula: true, ref, ...(fechou ? { meta: (x && x.minimo) || lei } : {}), nota: fechou ? nota : `${nota} O ano ainda não fechou.`, setor: s })
    return [
      min('saude', 'A parte dos impostos aplicada em Saúde', 'Aplicado em Saúde', 'saude', m.saude, 15, `O mínimo da lei é ${m.saude && m.saude.minimo ? m.saude.minimo : 15}% dos impostos.`),
      min('educacao', 'A parte dos impostos aplicada no ensino', 'Aplicado no ensino', 'ensino', m.educacao, 25, 'O mínimo da lei é 25% dos impostos.'),
      min('fundeb', 'A parte do Fundeb usada nos salários', 'Fundeb nos salários', 'fundeb nos salarios', m.fundeb, 70, 'O mínimo da lei é 70% do Fundeb.'),
      N('pessoal', 'O gasto com pessoal sobre a receita', 'Gasto com pessoal sobre a receita', 'gasto com pessoal', p && p.pct, { u: PCT, bom: CAI, ...(p && ehNum(p.limite_maximo) ? { meta: p.limite_maximo } : {}), fora: Boolean(p && ehNum(p.limite_alerta) && p.pct >= p.limite_alerta), ref: p ? `${p.quadrimestre}º quadrimestre de ${p.ano}` : '', setor: 'pessoal|financ|contab|gestao' }),
    ]
  } },
  arrecadacao: { fontes: ['arrecadacao_propria'], fonte: 'Siconfi, Tesouro Nacional', plural: 'impostos', ler: ({ arrecadacao_propria: d }) => { const o = { u: RS, bom: SOBE, ref: d && d.ate_mes ? `12 meses até ${d.ate_mes}` : '', setor: 'tribut|receita|financ|fazenda' }, r = '12 meses anteriores'; return !d ? [] : [
    N('total', 'A arrecadação própria em 12 meses', 'Arrecadação própria em 12 meses', 'em impostos taxas', d.total12, { ...o, antes: era(d.total_ano_anterior, r) }),
    N('por_habitante', 'A arrecadação própria por habitante', 'Arrecadação própria por habitante', 'por habitante', d.por_habitante, o),
    ...lista(d.impostos).filter((i) => i.id).map((i) => N(`i_${i.id}`, `A arrecadação de ${i.nome}`, i.nome, i.nome, i.total12, { ...o, antes: era(i.ano_anterior, r) })),
  ] } },
  impostoscomp: { fontes: ['impostos_comparados'], fonte: 'Siconfi e IBGE', plural: 'números', ler: ({ impostos_comparados: d }) => (!d || !d.meu ? [] : [
    N('por_habitante', 'A arrecadação de impostos por habitante', 'Impostos por habitante', 'por habitante no ano', d.meu.total_hab, { u: RS, bom: SOBE, ref: String(d.ano || ''), ...lugar(d.posicao, d.de, `${d.tipo === 'estado' ? 'entre os estados' : 'entre as capitais'} do ${d.regiao}`), ...media(d.media_regiao, 'a média da região'), setor: 'tribut|receita|financ|fazenda' }),
  ]) },
  icms: { fontes: ['indice_icms'], fonte: 'Transparência de Alagoas', plural: 'números', ler: ({ indice_icms: d }) => { const c = d && d.cidade; return !c ? [] : [
    N('indice', 'A parte da cidade no ICMS', 'Parte da cidade no ICMS', 'parte da cidade no icms', c.indice, { u: PCT, casas: 2, bom: SOBE, ref: String(d.ano || ''), antes: era(c.indice_antes, d.ano_antes), ...lugar(c.posicao, d.cidades, 'entre as cidades do estado'), setor: 'tribut|receita|financ|fazenda' }),
    N('icms', 'O ICMS recebido', 'ICMS recebido', 'de icms recebido', c.icms, { u: RS, bom: SOBE, acumula: true, ref: String(d.ano || ''), setor: 'tribut|receita|financ|fazenda' })] } },
  dividaativa: { fontes: ['divida_ativa'], fonte: 'Siconfi, Tesouro Nacional', plural: 'números', ler: ({ divida_ativa: d }) => (!d || !d.ano ? [] : [
    N('total', 'A dívida ativa a receber', 'Dívida ativa a receber', 'a receber em divida ativa', d.total, { u: RS, bom: CAI, ref: String(d.ano), ...anos(d.serie, 'total', d.total), antes: era(d.total_anterior, d.ano_anterior), setor: 'procurad|tribut|receita|financ|fazenda' }),
  ]) },
  despesaestado: { fontes: ['despesa_estado'], fonte: 'Transparência de Alagoas', plural: 'números', ler: ({ despesa_estado: d }) => (!d || !d.total ? [] : [
    // sem direção boa ou ruim: gastar mais ou menos não diz sozinho se foi bem gasto
    N('pago', 'O valor pago pelo Estado', 'Pago no ano', ['pagos', 'pagos no ano'], d.total.pago, { u: RS, ref: d.ate ? `${d.ano} até ${d.ate}` : String(d.ano || ''), acumula: true, antes: d.comparacao_meses ? null : era(d.total_ano_anterior && d.total_ano_anterior.pago, `mesmo período de ${d.ano - 1}`), setor: 'financ|orcament|contab|fazenda' }),
    N('folha', 'O valor pago de folha pelo Estado', 'Folha paga no ano', 'de folha', d.pessoal && d.pessoal.pago, { u: RS, acumula: true, ref: String(d.ano || ''), setor: 'pessoal|financ|gestao' }),
  ]) },
  cauc: { fontes: ['cauc'], fonte: 'CAUC, Tesouro Nacional', plural: 'números', ler: ({ cauc: d }) => (!d || !ehNum(d.pendentes) ? [] : [
    N('pendentes', 'O número de pendências no CAUC', 'Pendências no CAUC', 'situacao no cauc', d.pendentes, { bom: CAI, meta: 0, ref: d.data_pesquisa ? String(d.data_pesquisa).split('-').reverse().join('/') : '', diz: { forte: d.pendentes === 1 ? '1 pendência:' : `${d.pendentes} pendências:`, resto: 'enquanto não resolver, convênio novo com a União fica travado.' }, setor: 'convenio|contab|financ|juridic|procurad' }),
    ...[['saude', 'da Saúde'], ['educacao', 'da Educação']].map(([a, da]) => [a, da, lista(d.itens).filter((i) => i.area === a && (i.situacao === 'pendente' || i.situacao === 'vencido')).length]).filter(([, , n]) => n > 0)
      .map(([a, da, n]) => N(`pendentes_${a}`, `O número de pendências ${da} no CAUC`, `Pendências ${da} no CAUC`, [], n, { bom: CAI, meta: 0, diz: { forte: n === 1 ? '1 pendência:' : `${n} pendências:`, resto: 'enquanto não resolver, convênio novo com a União fica travado.' }, setor: 'convenio|contab|financ' })),
  ]) },
  contasmandato: { fontes: ['contas_mandato'], fonte: 'Siconfi e Capag, Tesouro Nacional', plural: 'números', ler: ({ contas_mandato: d }) => { const v = (d && d.divida) || {}, c = (d && d.caixa) || {}, s = 'financ|contab|orcament|fazenda'; return !d ? [] : [
    N('divida', 'A dívida líquida sobre a receita', 'Dívida líquida sobre a receita', 'divida liquida sobre a receita', v.pct_dcl_rcl, { u: PCT, bom: CAI, ...(ehNum(v.limite_senado) ? { meta: v.limite_senado } : {}), fora: ehNum(v.limite_alerta) && v.pct_dcl_rcl >= v.limite_alerta, ref: v.periodo_rotulo, antes: era(v.pct_dcl_rcl_antes, 'fim do ano anterior'), setor: s }),
    N('consolidada', 'A dívida consolidada', 'Dívida consolidada', 'divida consolidada', v.divida_consolidada, { u: RS, bom: CAI, ref: v.periodo_rotulo, setor: s }),
    N('precatorios', 'O valor de precatórios vencidos e não pagos', 'Precatórios vencidos e não pagos', 'precatorios vencidos', v.precatorios_vencidos || null, { u: RS, bom: CAI, ref: v.periodo_rotulo, setor: 'procurad|juridic|financ' }),
    ...(!ehNum(c.caixa_liquido_depois) ? [] : c.caixa_liquido_depois < 0 ? [N('falta', 'O dinheiro que falta em caixa para pagar o que fica', 'Falta em caixa para pagar o que fica', 'contas de fim de mandato faltam', -c.caixa_liquido_depois, { u: RS, bom: CAI, fora: true, ref: c.periodo_rotulo, setor: s })] : [N('sobra', 'O dinheiro que sobra em caixa depois de pagar o que fica', 'Sobra em caixa depois de pagar o que fica', 'contas de fim de mandato sobram', c.caixa_liquido_depois, { u: RS, bom: SOBE, ref: c.periodo_rotulo, setor: s })]),
  ] } },
  servidores: { fontes: ['servidores_vinculo'], fonte: 'IBGE', plural: 'números', ler: ({ servidores_vinculo: d }) => (!d ? [] : [
    N('sem_concurso', 'A parte dos servidores sem concurso', 'Servidores sem concurso', 'sem concurso', d.pct_sem_concurso, { u: PCT, bom: CAI, ref: String(d.edicao || ''), setor: 'pessoal|gestao|administ|recursos humanos' }),
    N('total', 'O número de pessoas na administração direta', 'Pessoas na administração direta', 'pessoas na administracao direta', d.total, { ref: String(d.edicao || ''), ...anos(d.serie, 'total', d.total), setor: 'pessoal|gestao|administ|recursos humanos' }),
  ]) },
  empregospublicos: { fontes: ['empregos_publicos'], fonte: 'IPEA, Atlas do Estado', plural: 'números', ler: ({ empregos_publicos: d }) => { const c = d && d.cidades && d.cidades.cidade, e = d && d.estado; return [
    N('cidade', 'O número de vínculos públicos na cidade', 'Vínculos públicos na cidade', 'vinculos publicos na cidade', c && c.total, { ref: String((d && d.cidades && d.cidades.ano) || '') }),
    N('municipal', 'O número de vínculos da prefeitura e da câmara', 'Vínculos da prefeitura e da câmara', 'da prefeitura e da camara', c && c.municipal, { ref: String((d && d.cidades && d.cidades.ano) || '') }),
    N('estado', 'O número de vínculos públicos no estado', 'Vínculos públicos no estado', 'vinculos publicos no estado', e && e.total, { ref: String((e && e.ano) || ''), ...(e ? anos(e.serie, 'total', e.total) : {}) }),
  ] } },
  ifgf: { fontes: ['ifgf'], fonte: 'Firjan', plural: 'notas', ler: ({ ifgf: d }) => (!d ? [] : [
    N('nota', 'A nota de gestão fiscal (IFGF)', 'Gestão fiscal (IFGF)', String(d.conceito || 'x'), d.ifgf, { casas: 4, bom: SOBE, ref: String(d.ano || ''), ...anos(d.serie, 'ifgf', d.ifgf), antes: era(d.ifgf_ant, d.ano ? d.ano - 1 : ''), setor: 'financ|contab|fazenda' }),
    N('media', 'A nota média das prefeituras do estado (IFGF)', 'Média das prefeituras (IFGF)', 'media das', d.media, { casas: 4, bom: SOBE, ref: String(d.ano || '') }),
  ]) },
  previdencia: { fontes: ['previdencia_isp'], fonte: 'Ministério da Previdência', plural: 'números', ler: ({ previdencia_isp: d }) => (!d || !d.criterios_total ? [] : [
    N('irregulares', 'O número de critérios irregulares na previdência dos servidores', 'Critérios irregulares na previdência', 'criterios do crp', lista(d.irregulares).length, { bom: CAI, fora: lista(d.irregulares).length > 0, ref: String(d.ano || ''), setor: 'previd|pessoal|gestao' }),
    N('razao', 'O número de aposentados e pensionistas para cada servidor ativo', 'Aposentados e pensionistas por servidor ativo', 'aposentado ou pensionista', d.razao_beneficiarios, { casas: 2, bom: CAI, ref: String(d.ano || ''), setor: 'previd|pessoal|gestao' }),
  ]) },
  compras: { fontes: ['compras_pncp'], fonte: 'PNCP', plural: 'números', ler: ({ compras_pncp: d }) => { const t = d && d.total; return !t ? [] : [
    N('vencem', 'O número de contratos que vencem em 60 dias', 'Contratos que vencem em 60 dias', 'vencem em 60 dias', t.vencem_60, { bom: CAI, setor: 'licit|contrat|compras' }),
    N('valor', 'O valor contratado em 12 meses', 'Contratado em 12 meses', 'contratado em 12 meses', t.valor, { u: RS, setor: 'licit|contrat|compras' }),
    N('quantos', 'O número de contratos em 12 meses', 'Contratos em 12 meses', 'contratos', t.quantos, { setor: 'licit|contrat|compras' })] } },
  sancoes: { fontes: ['sancoes_cgu'], fonte: 'CGU', plural: 'números', ler: ({ sancoes_cgu: d }) => { const e = d && d.estado, c = d && d.cidade; return [
    N('prefeitura', 'O número de sanções registradas pela prefeitura', 'Sanções registradas pela prefeitura', 'sancoes registradas pela propria', c && c.prefeitura, { setor: 'control|licit|contrat' }),
    N('estado', 'O número de sanções em vigor no estado', 'Sanções em vigor no estado', 'sancoes em vigor', e && e.ativas, { setor: 'control|licit|contrat' }),
    N('executivo', 'O número de sanções registradas pelo Executivo estadual', 'Sanções do Executivo estadual', 'registradas pelo executivo', e && e.executivo_estadual, { setor: 'control|licit|contrat' })] } },
  transparencia: { fontes: ['transparencia_pntp'], fonte: 'PNTP, tribunais de contas', plural: 'notas', ler: ({ transparencia_pntp: d }) => { const p = d && d.prefeitura, g = d && d.governo, e = (d && d.prefeituras_estado) || {}, r = String((d && d.ciclo) || ''); return !d ? [] : [
    N('prefeitura', 'A nota de transparência da prefeitura', 'Transparência da prefeitura', 'prefeitura', p && p.indice, { casas: 1, bom: SOBE, ref: r, antes: era(p && p.anterior, d.ciclo - 1), ...media(e.media, 'a média das prefeituras do estado'), ...lugar(p && p.posicao_capitais, p && p.de_capitais, 'entre as capitais'), setor: 'transpar|control|ouvid|tecnolog' }),
    N('governo', 'A nota de transparência do governo do estado', 'Transparência do governo do estado', 'governo do estado', g && g.indice, { casas: 1, bom: SOBE, ref: r, antes: era(g && g.anterior, d.ciclo - 1), ...lugar(g && g.posicao, g && g.de, 'entre os governos'), setor: 'transpar|control|ouvid|tecnolog' })] } },

  /* Obras, casa e cidade */
  obras: { fontes: ['obras_federais'], fonte: 'Obrasgov', plural: 'números', ler: ({ obras_federais: d }) => { const t = d && d.total, o = { bom: CAI, meta: 0, diz: DIZ_PARADAS, setor: 'obra|infra|engenh|projet' }; return !t ? [] : [
    // o alarme é só das obras do próprio governo e, na secretaria, só das da pasta (functions/dono-do-assunto.js)
    ...(t.paradas_minhas > 0 ? [N('paradas_minhas', `O número de obras federais paradas ${doEstado(d) ? 'do Governo do Estado' : 'da Prefeitura'}`, `Obras federais paradas ${doEstado(d) ? 'do Governo do Estado' : 'da Prefeitura'}`, [], t.paradas_minhas, o),
      ...Object.entries(t.paradas_minhas_area || {}).map(([a, n]) => N(`paradas_${a}`, 'O número de obras federais paradas da pasta', 'Obras federais paradas da sua pasta', [], n, o))] : []),
    N('paradas', 'O número de obras federais paradas', 'Obras federais paradas', 'obras federais', t.paradas, { ...(doEstado(d) ? { bom: null } : ehNum(t.paradas_minhas) ? { bom: null } : { bom: CAI, fora: t.paradas > 0 }), setor: 'obra|infra|engenh|projet' })] } },
  risco: { fontes: ['risco_geologico'], fonte: 'Serviço Geológico do Brasil', plural: 'números', ler: ({ risco_geologico: d }) => { const o = { bom: CAI, ref: d && d.mapeado_ate ? String(d.mapeado_ate) : '', setor: 'defesa civil|infra|habita' }; return !d ? [] : [
    N('muito_alto', 'O número de áreas com risco muito alto', 'Áreas com risco muito alto', 'com risco muito alto', d.muito_alto, o), N('setores', 'O número de áreas de risco', 'Áreas de risco', 'setores de risco', d.setores, o),
    N('pessoas', 'O número de pessoas em áreas de risco', 'Pessoas em áreas de risco', 'pessoas morando', d.pessoas, o), N('moradias', 'O número de moradias em áreas de risco', 'Moradias em áreas de risco', 'moradias', d.moradias, o)] } },
  favelas: { fontes: ['censo_favelas'], fonte: 'IBGE, Censo 2022', plural: 'números', ler: ({ censo_favelas: d }) => (!d ? [] : [
    N('pessoas', 'O número de pessoas em favelas', 'Pessoas em favelas e comunidades', 'pessoas moram em favelas', d.pessoas, { bom: CAI, ref: '2022', setor: 'habita|urban' }), N('favelas', 'O número de favelas', 'Favelas e comunidades', 'favelas e comunidades', d.favelas, { bom: CAI, ref: '2022', setor: 'habita|urban' })]) },
  moradia: { fontes: ['censo_precarios'], fonte: 'IBGE, Censo 2022', plural: 'números', ler: ({ censo_precarios: d }) => { const o = { bom: CAI, ref: '2022', setor: 'habita|urban|social' }; return !d ? [] : [
    N('adensado', 'O número de casas com mais de 3 pessoas por quarto', 'Casas com mais de 3 pessoas por quarto', 'casas com mais de 3', d.adensado, o), N('paredes', 'O número de casas com paredes precárias', 'Casas com paredes precárias', 'casas com paredes', d.paredes_ruins, o),
    N('cortico', 'O número de casas em cortiço ou prédio degradado', 'Casas em cortiço ou prédio degradado', 'em cortico', d.cortico_degradado, o)] } },
  mcmv: { fontes: ['mcmv'], fonte: 'Ministério das Cidades', plural: 'números', ler: ({ mcmv: d }) => { const o = { ref: d && d.base_de, setor: 'habita|urban|obra' }; return !d ? [] : [
    N('atrasados', 'O número de conjuntos com 4 anos ou mais sem terminar', 'Conjuntos sem terminar há 4 anos ou mais', 'nao concluidos contratados', d.atrasados_4_anos, { ...o, ...(doEstado(d) ? { bom: null } : { bom: CAI, fora: d.atrasados_4_anos > 0 }) }), N('em_obra', 'O número de moradias por entregar', 'Moradias por entregar', 'ainda por entregar', d.em_obra, { ...o, bom: null }),
    N('entregues', 'O número de moradias entregues', 'Moradias entregues', 'entregues', d.entregues, { ...o, bom: SOBE }), N('contratadas', 'O número de moradias contratadas', 'Moradias contratadas', 'moradias contratadas', d.contratadas, { ...o, bom: SOBE })] } },
  saneamento: { fontes: ['censo_saneamento'], fonte: 'IBGE, Censo 2022', plural: 'números', ler: ({ censo_saneamento: d }) => { const o = { u: PCT, bom: SOBE, ref: '2022', setor: 'sanea|infra|ambient' }; return !d ? [] : [
    N('esgoto', 'A parte das casas com esgoto na rede', 'Casas com esgoto na rede', 'com esgoto na rede', d.esgoto_rede, o), N('ruim', 'A parte das casas com esgoto em fossa rudimentar, vala, rio ou mar', 'Casas com esgoto em fossa, vala, rio ou mar', 'com esgoto em fossa', d.esgoto_ruim, { ...o, bom: CAI }),
    N('agua', 'A parte das casas com água da rede', 'Casas com água da rede', 'com agua da rede', d.agua_rede, o), N('lixo', 'A parte das casas com lixo coletado', 'Casas com lixo coletado', 'com lixo coletado', d.lixo_coletado, o)] } },
  aguaesgoto: { fontes: ['sinisa_agua_esgoto'], fonte: 'SINISA, Ministério das Cidades', plural: 'números', ler: ({ sinisa_agua_esgoto: d }) => { const o = { u: PCT, bom: SOBE, ref: String((d && d.ano) || ''), setor: 'sanea|infra|ambient' }; return !d ? [] : [
    N('perdas', 'A parte da água que se perde no caminho', 'Água perdida no caminho', 'da agua se perde', d.perdas, { ...o, bom: CAI }), N('esgoto', 'A população com rede de esgoto', 'População com rede de esgoto', 'com rede de esgoto', d.esgoto_total, o),
    N('agua', 'A população com água da rede', 'População com água da rede', 'da populacao com agua', d.agua_total, o), N('tratado', 'A parte das casas com esgoto coletado e tratado', 'Casas com esgoto coletado e tratado', 'das casas com esgoto', d.esgoto_tratado_domicilios, o)] } },
  lixo: { fontes: ['sinisa_residuos'], fonte: 'SINISA, Ministério das Cidades', plural: 'números', ler: ({ sinisa_residuos: d }) => { const o = { u: PCT, bom: SOBE, ref: String((d && d.ano) || ''), setor: 'limpeza|ambient|sanea|infra' }; return !d ? [] : [
    N('inadequado', 'A parte do lixo que vai para lixão ou aterro controlado', 'Lixo que vai para lixão ou aterro controlado', 'do lixo vai para lixao', d.destino_inadequado, { ...o, bom: CAI, fora: d.destino_inadequado > 0 }), N('coleta', 'A população com coleta de lixo', 'População com coleta de lixo', 'da populacao com coleta', d.coleta_total, o),
    N('seletiva', 'A população com coleta seletiva', 'População com coleta seletiva', 'com coleta seletiva', d.coleta_seletiva, o), N('reciclado', 'A parte do lixo reciclada', 'Lixo reciclado ou compostado', 'do lixo e reciclado', d.reciclado, o)] } },
  internet: { fontes: ['internet_anatel'], fonte: 'Anatel', plural: 'números', ler: ({ internet_anatel: d }) => {
    const x = (d && d.densidade) || {}, a = (d && d.acessos) || {}, i = a.inicio_ano
    // a série é da cidade quando o cliente é cidade, e do estado quando é estado
    return [N('cidade', 'O número de acessos à internet fixa por 100 domicílios na cidade', 'Internet fixa por 100 domicílios na cidade', 'acessos por 100', x.cidade, { casas: 1, bom: SOBE, ref: String(x.periodo || ''), ...anos(x.serie, 'valor', x.cidade), ...media(x.brasil, 'a média do Brasil') }),
      N('estado', 'O número de acessos à internet fixa por 100 domicílios no estado', 'Internet fixa por 100 domicílios no estado', 'no estado', x.estado, { casas: 1, bom: SOBE, ref: String(x.periodo || ''), ...anos(x.serie, 'valor', x.estado), ...media(x.brasil, 'a média do Brasil') }),
      N('acessos', 'O número de acessos à internet fixa', 'Acessos à internet fixa', 'acessos em', a.total, { bom: SOBE, ref: mesRef(a.mes), antes: i ? era(i.total, mesRef(i.mes)) : null }), N('fibra', 'A parte dos acessos por fibra ótica', 'Acessos por fibra ótica', 'por fibra', a.fibra_pct, { u: PCT, bom: SOBE, ref: mesRef(a.mes) })]
  } },
  energia: { fontes: ['energia_aneel'], fonte: 'ANEEL', plural: 'números', ler: ({ energia_aneel: d }) => { const m = (d && d.doze_meses) || {}, a = (d && d.doze_antes) || {}, u = d && d.ultimo, ref = u ? `12 meses até ${MESES[u.mes - 1]} de ${u.ano}` : ''; return !d ? [] : [
    N('horas', 'O tempo sem luz por consumidor, em horas', 'Horas sem luz em 12 meses', 'sem luz nos 12 meses', m.dec, { casas: 1, bom: CAI, ref, antes: era(a.dec, '12 meses anteriores'), ...lugar(d.posicao, d.de, 'entre as distribuidoras') }),
    N('vezes', 'O número de vezes que a luz caiu por consumidor', 'Vezes que a luz caiu em 12 meses', 'vezes que a luz caiu', m.fec, { casas: 1, bom: CAI, ref, antes: era(a.fec, '12 meses anteriores') })] } },

  /* Meio ambiente */
  seca: { fontes: ['seca_monitor'], fonte: 'Monitor de Secas, ANA', plural: 'números', ler: ({ seca_monitor: d }) => {
    const p = d && d.atual && d.atual.pct, a = (d && d.ano_passado) || {}, s = (k) => lista(d.serie).filter((m) => ehNum(m[k])).map((m) => ({ t: `${m.ano}-${String(m.mes).padStart(2, '0')}`, v: m[k] }))
    return !p ? [] : [['S2', 'grave', 'A parte do estado com seca grave ou pior', 'com seca grave'], ['S1', 'moderada', 'A parte do estado com seca moderada ou pior', 'do estado com seca moderada']].map(([k, n, f, al]) => N(k, f, `Estado com seca ${n} ou pior`, al, p[k], { u: PCT, bom: CAI, sazonal: true, ref: d.mes, serie: s(k), antes: a.pct ? era(a.pct[k], a.mes) : null, setor: 'defesa civil|recursos hidr|ambient|agri' }))
  } },
  queimadas: { fontes: ['queimadas'], fonte: 'INPE', plural: 'números', ler: ({ queimadas: d }) => (!d || !d.ano ? [] : [
    N('focos', 'O número de focos de queimada', 'Focos de queimada no ano', 'focos no ano', d.total, { bom: CAI, ref: `${d.ano} até ${d.ate}`, ...ate(d.mesmo_periodo_anterior, d.ano), setor: 'ambient|defesa civil|bombeir' })]) },
  mapbiomas: { fontes: ['mapbiomas'], fonte: 'MapBiomas', plural: 'números', ler: ({ mapbiomas: d }) => { const l = d && (d.cidade || d.estado), x = l && l.desmatamento, c = l && l.cobertura; return [
    N('desmatado', 'A área desmatada, em hectares', 'Área desmatada no ano, em hectares', 'de vegetacao nativa perdida', x && x.total, { casas: 1, bom: CAI, ref: String((x && x.ano) || ''), ...(x ? anos(x.serie, 'total', x.total) : {}), antes: x && x.anterior ? era(x.anterior.total, x.anterior.ano) : null, setor: 'ambient|fiscaliz' }),
    N('primaria', 'A área desmatada em mata primária, em hectares', 'Mata primária desmatada, em hectares', 'em mata que nunca', x && x.primaria, { casas: 1, bom: CAI, ref: String((x && x.ano) || ''), ...(x ? anos(x.serie, 'primaria', x.primaria) : {}), setor: 'ambient|fiscaliz' }),
    N('nativa', 'A parte da área com vegetação nativa', 'Área com vegetação nativa', ['da cidade ainda', 'do estado ainda', 'ainda com vegetacao'], c && c.natural_pct, { u: PCT, bom: SOBE, ref: String((c && c.ano) || ''), setor: 'ambient|fiscaliz' })] } },
  praias: { fontes: ['balneabilidade'], fonte: 'IMA-AL', plural: 'números', ler: ({ balneabilidade: d }) => { const c = d && d.cidade, e = d && d.estado, r = d && (d.coleta || d.data); return [
    N('cidade', 'O número de pontos de praia impróprios na cidade', 'Pontos de praia impróprios na cidade', 'pontos improprios nas praias', c && c.improprios, { bom: CAI, sazonal: true, ref: r, setor: 'ambient|sanea|turis' }), N('estado', 'O número de pontos de praia impróprios no litoral', 'Pontos de praia impróprios no litoral', 'pontos improprios no litoral', e && e.improprios, { bom: CAI, sazonal: true, ref: r, setor: 'ambient|sanea|turis' })] } },

  /* Economia, campo e turismo */
  emprego: { fontes: ['emprego_caged'], fonte: 'Novo Caged', plural: 'números', ler: lerCaged },
  empresas: { fontes: ['empresas_cempre'], fonte: 'IBGE, Cadastro Central de Empresas', plural: 'números', ler: ({ empresas_cempre: d }) => [['empresas', 'O número de empresas e organizações', 'Empresas e organizações', 'empresas e organizacoes'], ['ocupados', 'O número de pessoas trabalhando nas empresas', 'Pessoas trabalhando nas empresas', 'pessoas trabalhando'], ['salario', 'O salário médio por mês', 'Salário médio por mês', 'salario medio']].map(([k, a, n, al]) => N(k, a, n, al, d && d[k], { ...(k === 'salario' ? { u: RS } : {}), bom: SOBE, ref: String((d && d.ano) || ''), ...anos(d && d.serie, k, d && d[k]), setor: 'trabalh|empreg|econom|desenvolv' })) },
  desemprego: { fontes: ['desemprego_pnad'], fonte: 'IBGE, PNAD Contínua', plural: 'números', ler: ({ desemprego_pnad: d }) => {
    if (!d) return []
    const s = (k) => { const l = lista(d.serie).filter((y) => ehNum(y[k])).map((y) => ({ t: y.trimestre, v: y[k] })); return l.length > 1 && l[l.length - 1].v === d[k] ? { serie: l } : {} }
    const br = lista(d.comparacao).find((x) => /^brasil$/i.test(x.nome || '')), o = { u: PCT, bom: CAI, sazonal: true, ref: d.trimestre, setor: 'trabalh|empreg|econom|desenvolv' }
    return [N('taxa', 'A taxa de desemprego', 'Taxa de desemprego', 'taxa de desocupacao', d.taxa, { ...o, ...s('taxa'), antes: era(d.ano_passado, 'mesmo trimestre do ano anterior'), ...media(br && br.taxa, 'a média do Brasil') }), N('sub', 'A taxa de subutilização', 'Pessoas que trabalham pouco ou desistiram de procurar', 'subutilizacao', d.subutilizacao, { ...o, ...s('subutilizacao') })]
  } },
  exportacoes: { fontes: ['comex'], fonte: 'Comex Stat, MDIC', plural: 'números', ler: ({ comex: d }) => (!d || !d.ano ? [] : [
    N('exportado', 'O valor exportado', 'Exportado no ano', 'exportado', d.exportacoes, { u: 'US$', bom: SOBE, ref: `${d.meses} de ${d.ano}`, ...ate(d.exportacoes_ant, d.ano), setor: 'econom|desenvolv|industr' }), N('importado', 'O valor importado', 'Importado no ano', 'importado', d.importacoes, { u: 'US$', ref: `${d.meses} de ${d.ano}`, ...ate(d.importacoes_ant, d.ano), setor: 'econom|desenvolv|industr' })]) },
  empresascnpj: { fontes: ['empresas_cnpj'], fonte: 'Receita Federal', plural: 'números', ler: ({ empresas_cnpj: d }) => { const s = 'econom|desenvolv|tribut|empreend'; return !d ? [] : [
    N('abertas', 'O número de empresas abertas', 'Empresas abertas no ano', 'abertas em', d.abertas_ano, { bom: SOBE, ref: String(d.ano || ''), ...ate(d.abertas_mesmo_periodo_ant, d.ano), setor: s }), N('fechadas', 'O número de empresas fechadas', 'Empresas fechadas no ano', 'fechadas', d.fechadas_ano, { bom: CAI, ref: String(d.ano || ''), ...ate(d.fechadas_mesmo_periodo_ant, d.ano), setor: s }),
    N('ativas', 'O número de empresas ativas', 'Empresas ativas', 'ativas hoje', d.ativas, { bom: SOBE, ref: mesRef(d.mes_base), setor: s }), N('mei', 'O número de MEI ativos', 'MEI ativos', 'mei ativos', d.mei, { bom: SOBE, ref: mesRef(d.mes_base), setor: s })] } },
  // o tempo sai escrito como "1 dia e 4 horas": a página abre a linha, e o número daqui vai para a lista e para a Central
  abertura: { fontes: ['tempo_abertura'], fonte: 'Mapa de Empresas', plural: 'números', ler: ({ tempo_abertura: d }) => { const l = d && (d.cidade || d.estado), k = d && d.cidade ? 'cidade_h' : 'estado_h'; const s = lista(d && d.serie).filter((y) => ehNum(y[k])).map((y) => ({ t: y.rotulo, v: y[k] })); return !l ? [] : [
    N('tempo', 'O tempo para abrir uma empresa, em horas', 'Horas para abrir uma empresa', l.nome || 'tempo', l.total_h, { bom: CAI, ref: d.rotulo, ...(s.length > 1 ? { serie: s } : {}), ...media(d.brasil && d.brasil.total_h, 'a média do Brasil'), setor: 'econom|desenvolv|empreend|urban' })] } },
  turismo: { fontes: ['cadastur'], fonte: 'Cadastur, Ministério do Turismo', plural: 'números', ler: ({ cadastur: d }) => (!d ? [] : [
    N('total', 'O número de cadastrados no turismo', 'Cadastrados no Cadastur', 'cadastrados no cadastur', d.total, { bom: SOBE, ref: d.periodo_rotulo, antes: era(d.total_anterior, 'mesmo trimestre do ano anterior'), setor: 'turis' }), N('leitos', 'O número de leitos em hotéis e pousadas', 'Leitos em hotéis e pousadas', 'leitos em', d.hospedagem && d.hospedagem.leitos, { bom: SOBE, ref: d.periodo_rotulo, setor: 'turis' })]) },
  aeroporto: { fontes: ['aeroporto'], fonte: 'ANAC', plural: 'números', ler: ({ aeroporto: d }) => { const p = d && d.principal, n = (p && p.no_ano) || {}, a = (p && p.mesmo_periodo_anterior) || {}; return !p ? [] : [
    N('passageiros', 'O número de passageiros', 'Passageiros no aeroporto', 'passageiros', n.pax, { bom: SOBE, ref: d.ate_rotulo, ...ate(a.pax, d.ano), setor: 'turis|econom' }), N('voos', 'O número de voos', 'Voos que decolaram', 'voos que decolaram', n.voos, { bom: SOBE, ref: d.ate_rotulo, ...ate(a.voos, d.ano), setor: 'turis|econom' })] } },
  agro: { fontes: ['producao_agro'], fonte: 'IBGE', plural: 'números', ler: ({ producao_agro: d }) => { const c = d && d.censo, s = 'agri|rural|pecuar'; return !d ? [] : [
    N('total', 'O valor da produção do campo', 'Valor da produção do campo', 'valor da producao', d.total, { u: RS, bom: SOBE, ref: String(d.ano || ''), antes: era(d.total_ant, d.ano_anterior), setor: s }), N('lavouras', 'O valor da produção das lavouras', 'Valor das lavouras', 'so das lavouras', d.lavouras_total, { u: RS, bom: SOBE, ref: String(d.ano || ''), setor: s }),
    N('orientacao', 'A parte dos produtores com orientação técnica', 'Produtores com orientação técnica', 'recebem orientacao tecnica', c && c.pct_orientacao, { u: PCT, bom: SOBE, ref: String((c && c.ano) || ''), setor: s })] } },
  paa: { fontes: ['agricultura_familiar'], fonte: 'MDS', plural: 'números', ler: ({ agricultura_familiar: d }) => { const s = 'agri|rural|alimentar|social', o = { bom: SOBE, acumula: true, ref: d && d.ano ? `${d.ano} até ${d.ate_mes || 'agora'}` : '', setor: s }; return !d ? [] : [
    // o ano anterior vem inteiro e o atual só até o mês lido: não compara
    N('pago', 'O valor pago a agricultores familiares', 'Pago a agricultores familiares no ano', 'pagos a agricultores', d.pago_ano, { ...o, u: RS }), N('agricultores', 'O número de agricultores que venderam ao PAA', 'Agricultores que venderam ao PAA', 'agricultores venderam', d.agricultores_ano, o),
    N('cisternas', 'O número de cisternas entregues em 12 meses', 'Cisternas entregues em 12 meses', 'entregues nos ultimos', d.cisternas_novas_12m, { bom: SOBE, ref: d.cisternas_ate, setor: s })] } },
  credito: { fontes: ['credito_rural'], fonte: 'Banco Central', plural: 'números', ler: ({ credito_rural: d }) => (!d ? [] : [
    N('total', 'O crédito rural contratado', 'Crédito rural contratado', 'contratados nos bancos', d.total, { u: RS, bom: SOBE, ref: d.ate_rotulo, ...ate(d.total_anterior, d.ano), setor: 'agri|rural' }), N('pronaf', 'O crédito do Pronaf', 'Crédito do Pronaf', 'do pronaf', d.pronaf, { u: RS, bom: SOBE, acumula: true, ref: d.ate_rotulo, setor: 'agri|rural' })]) },
  precosagro: { fontes: ['conab_agro'], fonte: 'Conab', plural: 'números', ler: ({ conab_agro: d }) => { const l = d && d.cana && d.cana.levantamento; return !l ? [] : [
    N('cana', 'A cana prevista na safra, em toneladas', 'Cana prevista na safra, em toneladas', 'de cana previstas', l.cana_mil_t ? l.cana_mil_t * 1e3 : null, { bom: SOBE, acumula: true, ref: l.safra, setor: 'agri|rural' })] } },
  pesca: { fontes: ['rgp_pesca'], fonte: 'Registro Geral da Pesca', plural: 'números', ler: ({ rgp_pesca: d }) => [N('cidade', 'O número de pescadores registrados na cidade', 'Pescadores registrados na cidade', 'na cidade', d && d.cidade && d.cidade.registros, { ref: String((d && d.ano) || ''), setor: 'pesca|agri' }), N('estado', 'O número de pescadores registrados no estado', 'Pescadores registrados no estado', 'no estado', d && d.estado && d.estado.registros, { ref: String((d && d.ano) || ''), setor: 'pesca|agri' })] },
  rouanet: { fontes: ['rouanet'], fonte: 'SALIC, Ministério da Cultura', plural: 'números', ler: ({ rouanet: d }) => (!d || !d.ano ? [] : [
    // projeto do ano segue entrando até dezembro: o ano anterior inteiro não serve para comparar
    N('projetos', 'O número de projetos na Lei Rouanet', 'Projetos na Lei Rouanet no ano', 'projetos de', d.projetos_ano, { bom: SOBE, acumula: true, ref: String(d.ano), setor: 'cultur' }), N('aprovado', 'O valor aprovado na Lei Rouanet', 'Valor aprovado na Lei Rouanet', 'aprovados para captar', d.aprovado_ano, { u: RS, bom: SOBE, acumula: true, ref: String(d.ano), setor: 'cultur' }),
    N('captado', 'O valor captado pelos projetos do ano anterior', 'Captado pelos projetos do ano anterior', 'ja captados', d.captado_ano_anterior, { u: RS, bom: SOBE, acumula: true, ref: String(d.ano - 1), setor: 'cultur' })]) },
  patrimonio: { fontes: ['patrimonio_iphan'], fonte: 'IPHAN', plural: 'números', ler: ({ patrimonio_iphan: d }) => [N('cidade', 'O número de bens tombados na cidade', 'Bens tombados na cidade', 'bens tombados na cidade', d && d.cidade && d.cidade.tombados, { bom: SOBE, setor: 'cultur|patrim' }), N('estado', 'O número de bens tombados no estado', 'Bens tombados no estado', 'bens tombados no estado', d && d.estado && d.estado.tombados, { bom: SOBE, setor: 'cultur|patrim' }), N('andamento', 'O número de pedidos de tombamento em andamento', 'Pedidos de tombamento em andamento', 'pedidos de tombamento', d && d.estado && d.estado.em_andamento, { setor: 'cultur|patrim' })] },

  /* População e índices */
  ibge: { fontes: ['alfabetizacao', 'ibge_perfil'], fonte: 'IBGE', plural: 'números', ler: ({ alfabetizacao: f, ibge_perfil: p }) => { const l = (p && p.local) || {}, c = (f && f.comparar) || {}, e = c.estado, v = f && f.valor, soEstado = ehNum(e) && e !== v; return [
    N('alfabetizacao', 'A parte das pessoas de 15 anos ou mais que sabem ler e escrever', 'Pessoas que sabem ler e escrever', [String((f && f.local_nome) || 'x').replace(/\s*\([A-Z]{2}\)$/, ''), 'aqui'], v, { u: PCT, bom: SOBE, ref: '2022', ...(soEstado ? media(e, 'a média do estado') : media(c.brasil, 'a média do Brasil')), setor: 'ensino|pedagog|adult' }),
    N('populacao', 'A população', 'População', 'habitantes', l.populacao, { ref: String(l.ano_populacao || '') }), N('pib', 'O PIB', 'PIB', 'pib', l.pib, { u: RS, bom: SOBE, ref: String((p && p.ano_pib) || ''), setor: 'econom|desenvolv' }),
    N('superior', 'A parte dos adultos com ensino superior completo', 'Adultos com superior completo', 'superior completo', l.escolaridade && l.escolaridade.superior, { u: PCT, bom: SOBE, ref: '2022', ...media(p && p.brasil && p.brasil.escolaridade && p.brasil.escolaridade.superior, 'a média do Brasil') })] } },
  bairros: oficial('bairros_populacao', 'Prefeitura de Maceió', 'números', [
    [/^moradores em/, { a: 'O número de moradores', nome: 'Moradores' }], [/^têm até 14 anos/, { a: 'A parte dos moradores com até 14 anos', nome: 'Moradores com até 14 anos' }], [/^têm 60 anos/, { a: 'A parte dos moradores com 60 anos ou mais', nome: 'Moradores com 60 anos ou mais' }]], { acumula: false }),
  remedios: oficial('remedios_estoque', 'BNAFAR, Ministério da Saúde', 'números', [
    [/^remédios diferentes/, { a: 'O número de remédios diferentes em estoque', nome: 'Remédios diferentes em estoque', bom: SOBE, setor: 'farmac|saude' }], [/^unidades informaram/, { a: 'O número de unidades que informaram o estoque', nome: 'Unidades que informaram o estoque', bom: SOBE, setor: 'farmac|saude' }],
    [/^lotes vencem/, { a: 'O número de lotes de remédio que vencem em 90 dias', nome: 'Lotes de remédio vencendo em 90 dias', bom: CAI, setor: 'farmac|saude' }], [/^lotes vencidos/, { a: 'O número de lotes vencidos na lista', nome: 'Lotes vencidos na lista', bom: CAI, setor: 'farmac|saude' }]], { acumula: false }),
  cargadocente: oficial('trabalho_docente', 'INEP, Censo Escolar', 'números', [
    [/^dos professores/, { a: 'A parte dos professores com carga muito pesada', nome: 'Professores com carga muito pesada', bom: CAI, setor: 'pedagog|ensino|pessoas|educa' }],
    [/^das escolas têm professores/, { a: 'A parte das escolas com professores que costumam ficar', nome: 'Escolas com professores que costumam ficar', bom: SOBE, setor: 'pedagog|ensino|pessoas|educa' }]], { acumula: false }),
  socioeducativo: oficial('sinase_adolescentes', 'SINASE, Ministério dos Direitos Humanos', 'números', [
    [/^adolescentes em internação/, { a: 'O número de adolescentes em internação ou semiliberdade', nome: 'Adolescentes em internação ou semiliberdade', bom: CAI, setor: 'socioeduc|prevenc|social' }], [/^adolescentes fora da escola/, { a: 'O número de adolescentes internados fora da escola', nome: 'Adolescentes internados fora da escola', bom: CAI, setor: 'socioeduc|prevenc|social' }]], { acumula: false }),
  estruturabairro: oficial('bairros_estrutura', 'Prefeitura de Maceió', 'números', [
    [/^escolas públicas/, { a: 'O número de escolas públicas', nome: 'Escolas públicas' }], [/^unidades de saúde/, { a: 'O número de unidades de saúde', nome: 'Unidades de saúde' }], [/^praças/, { a: 'O número de praças', nome: 'Praças' }]], { acumula: false }),
  pix: oficial('pix_cidade', 'Banco Central', 'números', [
    [/^pessoas pagaram/, { a: 'O número de pessoas que pagaram com Pix', nome: 'Pessoas que pagaram com Pix', bom: SOBE, setor: 'desenvolvimento|econom|trabalho' }], [/^empresas receberam/, { a: 'O número de empresas que receberam Pix', nome: 'Empresas que receberam Pix', bom: SOBE, setor: 'desenvolvimento|econom|trabalho' }]], { acumula: false }),
  saudebairro: oficial('saude_bairros', 'Secretaria Municipal de Saúde', 'números', [
    [/^mortes de bebês/, { a: 'O número de mortes de bebês com menos de 1 ano', nome: 'Mortes de bebês em 5 anos', bom: CAI, setor: 'vigil|atenc|saude' }], [/^casos de hanseníase/, { a: 'O número de casos de hanseníase', nome: 'Casos de hanseníase em 5 anos', bom: CAI, setor: 'vigil|atenc|saude' }],
    [/^dos casos de hanseníase/, { a: 'A parte dos casos de hanseníase curados', nome: 'Hanseníase: casos curados', bom: SOBE, setor: 'vigil|atenc|saude' }]], { acumula: false }),
  ouvidoria: oficial('ouvidoria_falabr', 'Fala.BR, CGU', 'números', [
    [/^manifestações no ano/, { a: 'O número de manifestações na ouvidoria', nome: 'Manifestações na ouvidoria' }], [/^reclamações e denúncias/, { a: 'O número de reclamações e denúncias', nome: 'Reclamações e denúncias', bom: CAI, setor: 'ouvid|control' }],
    [/^dias para responder/, { a: 'O tempo de resposta, em dias,', nome: 'Dias para responder', bom: CAI, setor: 'ouvid|control' }]]),
  conselhotutelar: oficial('sipia_conselho_tutelar', 'SIPIA, Ministério dos Direitos Humanos', 'números', [
    [/^violações registradas no ano/, { a: 'O número de violações registradas pelos Conselhos Tutelares', nome: 'Violações registradas no ano', bom: CAI, setor: 'crianc|assist|social' }],
    [/^violações em /, { a: 'O número de violações no último mês', nome: 'Violações no último mês', bom: CAI, setor: 'crianc|assist|social' }], [/^no Brasil inteiro/, { a: 'O número de violações no Brasil', nome: 'Violações no Brasil', bom: CAI }]], { acumula: false }),
  ips: { fontes: ['ips_brasil'], fonte: 'IPS Brasil', plural: 'notas', ler: ({ ips_brasil: d }) => { const c = d && d.cidade, e = d && d.estado, o = { casas: 2, bom: SOBE, ref: String((d && d.ano) || ''), ...media(d && d.brasil, 'a média do Brasil'), setor: 'planej|gestao|social' }; return [
    N('cidade', 'A nota de progresso social da cidade', 'Progresso social da cidade', String((c && c.nome) || 'x'), c && c.ips, { ...o, ...lugar(c && c.posicao_capitais, c && c.capitais, 'entre as capitais') }), N('estado', 'A nota de progresso social do estado', 'Progresso social do estado', String((e && e.nome) || 'x'), e && e.ips, { ...o, ...lugar(e && e.posicao, e && e.de, 'entre os estados') })] } },
  idsc: { fontes: ['idsc'], fonte: 'IDSC-BR', plural: 'notas', ler: ({ idsc: d }) => { const c = d && d.cidade, e = d && d.estado; return [
    N('cidade', 'A nota da cidade em desenvolvimento sustentável', 'Desenvolvimento sustentável da cidade', 'nivel', c && c.idsc, { casas: 2, bom: SOBE, ref: String((d && d.edicao) || ''), ...(c ? anos(c.historico, 'idsc', c.idsc, 'edicao') : {}), ...media(e && e.media_brasil, 'a média das cidades do Brasil'), ...lugar(c && c.posicao_capitais, c && c.capitais, 'entre as capitais'), setor: 'planej|gestao|ambient' }),
    N('estado', 'A nota média das cidades do estado em desenvolvimento sustentável', 'Desenvolvimento sustentável das cidades do estado', 'media das', e && e.media, { casas: 2, bom: SOBE, ref: String((d && d.edicao) || ''), ...media(e && e.media_brasil, 'a média das cidades do Brasil'), ...lugar(e && e.posicao_uf, e && e.ufs, 'entre os estados'), setor: 'planej|gestao|ambient' })] } },
}
module.exports = { LEITURAS_OUTROS, lerValor }
