// Cores fixas nos estilos do Nosso Time (dono 13/12: "as cores que a gente escolhe têm que ser iguais no app todo").
// Lista cada cor fixa (#hex, rgb, hsl) de cada arquivo de estilo, com o seletor e a propriedade, e as cores fixas escritas nas telas.
// As travas comparam com a base de hoje (scripts/cores-fixas-base.json): uma cor fixa NOVA só passa se o cores-escolhidas.css
// tiver a versão dela para quando há cor escolhida. Rodar "node scripts/cores-fixas.mjs --base" regrava a base (só depois de conferir).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const COR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/
const arquivos = (d, ext) => readdirSync(d).flatMap((n) => {
  const p = join(d, n)
  return statSync(p).isDirectory() ? arquivos(p, ext) : n.endsWith(ext) ? [p] : []
})
const limpo = (s) => s.replace(/\s+/g, ' ').trim()
// tira o começo que só diz onde vale (html, :root, [data-modelo=...], [data-tema-banco]) e fica com o resto do seletor
export const cauda = (sel) => limpo(sel).replace(/^(?:html|:root)?(?:\[[^\]]*\]|:root|:is\([^)]*\)|:not\([^)]*\))*\s*/, '').replace(/\s*>\s*/g, ' > ')

/** Regras com cor fixa de um texto de CSS: [seletor, propriedade] */
export function coresDoCss(css) {
  const t = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const out = []
  for (const m of t.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const sel = limpo(m[1])
    if (sel.startsWith('@') || /^(from|to|\d+%)/.test(sel)) continue
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':')
      if (i < 0) continue
      const prop = d.slice(0, i).trim(), val = d.slice(i + 1)
      if (prop.startsWith('--') || !COR.test(val)) continue
      out.push([sel, prop])
    }
  }
  return out
}

export function levantar(raiz = '.') {
  const css = {}, telas = {}
  for (const f of arquivos(join(raiz, 'src'), '.css')) {
    if (f.endsWith('cores-escolhidas.css')) continue
    css[f.replace(raiz + '/', '')] = [...new Set(coresDoCss(readFileSync(f, 'utf8')).map(([s, p]) => s + ' | ' + p))].sort()
  }
  for (const f of arquivos(join(raiz, 'src'), '.tsx')) {
    const n = (readFileSync(f, 'utf8').match(/['"`]#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/g) ?? []).length
    if (n) telas[f.replace(raiz + '/', '')] = n
  }
  return { css, telas }
}

if (process.argv.includes('--base')) {
  writeFileSync('scripts/cores-fixas-base.json', JSON.stringify(levantar('.'), null, 1) + '\n')
  console.log('base das cores fixas regravada')
}
