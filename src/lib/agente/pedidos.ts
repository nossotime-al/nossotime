import { arruma, base, lerData, lerPessoas, lerUrgencia, maiuscula, palavras, semTrechos, type Gente, type Trecho } from './ler'

/*
 * Os jeitos de pedir uma tarefa (dono 27/12 13h03, os 500 pedidos: "o que não sabe ensine e coloque na memória dele"). "Tem como a Ana ver...?",
 * "até sexta, Carlos, entregar...", "isso é com o Marcos", "Rita compra copos": separa quem, o quê, até quando e a urgência.
 * Só responde quando reconhece o jeito inteiro. Na dúvida devolve null e o caminho de sempre continua (regras.ts).
 * Pedido novo: uma linha em scripts/timi-pedidos.mjs. Verbo novo: na lista abaixo. Teste: node scripts/testar-pedidos-timi.mjs
 */
export type Pedido = { pessoas: string[]; titulo: string; prazo: number; nivel: 'normal' | 'media' | 'urgente'; monitora: boolean }

/* ------------------------------------------------------------------ Verbos: "resolve", "resolva" e "resolvesse" viram "resolver" */
const VERBOS = ('abastecer abrir achar acionar acompanhar adiantar agendar agilizar ajeitar ajudar ajustar alinhar alugar ampliar analisar anexar anotar aplicar apoiar apresentar apurar arquivar arrecadar arrumar assinar atender atualizar autorizar auxiliar avaliar averiguar avisar baixar bloquear buscar cadastrar calcular cancelar capacitar capinar carimbar carregar catalogar cercar checar chamar cobrar coletar colocar combater combinar comparar completar comprar comunicar conceder concluir concretar conduzir conferir confirmar conseguir consertar conservar construir consultar contar contatar contratar controlar conversar convidar convocar coordenar copiar corrigir cortar cotar criar cuidar custear dedetizar definir demarcar demolir desbloquear descarregar desentupir desinfetar desligar desmontar despachar destinar destrancar detalhar devolver digitalizar digitar distribuir divulgar doar editar elaborar emitir emplacar emprestar encaminhar encerrar encher encontrar enfeitar entregar entrevistar enviar escalar escanear escolher esconder escorar escrever esperar estudar esvaziar etiquetar examinar executar explicar expor falar fechar filmar finalizar fiscalizar fotografar fumigar garantir gerar guardar higienizar identificar iluminar imprimir incluir indicar informar inscrever inspecionar instalar intimar inventariar investigar isolar juntar justificar lacrar lançar lavar levantar levar liberar ligar limpar listar localizar mandar mapear marcar medir melhorar mobilizar monitorar montar mostrar mudar multar negociar nivelar notificar numerar oferecer olhar organizar orientar ouvir pagar parar participar passar pegar pesar pesquisar pintar planejar plantar podar preencher preparar prestar priorizar programar protocolar provar providenciar publicar puxar quitar realizar receber recolher recuperar refletir reformar reforçar registrar regularizar relatar remanejar remarcar remover renovar reparar repassar repetir reservar resolver responder restaurar retirar retomar reunir revisar roçar secar selecionar separar sinalizar soldar solicitar somar soterrar substituir supervisionar suspender tampar tapar telefonar terminar testar tirar tomar traduzir transcrever transferir transportar tratar treinar trocar usar vacinar validar varrer vender verificar vigiar visitar vistoriar').split(' ')
const FORA_DA_REGRA: Record<string, string> = {
  ver: 've veja vejam veem visse vissem', rever: 'reve reveja revejam revisse revissem', ir: 'vai va vao fosse fossem', fazer: 'faz faca facam fazem fizesse fizessem', refazer: 'refaz refaca refacam refizesse refizessem', trazer: 'traz traga tragam trazem trouxesse trouxessem', dar: 'da de deem dao desse dessem', dizer: 'diz diga digam dissesse', ler: 'le leia leiam lesse', vir: 'vem venha venham viesse viessem', 'pôr': 'poe ponha ponham pusesse', repor: 'repoe reponha reponham repusesse', manter: 'mantem mantenha mantenham mantivesse', obter: 'obtem obtenha obtivesse', pedir: 'pede peca pecam pedem pedisse', medir: 'mede meca mecam medisse medissem', ouvir: 'ouve ouca oucam ouvisse ouvissem', cobrir: 'cubra cubram cobrisse', construir: 'constroi construa construam construisse', conseguir: 'consiga consigam', reunir: 'reune reuna reunam reunisse', correr: 'corre corra corresse',
}
const FORMAS = new Map<string, string>()
for (const v of VERBOS) {
  const b = base(v), r = b.slice(0, -2), fim = b.slice(-2), guarda = (...l: string[]) => l.forEach((x) => { if (!FORMAS.has(x)) FORMAS.set(x, v) })
  if (fim === 'ar') { const s = v.endsWith('çar') ? r : r.endsWith('c') ? `${r.slice(0, -1)}qu` : r.endsWith('g') ? `${r}u` : r; guarda(`${r}a`, `${r}am`, `${s}e`, `${s}em`, `${r}asse`, `${r}assem`) }
  else {
    // "confira", "transfira", "repita": o e do verbo em -ir vira i
    const s = v.endsWith('cer') ? r : /g$/.test(r) ? `${r.slice(0, -1)}j` : r, t = fim === 'ir' ? s.replace(/e([^aeiou]+)$/, 'i$1') : s
    guarda(`${t}a`, `${t}am`, r.endsWith('u') ? `${r}i` : /uz$/.test(r) ? r : `${r}e`, `${r}em`, `${r}${fim[0]}sse`, `${r}${fim[0]}ssem`)
  }
}
for (const [v, l] of Object.entries(FORA_DA_REGRA)) for (const x of l.split(' ')) FORMAS.set(x, v)
const CONHECIDOS = new Set([...VERBOS.map(base), ...Object.keys(FORA_DA_REGRA).map(base)])
const NAO_E_TAREFA = /^(?:ser|estar|ficar|ter|haver|querer|saber|poder|qualquer|mulher|lugar|popular|particular|escolar|familiar|hospitalar|militar|celular)$/
/** O verbo no infinitivo, ou '' se a palavra não é verbo de tarefa. certo = só verbo da lista. */
function verbo(w: string, certo = false): string {
  const b = base(w)
  if (CONHECIDOS.has(b)) return b === 'por' ? (w === 'por' ? '' : 'pôr') : w
  if (!certo && /^[a-z]{2,}(?:ar|er|ir)$/.test(b) && !NAO_E_TAREFA.test(b)) return w
  if (/(?:ar|er|ir)em$/.test(b) && CONHECIDOS.has(b.slice(0, -2))) return w.slice(0, -2)
  return FORMAS.get(b) ?? ''
}

