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
const { tabular, linhas, totalDe, limpa, sem } = require('./tabnet')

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
    ['dinheiro_unidade', async () => {
      const { tabela, periodo } = await tabular({ def: `recsus/cnv/rp${u}.def`, lugar, linha: ['Estabelecimento'], meses: 12, conteudos: [['Valor bruto', 'Valor']] })
      const unidades = linhas(tabela).map((l) => ({ cnes: cnesDe(l.codigo), nome: l.nome, valor: l.valores[0] || 0 }))
        .filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)
      return { periodo, total: unidades.reduce((s, x) => s + x.valor, 0), unidades: unidades.slice(0, 150), total_unidades: unidades.length }
    }],
  ])
  const i = r.internacoes
  return { valor: i ? i.unidades.reduce((s, x) => s + x.internacoes, 0) : (r.cirurgias || {}).total || 0, unidade: 'internações em 12 meses',
    fonte: 'DATASUS · TABNET (SIH e repasses do SUS)', local: local(lugar), ...r,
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
        conteudos: [['Quantidade existente', 'Qtde existente', 'Existentes'], ['Quantidade SUS', 'Qtde SUS', 'SUS'], ['Quantidade não SUS', 'Qtde não SUS', 'Nao SUS']] })
      const tipos = linhas(tabela).map((l) => ({ nome: l.nome, existentes: l.valores[0] || 0, sus: l.valores[1] || 0, nao_sus: l.valores[2] || 0 })).filter((x) => x.existentes > 0)
      const t = totalDe(tabela) || [0, 0, 0]
      return { periodo, existentes: t[0], sus: t[1], nao_sus: t[2], tipos }
    }],
    ['uti', async () => {
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/leiutin${u}.def`, lugar, linha: ['Leitos complementares', 'Tipo de leito', 'Especialidade'], meses: ultimoMes,
        conteudos: [['Quantidade existente', 'Qtde existente', 'Existentes'], ['Quantidade SUS', 'Qtde SUS', 'SUS'], ['Quantidade não SUS', 'Qtde não SUS', 'Nao SUS']] })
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
      const { tabela, periodo } = await tabular({ def: `cnes/cnv/prid02${u}.def`, lugar, linha: ['Médicos', 'Medicos', 'Especialidade'], meses: ultimoMes,
        conteudos: [['Total'], ['Atende no SUS', 'SUS']] })
      const esp = linhas(tabela).map((l) => ({ nome: l.nome, total: l.valores[0] || 0, sus: l.valores[1] || 0 })).filter((x) => x.total > 0).sort((a, b) => b.total - a.total)
      const t = totalDe(tabela) || [0, 0]
      return { periodo, total: t[0], sus: t[1], especialidades: esp.slice(0, 40) }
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
      return { periodo, caps: soma(pega(/psicossocial|^030108/)), hemodialise: soma(pega(/dialise|^030501/)), quimioterapia: soma(pega(/quimioterap|^0304(02|03|04|05|06|07|08)/)),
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
      const ls = linhas(tabela, { codigo: false }).map((l) => ({ nome: l.nome.replace(/^\d+(\.\d+)*\s*/, ''), n: l.valores[0] || 0 }))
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
    ['inicio_prenatal', async () => {
      const { tabela, periodo } = await tabular({ def: `sinasc/cnv/nv${u}.def`, lugar, linha: ['Mês gestação inic pré-natal', 'Mes gestacao inic pre-natal', 'Início pré-natal', 'Inicio pre-natal'], anos: 1, conteudos: [['Nascim p/resid.mãe', 'Nascim p/resid.mae', 'Nascimentos']], preferirMunicipio: 'resid' })
      const ls = linhas(tabela)
      const tot = ls.reduce((s, l) => s + (l.valores[0] || 0), 0)
      const cedo = ls.filter((l) => /(^|\D)(1|2|3)(\D|$)|1o trimestre|primeiro/.test(sem(l.nome)) && !/ignorad/.test(sem(l.nome))).reduce((s, l) => s + (l.valores[0] || 0), 0)
      return { periodo, linhas: ls.map((l) => ({ nome: l.nome, n: l.valores[0] || 0 })), pct_ate_3_meses: tot ? r2((cedo / tot) * 100) : null }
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
  ['aids', 'Aids', ['aids/cnv/aids', 'aids/cnv/aidsbr', 'sinannet/cnv/aids', 'sinannet/cnv/aidsbr']],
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
  if (!lista.length) throw new Error(faltou.join(' · '))
  return { valor: lista.length, unidade: 'doenças acompanhadas', fonte: 'DATASUS · TABNET (SINAN)', local: local(lugar), doencas: lista, ...(faltou.length ? { faltou } : {}),
    aviso: 'Casos notificados por ano. O último ano ainda recebe notificações.' }
}

/* ---------- 7. Dinheiro federal da saúde por área (item 8) ---------- */
async function coletarDinheiro(lugar) {
  const u = uf(lugar)
  const def = `recsus/cnv/rs${u}.def`
  const r = await partes([
    ['por_area', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Bloco', 'Grupo de despesa', 'Tipo de despesa', 'Subfunção', 'Ação'], meses: 12, conteudos: [['Valor despendido', 'Valor']] })
      const areas = linhas(tabela).map((l) => ({ nome: l.nome, valor: l.valores[0] || 0 })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)
      return { periodo, total: (totalDe(tabela) || [areas.reduce((s, x) => s + x.valor, 0)])[0], areas }
    }],
    ['por_mes', async () => {
      const { tabela, periodo } = await tabular({ def, lugar, linha: ['Ano/mês', 'Ano/mes', 'Competência', 'Mês'], meses: 13, conteudos: [['Valor despendido', 'Valor']] })
      return { periodo, serie: linhas(tabela).map((l) => ({ mes: require('./tabnet').mesDe(l.nome) || l.nome, valor: l.valores[0] || 0 })).filter((x) => /^\d{4}-\d\d$/.test(x.mes)).sort((a, b) => a.mes.localeCompare(b.mes)) }
    }],
  ])
  return { valor: (r.por_area || {}).total || 0, unidade: 'R$ em 12 meses', fonte: 'DATASUS · TABNET (recursos do SUS)', local: local(lugar), ...r,
    aviso: 'Dinheiro federal do SUS gasto no lugar (produção e transferências), últimos 12 meses publicados.' }
}

/** Fontes novas, no formato de functions/coleta.js. Ligadas na coleta só depois do conserto (branch dados-publicos-conserto). */
const FONTES_RAIOX = [
  { id: 'rx_hospitais', nome: 'Hospitais e UPAs, unidade por unidade', intervaloDias: 7, coletar: coletarHospitais },
  { id: 'rx_estrutura', nome: 'Estrutura: leitos, UTI, aparelhos, unidades e profissionais', intervaloDias: 7, coletar: coletarEstrutura },
  { id: 'rx_producao', nome: 'Produção por profissional, alto custo e remédios', intervaloDias: 7, coletar: coletarProducao },
  { id: 'rx_evitaveis', nome: 'Internações evitáveis', intervaloDias: 7, coletar: coletarEvitaveis },
  { id: 'rx_vida', nome: 'Mulheres e crianças', intervaloDias: 30, coletar: coletarVida },
  { id: 'rx_doencas', nome: 'Outras doenças', intervaloDias: 7, coletar: coletarDoencas },
  { id: 'rx_dinheiro', nome: 'Dinheiro federal da saúde', intervaloDias: 7, coletar: coletarDinheiro },
]

module.exports = { FONTES_RAIOX, coletarHospitais, coletarEstrutura, coletarProducao, coletarEvitaveis, coletarVida, coletarDoencas, coletarDinheiro, CATEGORIAS, EVITAVEIS, partes }
