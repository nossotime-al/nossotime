import { emDuvida } from './duvida'
import { assuntoAnotado, sobreAnotacoes, textoParaAnotar } from './anotar'
import { falaDeSenha, respostaDaSenha } from './senha'
import type { Campo } from '../acoesTimi'
import type { AcaoTimi, ComandoMontado, RespostaTimi } from '../dados'
import { seloFerias } from '../ferias'
import { virouMeta, atrasado, dia, doCampo, ehGabinetePrefeito, ehNucleo, type Tipo, falta, fechado, nomesResponsaveis, paraCampo, quando, type Item, type Reuniao } from '../modelo'
import { minhasReunioes, papelNo, paraAcompanhar, paraFazer, quemMandouNome, type VidaTimi } from '../timi'
import { ehPergunta, MES_DITO, mesDito, metasComigo, quemConvidou, quemMandouDito, perguntaDaAgenda, perguntaDoQueMandaram, type PeriodoDaAgenda } from './agenda'
import { CALMAS, QUEIXAS, SOCORRO, SOLTAS, calmo, contraGente, ehQueixa, pedeSocorro, xingaColega, falaDele, semOfensa, semSentido, temOfensa } from './calma'
import { ensinar, explicar, explicarApp, explicarVideo } from './explica'
import { ANTES, DEPOIS, PRIMEIRO, outroJeito, semAbreviar } from './jeitos'
import { lembrar } from './memoria'
import { lerPedido } from './pedidos'
import { doManual, indiceDoManual, textoDoManual } from './manual'
import { sobreOTermo } from './termo'
import { arruma, base, diaDe, lerData, lerPessoas, lerUrgencia, maiuscula, palavras, peloAssunto, semTrechos, type Gente, type Pessoas, type Trecho } from './ler'

/*
 * O agente de regras do Nosso Time (dono 27/12): é o PRINCIPAL da conversa com o Timi. Grátis, na hora, dentro do celular, sem IA e sem mandar
 * nada para fora. Entende o pedido por regras e devolve a mesma coisa que o Muse devolveria: uma resposta, uma ação ou o que montar. Dali em
 * diante o caminho é um só: formulário na conversa e nada sai sem o toque da pessoa (src/lib/acoesTimi.ts).
 * Não entendeu, ou ficou em dúvida do sentido: devolve null e o Muse entra (src/telas/ComandoVoz.tsx). Errar custa mais do que perguntar ao Muse.
 */
export type Pendente = { /** uma palavra solta: se a fala seguinte já é um pedido inteiro, vale ela */ solta?: boolean; /** o que o Timi perguntou, para perguntar de novo sem perder o pedido */ pergunta?: string; /** "é uma reunião, um comando ou um lembrete?" */ tipo?: boolean; /** já perguntou de novo uma vez */ denovo?: boolean; /** o pedido até aqui: a resposta da pessoa completa este texto */ texto: string; /** faltou quem participa: "Ana e Carlos" vira "com Ana e Carlos" */ gente?: boolean; /** "qual deles?" */ acao?: AcaoTimi; candidatos?: string[]; /** "qual Ana?": onde está o nome no texto */ troca?: { de: number; ate: number; opcoes: Gente[] } }
export type Contexto = {
  vida: VidaTimi; possiveis: Gente[]; /** cria pela conversa (dono 27/12 21h33: todo perfil, o Servidor(a) também) */ cria: boolean; podeObra: boolean; nomeTipo: string; cores: { id: string; titulo: string }[]
  /** a mesma regra dos botões: esta pessoa pode fazer isto neste cartão? */ pode: (acao: string, i: Item) => boolean
  /** cartões de que se falou por último ("cobra esse") */ ultimos: string[]; pendente?: Pendente; /** a última pergunta que ficou no ar, mesmo se depois se falou de outra coisa */ anterior?: Pendente; /** o que cabe nos avisos que ele acabou de contar: "aceito" responde o convite que está logo acima */ aviso?: AcaoTimi[]; /** a frase é resposta a uma pergunta do Timi: o que não for data nem lugar é nome */ respondendo?: boolean; /** há um formulário esperando o toque */ comFicha?: boolean; /** a ação do formulário aberto */ daFicha?: AcaoTimi; agora?: number; /** o que o Timi disse por último, para não repetir */ ultimaFala?: string
  /** a IA da Meta está desligada: em vez de passar adiante, abre o formulário com o que entendeu e pede o que falta */ sozinho?: boolean
}
export type Entendido = { j: ComandoMontado | RespostaTimi | AcaoTimi; pendente?: Pendente; /** frase do Timi antes do formulário */ antes?: string; /** foi xingamento ou coisa sem sentido: só conversa, e o formulário aberto continua */ calma?: boolean; /** só diz onde fica: antes, o apoio tenta explicar (apoio.ts) */ fraco?: boolean; /** pode ter entendido outra coisa: o apoio responde, e isto fica de reserva (duvida.ts) */ duvida?: boolean; /** resposta decorada (memoria.ts): também não mexe no formulário aberto */ sei?: boolean; /** o que a pessoa só acompanha: vai em outra fala, logo depois (dono 28/12) */ acompanhar?: { texto: string; itens: string[] }; /** xingou este colega: a tela registra (src/lib/respeito.ts) */ contra?: Gente }

