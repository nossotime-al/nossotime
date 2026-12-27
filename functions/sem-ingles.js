/*
 * Dono 27/12: "não quero nada em inglês em notificação nenhuma".
 * Toda notificação no aparelho (Web Push) e toda mensagem do WhatsApp passa por aqui antes de sair.
 * 1) Troca as mensagens técnicas em inglês mais comuns (navegador, rede, servidor, banco) por português simples.
 * 2) Se ainda sobrar trecho técnico em inglês, o trecho vira "detalhe técnico do sistema".
 * Não muda o que vira aviso (as regras de alerta ficam como estão), só as palavras.
 * O "from Nosso Time" do iPhone não sai daqui: é o próprio iOS que põe embaixo do título, em inglês, desde o iOS 18.5.
 * Trava: scripts/travas.mjs confere que todo envio usa isto e que as frases de teste saem sem inglês.
 */

const TROCAS = [
  [/(?:Request failed with status code|status code|HTTP(?: error)?)\s*(\d{3})(?:\s+(?:Internal Server Error|Bad Gateway|Service Unavailable|Gateway Time-?out|Not Found|Forbidden|Unauthorized|Too Many Requests|Bad Request))?/gi, (_m, n) => `o servidor respondeu com erro ${n}`],
  [/\b(?:Uncaught\s+)?(?:TypeError|ReferenceError|SyntaxError|RangeError|Error|FirebaseError|AbortError)\s*:\s*/gi, ''],
  [/Cannot read propert(?:y|ies) of (?:undefined|null)(?:\s*\(reading\s*['"][^'"]*['"]\))?/gi, 'o app tentou usar um dado que não veio'],
  [/Cannot set propert(?:y|ies) of (?:undefined|null)[^.;:]*/gi, 'o app tentou gravar num dado que não existe'],
  [/[\w.$]+ is not a function/gi, 'o app chamou uma função que não existe'],
  [/[\w.$]+ is not defined/gi, 'o app usou um nome que não existe'],
  [/Unexpected token[^.;:]*|Unexpected end of JSON input|JSON\.parse[^.;:]*|is not valid JSON/gi, 'o servidor mandou uma resposta que não deu para ler'],
  [/Failed to fetch|fetch failed|NetworkError[^.;:]*|Network request failed|Load failed|network error|ERR_[A-Z_]+/gi, 'falhou a conexão com o servidor'],
  [/timeout of \d+ms exceeded|(?:Request |Connection )?\btimed? ?out\b|ETIMEDOUT|Deadline exceeded|DEADLINE_EXCEEDED/gi, 'o servidor demorou demais para responder'],
  [/ECONNRESET|socket hang up|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EPIPE/gi, 'a conexão com o servidor caiu'],
  [/The (?:operation|user) (?:was )?aborted[^.;:]*|signal is aborted[^.;:]*/gi, 'a ação foi interrompida'],
  [/PERMISSION_DENIED|permission[_ -]denied|Missing or insufficient permissions|Permission denied/gi, 'sem permissão para ler ou gravar esse dado'],
  [/Unauthorized|UNAUTHENTICATED/gi, 'entrada recusada'],
  [/Forbidden/gi, 'acesso recusado'],
  [/Not Found|NOT_FOUND/gi, 'não encontrado'],
  [/Too Many Requests|RESOURCE_EXHAUSTED|Quota exceeded|quota[^.;:]*exceeded/gi, 'o servidor atingiu um limite de uso'],
  [/Internal Server Error|INTERNAL/g, 'erro no servidor'],
  [/Bad Gateway|Service Unavailable|Gateway Time-?out|UNAVAILABLE/gi, 'o servidor estava fora do ar'],
  [/Loading (?:CSS )?chunk [^.;:]* failed[^.;:]*|Failed to fetch dynamically imported module[^.;:]*|error loading dynamically imported module[^.;:]*/gi, 'uma parte da tela não carregou depois de uma atualização do site'],
  [/Script error\.?/gi, 'um código da página deu erro'],
  [/ResizeObserver loop[^.;:]*/gi, 'a tela se ajustou várias vezes seguidas'],
  [/Refused to [^.;:]*Content Security Policy[^.;:]*/gi, 'a trava de segurança do site bloqueou um código da página'],
  [/\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]/g, ''],
]

// Palavras que só aparecem em texto técnico em inglês (nenhuma é palavra do português).
const INGLES = /\b(?:the|of|is|are|was|were|been|has|have|from|with|without|and|cannot|can't|could|couldn't|should|failed|failure|fail|error|errors|request|response|network|timeout|permission|denied|invalid|unexpected|missing|unknown|exceeded|aborted|refused|reset|reading|properties|property|function|defined|found|server|internal|unauthorized|forbidden|unavailable|gateway|exception|please|try|again|while|loading|load|fetch|update|updated|new|task|alert|warning|test|sent|received|message|notification|unable|invalid|value|expected|required|empty|blocked|stopped|crashed|retry|connection|connect|user|users|page|click|button|screen|access|not|on|at|an|it|by|this|that|which|there|your|you|we|they|into|after|before|something|went|wrong|active|registration|execute|worker|service|support|supported|allowed|denied|occurred|happened|already|only|when|then|than|will|would|did|does|done|out|over|its)\b/i

const lixo = (t) => t.replace(/\s+([,.;:!?])/g, '$1').replace(/([,;:])\1+/g, '$1').replace(/^[\s,;:.-]+/, '').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim().replace(/[\s:;,·|-]+$/, '')

/** Português só: troca o inglês técnico conhecido e tira o que sobrar. Texto que já é português sai igual. */
function semIngles(t) {
  let s = String(t == null ? '' : t)
  if (!s) return s
  for (const [re, por] of TROCAS) s = s.replace(re, por)
  if (INGLES.test(s)) {
    // trecho a trecho (separa por pontuação e aspas): o que ainda tem inglês vira uma frase em português
    const partes = s.split(/(\s*(?:[.;:·|\n]|\s[-–]\s)\s*)/)
    let ultimo = ''
    s = partes.map((p, i) => {
      if (i % 2 === 1) return p
      if (!INGLES.test(p)) { ultimo = ''; return p }
      if (ultimo) return ''
      ultimo = 'x'
      return 'detalhe técnico do sistema'
    }).join('')
  }
  return lixo(s)
}

/** Os campos que aparecem na notificação do aparelho (título e texto). O resto (endereço, marcação) fica igual. */
function semInglesDados(d) {
  const out = { ...d }
  for (const k of ['titulo', 'texto', 'title', 'body']) if (typeof out[k] === 'string') out[k] = semIngles(out[k])
  return out
}

/** Os textos de uma mensagem do WhatsApp (campos do modelo, corpo, botões e lista). Nome do modelo e idioma ficam iguais. */
function semInglesWhats(corpo) {
  const c = JSON.parse(JSON.stringify(corpo || {}))
  const passar = (o) => {
    if (!o || typeof o !== 'object') return
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && ['text', 'body', 'title', 'description', 'button'].includes(k)) o[k] = semIngles(v)
      else if (v && typeof v === 'object' && k !== 'language') passar(v)
    }
  }
  if (c.template) { for (const comp of c.template.components || []) passar(comp) }
  else passar(c.text || c.interactive)
  return c
}

module.exports = { semIngles, semInglesDados, semInglesWhats, INGLES }
