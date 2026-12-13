/*
 * Código QR feito aqui mesmo, sem pacote de fora (dono 13/12: app autenticador nas 2 etapas).
 * Serve para a pessoa apontar o Google Authenticator, Microsoft Authenticator ou outro app para a tela e ligar o código.
 * O segredo do app nunca sai do aparelho para desenhar o QR (nada de site de QR). Padrão ISO 18004: modo byte,
 * correção de erro nível M (até ~15% do código pode estar borrado), versões 1 a 20, máscara escolhida pela menor penalidade.
 * Algoritmo no mesmo desenho do gerador de referência de Project Nayuki (licença MIT).
 */

// Nível M: palavras de correção por bloco e número de blocos, por versão (índice 0 não usado).
const ECC_POR_BLOCO = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]
const BLOCOS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]
const MAX_VERSAO = 20

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0

function modulosDeDados(v: number) {
  let r = (16 * v + 128) * v + 64
  if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36 }
  return r
}
const palavrasDeDados = (v: number) => Math.floor(modulosDeDados(v) / 8) - ECC_POR_BLOCO[v] * BLOCOS[v]

function multGF(x: number, y: number) {
  let z = 0
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x }
  return z & 0xff
}
function divisorRS(grau: number) {
  const r: number[] = Array(grau - 1).fill(0); r.push(1)
  let raiz = 1
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = multGF(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1] }
    raiz = multGF(raiz, 0x02)
  }
  return r
}
function restoRS(dados: number[], div: number[]) {
  const r = div.map(() => 0)
  for (const b of dados) { const f = b ^ (r.shift() as number); r.push(0); div.forEach((c, i) => { r[i] ^= multGF(c, f) }) }
  return r
}
function posicoesAlinhamento(v: number) {
  if (v === 1) return []
  const n = Math.floor(v / 7) + 2
  const passo = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2
  const r = [6]
  for (let p = v * 4 + 17 - 7; r.length < n; p -= passo) r.splice(1, 0, p)
  return r
}

/** Matriz do QR (true = quadradinho escuro). Lança erro se o texto não couber na versão 20. */
export function gerarQr(texto: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(texto))
  let v = 1
  for (; v <= MAX_VERSAO; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= palavrasDeDados(v) * 8) break
  if (v > MAX_VERSAO) throw new Error('Texto grande demais para o QR.')
  const cap = palavrasDeDados(v) * 8

  // bits: modo byte (0100), tamanho, dados, fim, completar
  const bits: number[] = []
  const por = (val: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
  por(4, 4); por(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => por(b, 8))
  por(0, Math.min(4, cap - bits.length)); por(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) por(pad, 8)
  const dados: number[] = []
  for (let i = 0; i < bits.length; i += 8) dados.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))

  // correção de erro e intercalação dos blocos
  const nb = BLOCOS[v], ecc = ECC_POR_BLOCO[v]
  const brutas = Math.floor(modulosDeDados(v) / 8)
  const curtos = nb - (brutas % nb), tamCurto = Math.floor(brutas / nb)
  const div = divisorRS(ecc)
  const blocos: number[][] = []
  for (let i = 0, k = 0; i < nb; i++) {
    const d = dados.slice(k, k + tamCurto - ecc + (i < curtos ? 0 : 1)); k += d.length
    const e = restoRS(d, div)
    if (i < curtos) d.push(0)
    blocos.push(d.concat(e))
  }
  const final: number[] = []
  for (let i = 0; i < blocos[0].length; i++) blocos.forEach((b, j) => { if (i !== tamCurto - ecc || j >= curtos) final.push(b[i]) })

  // desenho dos padrões fixos
  const n = v * 4 + 17
  const m: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false))
  const fixo: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false))
  const pf = (x: number, y: number, c: boolean) => { m[y][x] = c; fixo[y][x] = true }
  for (let i = 0; i < n; i++) { pf(6, i, i % 2 === 0); pf(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy
      if (x >= 0 && x < n && y >= 0 && y < n) pf(x, y, d !== 2 && d !== 4)
    }
  }
  const al = posicoesAlinhamento(v)
  al.forEach((a, i) => al.forEach((b, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) pf(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  const formato = (mascara: number) => {
    const d = (0 << 3) | mascara // nível M = 00
    let r = d
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537)
    const b = ((d << 10) | r) ^ 0x5412
    for (let i = 0; i <= 5; i++) pf(8, i, bit(b, i))
    pf(8, 7, bit(b, 6)); pf(8, 8, bit(b, 7)); pf(7, 8, bit(b, 8))
    for (let i = 9; i < 15; i++) pf(14 - i, 8, bit(b, i))
    for (let i = 0; i < 8; i++) pf(n - 1 - i, 8, bit(b, i))
    for (let i = 8; i < 15; i++) pf(8, n - 15 + i, bit(b, i))
    pf(8, n - 8, true)
  }
  formato(0)
  if (v >= 7) {
    let r = v
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25)
    const b = (v << 12) | r
    for (let i = 0; i < 18; i++) { const c = bit(b, i), a = n - 11 + (i % 3), z = Math.floor(i / 3); pf(a, z, c); pf(z, a, c) }
  }

  // dados em zigue-zague
  let i = 0
  for (let dir = n - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert
      if (!fixo[y][x] && i < final.length * 8) { m[y][x] = bit(final[i >>> 3], 7 - (i & 7)); i++ }
    }
  }

  const regra = [
    (x: number, y: number) => (x + y) % 2 === 0, (_x: number, y: number) => y % 2 === 0, (x: number) => x % 3 === 0,
    (x: number, y: number) => (x + y) % 3 === 0, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0, (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ]
  const mascarar = (k: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && regra[k](x, y)) m[y][x] = !m[y][x] }
  let melhor = 0, menor = Infinity
  for (let k = 0; k < 8; k++) {
    mascarar(k); formato(k)
    const p = penalidade(m)
    if (p < menor) { menor = p; melhor = k }
    mascarar(k)
  }
  mascarar(melhor); formato(melhor)
  return m
}

/** Penalidade da norma (N1 a N4): quanto menor, mais fácil a câmera ler. */
function penalidade(m: boolean[][]) {
  const n = m.length
  let p = 0
  const linha = (get: (i: number) => boolean) => {
    let corrida = 1
    for (let i = 1; i <= n; i++) {
      if (i < n && get(i) === get(i - 1)) corrida++
      else { if (corrida >= 5) p += 3 + (corrida - 5); corrida = 1 }
    }
    for (let i = 0; i + 11 <= n; i++) {
      const s = Array.from({ length: 11 }, (_, k) => (get(i + k) ? '1' : '0')).join('')
      if (s === '10111010000' || s === '00001011101') p += 40
    }
  }
  for (let y = 0; y < n; y++) linha((x) => m[y][x])
  for (let x = 0; x < n; x++) linha((y) => m[y][x])
  let escuros = 0
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) escuros++
    if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3
  }
  p += Math.floor(Math.abs(escuros * 20 - n * n * 10) / (n * n)) * 10
  return p
}

/** Desenho do QR como caminho de SVG (com a margem branca de 4 quadradinhos que a norma pede). */
export function caminhoQr(m: boolean[][]) {
  const partes: string[] = []
  m.forEach((l, y) => l.forEach((c, x) => { if (c) partes.push(`M${x + 4} ${y + 4}h1v1h-1z`) }))
  return { caminho: partes.join(''), lado: m.length + 8 }
}
