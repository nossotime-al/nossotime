/*
 * Trava do campo de escrever do Timi na tela grande (dono 28/12 16h29, 4ª vez: "o balãozinho está sobrepondo o de escrever ou fale").
 * Antes o campo flutuava por cima das falas e só a distância era ajustada: bastava rolar um pouco ou o campo crescer para o balão entrar embaixo dele.
 * Agora só a caixa das falas (.tm-rola) rola, e o campo fica fora dela. Esta trava para a publicação se alguém voltar ao jeito antigo.
 */
import { readFileSync } from 'node:fs'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }
const tela = ler('src/telas/fone/Timi.tsx'), lado = ler('src/telas/assessor.css'), fone = ler('src/telas/fone/timi.css')

// o campo depois do fecho da caixa que rola, nunca dentro dela
const abre = tela.indexOf('<div className="tm-rola">'), fim = tela.indexOf('className="tm-fim" />'), campo = tela.indexOf('className="tm-barra"')
exige(abre > 0 && fim > abre && campo > fim && /^className="tm-fim" \/>\s*<\/div>\s*<div ref=\{barra\} className="tm-barra"/.test(tela.slice(fim)), 'o campo de escrever voltou para dentro da caixa que rola (Timi.tsx)')
exige(/return lado\.querySelector<HTMLElement>\('\.tm-rola'\)/.test(tela), 'a conversa não rola mais a caixa das falas até o fim (caixaQueRola)')
exige(/ro\?\.observe\(barra\.current\)/.test(tela), 'quando o campo cresce, a conversa não volta mais para o fim')

// quatro vezes o nome: com três, o timi.css empata e ganha por vir depois
const regra = (alvo) => new RegExp('html (?:\\.timi-lado){4}' + alvo.replace('.', '\\.') + ' \\{([^}]*)\\}').exec(lado)?.[1] ?? ''
exige(/overflow:hidden/.test(regra('')), 'a janela do lado voltou a rolar inteira (assessor.css)')
exige(/(^|[ ;])height:100%/.test(regra(' .tm')) && /min-height:0/.test(regra(' .tm')), 'a conversa não tem mais a altura da janela (assessor.css)')
exige(/flex:1 1 0/.test(regra(' .tm-rola')) && /min-height:0/.test(regra(' .tm-rola')) && /overflow:hidden auto/.test(regra(' .tm-rola')), 'a caixa das falas não rola sozinha (assessor.css)')
exige(/position:static/.test(regra(' .tm-barra')) && /flex:none/.test(regra(' .tm-barra')), 'o campo de escrever voltou a flutuar por cima das falas (assessor.css)')
exige(/^html:root\[data-fone=orbita\]\[data-fone\] \.tm-rola \{ display:contents \}/m.test(fone) && (fone.match(/\.tm-rola/g) ?? []).length === 1, 'o timi.css mexe na caixa das falas e pode ganhar da tela grande')

if (falhas.length) { console.error('Trava do campo de escrever do Timi:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log('Campo do Timi: fica fora da caixa que rola, nenhum balão passa por baixo dele na tela grande.')
