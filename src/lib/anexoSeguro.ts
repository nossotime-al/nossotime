/*
 * Anexo só para quem pode ver (dono 27/12: "Publicar e corrigir"). O mesmo arquivo está no Nosso Time, no Time em Campo e no Time ADM.
 *
 * Os arquivos de nossotime/ e orgaos/ no Storage não abrem mais por link: o servidor (função anexoSeguro) entrega o arquivo
 * só depois de conferir o crachá da pessoa (mesmo cliente, secretaria, conversa). Os endereços já guardados no banco continuam
 * iguais; este módulo troca cada um, na hora de mostrar, pelo arquivo que o servidor entregou. Assim nenhuma tela muda:
 * foto (<img>, fundo de cartão), áudio, PDF aberto pelo toque, download e o fetch dos relatórios em PDF passam por aqui.
 * Vale para todos os aparelhos e navegadores (só usa recursos comuns: fetch, Blob e URL.createObjectURL).
 * Trava: scripts/trava-anexo.mjs (nenhum envio novo pode gravar link com chave, e este módulo tem que estar ligado).
 */
export const URL_ANEXO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/anexoSeguro'
const BUCKET = 'timeoperacao-eb6d2.firebasestorage.app'
const PROTEGIDO = /^(nossotime|orgaos)\//

/** Caminho no Storage de um endereço do Firebase (com ou sem chave), só se for anexo protegido. */
export function caminhoDoAnexo(u: unknown): string | null {
  if (typeof u !== 'string' || !u.startsWith('https://firebasestorage.googleapis.com/')) return null
  const m = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?#]+)/.exec(u)
  if (!m) return null
  try { const c = decodeURIComponent(m[1]); return PROTEGIDO.test(c) ? c : null } catch { return null }
}
/** Endereço sem chave para guardar no banco depois de enviar o arquivo (no lugar de getDownloadURL). */
export const enderecoSemChave = (caminho: string) => `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(caminho)}?alt=media`

let pegarCracha: () => Promise<string | null> = async () => null
const blobs = new Map<string, Promise<Blob>>()
const locais = new Map<string, Promise<string>>()
const falhas = new WeakSet<Promise<unknown>>()
let fetchOriginal: typeof fetch = (...a) => fetch(...a)

/** O arquivo, pedido ao servidor com o crachá de quem está no app (guardado na memória da aba). */
export function arquivoDoAnexo(caminho: string): Promise<Blob> {
  let p = blobs.get(caminho)
  if (!p || falhas.has(p)) { // o que falhou é pedido de novo na próxima vez
    p = (async () => {
      const t = await pegarCracha()
      if (!t) throw new Error('Entre no app para ver o arquivo.')
      const r = await fetchOriginal(`${URL_ANEXO}?p=${encodeURIComponent(caminho)}`, { headers: { Authorization: `Bearer ${t}` } })
      if (!r.ok) throw Object.assign(new Error(r.status === 403 ? 'Você não tem acesso a este arquivo.' : 'Não consegui abrir o arquivo agora.'), { barrado: r.status === 403 || r.status === 401 })
      return r.blob()
    })()
    blobs.set(caminho, p)
    const este = p
    este.catch(() => falhas.add(este))
  }
  return p
}
/** Link antigo ainda com chave: serve de reserva só se o servidor não respondeu (nunca quando ele barrou a pessoa). */
const reserva = (e: unknown, original: string) => !(e as { barrado?: boolean })?.barrado && /[?&]token=/.test(original)
/** Endereço local (blob:) do anexo, para pôr numa foto, áudio ou janela. */
export function enderecoLocal(caminho: string): Promise<string> {
  let p = locais.get(caminho)
  if (!p || falhas.has(p)) {
    p = arquivoDoAnexo(caminho).then((b) => URL.createObjectURL(b))
    locais.set(caminho, p)
    const este = p
    este.catch(() => falhas.add(este))
  }
  return p
}

