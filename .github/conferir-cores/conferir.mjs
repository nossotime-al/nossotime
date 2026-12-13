// Conferência das cores escolhidas (dono 13/12), só no cliente de teste do robô e só lendo a tela.
// Para cada aparência e cada cor do app, mede o contraste de todo texto visível em cada tela,
// no site atual (antes) e no site com a correção (depois), e tira fotos de algumas combinações.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const TEMAS = JSON.parse(readFileSync(new URL('./temas.json', import.meta.url)))
const SITES = { antes: 'http://localhost:4101/', depois: 'http://localhost:4102/' }
const Q = '?inst=robo-teste&org=robo-teste'
const TELAS = ['painel', 'caixa', 'chat', 'reunioes', 'prefeitura', 'avisos', 'ajustes', 'adm', 'sala', 'ranking', 'historico', 'complementos', 'dados/ibge']
const APS = ['aurora', 'cockpit', 'marca']
const MODELO = { aurora: '5', cockpit: '4', marca: '6' }
const FOTO_TEMAS = ['esmeralda', 'artico', 'vinho', 'contraste']
const FOTO_TELAS = ['painel', 'caixa', 'chat', 'ajustes']
const TAMANHOS = { celular: { width: 393, height: 852 }, tablet: { width: 820, height: 1180 } }
mkdirSync('fotos', { recursive: true })

// mesma conta de cor do app (src/lib/corLegivel.ts)
const corLegivel = readFileSync(new URL('./corLegivel.ts', import.meta.url), 'utf8')
  .replace(/^type RGB.*$/m, '').replace(/: RGB \| null/g, '').replace(/: string \| string\[\]/g, '').replace(/\[0, 0, 0\]\)/g, '[0, 0, 0])').replace(/\(c: RGB\)/g, '(c)').replace(/\(a: RGB, b: RGB, t: number\): RGB/g, '(a, b, t)')
  .replace(/ as RGB/g, '').replace(/: string/g, '').replace(/: number/g, '').replace(/export /g, '').replace(/minimo = 4\.5\)/, 'minimo = 4.5)')

function aplicarTema({ t, codigo }) {
  // eslint-disable-next-line no-new-func
  const { legivel, textoSobre, escurecer } = new Function(codigo + '; return { legivel, textoSobre, escurecer }')()
  const el = document.documentElement
  if (!t) { el.removeAttribute('data-tema-banco'); return }
  el.setAttribute('data-tema-banco', t.claro ? 'claro' : 'escuro')
  const escuro = t.claro ? t.texto : t.fundo
  const v = { '--tb-fundo': t.fundo, '--tb-cartao': t.cartao, '--tb-acento': t.acento, '--tb-ouro': t.ouro, '--tb-texto': t.texto,
    '--tb-sobre-acento': textoSobre(t.acento, escuro), '--tb-sobre-central': textoSobre([t.acento, escurecer(t.acento, 0.2)], escuro), '--tb-sobre-ouro': textoSobre(t.ouro, escuro),
    '--tb-acento-texto': legivel(t.acento, t.cartao, t.texto), '--tb-ouro-texto': legivel(t.ouro, t.cartao, t.texto),
    '--tb-perigo': legivel(t.claro ? '#c8372d' : '#ff6b6b', t.cartao, t.texto), '--tb-ok': legivel(t.claro ? '#12814f' : '#4fe3a1', t.cartao, t.texto),
    '--tb-alerta': legivel(t.claro ? '#a8640c' : '#ffc857', t.cartao, t.texto) }
  for (const [k, x] of Object.entries(v)) el.style.setProperty(k, x)
}

