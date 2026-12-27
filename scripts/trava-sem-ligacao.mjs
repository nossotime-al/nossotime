// Trava da ligação de voz e vídeo (dono 27/12: "tire a questão da chamada e ligação do aplicativo. Isso aí não
// funcionou não, e eu quero tirar isso."). A ligação saiu dos três apps e do servidor. Esta trava para a publicação
// se qualquer pedaço dela voltar: a pasta src/chamada, os botões de ligar, a camada que toca, os caminhos do banco
// da ligação, as funções do servidor ou o servidor da Cloudflare.
// Igual nos três apps (scripts/trava-sem-ligacao.mjs). Roda antes de cada publicação; se falhar, nada vai para o ar.
// A sala de vídeo das reuniões (8x8, src/video do Nosso Time) é outra coisa e continua.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const RAIZ = new URL('..', import.meta.url).pathname
const ESTA = new URL(import.meta.url).pathname
const PASTAS = ['src', 'functions', 'public', 'scripts', 'firebase', 'robo', 'robo-telas', 'travas', 'gcp', '.github']
const FORA = /(^|\/)(node_modules|dist|\.git)(\/|$)/
const todos = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n)
  if (FORA.test(p)) return []
  return statSync(p).isDirectory() ? todos(p) : /\.(tsx?|jsx?|mjs|cjs|css|html|json|ya?ml|sh)$/.test(n) ? [p] : []
})
const arquivos = PASTAS.map((p) => join(RAIZ, p)).filter((p) => existsSync(p)).flatMap(todos).filter((p) => p !== ESTA)

// o que só existia por causa da ligação
const SINAIS = [
  ['botão de ligar', /\bBotoesLigar\b/],
  ['camada que toca a ligação', /\bCamadaChamada\b/],
  ['ligar o núcleo da ligação', /\bligarChamadas\b/],
  ['ligação direta entre aparelhos (WebRTC)', /\bRTCPeerConnection\b/],
  ['servidor da Cloudflare da ligação', /rtc\.live\.cloudflare\.com|stun:stun\.|\bCF_TURN_(?:KEY_ID|TOKEN)\b/],
  ['aviso de ligação tocando no banco', /chamadas_para|suporte_chamando/],
  ['contador de gasto da ligação', /chamadas_uso|chamadas_config|\bGastoChamadas\b|\bResumoChamadas\b/],
  ['ligação guardada no banco', /(?:child|ref)\(\s*['"`]chamadas['"`/]/],
  ['função da ligação no servidor', /\bchamadaPush\b|\bchamadaServidores\b|\bchamadaUso\b(?!["'] saem)/],
  ['mostrar a tela pela ligação', /\bmostrarTela\(|\bpedirTela\(|from ['"]rrweb['"]|import\(['"]rrweb['"]\)/],
]
// a função que tira as três funções do Google pode citar os nomes delas
const PODE = (rel, linha) => rel === 'functions/publicar-acoes.sh' && /for f in chamadaPush chamadaUso chamadaServidores; do/.test(linha)

const falhas = []
if (existsSync(join(RAIZ, 'src/chamada'))) falhas.push('a pasta src/chamada voltou')
if (existsSync(join(RAIZ, 'functions/chamadas.js'))) falhas.push('functions/chamadas.js voltou')
for (const p of arquivos) {
  const rel = relative(RAIZ, p)
  readFileSync(p, 'utf8').split('\n').forEach((linha, i) => {
    for (const [nome, re] of SINAIS) if (re.test(linha) && !PODE(rel, linha)) falhas.push(`${nome}: ${rel}:${i + 1}`)
  })
}
try {
  const pk = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8'))
  if ({ ...pk.dependencies, ...pk.devDependencies }.rrweb) falhas.push('pacote rrweb (só servia para mostrar a tela na ligação) voltou no package.json')
} catch { /* sem package.json */ }

console.log(`${falhas.length ? 'FALHA' : 'ok   '} sem ligação de voz e vídeo nos apps (dono 27/12)`)
if (falhas.length) {
  for (const f of falhas.slice(0, 30)) console.error('  - ' + f)
  console.error('\nA ligação de voz e vídeo foi tirada a pedido do dono e voltou. Tire de novo antes de publicar.')
  process.exit(1)
}
