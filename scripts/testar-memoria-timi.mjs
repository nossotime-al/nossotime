// As 500 perguntas do Timi (dono 27/12): cada uma passa pelo mesmo caminho da tela, no lugar de chefe e no de Servidor(a).
// Não toca no banco nem na internet. Rodar: node scripts/testar-memoria-timi.mjs (as travas também rodam).
// Com --ver, mostra o que ele responde. Com --lista arquivo.json, grava as 500 com a resposta.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { entender, memoria, naoEntendi, sobreQuem } from './agente-carregar.mjs'
import { base as chefe } from './testar-agente.mjs'
import { DADOS, responde } from './testar-gestao-timi.mjs'
import { NA_HORA } from './timi-500.mjs'

const { MEMORIA, chave, lembrar } = memoria
// dono 27/12 21h33: o Servidor(a) usa tudo o que o Timi faz (cria também), como o app monta
const servidor = { ...chefe, cria: true, podeObra: false, nomeTipo: 'Tarefa', vida: { ...chefe.vida, eu: { ...chefe.vida.eu, tipo: 'setor' }, membros: chefe.vida.membros.map((m) => (m.id === 'eu' ? { ...m, tipo: 'setor' } : m)) } }
// os nomes de verdade das páginas de dados, e não os do exemplo
const nomes = new Map([...readFileSync(new URL('../src/telas/DadosTela.tsx', import.meta.url), 'utf8').matchAll(/\{ id: '([^']+)', nome: '([^']+)'[^\n]*?assunto: '([^']+)' \}/g)].map((m) => [m[1], { id: m[1], nome: m[2], assunto: m[3] }]))
// a alfabetização vem do INEP e não está no exemplo
const alfa = { em: 1, fonte: 'INEP', plural: '', coletado_em: Date.UTC(2026, 11, 26), numeros: [{ id: 'alfabetizados', nome: 'Crianças alfabetizadas no 2º ano', alias: ['alfabetizadas'], frase: 'A alfabetização no 2º ano está em 58%.', situacao: 'neutro', peso: 1, valor: 58, mostra: '58%', prev: {} }] }
const dados = { ...DADOS, fontes: [...nomes.values()], leituras: { ...DADOS.leituras, aprendizagem: alfa } }

/** O caminho de src/telas/ComandoVoz.tsx (conversar), com dados de exemplo. */
const ehChefe = (c) => c.vida.eu.tipo !== 'setor'
export function perguntar(t, c = chefe) {
  const e = entender(t, c)
  if (ehChefe(c) && !e?.calma && !e?.sei && !(e && (e.j.formato !== 'resposta' || e.pendente) && !(e.j.formato === 'resposta' && /\?\s*$/.test(t)))) { const g = responde(t, dados); if (g) return { de: g.assunto, texto: g.texto ?? '', abrir: g.abrir ?? '' } }
  const r = e ?? entender(t, { ...c, sozinho: true }) ?? sobreQuem(t, c)
  if (!r) return { de: 'não sabe', texto: naoEntendi(c, false, 0, t).j.resposta, abrir: '' }
  return { de: r.j.formato !== 'resposta' ? 'virou pedido' : r.sei ? 'memória' : 'app', texto: r.j.resposta ?? '', abrir: r.j.abrir ?? '' }
}
const NAO_SEI = /^(?:Não entendi|Ainda não entendi|Não consegui entender|Não achei esse dado)/

export function testarMemoria(ver = false) {
  const falhas = [], lista = [], vistas = new Map()
  const unica = (q, onde) => { const k = chave(q) || q; if (vistas.has(k)) falhas.push(`"${q}" é a mesma pergunta que "${vistas.get(k)}"`); vistas.set(k, q); void onde }
  // o que as regras já sabem vem de lá: a lista mostra o que ele responde de verdade
  for (const [tema, fatos] of Object.entries(MEMORIA)) for (const [q, resposta, mais = {}] of fatos) {
    unica(q)
    for (const texto of [resposta, mais.equipe].filter(Boolean)) if (texto.length > 190 || /—|\bIA\b|Gemini|Meta AI|undefined/.test(texto)) falhas.push(`"${q}" → resposta longa ou com palavra proibida`)
    if (mais.ja) { for (const c of [chefe, servidor]) for (const dito of [q, ...(mais.ou ?? [])]) { const r = perguntar(dito, c); if (['não sabe', 'virou pedido'].includes(r.de) || NAO_SEI.test(r.texto) || lembrar(dito, ehChefe(c))) falhas.push(`"${dito}" (${ehChefe(c) ? 'chefe' : 'servidor'}) → ${r.de}: ${r.texto}`) } }
    else for (const [c, certa] of [[chefe, resposta], [servidor, mais.equipe ?? resposta]]) for (const dito of [q, ...(mais.ou ?? []), q.replace(/[?,]/g, '').toLowerCase(), `Oi Timi, ${q}`]) {
      const r = perguntar(dito, c); if (r.texto !== certa) falhas.push(`"${dito}" (${ehChefe(c) ? 'chefe' : 'servidor'}) → ${r.de}: ${r.texto}`)
    }
    lista.push({ tema, pergunta: q, resposta, equipe: mais.equipe ?? '', tipo: 'decorada' })
  }
  for (const [tema, [quem, de, l]] of Object.entries(NA_HORA)) for (const q of l) {
    unica(q); if (lembrar(q, true)) falhas.push(`"${q}" muda todo dia e não pode vir da memória`)
    for (const c of quem === 'todos' ? [chefe, servidor] : [chefe]) { const r = perguntar(q, c); if (ver) console.log(`\n> ${q}${ehChefe(c) ? '' : ' (servidor)'}\n[${r.de}${r.abrir ? ' → ' + r.abrir : ''}] ${r.texto}`); if (['não sabe', 'virou pedido', 'memória'].includes(r.de) || NAO_SEI.test(r.texto)) falhas.push(`"${q}" (${ehChefe(c) ? 'chefe' : 'servidor'}) → ${r.de}: ${r.texto}`) }
    lista.push({ tema, pergunta: q, resposta: '', equipe: '', quem, de, tipo: 'na hora' })
  }
  // um dia de trabalho (dono 27/12 12h39): a resposta tem que ser a da pergunta, e não uma parecida
  for (const [q, certa] of [['cheguei agora, o que aconteceu ontem?', /^Ontem: /], ['quem está com muita coisa?', /^Carlos Lima: 2 em aberto/], ['o que já foi feito hoje?', /^Hoje: /], ['quem ainda não respondeu o convite da reunião?', /^(?:Todos já responderam|.+: .+\.$)/m], ['que horas é minha primeira reunião?', /^28\/12 às 09:00/], ['a equipe já viu o que mandei?', /^Ainda sem ciência: /], ['não estou achando o comando do telhado', /^Está com Marcos Dias/], ['quantos dias o Marcos quer a mais?', /pedido de mais prazo/], ['o que ficou pendente da semana passada?', /atrasados/], ['o prefeito quer saber da dengue, o que eu digo?', /^Dengue:/], ['obrigado, até amanhã', /^Estou aqui/]]) { const r = perguntar(q); if (!certa.test(r.texto)) falhas.push(`"${q}" → ${r.de}: ${r.texto}`) }
  // pedido de verdade nunca cai na memória
  for (const t of ['Ana, levantar o estoque de vacinas até sexta', 'cobra o Carlos do mutirão', 'apaga o comando do telhado', 'conclui o mutirão', 'marca uma reunião com a Ana amanhã às 9h', 'marcar uma reunião', 'apagar um comando', 'cancela', 'sim', 'criar um lembrete', 'muda a cor para vinho', 'dá ciência em tudo', 'passa o mutirão para a Rita', 'reabre a compra das cadeiras', 'quero criar uma tarefa', 'me lembra de pedir mais prazo amanhã']) if (lembrar(t, true)) falhas.push(`"${t}" é pedido, não pergunta`)
  return { falhas, total: lista.length, lista }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = testarMemoria(process.argv.includes('--ver')), g = process.argv.indexOf('--lista')
  if (g > 0) writeFileSync(process.argv[g + 1], JSON.stringify(r.lista, null, 1))
  for (const f of r.falhas) console.error('ERRO ' + f)
  console.log(`${r.total} perguntas, ${r.falhas.length} falhas.`); if (r.falhas.length) process.exit(1)
}
