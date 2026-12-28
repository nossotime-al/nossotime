// O livro da gestão (dono 27/12 22h51, modelo A): ordem das páginas, o que entra, as fotos e as medidas da gráfica. Sem rede: node scripts/testar-livro.mjs
import { registerHooks } from 'node:module'
import assert from 'node:assert'
// as contas do livro são puras: o que conversa com o banco (plano, firebase) fica de fora
const VAZIO = 'data:text/javascript,' + encodeURIComponent('export const lerProjeto = () => null')
registerHooks({ resolve: (s, c, n) => (s === './plano' ? { url: VAZIO, shortCircuit: true } : n(s.startsWith('.') && !/\.\w+$/.test(s) ? `${s}.ts` : s, c)) })
const { capaDoLivro, capitulos, entraNoLivro, escolhaDe, folhasAbertas, fotosDaPagina, lombada, metasDoLivro, miolo } = await import('../src/lib/livroDaGestao.ts')

const dt = (a, m) => new Date(a, m - 1, 10, 12).getTime(), foto = (n) => ({ url: `f${n}`, em: dt(2026, 1) })
const plano = (id, a, m, res = 'cumprida', x = {}) => ({ org: 'o', p: { id, objetivo: `Meta ${id}.`, estado: 'concluida', prazo: 1, conclusao: { res, quando: dt(a, m), em: 1, por: 'c', quem: 'C', texto: 'Foi feita.', desde: dt(a, 1), prazo: dt(a, 12), hoje: '28', alvo: 'meta 30', numero: { u: '', casas: 0, base: 90, meta: 30, fim: 28 }, ...x } } })
const metas = [plano('a', 2025, 5), plano('b', 2026, 3, 'cumprida', { antes: foto(1), depois: foto(2), fotos: { x: foto(1), y: foto(3) } }), plano('c', 2026, 6, 'nao'), plano('d', 2026, 9, 'parte', { fotos: { x: foto(4), y: foto(5), z: foto(6), w: foto(7) } })]
const mapa = metas.map(({ org, p }, k) => ({ id: p.id, org, titulo: p.objetivo, faixa: k % 2 ? 'Saúde' : 'Obras', quando: p.conclusao.quando, res: p.conclusao.res, valor: '28' }))
const tudo = { k: 'tudo', nome: 'Tudo', ini: dt(2025, 1), fim: dt(2027, 1), ano: false }, todas = metasDoLivro(metas, [...mapa, { ...mapa[0], id: 'aberta', res: 'aberta' }], tudo)
assert.deepEqual(todas.map((m) => m.id), ['a', 'b', 'c', 'd'], 'na ordem em que terminaram, sem as abertas')
assert.equal(todas[0].numero, '28'); assert.equal(todas[0].frase, 'Meta a', 'sem frase escrita, o número é como terminou e embaixo vai o nome da meta')

// o que entra: a cumprida sozinha, o resto só se o chefe marcar, e só isso fica guardado
assert.deepEqual(todas.filter((m) => entraNoLivro(m)).map((m) => m.id), ['a', 'b'])
const esc = escolhaDe(todas, new Set(['b', 'c'])); assert.deepEqual(esc, { a: false, c: true }); assert.deepEqual(todas.filter((m) => entraNoLivro(m, { escolha: esc })).map((m) => m.id), ['b', 'c'])

// a mesma foto nunca aparece duas vezes
const f = fotosDaPagina(todas[1]); assert.deepEqual(f.par.map((x) => x.url), ['f1', 'f2']); assert.deepEqual(f.resto.map((x) => x.url), ['f3'])

const d = (ms, g) => ({ metas: ms, lugar: 'Cidade', periodo: '2025 a 2026', quem: 'C', gerado: 'x', guardado: g })
for (const [ms, g] of [[todas], [todas.slice(0, 1)], [todas, { palavra: 'Olá.' }], [[]], [Array.from({ length: 63 }, (_, k) => ({ ...todas[k % 4], id: `m${k}` }))]]) {
  const l = miolo(d(ms, g)), n = (p) => l.indexOf(p) + 1
  assert.equal(l.length % 4, 0, 'a gráfica dobra o papel em quatro'); assert.equal(new Set(l.map((p) => p.k)).size, l.length, 'nenhuma página repetida')
  for (const p of l) {
    if (['imagem', 'abre'].includes(p.tipo) || (p.tipo === 'mapa' && !p.lado)) assert.equal(n(p) % 2, 0, `${p.k} abre à esquerda`)
    if (['meta', 'palavra'].includes(p.tipo) || (p.tipo === 'mapa' && p.lado)) assert.equal(n(p) % 2, 1, `${p.k} fica à direita`)
  }
  assert.equal(l.filter((p) => p.tipo === 'meta').length, ms.length); assert.equal(l.some((p) => p.tipo === 'palavra'), Boolean(g?.palavra))
  const c = capaDoLivro(d(ms, g)), dupla = folhasAbertas(c.capa, l, c.contra, false); assert.deepEqual(dupla.flat().filter(Boolean), [c.capa, ...l, c.contra]); assert.deepEqual(dupla[2].map((p) => p.k), ['mapa0', 'mapa1'], 'a estrada atravessa as duas páginas abertas')
}
assert.deepEqual(capitulos(todas).map((c) => c.nome), ['2025', '2026']); assert.deepEqual(capitulos(todas.slice(1)).map((c) => c.nome), ['Saúde', 'Obras'], 'livro de um ano abre por área')
assert.equal(capaDoLivro(d(todas)).capa.n, 2); assert.equal(capaDoLivro(d(todas, { frase: 'conquistas' })).capa.frase, 'conquistas')
assert.equal(lombada(48), 0); assert(lombada(200) >= 10 && lombada(200) <= 14)
console.log('livro da gestão: tudo certo')
