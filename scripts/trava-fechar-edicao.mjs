// Dono 27/12 (fotos): "Esse botão de fechar está bugado! Corrija e trave", "Cancelar tbm". Na janela Editar o resumo da reunião (e a análise),
// o X, o Cancelar e o Esc não fechavam: a janela e a apresentação atrás dela tinham a mesma key, e o React deixava a janela presa na tela.
// Roda dentro das travas gerais. Sozinho: node scripts/trava-fechar-edicao.mjs
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function conferirFecharEdicao(raiz) {
  const ler = (f) => readFileSync(raiz + f, 'utf8'), p = []
  const an = ler('src/telas/AnaliseIA.tsx'), ed = ler('src/telas/EditarIA.tsx'), ap = ler('src/telas/Apresentacao.tsx')
  const jan = ed.slice(ed.indexOf('export function JanelaEditar'), ed.indexOf('\nfunction Linhas'))
  // calcula as duas keys de verdade, em toda combinação de aba e janela
  const chave = (nome) => { const l = [...an.matchAll(new RegExp(`<${nome} key=\\{([^{}]+)\\}`, 'g'))]; return l.length === 1 ? new Function('editando', 'aba', 'a', `return ${l[0][1]}`) : null }
  const kEd = chave('JanelaEditar'), kAp = chave('ApresViva'), abas = ['analise', 'reuniao']
  if (!kEd || !kAp) p.push('não achei a key da janela de editar ou da apresentação')
  else if (abas.some((e) => abas.some((b) => kEd(e, b, { id: 'x1' }) === kAp(e, b, { id: 'x1' })))) p.push('a janela de editar tem a mesma key da apresentação atrás dela')
  if (!/aria-label="Fechar" onClick=\{tentarSair\}/.test(jan)) p.push('o X não fecha')
  if (!/onClick=\{tentarSair\}>\{conf === 'sair' \? 'Sair sem salvar' : 'Cancelar'\}/.test(jan)) p.push('o Cancelar não fecha')
  if (!/sairRef\.current\(\)/.test(jan)) p.push('o Esc não fecha')
  if (!/if \(mudou && conf !== 'sair'\) \{ setConf\('sair'\); return \} sair\(\) \}/.test(jan)) p.push('fechar não sai da janela, ou não avisa do texto sem salvar')
  if (!/fechar=\{\(\) => setEditando\(null\)\} \/>/.test(an) || !/fechar=\{\(\) => setEd\(null\)\} \/>/.test(ap)) p.push('a tela que abre a janela não a fecha')
  return p
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = conferirFecharEdicao(fileURLToPath(new URL('../', import.meta.url)))
  console.log(p.length ? 'FALHOU: ' + p.join('; ') : 'X, Cancelar e Esc fecham a janela de editar.')
  if (p.length) process.exit(1)
}
