// No perfil do Governo, o Timi responde os dados de qualquer município do estado (dono 28/12: "Se o perfil é gov ele ver todo o estado e não só a
// capital"). Exemplos, sem banco nem internet. Rodar: node scripts/testar-cidades-timi.mjs (testar-dados-timi.mjs também roda, e ele está nas travas).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cidades, gestao } from './agente-carregar.mjs'

const { cidadeNaFrase, deQueCidade, responderCidade, comLugar } = cidades, { assuntoDe } = gestao
/** Os 102 municípios de Alagoas (IBGE). O código aqui é só a ordem. */
const NOMES = "Água Branca, Anadia, Arapiraca, Atalaia, Barra de Santo Antônio, Barra de São Miguel, Batalha, Belém, Belo Monte, Boca da Mata, Branquinha, Cacimbinhas, Cajueiro, Campestre, Campo Alegre, Campo Grande, Canapi, Capela, Carneiros, Chã Preta, Coité do Nóia, Colônia Leopoldina, Coqueiro Seco, Coruripe, Craíbas, Delmiro Gouveia, Dois Riachos, Estrela de Alagoas, Feira Grande, Feliz Deserto, Flexeiras, Girau do Ponciano, Ibateguara, Igaci, Igreja Nova, Inhapi, Jacaré dos Homens, Jacuípe, Japaratinga, Jaramataia, Jequiá da Praia, Joaquim Gomes, Jundiá, Junqueiro, Lagoa da Canoa, Limoeiro de Anadia, Maceió, Major Isidoro, Maragogi, Maravilha, Marechal Deodoro, Maribondo, Mar Vermelho, Mata Grande, Matriz de Camaragibe, Messias, Minador do Negrão, Monteirópolis, Murici, Novo Lino, Olho d'Água das Flores, Olho d'Água do Casado, Olho d'Água Grande, Olivença, Ouro Branco, Palestina, Palmeira dos Índios, Pão de Açúcar, Pariconha, Paripueira, Passo de Camaragibe, Paulo Jacinto, Penedo, Piaçabuçu, Pilar, Pindoba, Piranhas, Poço das Trincheiras, Porto Calvo, Porto de Pedras, Porto Real do Colégio, Quebrangulo, Rio Largo, Roteiro, Santa Luzia do Norte, Santana do Ipanema, Santana do Mundaú, São Brás, São José da Laje, São José da Tapera, São Luís do Quitunde, São Miguel dos Campos, São Miguel dos Milagres, São Sebastião, Satuba, Senador Rui Palmeira, Tanque d'Arca, Taquarana, Teotônio Vilela, Traipu, União dos Palmares, Viçosa".split(', ')
const LISTA = Object.fromEntries(NOMES.map((n, i) => [String(2700000 + i), n]))
/** [frase, cidade (null = nenhuma), a frase sem a cidade] */
const FRASES = [
  ['Vacinação em Penedo', 'Penedo', 'Vacinação'], ['Como está a vacinação em penedo?', 'Penedo', 'Como está a vacinação?'], ['E em Arapiraca?', 'Arapiraca', 'E?'], ['Vacinação em Maceió', 'Maceió', 'Vacinação'], ['quantos casos de dengue tem na cidade de São Miguel dos Campos?', 'São Miguel dos Campos', 'quantos casos de dengue tem?'],
  ["dengue em olho d'agua das flores", "Olho d'Água das Flores", 'dengue'], ['dengue em Olho dagua Grande', "Olho d'Água Grande", 'dengue'], ['mortalidade no município de União dos Palmares', 'União dos Palmares', 'mortalidade'], ['emendas para Limoeiro de Anadia', 'Limoeiro de Anadia', 'emendas'], ['emendas para Anadia', 'Anadia', 'emendas'],
  ['vacinação em Batalha', 'Batalha', 'vacinação'], ['Batalha', 'Batalha', ''], ['que maravilha de vacinação', null], ['a batalha contra a dengue', null], ['Messias, como está a dengue?', null], ['dengue em Messias', 'Messias', 'dengue'], ['vacinação em Palmeira', 'Palmeira dos Índios', 'vacinação'], ['vacinação em Delmiro', 'Delmiro Gouveia', 'vacinação'], ['recursos da União', null],
  ['vacinação em Santana', null], ['como está a vacinação?', null], ['Como está a segurança em Alagoas', null], ['quanto temos de emendas?', null], ['Rio Largo recebeu quanto de emenda?', 'Rio Largo', 'recebeu quanto de emenda?'], ['posto na igreja', null],
]
const HORA = /Última atualização: \d\d\/\d\d\/\d{4}, às \d\d:\d\d|Última atualização: /
const COLETA = Date.UTC(2026, 11, 28, 9, 12), FONTES = [{ id: 'datasus2', nome: 'DATASUS', assunto: 'Saúde' }, { id: 'desemprego', nome: 'Desemprego do trimestre', assunto: 'Economia e população' }, { id: 'homicidios', nome: 'Homicídios: série', assunto: 'Segurança' }, { id: 'aeroporto', nome: 'Aeroporto: passageiros e voos', assunto: 'Economia e população' }]
const num = (id, nome, mostra, situacao = 'bom') => ({ id, nome, mostra, valor: 1, frase: `${nome} está em ${mostra}.`, situacao, peso: 1, prev: {} })
const leitura = (numeros) => ({ em: COLETA, coletado_em: COLETA, fonte: 'SI-PNI, Ministério da Saúde', plural: 'vacinas', numeros })
const pedido = (tipo, nome, leituras) => ({ dados: { fontes: FONTES, leituras, resumo: [], lugar: { tipo, nome } }, area: null, claro: false, fundo: true, estado: tipo === 'estado', ler: async () => null })
const ESTADO = pedido('estado', 'Alagoas', { datasus_pni: leitura([num('tv', 'Tríplice viral', '95,6%'), num('bcg', 'BCG', '91%')]), desemprego: leitura([num('d', 'Taxa de desemprego', '8,1%')]), aeroporto: leitura([num('passageiros', 'Passageiros no aeroporto', '2.310.000')]) })
ESTADO.ler = async (f) => (f === 'aeroporto/principal/nome' ? 'Maceió' : null)
const DADOS = { Penedo: { datasus_pni: leitura([num('tv', 'Tríplice viral', '71,2%', 'ruim'), num('bcg', 'BCG', '80%')]), homicidios: leitura([num('h', 'Homicídios no ano', '14', 'ruim')]) }, Arapiraca: { datasus_pni: leitura([num('tv', 'Tríplice viral', '88,3%')]) } }

