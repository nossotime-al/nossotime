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
 * 27/12, 17h42 (dono, Android: "toda vez que clico nele aquela tela branca volta"): em celular e tablet, sair, voltar,
 * abrir, fechar ou perder o foco NUNCA deixa a tela branca. Lá ela não impedia print nenhum e, na volta, o Android mostra
 * o app sem devolver o foco à página (document.hasFocus() falso): a tela ficava branca parada. O branco ao sair e o da
 * tecla Windows/Cmd valem só no computador. Trava: scripts/trava-tela-branca.mjs.
 */

/** celular ou tablet, também com "site para computador" ligado (sem Android no nome) e iPad que se diz Mac */
export function aparelhoDeToque(): boolean {
  const ua = navigator.userAgent
  if (/Android|iPhone|iPad|iPod|Mobile|SamsungBrowser/i.test(ua)) return true
  if (!(navigator.maxTouchPoints > 0)) return false
  return /Macintosh/.test(ua) || (!/Windows|CrOS/.test(ua) && Boolean(window.matchMedia?.('(pointer: coarse)').matches))
}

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
/*
 * Janelas do próprio celular que o app abre (27/12, dono: "corrija e trave de uma vez"): anexo, câmera, Fototeca,
 * compartilhar (Mandar link), permissões (câmera, microfone, localização, avisos), colar, alertas e impressão.
 * Elas tiram o foco da página, mas não são sair do app: enquanto uma delas está aberta, a perda de foco não deixa
 * a tela branca. Sair de verdade (página escondida, outro app, tela inicial) continua deixando branca.
 * Toda função do navegador que abre janela do sistema passa por JANELAS_DO_SISTEMA; a trava em scripts/travas.mjs
 * reprova o código que usar uma função de janela que não esteja nesta lista.
 */
// janelas abertas agora que terminam sozinhas (compartilhar, permissão) e janelas que valem até o foco voltar (anexo, alerta)
let janelasAbertas = 0
let ateOFocoVoltar = false
export const janelaDoSistemaAberta = () => janelasAbertas > 0 || ateOFocoVoltar
export const anexoAberto = janelaDoSistemaAberta
const abriuAteFoco = () => { ateOFocoVoltar = true }
const focoVoltou = () => { ateOFocoVoltar = false }
const abriuAnexo = abriuAteFoco
const fechouAnexo = focoVoltou
/** guarda a janela aberta enquanto a promessa não termina (com folga, para o foco voltar antes) */
function enquantoAberta<T>(f: () => T): T {
  janelasAbertas++
  let fechou = false
  const fechar = () => { if (fechou) return; fechou = true; setTimeout(() => { janelasAbertas = Math.max(0, janelasAbertas - 1) }, 400) }
  try {
    const r = f()
    if (r && typeof (r as { then?: unknown }).then === 'function') { (r as unknown as Promise<unknown>).then(fechar, fechar); return r }
    fechar(); return r
  } catch (e) { fechar(); throw e }
}

type Fn = (...a: never[]) => unknown
/** as funções do navegador que abrem janela do sistema; cada uma diz onde mora e como embrulhar */
export const JANELAS_DO_SISTEMA = [
  'navigator.share', 'navigator.mediaDevices.getUserMedia', 'navigator.mediaDevices.getDisplayMedia',
  'navigator.geolocation.getCurrentPosition', 'navigator.geolocation.watchPosition',
  'navigator.clipboard.read', 'navigator.clipboard.readText', 'navigator.credentials.get', 'navigator.credentials.create',
  'navigator.contacts.select', 'Notification.requestPermission', 'DeviceOrientationEvent.requestPermission', 'DeviceMotionEvent.requestPermission',
  'showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker', 'alert', 'confirm', 'prompt', 'print',
  'HTMLInputElement.click', 'HTMLInputElement.showPicker',
] as const

