// Trava da ata falada (dono 25/12): quem pode usar e o que a tela recebe. Uso: node functions/testar-ata-voz.js
const assert = require('assert')
const { lerAta, lerPauta, podeAta } = require('./ataVoz')
const r = { criador: 'chefe', ata_de: { id: 'jose' } }, m = { ativo: true }
assert(podeAta(r, m, 'jose') && podeAta(r, m, 'chefe') && podeAta(r, { ativo: true, adm: true }, 'x'), 'escolhido, quem chamou e ADM')
assert(!podeAta(r, m, 'outro') && !podeAta(r, { ativo: false }, 'jose') && !podeAta(null, m, 'jose'), 'mais ninguém')
const agora = Date.UTC(2026, 11, 27, 15), ps = [{ id: 'p1', nome: 'Paula' }]
const a = lerAta('```json\n' + JSON.stringify({ transcricao: 'x', resumo: ' Foi bom. ', decisoes: [{ texto: 'Publicar a licitação', quem: 'p1', prazo: '2027-01-15' }, { texto: 'Visitar', quem: 'inventado', quem_dito: 'Marcos', prazo: '2026-01-01' }, { texto: '' }] }) + '\n```', ps, agora)
assert.deepStrictEqual(a.decisoes[0], { t: 'Publicar a licitação', quem: 'p1', quem_nome: 'Paula', prazo: Date.parse('2027-01-15T18:00:00-03:00') })
assert.deepStrictEqual(a.decisoes[1], { t: 'Visitar', quem_nome: 'Marcos' }, 'pessoa inventada e prazo passado saem')
assert(a.decisoes.length === 2 && a.resumo === 'Foi bom.')
assert.throws(() => lerAta('oi', ps), /fora do formato/)
// Pauta falada (dono 27/12): completa o assunto que já existe, soma o novo e não inventa número de assunto
assert.deepStrictEqual(lerPauta(JSON.stringify({ assuntos: [{ n: 2, titulo: 'Escala', decidir: 'Decidir se continua', conduz: 'Ana' }, { n: 2, titulo: 'Outra' }, { n: 9, titulo: 'Bairros' }, { n: 0, titulo: '  ' }, { n: 1 }] }), 3), { assuntos: [{ t: 'Escala', ponto: 'Decidir se continua', quem: 'Ana', n: 2 }, { t: 'Outra' }, { t: 'Bairros' }] })
assert.throws(() => lerPauta('oi', 1), /fora do formato/)
console.log('ata falada: ok')

// Ata por gravação (dono 25/12): o arquivo passa em pedaços, a ata sai uma vez só e a gravação é apagada dos dois lugares
const http = require('node:http')
;(async () => {
  const arquivo = Buffer.alloc(20 * 1024 * 1024 + 123, 7), feito = { pedacos: [], apagou: [], ouviu: 0 }
  let velha = 'nossotime/i/org1/gravacoes/jose/1700000000000-gravacao.mp3', cortar = 0
  const s = http.createServer(async (q, r) => {
    const corpo = []; for await (const c of q) corpo.push(c)
    const b = Buffer.concat(corpo), url = decodeURIComponent(q.url)
    if (url.startsWith('/v0/')) {
      if (q.headers.authorization !== 'Firebase tok') { r.statusCode = 403; return r.end() }
      if (q.method === 'DELETE') { feito.apagou.push(url.split('/o/')[1]); return r.end() }
      if (url.includes('?prefix=')) return r.end(JSON.stringify({ items: [{ name: velha }] }))
      r.setHeader('Content-Length', arquivo.length); return r.end(arquivo)
    }
    if (url === '/upload/v1beta/files') { r.setHeader('x-goog-upload-url', `http://127.0.0.1:${s.address().port}/sobe`); return r.end('{}') }
    if (url === '/sobe') { feito.pedacos.push([Number(q.headers['x-goog-upload-offset']), b.length, q.headers['x-goog-upload-command']]); return r.end(JSON.stringify({ file: { name: 'files/x', uri: 'uri-x', state: 'ACTIVE' } })) }
    if (q.method === 'DELETE') feito.apagou.push('gemini')
    r.end('{}')
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  process.env.STORAGE_REST = process.env.GEMINI_BASE = `http://127.0.0.1:${s.address().port}`; process.env.GEMINI_CHAVE = 'teste'
  const { ataDaGravacao, lerNome, respostaDemorada } = require('./ataGravacao')
  const nome = `${Date.now()}-gravacao.mp3`
  assert(lerNome(nome).mime === 'audio/mpeg')
  for (const x of ['../jose/1.mp3', `${Date.now()}-a/b.mp3`, `${Date.now()}-a.exe`, `${Date.now()}-a.constructor`, '']) assert.throws(() => lerNome(x), /MP3/)
  const dados = {}
  const no = (k) => ({ child: (c) => no(`${k}/${c}`), get: async () => ({ val: () => dados[k] ?? null }), set: async (v) => { dados[k] = v }, remove: async () => { delete dados[k] }, update: async () => undefined,
    transaction: async (f) => { const v = f(dados[k] ?? null); if (v !== undefined) dados[k] = v; return { committed: v !== undefined, snapshot: { val: () => dados[k] ?? null } } } })
  const pedir = (o = {}) => ataDaGravacao({ inst: 'i', org: 'org1', uid: 'jose', reuniao: 'r', nome, token: 'tok', db: { ref: no }, escrever: async (p) => { if (cortar) throw Object.assign(new Error('caiu'), { codigo: 502 }); feito.ouviu++; assert.strictEqual(p.file_data.file_uri, 'uri-x'); return { resumo: 'ok' } }, ...o })
  cortar = 1; await assert.rejects(pedir(), /caiu/); assert(!feito.apagou.some((x) => x.endsWith(nome)), 'falhou: a gravação fica para tentar de novo'); cortar = 0
  feito.pedacos = []; feito.apagou = []
  const [a1, a2] = await Promise.all([pedir(), pedir()])
  assert(a1.resumo === 'ok' && a2.resumo === 'ok' && feito.ouviu === 1, 'dois pedidos do mesmo arquivo ouvem uma vez só')
  const oito = 8 * 1024 * 1024
  assert.deepStrictEqual(feito.pedacos, [[0, oito, 'upload'], [oito, oito, 'upload'], [2 * oito, arquivo.length - 2 * oito, 'upload, finalize']])
  assert(feito.apagou.includes('gemini') && feito.apagou.includes(`nossotime/i/org1/gravacoes/jose/${nome}`) && feito.apagou.includes(velha), 'apaga a gravação, a cópia e a que sobrou')
  await assert.rejects(pedir({ nome: `${Date.now()}-outra.mp3`, token: 'x' }), /não chegou/)
  let saiu = ''; const res = { status: () => res, type: () => res, write: (t) => { saiu += t }, end: (t) => { saiu += t } }
  await respostaDemorada(res, async () => { throw Object.assign(new Error('motivo'), { codigo: 400 }) }); assert(JSON.parse(saiu).erro === 'motivo')
  s.close(); console.log('ata por gravação: ok')
})().catch((e) => { console.error(e); process.exit(1) })
