/*
 * Pacotão (dono 21/12): coloca no Time em Campo do Governo de Alagoas, para vistoria, os equipamentos de saúde
 * (Secretaria de Estado da Saúde), as escolas estaduais por cidade (Educação) e os equipamentos da Assistência Social.
 * Fontes abertas: CNES do Ministério da Saúde (rede de gestão estadual, órgão público, ativa), Censo Escolar do INEP
 * (dependência estadual, em atividade) e o cadastro de equipamentos do SUAS (MDS). Roda à mão no GitHub Actions.
 * SIMULAR=1: só busca e mostra os números (nada é gravado). Sem SIMULAR: grava só o que ainda não existe (pelo código
 * CNES ou INEP), com origem marcada; nada que já está no cadastro muda.
 */
const admin = require('firebase-admin')
const AdmZip = require('adm-zip')
const conta = process.env.FIREBASE_CONTA
const simular = process.env.SIMULAR !== '0'
const SAUDE = 'sesau', EDUCACAO = 'secretaria-de-estado-da-educacao-alagoas', ASSIST = 'secretaria-de-estado-de-assistencia-soci'
const LUGAR = { tipo: 'estado', codigo: '27', uf: 'AL' }
const LOG = []
const _log = console.log
console.log = (...a) => { LOG.push(a.map(String).join(' ').slice(0, 2000)); _log(...a) }
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s|\/|-|\()([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E|Em)\b/g, (x) => x.toLowerCase()).trim()

async function municipios() {
  // nomes das cidades de AL pelo IBGE (código de 6 números do CNES -> nome)
  const r = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios').catch(() => null)
  const l = r && r.ok ? await r.json() : []
  return new Map(l.map((m) => [String(m.id).slice(0, 6), m.nome]))
}

async function saude(cidades) {
  const d = await require('./cnes').coletarCnes(LUGAR)
  return Object.values(d.unidades).map((u) => ({
    chave: 'cnes:' + u.cnes, name: u.nome, cnes: u.cnes, kind: u.tipo || 'Unidade de saúde', district: cidades.get(String(u.municipio_ibge)) || '',
    address: [u.endereco, u.bairro, cidades.get(String(u.municipio_ibge))].filter(Boolean).join(' · '), fone: u.fone || undefined, origem: 'cnes',
  }))
}