export async function testarCidades(ver = false) {
  const falhas = []
  if (NOMES.length !== 102) falhas.push(`a lista tem ${NOMES.length} municípios`)
  for (const [t, nome, sem] of FRASES) { const c = cidadeNaFrase(t, LISTA); if ((c?.nome ?? null) !== nome || (sem !== undefined && c?.sem !== sem)) falhas.push(`"${t}" → ${c ? `${c.nome} | "${c.sem}"` : 'nenhuma cidade'}`) }
  // toda cidade é achada pelo nome inteiro, e nenhuma vira outra
  for (const n of NOMES) for (const t of [`vacinação em ${n}`, `vacinação em ${n.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}`]) { const c = cidadeNaFrase(t, LISTA); if (c?.nome !== n || c.sem !== 'vacinação') falhas.push(`"${t}" → ${c?.nome} | "${c?.sem}"`) }
  // a conversa inteira, no mesmo caminho da tela (src/telas/gestaoTimi.ts)
  let antes = {}
  const diz = async (t) => {
    const q = deQueCidade(t, LISTA, antes, 'Alagoas'); if (!q) return null
    const b = assuntoDe(q.pergunta, antes.pergunta ? 'dados' : undefined); if (b?.assunto !== 'dados') return null
    const x = await responderCidade(t, q.pergunta, q.cidade, { ...pedido('municipio', q.cidade.nome, DADOS[q.cidade.nome] ?? {}), claro: b.claro }, { ...ESTADO, claro: b.claro })
    if (x) antes = { cidade: x.dela ? q.cidade : undefined, pergunta: q.pergunta }
    if (ver) console.log(`\n> ${t}\n${x?.r.texto ?? '(não é daqui)'}`)
    return x?.r
  }
  const confere = async (t, re, nao) => { const r = await diz(t), s = r ? `${r.texto}\n${JSON.stringify(r.quadro ?? '')}` : ''; if (!r || !re.test(s) || nao?.test(s)) falhas.push(`"${t}" → ${s || 'sem resposta'}`); return r }
  const r1 = await confere('Vacinação em Penedo', /em Penedo[\s\S]*71,2%/, /95,6/); if (!HORA.test(r1?.texto ?? '') || !/SI-PNI/.test(r1?.texto ?? '')) falhas.push('a resposta da cidade perdeu a fonte ou a hora'); if (r1?.abrir) falhas.push('a resposta da cidade abre a página do estado')
  await confere('E em Arapiraca?', /em Arapiraca[\s\S]*88,3%/, /71,2|95,6/)
  await confere('vacinação em Penedo', /71,2%/); await confere('e os homicídios?', /em Penedo[\s\S]*14/)
  // a cidade não tem: diz que é do estado, nunca passa o número do estado como dela
  await confere('desemprego em Penedo', /em Alagoas: 8,1%[\s\S]*não tenho este número separado para Penedo/, /em Penedo:/)
  antes = {}; await confere('Vacinação em Maceió', /não tenho este número separado para Maceió[\s\S]*95,6%/)
  // o aeroporto do estado fica numa cidade: é o número dela mesma (dono 28/12 15h41, foto)
  antes = {}; await confere('Veja em dados públicos a quantidade de passageiros aeroporto de Maceió', /em Maceió: 2\.310\.000/, /separado|Não tenho/)
  antes = {}; await confere('passageiros do aeroporto de Penedo', /em Maceió: 2\.310\.000[\s\S]*Não tenho dado de aeroporto em Penedo/)
  antes = {}; await confere('quantos homicídios em Traipu?', /Ainda não tenho este dado de Traipu/, /\d%/)
  antes = { cidade: { codigo: '1', nome: 'Penedo' }, pergunta: 'vacinação' }; for (const t of ['e em Alagoas?', 'e no estado?', 'como está a dengue?']) if (deQueCidade(t, LISTA, antes, 'Alagoas')) falhas.push(`"${t}" ficou preso em Penedo`)
  if (deQueCidade('a cidade tem museu?', LISTA, {}, 'Alagoas')) falhas.push('"a cidade tem museu?" não diz qual cidade')
  if (comLugar({ texto: 'x', abrir: '' }, 'Penedo').texto !== 'x') falhas.push('resposta sem quadro mudou')
  const tela = readFileSync(new URL('../src/telas/gestaoTimi.ts', import.meta.url), 'utf8')
  if (!/lerFonte\('lugar\/tipo'\) === 'estado'\) \{[\s\S]{0,200}deQueCidade/.test(tela)) falhas.push('só o perfil de governo pergunta dos outros municípios')
  if (!/`\$\{raiz\}\/\$\{f\}`/.test(tela)) falhas.push('o dado guardado na memória tem que separar uma cidade da outra')
  return { falhas, total: FRASES.length + NOMES.length * 2 + 10 }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = await testarCidades(process.argv.includes('--ver')); for (const f of r.falhas) console.error('ERRO ' + f); console.log(`Timi e os municípios: ${r.total} perguntas, ${r.falhas.length} falhas.`); if (r.falhas.length) process.exit(1) }
