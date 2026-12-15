// Trava de comportamento (14/12, "salvar ou gerar relatório não funciona"): roda a entrega de arquivo de verdade,
// com um celular de mentira, e confere os 4 casos. Devolve a lista do que deu errado (vazia = tudo certo).
import { stripTypeScriptTypes } from 'node:module'
export async function conferirEntrega(fonte) {
  const erros = []
  const cenario = async (nome, { share, canShare = true, iphoneApp = false, baixar = false }, esperado, confere) => {
    const anexados = [], cliques = []
    const el = (tag) => { const e = { tag, style: {}, children: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v }, append(...c) { this.children.push(...c) }, remove() { const i = anexados.indexOf(this); if (i >= 0) anexados.splice(i, 1) }, focus() {}, click() { cliques.push(this) } }; return e }
    const document = { createElement: el, getElementById: (id) => anexados.find((x) => x.id === id) ?? null, body: { appendChild: (x) => anexados.push(x), append: (x) => anexados.push(x) } }
    const navigator = { userAgent: iphoneApp ? 'iPhone' : 'Linux', platform: '', maxTouchPoints: iphoneApp ? 5 : 0, standalone: iphoneApp,
      canShare: canShare ? () => true : undefined, share: share ?? undefined }
    const URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} }
    const ctx = { document, navigator, URL, File: class { constructor(p, n, o) { this.name = n; this.type = o?.type } }, matchMedia: () => ({ matches: false }), setTimeout: () => 0, window: { open: () => ({}) }, location: { assign() {} } }
    let f
    try { f = new Function(...Object.keys(ctx), stripTypeScriptTypes(fonte.replace(/^export /gm, '')) + '\nreturn entregarArquivo')(...Object.values(ctx)) } catch (e) { erros.push('não deu para montar a entrega: ' + e.message); return }
    let r; try { r = await f({ type: 'application/pdf' }, 'Relatorio.pdf', 'application/pdf', { baixar }) } catch (e) { erros.push(`${nome}: deu erro (${e.message})`); return }
    if (r !== esperado) erros.push(`${nome}: esperado "${esperado}", veio "${r}"`)
    const msg = confere?.({ anexados, cliques }); if (msg) erros.push(`${nome}: ${msg}`)
  }
  const recusa = async () => { const e = new Error('sem toque'); e.name = 'NotAllowedError'; throw e }
  await cenario('iPhone recusa o Compartilhar porque o PDF demorou', { share: recusa }, 'cartao',
    ({ anexados }) => (anexados.some((x) => x.id === 'entrega-arquivo') ? '' : 'o cartão "Seu arquivo está pronto" não apareceu'))
  await cenario('Compartilhar funcionou', { share: async () => {} }, 'compartilhado')
  await cenario('Pessoa fechou o Compartilhar', { share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e } }, 'cancelado')
  await cenario('Computador sem Compartilhar baixa o arquivo', { canShare: false }, 'baixado',
    ({ cliques, anexados }) => (cliques.length === 1 && cliques[0].download === 'Relatorio.pdf' ? '' : 'o download não aconteceu'))
  await cenario('App do iPhone na tela inicial sem Compartilhar', { canShare: false, iphoneApp: true }, 'cartao')
  await cenario('Só baixar (agenda, planilha) no app do iPhone', { share: async () => {}, iphoneApp: true, baixar: true }, 'cartao')
  return erros
}
