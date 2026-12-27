/*
 * Anexo só para quem pode ver (dono 27/12: "Publicar e corrigir").
 * Antes, fotos, PDFs e áudios dos três apps abriam por um link com chave: qualquer pessoa com o link abria, até de outro
 * cliente e até sem entrar no app. Agora os arquivos de nossotime/ e orgaos/ não têm mais chave e o Storage só deixa o
 * dono ler direto. Os apps pedem o arquivo a esta função com o crachá da pessoa (ID token), e ela confere antes de entregar:
 *  - nossotime/{inst}/{org}/chats/{par}/…   só as duas pessoas da conversa, e nunca no "Entrar como";
 *  - nossotime/{inst}/{org}/gravacoes/{uid}/… só quem gravou;
 *  - nossotime/{inst}/{org}/…               membro ativo da secretaria do arquivo ou de outra secretaria do mesmo cliente
 *                                            (projeto entre secretarias, gabinete, núcleo), ou vistoriador ligado ao cliente;
 *  - orgaos/{orgao}/…                        pessoa ativa do Time em Campo nesse órgão, ou membro do cliente dono do órgão;
 *  - o dono e a equipe ativa do Time ADM abrem tudo, menos chat e gravação (como nas regras de antes).
 * Função HTTP "anexoSeguro": GET ?p=<caminho no Storage>, crachá no Authorization. Devolve o arquivo; nada é gravado.
 * Trava: functions/testar-anexo.js (pessoa de outro cliente tenta abrir e tem que dar 403).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { ehDono, espelhoValido } = require('./espelho')

const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site', 'https://nossotime.site', 'https://www.nossotime.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site', 'https://timeresolve.site', 'https://www.timeresolve.site']
const ID = /^[\w-]{1,128}$/
const PARTE = /^[^\x00-\x1f\\]{1,200}$/ // cada parte do caminho (sem barra, sem caractere de controle)

/** Caminho limpo (sem "..", sem barra dupla) dividido em partes; null se não for de anexo protegido. */
function partesDe(caminho) {
  if (typeof caminho !== 'string' || caminho.length > 600) return null
  const p = caminho.split('/')
  if (p.some((x) => !x || x === '.' || x === '..' || !PARTE.test(x))) return null
  if (p[0] === 'nossotime' && p.length >= 5 && ID.test(p[1]) && ID.test(p[2]) && ID.test(p[3])) return p
  if (p[0] === 'orgaos' && p.length >= 3 && ID.test(p[1])) return p
  return null
}

/**
 * Quem pode abrir. `ler(caminho)` devolve o valor do banco (ou null). Fica separado para a trava testar sem o Firebase.
 * Devolve true ou false; nunca lança por causa de dado faltando.
 */
async function podeAbrir(u, caminho, ler) {
  const p = partesDe(caminho)
  if (!p || !u || !ID.test(u.uid || '')) return false
  if (u.espelho && !espelhoValido(u)) return false // entrada como outra pessoa vencida
  const uid = u.uid
  const ativo = async (c) => (await ler(c)) === true
  const equipeAdm = ehDono(u) || (!u.espelho && (await ativo(`timeadm_admins/${uid}/ativo`)))
  const membroDoCliente = async (inst, primeiro) => {
    if (primeiro && (await ativo(`instituicoes/${inst}/orgaos/${primeiro}/membros/${uid}/ativo`))) return true
    const onde = await ler(`nossotime_orgaos/${uid}/${inst}`)
    if (onde && typeof onde === 'object') {
      for (const org of Object.keys(onde).slice(0, 40)) {
        if (ID.test(org) && org !== primeiro && (await ativo(`instituicoes/${inst}/orgaos/${org}/membros/${uid}/ativo`))) return true
      }
    }
    // vistoriador do Time em Campo ligado ao cliente (a mesma ligação das regras do banco)
    const vo = await ler(`instituicoes/${inst}/vistoriadores/${uid}/org`)
    return typeof vo === 'string' && ID.test(vo) && (await ativo(`orgaos/${vo}/usuarios/${uid}/ativo`))
  }

  if (p[0] === 'nossotime') {
    const [, inst, org, pasta] = p
    if (pasta === 'chats') return p.length === 6 && !u.espelho && p[4].split('_').includes(uid)
    if (pasta === 'gravacoes') return p.length === 6 && p[4] === uid
    if (equipeAdm) return true
    return membroDoCliente(inst, org)
  }
  // orgaos/{orgao}/… (Time em Campo)
  const orgao = p[1]
  if (equipeAdm) return true
  if (await ativo(`orgaos/${orgao}/usuarios/${uid}/ativo`)) return true
  const inst = (await ler(`orgaos/${orgao}/config/instituicao`)) || 'prefeitura-maceio'
  return typeof inst === 'string' && ID.test(inst) && membroDoCliente(inst, null)
}

functions.http('anexoSeguro', async (req, res) => {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization')
  res.set('Access-Control-Allow-Methods', 'GET')
  res.set('Access-Control-Max-Age', '3600')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'GET') return res.status(405).send('')
  res.set('Cache-Control', 'no-store')
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no app.' })
    const caminho = String(req.query.p || '')
    const db = admin.database()
    const ler = async (c) => (await db.ref(c).get()).val()
    if (!(await podeAbrir(u, caminho, ler))) return res.status(403).json({ erro: 'Você não tem acesso a este arquivo.' })
    const arq = admin.storage().bucket(process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app').file(caminho)
    const [meta] = await arq.getMetadata().catch(() => [null])
    if (!meta) return res.status(404).json({ erro: 'Arquivo não encontrado.' })
    res.set('Content-Type', meta.contentType || 'application/octet-stream')
    if (meta.size) res.set('Content-Length', String(meta.size))
    res.set('Cache-Control', 'private, max-age=600')
    arq.createReadStream().on('error', () => res.end()).pipe(res)
  } catch (e) {
    console.error('anexoSeguro', e.message)
    if (!res.headersSent) res.status(500).json({ erro: 'Não deu agora. Tente de novo em instantes.' })
  }
})

module.exports = { podeAbrir, partesDe }
