/*
 * Proteção contra prints (dono 15/12: "proíba prints de todo o app... a opção de print só quem vai ter é o dono").
 * O Nosso Time é um site: no celular nenhum site consegue impedir nem perceber o print do sistema. O que dá, e está aqui:
 *  - tela branca quando a pessoa sai do app, troca de aba, ou o app perde o foco (menos vídeo do painel e Sala/TV);
 *  - computador: tecla Print, Windows+Shift+S (tecla Windows) e Cmd+Shift+3/4/5 deixam a tela branca, a área de
 *    transferência é trocada por texto vazio e o app pergunta se é para mostrar ao suporte (aoPrint);
 *  - imprimir (Ctrl+P), salvar página (Ctrl+S), copiar, recortar, botão direito e arrastar imagem bloqueados.
 * O dono não tem nada disso. Marca d'água e janela "É para o suporte?" ficam em src/telas/ProtecaoTela.tsx.
 * 27/12 (dono: tela branca "em tudo que é anexo"): abrir o seletor de foto/vídeo/arquivo do celular tira o foco da página,
 * mas não é sair do app. Enquanto o seletor de anexo está aberto, a perda de foco não deixa a tela branca;
 * sair de verdade (página escondida, trocar de app, tela inicial) continua deixando branca. Trava: scripts/travas.mjs.
 */

type Motivo = 'fora' | 'tecla' | 'print'
// motivos ligados agora (objeto simples: nada aqui apaga dado de ninguém)
const motivos: Record<Motivo, boolean> = { fora: false, tecla: false, print: false }
const ouvintes = new Set<(branca: boolean) => void>()
export const telaBranca = () => motivos.fora || motivos.tecla || motivos.print
const avisar = () => ouvintes.forEach((f) => f(telaBranca()))
export const cobrir = (m: Motivo) => { motivos[m] = true; avisar() }
export const descobrir = (m: Motivo) => { if (motivos[m]) { motivos[m] = false; avisar() } }
export function ouvirTelaBranca(f: (branca: boolean) => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } }

/** campo de digitar: ali copiar/colar e o toque longo continuam funcionando */
const ehCampo = (t: EventTarget | null) => t instanceof HTMLElement && Boolean(t.closest('input, textarea, select, [contenteditable="true"]'))
/** telas de TV (Sala de Comando, telão, antessala) ficam abertas enquanto a pessoa usa outra janela: não branqueiam por foco */
const ehTelaDeTv = () => /^#(sala|telao|antessala|tv)\b/.test(location.hash) || Boolean(document.fullscreenElement)

export function apagarAreaDeTransferencia() {
  try { void navigator.clipboard?.writeText(' ').catch(() => undefined) } catch { /* sem permissão: segue */ }
}

/** campo de anexo (foto, vídeo, arquivo): tocar nele, num rótulo dele ou chamar .click()/.showPicker() abre o seletor do sistema */
const ehCampoDeAnexo = (el: unknown): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'file'
const anexoDoToque = (t: EventTarget | null): HTMLInputElement | null => {
  if (!(t instanceof Element)) return null
  if (ehCampoDeAnexo(t)) return t
  const rotulo = t.closest('label')
  const alvo = rotulo ? (rotulo.control ?? rotulo.querySelector('input[type="file"]')) : null
  return ehCampoDeAnexo(alvo) ? alvo : null
}
// seletor de anexo aberto agora (some ao voltar o foco, ao escolher ou ao cancelar)
let escolhendoAnexo = false
export const anexoAberto = () => escolhendoAnexo
const abriuAnexo = () => { escolhendoAnexo = true }
const fechouAnexo = () => { escolhendoAnexo = false }
// .click() e .showPicker() feitos pelo código (botão "Escolher arquivos", foto do perfil) também contam, mesmo fora da página
let embrulhado = false
function embrulharSeletor() {
  if (embrulhado || typeof HTMLInputElement === 'undefined') return
  embrulhado = true
  const proto = HTMLInputElement.prototype
  const clicar = proto.click
  proto.click = function (this: HTMLInputElement) { if (ehCampoDeAnexo(this) && !this.disabled) abriuAnexo(); return clicar.call(this) }
  const mostrar = (proto as { showPicker?: () => void }).showPicker
  if (mostrar) (proto as { showPicker?: () => void }).showPicker = function (this: HTMLInputElement) { if (ehCampoDeAnexo(this) && !this.disabled) abriuAnexo(); return mostrar.call(this) }
}

