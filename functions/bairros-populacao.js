/*
 * Varredura 23/12: população de cada bairro por sexo e idade, da planilha do Observatório da Cidade de Maceió (IPLAM,
 * Prefeitura). Serve também para a taxa por 100 mil moradores nas mortes por bairro. A planilha não diz a data: a tela avisa.
 * Outra cidade com planilha igual entra em CIDADES.
 */
const { br, sem, umaVez, pegar } = require('./painel-oficial')

const CIDADES = {
  2704302: { nome: 'Maceió', url: 'https://docs.google.com/spreadsheets/d/1T8BGcBLZ5s7tTdf6Zoe82E69gAyoUcFR/gviz/tq?tqx=out:csv&gid=200768924', link: 'https://observatoriodacidade.maceio.al.gov.br/' },
}
const doLugar = (lugar) => CIDADES[lugar.codigo] || (lugar.tipo === 'estado' ? Object.entries(CIDADES).filter(([c]) => c.startsWith(String(lugar.codigo).slice(0, 2))).map(([, v]) => v)[0] : null) || null
const chave = (t) => sem(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const CRIANCAS = ['Menos de 1 ano', '1 a 4 anos', '5 a 9 anos', '10 a 14 anos'], IDOSOS = ['60 a 69 anos', '70 anos ou mais']

let baixarTexto = async (url) => (await pegar(url)).text()
function _paraTeste({ texto } = {}) { if (texto) baixarTexto = texto }

/** CSV do Google ("Nº","BAIRRO","SEXO","FAIXA ETÁRIA","POPULAÇÃO") → [{ nome, chave, total, mulheres, criancas, idosos }] */
function lerCsv(texto) {
  const ls = texto.split(/\r?\n/).filter(Boolean).map((l) => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].trim()))
  const cab = ls[0].map(sem), k = { b: cab.indexOf('bairro'), s: cab.indexOf('sexo'), f: cab.indexOf('faixa etaria'), p: cab.indexOf('populacao') }
  if (Object.values(k).some((i) => i < 0)) throw new Error('A planilha de população por bairro mudou de formato. O último dado bom continua.')
  const m = new Map()
  for (const l of ls.slice(1)) {
    const nome = l[k.b], n = Number(String(l[k.p]).replace(/\D/g, '')) || 0
    if (!nome) continue
    const x = m.get(nome) || { nome, chave: chave(nome), total: 0, mulheres: 0, criancas: 0, idosos: 0 }
    x.total += n
    if (/^fem/i.test(l[k.s])) x.mulheres += n
    if (CRIANCAS.includes(l[k.f])) x.criancas += n
    if (IDOSOS.includes(l[k.f])) x.idosos += n
    m.set(nome, x)
  }
  const out = [...m.values()].sort((a, b) => b.total - a.total)
  if (out.length < 20 || out.reduce((t, x) => t + x.total, 0) < 100000) throw new Error('A planilha de população por bairro veio incompleta. O último dado bom continua.')
  return out
}

async function coletarBairrosPopulacao(lugar) {
  const c = doLugar(lugar)
  if (!c) return { valor: null, so_outro: true, aviso: 'Esta cidade ainda não tem planilha aberta de população por bairro que o robô saiba ler.', fonte: 'Prefeitura' }
  const l = await umaVez(`bairros ${c.url}`, async () => lerCsv(await baixarTexto(c.url)))
  const s = (k) => l.reduce((t, x) => t + x[k], 0), total = s('total')
  const parte = (k) => l.filter((x) => x.total >= 1000).map((x) => ({ nome: x.nome, n: Math.round((x[k] / x.total) * 1000) / 10 })).sort((a, b) => b.n - a.n).slice(0, 10).map((x) => ({ ...x, txt: `${br(x.n, 1)}%` }))
  return {
    valor: total, unidade: 'moradores', fonte: `Observatório da Cidade · Prefeitura de ${c.nome}`, link: c.link, periodo_rotulo: `planilha sem data no site${lugar.tipo === 'estado' ? `, só ${c.nome}` : ''}`,
    bairros: l.map(({ nome, chave: k, total: t }) => ({ nome, chave: k, total: t })),
    blocos: [
      { kpis: [{ v: br(total), r: `moradores em ${l.filter((x) => x.total > 0).length} bairros` }, { v: `${br((s('criancas') / total) * 100, 1)}%`, r: 'têm até 14 anos' }, { v: `${br((s('idosos') / total) * 100, 1)}%`, r: 'têm 60 anos ou mais' }] },
      { titulo: 'MORADORES POR BAIRRO', barras: l.filter((x) => x.total > 0).map((x) => ({ nome: x.nome, n: x.total })) },
      { titulo: 'BAIRROS COM MAIS CRIANÇAS (ATÉ 14 ANOS)', barras: parte('criancas') },
      { titulo: 'BAIRROS COM MAIS IDOSOS (60 ANOS OU MAIS)', barras: parte('idosos') },
    ],
    aviso: 'A Prefeitura não informa a data desta planilha. Bairro com menos de mil moradores fica fora das listas de crianças e idosos.',
  }
}
module.exports = { coletarBairrosPopulacao, lerCsv, chave, _paraTeste }
