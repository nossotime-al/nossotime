import { limpa, mostra, uteis, type RespostaGestao } from './dados'
import { responderQualquerDado, type Pedido } from './detalhes'

/*
 * O Governo pergunta de qualquer município do estado (dono 28/12: "Se tem dados da vacinação em Maceió tem que ter dos outros 101 municípios
 * também" / "Se o perfil é gov ele ver todo o estado e não só a capital"). A coleta de cada cidade é de functions/municipios.js; aqui o Timi acha a
 * cidade na frase e responde com os números dela, sempre com o nome no título. Número do estado nunca sai como se fosse da cidade: quando a cidade
 * não tem aquele dado, ele diz isso e mostra o do estado com o nome do estado. Trava em scripts/testar-cidades-timi.mjs.
 */
export type Cidade = { codigo: string; nome: string }
/** Nomes que também são palavra comum ou nome de gente: só valem com "em", "de", "no" antes ("em Batalha"), ou sozinhos na frase. */
const COMUNS = new Set(['maravilha', 'batalha', 'capela', 'messias', 'pilar', 'cajueiro', 'carneiros', 'palestina', 'belem', 'campestre', 'roteiro', 'atalaia', 'branquinha', 'campo grande', 'boca da mata', 'olivenca', 'jundia', 'vicosa'])
/** Começos de nome que não dizem a cidade sozinhos. */
const GENERICOS = new Set(['santa', 'santana', 'barra', 'campo', 'lagoa', 'feira', 'matriz', 'passo', 'porto', 'monte', 'colonia', 'coqueiro', 'igreja', 'estrela', 'limoeiro', 'senador', 'major', 'ouro', 'feliz', 'joaquim', 'paulo'])
const PREP = new Set(['em', 'de', 'do', 'da', 'no', 'na', 'para', 'pra', 'pro', 'e', 'sobre']), ANTES = new Set(['em', 'de', 'do', 'da', 'no', 'na', 'para', 'pra', 'pro', 'sobre', 'cidade', 'municipio', 'prefeitura'])

type Pedaco = { w: string; i: number; f: number }
/** As palavras da frase com o lugar delas. "d'Água", "d’Água" e "dagua" são a mesma. */
const pedacos = (t: string): Pedaco[] => {
  const l = [...t.matchAll(/[\p{L}\p{M}\d]+/gu)].map((m) => ({ w: limpa(m[0]), i: m.index, f: m.index + m[0].length })).filter((x) => x.w), out: Pedaco[] = []
  for (let k = 0; k < l.length; k++) { if (l[k].w === 'd' && l[k + 1]) { out.push({ w: 'd' + l[k + 1].w, i: l[k].i, f: l[k + 1].f }); k++ } else out.push(l[k]) }
  return out
}
/** A cidade falada e a frase sem ela (com os acentos e o "?" de quem escreveu). null = não falou de cidade do estado. */
export function cidadeNaFrase(dito: string, lista: Record<string, string>): (Cidade & { sem: string }) | null {
  const ps = pedacos(dito), nomes = Object.entries(lista).map(([codigo, nome]) => ({ codigo, nome, ws: pedacos(nome).map((x) => x.w) })).sort((a, b) => b.ws.length - a.ws.length)
  const corta = (a: number, b: number) => {
    let i = a; while (i > 0 && ANTES.has(ps[i - 1].w)) i--
    return `${dito.slice(0, ps[i].i)}${dito.slice(ps[b].f)}`.replace(/\s+/g, ' ').replace(/\s+([?!.,;])/g, '$1').trim()
  }
  for (const c of nomes) for (let i = 0; i + c.ws.length <= ps.length; i++) {
    if (!c.ws.every((w, k) => ps[i + k].w === w)) continue
    if (COMUNS.has(c.ws.join(' ')) && !(i > 0 && PREP.has(ps[i - 1].w)) && ps.length > c.ws.length) continue
    return { codigo: c.codigo, nome: c.nome, sem: corta(i, i + c.ws.length - 1) }
  }
  // o apelido: "em Palmeira", "em União", "em Delmiro", quando só uma cidade do estado começa assim
  for (let i = 1; i < ps.length; i++) {
    const w = ps[i].w; if (ps[i - 1].w !== 'em' || w.length < 5 || GENERICOS.has(w)) continue
    const l = nomes.filter((c) => c.ws.length > 1 && c.ws[0] === w); if (l.length === 1) return { codigo: l[0].codigo, nome: l[0].nome, sem: corta(i, i) }
  }
  return null
}

