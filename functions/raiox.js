/*
 * Raio-x da saúde (dono 11/12): "a produção dos médicos por cidades, enfermeiros, e todo tipo de produção de todos os
 * profissionais ... um verdadeiro raio x para o gestor". Tudo pelo TABNET do DATASUS (functions/tabnet.js), só dado
 * agregado e público, por cidade (código IBGE) e por unidade (código CNES). Cada cliente recebe o do seu lugar:
 * prefeitura = a cidade; governo = o estado inteiro. Quem vê o quê fica na tela (Saúde: prefeito, governador,
 * gabinete e secretaria de saúde).
 *
 * Cada fonte junta vários pedidos. Se um pedido falhar, os outros continuam e o motivo vai em "faltou";
 * só dá erro (e fica o último dado bom) quando nada vem.
 */
const { tabular, linhas, totalDe, limpa, sem, UFS, mesTexto } = require('./tabnet')

const uf = (lugar) => { const u = String(lugar.uf || '').toLowerCase(); if (!u) throw new Error('Sem estado para o TABNET'); return u }
const local = (lugar) => (lugar.tipo === 'estado' ? 'estado' : 'cidade')
const r2 = (n) => Math.round(n * 100) / 100
/** Roda as partes; junta o que deu e o que faltou. */
async function partes(lista) {
  const out = {}, faltou = []
  for (const [id, fn] of lista) {
    try { out[id] = await fn() } catch (x) { faltou.push(`${id}: ${String(x.message || x).slice(0, 160)}`) }
  }
  if (!Object.keys(out).length) throw new Error(faltou.join(' · ') || 'nada veio do TABNET')
  return { ...out, ...(faltou.length ? { faltou } : {}) }
}
const cnesDe = (codigo) => (codigo && /^\d{7}$/.test(codigo) ? codigo : null)

/* ---------- 1. Hospitais e UPAs, unidade por unidade (itens 4, 12, 13, 14) ---------- */
async function coletarHospitais(lugar) {
  const u = uf(lugar)
  const r = await partes([
    ['internacoes', async () => {
      const { tabela, periodo } = await tabular({ def: `sih/cnv/qi${u}.def`, lugar, linha: ['Estabelecimento'], meses: 12,
        conteudos: [['Internações', 'AIH aprovadas'], ['Valor total'], ['Dias permanência'], ['Óbitos'], ['Taxa mortalidade']] })
      const cab = tabela[0].map(sem)
      const col = (n) => cab.findIndex((h) => h.startsWith(sem(n).slice(0, 10)))
      const [ci, cv, cd, co] = ['Internações', 'Valor total', 'Dias permanência', 'Óbitos'].map(col)
      const unidades = linhas(tabela).map((l) => {
        const v = (j) => (j > 0 ? l.valores[j - 1] : 0)
        const intern = v(ci)
        return { cnes: cnesDe(l.codigo), nome: l.nome, internacoes: intern, valor: v(cv), dias: v(cd), obitos: v(co),
          media_dias: intern ? r2(v(cd) / intern) : null, mortalidade: intern ? r2((v(co) / intern) * 100) : null }
      }).filter((x) => x.internacoes > 0).sort((a, b) => b.internacoes - a.internacoes)
      return { periodo, unidades: unidades.slice(0, 120), total_unidades: unidades.length }
    }],
    ['cirurgias', async () => {
      const { tabela, periodo } = await tabular({ def: `sih/cnv/qi${u}.def`, lugar, linha: ['Estabelecimento'], coluna: ['Caráter atendimento', 'Carater atendimento'], meses: 12,
        conteudos: [['Internações', 'AIH aprovadas']], filtros: [['Grupo procedimento', '04', 'Procedimentos cirurgicos']] })
      const cab = tabela[0].map(sem)
      const eletiva = cab.findIndex((h) => h.includes('eletiv'))
      const urg = cab.findIndex((h) => h.includes('urgen'))
      const unidades = linhas(tabela).map((l) => {
        const tot = l.valores[l.valores.length - 1] || l.valores.reduce((s, x) => s + x, 0)
        return { cnes: cnesDe(l.codigo), nome: l.nome, eletivas: eletiva > 0 ? l.valores[eletiva - 1] : 0, urgencia: urg > 0 ? l.valores[urg - 1] : 0, total: tot }
      }).filter((x) => x.total > 0).sort((a, b) => b.total - a.total)
      const soma = (k) => unidades.reduce((s, x) => s + x[k], 0)
      return { periodo, eletivas: soma('eletivas'), urgencia: soma('urgencia'), total: soma('total'), unidades: unidades.slice(0, 80) }
    }],
  ])
  const i = r.internacoes
  return { valor: i ? i.unidades.reduce((s, x) => s + x.internacoes, 0) : (r.cirurgias || {}).total || 0, unidade: 'internações em 12 meses',
    fonte: 'DATASUS · TABNET (SIH, internações por hospital)', local: local(lugar), ...r,
    aviso: 'Últimos 12 meses de processamento do SUS; o DATASUS publica com uns 2 meses de atraso.' }
}

/* ---------- 2. Estrutura: leitos por tipo, UTI, aparelhos, unidades por tipo, profissionais (itens 1, 15, 16, 18) ---------- */
const APARELHOS = ['tomograf', 'ressonancia', 'mamograf', 'raio x', 'ultrass', 'hemodialise', 'densitometr', 'eletrocardiogra', 'ventilador', 'desfibrila', 'endoscop', 'acelerador']
const TIPOS_UNIDADE = ['caps', 'atencao psicossocial', 'pronto atendimento', 'urgencia', 'samu', 'hospital geral', 'hospital especializado', 'centro de saude', 'unidade basica', 'posto de saude', 'policlinica', 'clinica', 'pronto socorro', 'unidade movel']
const CATEGORIAS = [['medicos', 'Médicos', /^medic|^225/], ['enfermeiros', 'Enfermeiros', /^enfermeir|^2235/], ['tecnicos_enfermagem', 'Técnicos e auxiliares de enfermagem', /(tecnico|auxiliar) de enfermagem|^3222/],
  ['dentistas', 'Dentistas', /cirurgiao.dentista|dentista|^2232/], ['acs', 'Agentes comunitários de saúde', /agente comunitario|^5151/], ['psicologos', 'Psicólogos', /psicolog|^2515/],
  ['fisioterapeutas', 'Fisioterapeutas', /fisioterapeut|^2236/], ['farmaceuticos', 'Farmacêuticos', /farmaceut|^2234/], ['nutricionistas', 'Nutricionistas', /nutricion|^2237/], ['assistentes_sociais', 'Assistentes sociais', /assistente social|^2516/]]
