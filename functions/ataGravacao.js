/*
 * Ata por gravação (dono 25/12: "a ata aceita um áudio gravado num gravador, tipo Plaud ou Soundcore?"). A reunião inteira chega
 * como arquivo, grande demais para ir no pedido: o aparelho guarda na pasta da própria pessoa no Storage, aqui o arquivo passa em
 * pedaços para o Gemini e é apagado dos dois lugares assim que a ata sai. Só o dono da pasta lê e apaga (regra do Storage):
 * este código usa o acesso da própria pessoa, sem permissão a mais.
 */
const crypto = require('node:crypto')
const BUCKET = process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app'
const STORAGE = process.env.STORAGE_REST || 'https://firebasestorage.googleapis.com'
const GOOGLE = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com'
const MAX_MB = 300, PEDACO = 8 * 1024 * 1024, UM_DIA = 864e5, PRAZO = 8 * 6e4
// o tipo vem do nome do arquivo: cada aparelho dá um tipo diferente para o mesmo M4A
const TIPOS = { mp3: 'audio/mpeg', m4a: 'audio/m4a', mp4: 'audio/m4a', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' }
const erro = (m, codigo) => Object.assign(new Error(m), { codigo })
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

/** Só o nome do arquivo vem do aparelho; a pasta é sempre a da pessoa que entrou. */
function lerNome(nome) {
  const m = /^(\d{13})-[\w-]{1,60}\.([a-z0-9]{2,4})$/.exec(String(nome || ''))
  if (!m || !Object.hasOwn(TIPOS, m[2])) throw erro('Este arquivo não é uma gravação que o Nosso Time entende. Envie em MP3, M4A ou WAV.', 400)
  return { em: Number(m[1]), mime: TIPOS[m[2]] }
}
const pastaDe = (inst, org, uid) => `nossotime/${inst}/${org}/gravacoes/${uid}`
const naPasta = (token) => {
  const h = { Authorization: `Firebase ${token}` }, raiz = `${STORAGE}/v0/b/${BUCKET}/o`
  return {
    abrir: (c) => fetch(`${raiz}/${encodeURIComponent(c)}?alt=media`, { headers: h }),
    apagar: (c) => fetch(`${raiz}/${encodeURIComponent(c)}`, { method: 'DELETE', headers: h }).catch(() => undefined),
    listar: async (p) => { const r = await fetch(`${raiz}?prefix=${encodeURIComponent(p + '/')}&delimiter=/`, { headers: h }); return r.ok ? ((await r.json()).items || []).map((x) => x.name) : [] },
  }
}

/** Passa o arquivo para o Gemini em pedaços de 8 MB, sem guardar a reunião inteira na memória. */
async function mandarAoGemini(resp, mime) {
  const chave = process.env.GEMINI_CHAVE, tamanho = Number(resp.headers.get('content-length'))
  if (!chave) throw erro('A análise ainda não está disponível. Tente mais tarde.', 503)
  if (!(tamanho > 0) || tamanho > MAX_MB * 1024 * 1024) throw erro(`A gravação passa de ${MAX_MB} MB. Envie em MP3, que fica bem menor.`, 400)
  const falhou = async (r, onde) => { console.error('ata gravação', onde, r.status, (await r.text().catch(() => '')).slice(0, 300)); return erro('Não foi possível ouvir a gravação agora. Tente de novo em instantes.', 502) }
  const ini = await fetch(`${GOOGLE}/upload/v1beta/files`, { method: 'POST', body: JSON.stringify({ file: { display_name: 'reuniao' } }), headers: {
    'Content-Type': 'application/json', 'x-goog-api-key': chave, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
    'X-Goog-Upload-Header-Content-Length': String(tamanho), 'X-Goog-Upload-Header-Content-Type': mime } })
  const url = ini.headers.get('x-goog-upload-url')
  if (!ini.ok || !url) throw await falhou(ini, 'início')
  let guardado = [], n = 0, posicao = 0, fim = null
  const mandar = async (b, ultimo) => {
    const r = await fetch(url, { method: 'POST', body: b, headers: { 'X-Goog-Upload-Offset': String(posicao), 'X-Goog-Upload-Command': ultimo ? 'upload, finalize' : 'upload' } })
    if (!r.ok) throw await falhou(r, 'envio')
    posicao += b.length
    if (ultimo) fim = (await r.json()).file
  }
  for await (const p of resp.body) {
    guardado.push(p); n += p.length
    while (n > PEDACO) { const t = Buffer.concat(guardado); await mandar(t.subarray(0, PEDACO), false); guardado = [t.subarray(PEDACO)]; n -= PEDACO }
  }
  if (posicao + n !== tamanho) throw erro('A gravação chegou incompleta. Envie de novo.', 502)
  await mandar(Buffer.concat(guardado), true)
  const ver = { headers: { 'x-goog-api-key': chave } }, apagar = () => fetch(`${GOOGLE}/v1beta/${fim.name}`, { ...ver, method: 'DELETE' }).catch(() => undefined)
  for (let k = 0; fim.state === 'PROCESSING' && k < 60; k++) { await espera(2000); const r = await fetch(`${GOOGLE}/v1beta/${fim.name}`, ver); if (r.ok) fim = await r.json() }
  if (fim.state && fim.state !== 'ACTIVE') { await apagar(); throw erro('Não consegui ouvir esta gravação. Envie em MP3, M4A ou WAV.', 400) }
  return { parte: { file_data: { mime_type: mime, file_uri: fim.uri } }, apagar }
}

/**
 * Ouve a gravação e escreve a ata uma vez só. Se a internet do celular cair no meio, o aparelho pede de novo o mesmo arquivo e
 * recebe a ata que já saiu (guardada por um dia num lugar que só o servidor lê), sem ouvir nem pagar outra vez.
 */
async function ataDaGravacao({ inst, org, uid, reuniao, nome, token, db, escrever }) {
  const { mime } = lerNome(nome), pasta = pastaDe(inst, org, uid), caminho = `${pasta}/${nome}`, disco = naPasta(token)
  if (!token) throw erro('Entre de novo no app.', 401)
  const prontas = db.ref(`instituicoes_extensoes/${inst}/atas_prontas/${uid}`)
  const meu = prontas.child(crypto.createHash('sha256').update(`${org}/${reuniao}/${nome}`).digest('hex').slice(0, 40))
  for (const fim = Date.now() + PRAZO; ;) {
    const minha = `${Date.now()}-${Math.random()}`
    const t = await meu.transaction((v) => (v && (v.ata || Date.now() - v.em < PRAZO + 6e4) ? undefined : { em: Date.now(), vez: minha }))
    const v = t.snapshot.val()
    if (v?.ata) return JSON.parse(v.ata)
    if (t.committed) break
    if (Date.now() > fim) throw erro('A gravação está demorando mais que o normal. Tente de novo em alguns minutos.', 504)
    await espera(3000)
  }
  try {
    const resp = await disco.abrir(caminho)
    if (!resp.ok) throw erro('A gravação não chegou. Envie de novo.', 404)
    const g = await mandarAoGemini(resp, mime)
    let ata
    try { ata = await escrever(g.parte) } finally { await g.apagar() }
    await meu.set({ em: Date.now(), ata: JSON.stringify(ata) })
    // a gravação não fica guardada; a que sobrou de um envio interrompido sai depois de um dia
    await disco.apagar(caminho)
    const velhas = await disco.listar(pasta).catch(() => [])
    await Promise.all(velhas.filter((c) => Date.now() - Number(c.split('/').pop().slice(0, 13)) > UM_DIA).map(disco.apagar))
    const antigas = Object.entries((await prontas.get()).val() || {}).filter(([, x]) => Date.now() - x.em > UM_DIA)
    if (antigas.length) await prontas.update(Object.fromEntries(antigas.map(([k]) => [k, null])))
    return ata
  } catch (e) { const v = (await meu.get().catch(() => null))?.val(); if (!v?.ata) await meu.remove().catch(() => undefined); throw e }
}

/** O celular desiste de um pedido mudo em 1 minuto: um espaço a cada 10 segundos mantém a conversa aberta. O erro vai no corpo. */
async function respostaDemorada(res, fazer) {
  res.status(200).type('application/json'); res.write(' ')
  const t = setInterval(() => res.write(' '), 10000)
  try { res.end(JSON.stringify(await fazer())) }
  catch (e) { if (!e.codigo) console.error('ata gravação', e); res.end(JSON.stringify({ erro: e.codigo ? e.message : 'Não foi possível escrever a ata agora. Tente de novo em instantes.' })) }
  finally { clearInterval(t) }
}
module.exports = { ataDaGravacao, respostaDemorada, lerNome, mandarAoGemini, pastaDe }
