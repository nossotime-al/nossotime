/* Sala de mentira, só no computador de quem programa (?emu): pessoas desenhadas, sem câmera e sem o Jitsi. Não vai para o site. */
import { chegouRecado, mudar, mudarPessoa, type Ligacao, type Pedido } from './motor'

const GENTE: [string, string, string, string, string][] = [['Marcos Reis', '#1a4a80', '#c48b66', '#1c1410', '#24406f'], ['Ana Souza', '#1a5560', '#e0ac8a', '#42211a', '#7c3550'], ['Rita Alves', '#44403c', '#8a4f32', '#120d0b', '#14655c'], ['Carlos Lima', '#21456f', '#dba280', '#5a5a5a', '#39455a'], ['Paula Lopes', '#352f66', '#ad7450', '#231611', '#b08a34'], ['Caio Nunes', '#3a2f5c', '#7d4a2e', '#15100e', '#2b3440'], ['Bia Rocha', '#205048', '#e6b795', '#6b3a1f', '#5b3f86'], ['Davi Melo', '#4a3930', '#a06a45', '#1a1412', '#1f4d7a']]
function rosto(k: number): MediaStream {
  const [, fundo, pele, cabelo, roupa] = GENTE[k % GENTE.length], c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = 960; c.height = 540
  let t = 0
  const desenhar = () => {
    t += 0.1; const y = Math.sin(t + k) * 4, e = (cor: string, x: number, yy: number, a: number, b: number) => { g.fillStyle = cor; g.beginPath(); g.ellipse(x, yy + y, a, b, 0, 0, 7); g.fill() }
    g.fillStyle = fundo; g.fillRect(0, 0, 960, 540); g.fillStyle = '#ffffff14'; g.fillRect(620, 0, 170, 430)
    e(roupa, 480, 600, 250, 190); g.fillStyle = pele; g.fillRect(440, 330 + y, 80, 100); e(cabelo, 480, 205, 124, 142); e(pele, 480, 235, 104, 132); e(cabelo, 480, 118, 106, 46)
  }
  desenhar(); const i = setInterval(() => (c.isConnected || t < 4000 ? desenhar() : clearInterval(i)), 100)
  return c.captureStream(10)
}
export async function ligar(p: Pedido, vivo: () => boolean): Promise<Ligacao> {
  await new Promise((r) => setTimeout(r, 300))
  if (!vivo()) return { mic: async () => {}, cam: async () => {}, tela: async () => {}, recado: () => {}, sair: async () => {} }
  const n = Number(new URLSearchParams(location.search).get('gente') ?? 5), minha = rosto(5)
  mudar({ fase: 'dentro', inicio: Date.now() - 768e3, falando: 'x0', pessoas: [{ id: 'eu', uid: p.uid, nome: p.nome, eu: true, mic: p.mic, cam: p.cam, video: p.cam ? minha : null }, ...Array.from({ length: n }, (_, k) => ({ id: 'x' + k, nome: GENTE[k % 8][0], mic: k !== 3, cam: k !== 2, video: k !== 2 ? rosto(k) : null }))] })
  if (n) chegouRecado({ nome: 'Ana Souza', meu: false, texto: 'A lista das escolas está pronta.', em: Date.now() })
  return {
    mic: async (s) => { mudar({ mic: s }); mudarPessoa('eu', { mic: s }) }, cam: async (s) => { mudar({ cam: s }); mudarPessoa('eu', { cam: s, video: s ? minha : null }) },
    tela: async (s) => { mudar({ mostrando: s }); mudarPessoa('eu', { tela: s ? rosto(3) : null }) }, virar: async () => {},
    recado: (t) => chegouRecado({ nome: p.nome, meu: true, texto: t, em: Date.now() }), sair: async () => {},
  }
}
