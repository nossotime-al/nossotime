/*
 * Conferência automática da coleta (dono 12/12): "essas coisas tem gerar sozinho viu, não tem que ter comando nem aqui e
 * nem no Claude, vocês não tem que acionar não, tem que trabalhar só".
 * Roda sozinha no fim de cada coleta diária (coleta-rodar.js: São Paulo às 6h e a reserva do GitHub). Para cada cliente
 * de verdade (o cliente de teste do robô fica de fora) confere:
 *  1. se cada fonte entrou. 15/12 (dono): a que falhou fica com o último dado bom e tenta de novo na próxima coleta;
 *     o dono só é avisado quando a mesma fonte falha 3 coletas seguidas (e depois a cada 7, se continuar caída),
 *     com o nome da fonte, desde quando, a hora da última tentativa, o motivo e a data do último dado bom;
 *  2. se os convênios federais são do próprio cliente (prefeitura ou governo, não ONG, universidade ou outra cidade);
 *  3. se quem recebeu as transferências da União parece mesmo ser o cliente;
 *  4. se os avisos que saíram nesta coleta trazem os detalhes certos (onde, quem recebe, para quê, valor, datas);
 *  5. compras e contratos do PNCP (sugestão 24): só órgãos do próprio cliente (esfera certa) e todo contrato de um órgão dele.
 *  6. educação e merenda (sugestão 25): percentual da lei entre 0 e 100% e merenda menor que todo o dinheiro da Educação.
 *  7. emprego formal (sugestão 26): contratados, desligados e saldo que fecham, e setores que não passam do total do mês.
 *  8. segurança pública (sugestão 27): nada negativo, mortes violentas = soma das quatro partes, e as cidades não passam do estado.
 *  9. CAUC (item 1 da varredura, 16/12): todos os requisitos lidos, a conta de pendências fecha e a pesquisa não está velha.
 * Só manda aviso ao dono (WhatsApp do Nosso Time + celular, como os vigias de erros) quando acha algum problema.
 * Não grava nada no banco e não muda nenhuma tela. O registro (público no GitHub) só mostra contagens.
 */
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const ehDoEstado = (n) => /\bestado\b|estadual|governo do|secretaria de estado/.test(sem(n))
const ehDoMunicipio = (n) => /\bmunicipio\b|prefeitura|\bmunicipal\b/.test(sem(n))
const reais = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const curto = (t, n = 90) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }

/** 15/12 (dono): avisa na 3ª coleta seguida com falha; se continuar caída, lembra a cada 7 coletas (10ª, 17ª...). */
const avisarAgora = (n) => n === 3 || (n > 3 && (n - 3) % 7 === 0)
const quando = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const diaDe = (t) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })

/** Cliente de teste (robô de telas e afins): não é cliente de verdade, não entra na conferência. */
const ehTeste = (grupo) => grupo.length > 0 && grupo.every((c) => c.teste_robo || /(^|-)teste(-|$)/.test(String(c.id || '')))

/** O nome do cliente aparece no começo do lugar? "Maceió (AL)" para a prefeitura de Maceió. */
const mesmoLugar = (onde, lugar) => !onde || sem(onde).startsWith(sem(lugar.nome))

/** É do próprio cliente? Prefeitura: município, prefeitura, secretaria ou fundo municipal, ou o nome da cidade.
 *  Governo: estado, governo, secretaria de estado. */
function doCliente(nome, lugar) {
  if (!nome) return false
  if (lugar.tipo === 'estado') return ehDoEstado(nome) && !ehDoMunicipio(nome)
  // a Câmara e órgão do Estado (ex.: FAPEAL) não são a prefeitura (dono 14/12)
  if (/\bcamara\b/.test(sem(nome)) || ehDoEstado(nome)) return false
  const c = sem(lugar.nome)
  return ehDoMunicipio(nome) || sem(nome) === c || (/\bsecretaria\b/.test(sem(nome)) && sem(nome).endsWith(' ' + c))
}

