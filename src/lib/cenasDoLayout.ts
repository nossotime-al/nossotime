/*
 * A animação do Atualizar com a cara de cada layout, só na tela grande (dono 29/12 11h32: "a próxima animação que vai substituir a Órbita na
 * tela grande vai ser conforme o tema que está o layout escolhido"). Uma cena por layout; o começo e o fim com o nome ficam em cenasAtualizar.ts.
 */
import { BR, SUAVE, VD, VM, cl, css, entre, f, io, mix, out, parte, type Cor, type Pincel } from './cenasAtualizar'
import type { Estilo } from './estilo'

const TAU = Math.PI * 2, PARTES = ['Comandos', 'Reuniões', 'Painel']
/** Quanto a parte i de n já andou, de 0 a 1. */
const vezDe = (k: number, i: number, n: number, junto = 1.6) => cl((k * (n + junto - 1) - i) / junto)
/** t em segundos; feito de 0 a 1 quando termina; num é a força do número, que sai antes do resto. */
type Desenho = (t: number, feito: number, num: number) => void

export function cenasDoLayout({ g, W, H, AZ, OU, luz, fita, txt, numero }: Pincel): Record<Estilo, Desenho> {
  const CX = W / 2, M = W * .07, entra = (t: number) => f(t, .15, .45)
  const caixa = (x: number, y: number, w: number, h: number, c: Cor, a: number, borda = .5) => { if (w <= 0 || h <= 0) return; g.save(); g.beginPath(); g.roundRect(x, y, w, h, 14); g.fillStyle = css(c, .16 * a); g.fill(); g.lineWidth = 2.5; g.strokeStyle = css(c, borda * a); g.stroke(); g.restore() }
  const arco = (x: number, y: number, r: number, a0: number, a1: number, ry = r): [number, number][] => Array.from({ length: 49 }, (_, j) => { const a = mix(a0, a1, j / 48); return [x + Math.cos(a) * r, y + Math.sin(a) * ry] })
  const curva = (x0: number, y0: number, x1: number, y1: number, ate: number): [number, number][] => Array.from({ length: 33 }, (_, j) => { const q = j / 32 * ate; return [mix(x0, x1, q), mix(y0, y1, io(q))] })
  const ponto = (x: number, y: number, r: number, c: Cor, a = 1) => { g.save(); g.globalAlpha *= a; g.fillStyle = css(c); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore() }

  // os mostradores do painel enchendo, com a grade atrás
  const cockpit: Desenho = (t, feito, num) => {
    const k = parte(t), cy = H * .47
    g.save(); g.strokeStyle = css(AZ, .09); g.lineWidth = 1.5; for (let x = CX % 60; x < W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() } for (let y = 0; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() } g.restore()
    luz(CX, cy, 520, AZ, .25)
    const lado = Math.min(W * .3, 460)
    ;[-1, 1, 0].forEach((s, i) => {
      const c0 = [AZ, OU, AZ][i], x = CX + s * lado, r = s ? 118 : 205, q = s ? cl(k * 1.7 - i * .45) : k, e = out(f(t, .05 + i * .1, .6 + i * .1)), c = entre(c0, VD, s ? f(q, .9, 1) : feito)
      caixa(x - r * 1.35, cy - r * 1.35, r * 2.7, r * 2.7 + (s ? 26 : 0), AZ, e * .8, .3)
      g.save(); g.strokeStyle = css(BR, .4 * e); g.lineWidth = 3; for (let j = 0; j < 40; j++) { const a = j / 40 * TAU + (s ? -t : t) * .5; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 1.13, cy + Math.sin(a) * r * 1.13); g.lineTo(x + Math.cos(a) * r * 1.19, cy + Math.sin(a) * r * 1.19); g.stroke() } g.restore()
      g.save(); g.strokeStyle = css(AZ, .18 * e); g.lineWidth = s ? 16 : 26; g.beginPath(); g.arc(x, cy, r, 0, TAU); g.stroke(); g.restore()
      if (q > .005) fita(arco(x, cy, r, -TAU / 4, -TAU / 4 + TAU * q), s ? 16 : 26, c, e, 1 + feito * .6)
      if (s) { txt(Math.round(q * 100) + '%', x, cy + 18, 54, 800, q >= 1 ? VD : BR, e); txt(PARTES[i], x, cy + r * 1.35 + 6, 24, 600, SUAVE, e) }
    })
    numero(t, CX, cy + 30, 120, entra(t) * num)
  }

  // o tempo vem na sua direção: as fitas saem do horizonte e chegam perto
  const nascente: Desenho = (t, feito, num) => {
    const k = parte(t), hz = H * .4, FITAS = [VD, VD, OU, VM, VM, VM, OU, VD, VD], n = FITAS.length
    luz(CX, hz, W * .5, AZ, .4 + .2 * feito)
    FITAS.forEach((c0, i) => {
      const s = i - (n - 1) / 2, ordem = Math.abs(s), q = out(cl(vezDe(k, ordem, 5, 2.4))), pt = (z: number): [number, number] => { const w = Math.pow(z, 1.9); return [CX + s * mix(16, W * .155, w), mix(hz, H * 1.04, w)] }, c = entre(c0, VD, f(q, .75, 1))
      if (q <= .01) return
      for (let j = 0; j < 14; j++) { const a = j / 14 * q, b = (j + 1.15) / 14 * q; fita([pt(a), pt(b)], mix(2, 26, Math.pow(b, 1.9)), c, .35 + .65 * (j + 1) / 14, .8) }
      const [x, y] = pt(q), r = mix(4, 26, Math.pow(q, 1.9)); luz(x, y, r * 5, c, .6); ponto(x, y, r, c); ponto(x, y, r * .45, BR)
      for (let j = 0; j < 3; j++) { const z = ((t * 1.1 + j / 3 + i * .17) % 1) * q, z2 = Math.min(q, z + .035); fita([pt(z), pt(z2)], mix(1, 7, Math.pow(z, 1.9)), BR, .8, .3) }
    })
    fita([[CX - W * .5 * out(f(t, 0, .6)), hz], [CX + W * .5 * out(f(t, 0, .6)), hz]], 3, AZ, .8)
    numero(t, CX, H * .235, 140, entra(t) * num)
  }

  // um assunto por vez: a linha do caminho anda de ponto em ponto até a bandeira
  const historia: Desenho = (t, feito, num) => {
    const k = parte(t), y = H * .66, x0 = M, x1 = W - M, x = mix(x0, x1, k), c = entre(AZ, VD, feito), N = ['Atualizar', ...PARTES, 'Em dia'], e = out(f(t, .05, .6))
    fita([[x0, y], [mix(x0, x1, e), y]], 12, AZ, .22, .3); fita([[x0, y], [Math.max(x0 + 1, x), y]], 18, c, 1, 1.2)
    N.forEach((nome, i) => { const q = i / (N.length - 1), px = mix(x0, x1, q), ja = f(k, q - .02, q + .03); if (e < q) return; ponto(px, y, 15 + 9 * Math.sin(ja * Math.PI), entre(AZ, BR, ja)); ponto(px, y, 7, entre([8, 20, 50], c, ja)); txt(nome, px, y + 62, 27, 600, ja > .5 ? BR : SUAVE, .45 + .55 * ja, i ? i === N.length - 1 ? 'right' : 'center' : 'left') })
    for (let j = 0; j < 4; j++) { const z = ((t * .9 + j / 4) % 1) * k; fita([[mix(x0, x1, z), y], [mix(x0, x1, Math.min(k, z + .02)), y]], 6, BR, .85, .3) }
    luz(x, y, 170, c, .7); ponto(x, y, 20, BR)
    const m = out(feito) * 110; if (m > 2) { fita([[x1, y - 20], [x1, y - 20 - m]], 5, BR); g.save(); g.fillStyle = css(VD); g.beginPath(); g.moveTo(x1, y - 20 - m); g.quadraticCurveTo(x1 - 40, y - 34 - m + Math.sin(t * 9) * 6, x1 - 84, y - 14 - m + Math.sin(t * 9 + 1) * 5); g.lineTo(x1 - 80, y + 30 - m); g.quadraticCurveTo(x1 - 40, y + 12 - m, x1, y + 28 - m); g.fill(); g.restore() }
    const p = Math.round(100 * k), a = entra(t) * num; txt(p + '%', M, H * .36, 200, 800, p >= 100 ? VD : BR, a, 'left'); txt(p >= 100 ? 'Tudo em dia.' : PARTES[p >= 70 ? 2 : p >= 36 ? 1 : 0] + '.', M, H * .36 + 84, 62, 700, p >= 100 ? BR : AZ, a, 'left')
  }

  // tudo grande, lado a lado: três números contando juntos
  const numeros: Desenho = (t, feito, num) => {
    const k = parte(t), cw = (W - 2 * M) / 3, y = H * .52
    PARTES.forEach((nome, i) => {
      const q = cl(k * 1.55 - i * .275), p = Math.round(100 * q), e = out(f(t, .05 + i * .1, .6 + i * .1)), x = M + cw * (i + .5), c = entre([AZ, OU, AZ][i], VD, f(q, .85, 1)), sobe = 70 * (1 - e)
      if (i) fita([[M + cw * i, y - 190 * e], [M + cw * i, y + 150 * e]], 2, AZ, .35, .4)
      luz(x, y - 50, cw * .7, c, .12 + .3 * Math.sin(f(q, .9, 1) * Math.PI) + .1 * feito)
      txt(String(p), x, y + sobe, Math.min(250, cw * .43), 800, p >= 100 ? VD : BR, e * num); txt(nome, x, y + 66 + sobe, 38, 600, SUAVE, e * num)
      const b = cw * .36; fita([[x - b, y + 120], [x + b, y + 120]], 10, AZ, .2 * e, .3); if (q > .01) fita([[x - b, y + 120], [x - b + 2 * b * q, y + 120]], 10, c, e)
    })
  }

  // de onde vem cada coisa: as fitas saem de cada caixa e se juntam no número
  const origem: Desenho = (t, feito, num) => {
    const k = parte(t), bw = Math.min(300, W * .2), x0 = M + bw, fx = W * .64, cy = H * .46, F: [string, Cor][] = [['Comandos', VM], ['Tarefas', OU], ['Reuniões', AZ], ['Painel', VD]]
    luz(fx + 120, cy, 420, AZ, .22 + .2 * feito)
    F.forEach(([nome, c0], i) => {
      const y = H * .2 + i * H * .175, e = out(f(t, .02 + i * .08, .5 + i * .08)), q = io(vezDe(k, i, 4, 2.6)), c = entre(c0, VD, f(q, .85, 1))
      for (let j = 0; j < 3; j++) if (q > .02) fita(curva(x0, y + (j - 1) * 16, fx, cy + (i - 1.5) * 26 + (j - 1) * 8, q), 11, c, .5 + .25 * j, .9)
      if (q > .1) for (let j = 0; j < 3; j++) { const z = ((t * .9 + j / 3 + i * .2) % 1) * q, py = (w: number) => mix(y, cy + (i - 1.5) * 26, io(w)); ponto(mix(x0, fx, z), py(z), 6, BR, .9) }
      const bx = M - 60 * (1 - e); caixa(bx, y - 44, bw, 88, c, e, .9); txt(nome, bx + 24, y + 10, 29, 700, BR, e, 'left')
    })
    numero(t, W * .8 + 20, cy + 32, 140, entra(t) * num)
  }

  // a parede inteira: os painéis acendem um a um
  const mural: Desenho = (t, feito, num) => {
    const k = parte(t), C = 5, L = 4, v = 14, m = W * .035, pw = (W - 2 * m - v * (C - 1)) / C, ph = (H - 2 * m - v * (L - 1)) / L
    for (let i = 0; i < C * L; i++) {
      const cx = i % C, cy = Math.floor(i / C), meio = cx > 0 && cx < 4 && cy > 0 && cy < 3, ordem = (cx * 7 + cy * 3) % 20; if (meio) continue
      const e = out(f(t, .02 + ordem * .02, .4 + ordem * .02)), q = f(k, ordem / 24, ordem / 24 + .17), c = entre([AZ, OU, AZ, VM][(cx + cy * 2) % 4], VD, q), x = m + cx * (pw + v), y = m + cy * (ph + v), z = Math.abs(Math.cos((1 - e) * Math.PI / 2 + Math.sin(q * Math.PI) * 1.1))
      g.save(); g.translate(x + pw / 2, y + ph / 2); g.scale(Math.max(.02, e * z), e); g.translate(-pw / 2, -ph / 2); caixa(0, 0, pw, ph, c, .6 + 1.3 * q, .8)
      const b = (i * 37 % 40) / 100 + .5
      if (i % 3 === 0) { for (let j = 0; j < 6; j++) { const bh = ph * .5 * (.3 + ((i * 13 + j * 29) % 70) / 100) * mix(.3, 1, q); g.fillStyle = css(c, .85); g.fillRect(pw * (.12 + j * .13), ph * .84 - bh, pw * .08, bh) } }
      else if (i % 3 === 1) { fita(arco(pw / 2, ph * .56, Math.min(pw, ph) * .3, -TAU * .75 + .01, -TAU * .75 + TAU * mix(.1, b + .3, q)), 11, c) }
      else for (let j = 0; j < 3; j++) fita([[pw * .13, ph * (.3 + j * .2)], [pw * (.13 + .7 * mix(.2, 1 - j * .22, q)), ph * (.3 + j * .2)]], 8, c, .9 - j * .2, .7)
      g.restore()
    }
    const e = out(f(t, .1, .6)), x = m + pw + v, y = m + ph + v, w = 3 * pw + 2 * v, h = 2 * ph + v; luz(CX, H / 2, w * .6, AZ, .3 * e); caixa(x, y, w * e, h, entre(AZ, VD, feito), e, .95); numero(t, CX, H / 2 + 34, 170, entra(t) * num)
  }

  // um no centro, os outros em volta: os assuntos giram em caminhos inclinados
  const orbita: Desenho = (t, feito, num) => {
    const k = parte(t), cy = H * .47, CAM: [number, number, Cor][] = [[.2, .5, VM], [.285, .43, OU], [.37, .36, AZ]]
    luz(CX, cy, 420, AZ, .35 + .25 * feito)
    const girar = (frente: boolean) => CAM.forEach(([a, b, c0], i) => {
      const rx = W * a * out(f(t, i * .08, .6 + i * .08)), ry = rx * b, inc = [-.32, .2, -.08][i], q = vezDe(k, i, 3, 1.5), c = entre(c0, VD, f(q, .8, 1)), pt = (g0: number): [number, number] => { const x = Math.cos(g0) * rx, y = Math.sin(g0) * ry; return [CX + x * Math.cos(inc) - y * Math.sin(inc), cy + x * Math.sin(inc) + y * Math.cos(inc)] }
      const meia = Array.from({ length: 41 }, (_, j) => pt((frente ? 0 : Math.PI) + j / 40 * Math.PI)); fita(meia, frente ? 4 : 3, c, frente ? .55 : .25, .5)
      for (let j = 0; j < 2 + i; j++) {
        const g0 = t * (1.9 - i * .35) * (i % 2 ? -1 : 1) + j * TAU / (2 + i) + i, dele = Math.sin(g0) >= 0; if (dele !== frente) continue
        const [x, y] = pt(g0), r = (frente ? 21 : 14) * mix(.6, 1, q), rabo = Array.from({ length: 16 }, (_, z) => pt(g0 - (i % 2 ? -1 : 1) * z * .045 * mix(.3, 1, q))); fita(rabo, r * .55, c, .6, 1); luz(x, y, r * 4, c, .5); ponto(x, y, r, c); ponto(x - r * .25, y - r * .25, r * .35, BR, .9)
      }
    })
    girar(false); const r = 196; g.save(); g.globalAlpha *= .9; g.fillStyle = css([6, 18, 52]); g.beginPath(); g.arc(CX, cy, r, 0, TAU); g.fill(); g.restore()
    fita(arco(CX, cy, r, -TAU / 4, -TAU / 4 + TAU * Math.max(.004, k)), 12, entre(AZ, VD, feito), 1, 1 + feito); numero(t, CX, cy + 20, 104, entra(t) * num); girar(true)
  }

  // o principal no alto: os degraus sobem do chão, do mais baixo ao mais alto
  const degraus: Desenho = (t, feito, num) => {
    const k = parte(t), n = 5, ch = H * .93, L = [.34, .19, .17, .15, .15], C0 = [VM, VM, VM, OU, OU]; let x = M; const tot = W - 2 * M
    L.forEach((l, i) => {
      const w = tot * l, q = out(vezDe(k, n - 1 - i, n, 2)), h = H * (.78 - i * .125) * mix(.05, 1, q) * out(f(t, 0, .4)), c = entre(C0[i], VD, f(q, .8, 1)), y = ch - h
      g.save(); const d = g.createLinearGradient(0, y, 0, ch); d.addColorStop(0, css(c, .5)); d.addColorStop(1, css(c, .1)); g.fillStyle = d; g.fillRect(x, y, w - 8, h); g.restore(); fita([[x, y], [x + w - 8, y]], 9, c, 1, 1 + feito); luz(x + w / 2, y, w * .5, c, .25)
      if (i) txt(['', 'Painel', 'Reuniões', 'Tarefas', 'Comandos'][i], x + 20, y + 56, 27, 700, BR, f(q, .5, 1), 'left')
      else { const p = Math.round(100 * k), a = entra(t) * num, ny = Math.min(y + 190, ch - 60); txt(p + '%', x + 30, ny, Math.min(170, w * .3), 800, p >= 100 ? VD : BR, a, 'left'); if (y + 260 < ch) txt(p >= 100 ? 'Tudo em dia' : 'Atualizando', x + 34, ny + 62, 36, 600, BR, a, 'left') }
      x += w
    })
  }

  // um prédio para cada assunto: as janelas acendem de baixo para cima
  const cidade: Desenho = (t, feito, num) => {
    const k = parte(t), ch = H * .88, n = 11, tot = W * .92, C0 = [VM, OU, AZ]; let x = W * .04
    luz(CX, ch, W * .5, AZ, .3 + .2 * feito)
    for (let i = 0; i < n; i++) {
      const w = tot / n * [1.15, .85, 1, .9, 1.1][i % 5], alt = H * (.22 + .3 * Math.abs(Math.sin(i * 2.1 + .6))) * mix(1, .72, Math.max(0, 1 - Math.abs(i - 5) / 3)), h = alt * out(f(t, i * .03, .55 + i * .03)), y = ch - h, q = vezDe(k, (i * 4) % n, n, 6), c = entre(C0[i % 3], VD, feito), lado = w - 14, cols = Math.max(3, Math.round(lado / 26)), lin = Math.floor(alt / 27), p = lado / cols
      g.fillStyle = css([9, 24, 62]); g.fillRect(x, y, lado, h); fita([[x, y], [x + lado, y]], 5, c, .3 + .7 * q)
      for (let l = 0; l < lin; l++) { const wy = ch - 24 - l * 27; if (wy < y + 10) break; for (let j = 0; j < cols; j++) { const s = ((i * 31 + l * 17 + j * 53) % 23) / 23, ac = cl((q * 1.35 - l / lin * .8 - s * .5) * 7); g.fillStyle = css(ac > 0 ? entre(c, BR, .25 * (1 - s)) : AZ, ac > 0 ? .25 + .75 * ac * (feito || s > .12 ? 1 : .3) : .1); g.fillRect(x + j * p + p * .22, wy, p * .56, 15) } }
      x += w
    }
    fita([[0, ch + 4], [W * out(f(t, 0, .5)), ch + 4]], 6, entre(AZ, VD, feito), 1, 1.4); numero(t, CX, H * .235, 150, entra(t) * num)
  }

  // a manchete enorme e as chamadas embaixo, como uma primeira página sendo impressa
  const capa: Desenho = (t, feito, num) => {
    const k = parte(t), c = entre(VM, VD, feito), p = Math.round(100 * k), a = entra(t) * num, y = H * .64, cw = (W - 2 * M) / 4
    fita([[M, H * .1], [mix(M, W - M, out(f(t, 0, .7))), H * .1]], 9, c, 1, 1.2)
    txt('Edição das ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), W - M, H * .17, 28, 600, SUAVE, a, 'right')
    txt(p + '%', M - 8, H * .4, 280, 800, p >= 100 ? VD : BR, a, 'left'); txt(p >= 100 ? 'Tudo em dia.' : 'Atualizando.', M, H * .4 + 92, 78, 800, p >= 100 ? BR : AZ, a, 'left')
    ;['Comandos', 'Tarefas', 'Reuniões', 'Painel'].forEach((nome, i) => {
      const q = vezDe(k, i, 4, 1.7), x = M + i * cw, cc = entre([VM, OU, AZ, OU][i], VD, f(q, .8, 1)), e = out(f(q, 0, .4)), d = 34 * (1 - e)
      if (i) fita([[x - 24, y], [x - 24, y + H * .25 * e]], 2, AZ, .4, .3)
      fita([[x, y], [x + 70 * Math.max(.02, e), y]], 9, cc, e); txt(nome, x, y + 58 + d, 36, 800, BR, e, 'left')
      for (let j = 0; j < 4; j++) { const b = f(q, .2 + j * .15, .45 + j * .15); if (b > 0) fita([[x, y + 94 + j * 26], [x + (cw - 70) * [1, .9, .97, .55][j] * b, y + 94 + j * 26]], 7, SUAVE, .4, .2) }
    })
  }

  return { cockpit, nascente, historia, numeros, origem, mural, orbita, degraus, cidade, capa }
}
