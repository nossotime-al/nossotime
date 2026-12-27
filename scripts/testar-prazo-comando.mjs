// Dono 27/12: o "Virar comando" da reunião punha "Prazo: 15/01/2027" só no texto e o campo ficava no padrão de 2 dias, então o Timi dizia
// "vence hoje" em comando de janeiro. Aqui: o prazo escrito vira a data do campo. Não toca no banco. Rodar: node scripts/testar-prazo-comando.mjs
import { readFileSync } from 'node:fs'
import { modelo } from './agente-carregar.mjs'
const { prazoDoTexto, paraCampo } = modelo
const AGORA = Date.UTC(2026, 11, 25, 23, 23) // 25/12/2026, 20h23 em Maceió
const falhas = [], confere = (nome, ok, veio) => { if (!ok) falhas.push(`${nome} | veio: ${JSON.stringify(veio)}`) }
const campo = (t) => { const n = prazoDoTexto(t, AGORA); return n ? paraCampo(n) : null }
confere('dd/mm/aaaa', campo('15/01/2027') === '2027-01-15T18:00', campo('15/01/2027'))
confere('dd/mm/aa', campo('15/01/27') === '2027-01-15T18:00', campo('15/01/27'))
confere('dd/mm no ano que vem', campo('até 15/01') === '2027-01-15T18:00', campo('até 15/01'))
confere('dd/mm ainda este ano', campo('30/12') === '2026-12-30T18:00', campo('30/12'))
confere('sem data: fica o padrão do formulário', campo('o quanto antes') === null)
confere('data que já passou: fica o padrão', campo('10/12/2026') === null)
confere('data impossível: fica o padrão', campo('45/13/2027') === null)
const a = readFileSync(new URL('../src/telas/AnaliseIA.tsx', import.meta.url), 'utf8')
confere('Virar comando leva o prazo para o campo', /prazoDoTexto\(ate\)/.test(a) && /prazo: paraCampo\(p\)/.test(a) && /\$\{ate\}\.`, ate,/.test(a))
confere('o formulário usa o prazo que chegou', /pre\.prazo \?\? paraCampo/.test(readFileSync(new URL('../src/telas/NovoItem.tsx', import.meta.url), 'utf8')))
console.log(falhas.length ? falhas.map((x) => 'FALHOU ' + x).join('\n') : 'Prazo do comando da reunião: vai para o campo.')
if (falhas.length) process.exit(1)
