/*
 * Robô dos municípios (dono 28/12: "Se tem dados da vacinação em Maceió tem que ter dos outros 101 municípios também...
 * e assim para o resto de todos os dados" / "Se o perfil é gov ele ver todo o estado e não só a capital").
 *
 * Para cada estado que tem cliente (governo ou secretaria de estado), coleta as MESMAS fontes da coleta de sempre
 * (functions/coleta.js) para cada município dele e grava em:
 *   instituicoes_extensoes/uf-27/municipios/lista                          { código: nome }
 *   instituicoes_extensoes/uf-27/municipios/{código}/indicadores/{fonte}   o dado, no mesmo formato do cliente
 *   instituicoes_extensoes/uf-27/municipios/{código}/indicadores_leitura   a leitura pronta (functions/leitura.js)
 *   instituicoes_extensoes/uf-27/municipios_andamento/{fonte}/{código}     quando tentou, quando deu certo, erro
 * Um lugar só por estado: dois clientes do mesmo estado usam a mesma coleta. Quem lê: src/telas/gestaoTimi.ts.
 *
 * SEM GASTO NOVO (dono 28/12: "Não quero com esses custos não... rodar com aquela outra coleta de São Paulo... uma vez por semana,
 * 2 vezes por semana, todo dia não"): não tem horário nem máquina próprios. Vai de carona na coleta das 6h, às quartas e
 * domingos, enquanto ela roda, e PARA quando ela termina (municipios-carona.js). O que faltou continua na próxima carona.
 * Cada dado é refeito no ritmo em que a fonte publica (DIAS). A coleta das 6h tem sempre a preferência (esperarVez).
 *
 * Vai fonte por fonte (o arquivo é baixado uma vez e serve a todas as cidades, lote.js), do município há mais tempo sem
 * dado para o mais novo. Fonte com 8 falhas seguidas descansa até a próxima. Falhou: fica o último dado bom. NÃO gera alerta.
 */
const coleta = require('./coleta')

const DIA = 864e5
/** Sem número por município na fonte, ou de um lugar só: o Governo continua vendo o do estado. */
const SEM_CIDADE = ['pente_fino', 'comparacao', 'dengue_bairros', 'sesau_samu_violencia', 'saude_bairros', 'bairros_estrutura', 'bairros_populacao', 'sipia_conselho_tutelar', 'sinase_adolescentes',
  'boletins_sesau', 'despesa_estado', 'programas_abertos', 'energia_aneel', 'conab_agro', 'anuario_fbsp', 'ips_brasil', 'tempo_abertura', 'vigitel', 'farmacia_popular', 'sancoes_cgu', 'aeroporto',
  'desemprego_pnad', 'seca_monitor', 'lei_seca', 'balneabilidade', 'ivs_idhm', 'seguranca_alimentar', 'chuva_defesa_civil']
/** Arquivo grande demais para caber na carona (4,6 GB e mais de 1 GB): baixar de novo só para as cidades seria gasto novo. */
const GRANDES_DEMAIS = ['sisvan', 'disque100']
/** De quantos em quantos dias refaz, no ritmo em que a fonte publica. Sem linha aqui: 30 dias (publicação mensal). */
const SEMANAL = ['cauc', 'sinan', 'srag', 'queimadas'], QUINZENAL = ['convenios_federais', 'propostas_convenio', 'emendas', 'emendas_pix', 'obras_federais', 'compras_pncp', 'repasses_estado', 'fundo_a_fundo'],
  BIMESTRAL = ['siconfi', 'contas_mandato', 'siope_indicadores', 'educacao_gasto', 'arrecadacao_propria', 'divida_ativa', 'impostos_comparados'],
  ANUAL = ['sim', 'sinasc', 'homicidios', 'transito_obitos', 'rx_evitaveis', 'rx_vida', 'rx_doencas', 'rx_cancer', 'alfabetizacao', 'ibge_perfil', 'censo_favelas', 'censo_saneamento', 'censo_precarios', 'munic_estrutura',
    'educacao_inep', 'educacao_aprendizagem', 'enem_escolas', 'trabalho_docente', 'vaar', 'empresas_cempre', 'producao_agro', 'sinisa_residuos', 'sinisa_agua_esgoto', 'ifgf', 'idsc', 'mapbiomas', 'indice_icms', 'previdencia_isp',
    'servidores_vinculo', 'guarda_municipal', 'agricultura_familiar', 'patrimonio_iphan', 'transparencia_pntp', 'risco_geologico']