const ultimoMes = 1
async function coletarEstrutura(lugar) {
  const u = uf(lugar)
  const r = await partes([
    ['leitos', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/leiint${u}.def`, lugar, linha: ['Especialidade'], meses: ultimoMes,
        conteudos: [['Quantidade existente', 'Qtd existente', 'Qtde existente', 'Existentes'], ['Quantidade SUS', 'Qtd SUS', 'Qtde SUS'], ['Quantidade não SUS', 'Qtd não SUS', 'Qtde não SUS']] })
      const tipos = linhas(tabela).map((l) => ({ nome: l.nome, existentes: l.valores[0] || 0, sus: l.valores[1] || 0, nao_sus: l.valores[2] || 0 })).filter((x) => x.existentes > 0)
      const t = totalDe(tabela) || [0, 0, 0]
      return { periodo, existentes: t[0], sus: t[1], nao_sus: t[2], tipos }
    }],
    ['uti', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/leiuti${u}.def`, lugar, linha: ['Leitos complementares', 'Tipo de leito', 'Especialidade'], meses: ultimoMes,
        conteudos: [['Quantidade existente', 'Qtd existente', 'Qtde existente', 'Existentes'], ['Quantidade SUS', 'Qtd SUS', 'Qtde SUS'], ['Quantidade não SUS', 'Qtd não SUS', 'Qtde não SUS']] })
      const tipos = linhas(tabela).map((l) => ({ nome: l.nome, existentes: l.valores[0] || 0, sus: l.valores[1] || 0, nao_sus: l.valores[2] || 0 })).filter((x) => x.existentes > 0)
      const t = totalDe(tabela) || [0, 0, 0]
      return { periodo, existentes: t[0], sus: t[1], nao_sus: t[2], tipos }
    }],
    ['aparelhos', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/equipo${u}.def`, lugar, linha: ['Equipamento'], meses: ultimoMes,
        conteudos: [['Equipamentos existentes', 'Existentes'], ['Equipamentos em uso', 'Em uso'], ['Equipamentos disponíveis SUS', 'Disponiveis SUS', 'Estab c/ Equip SUS']] })
      const todos = linhas(tabela).map((l) => ({ nome: l.nome, existentes: l.valores[0] || 0, em_uso: l.valores[1] || 0, sus: l.valores[2] || 0 })).filter((x) => x.existentes > 0)
      const principais = todos.filter((x) => APARELHOS.some((a) => sem(x.nome).includes(a)))
      return { periodo, principais, todos: todos.slice(0, 80) }
    }],
    ['unidades', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/estab${u}.def`, lugar, linha: ['Tipo de estabelecimento', 'Tipo de unidade'], meses: ultimoMes, conteudos: [['Quantidade']] })
      const tipos = linhas(tabela).map((l) => ({ nome: l.nome, quantidade: l.valores[0] || 0 })).filter((x) => x.quantidade > 0).sort((a, b) => b.quantidade - a.quantidade)
      const destaque = tipos.filter((x) => TIPOS_UNIDADE.some((a) => sem(x.nome).includes(a)))
      return { periodo, total: (totalDe(tabela) || [0])[0], destaque, tipos }
    }],
    ['profissionais', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/proc02${u}.def`, lugar, linha: ['Ocupações em geral', 'Ocupacoes em geral', 'CBO 2002', 'Ocupação'], meses: ultimoMes,
        conteudos: [['Total'], ['Atende no SUS', 'SUS']] })
      const ocup = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, total: l.valores[0] || 0, sus: l.valores[1] || 0 }))
      const cats = CATEGORIAS.map(([id, nome, re]) => {
        const ls = ocup.filter((o) => re.test(sem(o.nome)) || (o.codigo && re.test(o.codigo)))
        return { id, nome, total: ls.reduce((s, x) => s + x.total, 0), sus: ls.reduce((s, x) => s + x.sus, 0) }
      }).filter((x) => x.total > 0)
      const t = totalDe(tabela) || [0, 0]
      return { periodo, total: t[0], sus: t[1], categorias: cats, ocupacoes: ocup.filter((x) => x.total > 0).sort((a, b) => b.total - a.total).slice(0, 60) }
    }],
    ['medicos', async () => {
      const def = `cnes/cnv/prid02${u}.def`
      const q = { def, lugar, linha: ['Médicos', 'Medicos', 'Especialidade'], meses: ultimoMes, conteudos: [['Quantidade', 'Total']] }
      const { tabela, periodo } = await tabular(q)
      let sus = null
      try { sus = (await tabular({ ...q, filtros: [['Atende no SUS', 'Sim']] })).tabela } catch { sus = null }
      const doSus = new Map(sus ? linhas(sus).map((l) => [l.nome, l.valores[0] || 0]) : [])
      const esp = linhas(tabela).map((l) => ({ nome: l.nome, total: l.valores[0] || 0, sus: sus ? doSus.get(l.nome) || 0 : null })).filter((x) => x.total > 0).sort((a, b) => b.total - a.total)
      return { periodo, total: (totalDe(tabela) || [0])[0], sus: sus ? (totalDe(sus) || [0])[0] : null, especialidades: esp.slice(0, 40) }
    }],
  ])
  return { valor: (r.leitos || {}).existentes || (r.unidades || {}).total || 0, unidade: (r.leitos ? 'leitos' : 'unidades'),
    fonte: 'DATASUS · TABNET (CNES)', local: local(lugar), ...r, aviso: 'Último mês publicado no CNES. Profissional com mais de um vínculo conta em cada um.' }
}

/* ---------- 3. Produção: por profissional (CBO), alto custo, exames, remédios de alto custo, CAPS (itens 3, 5, 17, 18) ---------- */
async function coletarProducao(lugar) {
  const u = uf(lugar)
  const def = `sia/cnv/qa${u}.def`
  const qtd = ['Qtd.aprovada', 'Qtd aprovada', 'Quantidade aprovada']
  const val = ['Valor aprovado']
  const r = await partes([
    ['por_profissional', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Profissional - CBO', 'Profissional-CBO', 'CBO'], meses: 12, conteudos: [qtd] })
      const ocup = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, quantidade: l.valores[0] || 0 })).filter((x) => x.quantidade > 0)
      const cats = CATEGORIAS.map(([id, nome, re]) => {
        const ls = ocup.filter((o) => re.test(sem(o.nome)) || (o.codigo && re.test(o.codigo)))
        return { id, nome, quantidade: ls.reduce((s, x) => s + x.quantidade, 0) }
      }).filter((x) => x.quantidade > 0).sort((a, b) => b.quantidade - a.quantidade)
      return { periodo, total: ocup.reduce((s, x) => s + x.quantidade, 0), categorias: cats, ocupacoes: ocup.sort((a, b) => b.quantidade - a.quantidade).slice(0, 40) }
    }],
    ['alta_complexidade', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Subgrupo proced.', 'Subgrupo procedimento', 'Subgrupo'], meses: 12, conteudos: [qtd, val],
        filtros: [['Complexidade', 'Alta complexidade']] })
      const itens = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, quantidade: l.valores[0] || 0, valor: l.valores[1] || 0 })).filter((x) => x.quantidade > 0).sort((a, b) => b.valor - a.valor)
      const t = totalDe(tabela) || [0, 0]
      return { periodo, quantidade: t[0], valor: t[1], itens: itens.slice(0, 30) }
    }],
    ['media_complexidade', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Subgrupo proced.', 'Subgrupo procedimento', 'Subgrupo'], meses: 12, conteudos: [qtd, val],
        filtros: [['Complexidade', 'Média complexidade', 'Media complexidade']] })
      const itens = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, quantidade: l.valores[0] || 0, valor: l.valores[1] || 0 })).filter((x) => x.quantidade > 0).sort((a, b) => b.quantidade - a.quantidade)
      const t = totalDe(tabela) || [0, 0]
      return { periodo, quantidade: t[0], valor: t[1], itens: itens.slice(0, 30) }
    }],
    ['medicamentos', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Procedimento'], meses: 12, conteudos: [qtd, val],
        filtros: [['Grupo procedimento', '06', 'Medicamentos']] })
      const itens = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, quantidade: l.valores[0] || 0, valor: l.valores[1] || 0 })).filter((x) => x.quantidade > 0).sort((a, b) => b.valor - a.valor)
      const t = totalDe(tabela) || [0, 0]
      return { periodo, quantidade: t[0], valor: t[1], itens: itens.slice(0, 40), total_itens: itens.length }
    }],
    ['formas', async () => {
      // forma de organização: dá CAPS (030108 atendimento psicossocial), hemodiálise, quimioterapia, radioterapia etc.
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Forma organização', 'Forma organizacao', 'Forma de organização'], meses: 12, conteudos: [qtd, val] })
      const itens = linhas(tabela).map((l) => ({ codigo: l.codigo, nome: l.nome, quantidade: l.valores[0] || 0, valor: l.valores[1] || 0 })).filter((x) => x.quantidade > 0)
      const pega = (re) => itens.filter((x) => re.test(sem(x.nome)) || (x.codigo && re.test(x.codigo)))
      const soma = (l) => ({ quantidade: l.reduce((s, x) => s + x.quantidade, 0), valor: l.reduce((s, x) => s + x.valor, 0), itens: l.map((x) => x.nome) })
      // saúde bucal (mapa da gestão 17/12): tratamentos odontológicos (grupo 0307) e cirurgia bucomaxilofacial (0414)
      return { periodo, caps: soma(pega(/psicossocial|^030108/)), bucal: soma(pega(/odont|dentist|endodont|periodont|^0307|^0414/)), hemodialise: soma(pega(/dialise|^030501/)), quimioterapia: soma(pega(/quimioterap|^0304(02|03|04|05|06|07|08)/)),
        radioterapia: soma(pega(/radioterap|^030401/)), transplante: soma(pega(/transplant|^0505/)), sangue: soma(pega(/hemoterap|sangue|^0306/)),
        tomografia: soma(pega(/tomograf|^0206/)), ressonancia: soma(pega(/ressonancia|^0207/)), mamografia: soma(pega(/mamograf/)), preventivo: soma(pega(/citopatolog|^020302/)) }
    }],
  ])
  return { valor: (r.por_profissional || {}).total || 0, unidade: 'procedimentos em 12 meses', fonte: 'DATASUS · TABNET (SIA, produção ambulatorial)', local: local(lugar), ...r,
    aviso: 'Produção ambulatorial aprovada no SUS, por local de atendimento. A atenção primária (postos e UBS) entra pelo SISAB.' }
}

/* ---------- 4. Internações que a atenção primária evitaria (item 11) — lista brasileira, aproximada pela Lista Morb CID-10 ---------- */
const EVITAVEIS = [/tuberculose/, /sifilis/, /sarampo|rubeola|tetano|difteria|coqueluche|poliomielite/, /diarreia|gastroenterite/, /anemia/, /deficiencias nutricionais|desnutricao/,
  /otite|sinusite|faringite|amigdalite|infec.*vias aereas sup/, /pneumonia/, /asma/, /bronquite|enfisema|doenca pulmonar obstrut/, /hipertensao essencial/, /angina/, /insuficiencia cardiaca/,
  /doencas cerebrovasculares|acidente vascular/, /diabetes/, /epilepsia/, /infec.*trato urinario|infec.*rim|nefrite/, /infec.*pele|celulite|erisipela/, /doenca inflamatoria.*pelvic|salping/, /ulcera gastrica|ulcera duodenal/]
async function coletarEvitaveis(lugar) {
  const u = uf(lugar)
  const { tabela, periodo } = await tabular({ def: `sih/cnv/ni${u}.def`, lugar, linha: ['Lista Morb  CID-10', 'Lista Morb CID-10'], meses: 12, conteudos: [['Internações'], ['Valor total']] })
  const ls = linhas(tabela).map((l) => ({ nome: l.nome, internacoes: l.valores[0] || 0, valor: l.valores[1] || 0 }))
  const ev = ls.filter((x) => EVITAVEIS.some((re) => re.test(sem(x.nome))))
  const total = (totalDe(tabela) || [ls.reduce((s, x) => s + x.internacoes, 0)])[0]
  const soma = ev.reduce((s, x) => s + x.internacoes, 0)
  return { valor: soma, unidade: 'internações evitáveis em 12 meses', fonte: 'DATASUS · TABNET (SIH, morbidade hospitalar)', local: local(lugar), periodo,
    total_internacoes: total, percentual: total ? r2((soma / total) * 100) : null, valor_gasto: ev.reduce((s, x) => s + x.valor, 0),
    causas: ev.sort((a, b) => b.internacoes - a.internacoes).slice(0, 20),
    aviso: 'Estimativa pela lista de condições sensíveis à atenção primária (Ministério da Saúde, 2008), agrupada pelas causas do SIH.' }
}

/** Idade da mãe × ano → por ano: nascidos, de mães com menos de 15 e de 15 a 19 anos (faixas "10 a 14 anos" ou idade a idade). */
function faixaIdade(nome) {
  const t = sem(nome)
  if (/^menor de 1?0|^menos de 1?0/.test(t)) return [0, 9]
  const r = t.match(/(\d+)\s*a\s*(\d+)/)
  if (r) return [Number(r[1]), Number(r[2])]
  const i = t.match(/^(\d+)\s*anos?\b/)
  return i ? [Number(i[1]), Number(i[1])] : null
}
function maesAdolescentes(tabela) {
  const anos = tabela[0].slice(1).map((h) => Number(String(h).match(/\d{4}/)?.[0]))
  const ls = linhas(tabela, { codigo: false })
  return anos.map((a, j) => {
    if (!a) return null
    let tot = 0, ate14 = 0, de15a19 = 0
    for (const l of ls) {
      const v = l.valores[j] || 0
      tot += v
      const f = faixaIdade(l.nome)
      if (!f) continue
      if (f[1] <= 14) ate14 += v
      else if (f[0] >= 15 && f[1] <= 19) de15a19 += v
    }
    const ado = ate14 + de15a19
    return { ano: a, nascidos: tot, ate14, de15a19, adolescentes: ado, pct: tot ? r2((ado / tot) * 100) : null }
  }).filter((x) => x && x.nascidos > 0).sort((x, y) => x.ano - y.ano)
}

/* ---------- 5. Mulheres e crianças: mortes de crianças e de mães, pré-natal (itens 10, 20, 21) ---------- */
async function coletarVida(lugar) {
  const u = uf(lugar)
  const anoCol = ['Ano do Óbito', 'Ano do Obito']
  const r = await partes([
    ['infantil', async () => {
      const { tabela, periodo } = await tabular({ def: `sim/cnv/inf10${u}.def`, lugar, linha: ['Faixa Etária 1', 'Faixa Etaria 1', 'Faixa etária', 'Idade detalhada'], coluna: anoCol, anos: 5, conteudos: [['Óbitos p/Residênc', 'Obitos p/Residenc', 'Óbitos']], preferirMunicipio: 'resid' })
      const anos = tabela[0].slice(1).map((h) => Number(String(h).match(/\d{4}/)?.[0])).filter(Boolean)
      const tot = totalDe(tabela) || []
      return { periodo, faixas: linhas(tabela, { codigo: false }).map((l) => ({ nome: l.nome, serie: anos.map((a, j) => ({ ano: a, n: l.valores[j] || 0 })) })), serie: anos.map((a, j) => ({ ano: a, n: tot[j] || 0 })) }
    }],
    ['evitaveis', async () => {
      const { tabela, periodo } = await tabular({ def: `sim/cnv/inf10${u}.def`, lugar, linha: ['Causas evitáveis - 0 a 4 anos', 'Causas evitaveis', 'Causas evitáveis'], anos: 3, conteudos: [['Óbitos p/Residênc', 'Obitos p/Residenc', 'Óbitos']], preferirMunicipio: 'resid' })
      const ls = linhas(tabela, { codigo: false }).map((l) => ({ nome: l.nome.replace(/^[\d.\s]+/, ''), n: l.valores[0] || 0 }))
      const ev = ls.find((x) => /^causas evitaveis/.test(sem(x.nome)))
      const demais = ls.find((x) => /^demais causas/.test(sem(x.nome)))
      const mal = ls.find((x) => /mal definidas/.test(sem(x.nome)))
      const causas = ls.filter((x) => x !== ev && x !== demais && x !== mal && x.n > 0).sort((a, b) => b.n - a.n)
      return { periodo, evitaveis: ev ? ev.n : null, demais: demais ? demais.n : null, mal_definidas: mal ? mal.n : null, causas: causas.slice(0, 12) }
    }],
    ['maternas', async () => {
      const { tabela, periodo } = await tabular({ def: `sim/cnv/mat10${u}.def`, lugar, linha: anoCol, anos: 6, conteudos: [['Óbitos maternos', 'Obitos maternos', 'Óbitos']], preferirMunicipio: 'resid' })
      return { periodo, serie: linhas(tabela).map((l) => ({ ano: Number(String(l.nome).match(/\d{4}/)?.[0]), n: l.valores[0] || 0 })).filter((x) => x.ano).sort((a, b) => a.ano - b.ano) }
    }],
    ['nascidos', async () => {
      const { tabela, periodo } = await tabular({ def: `sinasc/cnv/nv${u}.def`, lugar, linha: ['Ano do nascimento'], anos: 5, conteudos: [['Nascim p/resid.mãe', 'Nascim p/resid.mae', 'Nascimentos']], preferirMunicipio: 'resid' })
      return { periodo, serie: linhas(tabela).map((l) => ({ ano: Number(String(l.nome).match(/\d{4}/)?.[0]), n: l.valores[0] || 0 })).filter((x) => x.ano).sort((a, b) => a.ano - b.ano) }
    }],
    ['adolescentes', async () => {
      // gravidez na adolescência (mapa da gestão 17/12): bebês de mães com até 19 anos, por ano
      const { tabela, periodo } = await tabular({ def: `sinasc/cnv/nv${u}.def`, lugar, linha: ['Idade mãe', 'Idade mae', 'Idade da mãe', 'Faixa etária mãe', 'Faixa Etaria mae'], coluna: ['Ano do nascimento'], anos: 5, conteudos: [['Nascim p/resid.mãe', 'Nascim p/resid.mae', 'Nascimentos']], preferirMunicipio: 'resid' })
      return { periodo, serie: maesAdolescentes(tabela) }
    }],
    ['prenatal', async () => {
      const { tabela, periodo } = await tabular({ def: `sinasc/cnv/nv${u}.def`, lugar, linha: ['Consult pré-natal', 'Consult pre-natal', 'Consultas pré-natal'], coluna: ['Ano do nascimento'], anos: 3, conteudos: [['Nascim p/resid.mãe', 'Nascim p/resid.mae', 'Nascimentos']], preferirMunicipio: 'resid' })
      const anos = tabela[0].slice(1).map((h) => Number(String(h).match(/\d{4}/)?.[0]))
      const ls = linhas(tabela)
      const serie = anos.map((a, j) => {
        if (!a) return null
        const tot = ls.reduce((s, l) => s + (l.valores[j] || 0), 0)
        const sete = ls.filter((l) => /7 ou mais|7 e mais|mais de 6/.test(sem(l.nome))).reduce((s, l) => s + (l.valores[j] || 0), 0)
        const nenhuma = ls.filter((l) => /^nenhuma/.test(sem(l.nome))).reduce((s, l) => s + (l.valores[j] || 0), 0)
        return { ano: a, nascidos: tot, sete_ou_mais: sete, nenhuma, pct_sete: tot ? r2((sete / tot) * 100) : null }
      }).filter(Boolean)
      return { periodo, serie }
    }],
  ])
  // taxa de mortalidade infantil = óbitos de menores de 1 ano / nascidos vivos × 1000 (mesmo ano)
  if (r.infantil && r.nascidos) {
    const menor1 = r.infantil.faixas.filter((f) => /menor 1|< ?1 ano|0 a 6 dias|7 a 27|28 a 364|0 dia/.test(sem(f.nome)))
    const base = menor1.length ? menor1 : null
    r.infantil.taxa = r.infantil.serie.map((s) => {
      const nv = (r.nascidos.serie.find((x) => x.ano === s.ano) || {}).n
      const n = base ? base.reduce((t, f) => t + ((f.serie.find((x) => x.ano === s.ano) || {}).n || 0), 0) : s.n
      return nv ? { ano: s.ano, obitos: n, nascidos: nv, por_mil: r2((n / nv) * 1000) } : null
    }).filter(Boolean)
  }
  if (r.maternas && r.nascidos) {
    r.maternas.razao = r.maternas.serie.map((s) => { const nv = (r.nascidos.serie.find((x) => x.ano === s.ano) || {}).n; return nv ? { ano: s.ano, obitos: s.n, por_100mil: Math.round((s.n / nv) * 1e5) } : null }).filter(Boolean)
  }
  const ult = r.infantil && r.infantil.taxa && r.infantil.taxa[r.infantil.taxa.length - 1]
  return { valor: ult ? ult.por_mil : null, unidade: 'mortes de bebês por mil nascidos', fonte: 'DATASUS · TABNET (SIM e SINASC)', local: local(lugar), ...r,
    aviso: 'O Ministério fecha cada ano com 1 a 2 anos de atraso; o último ano pode ser preliminar. Por residência da mãe.' }
}

/* ---------- 6. Outras doenças de notificação (itens 9, 19) ---------- */
const DOENCAS = [
  ['tuberculose', 'Tuberculose', ['sinannet/cnv/tuberc', 'sinannet/cnv/tubercbr']],
  ['hanseniase', 'Hanseníase', ['sinannet/cnv/hansw', 'sinannet/cnv/hanswbr', 'sinannet/cnv/hanseniase', 'sinannet/cnv/hanseniasebr']],
  ['sifilis_gestante', 'Sífilis na gravidez', ['sinannet/cnv/sifilisgestante', 'sinannet/cnv/sifgestante']],
  ['sifilis_congenita', 'Sífilis no bebê (congênita)', ['sinannet/cnv/sifilis', 'sinannet/cnv/sifilisbr', 'sinannet/cnv/sifiliscongenita', 'sinannet/cnv/sifiliscongenitabr']],
  ['sifilis_adquirida', 'Sífilis adquirida', ['sinannet/cnv/sifilisadquirida']],
  ['violencia', 'Violência interpessoal e autoprovocada', ['sinannet/cnv/viole', 'sinannet/cnv/violebr']],
  ['meningite', 'Meningite', ['sinannet/cnv/menin', 'sinannet/cnv/meninbr']],
  ['leishmaniose', 'Leishmaniose visceral', ['sinannet/cnv/leishv', 'sinannet/cnv/leishvbr']],
  ['peconhentos', 'Acidente com animais peçonhentos', ['sinannet/cnv/animais', 'sinannet/cnv/animaisbr']],
  ['hepatites', 'Hepatites virais', ['sinannet/cnv/hepa', 'sinannet/cnv/hepabr', 'sinannet/cnv/hepatite', 'sinannet/cnv/hepatitebr']],
]
async function coletarDoencas(lugar) {
  const u = uf(lugar)
  const lista = []
  const faltou = []
  for (const [id, nome, bases] of DOENCAS) {
    let feito = false
    for (const b of bases) {
      const def = b.endsWith('br') ? `${b}.def` : `${b}${u}.def`
      if (!b.endsWith('br') && bases.some((x) => x === b + 'br')) { /* tenta a UF antes do Brasil */ }
      try {
        const { tabela, periodo } = await tabular({ def, lugar, linha: ['Ano notificação', 'Ano notificacao', 'Ano Diagnóstico', 'Ano diagnostico', 'Ano 1º Sintoma(s)', 'Ano'], anos: 6,
          conteudos: [['Casos confirmados', 'Casos', 'Frequência', 'Frequencia', 'Notificações']], preferirMunicipio: 'resid' })
        const serie = linhas(tabela, { codigo: false }).map((l) => ({ ano: Number(String(l.nome).match(/\d{4}/)?.[0]), n: l.valores[0] || 0 })).filter((x) => x.ano && x.ano >= Number(periodo.de)).sort((a, b) => a.ano - b.ano)
        if (!serie.length) throw new Error('sem anos')
        lista.push({ id, nome, def, periodo, serie, ultimo: serie[serie.length - 1] })
        feito = true
        break
      } catch (x) { if (b === bases[bases.length - 1]) faltou.push(`${id}: ${String(x.message).slice(0, 140)}`) }
    }
    if (!feito && !faltou.find((f) => f.startsWith(id))) faltou.push(`${id}: não achei o formulário`)
  }
  // Mapa da gestão (17/12): HIV/aids. O painel de HIV do Ministério bloqueia a nuvem; as mortes por aids (CID B20 a B24)
  // vêm do SIM no TABNET, pela cidade de quem morreu.
  try { lista.push(await obitosAids(lugar, u)) } catch (x) { faltou.push(`aids: ${String(x.message).slice(0, 140)}`) }
  if (!lista.length) throw new Error(faltou.join(' · '))
  return { valor: lista.length, unidade: 'doenças acompanhadas', fonte: 'DATASUS · TABNET (SINAN e SIM)', local: local(lugar), doencas: lista, ...(faltou.length ? { faltou } : {}),
    aviso: 'Casos notificados por ano. O último ano ainda recebe notificações.' }
}

// Cada opção do filtro tem de existir; por isso tenta um pedido por vez (o nome da opção muda entre versões do TABNET).
const FILTROS_AIDS = [['Grupo CID-10', 'imunodef'], ['Grupo CID-10', 'HIV'], ['Categoria CID-10', 'B20', 'B21', 'B22', 'B23', 'B24']]
async function obitosAids(lugar, u) {
  const def = `sim/cnv/obt10${u}.def`
  let erro = null
  for (const f of FILTROS_AIDS) {
    try {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Ano do Óbito', 'Ano do Obito'], anos: 6, conteudos: [['Óbitos p/Residênc', 'Obitos p/Residenc', 'Óbitos']],
        filtros: [f], preferirMunicipio: 'resid' })
      const serie = linhas(tabela, { codigo: false }).map((l) => ({ ano: Number(String(l.nome).match(/\d{4}/)?.[0]), n: l.valores[0] || 0 })).filter((x) => x.ano).sort((a, b) => a.ano - b.ano)
      if (!serie.length) throw new Error('sem anos')
      return { id: 'aids_obitos', nome: 'Mortes por aids (HIV)', medida: 'mortes', def, periodo, serie, ultimo: serie[serie.length - 1] }
    } catch (x) { erro = x }
  }
  throw erro
}

/* 8. Câncer: tempo do diagnóstico ao começo do tratamento (item 22, lei dos 60 dias). Painel de Oncologia do DATASUS,
 * por cidade de quem mora (residência). Governo = a linha do estado na tabela por UF. */
const PAINEL_ONCO = 'http://tabnet.datasus.gov.br/cgi/dhdat.exe?PAINEL_ONCO/PAINEL_ONCOLOGIABR.def'
function faixaTempo(nome) {
  const n = sem(nome)
  if (/sem |ignor|informa/.test(n)) return 'sem'
  if (/mais de|acima|> ?60|superior/.test(n)) return 'atrasado'
  const nums = (n.match(/\d+/g) || []).map(Number)
  return nums.length && Math.max(...nums) <= 60 ? 'no_prazo' : 'atrasado'
}
async function coletarCancer(lugar) {
  const cidade = lugar.tipo === 'municipio'
  const { tabela, periodo } = cidade
    ? await tabular({ def: PAINEL_ONCO, lugar, linha: ['Tempo Tratamento', 'Tempo de tratamento'], conteudos: [['Casos']], anos: 2, preferirMunicipio: 'resid' })
    : await tabular({ def: PAINEL_ONCO, lugar, semLugar: true, linha: ['UF da residência', 'UF da resid'], coluna: ['Tempo Tratamento', 'Tempo de tratamento'], conteudos: [['Casos']], anos: 2 })
  let faixas
  if (cidade) faixas = linhas(tabela, { codigo: false }).map((l) => ({ nome: l.nome, casos: l.valores[0] || 0 }))
  else {
    const nome = sem(UFS[String(lugar.uf).toUpperCase()] || lugar.nome)
    const l = linhas(tabela, { codigo: false }).find((x) => sem(x.nome).replace(/^\d+\s*/, '') === nome || String(x.nome).startsWith(String(lugar.codigo).slice(0, 2)))
    if (!l) throw new Error(`Estado ${lugar.uf} não veio no painel de oncologia`)
    faixas = tabela[0].slice(1).map((h, j) => ({ nome: limpa(String(h)), casos: l.valores[j] || 0 })).filter((x) => !/^total/i.test(x.nome))
  }
  const soma = (k) => faixas.filter((x) => faixaTempo(x.nome) === k).reduce((s, x) => s + x.casos, 0)
  const noPrazo = soma('no_prazo'), atrasado = soma('atrasado'), semInfo = soma('sem')
  const comInfo = noPrazo + atrasado
  if (!comInfo && !semInfo) throw new Error('Painel de oncologia sem casos para o lugar')
  return { valor: comInfo ? r2((noPrazo / comInfo) * 100) : null, unidade: '% começou o tratamento em até 60 dias', fonte: 'DATASUS · Painel de Oncologia', local: local(lugar),
    periodo, casos: comInfo + semInfo, no_prazo: noPrazo, atrasado, sem_informacao: semInfo, faixas,
    aviso: 'Casos de câncer pelo ano do diagnóstico e pela cidade de quem mora. A lei manda começar o tratamento em até 60 dias.' }
}

/* 9. Planos de saúde (item 23): quantos têm plano médico; quem não tem depende só do SUS. ANS TabNet, por município. */
const ANS = 'https://www.ans.gov.br/anstabnet/cgi-bin/dh?dados/tabnet_02.def'
async function coletarPlanos(lugar) {
  const nomeUf = UFS[String(lugar.uf).toUpperCase()]
  const q = { def: ANS, lugar, semLugar: true, linha: ['Município'], coluna: ['Competência'], conteudos: [['Assistência Médica', 'Assistencia medica']], meses: 5 }
  let r
  try { r = await tabular({ ...q, filtros: [['UF', nomeUf]] }) } catch (x) { if (!/sem o filtro|sem "/.test(x.message)) throw x; r = await tabular(q) }
  const { tabela, periodo } = r
  const cols = tabela[0].slice(1).map((h, j) => ({ h: String(h), j })).filter((x) => !/^total/i.test(x.h))
  let vals
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    const nome = sem(lugar.nome || '')
    const l = linhas(tabela).find((x) => (x.codigo && x.codigo.startsWith(cod6)) || (nome && sem(x.nome) === nome))
    if (!l) throw new Error(`Cidade ${cod6} não veio na tabela da ANS`)
    vals = l.valores
  } else {
    vals = totalDe(tabela)
    if (!vals) throw new Error('A ANS não devolveu o total do estado')
  }
  const serie = cols.map((c) => ({ competencia: c.h, mes: mesTexto(c.h) || c.h, beneficiarios: vals[c.j] || 0 })).filter((x) => x.beneficiarios > 0).sort((a, b) => a.mes.localeCompare(b.mes))
  if (!serie.length) throw new Error('A ANS não trouxe beneficiários')
  const ult = serie[serie.length - 1]
  return { valor: ult.beneficiarios, unidade: 'pessoas com plano de saúde médico', fonte: 'ANS · TabNet', local: local(lugar), periodo, competencia: ult.competencia, serie,
    aviso: 'Quem não tem plano depende só do SUS. A conta usa a população do IBGE na tela.' }
}

/* 10. Atenção primária (item 6): cobertura das equipes de saúde da família e dos agentes comunitários.
 * API pública do relatório da APS do Ministério (relatorioaps.saude.gov.br). Cidade direto; estado = soma das cidades. */
const APS = 'https://relatorioaps-prd.saude.gov.br'
async function apsGet(caminho) {
  const r = await fetch(APS + caminho, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)', Accept: 'application/json' } })
  if (!r.ok) throw new Error(`APS respondeu ${r.status}`)
  return r.json()
}
/** História mensal: [{ mes, esf, cobertura, acs }]. A fonte repete linha de alguns meses: cada cidade conta uma vez por mês. */
async function serieAps(onde, comp) {
  const de = `${Number(comp.slice(0, 4)) - 2}${comp.slice(4)}`, faixa = `${onde}&nuCompInicio=${de}&nuCompFim=${comp}`
  const mesDe = (x) => { const t = String(x.nuComp || ''), m = t.match(/^(\d\d)\/(\d{4})$/); return m ? `${m[2]}-${m[1]}` : /^\d{6}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4)}` : null }
  const porMes = (l) => { const o = {}; for (const x of Array.isArray(l) ? l : []) { const m = mesDe(x); if (m) (o[m] = o[m] || {})[x.coMunicipioIbge] = x } return o }
  const [aps, acs] = [porMes(await apsGet(`/cobertura/aps?${faixa}`)), porMes(await apsGet(`/cobertura/acs?${faixa}`).catch(() => []))]
  const cidades = Math.max(0, ...Object.values(aps).map((x) => Object.keys(x).length))
  // mês em que faltou cidade daria uma queda que não existiu
  return Object.keys(aps).sort().filter((m) => Object.keys(aps[m]).length >= cidades * 0.98).map((mes) => {
    const l = Object.values(aps[mes]), a = Object.values(acs[mes] || {}), pop = l.reduce((s, x) => s + numAps(x.qtPopulacao), 0)
    const cobertura = l.length === 1 ? numAps(l[0].qtCobertura) : pop ? r2((l.reduce((s, x) => s + Math.min(numAps(x.qtCapacidadeEquipe), numAps(x.qtPopulacao)), 0) / pop) * 100) : null
    return { mes, esf: l.reduce((s, x) => s + numAps(x.qtEsf), 0), ...(cobertura != null ? { cobertura } : {}), ...(a.length >= cidades * 0.98 ? { acs: a.reduce((s, x) => s + numAps(x.qtAcsAtivoAb), 0) } : {}) }
  })
}
const numAps = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/,/g, '')) || 0)
/** A mesma conta serve para o lugar do cliente e para a comparação com os outros (functions/comparar.js). */
const somaAps = (l, k) => l.reduce((s, x) => s + numAps(x[k]), 0)
function coberturaAps(l) {
  if (!Array.isArray(l) || !l.length) return null
  if (l.length === 1) return numAps(l[0].qtCobertura)
  // cidade pequena pode ter equipe para mais gente do que mora nela: cada cidade conta no máximo a própria população
  const pop = somaAps(l, 'qtPopulacao'), cap = l.reduce((s, x) => s + Math.min(numAps(x.qtCapacidadeEquipe), numAps(x.qtPopulacao)), 0)
  return pop ? r2((cap / pop) * 100) : null
}
function coberturaAcs(l) {
  const p = Array.isArray(l) && l.length ? somaAps(l, 'qtPopulacao') : 0
  return p ? r2(Math.min(100, (somaAps(l, 'qtCoberturaAcsAb') / p) * 100)) : null
}
async function coletarAps(lugar) {
  const comps = (await apsGet('/data/competencias-cnes')).filter((c) => /^\d{6}$/.test(c)).sort().reverse()
  const coUf = String(lugar.codigo).slice(0, 2)
  const onde = lugar.tipo === 'municipio' ? `unidadeGeografica=MUNICIPIO&coUf=${coUf}&coMunicipio=${String(lugar.codigo).slice(0, 6)}` : `unidadeGeografica=MUNICIPIO&coUf=${coUf}`
  let linhasAps = null, comp = null
  for (const c of comps.slice(0, 4)) {
    try { const l = await apsGet(`/cobertura/aps?${onde}&nuCompInicio=${c}&nuCompFim=${c}`); if (Array.isArray(l) && l.length) { linhasAps = l; comp = c; break } } catch { /* mês ainda sem dado: tenta o anterior */ }
  }
  if (!linhasAps) throw new Error('A APS não trouxe a cobertura dos últimos meses')
  const soma = (k) => linhasAps.reduce((s, x) => s + numAps(x[k]), 0)
  // cidade pequena pode ter equipe para mais gente do que mora nela: cada cidade conta no máximo a própria população
  const pop = soma('qtPopulacao'), cap = linhasAps.reduce((s, x) => s + Math.min(numAps(x.qtCapacidadeEquipe), numAps(x.qtPopulacao)), 0)
  const equipes = { esf: soma('qtEsf'), eap: soma('qtEap20') + soma('qtEap30'), ecr: soma('qtEcr'), prisional: soma('qtEapp20') + soma('qtEapp30') }
  let acs = null
  try {
    const l = await apsGet(`/cobertura/acs?${onde}&nuCompInicio=${comp}&nuCompFim=${comp}`)
    if (Array.isArray(l) && l.length) { const s2 = (k) => l.reduce((s, x) => s + numAps(x[k]), 0); const p = s2('qtPopulacao'); acs = { ativos: s2('qtAcsAtivoAb'), pessoas_cobertas: s2('qtCoberturaAcsAb'), cobertura: p ? r2(Math.min(100, (s2('qtCoberturaAcsAb') / p) * 100)) : null } }
  } catch { /* sem agentes: segue com a cobertura das equipes */ }
  // 23/12 (linha do tempo dos dados): 24 meses de equipes e agentes, para ver o que mudou junto com a vacina e os exames
  let serie = null
  try { serie = await serieAps(onde, comp) } catch { /* sem a história: segue com o mês atual */ }
  let nota = null
  try { nota = await coletarNotaAps(lugar) } catch { /* sem a nota do pagamento: segue com a cobertura */ }
  const cobertura = coberturaAps(linhasAps)
  return { valor: cobertura, unidade: '% da população coberta pela atenção primária', fonte: 'Ministério da Saúde · Relatório da APS', local: local(lugar),
    competencia: `${comp.slice(0, 4)}-${comp.slice(4)}`, populacao: pop, pessoas_cobertas: cap, equipes, acs, nota, ...(serie && serie.length > 1 ? { serie } : {}),
    aviso: 'Cobertura estimada pelo Ministério: quantas pessoas as equipes de saúde da família e de atenção primária conseguem acompanhar.' }
}