const diz = (resposta: string, itens: string[] = [], abrir = '', pendente?: Pendente): Entendido => ({ j: { formato: 'resposta', transcricao: '', resposta, itens: itens.slice(0, 20), abrir }, pendente })
const acao = (a: string, mais: Partial<AcaoTimi> = {}): AcaoTimi => ({ formato: 'acao', transcricao: '', resposta: 'Confira antes de confirmar:', acao: a, itens: [], pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', valor: '', ...mais })
const n1 = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const primeiro = (n: string) => n.trim().split(/\s+/)[0]
const lista = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
/** Tira do começo, olhando sem acento. */
const semComeco = (t: string, re: RegExp) => { const m = re.exec(base(t)); return m && m.index === 0 ? t.slice(m[0].length) : t }
const EDUCADO = /^\s*(?:(?:oi|ola|ei|opa|timi|bom dia|boa tarde|boa noite|por favor|por gentileza|entao|ai|agora|tambem|tudo bem|tudo bom)\b[\s,.!:?]*)+/
const QUERO = /^\s*(?:eu )?(?:quero|queria|gostaria de|preciso(?: de)?|vamos|bora|vamo|precisamos(?: de)?|queremos|temos que|pode|poderia|consegue|da para|tem como|voce pode|voce consegue)(?: que voce)?\s+(?!que\b)/
const VERBO_FORTE = 'cobr(?:a|e|ar)|marc(?:a|ar)|marque|agend(?:a|ar|e)|mand(?:a|e|ar)|cri(?:a|e|ar)|pec?(?:a)|pede|pedir|avis(?:a|e|ar)|cancel(?:a|e|ar)|conclu(?:i|a|ir)|apag(?:a|ar)|remarc(?:a|ar)|lembr(?:a|e)'

/* ------------------------------------------------------------------ Entrada */
/** "Estava falando da reunião", "é a resposta da sua pergunta": volta ao que ficou no ar. */
const VOLTA = /^(?:(?:nao|mas|timi)[, ]+)*(?:(?:eu )?(?:estava|tava|estou|to|tou) (?:falando|respondendo|me referindo)|(?:eu )?(?:falei|falava|respondi|respondia)|(?:e|eh|era|foi) (?:sobre|a resposta|referente|da|do)|sobre|referente)\b.{0,24}\b(?:reuniao|encontro|comando|tarefa|monitoramento|obra|lembrete|mensagem|pergunta|pedido|isso|resposta)\b[^?]{0,20}$/
/** "para a Ana", "até sexta", "da escola", "é uma obra": completa a palavra que veio antes. */
const completa = (t: string, c: Contexto) => /^(?:e |eh |foi )?(?:d[aeo]s?|n[ao]s?|para|pra|pro|ao|com|ate) |\b(?:comando|tarefa|reuniao|obra|lembrete|monitoramento)\b/.test(base(t).trim()) || lerData(t, c.agora ?? Date.now()).temDia || lerPessoas(t, gente(c)).achadas.length > 0
/** Quem levou o xingamento. "Ele é um idiota" vale quando há uma pessoa na frase. */
function colegaXingado(t: string, l: Gente[], eu: string): Gente | undefined {
  const a = lerPessoas(t, l).achadas.filter((x) => x.m.id !== eu), nome = (m: Gente, w: string) => base(m.nome).split(' ').includes(w)
  return a.length && xingaColega(t, (w) => a.some((x) => nome(x.m, w))) ? (a.find((x) => xingaColega(t, (w) => nome(x.m, w))) ?? a[0]).m : undefined
}
/** Responde sem montar nada. A pergunta que estava no ar continua valendo; a de uma palavra solta, não. */
function comCalma(l: string[], c: Contexto): Entendido {
  const p = c.pendente?.solta ? undefined : c.pendente, x = calmo(l, c.ultimaFala)
  return { ...diz(p?.pergunta ? `${x.split(/(?<=\.) /)[0]} ${p.pergunta}` : x, p?.candidatos ?? [], '', p), calma: true }
}
/** Gabinete ou chefe: o que é só deles no app (cobrar, dados públicos, obra, metas). Criar pela conversa não é mais só deles (dono 27/12 21h33). */
const chefia = (c: Pick<Contexto, 'vida'>) => ehNucleo(c.vida.eu.tipo)
/** A resposta que ele sabe de cor. A pergunta que estava no ar continua valendo. */
function decorada(dito: string, c: Contexto, ninguem = false): Entendido | null {
  const x = lembrar(dito, chefia(c), ninguem)
  return x && { ...diz(x.resposta, [], x.abrir, c.pendente?.solta ? undefined : c.pendente), sei: true }
}
/**
 * Depois de uma pergunta do Timi, a fala seguinte é primeiro a resposta dela (dono 27/12 1h51). Ele guarda a pergunta junto do pedido,
 * e quando não entende a resposta pergunta de novo, sem jogar fora o que já sabia.
 */
export function entender(dito: string, c: Contexto): Entendido | null {
  const r = entende(dito, c); return r && emDuvida(r, dito, c) ? { ...r, duvida: true } : r
}
function entende(dito: string, c0: Contexto): Entendido | null {
  if (pedeSocorro(dito)) return { ...diz(SOCORRO), calma: true }
  // senha escrita ou pedido para guardar: não guarda, não repete e não vira nada (fotos do dono, 27/12 23h22)
  const senha = falaDeSenha(dito, c0.ultimaFala); if (senha) return { ...diz(respostaDaSenha(senha)), calma: true }
  // o que ele já sabe de cor: responde, e a pergunta ou o formulário que estava na tela continua
  const deCor = decorada(dito, c0); if (deCor) return deCor
  // "Quais as regras?", "quem vê o meu chat?", "por que pede o microfone?": responde pelo termo de uso (dono 27/12 17h52)
  if (!c0.pendente && !c0.comFicha) { const t = sobreOTermo(dito); if (t) return diz(t.resposta, [], t.abrir) }
  // ofensa contra colega: não faz o pedido e registra (dono 27/12 12h01)
  const colega = colegaXingado(dito, gente(c0), c0.vida.eu.id)
  if (colega) return { ...comCalma(CALMAS, c0), contra: colega }
  const { ofendeu, resto } = semOfensa(dito)
  if (ofendeu && resto && !semSentido(resto)) {
    // "você é burro, cobra o Carlos": faz o pedido; se não sobrou pedido de verdade, conversa
    const r = entender(resto, c0); return r && (r.j.formato !== 'resposta' || r.j.itens.length || r.j.abrir || (r.pendente && !r.pendente.solta) || !c0.sozinho) ? r : c0.sozinho ? comCalma(CALMAS, c0) : null
  }
  if (ofendeu) return comCalma(ehQueixa(dito) ? QUEIXAS : CALMAS, c0)
  // palavrão no meio do pedido ("avisa o Carlos que ele é um idiota") ou contra colega: não aceita e não repete (dono 27/12 11h41)
  if (temOfensa(dito) || (contraGente(dito) && lerPessoas(dito, gente(c0)).achadas.length > 0)) return comCalma(CALMAS, c0)
  if (!c0.pendente && /^(?:eu )?(?:nao quero falar com (?:um |uma )?(?:robo|maquina)|quero falar com (?:gente|uma pessoa|um humano|humano|um atendente|atendente|alguem)(?: de verdade)?)[\s.!]*$/.test(base(dito).trim())) return diz('Para falar com uma pessoa da equipe, abra o Chat.', [], 'chat')
  if (semSentido(dito, Boolean(c0.pendente || c0.comFicha))) return comCalma(SOLTAS, c0)
  // "o Marcos está de férias?" e, logo depois de falar de férias, "e o Marcos?"
  const bf = base(dito).trim(), fe = /^(?:e )?(?:o |a )?[a-z]+(?: [a-z]+)? (?:esta|ta|volta|saiu|entrou|sai|entra)\b.*\bferias\b.*\?$/.test(bf) || (/\bf[ée]rias\b/i.test(c0.ultimaFala ?? '') && !c0.pendente && /^e (?:o |a )?[a-z]+(?: [a-z]+)?\s*\?$/.test(bf))
  const df = fe ? consultaPessoas(/\bferias\b/.test(bf) ? bf : bf.replace(/^e (.+?)\s*\?$/, '$1 esta de ferias?'), c0) : null; if (df) return df
  // "põe a Ana como responsável pela frota": se o cartão existe, passa para ela; se não, é pedido novo
  const rp = /^(?:bot|coloc|poe|deix)\w* (?:o |a )?([a-z]+(?: [a-z]+)??) (?:como |de )?responsavel (?:por|pel[oa]s?|d[oa]s?) (.+?)[.!]?$/.exec(bf)
  if (rp && !c0.comFicha && acharAlvos(rp[2], c0.vida.itens.filter((i) => c0.pode('passar', i)), c0).length) { const x = `passa ${rp[2]} para ${rp[1]}`, r = passarOuApoio(x, x, c0); if (r) return r }
  // "com quem você quiser", com a pergunta no ar: quem escolhe é a pessoa
  if (c0.pendente?.pergunta && /^(?:(?:com |para |pra )?(?:quem|qualquer (?:um|uma|pessoa|dia|hora)|quando|o que|qual) (?:voce |vc |tu )?(?:quiser|quer|achar melhor|preferir)?|tanto faz|voce (?:escolhe|decide|que sabe))[.!]?$/.test(bf)) return diz(`Essa escolha é sua. ${c0.pendente.pergunta}`, c0.pendente.candidatos ?? [], '', c0.pendente)
  // Minhas anotações, em qualquer jeito de falar (dono 27/12 23h24)
  const nota = dasAnotacoes(dito, c0); if (nota) return nota
  // "terça qual a minha agenda?": é pergunta, mesmo com um pedido no meio (dono 27/12 12h09)
  const ag = perguntaDaAgenda(dito.replace(/\b(?:cai|sobra|vem) (?:no meu colo|pra mim|para mim)\b/i, 'tenho'), c0.agora ?? Date.now(), c0.ultimaFala, !c0.pendente && !c0.comFicha && !c0.aviso?.length)
  if (ag) { if (!ag.hoje) return agendaDe(c0, ag); return meuHoje(c0) }
  const mandaram = perguntaDoQueMandaram(dito); if (mandaram) return oQueMandaram(c0, mandaram)
  if (/^quem\b.*\bnao (?:respondeu|responderam|confirmou|confirmaram|aceitou|aceitaram)\b.*\b(?:convite|reuniao)\b/.test(base(dito).trim())) return semResposta(c0)
  if (quemConvidou(dito)) return convites(c0)
  if (metasComigo(dito)) return minhasMetas(c0)
  const fora = quemMandouDito(dito); if (fora) { const r = deQuemNaoAchei(fora, dito, c0); if (r) return r }
  // duas falas soltas nunca se juntam num comando: a segunda só completa a primeira se trouxer quem, quando ou "da escola" (dono 27/12 11h37)
  const c = ehPergunta(dito) && c0.pendente ? { ...c0, pendente: undefined } : c0.pendente?.solta && (QUERO.test(base(dito)) || palavras(dito).length > 4 || !completa(dito, c0)) ? { ...c0, pendente: undefined } : c0
  const volta = c.pendente ?? c.anterior
  if (volta?.pergunta && VOLTA.test(base(dito).replace(/\s+/g, ' ').trim())) return diz(`Certo, vamos terminar isso. ${volta.pergunta}`, volta.candidatos ?? [], '', volta)
  const r = responderAoAviso(dito, c, false) ?? interpretar(dito, c) ?? (c.sozinho ? responderAoAviso(dito, c, true) : null)
  if (r?.pendente && r.j.formato === 'resposta' && !r.pendente.pergunta) return { ...r, pendente: { ...r.pendente, pergunta: r.j.resposta } }
  // "Comigo e a Ana no gabinete às 15h do dia 27": gente, dia e hora, sem verbo, é reunião
  if (!r && c.sozinho && !c.pendente && c.cria && !/\?\s*$/.test(dito)) {
    const x = semRodeio(arruma(dito)), d = lerData(x, c.agora ?? Date.now(), 9)
    const z = d.temDia && d.temHora && (/^com\b/.test(base(x)) || lerPessoas(x, gente(c), d.trechos).achadas[0]?.trecho[0] === 0) ? interpretar(`marca uma reunião ${/^com\b/.test(base(x)) ? '' : 'com '}${x}`, c) : null
    if (z?.j.formato === 'reuniao') return z
  }
  const deCorFim = r || (c.pendente && !ehPergunta(dito)) ? null : decorada(dito, c0, true); if (deCorFim) return deCorFim
  if (r || !c.pendente?.pergunta || !c.sozinho || c.pendente.denovo) return r
  return diz(`Não entendi essa parte. ${c.pendente.pergunta}`, c.pendente.candidatos ?? [], '', { ...c.pendente, denovo: true })
}
const SIM = /^(?:sim|s|ok|okay|pode|pode ser|aceito|aceitar|confirmo|confirmado|combinado|vou|vou sim|estarei la|esta bem|ta bom|ta|beleza|certo|claro|fechado|aprovo|aprovado|autorizo|autorizado|ciente|recebido|visto|vi|dou ciencia|estou ciente|to ciente|com certeza)(?:[, ]+(?:sim|vou|pode|obrigad[oa]|estarei la|combinado|ciente|recebido))*[\s.!]*$/
const NAO = /^(?:nao(?: (?:vou|posso|aceito|aprovo|autorizo|da|vai dar|consigo|poderei|vou poder|quero))?|recuso|negado|nego|recusado|infelizmente nao)\b/
/** O aviso que acabou de chegar também é uma pergunta: "aceito", "não posso", "entrego amanhã" respondem a ele. O formulário mostra a quem. */
function responderAoAviso(dito: string, c: Contexto, livre: boolean): Entendido | null {
  if (!c.aviso?.length || c.pendente || c.comFicha) return null
  const t = arruma(dito), b = base(t), acha = (re: RegExp) => c.aviso!.filter((a) => re.test(a.acao)), monta = (l: AcaoTimi[], descricao = ''): Entendido | null => {
    if (!l.length) return null
    const a = { ...l[l.length - 1], descricao, resposta: 'Confira a resposta:' }, iguais = [...new Set(l.filter((x) => x.acao === a.acao).flatMap((x) => x.itens))]
    return iguais.length > 1 ? diz('Você está respondendo a qual?', iguais, '', { texto: '', acao: a, candidatos: iguais }) : { j: a }
  }
  if (!livre) {
    if (SIM.test(b)) return monta(acha(/^(?:reuniao_aceitar|aceitar_apoio|aprovar_prazo|aprovar_etapas|ciencia)$/))
    const n = NAO.exec(b); if (n && !/\b(?:reuniao|prazo|apoio|etapas)\b/.test(b)) return monta(acha(/^(?:reuniao_recusar|recusar_apoio|negar_prazo|negar_etapas)$/), maiuscula(arruma(t.slice(n[0].length).replace(/^[\s,]*(?:porque|pois|por que)\s+/i, ''))))
    return null
  }
  return /\?$/.test(b) || palavras(b).length < 2 ? null : monta(acha(/^(?:responder_cobranca|comentar)$/), maiuscula(t))
}
function interpretar(dito0: string, c: Contexto): Entendido | null {
  const cru = semAbreviar(dito0.normalize('NFC').replace(/\s+/g, ' ').trim()), dito = (!c.pendente && outroJeito(cru, ANTES)) || cru, t = semComeco(dito, EDUCADO).trim()
  if (/^quem\b.*\bmais\b.*\b(?:comandos?|tarefas?|demandas?|trabalho)\b/.test(base(t))) return perguntasSoltas(t, base(t), c)
  // "tem como apagar mensagem?": pergunta de como é, não pedido
  const duvida = /^(?:tem como|da (?:para|pra)|e possivel)\b/.test(base(t)) ? doManual(t) : null; if (duvida) return diz(textoDoManual(duvida, c.vida.eu.tipo))
  const tarefa = c.pendente ? null : novaTarefa(dito, c); if (tarefa) return tarefa
  const antes = c.pendente ? null : outroJeito(t, PRIMEIRO)
  // "o que foi concluído hoje?", "o que está comigo?": a resposta certa mora nas perguntas soltas
  if (!c.pendente && /^(?:o )?que (?:(?:eu )?conclui|foi (?:concluido|resolvido|feito))\b.*\b(?:hoje|ontem|semana)\b|^o que (?:esta comigo|aconteceu (?:hoje|ontem|essa semana))\?$/.test(base(antes ?? t))) { const p = perguntasSoltas(antes ?? t, base(antes ?? t), c); if (p) return p }
  const r = (antes && (ler(antes, c) || perguntasSoltas(antes, base(antes), c))) || ler(dito, c); if (r || !t) return r
  const outro = outroJeito(t, DEPOIS)
  return (outro && ler(outro, c)) || nomeNoFim(t, c) || perguntasSoltas(t, base(t), c)
}
/** Os jeitos de pedir uma tarefa (pedidos.ts), já no formulário. */
function novaTarefa(dito: string, c: Contexto): Entendido | null {
  const p = lerPedido(dito, c.possiveis, c.agora ?? Date.now()); if (!p) return null
  if (p.monitora) return diz(virouMeta(c.vida.eu)) // dono 27/12: monitoramento virou meta
  if (!c.cria) return diz(PELO_FORMULARIO, [], 'formulario')
  const [titulo, descricao] = tituloEPedido(p.titulo)
  return { j: montado('simples', { titulo, descricao, pessoas: p.pessoas, responsavel: p.pessoas.length === 1 ? p.pessoas[0] : '', prazo: p.prazo, nivel: p.nivel, duvida: p.pessoas.length ? '' : 'Escolha para quem vai.' }) }
}
/** "não, cinco", "melhor dez dias" */
const OUTRA_CONTA = '(?:nao|na verdade|melhor|alias)[, ]+(?:melhor |sao |mais |bota |coloca )*(\\d{1,2}|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze)(?: (dias?|semanas?))?[.!]?$'
const LUGAR_NO_FIM = /^(?:vila|jardim|santa|santo|sao|bairro|rua|avenida|alto|cidade|conjunto|barra|praia|serra|boa|bom|ponta|pajucara|benedito|tabuleiro|cruz|centro|parque|residencial|loteamento|grota|favela|escola|hospital|posto|creche|secretaria|zona|lagoa|chao|feitosa|clima|rio|antares|petropolis|trapiche|vergel)\b/
/** "Fazer urgente o plano da encosta, Paula Soares" (dono 27/12 12h21): o nome veio no fim. É o mesmo pedido com o nome na frente. */
function nomeNoFim(t: string, c: Contexto): Entendido | null {
  if (!c.cria || c.pendente || c.comFicha || /\?\s*$/.test(t) || ehPergunta(t)) return null
  const infinitivo = /^(?!qualquer\b|mulher\b|lugar\b|popular\b|particular\b)[a-z]{2,}(?:ar|er|ir)\b/, todos = gente(c), limpo = t.replace(/[\s.!]+$/, '')
  const soNome = (x: string) => { const p = lerPessoas(', ' + x, todos); return p.achadas.length > 0 && !palavras(semTrechos(', ' + x, p.achadas.map((y) => y.trecho))).length }
  const partes = limpo.split(/\s*[,.;]\s+/); let nome = '', fora = '', resto = limpo
  for (let k = partes.length - 1; k > 0 && !nome; k--) if (soNome(partes[k])) { nome = partes[k]; resto = partes.filter((_, n) => n !== k).join(', ') }
  // nome que não está na lista (e não é bairro nem rua): monta o pedido e avisa quem não achou
  const fim = partes[partes.length - 1]; if (!nome && partes.length > 1 && /^\p{Lu}\p{Ll}+(?: d[aeo]s?)?(?: \p{Lu}\p{Ll}+){1,3}$/u.test(fim) && !LUGAR_NO_FIM.test(base(fim))) { fora = fim; resto = partes.slice(0, -1).join(', ') }
  // "... para a Ana Souza", "limpar o canal amanhã Marcos Dias"
  if (!nome && !fora) { const solto = /^(.*\s)(\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+){1,2})$/u.exec(limpo); if (solto && soNome(solto[2]) && !/\s(?:com|para|pra|pro|d[aeo]|[oa]|n[oa]|em|e|ao|por|pel[oa])\s$/i.test(solto[1])) { nome = solto[2]; resto = solto[1].trim() } }
  if (!nome && !fora) { const p = lerPessoas(limpo, todos).achadas, u = p[p.length - 1]; if (p.length === 1 && u.trecho[1] >= limpo.length) { const antes = limpo.slice(0, u.trecho[0]).trim(), pre = /\s(?:para|pra|pro)(?: [oa])?$/i.exec(antes); if (pre ? !/^(?:entreg|envi|mand|lev|pass|dar|repass|encaminh|comprar)/.test(base(limpo)) : !/\s(?:com|d[aeo]|[oa]|n[oa]|em|e|ao|por|pel[oa])$/i.test(antes)) { nome = limpo.slice(u.trecho[0]); resto = pre ? antes.slice(0, pre.index) : antes } } }
  const verbo = infinitivo.test(base(resto)); if (palavras(resto).length < 2 || (!verbo && !((nome || fora) && palavras(resto).length > 2 && /^\p{Lu}/u.test(resto) && lerUrgencia(resto).nivel))) return null
  if (nome) return ler(`${nome}, ${verbo ? '' : 'fazer '}${resto.charAt(0).toLowerCase()}${resto.slice(1)}`, c)
  if (!c.sozinho || palavras(resto).length < 3 || lerPessoas(resto, todos).achadas.length) return null
  const r = ler(`cria um comando para ${verbo ? '' : 'fazer '}${resto.charAt(0).toLowerCase()}${resto.slice(1)}`, c)
  return r && fora && 'duvida' in r.j ? { ...r, j: { ...r.j, duvida: `Não achei ${fora} na sua lista. Escolha para quem vai.` } } : r
}
/** O que não cabe nas outras partes: quem respondeu, por que pediu prazo, substituto, e o que o Timi não faz. */
function perguntasSoltas(t: string, b: string, c: Contexto): Entendido | null {
  const v = c.vida, uid = v.eu.id, agora = c.agora ?? Date.now(), abertos = v.itens.filter((i) => !fechado(i)).sort(porPrazo), q = lerPessoas(t, gente(c)).achadas[0]?.m
  if (/^(?:visto|vi|recebi|recebido|li|lido|anotado|entendido)[\s.!]*$/.test(b)) return ler('estou ciente', c)
  if (q && /^(?:o )?que\b.*\b(?:respondeu|disse|falou|escreveu|comentou|registrou)\b/.test(b)) {
    const l = v.itens.flatMap((i) => Object.values(i.registros ?? {}).filter((x) => x.uid === q.id && x.texto).map((x) => ({ i, em: x.em, texto: x.texto! })).concat(Object.values(i.cobrancas ?? {}).flatMap((x) => { const r = x.vistas?.[q.id]; return r?.resposta ? [{ i, em: r.em, texto: r.resposta }] : [] }))).sort((x, y) => y.em - x.em)
    return diz(l.length ? l.slice(0, 3).map((x) => `${quando(x.em)}, ${x.i.titulo}: "${x.texto}"`).join('\n') : `${primeiro(q.nome)} ainda não escreveu nada nos comandos que você vê. As mensagens ficam no Chat.`, [...new Set(l.slice(0, 3).map((x) => x.i.id))], l.length ? '' : 'chat')
  }
  if (/\bprazo\b|\bpedi(?:u|ram)\b/.test(b) && (/^por ?que\b|\bmotivo\b/.test(b) || /^(?:tem|ha|existe|quais|quem|algum)\b.*\b(?:pedidos?|pediu|pediram|esperando)\b/.test(b))) {
    let l = abertos.filter((i) => i.pedido_prazo && (papelNo(i, uid) === 'mandou' || i.pedido_prazo.uid === uid)); if (q) l = l.filter((i) => i.pedido_prazo!.uid === q.id)
    return diz(l.length ? l.slice(0, 5).map((i) => `${primeiro(i.pedido_prazo!.nome)} pede ${quando(i.pedido_prazo!.para)} em "${i.titulo}"${i.pedido_prazo!.motivo ? `. Motivo: ${i.pedido_prazo!.motivo}` : ''}`).join('\n') : 'Nenhum pedido de prazo esperando.', l.map((i) => i.id))
  }
  if (/^(?:(?:o )?que|quais|qual)\b.*\b(?:comigo|meu nome|sob minha responsabilidade)\b/.test(b)) { const l = abertos.filter((i) => papelNo(i, uid) === 'recebeu'); return diz(l.length ? `Com você: ${n1(l.length, 'em aberto', 'em aberto')}${l.some((i) => atrasado(i, agora)) ? `, ${n1(l.filter((i) => atrasado(i, agora)).length, 'atrasado', 'atrasados')}` : ''}.` : 'Nada em aberto com você.', l.map((i) => i.id)) }
  if (q && /\b(?:lugar|substitu\w*|cobrindo|cobre)\b/.test(b) && /^(?:quem|qual)\b/.test(b)) { const f = v.ferias[q.id]; return diz(f && f.ate > agora ? `${f.substituto_nome || 'Ninguém marcado'}, no lugar de ${primeiro(q.nome)} até ${dia(f.ate)}.` : `${primeiro(q.nome)} não tem férias marcadas, então não há substituto.`) }
  if (q && /\b(?:telefone|celular|whatsapp|zap|numero|contato|e-?mail|endereco)\b/.test(b)) return diz(`Contato pessoal eu não mostro. Posso mandar uma mensagem no Chat: diga "avisa ${primeiro(q.nome)} que" e o recado.`, [], 'chat')
  if (q && /^(?:qual|que|de que|de qual|em que|em qual|onde)\b.*\b(?:setor|cargo|funcao|secretaria|trabalha)\b/.test(b)) return diz(`${q.nome}${q.setor_nome ? `, ${q.setor_nome}` : ''}${q.org_nome ? `, ${q.org_nome}` : ''}.`)
  if (/^(?:eu )?(?:posso|da para|pode) (?:faltar|nao ir)\b.*\breuniao\b/.test(b)) return diz('Pode. Me diga "recuso a reunião" e o motivo, e eu preparo. Quem chamou fica sabendo.')
  // rodada de 27/12 19h: comando sem dono, quem chefia, a ciência que eu dei e a conversa com quem mandou
  if (/\b(?:comandos?|tarefas?|demandas?)\b.*\bsem (?:dono|responsavel|ninguem)\b/.test(b)) { const l = abertos.filter((i) => !nomesResponsaveis(i)); return diz(l.length ? `${n1(l.length, 'cartão sem responsável', 'cartões sem responsável')}.` : 'Nenhum. Todo cartão em aberto tem responsável.', l.map((i) => i.id)) }
  if (!chefia(c) && /^quem (?:e|eh) (?:o |a )?(?:meu|minha) (?:chefe|chefia|secretari[oa]|superior)\b/.test(b)) { const l = v.membros.filter((m) => m.ativo && m.tipo === 'secretario' && m.id !== uid); return diz(l.length ? `Quem chefia a secretaria: ${lista(l.map((m) => m.nome))}.` : 'Não achei a chefia na sua lista. O gabinete da secretaria sabe dizer.') }
  const jc = /^(?:eu )?ja (?:dei ciencia|vi|avisei que vi) (?:em |n|d)?(?:[oa]s? )?(.+?)[\s?!.]*$/.exec(b), ic = jc && /\?\s*$/.test(t) ? peloAssunto(abertos.filter((i) => comigo(i, uid)), jc[1], (i) => i.titulo) : []
  if (ic.length === 1) return diz(ic[0].ciencias?.[uid] ? `Sim, você já deu ciência em "${ic[0].titulo}".` : `Ainda não. Falta a sua ciência em "${ic[0].titulo}". Quer dar agora? É só dizer "dá ciência".`, [ic[0].id])
  if (/^quem\b.*\bmais\b.*\b(?:comandos?|tarefas?|coisas?|trabalho|demandas?|carregad\w*|ocupad\w*)\b|^quem\b.*\b(?:sobrecarregad|mais ocupad|mais carregad)/.test(b)) {
    const m = new Map<string, number>(); for (const i of abertos) for (const x of (nomesResponsaveis(i) || '').split(', ').filter(Boolean)) m.set(x, (m.get(x) ?? 0) + 1)
    return diz(m.size ? [...m].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => `${k}: ${n} em aberto`).join('\n') : 'Ninguém tem comando em aberto.')
  }
  // "quem fechou o negócio das cadeiras?", "quantas coisas venceram ontem?" (rodada de 29/12)
  const qf = /^quem (?:foi que )?(?:fechou|concluiu|resolveu|encerrou|terminou|entregou|finalizou) (?:o (?:negocio|assunto|comando|caso) d)?(?:[oae]s? )?/.exec(b)
  if (qf) { const l = peloAssunto(v.itens.filter(fechado), t.slice(qf[0].length).replace(/[?.!\s]+$/, ''), (i) => i.titulo).slice(0, 5); if (l.length) return diz(l.map((i) => (l.length > 1 ? `${i.titulo}: ` : '') + umCartao(i, 'como', uid, agora)).join('\n'), l.map((i) => i.id)) }
  const vo = /\bvenc(?:eu|eram|ia|iam) (hoje|ontem|anteontem|essa semana|esta semana|nos ultimos dias)\b/.exec(b)
  if (vo) { const h = diaDe(agora), n = { hoje: 0, ontem: 1, anteontem: 2 }[vo[1]], l = abertos.filter((i) => papelNo(i, uid) !== 'da equipe' && atrasado(i, agora) && (n === undefined ? diaDe(i.prazo) >= h - 7 : diaDe(i.prazo) === h - n)); return diz(l.length ? `${n1(l.length, 'venceu e segue em aberto', 'venceram e seguem em aberto')}:\n${l.slice(0, 5).map((i) => i.titulo).join('\n')}` : 'Nada que venceu nesse dia segue em aberto.', l.map((i) => i.id)) }
  // logo depois de falar de um cartão: "quem é o responsável?", "e o prazo?"
  const um = c.ultimos.length === 1 ? v.itens.find((i) => i.id === c.ultimos[0]) : undefined
  // só quando a pergunta não traz outro assunto: "como está a segurança em Alagoas?" não é sobre o cartão de antes (dono 27/12 10h12)
  const outro = palavras(b.replace(/\b(?:quem|qual|quais|quando|como|onde|por|que|porque|responsavel|prazo|vence|vencimento|atras\w*|situacao|andamento|com|esta|estao|criou|mandou|pediu|cuid\w*|pronto|termin\w*|cartao|comando|tarefa|cobrad\w*|parad\w*|foi|era|anda|vai)\b/g, ' ')).length > 0
  if (um && !outro && /^(?:e |mas )?(?:quem|qual|quando|como|onde|(?:ja|por ?que|esta|ta|o|a)\b.*\?|o prazo|o responsavel)\b/.test(b) && /\b(?:responsavel|prazo|quando|vence|atrasad\w*|situacao|andamento|como|com quem|esta|criou|mandou|pediu|cuida\w*|pronto|terminou)\b/.test(b)) return diz(umCartao(um, b, uid, agora), [um.id])
  // "e o Carlos?", "e a vacina?"
  const e = /^e (?:quanto a |sobre )?(?:o |a |os |as )?/.exec(b); if (e && palavras(b).length <= 4) { const r = soONome(t.slice(e[0].length).replace(/\?+\s*$/, ''), b.slice(e[0].length).replace(/\?+\s*$/, ''), c); if (r) return r }
  // "o que foi concluído ontem?", "o que aconteceu hoje?"
  const dp = /\b(hoje|ontem|semana passada|(?:n?essa|n?esta) semana)\b/.exec(b), ac = /\b(?:aconteceu|mudou|andou|rolou|houve)\b/.test(b); if (dp && /^(?:o )?que\b|^quais\b|^quantos\b/.test(b) && (ac || /\b(?:conclu|resolv|fech|termin)/.test(b))) {
    const h = diaDe(agora), [x, y] = dp[1] === 'hoje' ? [h, h] : dp[1] === 'ontem' ? [h - 1, h - 1] : /passada/.test(dp[1]) ? [h - ((h + 3) % 7) - 7, h - ((h + 3) % 7) - 1] : [h - ((h + 3) % 7), h], no = (n?: number) => Boolean(n) && diaDe(n!) >= x && diaDe(n!) <= y
    const f = v.itens.filter((i) => i.status === 'resolvido' && no(i.fechamento?.em)), novos = ac ? v.itens.filter((i) => no(i.criado_em)) : [], reg = ac ? v.itens.filter((i) => Object.values(i.registros ?? {}).some((r) => no(r.em))) : []
    const l = [f.length ? n1(f.length, 'concluído', 'concluídos') : '', novos.length ? n1(novos.length, 'novo', 'novos') : '', reg.length ? n1(reg.length, 'com novidade', 'com novidades') : ''].filter(Boolean); return diz(l.length ? `${maiuscula(dp[1])}: ${lista(l)}.` : `${maiuscula(dp[1])}: nada ${ac ? 'novo nos seus comandos' : 'concluído'}.`, [...new Set([...f, ...novos, ...reg].map((i) => i.id))])
  }
  if (/^quem\b.*\b(?:sem (?:fazer )?nada|livre|sem comando|sem tarefa|parad[oa]|folgad[oa]|disponivel)\b/.test(b)) { const l = v.membros.filter((m) => m.ativo && m.id !== uid && !abertos.some((i) => estaCom(i, m.id))); return diz(l.length ? `Sem nada em aberto: ${lista(l.slice(0, 12).map((m) => m.nome))}.` : 'Todos têm algo em aberto.') }
  if (/^(?:tir|remov|desconvid)\w* .*\breuniao\b/.test(b)) return diz('Tirar alguém da reunião eu ainda não faço. Posso mudar o dia, convidar mais gente ou cancelar.', [], 'reunioes')
  if (/^(?:me )?avis\w* quando\b/.test(b)) return diz('Pode deixar. Quando alguém conclui ou responde o que você mandou, o aviso chega aqui para você.')
  if (/^(?:nao consigo|cade o botao|nao acho|nao encontro|onde (?:esta|fica) o botao)\b/.test(b)) return diz('Me diga o que você quer fazer que eu preparo por aqui. Por exemplo: "manda mensagem para" e o nome.')
  // "Rita, quantos pratos faltam?": a pergunta é para ela
  const pv = lerPessoas(t, gente(c)).achadas[0]; if (pv?.trecho[0] === 0 && /^\s*,/.test(t.slice(pv.trecho[1])) && /\?\s*$/.test(t)) return { j: acao('mensagem', { pessoas: [pv.m.id], descricao: maiuscula(t.slice(pv.trecho[1]).replace(/^[\s,]+/, '')), resposta: 'É uma mensagem? Confira:' }) }
  if (/^(?:o )?que (?:eu )?(?:preciso|tenho que|tenho para|devo|falta) (?:decidir|aprovar|responder|autorizar)\b|^(?:o )?que (?:esta )?esper(?:a|ando) (?:por )?mim\b/.test(b)) {
    const pz = abertos.filter((i) => i.pedido_prazo && papelNo(i, uid) === 'mandou'), pe = abertos.filter((i) => i.pedido_etapas && papelNo(i, uid) === 'mandou'), cv = v.reunioes.filter((r) => r.status !== 'encerrada' && r.quando > agora && r.participantes?.[uid]?.status === 'convidado'), l = [pz.length ? n1(pz.length, 'pedido de mais prazo', 'pedidos de mais prazo') : '', pe.length ? n1(pe.length, 'pedido para fazer em etapas', 'pedidos para fazer em etapas') : '', cv.length ? n1(cv.length, 'convite de reunião', 'convites de reunião') : ''].filter(Boolean)
    return diz(l.length ? `Esperando você: ${lista(l)}.` : 'Nada esperando a sua decisão.', [...new Set([...pz, ...pe].map((i) => i.id)), ...cv.map((r) => r.id)])
  }
  if (/\bvenc\w* (?:primeiro|antes|logo)\b|\bproxim[oa] (?:a vencer|vencimento|prazo)\b/.test(b)) { const i = abertos.find((x) => !atrasado(x, agora) && papelNo(x, uid) !== 'da equipe'); return diz(i ? `${i.titulo}\n${umCartao(i, 'quando vence', uid, agora)}` : 'Nada com prazo pela frente.', i ? [i.id] : []) }
  const qm = /^quando (?:foi que )?(?:eu )?(?:mandei|criei|pedi|enviei|abri|recebi|chegou)\s+/.exec(b); if (qm) { const l = peloAssunto(v.itens, t.slice(qm[0].length), (i) => i.titulo); if (l.length === 1) return diz(`${l[0].titulo}: criado por ${l[0].criador === uid ? 'você' : primeiro(l[0].criador_nome)} em ${quando(l[0].criado_em)}.`, [l[0].id]) }
  if (/^como (?:esta|ta|anda|vai) (?:o |a |meu |minha )?(?:time|equipe|turma|pessoal|secretaria)[\s?!.]*$/.test(b)) { const at = abertos.filter((i) => atrasado(i, agora)); return diz(abertos.length ? `${situacoes(abertos, agora)}.` : 'Nada em aberto.', at.map((i) => i.id)) }
  // "já liguei para o Conselho": era um lembrete
  const ja = /^(?:eu )?ja [a-z]+(?:ei|i|iz)\s+/.exec(b); if (ja) { const l = peloAssunto(v.abertos.filter((x) => !x.resolvido_em), t.slice(ja[0].length), (x) => x.titulo); if (l.length === 1) return { j: acao('lembrete_feito', { itens: [l[0].id], resposta: 'Confira:' }) }; const f = t.slice(ja[0].length); if (!/\?\s*$/.test(t) && acharAlvos(f, abertos.filter((i) => estaCom(i, uid)), c).length === 1) return ler(`conclui ${f}`, c) }
  // "vamos fazer a reforma da escola": é coisa nova, monta e pergunta só para quem (dono 27/12 9h39)
  if (c.cria && !/\?\s*$/.test(t)) {
    const s = arruma(semComeco(t, QUERO)), bs = base(s), fazer = /^(?:fazer|realizar|executar|comecar|iniciar|providenciar) (?:a |o |as |os |uma |um )?(?=[a-z])/.exec(bs), v1 = bs.split(' ')[0]
    const obra = /^(?:fazer |comecar |iniciar |realizar )?(?:a |o |uma |um )?(?:reform|constru|paviment|recape|ampli|drenagem|calcamento|asfalt|cobertura da|urbaniz)/.test(bs)
    if (palavras(bs).length > 1 && (obra || (s !== arruma(t) && INFINITIVO.test(v1)))) { const x = obra && fazer ? s.slice(fazer[0].length) : s; return entender(`${obra ? 'cria uma obra' : 'cria um comando'}: ${x}`, { ...c, sozinho: true, pendente: undefined }) }
    // uma palavra solta: "reforma"
    const nao = c.sozinho && !c.pendente && !c.comFicha && semCartao(s, c); if (nao) return nao
    if (palavras(bs).length && palavras(bs).length <= 2 && bs.split(' ').length <= 4 && c.sozinho && !c.comFicha && !c.pendente && !lerPessoas(s, gente(c)).achadas.length) return falaDele(s) ? comCalma(SOLTAS, c) : diz('Me conte mais: o que precisa ser feito, para quem e até quando?', [], '', { texto: `cria um comando: ${s}`, solta: true })
  }
  // "como está a segurança em Alagoas?": não há cartão disso
  const cq = /^(?:como (?:e que )?(?:esta|estao|ta|tao|anda|andam|vai|vao)|qual (?:e )?(?:o |a )?(?:indice|numero|taxa|percentual|situacao|media)(?: d[aeo]s?)?|quantos? (?:casos?|obitos?|mortes?|alunos?|leitos?))\s+(?:o |a |os |as )?/.exec(b)
  if (cq && c.sozinho && palavras(b.slice(cq[0].length)).length && !sobreQuem(t, c)) return diz(`Não achei nenhum comando sobre "${arruma(t.slice(/^quant/.test(b) ? 0 : cq[0].length).replace(/[\s?!.]+$/, ''))}".${chefia(c) ? ' Se é um número da cidade ou do Estado, me diga o nome do dado.' : ''}`)
  if (/^(?:repete|repita|repetir|nao entendi|como assim|o que|que|hein|e agora|e ai|explica melhor)[\s?!.]*$/.test(b)) return diz(c.anterior?.pergunta ?? `Me diga para quem é, o que fazer e até quando. ${c.cria ? 'Por exemplo: "Ana, levantar o estoque até sexta".' : 'Por exemplo: "O que eu tenho para hoje?"'}`)
  if (/^quem (?:te )?(?:criou|fez|inventou|programou)(?: (?:voce|vc|o timi))?[\s?!.]*$|^qual (?:e )?(?:o )?seu nome/.test(b)) return diz('Sou o Timi, o assistente do Nosso Time. Eu preparo e você confere.')
  if (/\b(?:burro|idiota|inutil|pessimo|horrivel|nao presta|nao entende|nao serve|nao funciona|ta errado|esta errado|nao foi isso|nao era isso|nao e isso|errou)\b/.test(b) && palavras(b).length <= 6) return diz('Desculpe. Me diga com outras palavras que eu tento de novo, ou preencha pelo formulário.', [], 'formulario')
  if (/\b(?:piada|poema|musica|receita|previsao do tempo|vai chover|clima|temperatura|futebol|jogo|noticias?|loteria|horoscopo|traduz\w*|traducao|(?:tamanho da )?letras?|fonte)\b/.test(b) || /\b(?:escrev\w*|redig\w*|faz|fazer|elabor\w*)\b.*\b(?:oficio|carta|discurso|texto|e-?mail|memorando|portaria)\b/.test(b)) return diz('Isso eu ainda não faço. Eu cuido dos seus comandos, reuniões, lembretes, mensagens e avisos.')
  return null
}
function ler(dito: string, c: Contexto): Entendido | null {
  const texto = dito.normalize('NFC').replace(/\s+/g, ' ').trim()
  if (!texto || (texto.length > 400 && !c.sozinho)) return null
  let t = semComeco(texto, EDUCADO).trim(); const b0 = base(texto)
  if (/^(?:oi[, ]*)?(?:(?:bom dia|boa tarde|boa noite)[, ]*)?(?:timi[, ]*)?(?:tudo (?:bem|bom|certo|joia)|como vai|beleza)(?: (?:com )?(?:voce|vc|contigo|timi))?\s*\?+$/.test(b0)) return diz('Tudo certo por aqui. O que você precisa?')
  if (!t) return cumprimento(b0, c)
  t = semComeco(t, QUERO).trim() || t
  const b = base(t)
  // formulário na tela: "muda para quinta" é sobre ele, e quem guarda a conversa inteira é o Muse
  // "não, o mutirão", com a cobrança do telhado aberta: troca o cartão
  const tc = c.daFicha?.itens.length && !/reuniao|lembrete/.test(c.daFicha.acao) && /^(?:nao|na verdade|errei|alias)[, ]+(?:(?:e|eh|era|foi) )?(?:[oa]s? |d[oa]s? |n[oa]s? )/.exec(b); if (tc) { const r = comAlvo({ ...c.daFicha!, itens: [] }, t.slice(tc[0].length), c, 'Troquei. Confira:', ''); if (r?.j.formato === 'acao') return r }
  // "não, cinco", com "mais três dias" na tela: conta de novo a partir do prazo que o cartão tem
  const nq = c.daFicha?.acao === 'prazo' && c.daFicha.itens.length === 1 && new RegExp(`^${OUTRA_CONTA}`).exec(b), iq = nq && c.vida.itens.find((x) => x.id === c.daFicha!.itens[0]); if (nq && iq) return doPrazo(`dá mais ${nq[1]} ${nq[2] ?? 'dias'} para ${iq.titulo}`, base(`dá mais ${nq[1]} ${nq[2] ?? 'dias'} para ${iq.titulo}`), c, c.agora ?? Date.now())
  // "ele já respondeu?", com a cobrança aberta: é sobre aquele cartão
  const jr = c.daFicha?.itens.length === 1 && /^(?:e )?(?:ele|ela|eles|elas|alguem)(?: ja)? (?:respondeu|responderam|viu|viram|fez|fizeram|terminou|entregou)[\s?.!]*$/.test(b) && c.vida.itens.find((x) => x.id === c.daFicha!.itens[0]); if (jr) return diz(umCartao(jr, 'como', c.vida.eu.id, c.agora ?? Date.now()), [jr.id])
  if (c.comFicha && !/^nao[, ]+(?:deixa|cancela|esquece|quero mais)/.test(b) && /^(?:mud|troc|alter|corrig|poe|coloc|bot|tir|inclu|acrescent|adicion|na verdade|nao[, ]|o prazo|para |pra |com )/.test(b)) return null
  if (c.pendente) { const r = continuar(texto, b, c, c.pendente); if (r) return r }
  if (/^(?:(?:muito )?(?:obrigad[oa]|brigad[oa])|valeu|ok|certo|beleza|perfeito|show|otimo|entendi|ta bom|esta bom|ta|tudo bem|legal|blz|k{2,}|(?:ha){2,})(?:[, ]+(?:timi|viu|entao|mesmo))?[\s.!]*$/.test(b)) return diz('Estou aqui. É só pedir.')
  if (/^(?:o que (?:voce|vc) (?:faz|sabe fazer|pode fazer)|quem e voce|ajuda|me ajuda|me ajude|socorro|como voce funciona)[\s?!.]*$/.test(b)) return diz(capacidades(c))
  if (/^(?:nao[, ]+)?(?:cancela|deixa(?: (?:pra|para) la| quieto)?|esquece(?: (?:isso|tudo|essa|esse|ela|ele))?|cancela (?:isso|tudo)|nada|nada nao|desisti|nao quero mais)[\s.!]*$/.test(b)) return diz('Tudo bem.')
  if (/^(?:voce|vc) (?:e|eh) (?:um |uma )?(?:robo|pessoa|humano|maquina|gente|real)/.test(b)) return diz('Sou o Timi, o assistente do Nosso Time. Não sou uma pessoa. Eu preparo e você confere.')
  if (/^(?:que|qual) (?:horas?|dia|a hora|o dia|a data|data)(?: (?:e|sao|eh))?(?: (?:hoje|agora|isso))?(?: (?:de hoje))?[\s?.!]*$/.test(b)) return diz(new Date(c.agora ?? Date.now()).toLocaleString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(/^./, (x) => x.toUpperCase()) + '.')
  if (/^(?:sair|saio|sai|deslogar)(?: d[oa] (?:app|aplicativo|conta|sistema))?[\s.!]*$/.test(b)) return diz('Menu do alto, Configurações, Sair do Nosso Time. No computador, também no fim do menu.', [], 'configuracoes')
  // o mesmo pedido dito de outro jeito
  const igual = b.match(/^(?:mand|envi|faz|fac)\w* (?:uma )?cobranca (?:para|pra|pro|ao|no|na|em|do|da|de)\s*/); if (igual) return entender('cobra ' + t.slice(igual[0].length), c)
  if (/^(?:sim|nao|pode|isso|isso mesmo|quero|claro)[\s.!]*$/.test(b)) return diz('Me diga o que você precisa.')
  // dois pedidos numa frase só: o Muse separa; sozinho, ele faz o primeiro e avisa
  const dois = new RegExp(`\\b(?:e|depois|tambem)\\s+(?:tambem )?(?:${VERBO_FORTE})\\s+(?:o |a |os |as |um |uma |para |pra |pro |ao |reuniao )`).exec(b)
  if (dois && new RegExp(`^(?:${VERBO_FORTE})\\b`).test(b)) {
    const r = c.sozinho ? entender(t.slice(0, dois.index), c) : null
    return r && r.j.formato !== 'resposta' ? { ...r, antes: 'Faço um pedido de cada vez. Confira o primeiro e depois me peça o outro:' } : r
  }
  // "não sei usar o app", "não consigo entrar na videoconferência": é para ensinar
  if (/^(?:eu )?nao (?:sei|entendo|entendi|consigo|conheco)\b/.test(b)) { const r = aprender(t, b, c); if (r) return r }
  if (/^nao\b/.test(b) && !/^nao (?:me )?(?:deix|esquec)|^nao (?:vou|posso|poderei|vou poder|aceito|aprovo|autorizo)\b.*\b(?:reuniao|prazo|apoio)/.test(b)) return null
  return aprender(t, b, c) ?? navegar(b) ?? configurar(t, b, c) ?? agir(t, b, c) ?? criar(t, b, c, texto) ?? consultar(t, b, c) ?? conversar(t, b, c) ?? soONome(t, b, c)
}

