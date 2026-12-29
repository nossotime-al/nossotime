/*
 * Trava do nome no Atualizar (dono 29/12: "aparece duas vezes o nome nosso time, eu quero que fique só um, o grande mais claro").
 * O nome do fim do Atualizar, o da página antes de o app carregar e o do app abrindo são o mesmo desenho, no mesmo lugar.
 */
import { readFileSync } from 'node:fs'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }
const app = ler('src/App.tsx'), tela = ler('src/telas/Abrindo.tsx'), css = ler('src/telas/abrindo.css'), html = ler('index.html')
const classes = 'aa aa-ck aa-marca aa-abrindo'

exige(!/className="carregando"><(?!Abrindo \/>)/.test(app), 'voltou a tela de abertura com o nome pequeno e escuro (use <Abrindo />)')
exige(app.includes('<Abrindo />'), 'o app abrindo não usa <Abrindo />')
const abrindo = /export const Abrindo[\s\S]*?\n\)/.exec(tela)?.[0] ?? ''
exige(abrindo.includes(classes) && abrindo.includes('logoEscuro') && abrindo.includes('className="aa-logo"'), '<Abrindo /> não mostra o mesmo nome do fim do Atualizar')
exige(html.includes(`id="abertura" class="${classes}"`) && html.includes('nosso-time-escuro.svg'), 'index.html perdeu o nome grande e claro (#abertura)')
exige(/#root:not\(:empty\) ~ #abertura \{ display: none \}/.test(css), 'o nome da página inicial não sai quando o app abre')
exige(/\.aa-abrindo, \.aa-abrindo \* \{ animation-delay: -9s !important \}/.test(css), 'o nome volta a entrar de novo ao abrir')

// dono 29/12: "toda vez que atualizar, ele atualiza com um diferente, usando as 4 existentes"
const cenas = ler('src/lib/cenasAtualizar.ts'), atualizar = ler('src/telas/Atualizar.tsx')
exige(/ORDEM[^\n]*= \['primeira', 'sala', 'amanhecer', 'antes'\]/.test(cenas), 'as 4 animações do Atualizar não estão todas na roda')
exige(/setItem\(CHAVE, String\(\(n \+ 1\) % ORDEM\.length\)\)/.test(cenas), 'a animação do Atualizar não muda a cada vez')
exige(/comMovimento\(\) \? cenaDaVez\(\) : 'antes'/.test(atualizar), 'o Atualizar não usa a animação da vez')
exige(/telaDeCelular\(\) \? 'orbita' : `layout-\$\{estiloDaqui\(\)\}`/.test(cenas), 'a Órbita é só do celular; a tela grande usa a cena do layout escolhido')

if (falhas.length) { console.error('Trava do nome único no Atualizar:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log('Atualizar: um nome só, o grande e claro, e 4 animações, uma diferente a cada vez, nas duas telas.')
