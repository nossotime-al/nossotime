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
 * Como cabe no tempo e no gasto: vai fonte por fonte (o arquivo grande é baixado uma vez e serve a todas as cidades,
 * lote.js), em filas; do município há mais tempo sem dado para o mais novo; para no prazo e continua na noite seguinte.
 * Fonte com 8 falhas seguidas descansa até a próxima noite. Falhou: fica o último dado bom. NÃO gera alerta nem aviso.
 */
const coleta = require('./coleta')

const DIA = 864e5
/** Sem número por município na fonte, ou de um lugar só: o Governo continua vendo o do estado. */
const SEM_CIDADE = ['pente_fino', 'comparacao', 'dengue_bairros', 'sesau_samu_violencia', 'saude_bairros', 'bairros_estrutura', 'bairros_populacao', 'sipia_conselho_tutelar', 'sinase_adolescentes',
  'boletins_sesau', 'despesa_estado', 'programas_abertos', 'energia_aneel', 'conab_agro', 'anuario_fbsp', 'ips_brasil', 'tempo_abertura', 'vigitel', 'farmacia_popular', 'sancoes_cgu', 'aeroporto',
  'desemprego_pnad', 'seca_monitor', 'lei_seca', 'balneabilidade', 'ivs_idhm', 'seguranca_alimentar', 'chuva_defesa_civil']
/** De quantos em quantos dias refaz. Sem linha aqui: 30 dias (a maioria destas fontes muda uma vez por mês ou por ano). */
const DIAS = { pni: 1, cauc: 7, sinan: 7, srag: 15, emendas: 15, obras_federais: 15, transferencias_federais: 15, repasses_estado: 15,
  sisvan: 90, sim: 60, sinasc: 60, siscan: 60, homicidios: 90, transito_obitos: 90, rx_evitaveis: 90, rx_vida: 90, rx_doencas: 90, rx_cancer: 90,
  censo_favelas: 180, censo_saneamento: 180, censo_precarios: 180, alfabetizacao: 90, ibge_perfil: 90, munic_estrutura: 90, educacao_inep: 60, educacao_aprendizagem: 60, enem_escolas: 90, empresas_cempre: 90 }
/** O que o chefe mais pergunta entra primeiro; o resto segue a ordem da coleta. */
const PRIMEIRO = ['sisvan', 'sinan', 'cauc', 'ibge_perfil', 'siconfi', 'sinasc', 'sim', 'sih', 'cnes', 'leitos', 'educacao_inep', 'cadunico', 'seguranca_sinesp', 'emprego_caged', 'emendas', 'transferencias_federais', 'beneficios_federais', 'convenios_federais', 'alfabetizacao']
/** Baixam arquivo sem estar entre as PESADAS: também rodam em processo separado, para o arquivo servir a todas as cidades. */
const COM_ARQUIVO = ['vaar', 'previdencia_isp', 'patrimonio_iphan', 'transparencia_pntp']
const MAX_FALHAS = 8

const dias = (id) => DIAS[id] || 30
/** Este município precisa desta fonte agora? a = andamento dela, dep = andamento da fonte de que ela depende. */
function precisa(f, a, agora, dep) {
  if (!a || !a.em) return true
  if (a.erro) return agora - a.em >= (f.id === 'pni' ? 0.5 : 3) * DIA
  if (f.versao && a.versao !== f.versao) return true
  if (dep && dep.ok > (a.ok || 0)) return true
  return agora - (a.ok || 0) >= (a.parcial ? 1 : dias(f.id)) * DIA
}
/** Quem nunca teve vem primeiro; depois, quem tentou há mais tempo (o que falha não trava a fila). */
const naVez = (f, cidades, feito, agora, dep = {}) => cidades.filter((c) => precisa(f, feito[c.codigo], agora, dep[c.codigo]))
  .sort((a, b) => ((feito[a.codigo] || {}).em || 0) - ((feito[b.codigo] || {}).em || 0))
const comCidade = (fontes) => fontes.filter((f) => !SEM_CIDADE.includes(f.id))
  .sort((a, b) => ((PRIMEIRO.indexOf(a.id) + 1) || 99) - ((PRIMEIRO.indexOf(b.id) + 1) || 99))

/**
 * lugar = o estado; inst = o cliente estadual (de onde vêm os meses do PNI e a base do CNPJ já lidos).
 * coletar(f, cidade, ctx) é trocado nos testes.
 */