/** "Ana, obrigado pelo empenho", "Carlos, me liga": é recado, vira mensagem para conferir. */
function conversar(t: string, b: string, c: Contexto): Entendido | null {
  const p = lerPessoas(t, gente(c)), q = p.achadas[0]; if (p.achadas.length !== 1 || q.trecho[0] !== 0) return null
  const resto = t.slice(q.trecho[1]), br = base(resto).replace(/^[\s,:]+/, '')
  if (/\?\s*$/.test(b) || !(/^(?:obrigad|bom dia|boa tarde|boa noite|parabens|me (?:lig|cham|procur|respond)|vem|venha|pode vir)/.test(br) || (c.sozinho && /^\s*[,:]/.test(resto) && palavras(br).length))) return null
  return { j: acao('mensagem', { pessoas: [q.m.id], descricao: maiuscula(arruma(resto)), resposta: 'É uma mensagem? Confira:' }) }
}
/** Só o nome do cartão: "mutirão". */
function soONome(t: string, b: string, c: Contexto): Entendido | null {
  const p = lerPessoas(t, gente(c)); if (p.achadas.length === 1 && !palavras(semTrechos(t, p.achadas.map((x) => x.trecho))).length) {
    const l = c.vida.itens.filter((i) => !fechado(i) && estaCom(i, p.achadas[0].m.id)).sort(porPrazo), n = primeiro(p.achadas[0].m.nome); return diz(l.length ? `${n} está com ${n1(l.length, 'cartão aberto', 'cartões abertos')}${l.some((i) => atrasado(i, c.agora ?? Date.now())) ? `, ${n1(l.filter((i) => atrasado(i, c.agora ?? Date.now())).length, 'atrasado', 'atrasados')}` : ''}:` : `${n} não tem nada em aberto que você veja.`, l.map((i) => i.id))
  }
  const ps = palavras(b); if (!ps.length || ps.length > 5 || /^(?:por que|porque)\b/.test(b)) return null
  const l = peloAssunto(c.vida.itens, t, (i) => i.titulo), a = l.filter((i) => !fechado(i)), x = a.length ? a : l
  return !x.length ? null : x.length === 1 ? diz(umCartao(x[0], 'como', c.vida.eu.id, c.agora ?? Date.now()), [x[0].id]) : diz(`Achei ${x.length} com esse nome:`, x.map((i) => i.id))
}
/** Não entendeu o pedido inteiro, mas achou o cartão ou a pessoa: mostra e diz o que dá para fazer, em vez de "Não entendi". */
/** "reabre a pintura", e não existe cartão disso. */
function semCartao(t: string, c: Contexto): Entendido | null {
  const m = /^(?:reabr|cobr|conclu|encerr|finaliz|adi|arquiv)[a-z]* (?:[oa]s? )?(?=[a-z]{4,})/.exec(base(t))
  return m && t.length < 60 && !/^(?:[oa]s )?(?:dois|duas|ambos|ambas)[\s.!]*$/.test(base(t.slice(m[0].length)).trim()) && !lerPessoas(t, gente(c)).achadas.length ? diz(`Não achei nenhum comando sobre "${arruma(t.slice(m[0].length)).replace(/[.!]+$/, '')}". Diga outra palavra do nome dele.`) : null
}
export function sobreQuem(dito: string, c: Contexto): Entendido | null {
  if (c.pendente || c.comFicha) return null
  const t = arruma(dito), v = c.vida, agora = c.agora ?? Date.now(), p = lerPessoas(t, gente(c)), sem = semTrechos(t, p.achadas.map((x) => x.trecho))
  const l = v.itens.filter((i) => !fechado(i) && palavras(base(sem)).some((w) => w.length > 4 && palavras(base(i.titulo)).includes(w)))
  if (l.length && l.length <= 3) return diz(l.length === 1 ? `Não entendi tudo. É sobre "${l[0].titulo}"?\n${umCartao(l[0], 'como', v.eu.id, agora)}\nPosso cobrar, mudar o prazo, comentar ou concluir. É só dizer.` : 'Não entendi tudo. É sobre qual destes, e o que eu faço?', l.map((i) => i.id))
  const q = p.achadas.length === 1 ? p.achadas[0].m : null; if (!q) return semCartao(t, c)
  const dela = v.itens.filter((i) => !fechado(i) && estaCom(i, q.id)).sort(porPrazo)
  return diz(`Não entendi tudo. É sobre ${primeiro(q.nome)}? ${chefia(c) ? 'Posso mandar uma mensagem, criar um comando, marcar uma reunião ou cobrar.' : c.cria ? `Posso mandar uma mensagem, criar ${c.nomeTipo === 'Tarefa' ? 'uma tarefa' : 'um comando'} ou marcar uma reunião.` : 'Posso mandar uma mensagem.'} É só dizer.`, dela.slice(0, 5).map((i) => i.id))
}
/** Ninguém entendeu e a IA da Meta está desligada: diz isso e mostra como pedir. */
export function naoEntendi(c: Pick<Contexto, 'cria' | 'pendente' | 'vida'>, comArquivo = false, vezes = 0, dito = ''): Entendido {
  if (comArquivo) return diz('Não leio foto nem documento. Me diga para quem é, o que fazer e até quando: o arquivo vai junto.')
  // pergunta não vira comando: diz o que sabe responder (dono 27/12 12h15)
  if (ehPergunta(dito)) return vezes > 1 ? diz('Não consegui entender essa pergunta. Nas Demandas você acha tudo pelo nome.', [], 'demandas') : diz(vezes ? 'Ainda não entendi. Pergunte pelo nome da pessoa ou do assunto, por exemplo:\n"O que está com o Carlos?"\n"Como está o mutirão?"' : 'Não entendi. Sei responder perguntas assim:\n"Qual a minha agenda amanhã?"\n"Quem me mandou comando?"\n"O que está atrasado?"')
  // nunca a mesma resposta duas vezes: na segunda pergunta o que é, guardando a frase; depois oferece o formulário
  if (vezes && !c.cria) return diz('Ainda não entendi. Diga o nome do cartão e o que quer fazer com ele, ou abra as Demandas.', [], 'demandas')
  if (vezes > 1 || c.pendente) return diz('Não consegui entender. Pelo formulário você preenche do seu jeito.', [], 'formulario')
  if (vezes) return diz('Ainda não entendi. É uma reunião, um comando, uma obra ou um lembrete?', [], '', { texto: dito, tipo: true, pergunta: 'É uma reunião, um comando, uma obra ou um lembrete?' })
  return diz(chefia(c) ? 'Não entendi. Me diga de outro jeito, por exemplo:\n"Ana, levantar o estoque até sexta"\n"Cobra o Carlos do mutirão"\n"O que está atrasado?"' : c.cria ? 'Não entendi. Me diga de outro jeito, por exemplo:\n"Ana, levantar o estoque até sexta"\n"O que eu tenho para hoje?"\n"Como peço mais prazo?"' : 'Não entendi. Me diga de outro jeito, por exemplo:\n"O que eu tenho para hoje?"\n"Conclui o relatório"\n"Como peço mais prazo?"')
}

