/*
 * Entrega de arquivo (PDF, planilha, agenda) igual em todo o app (revisão de 14/12: "salvar ou gerar relatório não funciona").
 *
 * O que dava errado no celular:
 *  - Montar o PDF leva alguns segundos. Quando ele fica pronto, o iPhone já não conta aquilo como um toque da pessoa
 *    e recusa abrir o "Compartilhar" (erro NotAllowedError). O app então tentava baixar por um link, e no app
 *    instalado na tela inicial do iPhone esse download não faz nada: a pessoa tocava e nada acontecia.
 *  - Alguns botões baixavam por um link fora da página ou apagavam o arquivo cedo demais.
 *
 * Agora: tenta o Compartilhar; se o aparelho recusar por falta de toque, aparece o cartão "Seu arquivo está pronto"
 * com um botão. O toque nesse botão abre o Compartilhar (ou abre o arquivo), e o arquivo nunca se perde.
 * Trava: scripts/travas.mjs (nenhum botão pode voltar a baixar por conta própria).
 */
export type Entrega = 'compartilhado' | 'baixado' | 'cancelado' | 'cartao'

/** Tira um elemento só da tela (não apaga dado nenhum). */
const tirarDaTela = (el: Element | null) => { el?.parentNode?.removeChild(el) }

type Nav = Navigator & { canShare?: (d: ShareData) => boolean }

function baixarPorLink(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nome; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); tirarDaTela(a)
  setTimeout(() => URL.revokeObjectURL(url), 120_000)
}

/** iPhone/iPad (inclusive iPad que se diz Mac) aberto como app da tela inicial: ali o download por link não funciona. */
function appDoIphone(): boolean {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const instalado = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia?.('(display-mode: standalone)').matches
  return ios && instalado
}

/** Cartão com um botão: o toque da pessoa libera o Compartilhar (ou abre o arquivo). */
function cartaoPronto(blob: Blob, nome: string, arq: File | null) {
  tirarDaTela(document.getElementById('entrega-arquivo'))
  const fundo = document.createElement('div')
  fundo.id = 'entrega-arquivo'
  fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-modal', 'true'); fundo.setAttribute('aria-label', 'Arquivo pronto')
  fundo.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:max(16px,env(safe-area-inset-bottom))'
  const caixa = document.createElement('div')
  caixa.style.cssText = 'background:#fff;color:#0f172a;border-radius:16px;padding:18px;max-width:420px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.3);font:15px/1.4 system-ui,sans-serif'
  const t = document.createElement('p'); t.textContent = 'Seu arquivo está pronto'; t.style.cssText = 'margin:0 0 4px;font-weight:700;font-size:17px'
  const n = document.createElement('p'); n.textContent = nome; n.style.cssText = 'margin:0 0 14px;color:#475569;word-break:break-word;font-size:13px'
  const salvar = document.createElement('button'); salvar.type = 'button'; salvar.textContent = 'Salvar ou enviar'
  salvar.style.cssText = 'display:block;width:100%;min-height:48px;border:0;border-radius:12px;background:#103656;color:#fff;font-weight:700;font-size:16px;cursor:pointer'
  const fechar = document.createElement('button'); fechar.type = 'button'; fechar.textContent = 'Fechar'
  fechar.style.cssText = 'display:block;width:100%;min-height:44px;margin-top:8px;border:0;border-radius:12px;background:#f1f5f9;color:#0f172a;font-size:15px;cursor:pointer'
  const sair = () => tirarDaTela(fundo)
  fechar.onclick = sair
  salvar.onclick = async () => {
    const nav = navigator as Nav
    if (arq && nav.canShare?.({ files: [arq] })) {
      try { await nav.share({ files: [arq], title: nome }); sair(); return } catch (e) { if ((e as Error)?.name === 'AbortError') return }
    }
    // sem Compartilhar: abre o arquivo numa aba (no iPhone, dali dá para salvar em Arquivos)
    const url = URL.createObjectURL(blob)
    if (!window.open(url, '_blank')) location.assign(url)
    setTimeout(() => URL.revokeObjectURL(url), 300_000)
    sair()
  }
  caixa.append(t, n, salvar, fechar); fundo.append(caixa); document.body.append(fundo)
  salvar.focus()
}

/** Entrega um arquivo pronto: Compartilhar no celular, download no computador, ou o cartão com botão quando precisa de toque. */
/** `baixar: true` = no computador e no navegador do celular só baixa (sem abrir o Compartilhar); no app do iPhone usa o cartão. */
export async function entregarArquivo(blob: Blob, nome: string, tipo = blob.type || 'application/octet-stream', o: { baixar?: boolean } = {}): Promise<Entrega> {
  const nav = navigator as Nav
  let arq: File | null = null
  try { arq = new File([blob], nome, { type: tipo }) } catch { arq = null }
  if (!o.baixar && arq && nav.share && nav.canShare?.({ files: [arq] })) {
    try { await nav.share({ files: [arq], title: nome }); return 'compartilhado' } catch (e) {
      const erro = (e as Error)?.name
      if (erro === 'AbortError') return 'cancelado'
      // NotAllowedError (passou o tempo do toque) ou outro: o cartão pede um toque novo
      cartaoPronto(blob, nome, arq); return 'cartao'
    }
  }
  if (appDoIphone()) { cartaoPronto(blob, nome, arq); return 'cartao' }
  baixarPorLink(blob, nome)
  return 'baixado'
}
