/*
 * A música do filme da gestão. É tocada pelo próprio aparelho, nota por nota: não usa música de ninguém, então o vídeo pode ir para
 * qualquer rede. Calma no começo, cresce no meio e termina junto com o filme. Quem toca é o AudioContext; as notas são conta pura.
 */
export type Nota = { em: number; dura: number; hz: number; forca: number; jeito: 'cama' | 'tecla' | 'grave' }
const BATIDA = 0.8, COMPASSO = 4 * BATIDA, hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
/** Ré maior, si menor, sol maior e lá maior: quatro acordes, sempre os mesmos. */
const ACORDES = [[50, 57, 62, 66, 69], [47, 54, 62, 66, 71], [43, 50, 59, 62, 67], [45, 52, 61, 64, 69]], DESENHO = [2, 3, 4, 3, 2, 4, 3, 4]
export function notasDaTrilha(total: number): Nota[] {
  const l: Nota[] = [], n = Math.max(1, Math.floor((total - 3) / COMPASSO))
  for (let c = 0; c < n; c++) {
    const a = ACORDES[c % 4], em = c * COMPASSO, cresce = Math.min(1, 0.45 + 0.55 * Math.sin((Math.PI * (c + 0.5)) / n))
    for (const x of a.slice(1, 4)) l.push({ em, dura: COMPASSO + 1.2, hz: hz(x), forca: 0.05 * cresce, jeito: 'cama' })
    l.push({ em, dura: COMPASSO, hz: hz(a[0] - 12), forca: 0.13 * cresce, jeito: 'grave' })
    DESENHO.forEach((i, k) => { if (c === 0 && k % 2) return; l.push({ em: em + (k * BATIDA) / 2, dura: 2.2, hz: hz(a[i] + 12), forca: (k % 4 === 0 ? 0.12 : 0.075) * cresce, jeito: 'tecla' }) })
  }
  // o último acorde fica soando
  const fim = n * COMPASSO; for (const x of [38, 50, 57, 62, 66, 74]) l.push({ em: fim, dura: Math.max(1.5, total - fim), hz: hz(x), forca: 0.07, jeito: x < 45 ? 'grave' : 'tecla' })
  return l
}
export type Trilha = { /** entra na gravação */ saida: MediaStreamTrack[]; tocar: (de: number) => void; parar: () => void; esperar: () => void; seguir: () => void; fechar: () => void }
/** `ouvir` toca na caixa de som; sem isso, só vai para o arquivo. Tem que nascer num toque da pessoa, senão o aparelho fica mudo. */
export function abrirTrilha(total: number, ouvir: boolean): Trilha | null {
  const C = globalThis.AudioContext; if (!C) return null
  const ctx = new C(), geral = ctx.createGain(), aperta = ctx.createDynamicsCompressor(), arquivo = ctx.createMediaStreamDestination(), notas = notasDaTrilha(total)
  // a sala: o eco nasce de um chiado que vai sumindo
  const eco = ctx.createConvolver(), sala = ctx.createBuffer(2, Math.round(ctx.sampleRate * 2.6), ctx.sampleRate), molhado = ctx.createGain(); molhado.gain.value = 0.42
  for (let c = 0; c < 2; c++) { const d = sala.getChannelData(c); for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length) ** 3 }
  eco.buffer = sala; geral.connect(aperta); geral.connect(eco); eco.connect(molhado); molhado.connect(aperta); aperta.connect(arquivo); if (ouvir) aperta.connect(ctx.destination)
  let vivas: OscillatorNode[] = [], relogio: ReturnType<typeof setInterval> | null = null
  const uma = (n: Nota, quando: number) => {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = n.jeito === 'cama' ? 900 : n.jeito === 'grave' ? 400 : 2600; f.connect(g); g.connect(geral)
    const sobe = n.jeito === 'cama' ? 1.1 : n.jeito === 'grave' ? 0.12 : 0.008, fim = quando + n.dura
    g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(n.forca, quando + sobe); if (n.jeito === 'cama') { g.gain.setValueAtTime(n.forca, Math.max(quando + sobe, fim - 1.2)); g.gain.linearRampToValueAtTime(0, fim) } else g.gain.exponentialRampToValueAtTime(0.0004, fim)
    for (const [mult, amp, desafina] of n.jeito === 'tecla' ? [[1, 1, 0], [2, 0.35, 2], [3, 0.12, 0]] : n.jeito === 'cama' ? [[1, 0.6, -5], [1, 0.6, 5]] : [[1, 1, 0]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = n.jeito === 'cama' ? 'triangle' : 'sine'; o.frequency.value = n.hz * mult; o.detune.value = desafina; a.gain.value = amp; o.connect(a); a.connect(f); o.start(quando); o.stop(fim + 0.05); vivas.push(o); o.onended = () => { vivas = vivas.filter((x) => x !== o); a.disconnect() } }
  }
  const parar = () => { if (relogio) clearInterval(relogio); relogio = null; for (const o of vivas) try { o.stop() } catch { /* já parou */ } vivas = []; geral.gain.cancelScheduledValues(0); geral.gain.setValueAtTime(0, ctx.currentTime) }
  return {
    saida: arquivo.stream.getAudioTracks(), parar,
    tocar(de) {
      parar(); void ctx.resume(); const zero = ctx.currentTime + 0.08 - de; let k = notas.findIndex((n) => n.em >= de - 0.05); if (k < 0) k = notas.length
      const g = geral.gain, agora = ctx.currentTime; g.setValueAtTime(0, agora); g.linearRampToValueAtTime(0.9, agora + 0.6); if (total - de > 3) { g.setValueAtTime(0.9, zero + total - 1.8); g.linearRampToValueAtTime(0, zero + total) }
      const poe = () => { while (k < notas.length && zero + notas[k].em < ctx.currentTime + 1.2) { uma(notas[k], Math.max(ctx.currentTime, zero + notas[k].em)); k++ } }
      poe(); relogio = setInterval(poe, 300)
    },
    esperar: () => void ctx.suspend(), seguir: () => void ctx.resume(), fechar() { parar(); void ctx.close() },
  }
}