function cumprimento(b: string, c: Contexto): Entendido {
  const h = new Date((c.agora ?? Date.now()) - 3 * 3600e3).getUTCHours(), oi = /bom dia|boa tarde|boa noite/.test(b) ? (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') : 'Oi'
  const r = resumo(c)
  return diz(`${oi}, ${primeiro(c.vida.eu.nome)}. ${r.texto}`, r.itens)
}
/** Perguntou o que o Timi sabe fazer: a tela abre a explicação e nada entra na conversa (dono 27/12 1h30). */
export const perguntaOQueSei = (t: string) => /^(?:timi[, ]+)?(?:me (?:diz|diga|fala|mostra|explica) )?o que (?:e que )?(?:(?:voce|vc|tu|o timi) (?:faz|sabe(?: fazer)?|pode fazer|consegue fazer)|eu (?:sei fazer|posso (?:te )?pedir))[\s?!.]*$/.test(base(t.trim()))
const capacidades = (c: Contexto) => (chefia(c)
  ? 'Me peça como você falaria com um assessor:\n"Ana, levantar o estoque de vacinas até sexta"\n"Cobra o Carlos"\n"Marca reunião com a Ana amanhã às 10h sobre a merenda"\n"O que está atrasado?"\n"O que é ciência?"'
  : c.cria ? 'Me peça como você falaria com um colega:\n"Ana, levantar o estoque de vacinas até sexta"\n"Marca reunião com a Ana amanhã às 10h sobre a merenda"\n"Me lembra de ligar para o Conselho na terça"\n"O que eu tenho para hoje?"\n"Pede mais prazo no mutirão até sexta"'
  : 'Me peça como você falaria com um colega:\n"O que eu tenho para hoje?"\n"Dá ciência em tudo"\n"Pede mais prazo no mutirão até sexta"\n"Quais são minhas reuniões?"\n"O que é ciência?"')

/* ------------------------------------------------------------------ Continuação: "qual deles?", "para que dia?" */
const semRodeio = (texto: string) => texto.replace(/^(?:(?:desculpa|desculpe|perd[ãa]o|ops|digo|quer dizer|pode ser|que tal|vai ser|seria|[ée]|bota|coloca|p[õo]e|ent[ãa]o|t[áa] bom|t[áa]|ok|certo|beleza|sim|claro|isso|bom|olha|veja|ah|hum)(?!\p{L})[\s,.:!]+)+/iu, '').replace(/^(?:s[óo] )?(?:comigo|eu)(?:\s+mesm[oa])?\s*(?:(?:e|é|mais|com)\s+|,\s*)(?:com\s+)?/i, 'com ').replace(/\s+(?:e|mais)\s+(?:comigo|eu)\b/gi, '').replace(/ é (?=[A-ZÀ-Ý])/g, ' e ')
function continuar(texto: string, b: string, c: Contexto, p: Pendente): Entendido | null {
  if (/^(?:nao|nada|deixa|deixa pra la|cancela|esquece|nenhum|nenhuma)[\s.!]*$/.test(b)) return diz('Tudo bem, não fiz nada.')
  if (/^(?:ainda )?nao (?:sei|decidi|defini|tenho)\b|^(?:depois|mais tarde|daqui a pouco) (?:eu )?(?:te |lhe )?(?:vejo|digo|falo|respondo|aviso)\b/.test(b)) return diz(`Tudo bem. Quando souber, me diga aqui. ${p.pergunta ?? ''}`.trim(), [], '', p)
  if (p.tipo) {
    const k = /\breuniao\b|\bencontro\b/.test(b) ? 'marca uma reunião' : /\blembrete\b|\blembrar\b/.test(b) ? 'me lembra de' : /\bobra\b/.test(b) ? 'cria uma obra' : /\b(?:comando|tarefa|pedido)\b/.test(b) ? 'cria um comando' : ''
    if (!k) return null
    const { pendente: _p, anterior: _q, ...s } = { ...c, sozinho: true }
    const fala = semComeco(semRodeio(p.texto), QUERO), sobre = k.startsWith('marca') && !/^com\b/.test(base(fala)) && lerPessoas(fala, gente(c)).achadas[0]?.trecho[0] !== 0 ? 'sobre ' : ''
    return entender(`${k} ${sobre}${fala}`, { ...s, respondendo: true }) ?? entender(k, s)
  }
  if (p.acao && p.candidatos) {
    const l = p.candidatos, sai = (ids: string[]): Entendido => ({ j: { ...p.acao!, itens: ids } })
    if (/^(?:em |o |a )?(?:todos|todas|tudo|os dois|as duas|ambos|ambas)\b/.test(b)) return sai(l)
    const o = ORDEM_DITA.exec(b)
    if (o) { const k = QUAL_ORDEM(o[1], l.length); return l[k] ? sai([l[k]]) : null }
    const alvo = acharAlvos(texto, l.map((id) => c.vida.itens.find((i) => i.id === id)).filter((i): i is Item => Boolean(i)), c)
    if (alvo.length === 1) return sai([alvo[0].id])
    const r = peloAssunto(c.vida.reunioes.filter((x) => l.includes(x.id)), texto, (x) => x.assunto)
    if (r.length === 1) return sai([r[0].id])
    // disse a data antes de dizer qual: guarda a data e continua perguntando
    const d = p.acao.acao === 'prazo' ? lerData(texto, c.agora ?? Date.now()) : null; if (d?.temDia && !d.confuso && !palavras(semTrechos(texto, d.trechos)).length) return diz(p.pergunta ?? 'Qual deles?', l.slice(0, 6), '', { ...p, acao: { ...p.acao, prazo: d.quando } })
    // "a Ana", e a Ana não está entre eles: responde sobre ela
    const { pendente: _p, anterior: _a, ...s } = c, q = lerPessoas(texto, gente(c)); return p.acao.acao === 'cobrar' && q.achadas.length === 1 && !palavras(semTrechos(texto, q.achadas.map((x) => x.trecho))).length ? entender(`cobra ${texto}`, s) : null
  }
  if (p.troca) {
    const ws = palavras(b), l = p.troca.opcoes.filter((m) => ws.length > 0 && ws.every((w) => base(`${m.nome} ${m.setor_nome ?? ''}`).split(/[^a-z0-9]+/).includes(w))), { pendente: _p, ...sem } = c
    return l.length === 1 ? entender(p.texto.slice(0, p.troca.de) + l[0].nome + p.texto.slice(p.troca.ate), sem) : null
  }
  if (new RegExp(`^(?:${VERBO_FORTE})\\b|^(?:o que|qual|quais|quant|quem|como|onde)\\b|\\?$`).test(b)) return null
  const { pendente: _, anterior: _a, ...sem } = c
  // "Comigo é Nalva", "eu e a Ana", "pode ser dia 27": quem pede já está na reunião, e o começo de conversa não é nome
  const limpo = semRodeio(texto)
  // "Passar para quem?" / "Marcos"
  const bl = base(limpo), passa = /^(?:repass|pass|transf)\w* ./.test(base(p.texto)) && lerPessoas(', ' + limpo, gente(c)).achadas.length > 0
  const falta = /^(?:com|para|pra|pro|ao)\b/.test(bl) ? '' : p.gente ? 'com ' : passa ? 'para ' : ''
  const junto = `${p.texto}${falta || /^(?:com|para|pra|as|dia|em|no|na|ate)\b/.test(bl) ? ' ' : ', '}${falta}${limpo}`
  return entender(junto, { ...sem, respondendo: true }) ?? entender(junto, { ...sem, sozinho: true, respondendo: true })
}

/* ------------------------------------------------------------------ O formulário aberto também é uma pergunta */
const MUDAR = '(?:mud|troc|alter|corrig|coloc|bot|poe|ponha|pass|deix|marc|inclu|adicion|acrescent|tir|remov|cham|conserte)\\w*'
const preenchi = (c: Campo) => `Preenchi "${c.nome}". Confira:`
const campo0 = (campos: Campo[], v: Record<string, string>) => campos.find((c) => !c.opcional && c.tipo === 'longo' && !(v[c.k] ?? '').trim())
/** "Muda para as 16h", "tira o Carlos", "e a Ana também": a fala mexe no formulário que está na tela. null = não é sobre ele. */
export function ajustarFicha(dito: string, campos: Campo[], v: Record<string, string>, agora = Date.now(), mais: { /** o cartão ou a reunião deste formulário */ titulo?: string; /** ninguém mais entendeu: a fala é o texto que falta */ resto?: boolean } = {}): { v: Record<string, string>; mudou: string; /** o que o Timi diz: serve mais de uma pessoa, ou qual linha preencheu */ pergunta?: string } | null {
  const { ofendeu, resto } = semOfensa(dito); if (ofendeu) return resto ? ajustarFicha(resto, campos, v, agora, mais) : null
  if (pedeSocorro(dito) || semSentido(dito, true) || temOfensa(dito) || contraGente(dito)) return null
  if (perguntaDaAgenda(dito, agora) || perguntaDoQueMandaram(dito) || quemConvidou(dito) || metasComigo(dito)) return null
  // "hoje não, amanhã": vale o que veio depois; "10 da manhã" é hora (rodada de 28/12 6h)
  const t = arruma(dito).replace(/^quem (?:faz|vai fazer|cuida|vai cuidar|resolve|vai|fica) (?:disso )?(?=[ée] )/i, '').replace(/^(?:hoje|amanhã|amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|dia \d{1,2}) n[ãa]o[, ]+(?:[ée] )?(?=\S)/iu, '').replace(/^(?=\d{1,2}(?::\d\d)? (?:e meia )?da (?:manhã|manha|tarde|noite)[.!]?$)/i, 'às '), b = base(t)
  // "pode ser", "sim", com o formulário pronto na tela: quem confirma é o botão
  if (campos.length && !campo0(campos, v) && /^(?:(?:ok|okay|sim|pode|pode ser|certo|beleza|isso|confirmo|confirma|esta bom|ta bom|perfeito|fechado)[\s,.!]*)+$/.test(b)) return { v, mudou: '', pergunta: 'Está pronto. Confira e toque no botão para confirmar.' }
  // "troca hoje por amanhã": a palavra está escrita no texto que está na tela
  const tp = /^(?:troc|mud|substitu)\w* (?:a palavra |onde (?:esta|ta) )?(.+?) por (.+?)[.!]?$/.exec(b), ct = tp && ['texto', 'titulo'].find((k) => campos.some((x) => x.k === k) && ` ${base(v[k] ?? '')} `.includes(` ${tp[1]} `))
  if (tp && ct) { const k = ` ${base(v[ct])} `.indexOf(` ${tp[1]} `), z = b.lastIndexOf(' por ') + 5; return { v: { ...v, [ct]: maiuscula(v[ct].slice(0, k) + t.slice(z).replace(/[.!]+$/, '') + v[ct].slice(k + tp[1].length)) }, mudou: ct === 'texto' ? 'o texto' : 'o assunto' } }
  // "online", com a reunião aberta: é o jeito dela, não quem está usando o app
  const mo = campos.some((x) => x.k === 'modo') && /^(?:(?:vai ser|pode ser|faz|e|deixa|quero|melhor|por|a) )*(online|video|videochamada|virtual|distancia|presencial|pessoalmente)[.!]?$/.exec(b)
  if (mo) return { v: { ...v, modo: /^p/.test(mo[1]) ? 'presencial' : 'online' }, mudou: 'o jeito da reunião' }
  // "pergunta se ele já comprou as telhas", na mensagem aberta: vira a pergunta
  const pg = /^pergunt\w* (?:(?:para|pra) (?:ele|ela) )?se (?:ele |ela )?(?=\S)/.exec(b); if (pg && campos.some((x) => x.k === 'texto') && !campos.some((x) => x.k === 'titulo')) return { v: { ...v, texto: `${maiuscula(t.slice(pg[0].length).replace(/[?.!]+$/, ''))}?` }, mudou: 'o texto' }
  // "na escola do Jacintinho", no comando aberto, que não tem campo de lugar: entra no assunto
  if (v.titulo && campos.some((x) => x.k === 'prazo' && /prazo/i.test(x.nome)) && !campos.some((x) => x.k === 'local') && /^(?:e |la )?(?:n[oa]s?) (?!lugar\b|prazo\b|verdade\b|mesm[oa]\b|minha\b|meu\b)[a-z]/.test(b) && b.length < 50 && !/\?$/.test(b) && !lerData(t, agora).temDia && !lerData(t, agora).temHora && !base(v.titulo).endsWith(b)) return { v: { ...v, titulo: `${v.titulo} ${t.replace(/^(?:e|l[áa]) /i, '').replace(/[.!]+$/, '').replace(/^N/, 'n')}` }, mudou: 'o assunto' }
  // "é uma mensagem mesmo", com a mensagem aberta: só confirma, não é o texto (rodada de 30/12)
  if (campos.some((x) => x.k === 'texto') && !campos.some((x) => x.k === 'titulo') && /^(?:(?:sim|isso|e|eh|so|uma?|quero) )+(?:mensagem|recado)(?: (?:mesmo|sim|so))*[.!]?$/.test(b)) return { v, mudou: '' }
  // "a da merenda", com a reunião da merenda aberta: é essa mesma
  if (mais.titulo && /^(?:e |eh |nao[, ]+)?(?:[oa] )?(?:(?:d|pel)?[oa]s? |ess[ea] )/.test(b) && !/\?/.test(b) && palavras(b).length && peloAssunto([mais.titulo], t.replace(/^\s*(?:(?:é |não,? )|pel[oa]s? )/i, ''), (x) => x).length) return { v, mudou: '' }
  if (/^(?:entao |pode |melhor )*(?:aprov|neg|recus|autoriz|aceit)\w*(?: (?:o|a|esse|ele|ela|pedido|prazo|entao))*[.!]?$/.test(b)) return null
  if (campos.some((x) => x.k === 'prazo') && !campos.some((x) => x.k === 'titulo') && new RegExp(`^${OUTRA_CONTA}`).test(b)) return null
  if (mais.resto) { const vazio = campo0(campos, v); return vazio && palavras(t).length && !new RegExp(`^(?:${VERBO_FORTE}|(?:nao[, ]+)?(?:deixa|cancela|esquece))\\b`).test(b) ? { v: { ...v, [vazio.k]: maiuscula(dito.trim()) }, mudou: vazio.nome.toLowerCase(), pergunta: preenchi(vazio) } : null }
  // "oi, tudo bem?", com a mensagem ainda vazia: é a mensagem
  const vz = campo0(campos, v); if (vz && /^(?:oi|ola|bom dia|boa tarde|boa noite|parabens|obrigad[oa])\b/.test(b)) return { v: { ...v, [vz.k]: maiuscula(dito.trim()) }, mudou: vz.nome.toLowerCase(), pergunta: preenchi(vz) }
  if (!campos.length || /\?$/.test(b) || /^(?:cancel|desist|esquec|(?:nao[, ]+)?deixa(?: (?:pra|para) la| quieto)?[.!]?$|nao[.!]?$|nao quero)/.test(b)) return null
  const novo: Record<string, string> = {}, disse: string[] = [], campo = (k: string) => campos.find((c) => c.k === k)
  const pronto = () => (disse.length ? { v: { ...v, ...novo }, mudou: lista(disse) } : null)
  const tx = new RegExp(`^(?:nao,? )?(?:${MUDAR} )?(?:o |a )?(assunto|titulo|nome|motivo|mensagem|recado|pauta|pedido|resposta|local|lugar)(?: d[ao] (?:reuniao|comando|tarefa|lembrete))? (?:para|pra|por|e|vai ser|sera)[: ]\\s*(?=\\S)`).exec(b)
  if (tx) { const c = campo(/assunto|titulo|nome/.test(tx[1]) ? 'titulo' : /local|lugar/.test(tx[1]) ? 'local' : 'texto'); if (!c) return null; novo[c.k] = maiuscula(arruma(t.slice(tx[0].length))); disse.push(c.k === 'local' ? 'o local' : c.k === 'titulo' ? 'o assunto' : 'o texto'); return pronto() }
  // "diz que preciso disso hoje": é o texto da mensagem que está na tela
  const fa = /^(?:e )?(?:diz|diga|fal[ae]|escrev[ae]|avisa|coloca|bota|poe)(?: (?:para|pra) (?:ele|ela|eles))? que\s+(?=\S)/.exec(b), ft = campo('texto'); if (fa && ft) { novo.texto = maiuscula(arruma(t.slice(fa[0].length))); disse.push('o texto'); return pronto() }
  // "sobre o almoxarifado", na reunião aberta; "não, comprar açúcar", no lembrete ou no comando
  const nv = campo('titulo') && (/^(?:e |vai ser |e )?(?:sobre|para falar (?:d[eoa]s?|sobre)|para tratar (?:d[eoa]s?|sobre))\s+(?=\S)/.exec(b) ?? /^(?:nao|na verdade|errei|alias)[, ]+(?:(?:e|eh|era) )?(?=[a-z]{2,}(?:ar|er|ir)\b)/.exec(b)); if (nv && !lerData(t, agora).temDia && !new RegExp(`^${MUDAR}\\b`).test(b.slice(nv[0].length))) { novo.titulo = maiuscula(arruma(t.slice(nv[0].length)).replace(/^(?:os|as|o|a)\s+/i, '')); disse.push('o assunto'); return pronto() }
  // "em 2 horas", "mais 3 dias": empurra a data que está no formulário
  const em = /^(?:em |por |mais |para mais |da mais )+(\d{1,2}|uma?) (hora|dia|semana)s?[.!]?$/.exec(b), dt = campos.find((c) => c.tipo === 'data'); if (em && dt && doCampo(v[dt.k]) > 0) { novo[dt.k] = paraCampo(doCampo(v[dt.k]) + (/^um/.test(em[1]) ? 1 : Number(em[1])) * { hora: 3600e3, dia: 864e5, semana: 7 * 864e5 }[em[2] as 'hora']); disse.push(/prazo/i.test(dt.nome) ? 'o prazo' : 'a data'); return pronto() }
  if (campo('nivel') && /^(?:tir|remov|sem|nao e)\w* (?:a |mais )?urgen(?:cia|te)[.!]?$/.test(b)) { novo.nivel = 'normal'; disse.push('a urgência'); return pronto() }
  // férias: "de 10 a 20 de janeiro"
  const de = campo('de'), ate = campo('ate'), fe = de && ate && /\b(?:do |de |dia |desde )*(\d{1,2}(?: de [a-z]+|\/\d{1,2})?) (?:a|ate|ao) (?:o )?(?:dia )?(\d{1,2}(?: de ([a-z]+)|\/(\d{1,2}))?)/.exec(b)
  if (fe) { const dd = (x: string) => { const d = lerData(`dia ${x}`, agora, 18, true); return d.dia === undefined ? '' : new Date(d.dia * 864e5).toISOString().slice(0, 10) }, x = dd(/^\d+$/.test(fe[1]) ? fe[1] + (fe[3] ? ` de ${fe[3]}` : fe[4] ? `/${fe[4]}` : '') : fe[1]), y = dd(fe[2]); if (x && y && x <= y) { novo.de = x; novo.ate = y; disse.push('os dias'); const q = campo('pessoa'), p = q && lerPessoas(t, (q.pessoas ?? []) as Gente[]).achadas[0]; if (p) { novo.pessoa = p.m.id; disse.push('quem fica no lugar') } return pronto() } }
  // escolha: "azul", "a de vidro"
  const es = campo('valor'); if (es?.tipo === 'escolha' && es.opcoes) { const ws = palavras(b).filter((w) => !new RegExp(`^${MUDAR}$`).test(w) && !['cor', 'quero', 'tema'].includes(w)), o = ws.length ? es.opcoes.filter(([, n]) => ws.every((w) => base(n).includes(w.length > 4 ? w.slice(0, -1) : w))) : []; if (o.length) { novo.valor = o[0][0]; disse.push('a escolha'); return pronto() } }
  // "troca pra tarde": falta a hora, e a pergunta fica (rodada de 28/12 1h)
  const pd = /^(?:(?:mud|troc|pass|coloc|bot|poe|deix|jog)\w* |melhor |pode ser |nao,? )*(?:para |pra |de |a |na )(?:a |de )?(manha|tarde|noite)[.!]?$/.exec(b); if (pd && campos.some((x) => x.tipo === 'data')) return { v, mudou: '', pergunta: `Que horas da ${pd[1] === 'manha' ? 'manhã' : pd[1]}?` }
  const datas = campos.filter((c) => c.tipo === 'data' || c.tipo === 'dia'), cd = datas.length === 1 ? datas[0] : datas.find((c) => !v[c.k]), d = cd ? lerData(t, agora, 9) : null, tr: Trecho[] = []
  if (cd && d && !d.confuso && !d.vaga && (d.temDia || d.temHora)) {
    const era = cd.tipo === 'data' ? doCampo(v[cd.k]) : NaN, hora = (x: number) => ((x - 3 * 3600e3) % 864e5 + 864e5) % 864e5
    const q = d.temDia && d.temHora || !(era > 0) ? d.quando : d.temHora ? diaDe(era) * 864e5 + 3 * 3600e3 + hora(d.quando) : diaDe(d.quando) * 864e5 + 3 * 3600e3 + hora(era)
    novo[cd.k] = cd.tipo === 'dia' && !d.temDia && v[cd.k] ? v[cd.k] : paraCampo(q).slice(0, cd.tipo === 'dia' ? 10 : 16); tr.push(...d.trechos); if (cd.tipo === 'dia' && d.temHora && campo('titulo') && v.titulo) novo.titulo = `${v.titulo.replace(/, às \d.*$/, '')}, às ${quando(d.quando).split(' ').pop()}`
    disse.push(cd.tipo === 'dia' ? (d.temDia ? 'o dia' : 'a hora') : /prazo/i.test(cd.nome) ? 'o prazo' : d.temDia ? 'a data' : 'a hora')
  }
  const cp = campos.find((c) => c.tipo === 'pessoas' || c.tipo === 'pessoa'), ps = cp ? lerPessoas(t, (cp.pessoas ?? []) as Gente[], tr) : null
  // "para o João", e há dois: pergunta qual, sem perder o formulário; "Silva" responde
  if (cp && ps && !ps.achadas.length && !disse.length) {
    const ws = palavras(b).filter((w) => !new RegExp(`^${MUDAR}$`).test(w)), l = ws.length && ws.length < 4 ? (cp.pessoas ?? []).filter((m) => ws.every((w) => base(m.nome).split(' ').includes(w))) : []
    if (l.length === 1) return ajustarFicha(l[0].nome, campos, v, agora)
    if (l.length > 1 && l.length < 6) return { v, mudou: '', pergunta: `Qual ${maiuscula(ws[0])}? ${lista(l.map((m) => m.nome + (m.setor_nome ? ` (${m.setor_nome})` : ''))).replace(/ e (?=[^,]*$)/, ' ou ')}?` }
  }
  // dono 27/12: "a responsável é a Paula" escolhe quem fecha (e marca a pessoa, se ainda não estava)
  const cr = campo('responsavel')
  if (cr && cp && ps?.achadas.length === 1 && /\b(?:responsavel|quem fecha|fecha (?:o|a) (?:comando|tarefa))\b/.test(b)) {
    const id = ps.achadas[0].m.id, ha = (v[cp.k] ?? '').split(',').filter(Boolean)
    if (!ha.includes(id)) { novo[cp.k] = [...ha, id].join(); disse.push('as pessoas') }
    novo.responsavel = id; tr.push(ps.achadas[0].trecho); disse.push('o responsável')
  } else if (cp && ps?.achadas.length) {
    const novas = ps.achadas.map((p) => p.m.id), ha = (v[cp.k] ?? '').split(',').filter(Boolean), verbo = (p: { trecho: Trecho }) => /^(?:tir|remov|sem$)/.test([...b.slice(0, p.trecho[0]).matchAll(new RegExp(`\\b(?:${MUDAR}|sem)\\b`, 'g'))].at(-1)?.[0] ?? ''), saem = ps.achadas.filter(verbo).map((p) => p.m.id), troca = cp.tipo === 'pessoa' || /^(?:nao|na verdade|errei|para|pra|troc\w*|mud\w*)\b/.test(b)
    const l = saem.length ? [...new Set([...ha, ...novas])].filter((x) => !saem.includes(x)) : troca ? novas : [...new Set([...ha, ...novas])]
    novo[cp.k] = cp.tipo === 'pessoa' ? novas[0] : l.join(); tr.push(...ps.achadas.map((p) => p.trecho)); disse.push('as pessoas')
    if (/^Reunião com /.test(v.titulo ?? '') && !novo.titulo && l.length) novo.titulo = `Reunião com ${lista(l.map((x) => primeiro(cp.pessoas?.find((m) => m.id === x)?.nome ?? '')).filter(Boolean))}`
    if (campo('responsavel') && !l.includes(v.responsavel)) novo.responsavel = l.length === 1 ? l[0] : ''
  }
  const lo = campo('local') && /\b(?:na|no|em|pelo|pela)\s+((?:sala|gabinete|auditorio|escola|secretaria|prefeitura|palacio|posto|unidade|hospital|meet|zoom|teams)\b(?:\s+(?!(?:com|para|pra|as|amanha|hoje|dia|e)\b)[a-z0-9]+){0,3})/.exec(b.replace(/./g, (x, k) => (tr.some(([a, z]) => k >= a && k < z) ? '\u0001' : x)))
  if (lo) { novo.local = maiuscula(t.slice(lo.index + lo[0].length - lo[1].length, lo.index + lo[0].length)); tr.push([lo.index, lo.index + lo[0].length]); disse.push('o local') }
  const u = lerUrgencia(t); if (campo('nivel')?.opcoes?.some(([o]) => o === u.nivel) && u.trechos.length) { novo.nivel = u.nivel; tr.push(...u.trechos); disse.push('a urgência') }
  const sobra = palavras(semTrechos(t, tr)).filter((w) => !new RegExp(`^(?:${MUDAR}|nao|verdade|desculpa|errei|alias|tambem|como|junt[oa]s?|ajud\\w*|ele|ela|eles|elas|prazo|data|dia|hora|horario|reuniao|local|lugar|pessoas?|responsavel|fica|melhor|entao|sem|agora|vai|ser|sera)$`).test(w))
  if (disse.length && !sobra.length) return pronto()
  // "no refeitório", na reunião aberta: é o lugar. "ah, e os talheres também", no comando: entra no assunto (rodada de 31/12)
  const lg = !disse.length && campo('local') && /^(?:(?:vai ser|pode ser|la|e|eh|sera|nao|na verdade|melhor),? )*n[oa] (?!(?:lugar|prazo|verdade|assunto|titulo|mesm[oa]|parte|minha|meu|agenda|proxim[oa])\b)(?=[a-z]{4})/.exec(b)
  if (lg && b.length < 50 && !/[?]/.test(b)) { novo.local = maiuscula(t.slice(lg[0].length).replace(/[\s.!]+$/, '')); disse.push('o local'); return pronto() }
  const mt = !disse.length && v.titulo && campos.some((x) => x.k === 'prazo') && /^(?:(?:ah|opa|e|ai),? )?(e [oa]s? \p{Ll}[\p{Ll} ]{2,40}?)(?:,? tamb[ée]m)?[.!]?$/u.exec(dito.trim().replace(/^(?:Ah|Opa|E|A[íi])\b/, (x) => x.toLowerCase()))
  if (mt && !/ (?:é|vai|fica|tem|est[áa]) /.test(` ${mt[1]} `)) { novo.titulo = `${v.titulo} ${mt[1]}`; disse.push('o assunto'); return pronto() }
  // "a cor é azul", com o comando na tela: é detalhe do pedido e vai para a descrição
  const de0 = campos.find((c) => c.k === 'texto' && c.nome === 'Descrição'); if (de0 && !disse.length && /^(?:e )?(?:o|a|os|as|tem que ser|precisa ser) (?:[a-z]+ ){1,4}?(?:e|eh|sao|sera|vai ser|tem que ser|deve ser) \S/.test(b) && !/\b(?:prazo|responsavel|assunto|titulo)\b/.test(b)) return { v: { ...v, [de0.k]: [v[de0.k], maiuscula(t.trim())].filter(Boolean).join('\n') }, mudou: 'a descrição' }
  // falta escrever a mensagem, o motivo ou a resposta: o que ele disser é isso
  const vazio = campos.find((c) => !c.opcional && (c.tipo === 'longo' || c.tipo === 'texto') && !(v[c.k] ?? '').trim())
  if (!vazio || !palavras(t).length || new RegExp(`^(?:${VERBO_FORTE}|o que|qual|quais|quant\\w*|quem|como|onde)\\b`).test(b)) return null
  return { v: { ...v, [vazio.k]: maiuscula(arruma(t.replace(/^(?:que|diz que|fala que|porque)\s+/i, ''))) }, mudou: vazio.nome.toLowerCase(), pergunta: preenchi(vazio) }
}
/** Falou do assunto que ficou para trás. */
export const voltaAoAssunto = (t: string) => VOLTA.test(base(t).replace(/\s+/g, ' ').trim())

/* ------------------------------------------------------------------ Aprender */
function aprender(t: string, b: string, c: Contexto): Entendido | null {
  const tipo = c.vida.eu.tipo
  const dif = /^(?:qual (?:e )?a )?diferenca (?:entre|de) (.+?) (?:e|para|pra) (.+?)[?.!]*$|^o que (?:e|eh|sao) (?:um |uma |o |a )?([a-z]+) e (?:um |uma |o |a )?([a-z]+)[?.!]*$/.exec(b)
  if (dif) { const [x, y] = [dif[1] ?? dif[3], dif[2] ?? dif[4]], ex = explicar(x, tipo), ey = explicar(y, tipo); if (ex && ey) return diz(`${maiuscula(x.replace(/^(?:um|uma|o|a) /, ''))}: ${ex.split('\n')[0]}\n\n${maiuscula(y.replace(/^(?:um|uma|o|a) /, ''))}: ${ey.split('\n')[0]}`) }
  // "o que o Nosso Time faz?", "como eu uso o app?", "não entendo esse sistema" (dono 27/12 12h27)
  const usa = /^(?:(?:timi|oi|ola|e|me (?:ajuda|ajude|ensina|ensine|explica|explique|mostra|mostre)|explica|explique|nao (?:sei|entendo|entendi)|quero (?:entender|saber|aprender|conhecer)|preciso (?:entender|aprender)|a|para)[ ,]+)*(?:(?:como (?:e que )?(?:eu |se |a gente )?(?:uso|usa|usar|utilizo|utilizar|mexo|mexe|mexer|funciona|que funciona|comeco)|entender|conhecer|usar|mexer|(?:o )?que (?:e|eh|faz)|pr?a que serve|para que serve|fala sobre|sobre)\s+)?(?:n[oa] |n?est[ea] |n?ess[ea] |com |em )?(.+?)(?: (?:faz|serve|funciona))?[?.!]*$/.exec(b)
  if (usa && !/^(?:tudo|aqui|isso|isto)/.test(usa[1]) && b.split(' ').length > (/^(?:o )?nosso time/.test(b) ? 1 : 2) && !/^(?:o )?(?:site|programa|sistema|plataforma|ferramenta|app|aplicativo)$/.test(b.replace(/[?.!]+$/, ''))) { const r = explicarApp(usa[1].replace(/^(?:o )?que /, ''), tipo); if (r) return diz(r) }
  // a videoconferência: só a pergunta de como é; "videoconferência amanhã às 10h com a Ana" continua sendo pedido
  if (/^(?:(?:e|timi|oi|ola)[ ,]+)*(?:como(?! (?:esta|estao|foi|ficou|vai))|(?:o )?que (?:e|eh|sao)|pr?a que|para que|onde|me (?:ensin|expli)\w*|expli\w*|ensin\w*|(?:quero|preciso) (?:aprender|entender|saber)|nao (?:sei|consigo))\b/.test(b) && b.split(' ').length <= 10) { const r = explicarVideo(t); if (r) return diz(r) }
  // função por função (dono 27/12 12h28)
  const todas = indiceDoManual(t, tipo); if (todas) return diz(todas)
  const parte = doManual(t); if (parte) return diz(textoDoManual(parte, tipo))
  let m = /^(?:e )?(?:o que (?:e|eh|sao|significa|quer dizer|faz)|oque e|para que serve[m]?|pra que serve[m]?|me expli(?:ca|que)(?: (?:sobre|como funciona))?|expli(?:ca|que)|qual a funcao d[oea]|como funciona[m]?|o que acontece (?:se|quando) (?:eu )?(?:toc|apert|clic)\w*(?: em| no| na)?)\s+/.exec(b)
  if (m && !/^(?:o que e|o que sao) (?:urgente|que)/.test(b)) { const r = explicar(t.slice(m[0].length), tipo); return r ? diz(r) : null }
  m = /^(?:como (?:e que )?(?:eu |se |a gente )?(?:faco|faz|fazer|posso|consigo|devo)?|me ensina(?: a| como)?|me ensine(?: a| como)?|ensina(?: a)?|quero aprender a|onde (?:eu |que eu |fica|ficam|vejo|esta o botao)?)\s*/.exec(b)
  if (!m || /^como (?:esta|estao|ta|anda|vai|ficou|foi|estou)\b/.test(b)) return null
  // "onde está o mutirão?" é pergunta sobre o cartão; "como resolver a falta de vacina?" não é sobre o app
  const resto = b.slice(m[0].length); if (resto.split(' ').length > 9) return null
  const r = ensinar(/^onde\b/.test(b) && /\b(?:concluid|atrasad|fechad|abert|comando|tarefa)/.test(resto) ? 'consulto um comando' : resto, tipo)
  return r ? diz(r + (/Me diga|me diga|Me peça/.test(r) ? '\n\nSe quiser, me diga agora e eu preparo.' : '')) : null
}
const TELAS: [RegExp, string, string][] = [[/painel|inicio/, 'painel', 'Aqui está o Painel.'], [/atrasad/, 'atrasados', 'Aqui estão as atrasadas.'], [/demandas/, 'demandas', 'Aqui estão as Demandas.'], [/reunioes|agenda/, 'reunioes', 'Aqui estão as Reuniões.'], [/\bchat\b|conversas/, 'chat', 'Aqui está o Chat.'], [/anotac/, 'anotacoes', 'Aqui estão as suas anotações.'], [/configuracoes|ajustes/, 'configuracoes', 'Aqui estão as Configurações.'], [/formulario/, 'formulario', 'Aqui está o formulário.']]
function navegar(b: string): Entendido | null {
  if (/^(?:abr|vai|ir|va|me lev|mostr|ver)\w* .*\bdados publicos\b/.test(b)) return diz('Diga qual dado você quer ver. Eu mostro o número, a fonte e a última atualização.')
  const m = /^(?:abr(?:e|a|ir)|vai|ir|va|me leva|me leve)\s+(?:para |pra |pro |em |no |na |o |a |as |os |ao |tela (?:de |do |da )?)*([a-z ]{4,24})[.!]?$/.exec(b)
  const x = m && m[1].trim().split(' ').length < 3 && TELAS.find(([re]) => re.test(m[1]))
  return x ? diz(x[2], [], x[1]) : null
}

/* ------------------------------------------------------------------ Configurações */
function configurar(t: string, b: string, c: Contexto): Entendido | null {
  const cfg = (valor: string, mais: Partial<AcaoTimi> = {}): Entendido => ({ j: acao('configurar', { valor, ...mais }) })
  const muda = /^(?:mud|troc|alter|coloc|poe|bota|escolh|usa|deix|quero)\w*\b/.test(b), liga = /^(?:lig|ativ)\w*\b/.test(b), desliga = /^(?:deslig|desativ|tir|silenci)\w*\b/.test(b)
  const luz = /\b(claro|escuro)\b/.exec(b); if (muda && luz && /\b(?:app|aplicativo|tema|tela|modo|cor)\b/.test(b) && palavras(b).length <= 5) return cfg(luz[1] === 'claro' ? 'cor:claro' : 'cor:marinho')
  if ((muda || /^(?:o )?(?:app|aplicativo) .*\bcor\b/.test(b)) && /\b(?:cor|cores|tema)\b/.test(b) && palavras(b).length <= 7) {
    const ditas = b.replace(/^.*?\b(?:cor|cores|tema)\b(?: do app| do aplicativo)?/, '').split(/[^a-z]+/).filter((w) => w.length > 2 && !['para', 'pra', 'cor'].includes(w))
    if (!ditas.length) return cfg('cor:')
    const l = c.cores.filter((x) => ditas.every((w) => base(x.titulo).includes(w.replace(/[oa]$/, ''))))
    return l.length ? cfg('cor:' + l[0].id) : null
  }
  if (muda && /\b(?:sala do timi|orbita)\b/.test(b)) return cfg('estilo:' + (/orbita/.test(b) ? 'orbita' : 'sala'))
  if (muda && /\b(?:estilo|layout)\b/.test(b)) return cfg('estilo:' + (/timi|sala/.test(b) ? 'sala' : /orbita/.test(b) ? 'orbita' : ''))
  if (liga || desliga) {
    if (palavras(b).length > 5) return null
    if (/\bsom\b/.test(b)) return cfg('som:' + (liga ? 'sim' : 'nao'))
    if (/\bvibra/.test(b)) return cfg('vibrar:' + (liga ? 'sim' : 'nao'))
    if (liga && /notificac|avisos? (?:do|no|neste) celular/.test(b)) return cfg('notificacoes')
    if (liga && /etapas/.test(b)) return cfg('abrir:duas')
    return null
  }
  if (/^(?:mud|troc|alter|esquec)\w* (?:a |minha |a minha )?senha\b/.test(b)) return cfg('abrir:senha')
  if (/^(?:mud|troc|alter|coloc|poe)\w* (?:a |minha |a minha |uma )?foto(?: de perfil| do perfil)?[.!]?$/.test(b)) return cfg('abrir:nome')
  if (/^instal\w* o (?:app|aplicativo)/.test(b)) return cfg('abrir:instalar')
  if (/^(?:encerr|acab|termin|cancel)\w* (?:as )?(?:minhas )?ferias|^voltei d[ea]s? ferias/.test(b)) return cfg('ferias_fim')
  if (/^(?:marc|coloc|vou (?:sair|entrar|estar) de|vou tirar|avis|registr|saio de)\w*.*\bferias\b/.test(b)) {
    const agora = c.agora ?? Date.now(), m = /\b(?:de|do dia|a partir de|dia)\s+(.+?)\s+(?:a|ate|ao)\s+(.+?)(?:\s*,|\s+(?:com|e|quem|o|a)\s+|[.!]?$)/.exec(b.replace(/^.*?\bferias\b/, '')), dd = (x?: string) => { const d = x ? lerData(/^\d{1,2}$/.test(x.trim()) ? 'dia ' + x : x.replace(/^(?:o )?dia /, 'dia '), agora, 18, true) : null; return d && d.dia !== undefined ? new Date(d.dia * 864e5).toISOString().slice(0, 10) : '' }
    let de = dd(m?.[1]); const ate = dd(m?.[2]), mes = m && /\d de [a-z]+/.exec(m[2])
    if (m && mes && /^(?:dia )?\d{1,2}$/.test(m[1].trim())) de = dd(m[1].replace(/\D/g, '') + mes[0].slice(1))
    const p = lerPessoas(t, c.vida.membros.filter((x) => x.ativo && x.id !== c.vida.eu.id))
    return cfg(de && ate && de <= ate ? `ferias:${de}:${ate}` : 'ferias', { pessoas: p.achadas.slice(0, 1).map((x) => x.m.id) })
  }
  return null
}

/* ------------------------------------------------------------------ Achar o cartão */
const FLAGS = { atrasado: /\batrasad|\bvencid/, urgente: /\burgentes\b/, todos: /\b(?:todos|todas|tudo|todo mundo)\b/, esse: /\b(?:ess[ea]s?|est[ea]s?|isso|isto|nele|nela|dele|dela|ele|ela|eles|elas|lhe)\b/ }
const ORDEM_DITA = /^\W*(?:e |eh )?(?:o|a|no|na|do|da)? ?(primeir|segund|terceir|quart|ultim)[oa]\b(?!-)/, QUAL_ORDEM = (x: string, n: number) => ({ primeir: 0, segund: 1, terceir: 2, quart: 3, ultim: n - 1 })[x]!
const comigo = (i: Item, uid: string) => i.participantes?.[uid] || i.responsaveis?.[uid] || i.responsavel === uid
const estaCom = (i: Item, id: string) => Boolean(comigo(i, id)) && i.participantes?.[id]?.papel !== 'acompanha'
/** Assunto e pessoa: os cartões que combinam com o que foi dito. */
function acharAlvos(dito: string, l: Item[], c: Contexto): Item[] {
  // nome de gente dentro do nome do cartão ("creche Ana Maria") é assunto: primeiro tenta o assunto inteiro
  const direto = peloAssunto(l, dito, (i) => i.titulo); if (direto.length) return direto
  const ps = lerPessoas(dito, gente(c)), ids = ps.achadas.map((p) => p.m.id), resto = semTrechos(dito, ps.achadas.map((p) => p.trecho))
  if (!ids.length) return []
  const deles = l.filter((i) => ids.some((id) => estaCom(i, id)))
  return palavras(resto).length ? peloAssunto(deles, resto, (i) => i.titulo) : deles
}
export const gente = (c: Contexto): Gente[] => { const v = new Map<string, Gente>(); for (const m of [...c.possiveis, ...c.vida.membros.filter((x) => x.ativo)]) if (m.id !== c.vida.eu.id && !v.has(m.id)) v.set(m.id, m); return [...v.values()] }
const porPrazo = (a: Item, b: Item) => a.prazo - b.prazo

/** O cartão da ação. resto = a frase sem o verbo e sem o recado. */
function comAlvo(a: AcaoTimi, resto: string, c: Contexto, frase: string, vazio: string): Entendido | null {
  const agora = c.agora ?? Date.now(), b = base(resto), todos = c.vida.itens, pool = todos.filter((i) => c.pode(a.acao, i)).sort(porPrazo)
  const limpo = b.replace(/\b(?:que )?(?:chegou|chegaram|recebi|mandei|me mandaram|esta comigo|estao comigo|comigo|novos?|novas?|o que|quem|(?:todo )?mundo)\b/g, ' ')
  // "cobra os dois": só os dois de que ele acabou de falar; senão, quem entende é o apoio (rodada de 31/12)
  const osDois = /^\W*(?:[oa]s )?(?:dois|duas|ambos|ambas)[\s.!]*$/.test(b); if (osDois) return c.ultimos.length === 2 && c.ultimos.every((id) => pool.some((i) => i.id === id)) ? { j: { ...a, resposta: frase, itens: [...c.ultimos] } } : null
  let l = pool
  if (FLAGS.atrasado.test(b)) l = l.filter((i) => atrasado(i, agora))
  if (FLAGS.urgente.test(b)) l = l.filter((i) => i.nivel === 'urgente')
  // "cobra o segundo": pela ordem do que ele acabou de mostrar. "dá mais prazo", logo depois de falar de um cartão só, é nele
  const od = ORDEM_DITA.exec(limpo), ju = od && c.ultimos[QUAL_ORDEM(od[1], c.ultimos.length)]; if (ju && todos.some((i) => i.id === ju)) return { j: { ...a, resposta: frase, itens: [ju] } }
  const dito = palavras(limpo).filter((w) => !/^(?:ele|ela|eles|elas|lhe)$/.test(w)), so = !dito.length && !FLAGS.todos.test(b) && !FLAGS.atrasado.test(b) && !FLAGS.urgente.test(b) && c.ultimos.length === 1 ? l.find((i) => i.id === c.ultimos[0]) : undefined; if (so) l = [so]
  else if (dito.length) {
    l = acharAlvos(limpo, l, c)
    if (!l.length) {
      // existe, mas a pessoa não pode ou não cabe: o formulário diz o motivo com o nome do cartão
      const deLa = (f: boolean) => acharAlvos(limpo, todos.filter((i) => fechado(i) === f), c), fora = deLa(a.acao === 'reabrir').concat([]), outros = fora.length ? fora : deLa(a.acao !== 'reabrir')
      return outros.length && outros.length <= 3 ? { j: { ...a, itens: outros.map((i) => i.id) } } : null
    }
  } else if (FLAGS.esse.test(b) && c.ultimos.length) {
    l = todos.filter((i) => c.ultimos.includes(i.id)); if (!l.length) return null
  }
  if (/\bmais (?:atrasad|antig)/.test(b)) l = (c.ultimos.length ? l.filter((i) => c.ultimos.includes(i.id)) : []).concat(l).slice(0, 1)
  if (!l.length) return diz(vazio)
  // "apaga tudo", "conclui tudo": grande demais para um toque só
  if (FLAGS.todos.test(b) && !dito.length && l.length > 1 && ['excluir', 'encerrar', 'concluir', 'reabrir'].includes(a.acao)) return diz('Por segurança, faço isso um por um. Qual deles?', l.slice(0, 6).map((i) => i.id), '', { texto: '', acao: { ...a, resposta: frase }, candidatos: l.slice(0, 20).map((i) => i.id) })
  if (l.length === 1 || (FLAGS.todos.test(b) && l.length <= 20)) return { j: { ...a, resposta: frase, itens: l.map((i) => i.id) } }
  const op = l.slice(0, 6).map((i) => i.id)
  return diz(`Qual deles? Diga o nome${l.length <= 20 ? ' ou "todos"' : ''}.`, op, '', { texto: '', acao: { ...a, resposta: frase }, candidatos: l.slice(0, 20).map((i) => i.id) })
}
/** Separa o recado: "comenta no mutirão que já chegou" → alvo "no mutirão", recado "já chegou". */
function recado(t: string, re: RegExp): [string, string] {
  const m = re.exec(base(t)); if (!m) return [t, '']
  return [t.slice(0, m.index).trim(), maiuscula(arruma(t.slice(m.index + m[0].length)))]
}
const QUE = /\s*(?::|\b(?:dizendo|avisando|falando|informando|perguntando|pedindo)(?: que| para| pra)?\b|\bque\b)\s*/
const MOTIVO = /\s*(?:,\s*)?\b(?:porque|pois|por causa d[eoa]|(?:o |com o )?motivo(?: e| eh)?:?|ja que|por conta d[eoa])\s*/

/* ------------------------------------------------------------------ Agir no que já existe */
const COM_CARTAO: { re: RegExp; acao: string; frase: string; vazio: string; corta?: RegExp }[] = [
  { re: /^(?:cobr(?:a|e|ar)|apert(?:a|e|ar)|da um aperto n?|(?:da|dar|de) (?:um |uma )?(?:puxao de orelha|bronca|aperto|pressionada)(?: em)?|pression(?:a|e|ar))\b/, acao: 'cobrar', frase: 'Preparei a cobrança. Confira:', vazio: 'Não há nada atrasado para você cobrar agora.', corta: /\s*(?::|\b(?:dizendo|avisando|falando|perguntando|pedindo)(?: que| para| pra)?\b|\bque\b|,\s*(?=quero|preciso|diz|ele|ela|e para|tem que|para hoje|isso))\s*/ },
  { re: /^(?:da|dar|de|dou) (?:a )?(?:minha )?ciencia(?: em| no| na| do| da| de)?\b|^(?:estou )?ciente\b(?: em| do| da| de)?/, acao: 'ciencia', frase: 'Confira e dê a ciência:', vazio: 'Você já deu ciência em tudo que chegou.' },
  { re: /^(?:aprov(?:a|e|ar|o)|aceit(?:a|e|ar|o)|autoriz(?:a|e|ar|o)|liber(?:a|e|ar)) (?:o |a )?(?:pedido de )?(?:mais |novo )?prazo\b/, acao: 'aprovar_prazo', frase: 'Confira o pedido de prazo:', vazio: 'Não há pedido de prazo esperando você.' },
  { re: /^(?:neg(?:a|ue|ar)|recus(?:a|e|ar)|nao (?:aceito|aprovo|autorizo)) (?:o |a )?(?:pedido de )?(?:mais |novo )?prazo\b/, acao: 'negar_prazo', frase: 'Diga o motivo e confirme:', vazio: 'Não há pedido de prazo esperando você.', corta: MOTIVO },
  { re: /^(?:ped(?:e|ir|i)|quero(?: pedir)?|solicit(?:a|ar|e)) (?:para |pra )?(?:fazer |dividir )?(?:em )?etapas\b|^(?:fazer|dividir) em etapas\b|^(?:quero |ped(?:e|ir|i) (?:para |pra )?)?(?:fazer|dividir)(?= .{3,60} em etapas$)/, acao: 'pedir_etapas', frase: 'Escreva uma etapa em cada linha e envie:', vazio: 'Não há comando com você para pedir em etapas.', corta: /\s*:\s*/ },
  { re: /^(?:aprov(?:a|e|ar|o)|aceit(?:a|e|ar|o)|autoriz(?:a|e|ar|o)|liber(?:a|e|ar)) (?:o |a |as )?(?:pedido (?:de |das )?)?etapas\b/, acao: 'aprovar_etapas', frase: 'Confira as etapas pedidas:', vazio: 'Não há pedido de etapas esperando você.' },
  { re: /^(?:neg(?:a|ue|ar)|recus(?:a|e|ar)|nao (?:aceito|aprovo|autorizo)) (?:o |a |as )?(?:pedido (?:de |das )?)?etapas\b/, acao: 'negar_etapas', frase: 'Diga o motivo e confirme:', vazio: 'Não há pedido de etapas esperando você.', corta: MOTIVO },
  { re: /^(?:aceit(?:a|e|ar)|confirm(?:a|e|ar)) (?:o |a )?(?:pedido de )?(?:apoio|ajuda)\b/, acao: 'aceitar_apoio', frase: 'Confira:', vazio: 'Não há pedido de apoio esperando você.' },
  { re: /^(?:recus(?:a|e|ar)|neg(?:a|ue|ar)) (?:o |a )?(?:pedido de )?(?:apoio|ajuda)\b/, acao: 'recusar_apoio', frase: 'Diga o motivo e confirme:', vazio: 'Não há pedido de apoio esperando você.', corta: MOTIVO },
  { re: /^(?:para de|parar de|deixa de|deixar de|nao quero mais) monitorar\b|^tir(?:a|e|ar) do (?:meu )?radar\b/, acao: 'nao_monitorar', frase: 'Confira:', vazio: 'Você não está monitorando nenhum comando de outra pessoa.' },
  { re: /^(?:coment(?:a|e|ar)|escrev(?:e|a|er))\b(?: um comentario)?/, acao: 'comentar', frase: 'Confira o comentário:', vazio: 'Não há comando aberto para comentar.', corta: QUE },
  { re: /^(?:registr(?:a|e|ar))\b/, acao: 'registrar', frase: 'Confira o registro:', vazio: 'Não há monitoramento aberto com você.', corta: QUE },
  { re: /^(?:reabr(?:e|a|ir))\b/, acao: 'reabrir', frase: 'Confira:', vazio: 'Não há comando fechado para você reabrir.' },
  { re: /^(?:conclu(?:i|a|ir)|finaliz(?:a|e|ar)|fech(?:a|e|ar)|resolvi|terminei|conclui|ja (?:fiz|resolvi|terminei|conclui)|da baixa(?: em| no| na)?|marc\w* (?:como )?(?:concluid|resolvid|feit)[oa])\b/, acao: 'concluir', frase: 'Conte como foi resolvido e confirme:', vazio: 'Não há nada aberto para você concluir.', corta: /\s*(?::|,|\bporque\b|\bforam?\b(?= )|\bcom\b(?= a| o))\s*/ },
  { re: /^(?:cancel(?:a|e|ar)|encerr(?:a|e|ar))\b/, acao: 'encerrar', frase: 'Diga o motivo e confirme:', vazio: 'Não há comando aberto para você encerrar.', corta: /\s*(?:,|\b(?:porque|pois|por causa d[eoa]|ja que)\b)\s*(?:porque |pois )?/ },
  { re: /^(?:apag(?:a|ue|ar)|exclu(?:i|a|ir)|delet(?:a|e|ar))\b/, acao: 'excluir', frase: 'Confira o que vai para a lixeira:', vazio: 'Não há cartão seu para apagar.' },
  { re: /^(?:inici(?:a|e|ar)|comec(?:a|e|ar|ei)|vou comecar)\b/, acao: 'iniciar', frase: 'Confira:', vazio: 'Tudo que está com você já começou.' },
]
function agir(t: string, b: string, c: Contexto): Entendido | null {
  const agora = c.agora ?? Date.now()
  const r = mensagem(t, b, c) ?? daReuniao(t, b, c, agora) ?? doLembrete(t, b, c) ?? doPrazo(t, b, c, agora) ?? passarOuApoio(t, b, c); if (r) return r
  if (/^respond(?:e|a|er) (?:a |à )?(?:minha )?cobranca/.test(b)) { const [, m] = recado(t, QUE); return { j: acao('responder_cobranca', { descricao: m, resposta: 'Escreva a resposta e confirme:' }) } }
  const mu = /^(?:deix|coloc|marc|mud|poe|bot)\w*\s+(.+?)\s+(?:como |para |pra |em )?(urgente|media|normal)[.!]?$/.exec(b)
  if (mu && !/reuniao|lembrete/.test(b)) { const [i, f] = [b.indexOf(mu[1]), mu[1].length]; return comAlvo(acao('editar', { valor: 'nivel', nivel: mu[2] as Item['nivel'] }), t.slice(i, i + f), c, 'Confira a urgência:', 'Não há comando seu para mudar.') }
  // "o mutirão foi resolvido"
  const ja = /^(?:o |a |os |as )?(.+?) (?:(?:ja )?(?:foi|foram|esta|estao|ta|ficou)(?: ja)? )?(?:resolvid|conclui|pront|feit|finalizad|terminad)[a-z]*(?:[.!]|$)/.exec(b)
  if (ja && !/\?/.test(b) && !/^(?:o que|que|quem|qual|quais|quant|como|quando)\b/.test(b)) { const k = b.indexOf(ja[1]), r = comAlvo(acao('concluir'), t.slice(k, k + ja[1].length), c, 'Conte como foi resolvido e confirme:', ''); if (r && r.j.formato === 'acao') return r }
  const ur = /^(?:ped|quer|da|dar)\w* urgencia\b/.exec(b); if (ur) return comAlvo(acao('editar', { valor: 'nivel', nivel: 'urgente' }), t.slice(ur[0].length), c, 'Confira a urgência:', 'Não há comando seu para mudar.')
  const su = /^(?:tir|remov)\w* (?:a )?urgencia (?:do|da|de|no|na)\b/.exec(b); if (su) return comAlvo(acao('editar', { valor: 'nivel', nivel: 'normal' }), t.slice(su[0].length), c, 'Confira a urgência:', 'Não há comando seu para mudar.')
  // "muda o assunto do mutirão para limpeza geral"
  const nt = /^(?:mud|troc|alter|corrig)\w*\s+(?:o )?(?:assunto|titulo|nome) (?:do|da|de) (.+?) (?:para|pra|por) (.+)$/.exec(b)
  if (nt && !/reuniao/.test(nt[1])) { const k = b.indexOf(nt[1]); return comAlvo(acao('editar', { titulo: maiuscula(arruma(t.slice(t.length - nt[2].length))) }), t.slice(k, k + nt[1].length), c, 'Confira a mudança:', 'Não há comando seu para mudar.') }
  // "monitora o mutirão": se já existe, põe no radar; se não existe, é um monitoramento novo (criar)
  const mo = /^(?:monitor(?:a|e|ar)|acompanh(?:a|e|ar)|poe no (?:meu )?radar|coloca no (?:meu )?radar)\b/.exec(b)
  if (mo) { const l = acharAlvos(t.slice(mo[0].length), c.vida.itens.filter((i) => !fechado(i)), c); return l.length && l.length <= 6 && !lerData(t, agora).temDia ? comAlvo(acao('monitorar'), t.slice(mo[0].length), c, 'Confira:', 'Você já acompanha tudo.') : null }
  // uma reunião só na conversa: "cancela ela", "muda pra 10h", "não vou"
  const ru = c.ultimos.length === 1 ? c.vida.reunioes.find((x) => x.id === c.ultimos[0]) : undefined, vu = ru && /^(?:cancel\w*|desmarc\w*|aceit\w*|confirm\w*|recus\w*|remarc\w*|adi\w*|antecip\w*|mud\w*|pass\w*|nao (?:vou|posso))(?: (?:ela|essa|esta))?(?=$|[ .!,])/.exec(b)
  if (ru && vu && (/^\W*$/.test(b.slice(vu[0].length)) || /^,? (?:para|pra|pro|porque|pois|em) /.test(b.slice(vu[0].length)))) { const x = `${t.slice(0, vu[0].length).replace(/ (?:ela|essa|esta)$/i, '')} a reunião ${ru.assunto}${t.slice(vu[0].length)}`; return daReuniao(x, base(x), c, agora) }
  // "cancela a primeira", depois de "quais são minhas reuniões?"
  const vr = /^(cancel|desmarc|aceit|confirm|recus|remarc|adi|mud)\w* /.exec(b), or = vr && ORDEM_DITA.exec(b.slice(vr[0].length)), qr = or && c.vida.reunioes.find((x) => x.id === c.ultimos[QUAL_ORDEM(or[1], c.ultimos.length)])
  if (vr && qr) return daReuniao(`${vr[0]}a reunião ${qr.assunto}${t.slice(vr[0].length + or!.index + or![0].length)}`, base(`${vr[0]}a reunião ${qr.assunto}${t.slice(vr[0].length + or!.index + or![0].length)}`), c, agora)
  const d = COM_CARTAO.find((x) => x.re.test(b)); if (!d) return null
  const resto = t.slice(d.re.exec(b)![0].length), [alvo, dito0] = d.corta ? recado(resto, d.corta) : [resto, ''], dito = d.acao === 'cobrar' && /^(?:esta|estao|ta|tao) (?:atrasad|devendo)/.test(base(dito0)) ? '' : dito0
  if (d.acao === 'concluir' && /,|:/.test(resto) && !palavras(alvo).length) return null
  // cobrar alguém que não tem nada atrasado: diz isso, com o que está com a pessoa
  if (d.acao === 'cobrar') {
    const p = lerPessoas(alvo, gente(c)), q = p.achadas[0]?.m
    if (p.duvida) return qualPessoa(p.duvida, t)
    // "cobra a Ana e o Carlos": cobra quem tem atraso e diz quem está em dia
    if (p.achadas.length > 1 && !palavras(semTrechos(alvo, p.achadas.map((x) => x.trecho))).length) {
      const pode = (id: string) => c.vida.itens.filter((i) => c.pode('cobrar', i) && estaCom(i, id)), em = p.achadas.filter((x) => !pode(x.m.id).length), l = [...new Set(p.achadas.flatMap((x) => pode(x.m.id).map((i) => i.id)))]
      if (l.length) return { j: { ...acao('cobrar', { descricao: dito }), resposta: `${em.length ? `${lista(em.map((x) => primeiro(x.m.nome)))} não ${em.length > 1 ? 'têm' : 'tem'} atraso. ` : ''}${d.frase}`, itens: l } }
    }
    if (q && !palavras(semTrechos(alvo, p.achadas.map((x) => x.trecho))).length && !c.vida.itens.some((i) => c.pode('cobrar', i) && estaCom(i, q.id))) {
      const l = c.vida.itens.filter((i) => !fechado(i) && estaCom(i, q.id)).sort(porPrazo)
      return diz(l.length ? `${primeiro(q.nome)} não tem nada atrasado que você possa cobrar. Está com ${n1(l.length, 'cartão no prazo', 'cartões no prazo')}:` : `${primeiro(q.nome)} não tem nada em aberto que você veja.`, l.map((i) => i.id))
    }
  }
  return comAlvo(acao(d.acao, { descricao: dito }), d.acao === 'pedir_etapas' ? alvo.replace(/\s+em etapas\W*$/i, '') : alvo, c, d.frase, d.vazio)
}
/** Duas pessoas com o mesmo nome: a resposta ("a Lima") entra no lugar do nome dito e o pedido segue. */
const qualPessoa = (d: NonNullable<Pessoas['duvida']>, t: string): Entendido => {
  const k = base(t).indexOf(base(d.nome))
  return diz(`Qual ${maiuscula(d.nome)}?\n${d.opcoes.map((m) => m.nome + (m.setor_nome ? `, ${m.setor_nome}` : '')).join('\n')}`, [], '', k < 0 ? undefined : { texto: t, troca: { de: k, ate: k + d.nome.length, opcoes: d.opcoes } })
}

function mensagem(t: string, b: string, c: Contexto): Entendido | null {
  const m = /^(?:(?:mand(?:a|e|ar)|envi(?:a|e|ar)|escrev(?:e|a|er)) (?:uma |um )?(?:mensagem|recado|msg|zap)|avis(?:a|e|ar)|(?:diz|diga|dizer|fal(?:a|e|ar)|respond(?:e|a|er)) (?=para |pra |pro |ao |a )|escrev(?:e|a|er) (?=para |pra |pro |ao )|fal(?:a|e|ar) com (?=(?:o |a )?[a-z]))\s*/.exec(b)
  const oi = /^(?:mand|envi)\w* (?:um |uma |meus? )?(oi|abraco|parabens|bom dia|boa tarde|boa noite|obrigad[oa]|agradecimento)\b(?= (?:para|pra|pro|ao))/.exec(b)
  // "quero falar com quem me mandou o ofício"
  const qm = /\b(?:fal|convers)\w* com quem (?:foi que )?(?:me )?(?:mandou|passou|pediu|enviou|criou) (?:o |a |os |as )?(.+?)[.!]?$/.exec(b), im = qm ? peloAssunto(c.vida.itens.filter((i) => !fechado(i)), qm[1], (i) => i.titulo) : []
  if (im.length === 1 && im[0].criador === c.vida.eu.id) return diz(`Foi você quem mandou "${im[0].titulo}".`, [im[0].id])
  if (im.length === 1) return { j: acao('mensagem', { pessoas: [im[0].criador], resposta: `Quem mandou foi ${primeiro(im[0].criador_nome)}. Escreva a mensagem e confirme:` }) }
  if (oi) { const q = lerPessoas(t.slice(oi[0].length), gente(c)).achadas; return q.length === 1 ? { j: acao('mensagem', { pessoas: [q[0].m.id], descricao: maiuscula(oi[1] === 'agradecimento' ? 'obrigado' : oi[1] === 'abraco' ? 'um abraço' : t.slice(oi[0].length - oi[1].length, oi[0].length)), resposta: 'Confira a mensagem:' }) } : null }
  if (!m || (/^falar com/.test(b) && lerData(t, c.agora ?? Date.now()).temDia)) return null
  if (!t.slice(m[0].length).trim() && /mensagem|recado|msg|zap/.test(m[0])) return diz('Para quem, e o que eu digo?', [], '', { texto: 'manda mensagem para' })
  if (/^avis\w* (?:a )?(?:todo mundo|todos|tod[oa]s? (?:o |a |os |as )?(?:equipe|time|secretaria|servidores))\b/.test(b)) return diz('Para todos de uma vez, use os Avisos, no menu do alto. ' + explicar('avisos', c.vida.eu.tipo))
  const [quem, dito0] = recado(t.slice(m[0].length), QUE), dito = dito0, p = lerPessoas(quem, gente(c))
  if (p.duvida) return qualPessoa(p.duvida, t)
  // "avisa o Carlos e o Marcos que amanhã é ponto facultativo": a mensagem vai para uma pessoa por vez
  if (p.achadas.length > 1 && dito && !palavras(semTrechos(quem, p.achadas.map((x) => x.trecho))).length) return { j: acao('mensagem', { pessoas: [p.achadas[0].m.id], descricao: dito, resposta: `Mando para uma pessoa por vez. Esta é para ${primeiro(p.achadas[0].m.nome)}. Depois me peça ${p.achadas.length > 2 ? 'as outras' : `a de ${primeiro(p.achadas[1].m.nome)}`}.` }) }
  // "avisa a Ana da reunião": o recado não ficou claro
  if (p.achadas.length !== 1 || palavras(semTrechos(quem, p.achadas.map((x) => x.trecho))).length) return null
  return { j: acao('mensagem', { pessoas: [p.achadas[0].m.id], descricao: dito, resposta: dito ? 'Confira a mensagem:' : 'Escreva a mensagem e confirme:' }) }
}

function daReuniao(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  if (!/\breuniao\b|\bconvocacao\b/.test(b)) return null
  const v = ([[/^(?:aceit(?:a|e|ar|o)|confirm(?:a|e|ar|o)|vou (?:a|na|para a))\b/, 'reuniao_aceitar'], [/^(?:recus(?:a|e|ar|o)|nao (?:aceito|vou poder ir|vou poder|vou|posso ir|posso|poderei ir|poderei))\b/, 'reuniao_recusar'], [/^(?:cancel(?:a|e|ar)|desmarc(?:a|ar)|desmarque|apag(?:a|ar)|exclu(?:i|ir))\b/, 'reuniao_cancelar'], [/^(?:mud(?:a|e|ar)|remarc(?:a|ar)|remarque|adi(?:a|e|ar)|transfer(?:e|ir)|pass(?:a|e|ar)|antecip(?:a|e|ar))\b/, 'reuniao_mudar'], [/^(?:convid(?:a|e|ar)|cham(?:a|e|ar)|inclu(?:i|a|ir)) (?!.*\breuniao com\b)/, 'reuniao_convidar']] as [RegExp, string][]).find(([re]) => re.test(b))
  if (!v) return null
  let resto = t.slice(v[0].exec(b)![0].length), prazo = 0, desloca = 0, pessoas: string[] = [], local = '', descricao = ''
  if (v[1] === 'reuniao_recusar') [resto, descricao] = recado(resto, MOTIVO)
  if (v[1] === 'reuniao_mudar') {
    // "muda a reunião da merenda para sexta às 10h": o dia novo vem depois do "para"
    const br = base(resto), des = /\s*\b(?:em|por|mais)?\s*(?:mais )?\b(uma?|meia|\d{1,3}) (hora|minuto|dia|semana)s?\s*$/.exec(br)
    if (des) { desloca = (/^antecip/.test(b) ? -1 : 1) * (des[1] === 'meia' ? .5 : /^um/.test(des[1]) ? 1 : Number(des[1])) * { hora: 3600e3, minuto: 60e3, dia: 864e5, semana: 7 * 864e5 }[des[2] as 'hora']; resto = resto.slice(0, des.index) }
    const k = des ? -1 : Math.max(br.lastIndexOf(' para '), br.lastIndexOf(' pra '), br.lastIndexOf(' pro ')); if (k < 0 && !des && !c.sozinho) return null
    if (k >= 0) {
    const d = lerData(resto.slice(k), agora, 9); if (d.confuso) return null
    const sobra = semTrechos(resto.slice(k), d.trechos).replace(/^(?:para|pra|pro)\s*/i, '')
    if (palavras(sobra).length) { if (d.temDia || d.temHora) return null; local = maiuscula(arruma(sobra.replace(/^(?:a|o)\s+/, ''))) }
    resto = resto.slice(0, k); prazo = d.quando
    if (d.temHora && !d.temDia) prazo = -1
    else if (d.temDia && !d.temHora) prazo = -(d.dia! + 2)
    }
  }
  if (v[1] === 'reuniao_convidar') { const p = lerPessoas(resto, gente(c)); if (!p.achadas.length || p.duvida) return null; pessoas = p.achadas.map((x) => x.m.id); resto = semTrechos(resto, p.achadas.map((x) => x.trecho)) }
  const uid = c.vida.eu.id, minhas = minhasReunioes(c.vida.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.quando > agora - 2 * 3600e3 && (v[1] === 'reuniao_aceitar' || v[1] === 'reuniao_recusar' ? r.participantes?.[uid] : r.criador === uid || c.vida.eu.adm || c.vida.eu.dono)).sort((x, y) => x.quando - y.quando)
  if (!minhas.length) return diz(v[1] === 'reuniao_aceitar' || v[1] === 'reuniao_recusar' ? 'Você não tem convite de reunião pela frente.' : 'Você não tem reunião sua pela frente. Só quem chamou pode mudar.')
  let l = reunioesDitas(resto, minhas, agora, c)
  if (v[1] === 'reuniao_aceitar' && l.length > 1) { const e = l.filter((r) => r.participantes?.[uid]?.status === 'convidado'); if (e.length) l = e }
  // a reunião existe, mas quem marcou foi outra pessoa (rodada de 29/12)
  const deOutro = !l.length && palavras(resto).length && !/^reuniao_(?:aceitar|recusar|convidar)$/.test(v[1]) ? reunioesDitas(resto, minhasReunioes(c.vida.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.quando > agora && r.criador !== uid), agora, c) : []
  if (deOutro.length === 1) return diz(`"${deOutro[0].assunto}" foi marcada por ${primeiro(c.vida.membros.find((m) => m.id === deOutro[0].criador)?.nome ?? 'outra pessoa')}, e só quem marcou pode mexer nela. Se você não vai, diga "recuso a reunião" e o motivo.`, [deOutro[0].id])
  if (!l.length) return c.sozinho ? diz('Não achei essa reunião. As suas são estas. Diga o assunto:', minhas.slice(0, 6).map((r) => r.id), '', v[1] === 'reuniao_mudar' ? undefined : { texto: '', acao: acao(v[1], { pessoas, local, descricao }), candidatos: minhas.slice(0, 6).map((r) => r.id) }) : null
  // só a hora, ou só o dia: o resto continua como estava
  const final = (r: Reuniao): number => { if (desloca) return r.quando + desloca; if (prazo >= 0) return prazo; const h = new Date(r.quando - 3 * 3600e3), min = h.getUTCHours() * 60 + h.getUTCMinutes(); if (prazo === -1) { const d = new Date(lerData(t, agora).quando - 3 * 3600e3); return diaDe(r.quando) * 864e5 + 3 * 3600e3 + (d.getUTCHours() * 60 + d.getUTCMinutes()) * 60e3 } return (-prazo - 2) * 864e5 + 3 * 3600e3 + min * 60e3 }
  const a = acao(v[1], { pessoas, local, descricao })
  if (l.length === 1) return { j: { ...a, prazo: v[1] === 'reuniao_mudar' ? final(l[0]) : 0, itens: [l[0].id] } }
  return v[1] === 'reuniao_mudar' && (prazo < 0 || desloca) ? null : diz('Qual reunião? Diga o assunto.', l.slice(0, 6).map((r) => r.id), '', { texto: '', acao: { ...a, prazo: Math.max(0, prazo) }, candidatos: l.slice(0, 6).map((r) => r.id) })
}
/** As reuniões de que se fala: pelo dia, pela pessoa ou pelo assunto. Nada dito = todas. */
function reunioesDitas(dito: string, l: Reuniao[], agora: number, c: Contexto): Reuniao[] {
  const d = lerData(dito, agora, 23, true), sem = semTrechos(dito, d.trechos); let r = l
  if (d.dia !== undefined) r = r.filter((x) => diaDe(x.quando) === d.dia)
  const ps = palavras(sem); if (!ps.length) return r
  const porAssunto = peloAssunto(r, sem, (x) => x.assunto); if (porAssunto.length) return porAssunto
  const p = lerPessoas(sem, gente(c)); if (!p.achadas.length || palavras(semTrechos(sem, p.achadas.map((x) => x.trecho))).length) return []
  return r.filter((x) => p.achadas.every((q) => x.criador === q.m.id || x.participantes?.[q.m.id]))
}

function doLembrete(t: string, b: string, c: Contexto): Entendido | null {
  const m = /^(conclu(?:i|a|ir)|marc(?:a|ar)|marque|ja fiz|fech(?:a|ar)|apag(?:a|ue|ar)|exclu(?:i|a|ir)|cancel(?:a|ar)|tir(?:a|e|ar))\s+(?:o |a |como feito )*(?:meu )?lembrete\b/.exec(b); if (!m) return null
  const l = c.vida.abertos.filter((x) => !x.resolvido_em), resto = t.slice(m[0].length).replace(/\bcomo feito\b/i, ''), a = /^(?:apag|exclu|cancel|tir)/.test(m[1]) ? 'lembrete_apagar' : 'lembrete_feito'
  const r = palavras(resto).length ? peloAssunto(l, resto, (x) => x.titulo) : l
  if (!l.length) return diz('Você não tem lembrete aberto.')
  return r.length === 1 ? { j: acao(a, { itens: [r[0].id] }) } : diz(`Qual lembrete?\n${(r.length ? r : l).slice(0, 5).map((x) => x.titulo).join('\n')}\nDiga de novo com o nome dele.`)
}

function doPrazo(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  const m = /^(?:(?:mud|alter|prorrog|estend|aument|troc|adi|ped|pec|preciso d|quero|d|coloc|poe|bot)\w*\s+)(?:o |um |de )?(?:mais |novo )?(?:prazo|tempo)\b|^(?:prorrog|adi|remarc|remarqu)(?:a|ar|ue|e)\b|^mais (?:prazo|tempo)\b|^(?:da|de|dar|pede|pedir|peca)\s+mais\s+(?=\d+ (?:dias|semanas)|uma? |dois |duas |tres |quatro |cinco |seis |sete |oito |dez |quinze )|^(?:antecip|adiant)\w*\s+(?=.*\b(?:dias?|semanas?)\b)/.exec(b); if (!m || /\breuniao\b/.test(b)) return null
  let [ped, motivo] = recado(t.slice(m[0].length), MOTIVO); const vi = !motivo && /^([^,]{3,}),\s*((?!(?:para|pra|ate|dia|amanha|hoje|mais|por)\b)[a-z].{8,})$/.exec(base(ped)); if (vi) { motivo = maiuscula(arruma(ped.slice(ped.length - vi[2].length))); ped = ped.slice(0, vi[1].length) }
  const n = /\b(?:mais |em |por |de )?(\d{1,2}|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze) (dias?|semanas?)\b/.exec(base(ped))
  const a = acao('prazo', { descricao: motivo })
  if (n) { // "mais 5 dias" conta do prazo que o cartão tem hoje
    const q = ({ um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, dez: 10, quinze: 15 } as Record<string, number>)[n[1]] ?? Number(n[1]), r = comAlvo(a, ped.slice(0, n.index) + ' ' + ped.slice(n.index + n[0].length), c, 'Confira o novo prazo:', 'Não há comando aberto para mudar o prazo.')
    if (!r || r.j.formato !== 'acao' || r.j.itens.length !== 1) return r && r.pendente ? null : r
    const i = c.vida.itens.find((x) => x.id === (r.j as AcaoTimi).itens[0])!
    const antes = /^(?:antecip|adiant)/.test(b), dias = q * (n[2].startsWith('s') ? 7 : 1) * 864e5
    if (antes) return { j: i.prazo - dias > agora ? { ...r.j, prazo: i.prazo - dias } : { ...r.j, resposta: 'Assim o prazo já teria passado. Escolha o novo prazo:' } }
    return { j: { ...r.j, prazo: (/\bde \d|^de /.test(n[0]) ? agora : Math.max(i.prazo, agora)) + dias } }
  }
  const d = lerData(ped, agora); if (d.confuso) return null
  return comAlvo({ ...a, prazo: d.quando }, semTrechos(ped, d.trechos), c, 'Confira o novo prazo:', 'Não há comando aberto para mudar o prazo.')
}

function passarOuApoio(t: string, b: string, c: Contexto): Entendido | null {
  const tr = /^(?:troc|mud)\w* (?:o |a )?responsavel (?:do|da|de) (.+?) (?:pel[oa]|para (?:o |a )?|pra |pro |por) ?(.+)$/.exec(b)
  if (tr) { const k = b.indexOf(tr[1]), q = lerPessoas(', ' + tr[2], gente(c)).achadas; return q.length === 1 ? comAlvo(acao('passar', { pessoas: [q[0].m.id] }), t.slice(k, k + tr[1].length), c, 'Confira para quem vai:', 'Não há comando aberto com você.') : null }
  // "chama a Rita para ajudar no telhado", "inclui a Rita no mutirão"
  const aj = /^(?:cham|adicion|inclu|coloc|poe|bot)\w* /.exec(b)
  if (aj) { const q = lerPessoas(t.slice(aj[0].length), gente(c)).achadas.filter((x, k) => x.trecho[0] === 0 || k > 0), no = /\b(?:n[oa]s?|em)\b/.exec(b.slice(aj[0].length)); return q.length && no ? comAlvo(acao('apoio', { pessoas: q.map((x) => x.m.id) }), t.slice(aj[0].length + no.index), c, 'Confira o pedido de apoio:', 'Não há comando aberto com você.') : null }
  // "passa para o Carlos: limpar o canal" é pedido novo
  if (/^passa\w* (?:para |pra |pro |ao )[^:]{2,40}:/.test(b)) return null
  const ap = /^(?:ped(?:e|ir)|peca|cham(?:a|e|ar)|quero)\s+(?:um )?(?:apoio|ajuda)\b/.exec(b), pa = /^(?:repass(?:a|e|ar)|pass(?:a|e|ar)|transfer(?:e|ir)|transfira)\b/.exec(b), m = ap ?? pa; if (!m) return null
  if (pa && /^\w+ (?:isso |esse |essa |ele |ela )?(?:para|pra|pro) (?:outr[oa](?: pessoa| colega)?|alguem)[.!]?$/.test(b)) return diz('Passar qual comando, e para quem?', [], '', { texto: 'passa' })
  const [ped, motivo] = recado(t.slice(m[0].length), MOTIVO), p = lerPessoas(ped, gente(c)); if (p.duvida) return qualPessoa(p.duvida, t)
  if (pa && /^passa\w* (?:para|pra|pro|ao)\b/.test(b) && lerData(ped, c.agora ?? Date.now()).temDia) return null
  const q = p.achadas.filter((x) => (ap ? true : ['para', 'pra', 'pro', 'ao'].includes(x.antes))); if (!q.length) return !ped.trim() || !acharAlvos(ped, c.vida.itens.filter((i) => !fechado(i)), c).length ? null : diz(ap ? 'Pedir apoio a quem?' : 'Passar para quem?', [], '', { texto: t })
  return comAlvo(acao(ap ? 'apoio' : 'passar', { pessoas: q.map((x) => x.m.id), descricao: motivo }), semTrechos(ped, q.map((x) => x.trecho)).replace(/\b(?:para|pra|pro|ao)\b/gi, ' '), c, ap ? 'Confira o pedido de apoio:' : 'Confira para quem vai:', 'Não há comando aberto com você.')
}

/* ------------------------------------------------------------------ Criar */
const INTRO = /^(?:(?:(?:de )?(?:um|uma) )(?=(?:nov[oa] )?(?:comando|tarefa|demanda|monitoramento|obra|ordem))|(?:cri(?:a|e|ar)|faz|faca|fazer|mand(?:a|e|ar)|envi(?:a|e|ar)|pass(?:a|e|ar)|ger(?:a|e|ar)|abr(?:e|a|ir)|mont(?:a|e|ar)|registr(?:a|e|ar))\s+(?:um |uma |o |a )?|nov[oa] |^)(?:nov[oa] )?(comando|tarefa|demanda|ordem de servico|monitoramento de obra|monitoramento|obra|lembrete)\b(?: nov[oa])?\s*[:,]?\s*(?:urgente\s*)?/
const PEDE = /^(?:passa (?=para |pra |pro |ao )|pec?(?:a|o)|pede|pedir|mand(?:a|e|ar)|solicit(?:a|e|ar)|determin(?:a|e|ar)|orden(?:a|e|ar)|orient(?:a|e|ar)|diz|diga|fal(?:a|e))\b\s*/
const INFINITIVO = /^(?:[a-z]{2,}(?:ar|er|ir)|ver|ir|dar|ler|por|repor|propor|compor|dispor|expor)$/
const CONJ: Record<string, string> = { esteja: 'estar', estejam: 'estar', compareca: 'comparecer', comparecam: 'comparecer', faca: 'fazer', facam: 'fazer', resolva: 'resolver', resolvam: 'resolver', veja: 'ver', vejam: 'ver', va: 'ir', traga: 'trazer', tragam: 'trazer', mande: 'mandar', envie: 'enviar', envia: 'enviar', prepare: 'preparar', prepara: 'preparar', levante: 'levantar', levanta: 'levantar', verifique: 'verificar', verifica: 'verificar', organize: 'organizar', organiza: 'organizar', apresente: 'apresentar', apresenta: 'apresentar', visite: 'visitar', visita: 'visitar', confira: 'conferir', confere: 'conferir', limpe: 'limpar', limpa: 'limpar', compre: 'comprar', compra: 'comprar', responda: 'responder', responde: 'responder', entregue: 'entregar', entrega: 'entregar', atualize: 'atualizar', atualiza: 'atualizar', providencie: 'providenciar', providencia: 'providenciar', ligue: 'ligar', liga: 'ligar', faz: 'fazer', resolve: 'resolver', conserte: 'consertar', conserta: 'consertar', monte: 'montar', monta: 'montar', elabore: 'elaborar', elabora: 'elaborar', acompanhe: 'acompanhar', acompanha: 'acompanhar', fale: 'falar', cuide: 'cuidar', cuida: 'cuidar' }
const ORDEM = new Set('faca facam resolva resolvam veja vejam traga tragam mande envie prepare levante verifique organize apresente visite confira limpe compre responda entregue atualize providencie ligue conserte monte elabore acompanhe cuide'.split(' '))
/** Arruma o assunto: sem a sobra das palavras que ligavam a data e a pessoa, com o verbo no começo. */
function assunto(t: string): string {
  let x = arruma(arruma(t).replace(/^(?:para|pra|pro|ao|com|e|responsável)\s*[,:]\s*/i, ''))
  for (let k = 0; k < 4; k++) x = arruma(x.replace(/^(?:que|para que|pra que|para|pra|pro|de|do|da|com|e|a fim de|sobre|(?:você |vc |voce )?(?:pode|poderia|consegue)|precisa(?: de)?|tem (?:que|de)|deve|vai|ele|ela|é para|é pra|me)\s+/i, '').replace(/\s+(?:para|pra|pro|até|ate|com|e|de|do|da|no|na|em|a|o|que|às|as|é|prazo|para o|para a)$/i, ''))
  x = x.replace(/[\s?]+$/, '')
  const [p, ...r] = x.split(' '), v = CONJ[base(p ?? '')]
  return maiuscula([v ?? (/(?:ar|er|ir)em$/.test(base(p ?? '')) ? p.slice(0, -2) : p), ...r].join(' '))
}
const montado = (f: ComandoMontado['formato'], x: Partial<ComandoMontado>): ComandoMontado => ({ transcricao: '', formato: f, pessoas: [], responsavel: '', titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', duvida: '', ...x, ...(x.titulo ? { titulo: x.titulo.replace(/[\s,;:]+[\s.,;:]*$/, '').replace(/(?<=\p{Ll}{3})\.$/u, '') } : {}) })
/** Título curto; o que passa disso vai inteiro no pedido. */
function tituloEPedido(x0: string): [string, string] {
  // "Rita e Ana vão montar": o assunto é montar
  const x = /^ir \p{L}+[aei]r\s/iu.test(x0) ? maiuscula(x0.slice(3)) : x0
  const f = x.split(/(?<=[.;!?])\s+|\n/)[0].replace(/[.;!]$/, '')
  if (f === x.replace(/[.;!]$/, '') && x.length <= 90) return [f, '']
  if (f.length <= 90) return [f, x]
  return [arruma(f.slice(0, 90).replace(/\s\S*$/, '').replace(/\s(?:de|do|da|dos|das|e|com|para|o|a|no|na|em)$/i, '')), x]
}
const PELO_FORMULARIO = 'Para criar, use o formulário. Ele está aqui embaixo.'

function criar(t: string, b: string, c: Contexto, texto0: string): Entendido | null {
  const agora = c.agora ?? Date.now()
  if (/\?\s*$/.test(t) && !/^[a-z ]{3,30},? (?:voce |vc )?(?:pode|poderia|consegue) /.test(b) && !/^(?:cri|marc|agend|mand|ped)/.test(b)) return null
  return criarAnotacao(t, b, c, agora) ?? criarLembrete(t, b, c, agora) ?? criarReuniao(t, b, c, agora) ?? criarComando(t, b, c, agora, texto0)
}

/*
 * Minhas anotações (dono 27/12 22h20): "anota que...", "guarda para mim...", "minhas anotações: ..." vira anotação, que é só para guardar.
 * "Me lembra de..." e "lembrete" continuam lembrete (tem dia). Qualquer perfil anota: é dela e só ela vê.
 */
export const ANOTAR = /^(?:anot(?:a|e|ar)|guard(?:a|e|ar)(?= (?:isso |isto |aqui |ai )?(?:(?:para|pra) mim|nas? (?:minhas? )?anotac|que\b|:)))(?: (?:ai|aqui|isso|isto))?(?: (?:para|pra) mim)?(?: (?:nas?|em) (?:minhas? )?anotac(?:ao|oes))?(?: (?:que|de|isso|isto))?\b\s*[:,]?\s*|^(?:(?:cri|faz|faca|coloc|poe|bot)\w*\s+(?:uma )?(?:nova )?anotacao|(?:minhas? |nova )?anotac(?:ao|oes)\s*[:,-])(?: (?:que|de|com))?\s*[:,]?\s*/
function criarAnotacao(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  const m = ANOTAR.exec(b); if (!m) return null
  const resto = t.slice(m[0].length), br = base(resto)
  // dito com todas as letras ("minhas anotações:", "nas minhas anotações", "guarda para mim"): é anotação, mesmo com data no texto
  const certeza = /anotac|^guard/.test(m[0])
  if (!certeza) {
    // "anota um comando: ...", "anota uma tarefa", "anota na agenda": é o outro pedido, como sempre foi
    if (/^(?:(?:um|uma|o|a|outr[oa]|nov[oa]) )*(?:comando|tarefa|demanda|lembrete|reuniao|pedido|ordem)\b|^(?:na|no|em) (?:agenda|calendario)\b/.test(br)) return null
    // "anota aí, Ana tem que renovar o contrato": é para a Ana, vira comando
    const p = lerPessoas(resto, gente(c)); if (p.achadas.some((x) => x.trecho[0] <= 1)) return null
    // "anota pra mim comprar remédio hoje": tem dia para lembrar, então é lembrete; "anota que..." é só para guardar
    if (!/(?:^| )que\s*$/.test(m[0].trim() + ' ') && lerData(resto, agora, 9).temDia) return null
  }
  return montaAnotacao(resto)
}
function montaAnotacao(texto: string): Entendido {
  const x = arruma(texto)
  if (palavras(base(x)).length === 0 && x.length < 3) return diz('Anotar o quê? Me diga e eu guardo nas suas anotações.', [], '', { texto: 'anota que' })
  return { j: montado('anotacao', { titulo: tituloEPedido(maiuscula(x))[0], descricao: maiuscula(x) }) }
}
const DA_ANOTACAO: Record<'apagar' | 'mudar' | 'fixar' | 'lembrete' | 'comando' | 'mandar' | 'desistiu' | 'abrir', string> = {
  apagar: 'Quem apaga é você: em Minhas anotações, toque na anotação e em Apagar. Pede a senha de 6 dígitos.',
  mudar: 'Em Minhas anotações, toque na anotação e em Mudar.', fixar: 'Em Minhas anotações, toque na anotação e em Fixar, ou em Tirar do topo.',
  lembrete: 'Em Minhas anotações, toque na anotação e em Virar lembrete.', comando: 'Me diga o pedido e para quem, e eu monto o comando. A anotação continua guardada.',
  mandar: 'Suas anotações só você vê. Para passar a alguém, me diga o pedido e para quem.', desistiu: 'Tudo bem, não anotei nada.', abrir: 'Aqui estão as suas anotações.' }
/** Guardar, ler de volta ou mexer nas anotações, com as palavras de cada um (src/lib/agente/anotar.ts). */
function dasAnotacoes(dito: string, c: Contexto): Entendido | null {
  const texto = textoParaAnotar(dito); if (texto !== null) return montaAnotacao(texto)
  const q = sobreAnotacoes(dito); if (!q) return null
  return q === 'ler' ? listaAnotacoes(base(dito), c, c.agora ?? Date.now()) : diz(DA_ANOTACAO[q], [], q === 'desistiu' || q === 'comando' || q === 'mandar' ? '' : 'anotacoes')
}

function criarLembrete(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  const m = /^(?:me lembr(?:a|e|ar)(?: de| que| d[oa]| para| pra)?|lembr(?:a|e)[- ]me(?: de| que| d[oa])?|(?:nao )?(?:me )?(?:deix(?:a|e) )?(?:eu )?(?:me )?esquec(?:er|a) d[eoa]|nao esquec(?:er|a) d[eoa]|anot(?:a|e|ar)(?: ai| para mim| pra mim)?(?: que| de)?|(?:(?:cri|coloc|faz|faca|poe|bot|marc)\w*\s+)?(?:um |uma )?(?:novo )?lembrete(?: para mim| pra mim)?(?: de| para| pra| que)?)\b\s*[:,]?\s*/.exec(b); if (!m) return null
  if (!c.cria) return diz(PELO_FORMULARIO, [], 'formulario')
  const resto = t.slice(m[0].length), d = lerData(resto, agora, 9), u = lerUrgencia(resto); if (d.confuso) return c.sozinho ? diz('O lembrete é de um dia só. Diga o que lembrar e em que dia.', [], '', { texto: 'me lembra de' }) : null
  // o lembrete guarda só o dia: a hora dita fica no texto para não se perder
  const hora = d.temHora && d.quando ? quando(d.quando).split(' ').pop() : '', x = assunto(semTrechos(resto, [...d.trechos, ...u.trechos]))
  if (palavras(x).length === 0 && x.length < 3) return diz(d.temDia ? 'Lembrar de quê?' : 'Lembrar de quê, e em que dia?', [], '', { texto: d.temDia || d.temHora ? `me lembra ${arruma(resto)}` : 'me lembra de' })
  const [titulo, descricao] = tituloEPedido(hora ? `${x}, às ${hora}` : x)
  return { j: montado('lembrete', { titulo, descricao, prazo: d.quando || agora, prioridade: u.nivel === 'media' ? 'alta' : u.nivel }) }
}

function criarReuniao(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  const m = /^(?:(?:marc(?:a|ar)|marque|agend(?:a|e|ar)|convoc(?:a|ar)|convoque|cri(?:a|e|ar)|faz|faca|fazer|cham(?:a|e|ar)|nova|abr(?:e|ir))\s+(?:.{0,40}?\b)?(?:uma |a |nova )*)?(reuniao|encontro|videochamada|videoconferencia)\b/.exec(b) ?? /^(?:uma |a |outra )?(reuniao|encontro)(?= (?:com|sobre)\b)/.exec(b) ?? /^(?:marc(?:a|ar)|marque|agend(?:a|e|ar)|falar(?= com ))\s+(?:(?:uma )?(conversa)\b|(?=(?:com|para|pra)\s))/.exec(b); if (!m) return null
  // "reunião com a Ana amanhã" é pedido; "reunião de amanhã" sozinho é pergunta
  if (m.index === 0 && /^(?:reuniao|encontro)/.test(m[0]) && !/^\w+ (?:com|sobre|para|pra|dia|amanha|hoje|as)\b/.test(b)) return null
  if (!c.cria) return diz('Para marcar, toque em + Nova reunião.', [], 'reunioes')
  const d = lerData(t, agora, 9), u = lerUrgencia(t), ps = lerPessoas(t, gente(c), d.trechos); if (d.confuso) return null
  // "na secretaria" é o lugar, não quem é da Secretaria de Educação
  ps.achadas = ps.achadas.filter((p) => !(/^(?:na|no|em)$/.test(p.antes) && /^(?:secretaria|gabinete|escola|prefeitura|palacio|posto|unidade|hospital|sala)\b/.test(b.slice(p.trecho[0]))))
  // "com todo mundo": todos da equipe, para a pessoa conferir e tirar quem quiser
  const tm = /\b(?:com (?:todo mundo|todos|(?:toda )?a equipe(?: toda| inteira)?|o time(?: todo)?)|(?:de|da) equipe)\b/.exec(b)
  if (tm && !ps.achadas.length) { const l = c.vida.membros.filter((x) => x.ativo && x.id !== c.vida.eu.id); if (l.length && l.length <= 30) ps.achadas.push(...l.map((x) => ({ m: x as Gente, trecho: [tm.index, tm.index + tm[0].length] as Trecho, antes: 'com' }))) }
  if (ps.duvida) return qualPessoa(ps.duvida, t)
  const link = /https:\/\/\S+/.exec(t), tr: Trecho[] = [...d.trechos, ...u.trechos, ...ps.achadas.map((p) => p.trecho)]
  if (link) tr.push([link.index, link.index + link[0].length])
  // o lugar: "na sala 2", "no gabinete", "no auditório da SEMED"
  const lo = /\b(?:na|no|em|pelo|pela)\s+((?:sala|gabinete|auditorio|escola|secretaria|prefeitura|palacio|posto|unidade|hospital|meet|zoom|teams|google meet)\b(?:\s+(?:de|do|da|dos|das)?\s*(?!(?:sobre|com|para|pra|as|amanha|hoje|dia|segunda|terca|quarta|quinta|sexta)\b)[a-z0-9]+){0,3})/.exec(b.replace(/./g, (x, k) => (tr.some(([a, z]) => k >= a && k < z) ? '\u0001' : x)))
  let local = ''; if (lo) { local = maiuscula(arruma(t.slice(lo.index + lo[0].length - lo[1].length, lo.index + lo[0].length))); tr.push([lo.index, lo.index + lo[0].length]) }
  let resto = t.split('').map((x, k) => (tr.some(([a, z]) => k >= a && k < z) ? '\u0001' : x)).join('').slice(m[0].length)
  // assunto: depois de "sobre", "para tratar de", "assunto"
  const so = /\b(?:sobre|para (?:tratar|falar|discutir|conversar|ver|alinhar|resolver)(?: d[eoa]s?| sobre)?|pra (?:tratar|falar|discutir|conversar|ver|alinhar|resolver)(?: d[eoa]s?| sobre)?|(?:com o )?assunto(?: e)?:?|pauta:?|a respeito d[eoa]s?)\s+/.exec(base(resto))
  let titulo = ''
  if (so) { titulo = assunto(resto.slice(so.index + so[0].length).replace(/\u0001+/g, ' ').replace(/\s+(?:com|e)\s*(?:[,.]|$)/i, '')); resto = resto.slice(0, so.index) } else {
    const de = /^\s*d[eoa]s?\s+([a-z].*?)(?=\u0001|\bcom\b|$)/.exec(base(resto)); if (de) { titulo = assunto(resto.slice(0, de[0].length)); resto = resto.slice(de[0].length) }
  }
  // sobrou palavra que não sei o que é (um nome que não está na lista, por exemplo): é com o Muse
  const sobra = palavras(resto.replace(/\u0001+/g, ' ')).filter((w) => !['online', 'link', 'geral', 'equipe', 'marcar', 'rapida', 'participantes'].includes(w)), comAlguem = !ps.achadas.length && /\bcom\s+(?:[oa]s? )?[a-z]/.test(base(resto).replace(/\u0001+/g, ' '))
  // sozinho (sem a IA da Meta), não joga o pedido fora: monta com o que entendeu e diz quem não achou
  if ((sobra.length || comAlguem) && !c.sozinho) return null
  const bl = base(resto), ehNome = (w: string) => c.respondendo || /^\p{Lu}/u.test(w) || new RegExp(`\\b(?:com|e) (?:[oa]s? |seu |dona )?${base(w)}\\b`).test(bl), usadas = new Set<string>()
  const nomes = !sobra.length && !comAlguem ? [] : resto.split(/[\u0001,]+|\s(?:e|mais)\s|\bcom\b/i).map((g) => (g.match(/\p{L}+/gu) ?? []).filter((w) => { const s = (sobra.includes(base(w)) || (/^\p{Lu}/u.test(w) && w.length === 2)) && ehNome(w); if (s) usadas.add(base(w)); return s }).map(maiuscula).join(' ')).filter(Boolean)
  if (sobra.some((w) => !usadas.has(w))) return null
  const pessoas = ps.achadas.map((p) => p.m.id), semDia = !d.temDia || d.vaga || !d.quando, alguem = pessoas.length + nomes.length > 0
  if (semDia || !alguem) return diz(semDia && !alguem ? 'Para que dia e hora, e com quem?' : semDia ? 'Para que dia e hora?' : 'Quem vai participar?', [], '', { texto: t, gente: !semDia })
  return { j: montado('reuniao', { titulo: maiuscula(titulo.replace(/^(?:os|as|o|a)\s+/i, '')) || (tm ? 'Reunião da equipe' : `Reunião com ${lista([...ps.achadas.map((p) => primeiro(p.m.nome)), ...nomes])}`), pessoas, responsavel: pessoas[0] ?? '', duvida: nomes.length ? `Não achei ${lista(nomes)} na sua lista. Escolha quem participa.` : '', prazo: d.quando, local, link: link?.[0] ?? '', ...(!local && !link && /\b(?:online|videochamada|videoconferencia|por video|chamada de video)\b/.test(b) ? { modo: 'online' as const } : {}) }) }
}

function criarComando(t: string, b: string, c: Contexto, agora: number, texto0: string): Entendido | null {
  const intro = INTRO.exec(b), pede = intro ? null : PEDE.exec(b), quero = !intro && !pede ? /^(?:quero|preciso|necessito) que\s+/.exec(b) : null, mon = !intro ? /^(?:monitor(?:a|e|ar)|acompanh(?:a|e|ar))\s+/.exec(b) : null
  if (intro && intro[1] === 'lembrete') return null
  // dono 27/12: monitoramento e obra viraram meta; o Timi explica e não monta
  if (mon || intro?.[1] === 'obra' || intro?.[1].startsWith('monitoramento')) return diz(virouMeta(c.vida.eu))
  let corpo = t.slice((intro ?? pede ?? quero ?? mon)?.[0].length ?? 0), estranho = ''
  // "Nalva, comprar água": respondeu para quem é, e essa pessoa não está na lista
  if (c.respondendo) { const e = /^[\s,]*(?:(?:para|pra|pro)\s+(?:o |a )?)?(\p{Lu}\p{L}+)\s*,\s*/u.exec(corpo); if (e && !INFINITIVO.test(base(e[1])) && !lerPessoas(e[1], c.possiveis).achadas.length && !lerPessoas(e[1], c.possiveis).duvida) { estranho = e[1]; corpo = corpo.slice(e[0].length) } }
  const d = lerData(corpo, agora), u = lerUrgencia(corpo), nivel = lerUrgencia(t).nivel
  const ps = lerPessoas(corpo, c.possiveis, d.trechos), br = base(corpo)
  // quem recebe: no começo, ou depois de para/com. "o relatório da Ana" não manda para a Ana
  const comPara = ps.achadas.some((p) => p.trecho[0] === 0 || ['para', 'pra', 'pro', 'ao'].includes(p.antes))
  let naoAchei = false
  const recebe = ps.achadas.filter((p, k) => p.trecho[0] === 0 || /^\W*$/.test(corpo.slice(0, p.trecho[0])) || (Boolean(intro) && /[,:]\s*(?:[oa] )?$/.test(corpo.slice(0, p.trecho[0])) && /^\s*(?:,|$)/.test(corpo.slice(p.trecho[1]))) || ['para', 'pra', 'pro', 'ao', 'aos', 'responsavel'].includes(p.antes) || (p.antes === 'com' && (!comPara || Boolean(mon))) || (k > 0 && ['e', ',', 'mais'].includes(p.antes) && corpo.slice(ps.achadas[k - 1].trecho[1], p.trecho[0]).trim().length <= 8))
  // "um comando pra equipe toda preencher o ponto"
  const te = /\b(?:para|pra|com|a) (?:(?:toda )?a? ?(?:equipe|turma)(?: toda| inteira)?|todo mundo|todos(?: da equipe)?|o time(?: todo)?)\b/.exec(br); if (te && !recebe.length && intro) { const l = c.possiveis.filter((x) => c.vida.membros.some((m) => m.id === x.id && m.ativo)); if (l.length && l.length <= 30) recebe.push(...l.map((x) => ({ m: x, trecho: [te.index, te.index + te[0].length] as Trecho, antes: 'para' }))) }
  // "quero um relatório da Ana sobre vacinas": quem faz é a Ana
  const doc = !intro && !pede && base(t) !== base(texto0) && /^(?:um |uma |o |a )?(?:relatorio|levantamento|lista|planilha|resumo|balanco|parecer)\b.{0,20}?\bd[ao] /.test(b) && ps.achadas[0] && ['da', 'do'].includes(ps.achadas[0].antes) ? ps.achadas[0] : null
  if (doc) recebe.push({ ...doc, trecho: [doc.trecho[0] - (/\bd[ao]\s$/.exec(br.slice(0, doc.trecho[0]))?.[0].length ?? 0), doc.trecho[1]] })
  const forte = Boolean(intro || pede || quero || mon || doc)
  if (!forte) {
    // "Ana, levantar o estoque": pessoa no começo e um verbo depois
    if (!recebe.length || corpo.slice(0, recebe[0].trecho[0]).replace(/\W/g, '').replace(/^(?:para|pra)$/i, '')) return null
    const u0 = recebe.filter((p, k) => k === 0 || corpo.slice(recebe[k - 1].trecho[1], p.trecho[0]).trim().length <= 1 || /^\s*,?\s*e\s*$/.test(corpo.slice(recebe[k - 1].trecho[1], p.trecho[0]))).at(-1)!
    const depois = base(corpo.slice(u0.trecho[1])).replace(/^[\s,:.-]+/, '').replace(/^(?:e para |e pra |para |pra |me (?!lig|cham|procur|respond)|precisa |(?:voce |vc )?(?:pode |poderia |consegue )|tem que |deve |favor |por favor )+/, '').split(' ')[0]
    if (!INFINITIVO.test(depois) && depois !== 'preciso' && !(ORDEM.has(depois)) && !(CONJ[depois] && /^\s*[,:]/.test(corpo.slice(u0.trecho[1])))) return null
  }
  if (d.confuso && !c.sozinho) return null
  if (d.confuso && /\btod[oa]s?\b|mente\b|\bcada\b/.test(br) && c.cria) return diz('Ainda não crio comando que se repete sozinho. Diga o primeiro prazo e, quando precisar, mande de novo.', [], 'formulario')
  if (ps.duvida && (['', ',', 'para', 'pra', 'pro', 'ao', 'a', 'o', 'com', 'e'].includes(ps.duvida.antes))) return c.cria ? qualPessoa(ps.duvida, t) : diz(PELO_FORMULARIO, [], 'formulario')
  if (!recebe.length) {
    // falou de alguém que não achei ("para o Zé", "para a escola"): o Muse procura
    if ((pede || quero) && !c.sozinho) return null
    if (pede && !/\b(?:para|pra|pro|ao|que)\b/.test(br) || mon && !/\bcom\b/.test(br) && !d.temDia && !palavras(corpo).length) return null
    const para = /\b(?:para|pra|pro|ao|com)\s+(?:o |a |os |as |seu |dona )?([a-z]+)/.exec(base(semTrechos(corpo, d.trechos)))
    if (para && !INFINITIVO.test(para[1]) && (!mon || /^(?:com|pro|ao)/.test(para[0]))) { if (!c.sozinho) return null; naoAchei = true }
  }
  if (!c.cria) return diz(PELO_FORMULARIO, [], 'formulario')
  let x = assunto(semTrechos(corpo, [...(d.confuso ? [] : d.trechos), ...u.trechos, ...recebe.map((p) => p.trecho)]).replace(/^[\s,:]*preciso (?:que |d[eoa]s? )?/i, (x) => (/que /i.test(x) ? '' : 'entregar ')))
  // "quero que o Marcos conte as caixas": conte vira contar
  const sj = quero && /^([a-zà-ý]+?)(gu|qu|c)?e(m)?(?=\s)/i.exec(x); if (sj && !CONJ[base(x.split(' ')[0])] && !INFINITIVO.test(base(x.split(' ')[0]))) x = `${sj[1]}${({ gu: 'g', qu: 'c', c: 'ç' } as Record<string, string>)[sj[2]] ?? ''}ar${x.slice(sj[0].length)}`
  const pessoas = recebe.map((p) => p.m.id), nome = 'o comando'
  if (palavras(x).length === 0) return intro || pessoas.length ? diz(pessoas.length ? `O que ${lista(recebe.map((p) => primeiro(p.m.nome)))} ${pessoas.length > 1 ? 'precisam' : 'precisa'} fazer, e até quando?` : `Para quem é ${nome}, o que precisa ser feito e até quando?`, [], '', { texto: intro ? t : `manda ${t.replace(/^(?:manda|pede)\s+/i, '')}` }) : null
  // "solicita à Ana o relatório": o verbo que faltou
  const y = pessoas.length && /^(?:o|a|os|as|um|uma)\s/i.test(x) ? `Enviar ${x.charAt(0).toLowerCase()}${x.slice(1)}` : x
  const [titulo, descricao] = tituloEPedido(y)
  return { j: montado('simples', { titulo, descricao, pessoas, responsavel: pessoas.length === 1 ? pessoas[0] : '', prazo: d.confuso ? 0 : d.quando, nivel, local: '', duvida: pessoas.length ? '' : naoAchei || estranho ? `Não achei ${estranho || 'essa pessoa'} na sua lista. Escolha para quem vai.` : 'Escolha para quem vai.' }) }
}

/* ------------------------------------------------------------------ Consultar */
const ASSUNTO_CARTAO = /\b(?:comandos?|tarefas?|demandas?|cartao|cartoes|monitoramentos?|obras?|projetos?|atrasad[oa]s?|vencid[oa]s?|vence[m]?|vencendo|pendencias?|pendentes?|urgentes?|abert[oa]s?|em aberto|concluid[oa]s?|resolvid[oa]s?|fechad[oa]s?|sem ciencia)\b/
const PERGUNTA = /^(?:e |me )?(?:quant[oa]s?|quais|qual|que|quem|onde|quando|cade|como|tem|tenho|ha|existe|mostr[ae]|mostrar|list[ae]|listar|ver|vejo|diz|diga|fal[ae]|cont[ae]|o que|oque|sera que|estou|algum|alguma|meus|minhas|minha|meu|os|as|comandos?|tarefas?|demandas?|urgentes?|atrasad[oa]s?|proxima|lembretes|reunioes|cobrancas|ultim[oa]s?)\b/
/** Palavras da pergunta que não são o assunto procurado. */
const DA_PERGUNTA = /\b(?:quant[oa]s?|quais|qual|quem|onde|quando|cade|como|tenho|temos|existe|mostr\w*|list\w*|vejo|diz|diga|dizer|fal[ae]|cont[ae]|que|recebi|mandei|enviei|criei|mandaram|mandou|chegou|chegaram|comigo|mim|gente|equipe|time|secretaria|vence[mr]?|vencendo|vencid\w*|semana|mes|dias?|manha|amanha|hoje|ultim[oa]s?|concluid\w*|resolvid\w*|fechad\w*|feit[oa]s?|conclui|resolvi|entregues?|ciencia|viu|viram|deu|deram|pendencias?|acompanh\w*|monitor\w*|radar|prazo|perto|numero|total|estou|andam?|anda|vai|ficou|parad[oa]s?|cobrad[oa]s?|alguem|nao|proxim[oa]s?|agora|vermelho|dia|fazer|resolver|ainda|algo|foram|foi|fazendo|cuidando|devendo|atrasa|mais|concluiu|resolveu|fechou|terminou|fez|entregou|criou)\b/g

function consultar(t: string, b: string, c: Contexto): Entendido | null {
  const { vida: v } = c, agora = c.agora ?? Date.now(), uid = v.eu.id
  // dados públicos, relatório e análise têm tela própria: não é daqui
  if (/\b(?:dados? publicos?|dados d[aoe]|ibge|analise|relatorio|fundeb|emendas?|repasses?|populacao|dengue|arrecadacao)\b/.test(b)) return !/relatorio|analise/.test(b) && !peloAssunto(v.itens, t, (i) => i.titulo).length && PERGUNTA.test(b) ? { ...diz(chefia(c) ? 'Não achei esse dado. Me diga o nome dele de outro jeito, por exemplo: "casos de dengue".' : 'Os dados públicos são dos chefes e gabinetes.'), fraco: true } : /^(?:(?:gera|gerar|quero|faz|me da|ver|abre|mostra)\b.*)?\brelatorio\b/.test(b) && palavras(b).length <= 4 ? diz(ensinar('relatorio', v.eu.tipo)!) : null
  if (/^(?:me atualiz\w+|(?:me )?(?:da|faz|de|mostra) (?:um |o )?resumo|resumo|novidades|alguma novidade|tem novidade|como (?:estou|esta (?:o )?meu dia|ta (?:o )?meu dia|estao as coisas)|(?:o )?que (?:eu )?(?:tenho|tem|ha)(?: (?:para|pra|de))?(?: (?:hoje|agora|fazer|resolver|pendente|mim|novo|importante|urgente))*|o que (?:esta|ta|e) (?:pendente|urgente|esperando)(?: (?:hoje|comigo|por mim))?|minhas? pendencias?|minha agenda(?: de hoje)?|meu dia|o que (?:eu )?(?:preciso|devo|falta) (?:fazer|resolver)(?: hoje| agora)?)[\s?.!]*$/.test(b)) { if (!/atualiz|resumo|novidade|\bcomo\b/.test(b)) return meuHoje(c); const r = resumo(c); return diz(r.texto, r.itens) }
  if (/^(?:me )?(?:(?:da|faz|mostra) )?(?:um |o )?resumo da semana/.test(b)) return agendaDe(c, perguntaDaAgenda('minha agenda da semana', agora)!)
  const r = consultaPessoas(b, c) ?? consultaReunioes(t, b, c, agora) ?? consultaAvulsas(b, c, agora); if (r) return r
  return consultaCartoes(t, b, c, agora, uid)
}

/** O que está em aberto com a pessoa, de quem é chefe ou de todo mundo. O cargo vem da equipe ou, se é de outra secretaria, da assinatura. */
function oQueMandaram(c: Contexto, de: 'chefe' | 'topo' | 'todos'): Entendido {
  const uid = c.vida.eu.id, meus = c.vida.itens.filter((i) => !fechado(i) && papelNo(i, uid) === 'recebeu').sort(porPrazo), quem = de === 'topo' ? 'gabinete' : 'chefe'
  const l = de === 'todos' ? meus : meus.filter((i) => { const m = gente(c).find((x) => x.id === i.criador), alto = m ? ehGabinetePrefeito(m.tipo as Tipo) : /^(?:vice|prefeit|governador|gabinete d)/.test(base(i.criador_assinatura ?? '')); return alto || (de === 'chefe' && (m ? m.tipo === 'secretario' : /^secretari[oa]\b/.test(base(i.criador_assinatura ?? '')))) })
  if (l.length) return diz(`${de === 'todos' ? 'Mandaram para você' : de === 'topo' ? 'O gabinete mandou' : 'O chefe mandou'} ${n1(l.length, 'que está em aberto', 'que estão em aberto')}.`, l.map((i) => i.id))
  return diz(meus.length && de !== 'todos' ? `Nada do ${quem} em aberto com você. De outras pessoas, ${n1(meus.length, 'está em aberto', 'estão em aberto')}.` : 'Nada em aberto com você.', meus.map((i) => i.id))
}
/** Os projetos de meta em que a pessoa está. O nome da meta é a primeira linha do projeto (src/lib/plano.ts). */
function minhasMetas(c: Contexto): Entendido {
  const uid = c.vida.eu.id, l = c.vida.itens.filter((i) => !fechado(i) && i.plano && (i.responsavel === uid || /^(?:recebeu|acompanha)$/.test(papelNo(i, uid)))).sort(porPrazo), nomes = [...new Set(l.map((i) => /^Meta: (.+)$/m.exec(i.descricao ?? '')?.[1]).filter(Boolean))]
  return diz(l.length ? `Você está em ${n1(l.length, 'projeto', 'projetos')} de ${n1(new Set(l.map((i) => i.plano!.pid)).size, 'meta', 'metas')}.${nomes.length ? `\n${nomes.slice(0, 4).join('\n')}` : ''}` : 'Nenhum projeto de meta está com você.', l.map((i) => i.id))
}
/** "Quem ainda não respondeu o convite?": nas reuniões que a pessoa chamou, quem falta responder. */
function semResposta(c: Contexto): Entendido {
  const uid = c.vida.eu.id, agora = c.agora ?? Date.now(), l = c.vida.reunioes.filter((r) => r.criador === uid && r.status !== 'encerrada' && r.quando > agora - 2 * 3600e3).sort((x, y) => x.quando - y.quando)
  if (!l.length) return diz('Você não chamou nenhuma reunião pela frente.')
  const f = l.map((r) => ({ r, quem: Object.entries(r.participantes ?? {}).filter(([k, p]) => k !== uid && p.status === 'convidado').map(([, p]) => p.nome) })).filter((x) => x.quem.length)
  return diz(f.length ? f.map((x) => `${x.r.pauta || 'Reunião'}: ${lista(x.quem)}.`).join('\n') : 'Todos já responderam.', f.map((x) => x.r.id))
}
/** Os convites de reunião que a pessoa recebeu e ainda vão acontecer. */
function convites(c: Contexto): Entendido {
  const uid = c.vida.eu.id, agora = c.agora ?? Date.now(), l = minhasReunioes(c.vida.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.criador !== uid && r.quando > agora - 2 * 3600e3 && r.participantes?.[uid]).sort((x, y) => x.quando - y.quando), falta = l.filter((r) => r.participantes![uid].status === 'convidado').length
  return diz(l.length ? `${[...new Set(l.map((r) => r.criador_nome))].map((n) => `${n}: ${n1(l.filter((r) => r.criador_nome === n).length, 'reunião', 'reuniões')}`).join('\n')}${falta ? `\nFalta a sua resposta em ${falta}.` : ''}` : 'Nenhum convite de reunião pela frente.', l.map((r) => r.id))
}
/** O nome dito não é da equipe: procura em quem mandou os cartões e chamou as reuniões. */
function deQuemNaoAchei(nome: string, dito: string, c: Contexto): Entendido | null {
  const p = lerPessoas(dito, gente(c)), ps = palavras(nome); if (p.achadas.length || p.duvida || !ps.length || ps.length > 4) return null
  const uid = c.vida.eu.id, dele = (n?: string) => ps.every((w) => palavras(n ?? '').includes(w)), it = c.vida.itens.filter((i) => !fechado(i) && papelNo(i, uid) === 'recebeu' && (dele(i.criador_nome) || dele(i.criador_assinatura))).sort(porPrazo), re = minhasReunioes(c.vida.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.quando > (c.agora ?? Date.now()) && dele(r.criador_nome)), quem = ps.map(maiuscula).join(' ')
  return diz(it.length || re.length ? `${quem} mandou ${[it.length ? n1(it.length, 'comando em aberto', 'comandos em aberto') : '', re.length ? n1(re.length, 'reunião', 'reuniões') : ''].filter(Boolean).join(' e ')}.` : `Não achei nada em aberto de ${quem} com você. Se é outro nome, me diga o nome completo.`, [...it.map((i) => i.id), ...re.map((r) => r.id)])
}
/** Um dia, a semana ou o mês: o que a pessoa tem para fazer e as reuniões dela e, à parte, o que ela mandou e só acompanha (dono 28/12: "se ela deu o comando, isso não é pra ela fazer", "isso para você acompanhar"). */
function agendaDe(c: Contexto, { de, ate, nome }: PeriodoDaAgenda): Entendido {
  const { vida: v } = c, uid = v.eu.id, dentro = (n: number) => diaDe(n) >= de && diaDe(n) <= ate, prazos = v.itens.filter((i) => !fechado(i) && dentro(i.prazo)).sort(porPrazo), it = prazos.filter((i) => paraFazer(i, uid)), ac = prazos.filter((i) => paraAcompanhar(i, uid)), re = minhasReunioes(v.reunioes, uid).filter((r) => r.status !== 'encerrada' && dentro(r.quando)).sort((x, y) => x.quando - y.quando), le = v.abertos.filter((a) => !a.resolvido_em && dentro(a.data))
  // os cartões embaixo já dizem o nome e a hora: aqui só a conta (sem poluição)
  const conta = lista([re.length ? n1(re.length, 'reunião', 'reuniões') : '', it.length ? `${n1(it.length, 'prazo', 'prazos')} para você fazer` : '', le.length ? n1(le.length, 'lembrete', 'lembretes') : ''].filter(Boolean)), prazosDeOutros = n1(ac.length, 'prazo', 'prazos')
  if (!conta && ac.length) return diz(`${maiuscula(nome)}, para você acompanhar: ${prazosDeOutros}.`, ac.map((i) => i.id))
  const r = diz(conta ? `${maiuscula(nome)}: ${conta}.${le.length ? `\n${le.length === 1 ? 'Lembrete' : 'Lembretes'}: ${le.slice(0, 4).map((a) => a.titulo).join('; ')}.` : ''}` : `Você não tem nada marcado ${/,/.test(nome) ? 'para ' : ''}${nome}.`, [...re.map((r) => r.id), ...it.map((i) => i.id)])
  return ac.length ? { ...r, acompanhar: { texto: `Para você acompanhar: ${prazosDeOutros}.`, itens: ac.slice(0, 20).map((i) => i.id) } } : r
}
/** "O que tem pra mim hoje?": o que é para fazer e, à parte, o que ela acompanha e vence hoje ou atrasou. */
function meuHoje(c: Contexto): Entendido {
  const agora = c.agora ?? Date.now(), uid = c.vida.eu.id, r = resumo(c, true), ac = c.vida.itens.filter((i) => !fechado(i) && paraAcompanhar(i, uid) && !r.itens.includes(i.id) && (atrasado(i, agora) || diaDe(i.prazo) === diaDe(agora))).sort(porPrazo), atr = ac.filter((i) => atrasado(i, agora)).length, hj = ac.length - atr
  if (!ac.length) return diz(r.texto, r.itens)
  const texto = `Para você acompanhar: ${lista([hj ? n1(hj, 'vence hoje', 'vencem hoje') : '', atr ? n1(atr, 'atrasado', 'atrasados') : ''].filter(Boolean))}.`, itens = ac.map((i) => i.id)
  return r.nada ? diz(`Nada para você fazer hoje.\n${texto}`, itens) : { ...diz(r.texto, r.itens), acompanhar: { texto, itens: itens.slice(0, 20) } }
}
/** O dia da pessoa, do mais urgente para o menos: as mesmas contas da tela. soFazer: perguntou o que tem para fazer, então o atraso dos outros vai à parte, em meuHoje (dono 28/12). */
function resumo(c: Contexto, soFazer = false): { texto: string; itens: string[]; /** nem urgente, nem no prazo */ nada?: boolean } {
  const { vida: v } = c, agora = c.agora ?? Date.now(), uid = v.eu.id, abertos = v.itens.filter((i) => !fechado(i)), meus = abertos.filter((i) => paraFazer(i, uid)).sort(porPrazo), mandei = abertos.filter((i) => papelNo(i, uid) === 'mandou').sort(porPrazo)
  const cob = abertos.filter((i) => Object.values(i.cobrancas ?? {}).some((x) => x.para?.[uid] && !x.vistas?.[uid])), atr = meus.filter((i) => atrasado(i, agora)), hoje = meus.filter((i) => !atrasado(i, agora) && dia(i.prazo) === dia(agora)), ci = meus.filter((i) => i.criador !== uid && !i.ciencias?.[uid]), atrM = soFazer ? [] : mandei.filter((i) => !paraFazer(i, uid) && atrasado(i, agora)), pz = mandei.filter((i) => i.pedido_prazo), pe = mandei.filter((i) => i.pedido_etapas)
  const re = minhasReunioes(v.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.quando > agora - 3600e3 && dia(r.quando) === dia(agora)).sort((x, y) => x.quando - y.quando), le = v.abertos.filter((a) => !a.resolvido_em && diaDe(a.data) <= diaDe(agora)), ms = v.conversas.filter((x) => !x.lida)
  const l = [
    cob.length ? `${n1(cob.length, 'cobrança espera', 'cobranças esperam')} a sua resposta.` : '',
    atr.length ? `${n1(atr.length, 'atrasado', 'atrasados')} com você.` : '', hoje.length ? `${n1(hoje.length, 'vence', 'vencem')} hoje.` : '',
    atrM.length ? `Dos que você mandou, ${n1(atrM.length, 'está atrasado', 'estão atrasados')}.` : '', pz.length ? `${n1(pz.length, 'pedido', 'pedidos')} de mais prazo para você decidir.` : '', pe.length ? `${n1(pe.length, 'pedido', 'pedidos')} de etapas para você decidir.` : '',
    ci.length ? `${n1(ci.length, 'espera', 'esperam')} a sua ciência.` : '',
    re.length ? `${re.length === 1 ? 'Reunião' : 'Reuniões'} hoje: ${re.slice(0, 3).map((r) => `${r.assunto}, ${hora(r.quando)}`).join('; ')}.` : '',
    le.length ? `${le.length === 1 ? 'Lembrete' : 'Lembretes'}: ${le.slice(0, 3).map((a) => a.titulo).join('; ')}.` : '', ms.length ? `Mensagem nova de ${lista(ms.slice(0, 3).map((x) => primeiro(x.nome)))}.` : '',
  ].filter(Boolean)
  const itens = [...new Set([...cob, ...atr, ...hoje, ...pz, ...pe, ...atrM, ...ci].map((i) => i.id).concat(re.map((r) => r.id)))]
  return l.length ? { texto: l.slice(0, 6).join('\n'), itens } : { texto: meus.length ? `Nada urgente agora. Você tem ${n1(meus.length, 'cartão no prazo', 'cartões no prazo')}.` : 'Nada esperando você agora.', itens: meus.map((i) => i.id), nada: !meus.length }
}
const hora = (n: number) => new Date(n).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })

function consultaPessoas(b: string, c: Contexto): Entendido | null {
  const { vida: v } = c, agora = c.agora ?? Date.now()
  if (/\bonline\b/.test(b) && palavras(b).length <= 5 && !/reuni/.test(b)) {
    const p = lerPessoas(b, gente(c)).achadas[0]?.m; if (p) return diz(`${primeiro(p.nome)} ${v.online.has(p.id) ? 'está online agora' : 'não está online agora'}.`)
    const l = v.membros.filter((m) => m.ativo && m.id !== v.eu.id && v.online.has(m.id)); return diz(l.length ? `Online agora: ${lista(l.slice(0, 12).map((m) => primeiro(m.nome)))}${l.length > 12 ? ` e mais ${l.length - 12}` : ''}.` : 'Ninguém da equipe está online agora.')
  }
  // "quem é o secretário de Educação?", "quem trabalha em Obras?", "quantas pessoas tem na equipe?"
  // o chefe daqui, e não o de outra secretaria
  if (/^quem (?:e|eh) (?:(?:o|a|meu|minha|nosso|nossa) )*(?:chefe|secretari[oa])(?: d[aeo] (?:minha |nossa )?(?:secretaria|orgao|equipe))?[\s?.!]*$/.test(b)) { const l = v.membros.filter((m) => m.ativo && m.tipo === 'secretario'); if (l.length) return diz(l.map((m) => (m.id === v.eu.id ? `É você, ${primeiro(m.nome)}.` : `${m.nome}.`)).join('\n')); return diz('Não achei o Secretário(a) na sua equipe. O ADM do órgão confere isso.') }
  // "quantas pessoas passam fome?" não é sobre a equipe
  if (/^quant[oa]s (?:pessoas|servidores|gente)(?: (?:tem|temos|ha|sao|somos|trabalham?|existem|estao|fazem parte|online|agora|aqui|n[oa]s?|d[aeo]s?|em|minha|meu|nossa|nosso|equipe|time|secretaria|setor|orgao|app))*[\s?.!]*$/.test(b)) { const l = v.membros.filter((m) => m.ativo); return diz(`${n1(l.length, 'pessoa', 'pessoas')} na equipe, ${n1(l.filter((m) => v.online.has(m.id)).length, 'online', 'online')} agora.`) }
  const qe = /^quem (?:e|eh|sao|trabalha[m]?|fica|esta|cuida)(?: (?:o|a|os|as|em|n[oa]|d[oa]))*\s+(.+?)[?.!]*$/.exec(b)
  if (qe && !/respons|atrasad|comando|reuniao|ferias/.test(b)) {
    const nomeSetor = qe[1].split(/\s+/).filter((w) => w.length > 2 && w !== 'setor'), todos = gente(c), x = lerPessoas(', ' + qe[1], todos), l = x.achadas.length ? x.achadas.map((p) => p.m) : x.duvida ? x.duvida.opcoes : todos.filter((m) => nomeSetor.length > 0 && nomeSetor.every((w) => base(m.setor_nome ?? '').includes(w.replace(/s$/, ''))))
    if (l.length) return diz(l.slice(0, 10).map((m) => `${m.nome}${m.setor_nome ? `, ${m.setor_nome}` : ''}`).join('\n'))
  }
  if (/\bferias\b/.test(b)) { const p = lerPessoas(b, gente(c)).achadas[0]?.m; if (p && /\b(?:esta|ta|volta|sai|entra|quando)\b/.test(b)) return diz(`${primeiro(p.nome)}: ${seloFerias(v.ferias[p.id], agora) || 'sem férias marcadas'}.`) }
  if (/\bferias\b/.test(b) && /^(?:quem|alguem|tem alguem|quais)\b/.test(b)) { const l = v.membros.map((m) => [m, seloFerias(v.ferias[m.id], agora)] as const).filter(([, s]) => s); return diz(l.length ? l.slice(0, 8).map(([m, s]) => `${m.nome}: ${s}`).join('\n') : 'Ninguém está de férias.') }
  return null
}

function consultaReunioes(t: string, b: string, c: Contexto, agora: number): Entendido | null {
  if (/^(?:eu )?(?:tenho|tem|falta|quais|que|qual)\b.*\batas?\b.*\b(?:fazer|escrever|pendentes?|entregar|faltando)\b/.test(b)) { const l = minhasReunioes(c.vida.reunioes, c.vida.eu.id).filter((r) => r.ata_de?.id === c.vida.eu.id && r.status !== 'encerrada'); return diz(l.length ? `Você tem ${n1(l.length, 'ata para fazer', 'atas para fazer')}.` : 'Nenhuma ata espera você.', l.map((r) => r.id)) }
  if (!/\breuni(?:ao|oes)\b|\bconvocac(?:ao|oes)\b/.test(b) || !PERGUNTA.test(b)) return null
  const uid = c.vida.eu.id, minhas = minhasReunioes(c.vida.reunioes, uid).filter((r) => r.status !== 'encerrada' && r.quando > agora - 2 * 3600e3).sort((x, y) => x.quando - y.quando)
  const semana = /\b(?:esta|nessa|dessa|desta|nesta|da|na|essa) semana\b/.test(b), d = lerData(t, agora, 23, true)
  if (/\b(?:ontem|passad[ao]s?|ultim[ao]s?|ata|atas|decid\w+)\b/.test(b) || d.vaga) return null
  if (/\b(?:quem|pauta)\b/.test(b)) {
    const r = reunioesDitas(semTrechos(t, d.trechos).replace(/^.*?reuni[ãa]o/i, ' '), minhas, agora, c); if (r.length !== 1) return null
    if (/pauta/.test(b)) return diz(r[0].pauta || 'Essa reunião está sem pauta.', [r[0].id])
    const ps = Object.entries(r[0].participantes ?? {}), S: Record<string, string> = { aceito: 'confirmou', ciente: 'ciente', recusado: 'recusou', participando: 'participando' }
    return diz(`Quem chamou: ${r[0].criador_nome}.\n${ps.slice(0, 10).map(([k, p]) => `${c.vida.membros.find((m) => m.id === k)?.nome ?? p.nome}: ${S[p.status] ?? 'ainda não respondeu'}`).join('\n')}`, [r[0].id])
  }
  let l = d.dia !== undefined ? minhas.filter((r) => diaDe(r.quando) === d.dia) : semana ? minhas.filter((r) => diaDe(r.quando) <= diaDe(agora) + 6 - ((diaDe(agora) + 3) % 7)) : minhas
  const sobra = semTrechos(t, d.trechos), as = palavras(base(sobra).replace(DA_PERGUNTA, ' ').replace(/\bmarcad[ao]s?\b|\bhoras?\b|\bhorario\b|\bsera\b/g, ' '))
  if (as.length) { l = reunioesDitas(as.map((w) => `, ${w}`).join(' '), l, agora, c); if (!l.length) return null }
  if (/\bproxima\b/.test(b)) l = l.slice(0, 1)
  const quandoDito = d.dia === undefined ? (semana ? ' esta semana' : ' pela frente') : d.dia === diaDe(agora) ? ' hoje' : d.dia === diaDe(agora) + 1 ? ' amanhã' : ` em ${new Date(d.dia * 864e5).toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' })}`
  if (!l.length) return diz(`Você não tem reunião${quandoDito}.`)
  const uma = (r: Reuniao) => `${quando(r.quando).replace(/\/\d{2,4},? /, ' às ')}, ${r.assunto}${r.local ? `, ${r.local}` : r.link ? ', online' : ''}${r.criador === uid ? '' : `. Quem chamou: ${primeiro(r.criador_nome)}`}${r.participantes?.[uid]?.status === 'convidado' ? '. Falta a sua resposta' : ''}`
  return diz(`${l.length === 1 ? '' : `Você tem ${l.length} reuniões${quandoDito}:\n`}${l.slice(0, 5).map(uma).join('\n')}.`, l.map((r) => r.id))
}

function consultaAvulsas(b: string, c: Contexto, agora: number): Entendido | null {
  const { vida: v } = c, uid = v.eu.id, poucas = palavras(b.replace(DA_PERGUNTA, ' ')).length
  if (!PERGUNTA.test(b)) return null
  const an = minhasAnotacoes(b, c, agora); if (an) return an
  if (/\blembretes?\b/.test(b) && !poucas) { const l = v.abertos.filter((a) => !a.resolvido_em && (!/\bhoje\b/.test(b) || diaDe(a.data) <= diaDe(agora))).sort((x, y) => x.data - y.data); return diz(l.length ? l.slice(0, 6).map((a) => `${a.titulo}, ${dia(a.data)}`).join('\n') + (l.length > 6 ? `\nE mais ${l.length - 6}.` : '') : 'Você não tem lembrete aberto.') }
  if (/\bcobrancas?\b|\bme cobr(?:ou|aram)\b/.test(b) && poucas <= 1) { const l = v.itens.filter((i) => !fechado(i)).flatMap((i) => Object.values(i.cobrancas ?? {}).filter((x) => x.para?.[uid] && !x.vistas?.[uid]).map((x) => ({ i, x }))); return diz(l.length ? l.slice(0, 5).map(({ i, x }) => `${primeiro(x.nome)} cobrou "${i.titulo}".`).join('\n') : 'Nenhuma cobrança espera resposta sua.', [...new Set(l.map((x) => x.i.id))]) }
  if (/\bmensage(?:m|ns)\b/.test(b) && poucas <= 2) { const l = v.conversas.filter((x) => !x.lida); return diz(l.length ? `Mensagem nova de ${lista(l.slice(0, 6).map((x) => x.nome))}.` : 'Nenhuma mensagem nova.', [], l.length ? 'chat' : '') }
  if (/^(?:de )?quem (?:foi que |e que )?(?:me )?(?:mandou|pediu|enviou|passou|mandaram|enviaram|recebi)(?: (?:um |uma |os |as )?(?:comando|demanda|pedido|tarefa|algo|alguma coisa|coisa|trabalho)s?)?(?: (?:para|pra) mim)?[\s?]*$/.test(b)) {
    const l = v.itens.filter((i) => !fechado(i) && papelNo(i, uid) === 'recebeu').sort(porPrazo), n = new Map<string, number>(); for (const i of l) n.set(quemMandouNome(i, uid), (n.get(quemMandouNome(i, uid)) ?? 0) + 1)
    return diz(l.length ? [...n].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, q]) => `${k}: ${q}`).join('\n') : 'Nada em aberto mandado para você.', l.map((i) => i.id))
  }
  return null
}