/** Liga a proteção (não chamar para o dono). Devolve a função que desliga. */
export function ligarProtecao(aoPrint: () => void): () => void {
  const html = document.documentElement
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  html.classList.add('nt-protegido')
  let tFoco: ReturnType<typeof setTimeout> | undefined
  embrulharSeletor()
  const sair = () => { clearTimeout(tFoco); cobrir('fora') }
  const voltar = () => { clearTimeout(tFoco); tFoco = setTimeout(() => { if (document.visibilityState === 'visible' && document.hasFocus()) { fechouAnexo(); descobrir('fora'); descobrir('tecla') } }, 120) }
  // página escondida é sair de verdade, mesmo com o seletor de anexo aberto
  const visib = () => (document.visibilityState === 'hidden' ? sair() : voltar())
  const blur = () => {
    // clicar num vídeo do painel (iframe) tira o foco da página: não é sair do app
    // abrir o seletor de foto/vídeo/arquivo (Fototeca, câmera, Arquivos) também não é sair do app
    setTimeout(() => { if (escolhendoAnexo || document.activeElement?.tagName === 'IFRAME' || ehTelaDeTv()) return; if (!document.hasFocus()) sair() }, 0)
  }
  const tocouAnexo = (e: Event) => { if (anexoDoToque(e.target)) abriuAnexo() }
  const anexoTerminou = (e: Event) => { if (ehCampoDeAnexo(e.target)) fechouAnexo() }
  const tentouPrint = () => { cobrir('print'); apagarAreaDeTransferencia(); aoPrint() }
  const teclaDesce = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey
    if (e.key === 'PrintScreen') { e.preventDefault(); tentouPrint(); return }
    if (e.metaKey && e.shiftKey && ['3', '4', '5', '#', '$', '%'].includes(e.key)) { e.preventDefault(); tentouPrint(); return }
    // Windows+Shift+S (recorte) começa pela tecla Windows: branca enquanto ela estiver apertada.
    // No Mac o Cmd é usado o tempo todo; ali a tela fica branca só com Cmd+Shift (começo do Cmd+Shift+3/4/5).
    if (mac ? (e.metaKey && e.shiftKey) : (e.key === 'Meta' || e.key === 'OS')) { cobrir('tecla'); return }
    if (!e.metaKey) descobrir('tecla')
    if (mod && (k === 'p' || k === 's')) { e.preventDefault(); e.stopPropagation(); return }
  }
  const teclaSobe = (e: KeyboardEvent) => {
    if (e.key === 'PrintScreen') { e.preventDefault(); tentouPrint(); return } // no Windows o Print só chega ao soltar
    if (e.key === 'Meta' || e.key === 'OS' || e.key === 'Shift') descobrir('tecla')
  }
  // a ferramenta de print do sistema pode "engolir" o soltar da tecla: um toque ou clique devolve a tela
  const toque = () => descobrir('tecla')
  const bloquear = (e: Event) => { if (!ehCampo(e.target)) e.preventDefault() }
  const copiar = (e: ClipboardEvent) => { if (!ehCampo(e.target)) { e.preventDefault(); e.clipboardData?.setData('text/plain', '') } }
  const arrastar = (e: DragEvent) => { if (e.target instanceof HTMLImageElement || e.target instanceof HTMLAnchorElement) e.preventDefault() }
  const imprimir = () => cobrir('fora')
  const posImprimir = () => descobrir('fora')
  document.addEventListener('visibilitychange', visib)
  addEventListener('blur', blur); addEventListener('focus', voltar); addEventListener('pagehide', sair); addEventListener('pageshow', voltar)
  addEventListener('keydown', teclaDesce, true); addEventListener('keyup', teclaSobe, true); addEventListener('pointerdown', toque, true)
  document.addEventListener('click', tocouAnexo, true); document.addEventListener('change', anexoTerminou, true); document.addEventListener('cancel', anexoTerminou, true)
  document.addEventListener('copy', copiar, true); document.addEventListener('cut', copiar, true)
  document.addEventListener('contextmenu', bloquear, true); document.addEventListener('dragstart', arrastar, true)
  addEventListener('beforeprint', imprimir); addEventListener('afterprint', posImprimir)
  return () => {
    html.classList.remove('nt-protegido'); clearTimeout(tFoco); motivos.fora = motivos.tecla = motivos.print = false; avisar()
    document.removeEventListener('visibilitychange', visib)
    removeEventListener('blur', blur); removeEventListener('focus', voltar); removeEventListener('pagehide', sair); removeEventListener('pageshow', voltar)
    removeEventListener('keydown', teclaDesce, true); removeEventListener('keyup', teclaSobe, true); removeEventListener('pointerdown', toque, true)
    document.removeEventListener('click', tocouAnexo, true); document.removeEventListener('change', anexoTerminou, true); document.removeEventListener('cancel', anexoTerminou, true); fechouAnexo()
    document.removeEventListener('copy', copiar, true); document.removeEventListener('cut', copiar, true)
    document.removeEventListener('contextmenu', bloquear, true); document.removeEventListener('dragstart', arrastar, true)
    removeEventListener('beforeprint', imprimir); removeEventListener('afterprint', posImprimir)
  }
}

/** Foto só da parte da tela que a pessoa está vendo (sem a janela do suporte nem a tela branca). */
export async function fotoDaTela(): Promise<Blob> {
  const { default: html2canvas } = await import('html2canvas-pro')
  const c = await html2canvas(document.body, {
    x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: innerWidth, windowHeight: innerHeight,
    scale: Math.min(2, devicePixelRatio || 1), useCORS: true, logging: false,
    ignoreElements: (el) => el.hasAttribute('data-sem-foto'),
  })
  return new Promise<Blob>((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não deu para tirar a foto da tela.'))), 'image/jpeg', 0.8))
}