// o anual é conferido de 3 em 3 meses, porque o mês em que sai muda de um ano para o outro
const DIAS = Object.fromEntries([[SEMANAL, 7], [QUINZENAL, 15], [BIMESTRAL, 60], [ANUAL, 90]].flatMap(([l, n]) => l.map((f) => [f, n])))
/** O que o chefe mais pergunta entra primeiro; o resto segue a ordem da coleta. */
const PRIMEIRO = ['sinan', 'cauc', 'ibge_perfil', 'siconfi', 'sinasc', 'sim', 'sih', 'cnes', 'leitos', 'educacao_inep', 'cadunico', 'seguranca_sinesp', 'emprego_caged', 'emendas', 'transferencias_federais', 'beneficios_federais', 'convenios_federais', 'alfabetizacao']
/** Baixam arquivo sem estar entre as PESADAS: também rodam em processo separado, para o arquivo servir a todas as cidades. */
const COM_ARQUIVO = ['vaar', 'previdencia_isp', 'patrimonio_iphan', 'transparencia_pntp']
const MAX_FALHAS = 8

// meio dia de folga: a carona de quarta não pode ficar para domingo por causa de minutos
const dias = (id) => (DIAS[id] || 30) - 0.5
/** Este município precisa desta fonte agora? a = andamento dela, dep = andamento da fonte de que ela depende. */
function precisa(f, a, agora, dep) {
  if (!a || !a.em) return true
  if (a.erro) return agora - a.em >= (f.id === 'pni' ? 0.5 : 2.5) * DIA
  if (f.versao && a.versao !== f.versao) return true
  if (dep && dep.ok > (a.ok || 0)) return true
  return agora - (a.ok || 0) >= (a.parcial ? 1 : dias(f.id)) * DIA
}
/** Quem nunca teve vem primeiro; depois, quem tentou há mais tempo (o que falha não trava a fila). */
const naVez = (f, cidades, feito, agora, dep = {}) => cidades.filter((c) => precisa(f, feito[c.codigo], agora, dep[c.codigo]))
  .sort((a, b) => ((feito[a.codigo] || {}).em || 0) - ((feito[b.codigo] || {}).em || 0))
const comCidade = (fontes) => fontes.filter((f) => !SEM_CIDADE.includes(f.id) && !GRANDES_DEMAIS.includes(f.id))
  .sort((a, b) => ((PRIMEIRO.indexOf(a.id) + 1) || 99) - ((PRIMEIRO.indexOf(b.id) + 1) || 99))

/**
 * lugar = o estado; inst = o cliente estadual (de onde vêm os meses do PNI e a base do CNPJ já lidos).
 * coletar(f, cidade, ctx) é trocado nos testes.
 */