function consultaCartoes(t: string, b: string, c: Contexto, agora: number, uid: string): Entendido | null {
  const v = c.vida, abertos = v.itens.filter((i) => !fechado(i)).sort(porPrazo)
  // "como está o mutirão?", "com quem está?", "quando vence?"
  const um = /^(?:e )?(como (?:esta|ta|anda|vai|ficou|foi)|com quem (?:esta|ta|ficou)|quem (?:esta|ta|ficou) (?:com|cuidando d|responsavel p)|quem (?:e|eh) o responsavel (?:por|pel|d)|quem mandou|quem pediu|quem criou|o que falta (?:para|pra) (?:concluir|terminar|acabar|fechar)|quando (?:vence|e o prazo d|termina)|vence quando|qual (?:e )?o andamento d|(?:qual (?:e )?o )?(?:status|andamento|situacao|detalhes) d|(?:(?:me )?(?:faz|da) (?:um )?|um )?resumo d|me (?:fala|conta|mostra|diz)(?: mais)?(?: d| sobre)|abr(?:e|a|ir)|qual (?:e )?o prazo d|qual (?:e )?a situacao d|cade|onde (?:esta|ta))\s*(?:[oa]s?|e|elo|ela)?\b/.exec(b)
  if (um) {
    const dito = t.slice(um[0].length); let l = FLAGS.esse.test(b) && !palavras(dito).length ? v.itens.filter((i) => c.ultimos.includes(i.id)) : acharAlvos(dito, v.itens, c)
    if (l.length > 1) { const a = l.filter((i) => !fechado(i)); if (a.length) l = a }
    if (!l.length) return null
    const p = lerPessoas(dito, gente(c)).achadas[0]?.m
    if (l.length > 1) return diz(p && /^(?:e )?como/.test(b) ? `Com ${primeiro(p.nome)}: ${situacoes(l, agora)}.` : `Achei ${l.length} com esse nome:`, l.map((i) => i.id))
    return diz(umCartao(l[0], um[1], uid, agora), [l[0].id])
  }
  // "quem ainda não deu ciência?"
  if (/^quem\b.*\b(?:nao|sem)\b.*\b(?:ciencia|viu)\b/.test(b)) { const l = abertos.filter((i) => papelNo(i, uid) === 'mandou' && !Object.keys(i.ciencias ?? {}).length); return diz(l.length ? `Ainda sem ciência: ${lista([...new Set(l.map((i) => primeiro(nomesResponsaveis(i) || 'sem responsável')))])}.` : 'Todos deram ciência no que você mandou.', l.map((i) => i.id)) }
  // "o Carlos já concluiu o mutirão?", "já responderam o ofício?"
  const jq = /^.{0,40}?\bja [a-z]+\s+/.exec(b); if (jq && /\?\s*$/.test(b)) { const l = peloAssunto(v.itens, t.slice(jq[0].length), (i) => i.titulo), a = l.filter((i) => !fechado(i)), x = a.length ? a : l; if (x.length === 1) return diz(`${fechado(x[0]) ? 'Sim.' : 'Ainda não.'} ${umCartao(x[0], 'como', uid, agora)}`, [x[0].id]) }
  // "o que está com o Marcos?", "o que a Ana tem?"
  const p = lerPessoas(t, gente(c)), q = p.achadas[0]?.m
  // "a Ana viu o comando?"
  if (q && p.achadas.length === 1 && /\b(?:viu|deu ciencia)\b/.test(b) && !/^(?:o )?que\b/.test(b)) { const l = abertos.filter((i) => papelNo(i, uid) === 'mandou' && estaCom(i, q.id)), sem = l.filter((i) => !i.ciencias?.[q.id]); return diz(!l.length ? `Você não tem nada em aberto com ${primeiro(q.nome)}.` : !sem.length ? `Sim, ${primeiro(q.nome)} deu ciência em tudo.` : `${primeiro(q.nome)} ainda não deu ciência em ${n1(sem.length, 'cartão', 'cartões')}.`, (sem.length ? sem : l).map((i) => i.id)) }
  // "quantos mandei este mês?": conta os criados no período, abertos ou não
  const per = /\b(?:esse|este|nesse|neste) mes\b/.test(b) ? 'este mês' : /\b(?:essa|esta|nessa|nesta) semana\b/.test(b) ? 'esta semana' : ''
  if (per && !q && /\b(?:mandei|enviei|criei|recebi)\b/.test(b) && !/venc|atras|conclu|resolv/.test(b)) { const h = new Date(agora - 3 * 3600e3), ini = per === 'este mês' ? diaDe(agora) - h.getUTCDate() + 1 : diaDe(agora) - ((diaDe(agora) + 3) % 7), quer = /mandei|enviei|criei/.test(b) ? 'mandou' : 'recebeu', l = v.itens.filter((i) => papelNo(i, uid) === quer && diaDe(i.criado_em) >= ini); return diz(l.length ? `Você ${quer} ${l.length} ${per}, ${n1(l.filter((i) => !fechado(i)).length, 'ainda em aberto', 'ainda em aberto')}.` : `Você não ${quer} nada ${per}.`, l.map((i) => i.id)) }
  if (!ASSUNTO_CARTAO.test(b) && !(q && /^(?:e )?(?:me )?(?:(?:mostr|diz|fal|list)\w* )?(?:o )?que\b/.test(b)) && !/\bdevendo\b|\bmais atrasa\b/.test(b)) return null
  if (!PERGUNTA.test(b) && !(q && palavras(b).length <= 3)) return null
  if (p.duvida) return qualPessoa(p.duvida, t)
  if (p.achadas.length > 1) return null
  if (/\b(?:ontem|passad[oa]|media|melhor|pior|mais rapido|porcentagem|por que|porque)\b/.test(b)) return null
  const mes = mesDito(b, agora), d = lerData(mes ? t.normalize('NFC').replace(MES_DITO, ' ') : t, agora, 23, true); if (d.confuso || (d.vaga && !/semana/.test(b))) return null
  const fechou = /\b(?:concluid|resolvid|fechad|feit[oa]s|entregue|entregou|conclui(?:u)?\b|resolv(?:i|eu)\b|fechou\b|terminou\b|fez\b)/.test(b)
  if (fechou && d.dia !== undefined) return null // "o que foi concluído hoje?" é o dia em que fechou, não o prazo
  let l = fechou ? v.itens.filter((i) => i.status === 'resolvido' && (i.fechamento?.em ?? 0) > agora - (/semana/.test(b) ? 7 : 30) * 864e5).sort((x, y) => (y.fechamento?.em ?? 0) - (x.fechamento?.em ?? 0)) : abertos, nome = fechou ? 'concluído' : 'em aberto', nomes = fechou ? 'concluídos' : 'em aberto'
  const so = (f: (i: Item) => boolean, s: string, pl: string) => { l = l.filter(f); nome = s; nomes = pl }
  if (/\batrasad|\bvencid|\bdevendo\b|\batrasa\b/.test(b)) so((i) => atrasado(i, agora), 'atrasado', 'atrasados')
  else if (/\bvence|\bprazo\b/.test(b) || d.dia !== undefined) {
    if (d.dia !== undefined && !d.vaga) { const x = d.dia; const n = x - diaDe(agora), qd = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'nesse dia'; so((i) => diaDe(i.prazo) === x && !atrasado(i, agora), `vence ${qd}`, `vencem ${qd}`) } else if (!mes && /semana/.test(b)) { const h = diaDe(agora), fim = h + 6 - ((h + 3) % 7), prox = /que vem|proxima/.test(b); so((i) => !atrasado(i, agora) && diaDe(i.prazo) <= fim + (prox ? 7 : 0) && (!prox || diaDe(i.prazo) > fim), 'vence na semana', 'vencem na semana') } else if (!mes) return null
  }
  // "quais as minhas demandas do mês?": só as que têm prazo no mês (dono 27/12 12h12)
  if (!fechou && nome === 'em aberto') {
    if (mes) so((i) => diaDe(i.prazo) >= mes.de && diaDe(i.prazo) <= mes.ate, `com prazo ${mes.nome}`, `com prazo ${mes.nome}`)
    else if (/\bsemana\b/.test(b)) { const h = diaDe(agora), ini = h - ((h + 3) % 7); so((i) => diaDe(i.prazo) >= ini && diaDe(i.prazo) <= ini + 6, 'com prazo esta semana', 'com prazo esta semana') }
  }
  if (/\burgente/.test(b)) so((i) => i.nivel === 'urgente', 'urgente', 'urgentes')
  if (/\bciencia|nao viu|nao viram/.test(b)) { if (/\b(?:deu|deram) ciencia/.test(b) && !/\bnao\b|\bsem\b/.test(b)) return null; so((i) => (papelNo(i, uid) === 'mandou' ? !Object.keys(i.ciencias ?? {}).length : !i.ciencias?.[uid]), 'sem ciência', 'sem ciência') }
  const tipoDito = /\bobras?\b/.test(b) ? 'obra' : /\bmonitoramentos?\b/.test(b) ? 'monitoramento' : ''
  if (/\bmonitoramentos?\b/.test(b)) l = l.filter((i) => i.formato === 'monitoramento'); else if (/\bobras?\b/.test(b)) l = l.filter((i) => i.formato === 'obra')
  if (tipoDito && !l.length) return diz(`Nenhum${tipoDito === 'obra' ? 'a obra' : ' monitoramento'} ${fechou ? `concluíd${tipoDito === 'obra' ? 'a' : 'o'}` : 'em aberto'}.`)
  // comando ou tarefa: muita gente troca os nomes; se não há nenhum do tipo dito, mostra os outros
  const ct = /\bcomandos?\b/.test(b) !== /\btarefas?\b/.test(b) ? l.filter((i) => (/\bcomandos?\b/.test(b) ? i.tipo === 'comando' : i.tipo !== 'comando' && i.formato === 'simples')) : []
  if (ct.length) l = ct
  // o que sobrou da pergunta é o assunto: "comandos sobre vacina"
  const sobra = base(semTrechos(t, [...d.trechos, ...p.achadas.map((x) => x.trecho)])).replace(mes ? MES_DITO : /$^/, ' ').replace(/\b[dn]es[ts]a semana\b/g, ' ').replace(DA_PERGUNTA, ' ')
  if (palavras(sobra).length) { l = peloAssunto(l, sobra, (i) => i.titulo); if (!l.length) return null }
  const ids = (x: Item[]) => x.map((i) => i.id)
  // "quem está atrasado?": os nomes, do que tem mais para o que tem menos
  if (/^quem\b/.test(b) && nome === 'atrasado' && !q) { const m = new Map<string, number>(); for (const i of l) for (const x of (nomesResponsaveis(i) || 'sem responsável').split(', ')) m.set(x, (m.get(x) ?? 0) + 1); return diz(m.size ? [...m].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, n]) => `${k}: ${n1(n, 'atrasado', 'atrasados')}`).join('\n') : 'Ninguém está atrasado.', ids(l)) }
  if (/\bmais atrasad/.test(b) && l.length && !q) return diz(`${l[0].titulo}\n${umCartao(l[0], 'como', uid, agora)}`, [l[0].id])
  if (!l.length && nomes.startsWith('vencem')) return diz(`Nada ${nomes.replace('vencem', 'vence')}.`)
  if (q) { const x = /\b(?:mandou|pediu|enviou)\b/.test(b) ? l.filter((i) => i.criador === q.id) : l.filter((i) => estaCom(i, q.id)); const verbo = /\b(?:mandou|pediu|enviou)\b/.test(b) ? `${primeiro(q.nome)} mandou` : `Com ${primeiro(q.nome)}:`; return diz(x.length ? `${verbo} ${n1(x.length, nome, nomes)}${nomes === 'em aberto' && x.some((i) => atrasado(i, agora)) ? `, ${n1(x.filter((i) => atrasado(i, agora)).length, 'atrasado', 'atrasados')}` : ''}.` : `Nada ${nome} ${/mandou|pediu|enviou/.test(b) ? 'mandado por' : 'com'} ${primeiro(q.nome)}.`, ids(x)) }
  const de = (r: string) => l.filter((i) => papelNo(i, uid) === r), recebi = de('recebeu'), mandei = de('mandou'), acomp = de('acompanha'), equipe = de('da equipe')
  if (/\bequipe\b|\btime\b|\bsecretaria\b/.test(b)) return diz(equipe.length ? `Na equipe: ${n1(equipe.length, nome, nomes)}.` : `Nada ${nome} na equipe.`, ids(equipe))
  if (/\bmandei\b|\benviei\b|\bcriei\b|\bpedi\b/.test(b)) return diz(mandei.length ? `Você mandou ${n1(mandei.length, `que ${nomes === 'em aberto' ? 'está em aberto' : `está ${nome}`}`, `que estão ${nomes}`)}.`.replace('está vence', 'vence').replace('estão vencem', 'vencem') : `Nada ${nome} do que você mandou.`, ids(mandei))
  if (/\brecebi\b|\bcomigo\b|\bmim\b|\bme mandaram\b|\btenho\b.*\bfazer\b/.test(b)) return diz(recebi.length ? `Com você: ${n1(recebi.length, nome, nomes)}.` : `Nada ${nome} com você.`, ids(recebi))
  if (/\bacompanho\b|\bmonitoro\b|\bradar\b/.test(b)) return diz(acomp.length ? `Você acompanha ${n1(acomp.length, nome, nomes)}.` : `Nada ${nome} no seu radar.`, ids(acomp))
  // "Este mês: 1 com você e 5 que você mandou."
  if (nome.startsWith('com prazo ') && (recebi.length || mandei.length || acomp.length)) return diz(`${maiuscula(nome.slice(10))}: ${lista([recebi.length ? `${recebi.length} com você` : '', mandei.length ? `${mandei.length} que você mandou` : '', acomp.length ? `${acomp.length} que você acompanha` : ''].filter(Boolean))}.${equipe.length ? ` Na equipe, mais ${equipe.length}.` : ''}`, ids([...recebi, ...mandei, ...acomp]))
  const partes = [recebi.length ? `${n1(recebi.length, nome, nomes)} com você` : '', mandei.length ? `${n1(mandei.length, nome, nomes)} que você mandou` : '', acomp.length ? `${acomp.length} que você acompanha` : ''].filter(Boolean)
  if (!partes.length) return diz(equipe.length ? `Nada ${nome} com você. Na equipe: ${n1(equipe.length, nome, nomes)}.` : `Nada ${nome}.`, ids(equipe))
  return diz(`${maiuscula(lista(partes))}.${equipe.length ? ` Na equipe, mais ${equipe.length}.` : ''}`, ids([...recebi, ...mandei, ...acomp]))
}
const situacoes = (l: Item[], agora: number) => `${n1(l.filter((i) => !fechado(i)).length, 'em aberto', 'em aberto')}, ${n1(l.filter((i) => atrasado(i, agora)).length, 'atrasado', 'atrasados')}`

