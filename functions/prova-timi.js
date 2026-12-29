/* A prova do Timi com o Gemini junto (dono 29/12 10h44): as frases do treino passam pelas regras e, o que elas não entendem, vai ao Gemini, como no app.
 * Mostra o que a pessoa receberia; quem dá a nota é a rodada de treino. Pessoas e cartões inventados, sem tocar no banco e sem publicar nada.
 * Também mostra o que ele aprenderia a pedir (src/lib/agente/jeitoNovo.ts). Frase que começa com "!" vai direto ao Gemini: é como as regras
 * estavam antes da correção. Só à mão, pelo workflow "Testar o Timi com a Meta", opção prova: usa GEMINI_CHAVE, uns centavos por prova. */
const Module = require('module')
const banco = new Map()
const ref = (p) => ({ get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }), set: async (v) => { banco.set(p, v) }, child: (c) => ref(`${p}/${c}`), transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) } })
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined }, 'adm-zip': function AdmZip() {}, yauzl: {}, '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) { return Object.prototype.hasOwnProperty.call(falsos, pedido) ? falsos[pedido] : carregar.call(this, pedido, ...resto) }
delete process.env.MUSE_CHAVE
banco.set('instituicoes/exemplo/orgaos/o1/membros/eu', { ativo: true, tipo: 'secretario' })

;(async () => {
  const { entender, apoio, jeitoNovo, timi, paginasDoTimi, sobreQuem } = await import('../scripts/agente-carregar.mjs'), { base, AGORA } = await import('../scripts/testar-agente.mjs')
  // o dia da prova é o dos cartões inventados
  const De = Date, passou = De.now(); global.Date = class extends De { constructor(...a) { super(...(a.length ? a : [AGORA + De.now() - passou])) } static now() { return AGORA + De.now() - passou } }
  const { comLimite } = require('./ia'), { comandoVoz } = require('./comandoVoz')
  const vida = timi.contextoTimi(base.vida, '', AGORA); if (!/pediu mais prazo.*motivo: chuva/.test(JSON.stringify(vida))) throw new Error('o motivo do pedido de prazo não chega ao apoio'); vida.dados = Object.entries(paginasDoTimi.PAGINAS_DO_TIMI).map(([k, x]) => `${k} (${x.diz})`).join('; ')
  const pessoas = base.possiveis.map((m) => ({ id: m.id, nome: m.nome, cargo: m.tipo === 'setor' ? 'Servidor(a) do setor' : m.tipo, setor: m.setor_nome, secretaria: m.org_nome, usuario: m.usuario }))
  const frases = require('node:fs').readFileSync(__dirname + '/prova-timi.txt', 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const mostra = (r) => (r.formato === 'resposta' ? `resposta${r.procurar ? ` PROCURAR ${r.procurar}` : ''}: ${r.resposta}` : `${r.acao || r.formato} titulo=${r.titulo} pessoas=${r.pessoas} itens=${r.itens ?? ''} prazo=${r.prazo ? new De(r.prazo - 3 * 36e5).toISOString().slice(0, 16) : ''} nivel=${r.nivel ?? ''} valor=${r.valor ?? ''} texto=${r.descricao}${r.pergunta ? ` PERGUNTA ${r.pergunta}` : ''}`).replace(/\s+/g, ' ').slice(0, 420)
  const uma = async (linha, k) => {
    const direto = linha.startsWith('!'), f = linha.replace(/^!/, ''), c = { ...base }, r = direto ? null : entender(f, c)
    if (r && !apoio.passaAVez(r, f, '')) return `PROVA ${k} REGRAS | ${f} | ${mostra(r.j)}`
    const g = await comandoVoz({ u: { uid: 'eu' }, inst: 'exemplo', org: 'o1', comLimite, corpo: { pessoas, texto: f, timi: vida, agente: true } }).catch((e) => ({ formato: 'erro', erro: e.message }))
    if (g.formato === 'erro') { const x = entender(f, { ...c, sozinho: true }) ?? sobreQuem(f, c); return `PROVA ${k} ERRO ${g.erro} | ${f} | ${x ? mostra(x.j) : 'não entendi'}` }
    const j = g.formato === 'resposta' ? null : jeitoNovo.jeitoDe(f, g, c)
    return `PROVA ${k} GEMINI | ${f} | ${mostra(g)}${j ? ` || APRENDE ${j.faz}: ${j.de}` : ''}`
  }
  for (let k = 0; k < frases.length; k += 5) for (const l of await Promise.all(frases.slice(k, k + 5).map((f, n) => uma(f, k + n + 1)))) console.log(l)
  const mes = [...banco.entries()].find(([k]) => /consumo_ia\/meses\/[\d-]+$/.test(k))?.[1]; console.log(`PROVA gasto R$ ${mes?.reais ?? 0} em ${mes?.chamadas ?? 0} chamadas`)
  process.exit(0)
})().catch((e) => { console.log(`::error title=Prova do Timi::${e.message}`); process.exit(1) })
