// O filme da gestão (dono 28/12 0h00, modelo B): ordem das cenas, fotos que entram, tempo e música. Sem rede: node scripts/testar-filme.mjs
import { registerHooks } from 'node:module'
import assert from 'node:assert'
const VAZIO = 'data:text/javascript,' + encodeURIComponent('export const lerProjeto = () => null')
registerHooks({ resolve: (s, c, n) => (s === './plano' ? { url: VAZIO, shortCircuit: true } : n(s.startsWith('.') && !/\.\w+$/.test(s) ? `${s}.ts` : s, c)) })
const { cenaEm, cenasDoFilme, chaveDaFoto, comAsFotos, duracao, fotosDaCena, relogio, tempos } = await import('../src/lib/filmeDoAno.ts'), { notasDaTrilha } = await import('../src/lib/trilhaDoFilme.ts')

const dt = (a, m) => new Date(a, m - 1, 10, 12).getTime(), foto = (n, m = 1) => ({ url: `https://x/${n}.jpg`, em: dt(2026, m), de: 'Obra' })
const meta = (id, a, m, x = {}) => ({ id, org: 'o', pid: id, titulo: `Meta ${id}`, faixa: 'Saúde', quando: dt(a, m), desde: dt(a, 1), res: 'cumprida', valor: '28', numero: '28', frase: `Meta ${id}`, texto: '', alvo: '', quem: 'Ana, Bia', v: null, fotos: [], ...x })
const a = meta('a', 2026, 3, { antes: foto(1), depois: foto(2, 3), fotos: [foto(1), foto(3), foto(4), foto(5), foto(2, 3)] }), b = meta('b', 2026, 5, { quem: 'Bia, Caio' }), c = meta('c', 2026, 7, { res: 'nao', depois: foto(9) }), d = (metas, guardado) => ({ metas, lugar: 'Cidade', periodo: '2026', guardado })
const l = cenasDoFilme(d([b, c, a]))
assert.deepEqual(l.map((x) => x.tipo), ['abre', 'antes', 'meta', 'dupla', 'foto', 'meta', 'conta', 'nomes', 'fim'], 'na ordem em que terminaram, com o antes e o depois')
assert.equal(l.find((x) => x.tipo === 'conta').a, '2 metas cumpridas'); assert.deepEqual(l.find((x) => x.tipo === 'nomes').nomes, ['Ana', 'Bia', 'Caio'], 'cada nome uma vez')
// todas as fotos da meta cumprida aparecem, e nenhuma da que ficou de fora
const nasMetas = l.filter((x) => !['abre', 'conta'].includes(x.tipo)).flatMap(fotosDaCena).map((f) => f.url); assert.equal(nasMetas.length, 5); assert.equal(new Set(nasMetas).size, 5); assert(!nasMetas.includes(foto(9).url))
assert.equal(new Set(l.map((x) => x.k)).size, l.length); assert(l.every((x) => /^[^.#$/[\]]+$/.test(x.k)), 'a chave serve para o banco')
// o que o chefe muda
const g = { metas: { c: true, b: false }, fotos: { [chaveDaFoto(foto(3).url)]: false }, textos: { a: { a: 'A UBS abriu', b: '' } } }, m = cenasDoFilme(d([a, b, c], g))
assert(!m.flatMap(fotosDaCena).some((f) => f.url === foto(3).url)); assert.equal(m.find((x) => x.k === 'a').a, 'A UBS abriu'); assert.equal(m.find((x) => x.k === 'a').b, '')
assert(m.find((x) => x.k === 'c').b.startsWith('Não cumprida.'), 'a que não chegou lá diz isso'); assert(!m.some((x) => x.k === 'b')); assert.deepEqual(cenasDoFilme(d([c])), [])
assert.deepEqual(cenasDoFilme({ ...d([a, meta('z', 2025, 5)]), periodo: '2025 a 2026' }).filter((x) => x.tipo === 'ano').map((x) => x.a), ['2025', '2026'])
// foto que não abre sai, a meta fica
const semFoto = comAsFotos(l, () => false); assert.deepEqual(semFoto.map((x) => x.tipo), ['abre', 'meta', 'meta', 'conta', 'nomes', 'fim']); assert(semFoto.every((x) => !fotosDaCena(x).length))
assert.equal(comAsFotos(l, (u) => u !== foto(3).url).filter((x) => x.tipo === 'dupla').length, 0)
// o tempo: filme de mandato encurta, sem sumir com cena
const muitas = cenasDoFilme(d(Array.from({ length: 60 }, (_, k) => meta(`m${k}`, 2026, 1 + (k % 12))))), ts = tempos(muitas); assert(ts.every((x) => x >= 2.4)); assert(duracao(muitas) < duracao(l) * 5 && duracao(l) < 60)
assert.deepEqual(cenaEm([2, 3], 2.5), { k: 1, x: 0.5 }); assert.deepEqual(cenaEm([2, 3], 99), { k: 1, x: 3 }); assert.equal(relogio(75.4), '1:15')
// a música acaba com o filme e não passa do volume
for (const total of [12, 47, 180]) { const n = notasDaTrilha(total); assert(n.every((x) => x.em >= 0 && x.em < total && x.hz > 30 && x.hz < 3000 && x.forca > 0 && x.forca <= 0.13)); assert(Math.max(...n.filter((x) => x.jeito === 'cama').map((x) => x.em)) < total - 1) }
console.log('filme da gestão: tudo certo')