/** Um cartão em 2 a 4 linhas: com quem está, prazo, o último passo. */
function umCartao(i: Item, pergunta: string, uid: string, agora: number): string {
  const com = nomesResponsaveis(i) || Object.values(i.participantes ?? {}).filter((p) => p.papel !== 'acompanha').map((p) => p.nome).slice(0, 4).join(', ') || 'ninguém'
  const f = i.fechamento, passo = Object.values(i.registros ?? {}).sort((a, b) => b.em - a.em).find((r) => r.texto), de = i.criador === uid ? 'você' : quemMandouNome(i, uid)
  const prazo = fechado(i) ? '' : `Prazo: ${quando(i.prazo)}, ${falta(i.prazo, agora)}.`
  if (/quem (?:mandou|pediu|criou)/.test(pergunta)) return `Quem mandou foi ${de}, em ${dia(i.criado_em)}.`
  if (/quando|prazo/.test(pergunta)) return prazo || `Já foi fechado em ${dia(f?.em ?? i.prazo)}.`
  if (/quem/.test(pergunta)) return `Está com ${com}. ${prazo}`.trim()
  if (fechado(i)) return `${i.status === 'resolvido' ? 'Resolvido' : 'Encerrado sem resolver'}${f ? ` em ${dia(f.em)} por ${primeiro(f.nome)}${f.texto ? `: ${f.texto.slice(0, 160)}` : ''}` : ''}.`.replace(/\.\.$/, '.')
  return [`Está com ${com}.`, prazo, i.pedido_prazo ? 'Tem um pedido de mais prazo esperando.' : '', passo ? `Último passo, ${dia(passo.em)}, ${primeiro(passo.nome)}: ${passo.texto!.slice(0, 160)}` : i.iniciado_nome ? `${primeiro(i.iniciado_nome)} já começou.` : 'Ainda sem nenhum registro.'].filter(Boolean).join('\n')
}

