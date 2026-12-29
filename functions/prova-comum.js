/* O Timi de prova: as mesmas regras e o mesmo apoio do app, com pessoas e cartões inventados (scripts/testar-agente.mjs), sem tocar no banco.
 * Usado por prova-timi.js (as frases escritas à mão) e por timi-treino-robo.js (o treino de todo dia). */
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


module.exports = async function preparar() {
  const { entender, apoio, jeitoNovo, timi, paginasDoTimi, sobreQuem } = await import('../scripts/agente-carregar.mjs'), { base, AGORA } = await import('../scripts/testar-agente.mjs')
  // o dia da prova é o dos cartões inventados
  const De = Date, passou = De.now(); global.Date = class extends De { constructor(...a) { super(...(a.length ? a : [AGORA + De.now() - passou])) } static now() { return AGORA + De.now() - passou } }
  const { comLimite } = require('./ia'), { comandoVoz } = require('./comandoVoz')
  const vida = timi.contextoTimi(base.vida, '', AGORA)
  if (!/pediu mais prazo.*motivo: chuva/.test(JSON.stringify(vida))) throw new Error('o motivo do pedido de prazo não chega ao apoio')
  vida.dados = Object.entries(paginasDoTimi.PAGINAS_DO_TIMI).map(([k, x]) => `${k} (${x.diz})`).join('; ')
  const pessoas = base.possiveis.map((m) => ({ id: m.id, nome: m.nome, cargo: m.tipo === 'setor' ? 'Servidor(a) do setor' : m.tipo, setor: m.setor_nome, secretaria: m.org_nome, usuario: m.usuario }))
  /** O que a pessoa receberia por esta frase, e quem respondeu. "direto": sem passar pelas regras. */
  async function responder(f, direto = false) {
    const c = { ...base }, r = direto ? null : entender(f, c)
    if (r && !apoio.passaAVez(r, f, '')) return { quem: 'REGRAS', j: r.j }
    const g = await comandoVoz({ u: { uid: 'eu' }, inst: 'exemplo', org: 'o1', comLimite, corpo: { pessoas, texto: f, timi: vida, agente: true } }).catch((e) => ({ formato: 'erro', erro: e.message }))
    if (g.formato === 'erro') return { quem: 'ERRO', erro: g.erro, j: (entender(f, { ...c, sozinho: true }) ?? sobreQuem(f, c))?.j ?? null }
    return { quem: 'GEMINI', j: g, aprende: g.formato === 'resposta' ? null : jeitoNovo.jeitoDe(f, g, c) }
  }
  const hora = (ms) => new De(ms - 3 * 36e5).toISOString().slice(0, 16)
  const mostra = (r) => (!r ? 'não entendi' : r.formato === 'resposta' ? `resposta${r.procurar ? ` PROCURAR ${r.procurar}` : ''}: ${r.resposta}` : `${r.acao || r.formato} titulo=${r.titulo} pessoas=${r.pessoas} itens=${r.itens ?? ''} prazo=${r.prazo ? hora(r.prazo) : ''} nivel=${r.nivel ?? ''} valor=${r.valor ?? ''} texto=${r.descricao}${r.pergunta ? ` PERGUNTA ${r.pergunta}` : ''}`).replace(/\s+/g, ' ').slice(0, 420)
  const linha = (k, f, x) => `PROVA ${k} ${x.quem}${x.erro ? ` ${x.erro}` : ''} | ${f} | ${mostra(x.j)}${x.aprende ? ` || APRENDE ${x.aprende.faz}: ${x.aprende.de}` : ''}`
  const gasto = () => { const m = [...banco.entries()].find(([k]) => /consumo_ia\/meses\/[\d-]+$/.test(k))?.[1]; return `PROVA gasto R$ ${m?.reais ?? 0} em ${m?.chamadas ?? 0} chamadas` }
  const emLotes = async (l, faz, n = 5) => { const r = []; for (let k = 0; k < l.length; k += n) r.push(...await Promise.all(l.slice(k, k + n).map((x, i) => faz(x, k + i)))); return r }
  return { responder, linha, gasto, emLotes, comLimite, hora, AGORA, relogio: De }
}
