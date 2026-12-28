/*
 * Trava da barra de baixo do celular (dono 28/12 08h50: "Volte o chat para o lugar das anotações e coloque as anotações
 * onde está o chat"; muda o pedido das 02h17). Na tela grande nada muda.
 *  1) a barra é, nesta ordem: Painel, Demandas, Timi, Reuniões e Chat, com a conta de mensagens novas;
 *  2) Minhas anotações e Meus lembretes ficam no Menu do celular, cada um com o "?", e o Chat não se repete lá;
 *  3) o Timi, a lição do dia e o "?" dizem o lugar certo.
 */
import { readFileSync } from 'node:fs'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }
const app = ler('src/App.tsx').replace(/\/\*[\s\S]*?\*\//g, '')
const barra = /<nav className=\{'dock'[\s\S]*?<\/nav>/.exec(app)?.[0] ?? ''

const ordem = [...barra.matchAll(/aba\('(\w+)'|href="#novo" className=\{'(central)/g)].map((m) => m[1] ?? 'timi').filter((x) => x !== 'prefeitura')
exige(ordem.join(' ') === 'painel caixa timi reunioes chat', `a ordem da barra mudou: ${ordem.join(', ') || 'não achei a barra'}`)
exige(/\{!soEstaTela && aba\('chat', 'chat', 'Chat', chatsNovos\)\}/.test(barra), 'o Chat não está na barra em todos os aparelhos, com a conta de mensagens novas')

const linha = (href) => app.split('\n').find((l) => l.includes(`<a href="${href}" className="menu-item"`)) ?? ''
exige(/\{noCelularAgora && <a href="#anotacoes"[^\n]*Minhas anotações<Ajuda chave="g6-menu-anotacoes" \/><\/a>\}/.test(linha('#anotacoes')), 'Minhas anotações saiu do Menu do celular ou perdeu o "?"')
exige(/\{noCelularAgora && podeLembrete\(eu\.tipo\) && <a href="#caixa\/meus"[^\n]*Meus lembretes<Ajuda chave="g6-menu-lembretes" \/><\/a>\}/.test(linha('#caixa/meus')), 'Meus lembretes saiu do Menu do celular ou perdeu o "?"')
exige(!linha('#chat'), 'o Chat está repetido no Menu')

for (const a of ['src/lib/ajuda.ts', 'functions/ajuda.json']) exige(/['"]g6-menu-anotacoes['"]:/.test(ler(a)) && /['"]g6-menu-lembretes['"]:/.test(ler(a)), `falta o texto do "?" em ${a}`)
const memoria = ler('src/lib/agente/memoria.ts')
exige(/No celular o Chat fica na barra de baixo/.test(memoria) && /no celular fica no Menu, no alto da tela/.test(memoria), 'o Timi diz o lugar errado do Chat ou das anotações')
exige(!/O Chat fica no Menu/.test(ler('src/lib/ensino.ts')), 'a lição do dia manda procurar o Chat no Menu')

if (falhas.length) { console.error('Trava da barra de baixo do celular:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log('Barra de baixo do celular: Painel, Demandas, Timi, Reuniões e Chat; anotações e lembretes no Menu.')