/** "Quais minhas últimas anotações?", "o que eu anotei?": responde na conversa. Na tela grande, trancadas, pede a senha antes (dono 27/12 22h51). */
export const PERGUNTA_ANOTACAO = /\banotac(?:ao|oes)\b|\b(?:anotei|anotou|tenho anotado|deixei anotado|guardei nas)\b/
function minhasAnotacoes(b: string, c: Contexto, agora: number): Entendido | null {
  if (!PERGUNTA_ANOTACAO.test(b)) return null
  // como funciona, o que é, por que, diferença: é para ensinar (a memória do Timi responde)
  if (/^(?:e )?(?:como|o que e|oque e|para que|pra que|por que|porque|qual (?:a )?diferenca|onde|quem ve)\b|\bdiferenca\b/.test(b)) return null
  return listaAnotacoes(b, c, agora)
}
function listaAnotacoes(b: string, c: Contexto, agora: number): Entendido {
  const v = c.vida
  if (v.anotacoesTrancadas) return diz('Na tela grande, suas anotações abrem com a sua senha. Toque em Minhas anotações e me pergunte de novo.', [], 'anotacoes')
  const l = [...(v.anotacoes ?? [])].sort((x, y) => y.em - x.em)
  if (!l.length) return diz('Você ainda não tem anotação. Diga "anota que..." e eu guardo.')
  const fixadas = /\bfixad/.test(b), ultima = /\b(?:ultima|mais nova|mais recente)\b/.test(b) && !/\bultimas\b/.test(b)
  const hoje = /\bhoje\b/.test(b), ontem = /\bontem\b/.test(b)
  const semana = /\bsemana\b/.test(b), mes = /\b(?:ess[ae]|est[ae]|ness[ae]|nest[ae]|d[ao]) mes\b/.test(b), hj = diaDe(agora), comeco = semana ? hj - ((hj + 3) % 7) : mes ? hj + 1 - new Date(hj * 864e5).getUTCDate() : 0
  const assunto = assuntoAnotado(b), fala = (a: { texto: string }) => { const w = base(a.texto).split(/[^a-z0-9]+/); return assunto.every((x) => w.some((y) => y.startsWith(x.length > 4 ? x.replace(/s$/, '') : x))) }
  const f = l.filter((a) => fala(a) && diaDe(a.em) >= comeco && (!fixadas || a.fixada) && (!hoje || diaDe(a.em) === diaDe(agora)) && (!ontem || diaDe(a.em) === diaDe(agora) - 1))
  const linha = (a: { texto: string; em: number }) => `${quando(a.em).replace(/\/\d{2,4},? /, ' às ')}: ${a.texto.length > 140 ? a.texto.slice(0, 137).replace(/\s\S*$/, '') + '…' : a.texto}`
  if (!f.length) return diz(assunto.length ? 'Não achei anotação sobre isso.' : semana ? 'Esta semana você ainda não anotou nada.' : mes ? 'Este mês você ainda não anotou nada.' : fixadas ? 'Você não tem anotação fixada.' : hoje ? 'Hoje você ainda não anotou nada.' : ontem ? 'Ontem você não anotou nada.' : 'Não achei anotação assim.', [], 'anotacoes')
  if (/\b(?:primeira|mais antiga)\b/.test(b)) return diz(`A primeira foi ${linha(f[f.length - 1])}`, [], 'anotacoes')
  if (ultima) return diz(`A última foi ${linha(f[0])}`, [], 'anotacoes')
  if (/\bquantas\b/.test(b)) return diz(`${hoje ? 'Hoje você fez' : ontem ? 'Ontem você fez' : 'Você tem'} ${f.length === 1 ? 'uma anotação' : `${f.length} anotações`}${assunto.length ? ' sobre isso' : ''}. A última: ${f[0].texto.slice(0, 140)}`, [], 'anotacoes')
  const n = f.length, de = assunto.length ? 'Achei nas suas anotações' : semana ? 'Esta semana você anotou' : mes ? 'Este mês você anotou' : hoje ? 'Hoje você anotou' : ontem ? 'Ontem você anotou' : fixadas ? 'Fixadas' : 'Suas últimas anotações'
  return diz(`${de}${hoje || ontem ? ` ${n === 1 ? 'uma' : n}` : ''}:\n${f.slice(0, 5).map(linha).join('\n')}${n > 5 ? `\nE mais ${n - 5} em Minhas anotações.` : ''}`, [], 'anotacoes')
}
