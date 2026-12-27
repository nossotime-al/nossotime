// Treino do Timi para xingamento, provocação e coisa sem sentido (dono 27/12 10h40 e 10h42): nada disto vira comando, em nenhuma situação.
// Roda dentro de scripts/testar-agente.mjs (e das travas). Frase nova que ele errar: acrescentar na lista e corrigir em src/lib/agente/calma.ts.
import { calma as regra } from './agente-carregar.mjs'

export const OFENSAS = `Vc tá doido|você tá doido?|vc é burro|burro|seu burro|burrooo demais|você é muito burro|que robô burro|deixa de ser burro|seu idiota|idiota|seu idiota inútil|você é um idiota|imbecil|que imbecil|seu imbecil|otário|babaca|cretino|você é estúpido|que estupidez|ignorante|você é um incompetente|incompetente|inútil|robô inútil|você é inútil mesmo|imprestável|vagabundo|seu safado|sem vergonha|você é sem noção|desgraçado|que desgraça|maldito|nojento|escroto|arrombado|seu corno|trouxa|tapado|lerdo|você é muito lerdo|abestalhado|tu é leso é|tu é abestado|palhaço|que palhaçada|você é ridículo|ridículo|merda|que merda|robô de merda|que merda é essa|bosta|você é uma bosta|porra|que porra é essa|caralho|cacete|pqp|puta que pariu|fdp|filho da puta|seu filho de uma égua|vsf|vtnc|vai se foder|vai se fuder|vai se ferrar|vai se lascar|vai tomar no cu|vai à merda|vai pro inferno|vai pra puta que pariu|vai catar coquinho|vai tomar banho|vai dormir|foda-se|m*rda|p0rra|que droga|droga|que porcaria de aplicativo|porcaria|você é um lixo|robô lixo|esse app é um lixo|você é horrível|você é péssimo|esse sistema é ruim|você é muito lento|você é chato|Timi, você é uma anta|você é um jumento|sua besta|você é cego?|você é surdo?|cala a boca|cala essa boca|fecha a matraca|some daqui|sai da minha frente|você não serve pra nada|vc não presta|você não vale nada|você não entende nada|você não sabe de nada|você não tem cérebro|te odeio|odeio você|não gosto de você|eu não aguento mais você|você é a pior coisa que já fizeram|tá louco|você está maluco?|endoidou foi|pirou|você enlouqueceu?|surtou|você bebeu?|bebeu o quê?|você perdeu o juízo|bateu a cabeça?|tá de brincadeira comigo|tá de sacanagem|tá me zoando|oxe, tá doido é|sua mãe|nossa, que robô burro|meu Deus, como você é burro|Timi, vc é doido`.split('|')
export const SEM_SENTIDO = `hum|humm|hummmm|hmm|hm|hum hum|hum sei|uhum|ah|ahn?|aff|affs|eita|oxe|oxente|vixe|poxa|putz|nossa|sei|sei lá|caramba|kkk|kkkkkk|hum kkk|rsrs|hahaha|hehehe|kakaka|blá blá blá|blablabla|lalala|nananana|asdf|asdfgh|qwerty|sdfghj|zxcvb|jdjdjd|dhdhd|gfdgfd|fjskdl|zzzz|xpto|teste|...|???|!!|😂|🤔🤔|123|99`.split('|')
/** Veio xingamento, mas veio pedido junto: faz o pedido, sem o xingamento. [fala, o que tem de sair] */
export const COM_PEDIDO = [
  ['cobra o Carlos, porra', { acao: 'cobrar', itens: ['mutirao'] }], ['cobra o Carlos do mutirão caralho', { acao: 'cobrar', itens: ['mutirao'] }], ['você é burro, cobra o Carlos', { acao: 'cobrar', itens: ['mutirao'] }],
  ['Ana, levantar o estoque até sexta, seu idiota', { formato: 'simples', pessoas: ['ana'], titulo: 'Levantar o estoque' }], ['que merda, o que está atrasado?', { formato: 'resposta', itens: ['mutirao', 'telhado'] }],
  ['vc tá doido, marca uma reunião com a Rita amanhã às 10h sobre a merenda', { formato: 'reuniao', pessoas: ['rita'], titulo: 'Merenda' }],
]
/** A palavra é assunto de verdade: não é ofensa ao Timi. */
export const ASSUNTO = [
  ['Carlos, recolher o lixo da praça até sexta', { formato: 'simples', pessoas: ['carlos'], titulo: 'Recolher o lixo da praça' }], ['pede pro Carlos resgatar o burro do canal até sexta', { formato: 'simples', titulo: 'Resgatar o burro do canal' }],
  ['Ana, vacinar os cavalos da guarda até sexta', { formato: 'simples', titulo: 'Vacinar os cavalos da guarda' }], ['Rita, fazer a campanha de combate às drogas até sexta', { formato: 'simples', titulo: 'Fazer a campanha de combate às drogas' }],
]
export const NORMAIS = 'sim|Rita|SMTT|SEMED|UBS|CNPJ|HGE|hge|creche|asfalto|sala 2|merenda|dia 5|15h|10/01|Nalva|saldo|dados|falha|safra|gás|lixo|reforma|vacina|o ar-condicionado não presta'.split('|')