// mede o contraste de cada texto visível com o fundo que está de fato atrás dele
function medir() {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = (s) => { if (!s || s === 'transparent') return [0, 0, 0, 0]; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data
    const m = /(?:rgba?|color)\(([^)]*)\)/.exec(s); let a = 1; if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean); if (/\//.test(m[1]) || p.length === 4 || (s.startsWith('color(') && p.length === 5)) a = parseFloat(p[p.length - 1]) } return [d[0], d[1], d[2], isNaN(a) ? 1 : a] }
  const sobre = (c, f) => [0, 1, 2].map((i) => c[i] * c[3] + f[i] * (1 - c[3])).concat(1)
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const ctr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
  const cores = (img) => (img.match(/(?:rgba?|color)\([^)]*\)/g) || []).map(rgba).filter((c) => c[3] > .3)
  function fundos(el) { // camadas de fundo de dentro para fora; para em fundo opaco
    const pilha = []
    for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const g = s.backgroundImage !== 'none' && /gradient/.test(s.backgroundImage) && !/text/.test(s.backgroundClip) ? cores(s.backgroundImage) : []
      const c = rgba(s.backgroundColor); if (g.length) { pilha.push({ grad: g }); break } if (c[3] > 0) { pilha.push({ c }); if (c[3] > .97) break } }
    let base = [[255, 255, 255, 1]]
    const root = getComputedStyle(document.body).backgroundColor
    for (let i = pilha.length - 1; i >= 0; i--) { const p = pilha[i]; if (p.grad) base = p.grad.map((g) => sobre(g, [255, 255, 255, 1])); else base = base.map((b) => sobre(p.c, b)) }
    if (!pilha.length) base = [sobre(rgba(root), [255, 255, 255, 1])]
    return base
  }
  const ruins = []; let total = 0
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < .2) return false } return true }
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'svg', 'path', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION'].includes(el.tagName)) continue
    const txt = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
    if (!txt || !/[\p{L}\p{N}]/u.test(txt) || !vis(el)) continue
    const s = getComputedStyle(el)
    let fg = /text/.test(s.backgroundClip) && /gradient/.test(s.backgroundImage) ? cores(s.backgroundImage) : [rgba(s.webkitTextFillColor && s.webkitTextFillColor !== s.color ? s.webkitTextFillColor : s.color)]
    const bg = fundos(el); total++
    let pior = 21
    for (const f of fg) for (const b of bg) pior = Math.min(pior, ctr(sobre(f, b), b))
    const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && parseInt(s.fontWeight) >= 700)
    if (pior < (grande ? 3 : 4.5)) ruins.push({ c: Math.round(pior * 10) / 10, el: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''), t: txt.slice(0, 40) })
  }
  return { total, ruins }
}

const browser = await chromium.launch()
const resultado = []
for (const [qual, url] of Object.entries(SITES)) {
  for (const ap of APS) {
    for (const [tam, vp] of Object.entries(TAMANHOS)) {
      if (tam === 'tablet' && qual === 'antes') continue
      const ctx = await browser.newContext({ viewport: vp, isMobile: tam === 'celular', hasTouch: true, locale: 'pt-BR', serviceWorkers: 'block' })
      await ctx.addInitScript((a) => { try { localStorage.setItem('nt-aparencia', a) } catch { /* */ } }, ap)
      const page = await ctx.newPage()
      page.on('dialog', (d) => d.dismiss())
      await page.goto(url + Q, { waitUntil: 'domcontentloaded' })
      await page.locator('input[type="email"]:visible').first().waitFor({ timeout: 40000 })
      await page.locator('input[type="email"]:visible').first().fill(process.env.ROBO_ADM_EMAIL)
      await page.locator('input[type="password"]:visible').first().fill(process.env.ROBO_ADM_SENHA)
      await page.locator('input[type="password"]:visible').first().press('Enter')
      await page.waitForFunction(() => ![...document.querySelectorAll('input[type="password"]')].some((e) => e.getBoundingClientRect().width > 0), null, { timeout: 40000 })
      await page.waitForTimeout(5000)
      const telas = tam === 'tablet' ? ['painel', 'caixa', 'chat', 'reunioes', 'ajustes'] : TELAS
      for (const tela of telas) {
        await page.evaluate((h) => { location.hash = '#' + h }, tela)
        await page.waitForTimeout(2500)
        for (const t of [null, ...TEMAS]) {
          await page.evaluate(aplicarTema, { t, codigo: corLegivel })
          await page.waitForTimeout(120)
          const m = await page.evaluate(medir)
          resultado.push({ qual, ap, tam, tela, tema: t?.id ?? 'sem-cor', total: m.total, ruins: m.ruins })
          if ((t && FOTO_TEMAS.includes(t.id) && FOTO_TELAS.includes(tela) && (tam === 'celular' || tela === 'painel')) || (!t && FOTO_TELAS.includes(tela) && tam === 'celular' && qual === 'depois')) {
            await page.evaluate(() => scrollTo(0, 0))
            await page.screenshot({ path: `fotos/${qual}-${ap}-${tam}-${tela.replace('/', '_')}-${t?.id ?? 'sem-cor'}.png` })
          }
        }
      }
      await ctx.close()
    }
  }
}
await browser.close()
writeFileSync('resultado-cores.json', JSON.stringify(resultado))
// resumo
const linhas = ['| site | aparência | tamanho | cor | textos ruins | telas |', '|---|---|---|---|---|---|']
const grupos = {}
for (const r of resultado) { const k = [r.qual, r.ap, r.tam, r.tema].join('|'); (grupos[k] ??= { n: 0, telas: new Set() }); grupos[k].n += r.ruins.length; if (r.ruins.length) grupos[k].telas.add(r.tela) }
for (const [k, g] of Object.entries(grupos)) linhas.push(`| ${k.split('|').join(' | ')} | ${g.n} | ${[...g.telas].join(', ')} |`)
const soma = (q) => resultado.filter((r) => r.qual === q).reduce((a, r) => a + r.ruins.length, 0)
writeFileSync('resumo-cores.md', `Textos com contraste baixo: antes ${soma('antes')}, depois ${soma('depois')}\n\n` + linhas.join('\n'))
console.log(`antes ${soma('antes')} depois ${soma('depois')}`)