/* 10b. Nota das equipes (mapa da gestão, 17/12): o Ministério paga a atenção primária pela nota de cada cidade
 * (qualidade e vínculo: ÓTIMO, BOM, SUFICIENTE, REGULAR) e pelas equipes que recebem 100%, 75%, 50% ou 25%.
 * Relatório de pagamento da APS, parcela mais recente. Cidade direto; estado = soma das cidades e quantas tiraram cada nota. */
const NOTAS = ['ÓTIMO', 'BOM', 'SUFICIENTE', 'REGULAR']
const notaDe = (v) => { const t = String(v ?? '').trim().toUpperCase(); return !t || t === '-' ? null : t }
function contarNotas(linhas, campo) {
  const c = {}
  for (const x of linhas) { const v = notaDe(x[campo]); if (v) for (const p of v.split(/\s*;\s*/)) c[p] = (c[p] || 0) + 1 }
  return c
}
function resumirNotaAps(pagamentos, resumos, parcela) {
  const soma = (k, l = pagamentos) => r2(l.reduce((s, x) => s + numAps(x[k]), 0))
  const uma = pagamentos.length === 1 ? pagamentos[0] : null
  const planos = {}
  for (const r of resumos || []) { const k = String(r.dsPlanoOrcamentario || 'Outros').trim(); planos[k] = r2((planos[k] || 0) + numAps(r.vlEfetivoRepasse)) }
  const ruins = uma ? [] : pagamentos
    .filter((x) => /SUFICIENTE|REGULAR/.test(String(x.dsClassificacaoQualidadeEsfEap)) || /SUFICIENTE|REGULAR/.test(String(x.dsClassificacaoVinculoEsfEap)))
    .map((x) => ({ nome: String(x.noMunicipio || x.coMunicipioIbge), qualidade: notaDe(x.dsClassificacaoQualidadeEsfEap), vinculo: notaDe(x.dsClassificacaoVinculoEsfEap) }))
  return {
    parcela: `${parcela.slice(0, 4)}-${parcela.slice(4)}`, cidades: pagamentos.length,
    qualidade: uma ? notaDe(uma.dsClassificacaoQualidadeEsfEap) : null, vinculo: uma ? notaDe(uma.dsClassificacaoVinculoEsfEap) : null,
    equidade: uma ? notaDe(uma.dsFaixaIndiceEquidadeEsfEap) : null,
    notas_qualidade: contarNotas(pagamentos, 'dsClassificacaoQualidadeEsfEap'), notas_vinculo: contarNotas(pagamentos, 'dsClassificacaoVinculoEsfEap'),
    esf: { pagas: soma('qtEsfTotalPgto'), a100: soma('qtEsf100pcPgto'), a75: soma('qtEsf75pcPgto'), a50: soma('qtEsf50pcPgto'), a25: soma('qtEsf25pcPgto'),
      fixo: soma('vlFixoEsf'), vinculo: soma('vlVinculoEsf'), qualidade: soma('vlQualidadeEsf'), total: soma('vlTotalEsf') },
    eap: { pagas: soma('qtEapTotalPgto'), qualidade: soma('vlQualidadeEap'), total: soma('vlTotalEap') },
    emulti: { pagas: soma('qtEmultiPagas'), nota: uma ? notaDe(uma.dsClassificacaoQualidadeEmulti) : null, qualidade: soma('vlPagamentoEmultiQualidade'), total: soma('vlTotalEmulti') },
    bucal: { nota: uma ? notaDe(uma.dsClassificacaoQualidadeEsb40h) : null, qualidade: r2(soma('vlPagamentoEsb40hQualidade') + soma('vlPagamentoEsbChDifQualidade')) },
    repasse: r2(Object.values(planos).reduce((a, b) => a + b, 0)), descontos: r2(-(resumos || []).reduce((s, x) => s + numAps(x.vlDesconto), 0)),
    planos: Object.entries(planos).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([nome, valor]) => ({ nome, valor })),
    abaixo_de_bom: ruins,
  }
}
async function coletarNotaAps(lugar) {
  const anos = (await apsGet('/data/anos')).map(Number).filter(Boolean).sort((a, b) => b - a)
  const coUf = String(lugar.codigo).slice(0, 2)
  const onde = lugar.tipo === 'municipio' ? `unidadeGeografica=MUNICIPIO&coUf=${coUf}&coMunicipio=${String(lugar.codigo).slice(0, 6)}` : `unidadeGeografica=MUNICIPIO&coUf=${coUf}`
  for (const ano of anos.slice(0, 2)) {
    const parcelas = (await apsGet(`/data/parcelas?ano=${ano}`)).filter((p) => /^\d{6}$/.test(p)).sort().reverse()
    for (const p of parcelas.slice(0, 3)) {
      let d = null
      try { d = await apsGet(`/financiamento/pagamento?${onde}&nuParcelaInicio=${p}&nuParcelaFim=${p}&tipoRelatorio=COMPLETO`) } catch { continue }
      const pag = (d && d.pagamentos) || []
      if (pag.length) return resumirNotaAps(pag, d.resumosPlanosOrcamentarios, p)
    }
  }
  throw new Error('O relatório de pagamento da APS não trouxe parcela recente')
}