/* ------------------------------------------------------------------ O jeito de pedir */
const RODEIO = /^(?:(?:oi|ola|ei|opa|o timi|timi|bom dia|boa tarde|boa noite|pfvr?|por favor|por gentileza|olha|escuta|entao|bora|e o seguinte|seguinte|(?:me )?faz um favor|tudo bem|anota ai|bota ai|poe ai|coloca ai)(?:\s*[,.!:?]+\s*|\s+))+/
const AJUDA = '(?:(?:voce|vc|eu|a gente|pode|poderia|podemos|podia|posso|consegue|conseguiria|quero|queria|gostaria|preciso|precisamos|vamos|vamo|bora|da|daria|tem como|teria como|e possivel|seria possivel|sera|seria bom|seria otimo|me ajuda|que tal|e se|de|a|para|pra|pro|que)\\s+)*'
const SOLICITA = '(?:ped(?:e|ir)|pec[ao]|solicit(?:a|e|ar))', PEDIR = '(?:mand(?:a|e|ar)|fal(?:a|e|ar)|diz(?:er)?|diga|avis(?:a|e|ar)|deleg(?:a|ue|ar)|encarreg(?:a|ue|ar)|bot(?:a|e|ar)|coloc(?:a|ar)|coloque|poe|ponha|pass(?:a|e|ar)|determin(?:a|e|ar)|orient(?:a|e|ar))'
const P = '(?:para|pra|pro|ao|aos|com|a|de)'
const casa = (re: string) => new RegExp(`^(?:${re})$`)
/** O que vem antes do nome, sem a data e sem a urgência. */
const ANTES: [tipo: 'nome' | 'pede' | 'manda' | 'que' | 'deixa' | 'cobra' | 'saber' | 've' | 'quero' | 'cria', RegExp][] = [
  ['nome', /^$/],
  ['ve', casa(`${AJUDA}(?:ve|ver|veja) com`)], ['deixa', casa('manda ver com')],
  ['saber', casa('(?:eu )?quero saber d[aeo]')], ['cobra', casa('cobr(?:a|e|ar) d[aeo]')],
  ['quero', casa('(?:eu )?quero')],
  ['deixa', casa(`${AJUDA}(?:deix(?:a|e|ar)(?: com)?|(?:deleg|encarreg)\\w*(?: ${P})?)`)],
  ['deixa', casa('quem (?:pode|vai|tem que) (?:ver|fazer|resolver|cuidar d?)\\s*isso e|isso (?:e|fica|vai) (?:com|para|pra)|[a-z]+ nao,?')],
  ...(['pede', 'manda'] as const).map((x): ['pede' | 'manda', RegExp] => [x, casa(`${AJUDA}${x === 'pede' ? SOLICITA : PEDIR}(?: ai)?(?: (?:uma coisa|algo|(?:a |uma )?tarefa))?(?: ${P})?`)]),
  ['cria', casa(`${AJUDA}(?:(?:cri|faz|fac|abr|ger|mont|lanc|registr|anot)\\w* (?:ai )?(?:um |uma |o |a )?(?:nov[oa] )?)?(?:tarefa|comando)(?: nov[oa])?(?: ${P})?`)],
  ['que', casa(AJUDA)],
]
/** Entre o nome e o que é para fazer. */
const MEIO = new RegExp(`^(?:[\\s,:.?!-]+|(?:voces?|vcs?|el[ae]s?|mesm[oa]|por favor|tudo bem|bom dia|boa tarde|boa noite|quando puder(?:em)?|sem falta|que|para|pra|de|me|(?:a|uma) tarefa(?: de)?|(?:e|eh) (?:para|pra)|precis(?:a|am|ava)(?: de)?|(?:tem|tinha|vai ter|tera|vao ter) (?:que|de)|deve(?:m|ria|riam)?|devia(?:m)?|pode(?:m|ria|riam)?|podia|consegue(?:m)?|conseguiria|fic(?:a|ou|aram) de|tem como|tudo certo|da (?:para|pra)|daria (?:para|pra)|nao (?:se )?esquec(?:er|a) de)(?=[\\s,:.?!]))`)
/** Nome de serviço: "o conserto do ralo" já diz o que é. Nos outros, "o preço do frango", quem recebe envia. */
const SERVICO = /^(?:conserto|compra|troca|limpeza|reforma|revisao|conferencia|vistoria|pintura|poda|instalacao|manutencao|organizacao|montagem|retirada|coleta|entrega|contagem|cotacao|visita|contratacao|construcao)\b/
const OUTRA_COISA = /^(?:uma? |[oa] )?(?:posicao|retorno|resposta|notici|desculpa|apoio|ajuda|mais|prazo|ferias|reuniao|mensagem|recado|ciencia|cobranca|informacao|favor)\b/