async function escolas() {
  const inep = require('./inep')
  const f = await inep.primeiro((a) => [`${inep.INEP}/dados_abertos/microdados_censo_escolar_${a}.zip`, `${inep.INEP}/dados_abertos/microdados_censo_escolar_${a}_.zip`], [2025, 2024, 2023])
  if (!f) throw new Error('Censo Escolar não baixou')
  const z = new AdmZip(f.buf)
  const e = z.getEntries().filter((x) => /Tabela_Escola_\d{4}(_v\d+)?\.csv$|microdados_ed_basica_\d{4}\.csv$/i.test(x.entryName)).sort((a, b) => b.header.size - a.header.size)[0]
  if (!e) throw new Error('Tabela de escolas não achada no Censo')
  const txt = e.getData().toString('latin1')
  const [cab, ...resto] = txt.split(/\r?\n/)
  const c = cab.split(';').map((x) => x.replace(/"/g, '').trim().toUpperCase())
  const i = (n) => c.indexOf(n)
  console.log('ESCOLAS colunas de endereço', c.filter((x) => /END|LOGR|BAIRRO|CEP|TELEF|DDD|LAT|LON/.test(x)).join(','))
  const out = []
  for (const l of resto) {
    if (!l.includes(';AL;') && !l.includes(';27')) continue
    const v = l.split(';').map((x) => x.replace(/^"|"$/g, ''))
    if (v[i('SG_UF')] !== 'AL' || v[i('TP_DEPENDENCIA')] !== '2' || v[i('TP_SITUACAO_FUNCIONAMENTO')] !== '1') continue
    const cidade = titulo(v[i('NO_MUNICIPIO')])
    out.push({
      chave: 'inep:' + v[i('CO_ENTIDADE')], name: titulo(v[i('NO_ENTIDADE')]), cnes: '', inep: v[i('CO_ENTIDADE')], kind: 'Escola estadual', district: cidade,
      address: [titulo([v[i('DS_ENDERECO')], v[i('NU_ENDERECO')]].filter(Boolean).join(', ')), titulo(v[i('NO_BAIRRO')]), cidade].filter(Boolean).join(' · '),
      fone: v[i('NU_TELEFONE')] ? `(${v[i('NU_DDD')]}) ${v[i('NU_TELEFONE')]}` : undefined, origem: 'lista',
    })
  }
  return { ano: f.ano, lista: out }
}

async function assistencia() {
  // cadastro de equipamentos do SUAS (MDS): só os de esfera estadual em Alagoas
  const urls = [
    'https://aplicacoes.mds.gov.br/sagi/servicos/equipamentos?q=uf:AL&wt=json&rows=5000',
    'https://aplicacoes.mds.gov.br/sagi/servicos/equipamentos?q=sg_uf:AL&wt=json&rows=5000',
  ]
  for (const u of urls) {
    let r
    for (let t = 0; t < 6; t++) { // o servidor do MDS cai às vezes: tenta de novo
      r = await fetch(u, { signal: AbortSignal.timeout(90000) }).catch((x) => ({ ok: false, status: String(x.message) + ' ' + String(x.cause && x.cause.code || '') }))
      if (r.ok) break
      await new Promise((ok) => setTimeout(ok, 15000))
    }
    console.log('SUAS', u, r.status)
    if (!r.ok) continue
    const j = await r.json().catch(() => null)
    const docs = j && j.response && j.response.docs
    if (!docs || !docs.length) continue
    console.log('SUAS campos', Object.keys(docs[0]).join(','))
    console.log('SUAS exemplo', JSON.stringify(docs[0]).slice(0, 600))
    const esferas = {}
    for (const d of docs) { const k = String(d.esfera_s || d.esfera || d.tp_esfera || d.natureza || '?'); esferas[k] = (esferas[k] || 0) + 1 }
    const tipos = {}; for (const d of docs) tipos[d.tipo_equipamento] = (tipos[d.tipo_equipamento] || 0) + 1
    console.log('SUAS tipos', JSON.stringify(tipos), 'total', docs.length)
    console.log('SUAS estaduais pelo nome', JSON.stringify(docs.filter((d) => /ESTAD|SEADES|GOVERNO/i.test(d.nome || '')).map((d) => [d.tipo_equipamento, d.nome, d.cidade]).slice(0, 60)))
    // o cadastro do SUAS não separa a esfera: do Estado são só os que têm o Estado no nome (Secretaria, Fundo, Conselho,
    // Governo) e não são equipamento municipal (CRAS, CREAS, acolhimento, Centro POP e centro-dia são das prefeituras)
    const MUNICIPAL = /^(CRAS|CREAS|CENTRO POP|UNIDADE DE ACOLHIMENTO|CENTRO.?DIA|PREFEITURA|SECRETARIA MUNICIPAL|FUNDO MUNICIPAL|CONSELHO MUNICIPAL)/i
    // aprovado pelo dono (21/12): Secretaria, Fundo e Conselho estaduais e o centro de convivência do Estado
    const ESTADO = (d) => /^(SECRETARIA|FUNDO|CONSELHO) ESTADUAL$/.test(String(d.tipo_equipamento || '')) || (d.tipo_equipamento === 'CENTRO DE CONVIVÊNCIA' && /DO ESTADO/i.test(d.nome || ''))
    return docs.filter((d) => ESTADO(d) && !MUNICIPAL.test(String(d.tipo_equipamento || ''))).map((d) => ({
      chave: 'suas:' + (d.id || d.co_equipamento || d.nome), name: titulo(d.nome || d.no_equipamento || ''), cnes: '', kind: d.tipo_equipamento || d.tipo || 'Equipamento do SUAS',
      district: titulo(d.municipio || d.no_municipio || ''), address: titulo([d.endereco, d.bairro, d.municipio].filter(Boolean).join(' · ')), origem: 'lista',
    }))
  }
  return null
}

async function gravar(db, org, lista) {
  const atuais = (await db.ref(`orgaos/${org}/unidades`).get()).val() || {}
  const ja = Object.values(Array.isArray(atuais) ? atuais.filter(Boolean) : atuais)
  const codigos = new Set(ja.flatMap((u) => [u.cnes && 'cnes:' + String(u.cnes).padStart(7, '0'), u.inep && 'inep:' + u.inep, u.chave].filter(Boolean)))
  let id = ja.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0)
  const mud = {}
  for (const u of lista) {
    if (codigos.has(u.chave)) continue
    id++
    mud[String(id)] = JSON.parse(JSON.stringify({ ...u, id, status: '', criado_em: Date.now(), criado_por: 'pacotao-21-12' }))
  }
  if (Object.keys(mud).length && !simular) await db.ref(`orgaos/${org}/unidades`).update(mud)
  return { ja: ja.length, novas: Object.keys(mud).length }
}

;(async () => {
  if (!conta) { console.log('Falta FIREBASE_CONTA'); process.exit(0) }
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const db = admin.database()
  const cidades = await municipios()
  console.log(simular ? 'SIMULAÇÃO: nada será gravado' : 'GRAVANDO')
  const conta1 = (l) => { const o = {}; for (const u of l) o[u.kind] = (o[u.kind] || 0) + 1; return JSON.stringify(o) }
  try { const s = await saude(cidades); console.log('SAUDE', s.length, conta1(s)); console.log('SAUDE exemplo', JSON.stringify(s.slice(0, 3))); console.log('SAUDE gravar', JSON.stringify(await gravar(db, SAUDE, s))) } catch (x) { console.log('SAUDE erro', x.message) }
  try { const e = await escolas(); const pc = {}; for (const u of e.lista) pc[u.district] = (pc[u.district] || 0) + 1; console.log('ESCOLAS censo', e.ano, e.lista.length, 'cidades', Object.keys(pc).length); console.log('ESCOLAS exemplo', JSON.stringify(e.lista.slice(0, 2))); console.log('ESCOLAS gravar', JSON.stringify(await gravar(db, EDUCACAO, e.lista))) } catch (x) { console.log('ESCOLAS erro', x.message) }
  try { const a = await assistencia(); if (a) { console.log('ASSIST', a.length, conta1(a)); console.log('ASSIST gravar', JSON.stringify(await gravar(db, ASSIST, a))) } else console.log('ASSIST sem fonte') } catch (x) { console.log('ASSIST erro', x.message) }
  require('fs').writeFileSync('/tmp/resultado.txt', LOG.join('\n'))
  process.exit(0)
})().catch((x) => { console.error(x.message || x); process.exit(1) })