/** O que um aviso precisa trazer, por tipo. */
const PEDE = {
  convenio: [['numero', 'o número'], ['onde', 'onde'], ['convenente', 'quem recebe'], ['objeto', 'para quê'], ['valor_total', 'o valor'], ['fim', 'a data de fim']],
  prazo_convenio: [['numero', 'o número'], ['onde', 'onde'], ['convenente', 'quem recebe'], ['objeto', 'para quê'], ['valor_total', 'o valor'], ['fim', 'a data de fim']],
  transferencia: [['para', 'para quem'], ['origem', 'de onde veio'], ['valor', 'o valor']],
  emenda: [['origem', 'quem indicou'], ['destino', 'para onde'], ['valor', 'o valor pago'], ['area_nome', 'a área']],
  emenda_pix: [['origem', 'quem indicou'], ['para', 'quem recebeu'], ['objeto', 'para quê'], ['valor', 'o valor pago'], ['area_nome', 'a área']],
}

/**
 * Confere um cliente. Não lê o banco: recebe tudo pronto (fácil de testar).
 * @param {object} p  { nome, resumo: {ok, falhou}, lugar: {tipo, nome, uf}, dados: {fonteId: dado}, avisos: [alerta], fontes: [{id, nome}] }
 * @returns {string[]} problemas, em português simples, já com o nome do cliente
 */
