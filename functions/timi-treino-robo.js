/* O treino do Timi que roda sozinho todo dia (dono 29/12 10h54), sem o Claude: .github/workflows/timi-treino.yml.
 * Sorteia 50 situações, o Gemini inventa as frases, o Timi responde sozinho e com o Gemini, e a conta sai de timi-treino-frases.js.
 * Escreve o resultado num arquivo; quem guarda no banco é timi-treino-guardar.js. O registro do GitHub é público: aqui só há gente inventada.
 * Rodar: GEMINI_CHAVE=... node --no-warnings functions/timi-treino-robo.js usadas.json resultado.json */
const fs = require('node:fs')
const { chaveDa, parecidas, sortear, pedido, serve, certo } = require('./timi-treino-frases')
const [, , arqUsadas, arqSaida] = process.argv
const lista = (t) => { try { const j = JSON.parse(String(t).replace(/^\s*```(?:json)?|```\s*$/g, '')); return Array.isArray(j?.frases) ? j.frases : [] } catch { return [] } }

require('./prova-comum')().then(async ({ responder, linha, gasto, emLotes, comLimite, relogio }) => {
  const usadas = arqUsadas && fs.existsSync(arqUsadas) ? JSON.parse(fs.readFileSync(arqUsadas, 'utf8')) : [], ja = new Set(usadas.map(chaveDa)), prontas = []
  let faltam = sortear()
  // a frase que esqueceu a pessoa ou a coisa, ou que já foi usada, é pedida de novo; na quarta vez fica de fora
  for (let vez = 0; vez < 4 && faltam.length; vez++) {
    const resto = []
    for (let k = 0; k < faltam.length; k += 25) {
      const l = faltam.slice(k, k + 25), { texto } = await comLimite('exemplo', [{ text: pedido(l, parecidas(l, usadas.concat(prontas.map((x) => x.f)))) }], 9000, true, { parte: 'timi' }), frases = lista(texto)
      l.forEach((x, n) => {
        const f = [frases[n]].flat().map((t) => String(t ?? '').replace(/\s+/g, ' ').trim()).find((t) => serve(x, t) && !ja.has(chaveDa(t)))
        if (f) { ja.add(chaveDa(f)); prontas.push({ ...x, f }) } else resto.push(x)
      })
    }
    faltam = resto
  }
  console.log(`${prontas.length} frases novas`)
  if (prontas.length < 40) throw new Error(`só ${prontas.length} frases boas hoje`)
  const r = await emLotes(prontas, async (x, k) => {
    const a = await responder(x.f), ok = certo(x, a.j)
    console.log(`${ok ? 'CERTA ' : 'ERRADA'} ${linha(k + 1, x.f, a)}${ok ? '' : ` || QUERIA: ${x.quer}`}`)
    return { ...x, quem: a.quem, ok, aprende: ok ? a.aprende : null }
  })
  if (r.filter((x) => x.quem === 'ERRO').length > 5) throw new Error('o Gemini falhou em mais de 5 frases: a nota de hoje não vale')
  const rodada = { em: new relogio().toISOString(), robo: true, juntos: [r.filter((x) => x.ok).length, r.length] }
  for (const g of ['criar', 'agir', 'perguntar', 'conversar', 'ofensa']) { const l = r.filter((x) => x.grupo === g); rodada[g] = [l.filter((x) => x.ok && x.quem === 'REGRAS').length, l.length] }
  const jeitos = r.map((x) => x.aprende).filter(Boolean)
  fs.writeFileSync(arqSaida, JSON.stringify({ rodada, jeitos, frases: prontas.map((x) => x.f) }))
  console.log(gasto()); console.log('RODADA', JSON.stringify(rodada), 'APRENDEU', jeitos.length)
  process.exit(0)
}).catch((e) => { console.log(`::error title=Treino do Timi::${e.message}`); process.exit(1) })
