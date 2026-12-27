/*
 * Trava da janela das fotos (dono 27/12: "deixar uma padrão e, quando quiser, com os layouts do app também").
 * A janela abre no Padrão, o botão Layout oferece todos os layouts do app, e cada um tem desenho próprio. O celular não muda.
 */
import { readFileSync } from 'node:fs'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const tela = ler('src/telas/CinemaVistoria.tsx'), css = ler('src/telas/cinema-no-layout.css'), padrao = ler('src/telas/cinema-vistoria.css'), estilos = ler('src/lib/estilo.ts')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }

const ids = [...estilos.slice(estilos.indexOf('export const ESTILOS'), estilos.indexOf('export const ESTILO_PADRAO')).matchAll(/id: '(\w+)'/g)].map((m) => m[1]).filter((id) => id !== 'cockpit')
exige(ids.length >= 9, 'não achei os layouts do app em src/lib/estilo.ts')
for (const id of ids) exige(css.includes(`.cin[data-janela=${id}]`), `o layout ${id} não tem desenho na janela das fotos (cinema-no-layout.css)`)
exige(/JANELAS[^\n]*id: 'padrao', nome: 'Padrão'[^\n]*ESTILOS\.flatMap/.test(tela), 'a escolha da janela perdeu o Padrão ou não usa mais a lista de layouts do app')
exige(tela.includes("? (guardada as Janela) : 'padrao'"), 'a janela das fotos não abre mais no Padrão')
exige(tela.includes('cin-bt-lay') && tela.includes('janela_foto: x.id'), 'o botão Layout da janela das fotos sumiu ou não guarda a escolha na conta')
exige(tela.includes('const cel = telaDeCelular()') && tela.includes('{!cel && <button') && tela.includes('!cel && JANELAS.some'), 'o celular passou a mudar com o layout da janela das fotos')
exige(!/html\[data-(cara|estilo)/.test(css + padrao), 'a janela das fotos voltou a seguir o layout do app em vez da escolha feita nela')

if (falhas.length) { console.error('Trava da janela das fotos:\n - ' + falhas.join('\n - ')); process.exit(1) }
console.log(`Janela das fotos: Padrão e ${ids.length} layouts, tudo no lugar.`)
