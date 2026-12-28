/*
 * Trava da letra das janelas (dono 28/12: "Tela ativar alertas já corrija e publique e trave").
 * A janela "Alertas no iPhone" usava o fundo do tema (escuro no Cockpit e no Órbita) com a letra escura fixa: não se lia.
 * Confere, para todas as aparências e todos os aparelhos (é só CSS, vale igual no iPhone, Android, iPad e computador):
 *  1) nenhuma janela por cima da tela (a lista do aparencias.css) tem letra de cor fixa, nem o que está dentro da janela dos alertas;
 *  2) a janela dos alertas usa o par do tema: fundo --janela e letra --texto;
 *  3) em cada aparência, a letra (--texto) se lê no fundo da janela (--janela / --cartao): contraste de pelo menos 4,5;
 *     e o botão principal (Entendi) se lê: contraste de pelo menos 3.
 * Se algo disso voltar, a publicação para.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const raiz = new URL('..', import.meta.url).pathname
const ler = (p) => readFileSync(join(raiz, p), 'utf8')
const semComentario = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '')
const arquivos = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? arquivos(p) : n.endsWith('.css') ? [p] : [] })
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }

// contraste (igual ao src/lib/corLegivel.ts)
const rgb = (c) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].split('').map((x) => x + x).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}
const luz = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contraste = (a, b) => { const x = rgb(a), y = rgb(b); if (!x || !y) return 0; const [l1, l2] = [luz(x), luz(y)].sort((p, q) => q - p); return (l1 + 0.05) / (l2 + 0.05) }

const apar = semComentario(ler('src/aparencias.css')), estilo = semComentario(ler('src/estilo.css'))
const tela = ler('src/telas/GuiaIphone.tsx')

// a janela dos alertas continua com a classe que a trava confere
exige(/className="guia-caixa"[^>]*aria-label="Alertas no iPhone"/.test(tela), 'a janela "Alertas no iPhone" não usa mais a classe guia-caixa (a trava não consegue conferir)')

// 1) lista das janelas por cima da tela, tirada do próprio aparencias.css
const regra = /html:root :is\(([^)]*\.guia-caixa[^)]*)\)\s*\{\s*background-color:var\(--janela, var\(--cartao\)\)/.exec(apar)
exige(regra, 'sumiu a regra que dá às janelas o fundo do tema (--janela) no aparencias.css')
const janelas = regra ? [...regra[1].matchAll(/\.([\w-]+)/g)].map((m) => m[1]) : ['guia-caixa']
const COR = /(?:^|;)\s*color\s*:\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|white|black)/i
const ESCOPO = /data-ap|data-tema|data-modelo|data-df/ // regra só de um tema, com o fundo dele junto
for (const f of arquivos(join(raiz, 'src'))) {
  const t = semComentario(readFileSync(f, 'utf8'))
  for (const m of t.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const cor = COR.exec(m[2])
    if (!cor) continue
    for (const s of m[1].split(',').map((x) => x.trim())) {
      if (ESCOPO.test(s)) continue
      const ultimo = s.split(/\s+/).pop()
      for (const c of janelas) if (new RegExp('^\\.' + c + '(?![\\w-])').test(ultimo)) exige(false, `${f.replace(raiz, '')}: a janela "${s}" tem letra de cor fixa (${cor[1]}) e o fundo segue o tema`)
      if (/\.guia-caixa\s+\S/.test(s)) exige(false, `${f.replace(raiz, '')}: "${s}", dentro da janela dos alertas, tem letra de cor fixa (${cor[1]})`)
    }
  }
}

// 2) o par do tema na janela dos alertas
exige(/\.guia-caixa \{[^}]*background:var\(--janela, var\(--cartao\)\);\s*color:var\(--texto\)/.test(estilo), 'a janela dos alertas (estilo.css) não usa mais fundo --janela e letra --texto')
exige(/html:root \.guia-caixa \{ color:var\(--texto\) \}/.test(apar), 'sumiu do aparencias.css a letra --texto da janela dos alertas')

// 3) contas de leitura em cada aparência
const vars = (bloco) => Object.fromEntries([...bloco.matchAll(/--([\w-]+):\s*([^;]+)/g)].map((m) => [m[1], m[2].trim()]))
const temas = []
for (const m of apar.matchAll(/:root\[data-ap="(\w+)"\]:not\(\[data-tema-banco\]\)\s*\{([^}]*)\}/g)) temas.push(['aparência ' + m[1], vars(m[2])])
for (const m of estilo.matchAll(/(?:^|\n)([^{}\n]*\[data-modelo="(\d)"\][^{}]*)\{([^}]*)\}/g)) if (/--texto/.test(m[3])) temas.push(['modelo ' + m[2], vars(m[3])])
exige(temas.filter(([n]) => n.startsWith('aparência')).length >= 3, 'não achei as aparências (Aurora, Cockpit, Marca) no aparencias.css')
for (const [nome, v] of temas) {
  const fundo = v.janela || v.cartao
  if (!rgb(v.texto || '') || !rgb(fundo || '')) continue // cor misturada/vidro: o fundo sólido vem de --janela
  const c = contraste(v.texto, fundo)
  exige(c >= 4.5, `${nome}: a letra (${v.texto}) não se lê no fundo da janela (${fundo}), contraste ${c.toFixed(2)}`)
  if (rgb(v.primario || '') && rgb(v['primario-t'] || '')) {
    const b = contraste(v['primario-t'], v.primario)
    exige(b >= 3, `${nome}: o botão principal (${v['primario-t']} em ${v.primario}) não se lê, contraste ${b.toFixed(2)}`)
  }
}

if (falhas.length) { console.error('Trava da letra das janelas:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log(`Letra das janelas: ${janelas.length} janelas sem letra fixa e ${temas.length} temas com leitura boa (inclusive "Alertas no iPhone").`)
