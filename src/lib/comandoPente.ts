/**
 * "Virar comando" do pente-fino na voz do chefe (dono 25/12): o comando pede TUDO o que a "Mais explicação" sugeriu, em primeira
 * pessoa, item por item, e não acrescenta pedido nenhum. Só regras, sem IA (dono 23/12): quem escreve é este arquivo, a partir do
 * texto que functions/pente-fino-explica.js montou. Cobra resposta e documento; nunca acusa. O chefe ainda revisa antes de enviar.
 */
export type ExplicacaoPente = { resumo?: string; o_que_e?: string; quem_recebe?: string; por_que_atencao?: string[]; comparacao?: string; o_que_pedir?: string[]; o_que_fazer?: { quem: string; oque: string; ate: string }[]; falta_saber?: string[] }
export type ComandoPente = { titulo: string; descricao: string; /** quando vence, se a explicação deu prazo */ prazo?: number }

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const ponto = (t: string) => { const x = t.trim(); return !x || /[.!?]$/.test(x) ? x : x + '.' }
const PERGUNTA = 'se|quem|quanto|quantos|quantas|quando|onde|como|por que|para que'

/** O recado da regra ("Pedir o aditivo", "Conferir se houve disputa") vira o chefe falando ("Quero o aditivo", "Quero saber se houve disputa"). */
export function naVozDoChefe(texto: string): string {
  const troca = (re: string, por: string, t: string) => t.replace(new RegExp(`(^|[.!?:;,]\\s+|\\se\\s)${re}(?=\\s)`, 'gi'), (_m, antes: string) => antes + (/^$|[.!?]\s+$/.test(antes) ? cap(por) : por))
  let t = texto.trim()
  t = t.replace(/Não pagar antes de conferir/gi, 'Não pague antes de conferir').replace(/Ler a decisão e ver o que/gi, 'Quero que leia a decisão e me diga o que')
  t = troca(`(?:pedir|conferir)(?=\\s+(?:${PERGUNTA})\\s)`, 'quero saber', t)
  t = troca('pedir', 'quero', t)
  return troca('conferir', 'quero conferir', t)
}

/** "5 dias úteis" ou "15 dias" → a data; dia útil pula sábado e domingo (horário de Maceió). */
export function vencePente(ate: string | undefined, agora: number): number | undefined {
  const m = /(\d+)\s+dias?(\s+úteis|\s+útil)?/i.exec(ate ?? '')
  if (!m) return undefined
  if (!m[2]) return agora + Number(m[1]) * 864e5
  let t = agora
  for (let faltam = Number(m[1]); faltam > 0;) { t += 864e5; const d = new Date(t - 3 * 3600e3).getUTCDay(); if (d !== 0 && d !== 6) faltam-- }
  return t
}

/** Corta em palavra inteira. */
const curto = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…')

export function comandoDoPente(titulo: string, x: ExplicacaoPente, agora = Date.now()): ComandoPente {
  // "Pagamentos a X" é a empresa X: o resumo já diz quem recebeu e quanto
  const daEmpresa = /^pagamentos a /i.test(titulo.trim()), nome = cap(titulo.trim().replace(/^pagamentos a /i, '').replace(/\.+$/, '')), tarefa = (x.o_que_fazer ?? [])[0]
  // o resumo, sem a contagem de alertas: cada um vem escrito logo abaixo
  const fato = (x.resumo ?? '').replace(/\s*(?:Um ponto chamou|\d+ pontos chamaram) atenção.*$|\s*Nenhuma regra deu alerta\.?$/, '')
  const pontos = (x.por_que_atencao ?? []).map((t) => '- ' + ponto(cap(naVozDoChefe(t))))
  const pedidos = (x.o_que_pedir ?? []).map((t) => ponto(cap(t.trim())))
  // o "o que fazer" de hoje repete o primeiro pedido; se um dia vier outra tarefa, ela entra também
  for (const f of x.o_que_fazer ?? []) if (!/^responder com os documentos:/i.test(f.oque)) pedidos.push(ponto(cap(f.oque)))
  for (const t of x.falta_saber ?? []) if (!(/fiscal/i.test(t) && pedidos.some((p) => /nome do fiscal/i.test(p)))) pedidos.push(ponto(cap(t)))
  const partes = [
    `Quero uma explicação completa sobre este caso: ${daEmpresa && fato ? ponto(fato) : ponto(nome) + (fato ? ' ' + ponto(fato) : '')}${x.comparacao ? ' ' + ponto(x.comparacao) : ''}`,
    pontos.length ? `O que precisa ser explicado, ponto por ponto:\n${pontos.join('\n')}` : '',
    pedidos.length ? `Quero receber:\n${pedidos.map((p, i) => `${i + 1}. ${p}`).join('\n')}` : '',
    `Responda item por item, com o documento de cada um${tarefa?.ate ? `, em até ${tarefa.ate}` : ', dentro do prazo deste comando'}. Não aceito resposta pela metade: o que não existir, me diga por escrito que não existe e por quê.`,
  ]
  return { titulo: curto(`Quero explicação e documentos: ${nome}`, 80), descricao: partes.filter(Boolean).join('\n\n'), prazo: vencePente(tarefa?.ate, agora) }
}