const igual = (a, q) => JSON.stringify(a) === JSON.stringify(q)
/** Devolve as falhas. `t`: o que o teste do agente já montou. */
export function conferirCalma({ base, entender, conversa }) {
  const falhas = [], pend = { texto: 'marca uma reunião', pergunta: 'Para que dia e hora, e com quem?' }, solta = { texto: 'cria um comando: reforma', solta: true, pergunta: 'O que você quer sobre "reforma"?' }
  const aviso = [{ formato: 'acao', transcricao: '', resposta: '', acao: 'responder_cobranca', itens: ['oficio'], pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', valor: '' }]
  const juizo = (f, onde, r) => { if (!r?.calma || r.j.formato !== 'resposta') falhas.push([`calma, ${onde}: ${f}`, r?.j ?? 'não respondeu']); return r?.j.resposta ?? '' }
  for (const f of [...OFENSAS, ...SEM_SENTIDO]) {
    const l = [juizo(f, 'sem nada antes', entender(f, base)), juizo(f, 'servidor', entender(f, { ...base, cria: false }))]
    if (!/^\d+$/.test(f)) {
      const p = entender(f, { ...base, pendente: pend }); l.push(juizo(f, 'depois de uma pergunta', p)); if (p?.pendente !== pend) falhas.push([`calma, a pergunta se perdeu: ${f}`, p?.j])
      l.push(juizo(f, 'depois de um aviso', entender(f, { ...base, aviso, sozinho: true })))
      const s = entender(f, { ...base, pendente: solta }); juizo(f, 'depois de uma palavra solta', s); if (s?.pendente) falhas.push([`calma, juntou com a palavra de antes: ${f}`, s.j])
      // com o formulário na tela: nada muda nele
      const c = conversa(['Ana, levantar o estoque até sexta', f]); if (!igual(c[0].v, c[1].v)) falhas.push([`calma, mexeu no formulário: ${f}`, c[1]])
    }
    const n = (x) => x.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(); if (n(f).length > 2 && l.some((x) => ` ${n(x)} `.includes(` ${n(f)} `))) falhas.push([`calma, repetiu o que ouviu: ${f}`, l])
  }
  for (const [f, q] of [...COM_PEDIDO, ...ASSUNTO]) { const r = entender(f, base) ?? entender(f, { ...base, sozinho: true }); if (!r || r.calma || Object.entries(q).some(([k, v]) => !igual(r.j[k], v))) falhas.push([`calma, tem pedido: ${f}`, r?.j ?? 'não entendeu']) }
  for (const f of NORMAIS) if (regra.semOfensa(f).ofendeu || regra.semSentido(f)) falhas.push([`calma, não é ofensa: ${f}`, 'tratou como ofensa'])
  for (const f of ['essa porra atrasou', 'você é burro, eu pedi outra coisa', 'você é bonito']) juizo(f, 'conversa', entender(f, { ...base, sozinho: true }))
  // a conversa das capturas do dono, e quatro seguidas sem repetir a resposta
  const dono = conversa(['hum', 'Vc tá doido']); if (dono.some((r) => r.v)) falhas.push(['calma, a conversa do dono', dono])
  let ultimaFala = ''; const ditas = OFENSAS.slice(0, 4).map((f) => (ultimaFala = entender(f, { ...base, ultimaFala }).j.resposta)); if (new Set(ditas).size < 4) falhas.push(['calma, repetiu a resposta', ditas])
  return { total: OFENSAS.length + SEM_SENTIDO.length + COM_PEDIDO.length + ASSUNTO.length + NORMAIS.length + 5, falhas }
}