async function coletarMunicipios({ db, lugar, inst, grupo, cidades, fontes = coleta.FONTES, ate = Infinity, log = console.log, coletar, esperarVez = async () => undefined, gravarLeituras = require('./leitura').gravarLeituras, pni = require('./pni') }) {
  const raiz = coleta.baseMunicipios(lugar.codigo), refAnd = `${raiz}_andamento`, baseEstado = `instituicoes_extensoes/${inst}/indicadores`
  const ler = async (c) => (await db().ref(c).get()).val()
  const falta = () => ate - Date.now()
  const andamento = (await ler(refAnd)) || {}, total = { ok: 0, falhou: 0, bytes: 0 }, fonteAgora = {}
  await db().ref(`${raiz}/lista`).set(Object.fromEntries(cidades.map((c) => [c.codigo, c.nome])))
  await db().ref(raiz).update(Object.fromEntries(cidades.map((c) => [`${c.codigo}/indicadores/lugar`, { ...c, achado_em: Date.now() }])))

  const isolada = (f) => coleta.PESADAS.includes(f.id) || COM_ARQUIVO.includes(f.id)
  const pedir = coletar || ((f, c, ctx) => (isolada(f) && process.env.CLOUD_RUN_JOB ? coleta.noFilho(f, c, ctx) : f.coletar(c, ctx)))
  /** Uma fonte em um município. Devolve true se gravou. */
  async function uma(f, c, mais = {}) {
    const base = `${raiz}/${c.codigo}/indicadores`, marca = (x) => { (andamento[f.id] ||= {})[c.codigo] = x; return db().ref(`${refAnd}/${f.id}/${c.codigo}`).set(x) }
    const jaOk = ((andamento[f.id] || {})[c.codigo] || {}).ok || null
    try {
      const min = Math.max(1, Math.min(coleta.LIMITE_MIN[f.id] || coleta.LIMITE_PADRAO, falta() / 60e3 + 2))
      const antigo = mais.antigo || (await ler(`${base}/${f.id}`)), ctx = { grupo, antigo, base, db, limiteMs: min * 60e3 }
      const tarefa = pedir(f, { ...c, ...(mais.lugar || {}) }, ctx)
      const d = await coleta.comLimite(tarefa, min, f.nome).catch((x) => { if (tarefa.parar && /demorou mais de/.test(x.message)) tarefa.parar(); throw x })
      const { valor } = coleta.semNumeroInvalido(d)
      if (f.id === 'empresas_cnpj') delete valor.cache // é o estado inteiro: já está guardado no cliente
      const { lido_em, ...dado } = valor
      const reg = { ...dado, nome: f.nome, local_nome: `${c.nome} (${c.uf})`, local_codigo: c.codigo, ...(f.versao ? { versao_robo: f.versao } : {}), coletado_em: lido_em || Date.now(), tentativa_em: Date.now() }
      await db().ref(`${base}/${f.id}`).set(reg)
      total.bytes += JSON.stringify(reg).length
      const l = await gravarLeituras(`uf-${lugar.codigo}/municipios/${c.codigo}`, { fontes: [f.id], db: db() })
      for (const e of l.falhou || []) log(`${c.nome} leitura ${e}`)
      await marca({ em: Date.now(), ok: Date.now(), ...(f.versao ? { versao: f.versao } : {}), ...(dado.parcial || dado.tentar_amanha ? { parcial: true } : {}) })
      total.ok++
      return true
    } catch (x) {
      const erro = String((x && x.message) || x).slice(0, 200)
      total.falhou++
      await marca({ em: Date.now(), ok: jaOk, erro }).catch(() => undefined)
      fonteAgora[f.id] = erro
      return false
    }
  }
  /** Uma fonte em todos os municípios que precisam, um de cada vez. */
  async function aFonte(f, { mais, dep = andamento[coleta.DEPOIS[f.id]] } = {}) {
    const t0 = Date.now(), vez = naVez(f, cidades, andamento[f.id] || {}, t0, dep)
    if (!vez.length) return
    let ok = 0, falhas = 0, seguidas = 0, parou = ''
    await db().ref(`${refAnd}_vez/${f.id}`).set(t0)
    try {
      for (const c of vez) {
        if (falta() <= 0) { parou = ' · parou no prazo'; break }
        await esperarVez(f, isolada(f))
        if (await uma(f, c, mais)) { ok++; seguidas = 0 } else { falhas++; if (++seguidas >= MAX_FALHAS) { parou = ` · ${MAX_FALHAS} falhas seguidas: descansa até a próxima`; break } }
      }
    } finally { if (isolada(f)) coleta.fecharFilho(f.id) }
    log(`municípios ${f.id}: ${ok} de ${vez.length} coletados${falhas ? `, ${falhas} falharam (${fonteAgora[f.id]})` : ''} em ${Math.round((Date.now() - t0) / 1000)}s${parou}`)
  }
  /** Vacinação: separa os meses do arquivo do estado e monta a cobertura de cada cidade. */
  async function vacinacao(f) {
    const salvos = (await ler(`${baseEstado}/pni_meses`)) || {}, mesesDoEstado = Object.keys(salvos).filter((k) => salvos[k] && salvos[k].versao === pni.VERSAO_LEITURA).sort()
    if (!mesesDoEstado.length) { log('municípios pni: o estado ainda não tem mês lido'); return }
    // cidade montada antes do último mês lido, ou antes dos nascidos novos: monta de novo (não baixa nada)
    const montar = async () => {
      const lido = Math.max(...Object.values((await ler(`${baseEstado}/pni_meses`)) || {}).map((m) => (m && m.lido_em) || 0)), nasc = andamento.sinasc || {}
      await aFonte(f, { mais: { lugar: { mesesDoEstado } }, dep: Object.fromEntries(cidades.map((c) => [c.codigo, { ok: Math.max(lido, (nasc[c.codigo] || {}).ok || 0) }])) })
    }
    const meses = Object.values(salvos).filter((m) => m && m.por_cidade === pni.VERSAO_LEITURA).length
    if (meses) await montar() // primeiro o que já está separado: a carona pode acabar antes do próximo mês
    // um mês por vez, e as cidades já ficam com ele: o que foi lido nunca se perde
    for (let n = 0; n < 12 && falta() > 0; n++) {
      const agora = (await ler(`${baseEstado}/pni_meses`)) || {}
      const r = await pni.separarMeses(lugar, { mesesFeitos: agora, ate, max: 1, log, gravarCidades: coleta.gravadorPniCidades(lugar, db),
        gravarMes: (k, m) => db().ref(`${baseEstado}/pni_meses/${k}`).set({ ...m, vacinas: coleta.vacinasEmLista(m.vacinas) }) })
      if (!r.feitos) { if (!meses && !n) await montar(); break }
      log(`municípios pni: mês separado, faltam ${r.faltam}`)
      await montar()
    }
  }

  const cnpjLido = Boolean(await ler(`${baseEstado}/empresas_cnpj/cache/chave`)) // sem a leitura do estado, a cidade baixaria os 5 GB
  // quem nunca teve a vez primeiro, na ordem do que mais se pergunta; depois, quem teve a vez há mais tempo
  const jaTeve = (await ler(`${refAnd}_vez`)) || {}
  const lista = comCidade(fontes).filter((f) => (f.id !== 'empresas_cnpj' || cnpjLido)).sort((a, b) => (jaTeve[a.id] || 0) - (jaTeve[b.id] || 0)), umaDaFila = (fila) => async () => { for (let f; falta() > 0 && (f = fila.shift());) await (f.id === 'pni' ? vacinacao(f) : aFonte(f, await opcoes(f))).catch((x) => log(`municípios ${f.id}: ERRO ${x && x.message}`)) }
  const opcoes = async (f) => ({
    // a base do CNPJ (5 GB) já foi lida para o estado inteiro: a cidade só tira o pedaço dela
    ...(f.id === 'empresas_cnpj' ? { mais: { antigo: { cache: await ler(`${baseEstado}/empresas_cnpj/cache`) } } } : {}),
  })
  const vac = lista.filter((f) => f.id === 'pni'), tabnet = lista.filter((f) => coleta.FILAS[f.id] === 'tabnet'), pesadas = lista.filter((f) => isolada(f) && !vac.includes(f) && !tabnet.includes(f))
  const leves = lista.filter((f) => !vac.includes(f) && !tabnet.includes(f) && !pesadas.includes(f))
  await Promise.all([vac, tabnet, pesadas, leves, leves, leves, leves, leves].map((fila) => umaDaFila(fila)()))
  await db().ref(`${refAnd}_resumo`).set({ em: Date.now(), ...total, fontes: lista.length, municipios: cidades.length }).catch(() => undefined)
  return total
}

