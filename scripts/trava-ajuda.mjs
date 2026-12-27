// Trava do "?" (dono 27/12, "veja todos os botões e inclua o ? onde não tem"): todo botão do Nosso Time tem
// uma decisão sobre o "?" (dono 27/12, "coloca nos principais": o "?" vai nos botões principais). Ou tem o "?" dentro dele, ou está no inventário scripts/ajuda-botoes.json dizendo qual "?"
// da tela o explica ("grupo:chave") ou por que não precisa ("isento:motivo", ex.: Fechar, Voltar, item de lista).
// Botão novo sem nada disso barra a publicação. Rodar com --mostrar lista os botões que faltam.
// Sem bibliotecas: lê o código como texto, para rodar igual no computador e na publicação.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const RAIZ = new URL('..', import.meta.url).pathname
const INV = join(RAIZ, 'scripts/ajuda-botoes.json')

function arquivos(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? arquivos(p) : n.endsWith('.tsx') ? [p] : [] }) }

/** pula um bloco {…} a partir de s[i] === '{', guardando os textos entre aspas que achar dentro */
function bloco(s, i, textos) {
  let d = 0
  for (; i < s.length; i++) {
    const c = s[i]
    if (c === '{') d++
    else if (c === '}') { d--; if (d === 0) return i + 1 }
    else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1, t = ''
      while (j < s.length && s[j] !== c) { if (s[j] === '\\') { t += s[j + 1]; j += 2; continue } if (c === '`' && s[j] === '$' && s[j + 1] === '{') { j = bloco(s, j + 1, textos); t += ' '; continue } t += s[j++] }
      if (textos && /[A-Za-zÀ-ú]{2}/.test(t) && !/^[a-z0-9-]+( [a-z0-9-]+)*$/.test(t.trim())) textos.push(t)
      i = j
    }
  }
  return s.length
}

/** acha cada <button …>…</button> e devolve um nome estável: o texto que aparece nele */
export function botoes(fonte) {
  const lista = []
  const re = /<button[\s>]/g
  let m
  while ((m = re.exec(fonte))) {
    let i = m.index + 7, auto = false, attrs = ''
    for (; i < fonte.length; i++) {
      const c = fonte[i]
      if (c === '{') { const f = bloco(fonte, i); attrs += ' '; i = f - 1; continue }
      if (c === '"' || c === "'") { const f = fonte.indexOf(c, i + 1); attrs += fonte.slice(i, f + 1); i = f; continue }
      if (c === '>') { auto = fonte[i - 1] === '/'; break }
      attrs += c
    }
    const fimAbre = i + 1
    let conteudo = ''
    if (!auto) { const f = fonte.indexOf('</button>', fimAbre); conteudo = fonte.slice(fimAbre, f < 0 ? fimAbre : f); re.lastIndex = f < 0 ? fimAbre : f }
    const textos = []
    let limpo = ''
    for (let k = 0; k < conteudo.length; k++) {
      if (conteudo[k] === '{') { const f = bloco(conteudo, k, textos); limpo += ' ' + textos.splice(0).join(' ') + ' '; k = f - 1; continue }
      limpo += conteudo[k]
    }
    limpo = limpo.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
    const aria = attrs.match(/aria-label="([^"]+)"/)?.[1] ?? attrs.match(/title="([^"]+)"/)?.[1]
    const classe = attrs.match(/className="([^"]+)"/)?.[1]
    const nome = limpo || (aria ? 'aria:' + aria : classe ? 'classe:' + classe : 'sem-texto')
    lista.push({ nome, linha: fonte.slice(0, m.index).split('\n').length, temAjuda: conteudo.includes('<Ajuda') })
  }
  return lista
}

export function conferirAjuda() {
  const inv = JSON.parse(readFileSync(INV, 'utf8'))
  const ajuda = readdirSync(join(RAIZ, 'src/lib')).filter((n) => /^ajuda.*\.ts$/.test(n)).map((n) => readFileSync(join(RAIZ, 'src/lib', n), 'utf8')).join('\n')

  const existe = (ch) => new RegExp(`(^|[\\s{,])'?${ch.replace(/[\\^$.*+?()[\]{}|-]/g, '\\$&')}'?\\s*:`, 'm').test(ajuda)
  const faltam = [], erros = []
  for (const f of arquivos(join(RAIZ, 'src'))) {
    const rel = relative(RAIZ, f), fonte = readFileSync(f, 'utf8'), daqui = inv[rel] ?? {}
    for (const m of fonte.matchAll(/<Ajuda\s+chave="([^"]+)"/g)) if (!existe(m[1])) erros.push(`${rel}: o "?" "${m[1]}" não tem texto (abre vazio)`)
    for (const b of botoes(fonte)) {
      if (b.temAjuda) continue
      const s = daqui[b.nome]
      if (!s) { faltam.push(`${rel}:${b.linha} · "${b.nome}"`); continue }
      if (s.startsWith('grupo:')) {
        const ch = s.slice(6)
        if (!existe(ch)) erros.push(`${rel}: "${b.nome}" aponta para a explicação "${ch}", que não existe`)
        else if (!fonte.includes(`"${ch}"`) && !fonte.includes(`'${ch}'`)) erros.push(`${rel}: "${b.nome}" aponta para o "?" "${ch}", mas essa tela não mostra esse "?"`)
      } else if (!s.startsWith('isento:')) erros.push(`${rel}: "${b.nome}" com marcação estranha "${s}"`)
    }
  }
  // dono 27/12: "quem vai explicar é o bonequinho do time". O balão de todo "?" mostra o Timi falando, ao lado do "?" (nunca por cima do botão)
  const aj = readFileSync(join(RAIZ, 'src/telas/Ajuda.tsx'), 'utf8')
  const balao = aj.slice(aj.indexOf('createPortal('), aj.indexOf('document.body)'))
  if (!/import \{ TimiVivo\b[^}]*\} from '\.\/fone\/TimiVivo'/.test(aj) || !/<TimiVivo gesto=\{gesto\} className="aj-ator" \/>/.test(balao) || !balao.includes("'aj-balao aj-com-timi'") || !/<b className="aj-quem">Timi<\/b>/.test(balao))
    erros.push('src/telas/Ajuda.tsx: o balão do "?" tem que mostrar o Timi explicando (TimiVivo + "Timi" em cima da fala)')
  if (!/closest\('button, a, \[role=button\], \.menu-item'\)/.test(aj) || !/left = h\.right \+ 12/.test(aj) || !/left = h\.left - 12 - b\.width/.test(aj) || !/top = h\.bottom \+ 10/.test(aj))
    erros.push('src/telas/Ajuda.tsx: o balão do Timi tem que abrir ao lado ou embaixo do "?", sem tampar o botão')
  return { faltam, erros }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { faltam, erros } = conferirAjuda()
  if (process.argv.includes('--mostrar')) console.log(faltam.join('\n'))
  if (faltam.length || erros.length) {
    console.error(`Trava do "?": ${faltam.length} botão(ões) sem explicação e ${erros.length} erro(s).`)
    for (const x of [...faltam.slice(0, 40).map((x) => 'sem "?": ' + x), ...erros.slice(0, 40)]) console.error(' - ' + x)
    console.error('Botão principal: ponha o "?" nele (<Ajuda chave="…" /> com o texto em src/lib/ajuda). Botão que não é principal (Fechar, Voltar, item de lista, opção de uma fileira): registre em scripts/ajuda-botoes.json com "isento:motivo" ou "grupo:chave".')
    process.exit(1)
  }
  console.log('Trava do "?": todos os botões têm explicação.')
}