function conferirCliente({ nome, resumo, lugar, dados = {}, avisos = [], fontes = [] }) {
  const out = []
  const nomeFonte = (id) => (fontes.find((f) => f.id === id) || {}).nome || id
  const falhas = resumo.falhou || []
  const seguidas = resumo.seguidas || {}
  const lugarFalhou = falhas.find((f) => /^lugar:/.test(f))
  if (lugarFalhou) {
    const s = seguidas.lugar
    return s && !avisarAgora(s.n) ? [] : [`${nome}: não achei a cidade ou o estado do cliente no IBGE${s && s.n > 1 ? ` (${s.n} coletas seguidas, desde ${quando(s.desde)})` : ''}, então nenhuma fonte foi atualizada`]
  }

  // 1. fontes que não entraram (só avisa na 3ª coleta seguida com falha)
  for (const f of falhas) {
    const [id, ...resto] = f.split(': ')
    const motivo = curto(resto.join(': '), 90)
    if (/^alertas /.test(id)) { out.push(`${nome}: os avisos de ${nomeFonte(id.replace(/^alertas /, ''))} não saíram (${motivo})`); continue }
    const s = seguidas[id]
    if (s && !avisarAgora(s.n)) continue
    if (s) out.push(`${nome}, ${nomeFonte(id)}: falhou ${s.n} coletas seguidas (desde ${quando(s.desde)}; última tentativa ${quando(s.agora || Date.now())}). Motivo: ${motivo}. ${s.ultimo_bom ? `O quadro continua com o dado de ${diaDe(s.ultimo_bom)}` : 'Ainda não há dado bom desta fonte'}`)
    else out.push(`${nome}, ${nomeFonte(id)}: não atualizou e ficou o último dado (${motivo})`)
  }
  if (!lugar) return out

  // 2. convênios: só os do próprio cliente
  const conv = dados.convenios_federais
  if (conv && !conv.erro) {
    const vistos = new Set()
    for (const c of [...(conv.lista || []), ...(conv.terminando || [])]) {
      if (!c || vistos.has(c.numero)) continue
      vistos.add(c.numero)
      const outraCidade = lugar.tipo === 'estado' ? !!c.cidade : !mesmoLugar(c.onde, lugar)
      if (!doCliente(c.convenente, lugar) || outraCidade) out.push(`${nome}, Convênios federais: o convênio ${c.numero || 'sem número'} é de ${curto(c.convenente || 'quem recebe não veio', 60)}${c.onde ? ` (${c.onde})` : ''}, que não parece ser o cliente`)
    }
  }

  // 3. transferências: quem recebeu parece ser o cliente?
  const tr = dados.transferencias_federais
  if (tr && !tr.erro && Array.isArray(tr.favorecidos)) {
    const estranhos = tr.favorecidos.filter((f) => f && f.nome && f.nome !== 'Sem nome no Portal' && !doCliente(f.nome, lugar))
    if (estranhos.length) {
      const lista = estranhos.slice(0, 3).map((f) => `${curto(f.nome, 50)} (${reais(f.valor)})`).join('; ')
      out.push(`${nome}, Transferências da União: entrou dinheiro para quem não parece ser o cliente: ${lista}${estranhos.length > 3 ? ` e mais ${estranhos.length - 3}` : ''}`)
    }
  }

  // 5. compras e contratos (PNCP): órgão de outra esfera, ou contrato de quem não está na lista do cliente
  const cc = dados.compras_pncp
  if (cc && !cc.erro && Array.isArray(cc.cnpjs)) {
    const esfera = lugar.tipo === 'estado' ? 'E' : 'M'
    const outros = cc.cnpjs.filter((o) => o && o.esfera && o.esfera !== esfera)
    if (outros.length) out.push(`${nome}, Compras e contratos: entrou órgão que não é ${lugar.tipo === 'estado' ? 'do Governo' : 'da Prefeitura'}: ${outros.slice(0, 3).map((o) => curto(o.nome || o.cnpj, 50)).join('; ')}`)
    const dele = new Set(cc.cnpjs.map((o) => String((o && o.cnpj) || '')))
    const soltos = []
    for (const s of Object.values(cc.secretarias || {})) for (const c of (s && s.contratos) || []) if (c && !dele.has(String(c.id || '').slice(0, 14))) soltos.push(c)
    if (soltos.length) out.push(`${nome}, Compras e contratos: ${soltos.length} contrato(s) de órgão fora da lista do cliente (ex.: ${curto(soltos[0].objeto || soltos[0].id, 60)})`)
  }

  // 6. educação e merenda (sugestão 25): percentual da lei fora de 0 a 100, ou merenda maior que todo o dinheiro da Educação
  const eg = dados.educacao_gasto
  if (eg && eg.educacao) {
    const linhas = [eg.educacao.atual, ...(eg.educacao.anos || [])].filter(Boolean)
    const fora = linhas.flatMap((l) => ['mde', 'fundeb'].filter((k) => l[k] && !(l[k].aplicado >= 0 && l[k].aplicado <= 100)).map((k) => `${k === 'mde' ? 'educação' : 'Fundeb'} de ${l.ano}`))
    if (fora.length) out.push(`${nome}, Educação e merenda: percentual da lei fora de 0 a 100% (${fora.slice(0, 3).join('; ')}); o formato do Tesouro pode ter mudado`)
  }
  const edu = dados.transferencias_federais && dados.transferencias_federais.ministerios && dados.transferencias_federais.ministerios.educacao
  if (eg && eg.merenda && edu && Number(eg.merenda.total) > Number(edu.total || 0) * 1.01 + 1) {
    out.push(`${nome}, Educação e merenda: a merenda (${reais(eg.merenda.total)}) passou de todo o dinheiro da União para a Educação (${reais(edu.total)}); a leitura do PNAE pode estar errada`)
  }

  // 7. emprego formal (sugestão 26): contratados ou desligados negativos, saldo que não fecha, setores somando mais que o mês
  const ec = dados.emprego_caged
  if (ec && Array.isArray(ec.meses)) {
    const ruins = ec.meses.filter((m) => m && (m.adm < 0 || m.des < 0 || m.saldo !== m.adm - m.des
      || Object.values(m.setores || {}).reduce((t, x) => t + ((x && x.adm) || 0), 0) > m.adm))
    if (ruins.length) out.push(`${nome}, Emprego formal: números que não fecham em ${ruins.slice(0, 3).map((m) => m.comp).join(', ')}; a leitura do Novo Caged pode estar errada`)
  }

  // 8. segurança pública (sugestão 27): número negativo ou fora do tamanho, mortes violentas que não fecham com as partes,
  // ou cidades somando mais que o estado inteiro
  const sg = dados.seguranca_sinesp
  if (sg && Array.isArray(sg.meses) && sg.ind) {
    const nm = sg.meses.length
    const tortos = Object.entries(sg.ind).filter(([, a]) => !Array.isArray(a) || a.length !== nm || a.some((v) => !(v >= 0))).map(([id]) => id)
    const partes = ['homicidio', 'feminicidio', 'latrocinio', 'lesao']
    const naoFecha = tortos.length ? [] : sg.meses.filter((m, k) => Math.abs(((sg.ind.cvli || [])[k] || 0) - partes.reduce((t, p) => t + ((sg.ind[p] || [])[k] || 0), 0)) > 0.5)
    const cidades = (sg.cidades || []).reduce((t, c) => t + ((c && c.cvli && c.cvli[0]) || 0), 0)
    const doEstado = sg.resumo && sg.resumo.ind && sg.resumo.ind.cvli ? sg.resumo.ind.cvli[0] : null
    if (tortos.length) out.push(`${nome}, Segurança pública: números negativos ou fora do tamanho em ${tortos.slice(0, 3).join(', ')}; a leitura do Sinesp pode estar errada`)
    if (naoFecha.length) out.push(`${nome}, Segurança pública: mortes violentas não fecham com homicídios, feminicídios, latrocínios e lesões em ${naoFecha.slice(0, 3).join(', ')}`)
    if (doEstado != null && cidades > doEstado + 0.5) out.push(`${nome}, Segurança pública: as cidades somam ${cidades} mortes violentas, mais que o estado inteiro (${doEstado})`)
  }

  // 9. CAUC (item 1 da varredura, 16/12): poucos requisitos = leitura errada; pendências que não batem com os itens;
  // pesquisa do Tesouro com mais de 10 dias = o arquivo parou de ser atualizado
  const ca = dados.cauc
  if (ca && Array.isArray(ca.itens)) {
    const pend = ca.itens.filter((i) => i && (i.situacao === 'pendente' || i.situacao === 'vencido')).length
    if (ca.itens.length < 20) out.push(`${nome}, CAUC: só ${ca.itens.length} requisitos lidos; a planilha do Tesouro pode ter mudado`)
    if (pend !== ca.pendentes) out.push(`${nome}, CAUC: o total de pendências (${ca.pendentes}) não bate com os itens (${pend})`)
    if (ca.data_pesquisa && Date.now() - Date.parse(ca.data_pesquisa + 'T12:00:00Z') > 10 * 864e5) out.push(`${nome}, CAUC: a planilha do Tesouro é de ${ca.data_pesquisa.split('-').reverse().join('/')}, mais de 10 dias atrás`)
  }

  // 10. obras federais (item 2 da varredura, 16/12): a soma por situação fecha com o total e nenhum % fora de 0 a 100
  const ob = dados.obras_federais
  if (ob && ob.total && ob.total.por_situacao) {
    const soma = Object.values(ob.total.por_situacao).reduce((t, x) => t + ((x && x.quantas) || 0), 0)
    if (soma !== ob.total.quantas) out.push(`${nome}, Obras federais: as situações somam ${soma} obras e o total diz ${ob.total.quantas}`)
    if ((ob.obras || []).some((o) => o && o.percentual != null && !(o.percentual >= 0 && o.percentual <= 100))) out.push(`${nome}, Obras federais: % feito fora de 0 a 100; a leitura do Obrasgov pode estar errada`)
  }

  // 12. mortes violentas por bairro (item 4, 16/12): os bairros não passam do total da cidade e o mês não passa do ano
  const cv = dados.cvli_bairros
  for (const c of (cv && Array.isArray(cv.bairros_cidades) ? cv.bairros_cidades : [])) {
    const soma = (c.bairros || []).reduce((t, b) => t + ((b && b.ano) || 0), 0)
    if (c.total && soma > c.total.ano) out.push(`${nome}, Mortes por bairro: os bairros de ${c.nome} somam ${soma} e a cidade tem ${c.total.ano} no ano`)
    if ((c.bairros || []).some((b) => b && b.mes > b.ano)) out.push(`${nome}, Mortes por bairro: algum bairro de ${c.nome} tem mais mortes no mês que no ano; a leitura do boletim pode estar errada`)
  }

  // 11. emendas PIX (item 3 da varredura, 16/12): o resumo fecha com a lista e nenhum plano pagou mais do que vale
  const px = dados.emendas_pix
  if (px && Array.isArray(px.planos) && px.resumo) {
    if (px.resumo.quantos !== px.planos.length) out.push(`${nome}, Emendas PIX: o resumo diz ${px.resumo.quantos} planos e a lista tem ${px.planos.length}`)
    const caro = px.planos.find((p) => p && p.valor > 0 && p.pago > p.valor * 1.01)
    if (caro) out.push(`${nome}, Emendas PIX: o plano ${caro.codigo} aparece com pago maior que o valor; a leitura do Transferegov pode estar errada`)
  }

  // 13. aprendizagem (item 5 da varredura, 16/12): % entre 0 e 100 e nota do SAEB na escala do INEP (0 a 500)
  const ap = dados.educacao_aprendizagem
  if (ap) {
    const a = ap.alfabetizacao
    if (a && !a.erro && [a.alfabetizados, a.meta].some((v) => v != null && !(v >= 0 && v <= 100))) out.push(`${nome}, Criança Alfabetizada: percentual fora de 0 a 100; a planilha do INEP pode ter mudado`)
    const s = ap.saeb
    if (s && s.notas && Object.values(s.notas).some((v) => !(v > 0 && v < 500))) out.push(`${nome}, SAEB: nota fora da escala (0 a 500); a planilha do INEP pode ter mudado`)
  }

  // 14. contas de fim de mandato (item 6 da varredura, 16/12): a conta do caixa fecha e a nota CAPAG é uma nota válida
  const cm = dados.contas_mandato
  if (cm) {
    const x = cm.caixa
    if (x && !x.erro && Math.abs((x.caixa_bruto - x.obrigacoes) - x.caixa_liquido_antes) > Math.max(1000, Math.abs(x.caixa_bruto) * 0.01)) out.push(`${nome}, Contas de fim de mandato: caixa bruto menos obrigações não bate com o caixa líquido; a leitura do Anexo 5 pode estar errada`)
    const c = cm.capag
    if (c && !c.erro && !/^(A\+?|B\+?|C|D|n\.d\.)$/.test(c.nota)) out.push(`${nome}, CAPAG: nota "${c.nota}" não é uma nota do Tesouro; a planilha pode ter mudado`)
  }

  // 15. chuva e defesa civil (item 7 da varredura, 16/12): aviso do INMET sem data ou com fim antes do começo = leitura errada
  const ch = dados.chuva_defesa_civil
  if (ch && ch.inmet && Array.isArray(ch.inmet.avisos)) {
    if (ch.inmet.avisos.some((a) => a && a.inicio && a.fim && a.fim < a.inicio)) out.push(`${nome}, Chuva: aviso do INMET com fim antes do começo; o formato do INMET pode ter mudado`)
  }

  // 4. avisos desta coleta: detalhes certos e só do cliente
  for (const a of avisos) {
    const pede = PEDE[a.tipo]
    if (!pede) continue
    const faltam = pede.filter(([campo]) => a[campo] == null || a[campo] === '' || a[campo] === 0).map(([, rotulo]) => rotulo)
    const qual = curto(a.titulo || a.tipo, 60)
    if (faltam.length) out.push(`${nome}: o aviso "${qual}" saiu sem ${faltam.join(', ')}`)
    if ((a.tipo === 'convenio' || a.tipo === 'prazo_convenio') && a.convenente && !doCliente(a.convenente, lugar)) out.push(`${nome}: o aviso "${qual}" é de ${curto(a.convenente, 60)}, que não parece ser o cliente`)
  }
  return out
}