/* ------------------------------------------------------------------ a ligação, uma vez, antes da primeira tela */
let ligado = false
let entregar: ((b: Blob, nome: string) => unknown) | null = null
export function ligarAnexoSeguro(cracha: () => Promise<string | null>, o: { baixar?: (b: Blob, nome: string) => unknown } = {}) {
  pegarCracha = cracha
  entregar = o.baixar ?? null
  if (ligado || typeof window === 'undefined') return
  ligado = true
  fetchOriginal = window.fetch.bind(window)

  // 1. fetch (relatório em PDF, "Baixar tudo", conferência de foto): responde com o arquivo do servidor
  window.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : (entrada as Request).url
    const c = caminhoDoAnexo(u)
    if (!c || (init?.method && init.method !== 'GET')) return fetchOriginal(entrada as RequestInfo, init)
    try { const b = await arquivoDoAnexo(c); return new Response(b, { status: 200, headers: { 'Content-Type': b.type || 'application/octet-stream' } }) }
    catch (e) { return reserva(e, u) ? fetchOriginal(entrada as RequestInfo, init) : new Response(null, { status: 403 }) }
  }) as typeof fetch

  // 2. src de foto, áudio e vídeo (pelo React, por new Image() ou por setAttribute): troca pelo arquivo do servidor
  const trocar = (el: Element, valor: string, gravar: (v: string) => void) => {
    const c = caminhoDoAnexo(valor)
    if (!c) return false
    el.setAttribute('data-anexo', c)
    void enderecoLocal(c).then((l) => { if (el.getAttribute('data-anexo') === c) gravar(l) }).catch((e) => { if (reserva(e, valor) && el.getAttribute('data-anexo') === c) gravar(valor) })
    return true
  }
  for (const Tipo of [HTMLImageElement, HTMLMediaElement, HTMLSourceElement]) {
    const d = Object.getOwnPropertyDescriptor(Tipo.prototype, 'src')
    if (!d?.set || !d.get) continue
    Object.defineProperty(Tipo.prototype, 'src', {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(this: Element, v: string) { if (!trocar(this, String(v), (l) => d.set!.call(this, l))) { this.removeAttribute('data-anexo'); d.set!.call(this, v) } },
    })
  }
  const setAttr = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (this: Element, nome: string, valor: string) {
    if (nome.toLowerCase() === 'src' && (this instanceof HTMLImageElement || this instanceof HTMLMediaElement || this instanceof HTMLSourceElement)) {
      if (trocar(this, String(valor), (l) => setAttr.call(this, 'src', l))) return
      this.removeAttribute('data-anexo')
    }
    return setAttr.call(this, nome, valor)
  }

  // 3. foto como fundo de cartão (style="background-image: url(...)")
  const fundo = (el: HTMLElement) => {
    const bg = el.style.backgroundImage
    const m = bg && /url\(["']?(https:\/\/firebasestorage\.googleapis\.com\/[^"')]+)["']?\)/.exec(bg)
    const c = m && caminhoDoAnexo(m[1])
    if (!c) return
    void enderecoLocal(c).then((l) => { if (el.style.backgroundImage === bg) el.style.backgroundImage = `url("${l}")` }).catch(() => undefined) // o link antigo fica como estava
  }
  const varrer = (raiz: ParentNode) => raiz.querySelectorAll?.<HTMLElement>('[style*="firebasestorage.googleapis.com"]').forEach(fundo)
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'attributes' && m.target instanceof HTMLElement) fundo(m.target)
      else m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) { if (n.style?.backgroundImage) fundo(n); varrer(n) } })
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })
  varrer(document)

  // 4. abrir o anexo pelo toque (link para o PDF ou a foto) e por window.open
  const abrir = (c: string, baixar?: string, original = '') => {
    if (baixar && entregar) { void arquivoDoAnexo(c).then((b) => entregar!(b, baixar)).catch(() => undefined); return null } // salvar pelo jeito do app (iPhone incluso)
    const w = abrirOriginal('', '_blank') // abre já no toque (o iPhone barra janela aberta depois)
    void enderecoLocal(c).then((l) => { if (w) { try { w.opener = null } catch { /* */ } w.location.href = l } else location.assign(l) })
      .catch((e) => { if (reserva(e, original) && w) w.location.href = original; else w?.close() })
    return w
  }
  const abrirOriginal = window.open.bind(window)
  window.open = ((u?: string | URL, alvo?: string, jeito?: string) => {
    const c = caminhoDoAnexo(typeof u === 'string' ? u : u?.href)
    return c ? abrir(c, undefined, String(typeof u === 'string' ? u : u?.href)) : abrirOriginal(u, alvo, jeito)
  }) as typeof window.open
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    const c = a && caminhoDoAnexo(a.href)
    if (!c) return
    e.preventDefault()
    abrir(c, a.hasAttribute('download') ? a.getAttribute('download') || 'arquivo' : undefined, a.href)
  })
}
