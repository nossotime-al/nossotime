// Travas da chamada de voz e vídeo (dono, 13/12: "corrigir e fazer com que não volte mais").
// Igual nos três apps (src/chamada/trava.mjs). Roda antes de cada publicação; se uma falhar, a publicação para.
// Cada trava segura uma regra de segurança ou um erro que não pode voltar.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const aqui = new URL('.', import.meta.url).pathname
const ler = (f) => readFileSync(join(aqui, f), 'utf8')
const nucleo = ler('nucleo.ts'), tela = ler('Chamada.tsx'), espelho = ler('espelho.ts'), css = ler('chamada.css')
const src = join(aqui, '..')
const todos = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? todos(p) : /\.(tsx?|mjs)$/.test(n) ? [p] : [] })
const fora = todos(src).filter((p) => !p.startsWith(aqui)).map((p) => [p, readFileSync(p, 'utf8')])

const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} chamada: ${nome}`); if (!ok) falhas.push(nome) }
const conta = (t, s) => t.split(s).length - 1

// 1) Mostrar a tela é sempre escolha da pessoa: o navegador só é chamado dentro de mostrarTela, e mostrarTela só pelo
//    toque na folha "Mostrar sua tela?" (nunca sozinho, nunca pelo pedido do Time ADM).
{
  const i = nucleo.indexOf('export async function mostrarTela')
  const fim = nucleo.indexOf('\nexport', i + 10)
  trava('tela só é capturada dentro de mostrarTela', conta(nucleo, 'getDisplayMedia(') === 1 && i > 0 && nucleo.slice(i, fim).includes('getDisplayMedia('))
  trava('mostrarTela só é chamada pela escolha na folha', conta(tela, 'mostrarTela(') === 1 && /const escolher = \(m: 'tela' \| 'app'\) => \{ fechar\(\); void mostrarTela\(m\) \}/.test(tela)
    && fora.every(([, t]) => !t.includes('mostrarTela(') && !t.includes('getDisplayMedia(')))
  trava('pedido do Time ADM só abre a folha de escolha', /if \(d\.t === 'pede_tela'\) \{\s*if \(!atual\?\.minhaTela\) mudar\(\{ pediuTela: true, minimizada: false \}\)/.test(nucleo))
}

// 2) Enquanto a pessoa mostra a tela, a faixa vermelha com "Parar" aparece sempre, em qualquer tela do app.
trava('faixa "Mostrando sua tela" sempre que estiver mostrando', /\{c\?\.minhaTela && <FaixaTela c=\{c\} \/>\}/.test(tela) && /className="ch-faixa-parar" onClick=\{\(\) => void pararTela\(\)\}/.test(tela)
  && /\.ch-faixa \{ position: fixed;/.test(css))
trava('parar pelo botão do próprio navegador também para', /track\.onended = \(\) => \{ void pararTela\(\) \}/.test(nucleo))

// 3) "Mostrar só este app": senhas, códigos e o que a pessoa digita não aparecem; a janela da chamada não é enviada.
trava('espelho esconde o que é digitado, senhas e códigos', /maskAllInputs: true/.test(espelho) && /blockSelector: '[^']*\[data-privado\][^']*one-time-code[^']*password/.test(espelho))
trava('janela da chamada fora do espelho (rr-block)', /className=\{`ch-raiz ch-\$\{ap\} rr-block`\}/.test(tela) && /blockClass: 'rr-block'/.test(espelho))

// 4) Fim da chamada: a combinação da conexão sai do banco e o microfone e a câmera desligam.
trava('fim apaga a combinação e os candidatos de rede', /oferta: null, resposta: null, ice_de: null, ice_para: null/.test(nucleo))
trava('fim desliga microfone e câmera', /c\.minha\?\.getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)/.test(nucleo))
trava('fechar a página encerra a chamada', /addEventListener\('pagehide'/.test(nucleo) && /onDisconnect\(ref\(db\(\), caminho\(id\)\)\)\.update\(\{ status: 'encerrada'/.test(nucleo))

// 5) Robô e telas: cancelar a escolha da tela não é erro; o Esc da chamada não fecha a janela do app que está atrás;
//    nenhuma mensagem da chamada usa role="alert" (o robô conta alerta como erro).
trava('cancelar a escolha da tela não vira erro', /if \(n === 'NotAllowedError' \|\| n === 'SecurityError'\) return o === 'tela' \? ''/.test(nucleo) && !tela.includes('role="alert"'))
trava('Esc da chamada não vaza para o app', conta(tela, "addEventListener('keydown', k, true)") === 2 && conta(tela, 'e.stopPropagation()') >= 3)
trava('só uma pessoa atende (troca atômica)', /runTransaction\(ref\(db\(\), caminho\(id\)\)/.test(nucleo) && /if \(c\.status !== 'chamando'\) return undefined/.test(nucleo))
trava('toque para depois de 45 segundos', /export const TEMPO_TOQUE = 45_000/.test(nucleo))
// dono 13/12 revisou os apagamentos: a chamada só apaga o aviso de que o celular está tocando, nada mais no banco
{
  const codigo = readdirSync(aqui).filter((n) => /\.tsx?$/.test(n)).map((n) => ler(n)).join('\n')
  const apaga = codigo.match(/remove\(ref\(db\(\), `[^`]*`\)\)|onDisconnect\(ref\(db\(\), `[^`]*`\)\)\.remove\(\)/g) ?? []
  trava('só apaga o aviso de chamada tocando (chamadas_para e suporte_chamando)', conta(codigo, 'remove(') === apaga.length && apaga.length > 0
    && apaga.every((x) => /`(chamadas_para\/|suporte_chamando\/)/.test(x)) && !/set\([^)]*,\s*null\)|deleteDatabase|localStorage\.clear/.test(codigo))
}