let embrulhado = false
function embrulhar(dono: unknown, nome: string, como: (orig: Fn) => Fn) {
  try {
    const o = dono as Record<string, unknown> | null | undefined
    const orig = o?.[nome]
    if (typeof orig !== 'function') return
    const novo = como(orig as Fn)
    try { o![nome] = novo } catch { /* só leitura */ }
    if (o![nome] !== novo) Object.defineProperty(o, nome, { value: novo, configurable: true, writable: true })
  } catch { /* navegador sem essa função: segue */ }
}
function embrulharSeletor() {
  if (embrulhado || typeof window === 'undefined') return
  embrulhado = true
  const nav = navigator as unknown as Record<string, unknown>
  const g = globalThis as unknown as Record<string, unknown>
  const porPromessa = (orig: Fn) => function (this: unknown, ...a: never[]) { return enquantoAberta(() => orig.apply(this, a)) }
  // a localização responde por função: a janela fecha na primeira resposta (ou em 1 min, se nada vier)
  const porResposta = (orig: Fn) => function (this: unknown, ok?: (...x: unknown[]) => void, erro?: (...x: unknown[]) => void, ...resto: never[]) {
    janelasAbertas++
    let fechou = false
    const fechar = () => { if (fechou) return; fechou = true; clearTimeout(t); setTimeout(() => { janelasAbertas = Math.max(0, janelasAbertas - 1) }, 400) }
    const t = setTimeout(fechar, 60000)
    try {
      return orig.call(this, ((...x: unknown[]) => { fechar(); ok?.(...x) }) as never, ((...x: unknown[]) => { fechar(); erro?.(...x) }) as never, ...resto)
    } catch (e) { fechar(); throw e }
  }
  // alerta, confirmação, pergunta e impressão travam a página: valem até o foco voltar (e um pouco depois)
  const porFoco = (orig: Fn) => function (this: unknown, ...a: never[]) {
    abriuAteFoco()
    try { return orig.apply(this, a) } finally { setTimeout(focoVoltou, 1500) }
  }
  embrulhar(nav, 'share', porPromessa)
  embrulhar(nav.mediaDevices, 'getUserMedia', porPromessa); embrulhar(nav.mediaDevices, 'getDisplayMedia', porPromessa)
  embrulhar(nav.geolocation, 'getCurrentPosition', porResposta); embrulhar(nav.geolocation, 'watchPosition', porResposta)
  embrulhar(nav.clipboard, 'read', porPromessa); embrulhar(nav.clipboard, 'readText', porPromessa)
  embrulhar(nav.credentials, 'get', porPromessa); embrulhar(nav.credentials, 'create', porPromessa)
  embrulhar(nav.contacts, 'select', porPromessa)
  embrulhar(g.Notification, 'requestPermission', porPromessa)
  embrulhar(g.DeviceOrientationEvent, 'requestPermission', porPromessa); embrulhar(g.DeviceMotionEvent, 'requestPermission', porPromessa)
  embrulhar(g, 'showOpenFilePicker', porPromessa); embrulhar(g, 'showSaveFilePicker', porPromessa); embrulhar(g, 'showDirectoryPicker', porPromessa)
  embrulhar(g, 'alert', porFoco); embrulhar(g, 'confirm', porFoco); embrulhar(g, 'prompt', porFoco); embrulhar(g, 'print', porFoco)
  // .click() e .showPicker() feitos pelo código (botão "Escolher arquivos", foto do perfil) também contam, mesmo fora da página
  if (typeof HTMLInputElement !== 'undefined') {
    const proto = HTMLInputElement.prototype
    embrulhar(proto, 'click', (clicar) => function (this: HTMLInputElement) { if (ehCampoDeAnexo(this) && !this.disabled) abriuAnexo(); return clicar.call(this) })
    embrulhar(proto, 'showPicker', (mostrar) => function (this: HTMLInputElement) { if (!this.disabled) abriuAnexo(); return mostrar.call(this) })
  }
}

/** Liga a proteção (não chamar para o dono). Devolve a função que desliga. */
export function ligarProtecao(aoPrint: () => void): () => void {
  const html = document.documentElement
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  html.classList.add('nt-protegido')
  let tFoco: ReturnType<typeof setTimeout> | undefined
  embrulharSeletor()
  // único lugar que cobre por "fora": celular e tablet nunca ficam brancos ao sair, voltar ou perder o foco
  const deToque = aparelhoDeToque()
  const sair = () => { clearTimeout(tFoco); if (!deToque) cobrir('fora') }
  const voltar = () => { clearTimeout(tFoco); tFoco = setTimeout(() => { if (document.visibilityState === 'visible' && document.hasFocus()) { fechouAnexo(); descobrir('fora'); descobrir('tecla') } }, 120) }
  // página escondida é sair de verdade, mesmo com o seletor de anexo aberto
  const visib = () => (document.visibilityState === 'hidden' ? sair() : voltar())
  const blur = () => {
    // clicar num vídeo do painel (iframe) tira o foco da página: não é sair do app
    // abrir uma janela do celular (anexo, câmera, compartilhar, permissão, alerta) também não é sair do app
    setTimeout(() => { if (janelaDoSistemaAberta() || document.activeElement?.tagName === 'IFRAME' || ehTelaDeTv()) return; if (!document.hasFocus()) sair() }, 0)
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
    if (mac ? (e.metaKey && e.shiftKey) : (e.key === 'Meta' || e.key === 'OS')) { if (!deToque) cobrir('tecla'); return }
    if (!e.metaKey) descobrir('tecla')
    if (mod && (k === 'p' || k === 's')) { e.preventDefault(); e.stopPropagation(); return }
  }
  const teclaSobe = (e: KeyboardEvent) => {
    if (e.key === 'PrintScreen') { e.preventDefault(); tentouPrint(); return } // no Windows o Print só chega ao soltar
    if (e.key === 'Meta' || e.key === 'OS' || e.key === 'Shift') descobrir('tecla')
  }
  // a ferramenta de print do sistema pode "engolir" o soltar da tecla, e a volta do foco pode não chegar: um toque ou clique devolve a tela
  const toque = () => { descobrir('tecla'); descobrir('fora') }
  const bloquear = (e: Event) => { if (!ehCampo(e.target)) e.preventDefault() }
  const copiar = (e: ClipboardEvent) => { if (!ehCampo(e.target)) { e.preventDefault(); e.clipboardData?.setData('text/plain', '') } }
  const arrastar = (e: DragEvent) => { if (e.target instanceof HTMLImageElement || e.target instanceof HTMLAnchorElement) e.preventDefault() }
  const imprimir = sair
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