/** "Como está Penedo?", sem dizer o assunto, é o resumo da cidade; "e em Arapiraca?" repete a pergunta de antes. */
const RESUMO = 'como estão os dados públicos?'
/** De que cidade é a pergunta, e o que ela pergunta. `antes` = a última resposta de dado público. null = é do estado, ou de outro assunto. */
export function deQueCidade(dito: string, lista: Record<string, string>, antes: { cidade?: Cidade; pergunta?: string }, estado: string): { cidade: Cidade; pergunta: string; /** repetiu a pergunta de antes, ou só disse o nome da cidade */ repete: boolean } | null {
  const c = cidadeNaFrase(dito, lista)
  // "e a dengue?" depois de Penedo continua em Penedo, até alguém falar do estado
  if (!c) return antes.cidade && /^e /.test(limpa(dito)) && !temNome(dito, 'estado') && !temNome(dito, estado) ? { cidade: antes.cidade, pergunta: dito, repete: false } : null
  const repete = !uteis(c.sem).length
  return { cidade: { codigo: c.codigo, nome: c.nome }, pergunta: !repete ? c.sem : antes.pergunta || RESUMO, repete }
}

const temNome = (t: string, nome: string) => ` ${limpa(t)} `.includes(` ${limpa(nome)} `)
/** A resposta com o nome do lugar no título. Não abre a página do computador: lá estão os números do estado. */
export function comLugar(r: RespostaGestao, nome: string, aviso = ''): RespostaGestao {
  if (!r.quadro) return { ...r, texto: aviso ? `${aviso}\n${r.texto}` : r.texto }
  const titulo = temNome(r.quadro.titulo, nome) ? r.quadro.titulo : `${r.quadro.titulo} em ${nome}`, x = mostra({ ...r.quadro, titulo, apoio: [aviso, r.quadro.apoio].filter(Boolean).join(' ') }, r.abrir, r.resto?.linhas, r.resto?.rodape)
  return { ...r, ...x }
}
const achou = (r: RespostaGestao | null): r is RespostaGestao => Boolean(r?.quadro && !r.faltou?.length)

/**
 * A resposta sobre uma cidade: os números dela; se não tem, o que os dados do estado dizem dela; se não, o do estado, dito como do estado.
 * null = a pergunta não é sobre dado público.
 */
export async function responderCidade(dito: string, pergunta: string, cidade: Cidade, daCidade: Pedido, doEstado: Pedido): Promise<{ r: RespostaGestao; /** os números são da própria cidade */ dela: boolean } | null> {
  const r = await responderQualquerDado(pergunta, daCidade)
  if (achou(r)) return { r: { ...comLugar(r, cidade.nome), abrir: '' }, dela: true }
  const citada = dito === pergunta ? null : await responderQualquerDado(dito, { ...doEstado, claro: false })
  if (achou(citada) && temNome([citada.quadro!.titulo, ...citada.quadro!.linhas.map((l) => l.nome)].join(' '), cidade.nome)) return { r: citada, dela: false }
  const e = await responderQualquerDado(pergunta, doEstado), estado = doEstado.dados.lugar?.nome || 'estado'
  // o aeroporto do estado tem cidade: "passageiros do aeroporto de Maceió" é este número mesmo (dono 28/12 15h41, foto)
  if (achou(e) && e.abrir === 'dados:aeroporto') {
    const onde = String(await doEstado.ler('aeroporto/principal/nome') ?? '')
    if (onde) return { r: comLugar(e, onde, limpa(onde) === limpa(cidade.nome) ? '' : `Não tenho dado de aeroporto em ${cidade.nome}. Este é o de ${onde}.`), dela: false }
  }
  if (achou(e)) return { r: comLugar(e, estado, `Ainda não tenho este número separado para ${cidade.nome}. Este é o do estado.`), dela: false }
  return r || e ? { r: { texto: `Ainda não tenho este dado de ${cidade.nome}. Me pergunte outro assunto dessa cidade.`, abrir: '' }, dela: false } : null
}