const semArtigo = (t: string) => t.replace(/^(?:[oa]s?|uma?)\s+/i, '')
/** "passa na oficina e pega o orçamento": o segundo verbo também. */
const segundoVerbo = (t: string) => t.replace(/ e (\p{L}+)(?= (?:[oa]s?|uma?) )/gu, (x, w: string) => { const v = base(w) === 'para' ? '' : verbo(w, true); return v ? ` e ${v}` : x })

/** Os nomes juntos no começo da lista: "Ana, Carlos e João Silva", "pro Carlos e pra Ana". */
function grupo(t: string, lista: Gente[]): { ids: string[]; de: number; ate: number } | null {
  const p = lerPessoas(t, lista), l = p.achadas; if (!l.length || (p.duvida && p.duvida.trecho[0] < l[0].trecho[0])) return null
  let k = 1; while (l[k] && /^\s*(?:,|,?\s*e)?\s*(?:para|pra|pro)?\s*$/.test(base(t.slice(l[k - 1].trecho[1], l[k].trecho[0])))) k++
  // "Ana, Carlos precisa...": a vírgula sozinha só junta quando a lista termina em "e"
  if (k > 1 && !/\be\b/.test(base(t.slice(l[k - 2].trecho[1], l[k - 1].trecho[0])))) return null
  let ate = l[k - 1].trecho[1]
  // "a Helena da Educação": a área é da pessoa
  const m = l[k - 1].m, area = /^\s+d[aeo]\s+([a-z]{4,})/.exec(base(t.slice(ate))); if (area && base(`${m.org_nome ?? ''} ${m.setor_nome ?? ''}`).split(' ').includes(area[1])) ate += area[0].length
  return { ids: l.slice(0, k).map((x) => x.m.id), de: l[0].trecho[0], ate }
}