/** Todos os estados que têm cliente ativo (de demonstração e de teste não entram). */
async function rodarMunicipios({ db, ate, fontes, esperarVez, log = console.log }) {
  const clientes = Object.values((await db().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo)
  const grupos = {}, estados = new Map()
  for (const c of clientes) (grupos[coleta.instituicaoDe(c)] ||= []).push(c)
  for (const [inst, grupo] of Object.entries(grupos)) {
    if (/teste/.test(inst)) continue
    const lugar = await coleta.acharLugar(grupo)
    if (lugar.tipo === 'estado' && !estados.has(lugar.codigo)) estados.set(lugar.codigo, { inst, grupo, lugar })
  }
  for (const e of estados.values()) {
    const cidades = await coleta.municipiosDoEstado(e.lugar.codigo)
    log(`Municípios de ${e.lugar.nome}: ${cidades.length}`)
    const t = await coletarMunicipios({ db, ...e, cidades, ate, esperarVez, log, ...(fontes ? { fontes } : {}) })
    log(`Municípios de ${e.lugar.nome}: ${t.ok} coletas certas, ${t.falhou} falharam, ${Math.round(t.bytes / 1e6)} MB gravados`)
  }
  return estados.size
}

module.exports = { coletarMunicipios, rodarMunicipios, precisa, naVez, comCidade, SEM_CIDADE, GRANDES_DEMAIS, DIAS, PRIMEIRO, COM_ARQUIVO }
