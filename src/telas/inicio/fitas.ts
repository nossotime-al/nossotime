/*
 * Fitas soltas (Dados públicos): a tela diz por onde cada fita passa, e aqui elas correm de um desenho para o outro.
 * O traço e as luzes são os mesmos das páginas 2 e 3 (cenaPalco.ts).
 */
import { faixa, lim, mix, N, pulsos, suave, type Ponto } from './cenaPalco'

export type Fita = { id: string; /** cor: nome de um [data-corfita] da tela */ cor: string; pts: Ponto[] }
export type Fitas = { ir: (l: Fita[], W: number, H: number) => void; fim: () => void }

/** Passa uma curva macia pelos pontos dados e devolve os N pontos da fita. */
export function porOnde(p: Ponto[]): Ponto[] {
  return Array.from({ length: N }, (_, j) => {
    const t = (j / (N - 1)) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(t)), k = t - i, a = p[i], b = p[i + 1], q = k * k * (3 - 2 * k)
    return [mix(a[0], b[0], k), mix(a[1], b[1], q), mix(a[2], b[2], q), mix(a[3], b[3], k)] as Ponto
  })
}

export function criarFitas(raiz: HTMLElement): Fitas {
  const [brilho, base, luz] = ['.ini-brilho', '.ini-fitas', '.ini-luz'].map((s) => raiz.querySelector<HTMLCanvasElement>(s)!)
  const [cb, cf, cl] = [brilho, base, luz].map((c) => c.getContext('2d')!)
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches
  let alvo: Fita[] = [], de = new Map<string, Ponto[]>(), agora = new Map<string, Ponto[]>()
  let ja = '', W = 0, H = 0, D = 1, t0 = 0, mexendo = false, corDe = new Map<string, string>(), texto = 'white'
  const cores = () => { corDe = new Map([...raiz.querySelectorAll<HTMLElement>('[data-corfita]')].map((e) => [e.dataset.corfita!, getComputedStyle(e).color])); texto = getComputedStyle(raiz).color; mexendo = true }
  function desenhar(t: number) {
    const k = parado ? 9 : (t - t0) / 1.05, novo = new Map<string, Ponto[]>()
    cf.setTransform(D, 0, 0, D, 0, 0); cf.clearRect(0, 0, W, H); cb.clearRect(0, 0, brilho.width, brilho.height)
    alvo.forEach((f, i) => {
      const v = de.get(f.id), kk = suave(k * 1.2 - i * 0.03)
      const pts = kk >= 1 ? f.pts : v ? f.pts.map((b, j) => { const a = v[j]; return [mix(a[0], b[0], kk), mix(a[1], b[1], kk), mix(a[2], b[2], kk), mix(a[3], b[3], kk)] as Ponto })
        // fita nova nasce da esquerda para a direita
        : f.pts.map((b, j) => [b[0], b[1], b[2], b[3] * lim(kk * 2.4 - (j / N) * 1.4)] as Ponto)
      novo.set(f.id, pts)
      const c = corDe.get(f.cor) ?? texto; faixa(cb, pts, c, 0.25, 2.5); faixa(cf, pts, c, 1, 1)
    })
    agora = novo
    return k * 1.2 - alvo.length * 0.03 < 1
  }
  let raf = 0, ultima = 0
  const quadro = (ms: number) => {
    raf = requestAnimationFrame(quadro); if (document.hidden || !W) return
    const t = ms / 1000
    if (mexendo) mexendo = desenhar(t)
    if (!parado && t - ultima > 0.03) { ultima = t; cl.setTransform(D, 0, 0, D, 0, 0); cl.clearRect(0, 0, W, H); pulsos(cl, agora.values(), t, texto) }
  }
  raf = requestAnimationFrame(quadro)
  const mo = new MutationObserver(() => setTimeout(cores, 60)); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ap', 'data-tema-banco', 'style', 'class'] })
  return {
    ir: (l, w, h) => {
      // o mesmo desenho de novo (chegou dado que não muda nada aqui): não recomeça o movimento
      const novo = JSON.stringify([w, h, l]); if (novo === ja) return; ja = novo
      const mudou = W && (w !== W || h !== H); W = w; H = h
      D = Math.min(2, (devicePixelRatio || 1) * (raiz.getBoundingClientRect().width / (raiz.clientWidth || 1) || 1))
      for (const c of [base, luz]) { const a = Math.round(W * D), b = Math.round(H * D); if (c.width !== a || c.height !== b) { c.width = a; c.height = b } }
      brilho.width = Math.ceil(W / 4); brilho.height = Math.ceil(H / 4)
      de = agora; alvo = l; cores(); t0 = performance.now() / 1000 - (mudou ? 9 : 0)
    },
    fim: () => { cancelAnimationFrame(raf); mo.disconnect() },
  }
}