/** O que fazer, com o verbo no infinitivo. '' = não reconheceu. */
function oQue(resto: string, tipo: string, pergunta: boolean, temDia: boolean): string {
  let x = resto, ligou = false, paraMim = false, precisaDe = false, virgula = /^\s*[,:.?]/.test(x)
  for (;;) {
    const b = base(x), m = MEIO.exec(b) ?? /^vai (?=[a-z]+(?:ar|er|ir)\b|ver\b|ir\b|dar\b|por\b)/.exec(b); if (!m) break
    const w = b.slice(m[0].length).trim().split(/[^a-z]/)[0]
    if (/^me$/.test(m[0]) && /^(?:lig|cham|procur|respond|avis|lembr|expli)/.test(w)) return ''
    if (/^vai /.test(m[0]) && (pergunta || !CONHECIDOS.has(w))) return ''
    if (/[a-z]/.test(m[0])) { ligou = true; paraMim = m[0] === 'me'; precisaDe = /^precis\w+ de$/.test(m[0]) }
    x = x.slice(m[0].length)
  }
  virgula ||= tipo !== 'nome'
  // "manda o Carlos lá na escola consertar a pia"
  const la = /^la (n[oa]s? .+?) ([a-z]+(?:ar|er|ir))\b(.*)$/.exec(base(x)); if (la && CONHECIDOS.has(la[2])) x = `${x.slice(3 + la[1].length + 1)} ${x.slice(3, 3 + la[1].length)}`
  x = arruma(x).replace(/[\s.!?]+$/, '')
  const b = base(x), [p, ...r] = x.split(' '), depois = r.join(' ').replace(/^(?:l[áa]|a[íi]) (?=n[oa]s? )/i, '')
  if (tipo === 'saber') return temDia && /^(?:quant|quando|quem|qual|quais|se|como|onde|por ?que|o que)/.test(b) ? `informar ${x}` : ''
  if (tipo === 've' && /^(?:se|quando|quant\w*|como|por ?que|onde)\b/.test(b)) return `ver ${x}`
  if (tipo === 'cobra') return /^uma? /.test(b) && !OUTRA_COISA.test(b) ? `enviar ${x}` : ''
  if (tipo === 'quero' && /^n[oa] /.test(b)) return `ir ${/^na/.test(b) ? 'à' : 'ao'} ${x.slice(3)}`
  if (tipo === 'quero') return ''
  if (tipo === 'deixa' && /^responsavel p(?:or|el[oa]s?) /.test(b)) { const y = x.replace(/^\S+ \S+ /, ''); return verbo(y.split(' ')[0]) ? y : maiuscula(y) }
  // "coloca a Rita para ajudar no mutirão" é pedido de apoio; "lista das escolas" é nome, não verbo
  if (/^ajudar n[oa]s?\b/.test(b) || (!/(?:ar|er|ir)$/.test(base(p)) && verbo(p) && /^d[aeo]s? /.test(base(depois)))) return ''
  const inf = /(?:ar|er|ir)$/.test(base(p)) || p === 'pôr', v = palavras(depois).length ? verbo(p, !inf) : ''
  if (precisaDe && !inf) return '' // "o Carlos precisa de ajuda"
  if (v) {
    // "me manda a lista", "me passa o número": quem recebe envia
    if (paraMim && /^(?:manda|passa)$/.test(base(p))) return `enviar ${depois}`
    // "Rita compra copos": sem vírgula, só vale com dia e se não for pergunta ("Carlos leva jeito" não é pedido)
    if (!virgula && !ligou && !inf && (pergunta || !temDia)) return ''
    return `${v} ${inf ? depois : segundoVerbo(` ${depois}`).trim()}`
  }
  if (OUTRA_COISA.test(b) || palavras(x).length < 1) return ''
  if (tipo === 'deixa') return /^[oa]s? /.test(b) && !SERVICO.test(base(semArtigo(x))) ? `cuidar d${x}` : semArtigo(x)
  if (tipo === 'pede' && /^(?:[oa]s?|uma?) /.test(b)) return SERVICO.test(base(semArtigo(x))) ? semArtigo(x) : `enviar ${x}`
  return ''
}