async function coletarMunicipios({ db, lugar, inst, grupo, cidades, fontes = coleta.FONTES, ate = Infinity, log = console.log, coletar, gravarLeituras = require('./leitura').gravarLeituras, pni = require('./pni') }) {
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
      await marca({ em: Date.now(), ok: Date.now(), ...(f.versao ? { versao: f.versao } : {}), ...(dado.parcial || dado.tentar_amanha || (f.id === 'sisvan' && !dado.anterior) ? { parcial: true } : {}) })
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
  async function aFonte(f, { mais, fatia = Infinity } = {}) {
    const t0 = Date.now(), vez = naVez(f, cidades, andamento[f.id] || {}, t0, andamento[coleta.DEPOIS[f.id]])
    if (!vez.length) return
    let ok = 0, falhas = 0, seguidas = 0, parou = ''
    try {
      // o SISVAN é um arquivo só de 4,6 GB: as cidades pedem juntas e ele é lido uma vez (só no domingo, e antes das outras)
      if (f.id === 'sisvan') {
        for (const r of await Promise.all(vez.map((c) => uma(f, c)))) { if (r) ok++; else falhas++ }
      } else for (const c of vez) {
        if (falta() <= 0) { parou = ' · parou no prazo'; break }
        if (Date.now() - t0 > fatia) { parou = ' · continua na próxima noite'; break }
        if (await uma(f, c, mais)) { ok++; seguidas = 0 } else { falhas++; if (++seguidas >= MAX_FALHAS) { parou = ` · ${MAX_FALHAS} falhas seguidas: descansa até a próxima noite`; break } }
      }
    } finally { if (isolada(f)) coleta.fecharFilho(f.id) }
    log(`municípios ${f.id}: ${ok} de ${vez.length} coletados${falhas ? `, ${falhas} falharam (${fonteAgora[f.id]})` : ''} em ${Math.round((Date.now() - t0) / 1000)}s${parou}`)
  }
  /** Vacinação: separa os meses do arquivo do estado e monta a cobertura de cada cidade. */
  async function vacinacao(f) {
    const salvos = (await ler(`${baseEstado}/pni_meses`)) || {}, mesesDoEstado = Object.keys(salvos).filter((k) => salvos[k] && salvos[k].versao === pni.VERSAO_LEITURA).sort()
    if (!mesesDoEstado.length) { log('municípios pni: o estado ainda não tem mês lido'); return }
    const montar = () => aFonte(f, { mais: { lugar: { mesesDoEstado } } })
    const r = await pni.separarMeses(lugar, { mesesFeitos: salvos, ate, log, gravarCidades: coleta.gravadorPniCidades(lugar, db),
      gravarMes: (k, m) => db().ref(`${baseEstado}/pni_meses/${k}`).set({ ...m, vacinas: coleta.vacinasEmLista(m.vacinas) }) })
    if (r.feitos) for (const c of cidades) if (andamento.pni && andamento.pni[c.codigo]) andamento.pni[c.codigo].em = 0 // mês novo: monta todas de novo
    log(`municípios pni: ${r.feitos} mês(es) separados agora, faltam ${r.faltam}`)
    await montar()
  }

  const domingo = new Date(Date.now() - 3 * 3600e3).getUTCDay() === 0 || process.env.SISVAN_HOJE === '1'
  const cnpjLido = Boolean(await ler(`${baseEstado}/empresas_cnpj/cache/chave`)) // sem a leitura do estado, a cidade baixaria os 5 GB
  const lista = comCidade(fontes).filter((f) => (f.id !== 'sisvan' || domingo) && (f.id !== 'empresas_cnpj' || cnpjLido)), umaDaFila = (fila) => async () => { for (let f; falta() > 0 && (f = fila.shift());) await (f.id === 'pni' ? vacinacao(f) : aFonte(f, await opcoes(f))).catch((x) => log(`municípios ${f.id}: ERRO ${x && x.message}`)) }
  const opcoes = async (f) => ({
    fatia: isolada(f) ? 40 * 60e3 : 20 * 60e3,
    // a base do CNPJ (5 GB) já foi lida para o estado inteiro: a cidade só tira o pedaço dela
    ...(f.id === 'empresas_cnpj' ? { mais: { antigo: { cache: await ler(`${baseEstado}/empresas_cnpj/cache`) } } } : {}),
  })
  const vac = lista.filter((f) => f.id === 'pni'), tabnet = lista.filter((f) => coleta.FILAS[f.id] === 'tabnet'), pesadas = lista.filter((f) => isolada(f) && !vac.includes(f) && !tabnet.includes(f))
  const leves = lista.filter((f) => !vac.includes(f) && !tabnet.includes(f) && !pesadas.includes(f))
  await Promise.all([vac, tabnet, pesadas, leves, leves, leves].map((fila) => umaDaFila(fila)()))
  await db().ref(`${refAnd}_resumo`).set({ em: Date.now(), ...total, fontes: lista.length, municipios: cidades.length }).catch(() => undefined)
  return total
}

/** Todos os estados que têm cliente ativo (de demonstração e de teste não entram). */
async function rodarMunicipios({ db, ate, fontes, log = console.log }) {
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
    const t = await coletarMunicipios({ db, ...e, cidades, ate, log, ...(fontes ? { fontes } : {}) })
    log(`Municípios de ${e.lugar.nome}: ${t.ok} coletas certas, ${t.falhou} falharam, ${Math.round(t.bytes / 1e6)} MB gravados`)
  }
  return estados.size
}

module.exports = { coletarMunicipios, rodarMunicipios, precisa, naVez, comCidade, SEM_CIDADE, DIAS, PRIMEIRO, COM_ARQUIVO }
