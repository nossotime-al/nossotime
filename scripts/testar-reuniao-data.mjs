/* Trava (dono 27/12): reunião não começa em outro dia sem a observação e sem avisar todos, e mudar a data avisa e pede a resposta de novo. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { camposDaMudanca, dataPorExtenso, emOutroDia, mudouData, quemAvisar } from '../src/lib/reuniaoData.ts'

const em = (s) => Date.parse(s + ':00-03:00'), hoje = em('2026-12-27T16:00'), marco = em('2027-03-03T15:00')
const r = { quando: marco, criador: 'chefe', ata_de: { id: 'ana', nome: 'Ana' }, participantes: {
  ana: { nome: 'Ana', status: 'aceito', em: 1 }, beto: { nome: 'Beto', status: 'recusado', justificativa: 'viagem' }, caio: { nome: 'Caio', status: 'pedido' }, dora: { nome: 'Dora', status: 'ciente' } } }

assert.ok(emOutroDia(r, hoje), 'marcada para 3 de março e iniciada hoje: tem que perguntar')
assert.ok(emOutroDia({ quando: em('2026-12-26T15:00') }, hoje), 'a de ontem também')
assert.ok(!emOutroDia({ quando: em('2026-12-27T09:00') }, hoje), 'no dia marcado, abre direto')
assert.ok(!emOutroDia({ quando: em('2026-12-27T23:50') }, em('2026-12-28T00:05')), 'virou a meia-noite: é a mesma reunião')
assert.ok(emOutroDia({ quando: em('2026-12-28T08:00') }, em('2026-12-27T22:30')), 'o dia é o de Maceió, não o de Londres')
assert.equal(dataPorExtenso(marco, hoje), '3 de março de 2027, 15:00')
assert.equal(dataPorExtenso(hoje, hoje), '27 de dezembro, 16:00')
assert.ok(!mudouData(marco + 25e3, marco) && mudouData(marco, marco + 6e4), 'salvar sem mexer na data não avisa ninguém')

const c = camposDaMudanca(r, { id: 'chefe', nome: 'Chefe' }, hoje, hoje)
assert.deepEqual(c.data_mudou, { de: marco, por: 'Chefe', em: hoje })
assert.equal(c.quando, hoje)
for (const id of ['beto', 'dora']) assert.equal(c[`participantes/${id}`].status, 'convidado', `${id} responde de novo`)
assert.ok(!('participantes/ana' in c), 'dono 27/12: quem faz a ata já faz parte da reunião e não precisa aceitar de novo (só recebe o aviso)')
assert.ok(!('participantes/caio' in c), 'quem só pediu para participar continua esperando a aprovação')
assert.ok(!('participantes/ana' in camposDaMudanca(r, { id: 'ana', nome: 'Ana' }, hoje, hoje)), 'quem muda a data não responde a si mesmo')
assert.deepEqual(quemAvisar(r, 'chefe').sort(), ['ana', 'beto', 'dora'])
assert.ok(quemAvisar(r, 'adm').includes('chefe'), 'o ADM iniciou: quem chamou também fica sabendo')

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const telas = ['src/telas/Reunioes.tsx', 'src/telas/CentralReuniao.tsx', 'src/telas/SalaVideo.tsx', 'src/lib/acoesTimi.ts'].map(ler).join('\n')
assert.ok(!/mudarReuniao\([^\n]*(status: 'ativa'|quando:)/.test(telas), 'iniciar é iniciarReuniao e mudar a data é remarcarReuniao: são elas que avisam')
assert.ok((ler('src/telas/Reunioes.tsx').match(/<IniciarOutroDia /g) ?? []).length === 1 && /<DataMudou r=\{r\}/.test(ler('src/telas/Reunioes.tsx')) && /<DataMudou r=\{r\}/.test(ler('src/telas/Painel.tsx')) && /<DataMudou r=\{r\}/.test(ler('src/telas/CenaDoItem.tsx')), 'a pergunta e a observação estão nas telas')
assert.ok(/orbita && comRodape && <button[^\n]*setOpcoes\(true\)/.test(ler('src/telas/Reunioes.tsx')), 'no celular, Mais opções é o caminho para iniciar, editar e excluir')
console.log('ok: reunião em outro dia pergunta, avisa e deixa a observação')
