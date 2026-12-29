// O Timi aprende jeitos novos de pedir (dono 29/12): o molde sem nomes, a prova de que as regras fazem igual, e o uso com outra pessoa e outro cartão.
// Rodar: node scripts/testar-jeitos-timi.mjs (as travas rodam junto com o teste do apoio).
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { entender, jeitoNovo } from './agente-carregar.mjs'
import { base } from './testar-agente.mjs'

const { jeitoDe, moldeDe, usarJeito } = jeitoNovo
const H = (d, h = 18) => Date.parse(`2026-12-${d}T${String(h).padStart(2, '0')}:00:00-03:00`)
const acao = (acao, itens, mais = {}) => ({ formato: 'acao', transcricao: '', resposta: 'Confira:', acao, itens, pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', valor: '', ...mais })
const cria = (formato, titulo, pessoas, prazo, mais = {}) => ({ formato, transcricao: '', titulo, descricao: '', pessoas, responsavel: pessoas[0] ?? '', prazo, nivel: 'normal', local: '', link: '', duvida: '', pergunta: '', prioridade: 'normal', ...mais })
/** [o que disse, o que o apoio entendeu e a pessoa confirmou, o molde, outra frase igual, o que ela tem de montar] */
const APRENDE = [
  ['mete um gás no mutirão', acao('cobrar', ['mutirao'], { descricao: 'Como está?' }), 'mete um gas n@ {c}', 'Mete um gás na vacina!', { acao: 'cobrar', itens: ['vacina'] }],
  ['bora botar ponto final na frota', acao('concluir', ['frota']), 'bora botar ponto final n@ {c}', 'bora botar ponto final no ofício', { acao: 'concluir', itens: ['oficio'] }],
  ['convoca a Ana numa missão: contar as vacinas até sexta', cria('simples', 'Contar as vacinas', ['ana'], Date.parse('2027-01-01T18:00:00-03:00')), 'convoca {p} numa missao {t}', 'convoca o Marcos numa missão: pintar o muro até quarta', { formato: 'simples', pessoas: ['marcos'], titulo: 'Pintar o muro', prazo: H(30) }],
  ['larga o mutirão nas costas do Marcos', acao('passar', ['mutirao'], { pessoas: ['marcos'] }), 'larga {c} nas costas d@ {p}', 'larga a frota nas costas da Ana', { acao: 'passar', itens: ['frota'], pessoas: ['ana'] }],
  ['dá um chacoalhão no Carlos por causa do mutirão', acao('cobrar', ['mutirao'], { pessoas: ['carlos'] }), 'da um chacoalhao n@ {p} por causa d@ {c}', 'dá um chacoalhão na Ana por causa da vacina', { acao: 'cobrar', itens: ['vacina'] }],
  ['Timi, cancela de vez aquela reforma da creche.', acao('encerrar', ['creche']), 'cancela de vez aquela {c}', 'cancela de vez aquela reforma da creche', { acao: 'encerrar', itens: ['creche'] }],
  ['pode me esperar lá no orçamento', acao('reuniao_aceitar', ['orcam']), 'pode me esperar la n@ {c}', 'pode me esperar lá no orçamento', { acao: 'reuniao_aceitar', itens: ['orcam'] }],
]
const NAO = [
  ['mete um gás no Zé do trator do mutirão', acao('cobrar', ['mutirao']), 'nome fora da lista'],
  ['mete um gás 82999998888 no mutirão', acao('cobrar', ['mutirao']), 'número'],
  ['seu burro, mete um gás no mutirão', acao('cobrar', ['mutirao']), 'ofensa'],
  ['larga o mutirão nas costas do Marcos', acao('passar', ['mutirao'], { pessoas: ['ana'] }), 'pessoa diferente da que foi dita'],
  ['mete um gás na turma', acao('cobrar', ['mutirao']), 'o cartão não está na frase'],
  ['mutirão', acao('cobrar', ['mutirao']), 'sem palavra de pedir'],
  ['convoca a Ana numa missão: contar as vacinas até sexta', cria('simples', 'Contar as vacinas', ['ana'], H(28)), 'dia diferente do que a pessoa disse'],
]
export function conferirJeitos() {
  const falhas = [], c = { ...base }, srv = createRequire(import.meta.url)(fileURLToPath(new URL('../functions/timi-jeitos.js', import.meta.url)))
  for (const [f, j, molde, outra, espera] of APRENDE) {
    const x = jeitoDe(f, j, c)
    if (x?.de !== molde) { falhas.push(`"${f}": aprendeu ${JSON.stringify(x)}`); continue }
    if (!srv.moldeOk(x.de) || !Object.hasOwn(srv.FAZ, x.faz)) falhas.push(`o servidor recusa "${x.de}"`)
    const r = usarJeito(outra, [x], c)?.r.j
    for (const [k, v] of Object.entries(espera)) if (JSON.stringify(r?.[k]) !== JSON.stringify(v)) falhas.push(`"${outra}": ${k} = ${JSON.stringify(r?.[k])}`)
    if (/ana|marcos|carlos/.test(moldeDe(outra, c)) && !/semana/.test(outra)) falhas.push(`o molde de "${outra}" levou o nome`)
  }
  for (const [f, j, por] of NAO) { const x = jeitoDe(f, j, c); if (x) falhas.push(`aprendeu "${f}" (${por}): ${x.de}`) }
  for (const de of ['cobra {c} 123', 'liga para ana@x.com {c}', '{c} {t}', 'gas', 'mete {c} e {c}', '{c}']) if (srv.moldeOk(de)) falhas.push(`o servidor aceita "${de}"`)
  // um jeito guardado que não fecha com as regras não monta nada
  if (usarJeito('mete um gás no foguete', [{ de: 'mete um gas n@ {c}', faz: 'cobrar' }], c)) falhas.push('montou cobrança de cartão que não existe')
  if (!entender('cobra o mutirão', c)) falhas.push('as regras de base mudaram')
  return falhas
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const f = conferirJeitos(); console.log(f.join('\n') || 'Jeitos novos de pedir: aprende sem nomes, faz igual e recusa o resto.'); process.exit(f.length ? 1 : 0) }