// 6) O app liga a chamada: a camada está na raiz e o núcleo é configurado.
trava('camada da chamada está no app', fora.some(([, t]) => t.includes('<CamadaChamada')))
trava('núcleo configurado no app', /configurar\(\{ db, uid: \(\) => auth\.currentUser\?\.uid \?\? null/.test(ler('app.ts')) && fora.some(([, t]) => /ligarChamadas\(/.test(t)))

// 7) Servidor da Cloudflare e contador de gastos (dono, 13/12): o acesso é pedido com o passe da pessoa e desiste em
//    2,5 s (a chamada nunca espera o servidor); os dois lados usam o mesmo pedido; cada chamada anota o que passou
//    pelo servidor; no Time ADM o contador fica na tela de gastos e o aviso de teto no início.
trava('servidor da Cloudflare pedido com passe e prazo curto', /Authorization: `Bearer \$\{tk\}`/.test(nucleo) && /ctl\.abort\(\), 2500/.test(nucleo) && /if \(!ad\?\.token \|\| ad\.simulado\) return ICE/.test(nucleo))
trava('quem liga e quem atende usam o servidor', /s = montarConexao\(id, 'de', midia, ice\)/.test(nucleo) && /s = montarConexao\(id, 'para', midia, await servidores\(\)\)/.test(nucleo))
trava('fim da chamada anota o gasto do servidor', /const uso = sess && ad && !ad\.simulado \? await Promise\.race\(\[usoServidor\(sess\.pc\)/.test(nucleo) && /chamadas_uso\/\$\{mes\}\/\$\{eu\(\)\}_\$\{id\}/.test(nucleo))
trava('app passa o passe da pessoa', /token: async \(\) => \(await auth\.currentUser\?\.getIdToken\(\)\) \?\? null/.test(ler('app.ts')))
{
  let ia = null, ini = null
  try { ia = readFileSync(join(src, 'IaDosApps.tsx'), 'utf8'); ini = readFileSync(join(src, 'Inicio4.tsx'), 'utf8') } catch { /* não é o Time ADM */ }
  if (ia !== null) {
    trava('Time ADM mostra o contador de gastos das chamadas', ia.includes('<ResumoChamadas />') && ia.includes('<GastoChamadas />'))
    trava('Time ADM avisa no início quando o servidor passa de 80% do teto', /chamadas_uso_total\/\$\{mesAtual\(\)\}\/b/.test(ini) && /k: 'chamadas', quem: 'Chamadas de voz e vídeo'/.test(ini))
  }
}

if (falhas.length) { console.error(`\n${falhas.length} trava(s) da chamada falharam: uma regra da chamada mudou ou um erro já corrigido voltou.`); process.exit(1) }