/* 7. Dinheiro federal da saúde (item 8): o formulário de recursos do SUS no TABNET parou em 1999 (sondado em 11/12).
 * O dinheiro federal por área vem do thread de recursos federais ("Transferências da União", área saúde) e o gasto
 * da própria prefeitura ou do governo com saúde já vem do Siconfi. Por unidade, o valor pago pelo SUS em cada
 * hospital vem do SIH (coletarHospitais). */

/** Fontes novas, no formato de functions/coleta.js. Ligadas na coleta só depois do conserto (branch dados-publicos-conserto). */
const FONTES_RAIOX = [
  { id: 'rx_hospitais', nome: 'Hospitais e UPAs, unidade por unidade', intervaloDias: 7, coletar: coletarHospitais },
  { id: 'rx_estrutura', nome: 'Estrutura: leitos, UTI, aparelhos, unidades e profissionais', intervaloDias: 7, coletar: coletarEstrutura },
  { id: 'rx_producao', nome: 'Produção por profissional, alto custo e remédios', intervaloDias: 7, coletar: coletarProducao },
  { id: 'rx_evitaveis', nome: 'Internações evitáveis', intervaloDias: 7, coletar: coletarEvitaveis },
  { id: 'rx_vida', nome: 'Mulheres e crianças', intervaloDias: 30, coletar: coletarVida },
  { id: 'rx_doencas', nome: 'Outras doenças', intervaloDias: 7, coletar: coletarDoencas },
  { id: 'rx_cancer', nome: 'Câncer: tempo até o tratamento', intervaloDias: 30, coletar: coletarCancer },
  { id: 'rx_aps', nome: 'Atenção primária: cobertura, equipes, agentes e nota do Ministério', intervaloDias: 30, versao: '2026-12-23 história mensal', coletar: coletarAps },
  { id: 'rx_planos', nome: 'Planos de saúde e quem depende só do SUS', intervaloDias: 30, coletar: coletarPlanos },
]

module.exports = { APS_URL: APS, coberturaAps, coberturaAcs, maesAdolescentes, faixaIdade, FONTES_RAIOX, coletarHospitais, coletarEstrutura, coletarProducao, coletarEvitaveis, coletarVida, coletarDoencas, coletarCancer, coletarPlanos, coletarAps, coletarNotaAps, resumirNotaAps, obitosAids, NOTAS, faixaTempo, CATEGORIAS, EVITAVEIS, partes }