/** Junta os problemas num aviso só: título e detalhes (sem quebra de linha, a Meta não aceita). */
function montarAviso(problemas) {
  if (!problemas.length) return null
  const n = problemas.length
  const titulo = `Conferência da coleta de hoje: ${n} problema${n > 1 ? 's' : ''}`
  let detalhes = ''
  let usados = 0
  for (const p of problemas) {
    const mais = `${usados ? ' · ' : ''}${usados + 1}) ${p}.`
    if ((detalhes + mais).length > 820) break
    detalhes += mais
    usados++
  }
  if (usados < n) detalhes += ` · E mais ${n - usados}. Detalhes no Painel, página de cada fonte.`
  return { titulo, detalhes }
}

/**
 * Roda a conferência depois da coleta: lê do banco o que a coleta acabou de gravar e avisa o dono se achar problema.
 * @param {object} p { db, resultados (o que rodada() devolveu), desde (hora do começo da coleta), FONTES, instituicaoDe, avisar, log,
 *   extras: problemas já achados antes, como "a coleta de São Paulo não rodou" }
 */
async function conferirColeta({ db, resultados, desde, FONTES, instituicaoDe, avisar, log = console.log, extras = [] }) {
  const clientes = Object.values((await db().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo)
  const grupos = {}
  for (const c of clientes) (grupos[instituicaoDe(c)] ||= []).push(c)
  const problemas = [...extras]
  let conferidos = 0
  for (const r of resultados) {
    const grupo = grupos[r.inst] || []
    if (ehTeste(grupo)) continue
    conferidos++
    const nome = (grupo.find((c) => c.nome) || {}).nome || r.inst
    const base = `instituicoes_extensoes/${r.inst}`
    const lugar = (await db().ref(`${base}/indicadores/lugar`).get()).val()
    const dados = {}
    for (const id of ['convenios_federais', 'transferencias_federais', 'compras_pncp', 'educacao_gasto', 'emprego_caged', 'seguranca_sinesp', 'cauc', 'obras_federais', 'emendas_pix', 'cvli_bairros', 'educacao_aprendizagem', 'contas_mandato', 'chuva_defesa_civil']) dados[id] = (await db().ref(`${base}/indicadores/${id}`).get()).val()
    const avisos = Object.values((await db().ref(`${base}/alertas_recursos`).get()).val() || {}).filter((a) => a && a.criado_em >= desde)
    problemas.push(...conferirCliente({ nome, resumo: r, lugar: lugar && !lugar.erro ? lugar : null, dados, avisos, fontes: FONTES }))
  }
  log(`Conferência: ${conferidos} cliente(s) conferido(s), ${problemas.length} problema(s).`)
  // 15/12 (dono): o vigia de hora em hora mostra esta lista no registro dele, que o Claude lê às 8h30 e resume no chat
  await db().ref('coleta_status/ultima_conferencia').set({ em: Date.now(), problemas: problemas.map((p) => String(p).slice(0, 400)) }).catch(() => undefined)
  const aviso = montarAviso(problemas)
  if (aviso) await avisar(aviso.titulo, aviso.detalhes, 'conferencia-coleta')
  return problemas
}

module.exports = { conferirColeta, conferirCliente, montarAviso, ehTeste, doCliente, avisarAgora }
