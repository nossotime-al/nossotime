/*
 * Tira a chave dos links antigos dos anexos (dono 27/12: "Publicar e corrigir").
 * Até hoje cada foto, PDF e áudio de nossotime/ e orgaos/ tinha um link com chave que abria para qualquer pessoa.
 * Depois que os três apps e a função anexoSeguro estão no ar, este passo apaga essa chave de cada arquivo: o link
 * antigo para de abrir fora do app, e no app tudo continua aparecendo (o app pede o arquivo ao servidor, que confere).
 * Não apaga nenhum arquivo e não lê nada do banco. A foto do perfil e a logo do cliente ficam como estão.
 * Só mostra números no registro (nenhum nome de arquivo).
 * Uso (GitHub Actions, "Publicar regras e funções" > anexo-fechar): MODO=contar só conta; MODO=fechar tira as chaves.
 */
const admin = require('firebase-admin')

const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(conta), storageBucket: process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app' })
const fechar = process.env.MODO === 'fechar'

async function pasta(prefixo) {
  const b = admin.storage().bucket()
  let pagina = { prefix: prefixo, autoPaginate: false, maxResults: 500 }, total = 0, comChave = 0, fechados = 0, erros = 0
  while (pagina) {
    const [arqs, prox] = await b.getFiles(pagina)
    total += arqs.length
    const alvo = arqs.filter((a) => a.metadata?.metadata?.firebaseStorageDownloadTokens)
    comChave += alvo.length
    if (fechar) {
      for (let i = 0; i < alvo.length; i += 20) {
        const r = await Promise.allSettled(alvo.slice(i, i + 20).map((a) => a.setMetadata({ metadata: { firebaseStorageDownloadTokens: null } })))
        fechados += r.filter((x) => x.status === 'fulfilled').length; erros += r.filter((x) => x.status === 'rejected').length
      }
    }
    pagina = prox && prox.pageToken ? { ...pagina, pageToken: prox.pageToken } : null
  }
  console.log(`${prefixo}: ${total} arquivos, ${comChave} com link aberto${fechar ? `, ${fechados} fechados, ${erros} com erro` : ''}`)
  return erros
}

;(async () => {
  let erros = 0
  for (const p of ['nossotime/', 'orgaos/']) erros += await pasta(p)
  if (erros) { console.error(`${erros} arquivo(s) não fecharam. Rode de novo.`); process.exit(1) }
  console.log(fechar ? 'Links antigos fechados.' : 'Só contei. Para fechar, rode com MODO=fechar.')
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
