// Vigia dos sites no Google Cloud (11/12, dono: "dividir com o Google e não estourar o GitHub").
// Faz o mesmo que o vigia-sites.yml do timeadm: os 3 sites no ar, cada arquivo da página de entrada abrindo,
// os endereços antigos redirecionando e o DNS apontando só para o GitHub Pages.
// REGRA DO DONO (11/12): "tudo, sem exceção" (ver timeadm/robo/REGRAS.md).
// Grava resultado-vigia.json no formato do robô de telas, para o aviso ir ao WhatsApp do dono pelo mesmo caminho.
import { writeFileSync } from 'node:fs'
import { resolve4 } from 'node:dns/promises'

const SITES = ['https://timeemcampo.site/', 'https://nossotime.site/', 'https://timeadm.site/', 'https://timeresolve.site/']
const PAGES = new Set(['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'])
const falhas = []
const falha = (site, codigo, detalhe) => { falhas.push({ app: 'Sites', perfil: 'Vigia', tela: site.replace(/https?:|\//g, ''), codigo, detalhe }); console.log(`❌ ${site}: ${detalhe}`) }
const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const pegar = async (url, opts = {}) => {
  try { const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000), ...opts }); return { cod: r.status, txt: opts.method === 'HEAD' ? '' : await r.text(), url: r.url, r } }
  catch { return { cod: 0, txt: '', url: '' } }
}

for (const site of SITES) {
  let p = { cod: 0, txt: '' }
  for (let t = 0; t < 3; t++) { p = await pegar(site); if (p.cod === 200 && p.txt.includes('id="root"')) break; await espera(20000) }
  if (!(p.cod === 200 && p.txt.includes('id="root"'))) { falha(site, 'VIGIA-FORA', `o site ${site.replace(/https:|\//g, '')} está fora do ar (código ${p.cod})`); continue }
  console.log(`✅ ${site} no ar`)
  const arqs = [...new Set([...p.txt.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((a) => !/^(https?:)?\/\/|^(mailto|tel|data):/.test(a)))]
  const ruins = []
  for (const a of arqs) {
    const alvo = new URL(a, site).href
    let r = await pegar(alvo)
    if (r.cod !== 200) { await espera(5000); r = await pegar(alvo) }
    if (r.cod !== 200) ruins.push(`${a} (${r.cod})`)
  }
  if (ruins.length) falha(site, 'VIGIA-ARQUIVO', `no site ${site.replace(/https:|\//g, '')}, ${ruins.length} arquivo(s) da página não abrem: ${ruins.slice(0, 5).join(', ')}`)
  else console.log(`✅ ${site}: ${arqs.length} arquivos da página abrem`)
}
// 14/12 (dono: trava para não voltar): timeresolve.site abre o Time Resolve (só chamados), nunca o Time em Campo inteiro
const resolve = await pegar('https://timeresolve.site/')
if (resolve.cod === 200 && !/<title>[^<]*Time Resolve/.test(resolve.txt)) falha('https://timeresolve.site/', 'VIGIA-RESOLVE', 'o timeresolve.site está abrindo outro app em vez do Time Resolve (só chamados)')
else if (resolve.cod === 200) console.log('✅ timeresolve.site abre o Time Resolve')
const fisc = await pegar('http://timefiscaliza.site/')
console.log(/timeoperacao\.site|timeemcampo\.site/.test(fisc.url) ? '✅ timefiscaliza.site redireciona' : `⚠️ timefiscaliza.site não redirecionou (${fisc.url})`)
const antigo = await pegar('http://timeoperacao.site/')
console.log(/timeemcampo\.site/.test(antigo.url) ? '✅ timeoperacao.site redireciona' : `⚠️ timeoperacao.site não redirecionou (${antigo.url})`)
for (const dom of ['timeemcampo.site', 'nossotime.site', 'timeadm.site', 'timeresolve.site']) {
  const ips = await resolve4(dom).catch(() => [])
  const fora = ips.filter((ip) => !PAGES.has(ip))
  if (!ips.length) falha(dom, 'VIGIA-DNS', `o domínio ${dom} ficou sem endereço`)
  else if (fora.length) falha(dom, 'VIGIA-DNS', `o domínio ${dom} aponta para um endereço estranho (${fora.join(', ')}). Alguém pode ter mexido na GoDaddy`)
  else console.log(`✅ DNS de ${dom} certo`)
}
writeFileSync('resultado-vigia.json', JSON.stringify({ falhas }, null, 1))
console.log(`vigia: ${falhas.length} problema(s)`)