/** Sem dizer para quem: "alguém precisa...", "lança uma tarefa:", "é preciso...". */
const SEM_NOME = [
  new RegExp(`^${AJUDA}(?:(?:cri|faz|fac|abr|ger|mont|lanc|registr|anot|necessit)\\w* (?:ai )?(?:de )?(?:um |uma )?(?:nov[oa] )?)(?:tarefa|comando)(?: nov[oa])?(?: (?:de|para|pra)|\\s*[:,])\\s*(?!(?:pro|ao|mim)\\b)`),
  /^(?:poe|bota|coloca|inclui|anota) na (?:minha )?lista de tarefas\s*[:,]?\s*/, /^(?:alguem|a gente|precisamos que alguem|preciso que alguem|quero que alguem) (?:(?:precisa|tem que|tem de|deve)\s+)?/, /^(?:e preciso|e necessario|tem que|tem de|precisa)\s+/,
  /^(?:eu )?(?:queria|quero|preciso|gostaria de|vamos|me ajuda a) (?:pedir|mandar)(?: (?:para|pra))?\s+/,
]

export function lerPedido(dito: string, lista: Gente[], agora: number): Pedido | null {
  let t = dito.replace(/\s+/g, ' ').trim(), nivel: Pedido['nivel'] = 'normal'
  const pergunta = /\?\s*$/.test(t), tira = (re: RegExp) => { const l = [...base(t).matchAll(re)].map((m): Trecho => [m.index!, m.index! + m[0].length]); if (l.length) t = semTrechos(t, l); return l.length > 0 }
  // a mensagem para alguém, a reunião e o lembrete têm caminho próprio
  if (/^(?:me )?lembr|^(?:marc(?:a|ar|o)|marque|(?:agend|convoc|cham|convid)\w*) |\b(?:mensagem|recado|lembrete)\b/.test(base(t))) return null
  t = t.slice(RODEIO.exec(base(t))?.[0].length ?? 0)
  if (tira(/[,.]?\s*\b(?:(?:com|de|e|em) )?(?:prioridade (?:alta|maxima)|(?:alta|maxima) prioridade)\b/g)) nivel = 'urgente'
  if (tira(/[,.]?\s*\b(?:(?:com|de|e|em) )?(?:prioridade media|media prioridade)\b/g)) nivel = 'media'
  tira(/[,.]?\s*\bsem falta\b/g)
  const u = lerUrgencia(t); if (u.trechos.length) t = semTrechos(t, u.trechos); if (nivel === 'normal') nivel = u.nivel
  // "agora" no fim é hoje
  t = t.replace(/\bagora(?=\s*(?:[,.?!]|$))/i, 'hoje')
  // "essa semana" vale até o fim dela; "quarta o Carlos precisa...": o dia veio na frente
  t = t.replace(/\b(?:durante |n)?es[st]a semana\b/i, 'até o fim da semana').replace(/^((?:segunda|ter[çc]a|quarta|quinta|sexta)(?:-feira| feira)?|s[áa]bado|domingo) (?=[oa]s? )/i, '$1, ')
  const d = lerData(t, agora); if (d.confuso) return null
  t = semTrechos(t, d.trechos).replace(/^[\s,:.]+/, ''); t = t.slice(RODEIO.exec(base(t))?.[0].length ?? 0)
  // "... cria a tarefa", "... bota": sobrou da data que estava ali
  t = t.replace(/[,.]\s*(?:bota|p[õo]e|coloca|cria (?:a |uma )?tarefa|cria (?:o |um )?comando)(?: para| pra)?\s*$/i, '')
  const pronto = (pessoas: string[], x: string): Pedido | null => {
    if (!x || (/\breuni(?:ao|oes)\b/.test(base(x)) && /^(?:marcar|agendar|convocar|fazer)\b/.test(base(x)))) return null
    const monitora = /^monitorar /i.test(x); return { pessoas, titulo: maiuscula(arruma(monitora ? semArtigo(x.slice(10)) : x)), prazo: d.quando, nivel, monitora }
  }
  const g = grupo(t, lista)
  if (g) {
    const pre = arruma(base(t.slice(0, g.de))), pos = t.slice(g.ate), dito0 = tipoSemVirgula(pre), tipo = ANTES.find(([, re]) => re.test(dito0) || re.test(`${dito0} `))?.[0]
    // "preciso do balanço das vacinas, pede pra Ana"
    const fim = /^(.+?)\s*[,.]\s*(?:ped|mand|bot|pass|coloc|poe)[a-z]*(?: isso)?(?: (?:para|pra|pro|ao))?$/.exec(pre)
    if (fim && !palavras(pos).length) {
      const x = arruma(t.slice(0, g.de)).slice(0, fim[1].length), doc = /^(?:eu )?(?:preciso|quero|necessito)(?: de)? ?(?:d?([oa]s?)|(uma?)) /.exec(base(x))
      if (doc) return pronto(g.ids, `enviar ${doc[1] ?? doc[2]} ${x.slice(doc[0].length)}`)
      const que = /^(?:eu )?(?:quero|preciso|precisamos|gostaria|queria) que (?:alguem )?|^(?:e preciso|tem que|precisa) /.exec(base(x)); if (que) return pronto(g.ids, oQue(x.slice(que[0].length), 'que', false, true))
      return null
    }
    if (tipo) {
      // o que não é para fazer: ver um comando, usar o app
      const x = oQue(pos, tipo, pergunta, d.temDia); if (x && !(pergunta && /\b(?:comandos?|tarefas?|app|aplicativo|senha|chat|painel)\b/.test(base(x)))) return pronto(g.ids, x)
    }
  }
  for (const re of SEM_NOME) {
    // "é preciso colocar foto para concluir?" é dúvida, não pedido
    const m = re.exec(base(t)); if (!m || (pergunta && !/tarefa|comando/.test(m[0])) || /\bpr[oa] (?:o |a )?[a-z]+\s*:/.test(m[0])) continue
    const x = t.slice(m[0].length); if (grupo(`, ${x}`, lista)?.de === 2) return null
    const v = oQue(x, 'que', false, true) || (/tarefa|comando|ajuda/.test(m[0]) && palavras(x).length > 1 && SERVICO.test(base(semArtigo(x))) ? arruma(semArtigo(x)).replace(/[?.!\s]+$/, '') : ''); if (v) return pronto([], v)
  }
  return null
}
const tipoSemVirgula = (t: string) => t.replace(/\s*[,.:?!]+\s*/g, ' ').trim()
