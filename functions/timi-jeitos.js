/*
 * O Timi aprende PEDIDOS (dono 29/12 10h44: "Faça e já publique direto"). O Gemini entendeu um jeito de pedir que as regras não conheciam e a pessoa
 * confirmou o formulário: o app manda o molde (src/lib/agente/jeitoNovo.ts) e, da próxima vez, as regras fazem sozinhas, sem gasto.
 *  - Guarda o molde sem nome de gente, de cartão, assunto nem dia ("da um gas n@ {c}"), o que ele pede e quando. Nunca quem pediu.
 *  - Quem usa um jeito e desiste do formulário tira ele daqui: foi entendido errado.
 *  - Lugar: instituicoes_extensoes/{inst}/timi_jeitos/{chave}. Nenhum app lê nem grava direto: só o servidor.
 */
const { createHash } = require('crypto')
const admin = { database: () => require('firebase-admin').database() }
/** O que se aprende a pedir, com o nome que o dono lê no Time ADM. Igual ao FAZ do app (a trava confere). */
const FAZ = {
  simples: 'Mandar comando ou tarefa', reuniao: 'Marcar reunião', lembrete: 'Criar lembrete', cobrar: 'Cobrar', concluir: 'Concluir', encerrar: 'Encerrar', reabrir: 'Reabrir', ciencia: 'Dar ciência',
  aprovar_prazo: 'Aprovar mais prazo', negar_prazo: 'Negar mais prazo', prazo: 'Mudar o prazo', passar: 'Passar para outra pessoa', apoio: 'Pedir apoio', reuniao_aceitar: 'Aceitar reunião', reuniao_recusar: 'Recusar reunião', reuniao_cancelar: 'Cancelar reunião', comentar: 'Comentar', mensagem: 'Mandar mensagem',
}
const MAXIMO = 1000
const chave = (de) => createHash('sha256').update(de).digest('hex').slice(0, 32)
const nodo = (inst) => admin.database().ref(`instituicoes_extensoes/${inst}/timi_jeitos`)
/** Só letras minúsculas e as marcas: número, arroba de e-mail e nome com maiúscula não entram. */
const moldeOk = (de) => typeof de === 'string' && de.length >= 6 && de.length <= 120 && /^(?:[a-z'-]+|[nd]@|\{[pct]\})(?: (?:[a-z'-]+|[nd]@|\{[pct]\}))*$/.test(de) && /\{[pct]\}/.test(de) && !/\} \{/.test(de)
  && ['p', 'c', 't'].every((x) => de.split(`{${x}}`).length <= 2) && de.split(' ').filter((w) => !w.startsWith('{')).length >= 2
const valido = (v) => Boolean(v && moldeOk(v.de) && Object.prototype.hasOwnProperty.call(FAZ, v.faz))
const todos = async (inst) => Object.values((await nodo(inst).get().catch(() => null))?.val() || {}).filter(valido)

/** Os guardados que podem servir para esta frase. O app confere de novo antes de usar. */
async function parecidos(inst, molde) {
  const m = String(molde || '').slice(0, 200); if (m.length < 6) return []
  // na frase o cartão ainda está escrito: "n@ {c}" serve para "na vacina" e "no mutirão". A pessoa já vem como {p}
  const serve = (de) => new RegExp(`^${de.replace(/\b([nd])@ (?=\{[ct]\})/g, '$1[oa]s? ').replace(/\bpara (?=\{[ct]\})/g, '(?:para|pra|pro|ao)(?: [oa]s?)? ').replace(/\{p\}/g, '\\{p\\}').replace(/\{[ct]\}/g, '.+')}$`).test(m)
  // o molde com mais palavras de verdade vem antes: é o mais certo
  return (await todos(inst)).filter((v) => serve(v.de)).sort((a, b) => b.de.replace(/\{.\}/g, '').length - a.de.replace(/\{.\}/g, '').length).slice(0, 5).map(({ de, faz }) => ({ de, faz }))
}
/** Procura, guarda ou tira um jeito: só pessoa ativa do órgão. */
async function mudar({ u, inst, org, corpo, agora = Date.now() }) {
  const m = (await admin.database().ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  if (!m || m.ativo !== true) throw Object.assign(new Error('Sem acesso a este órgão.'), { codigo: 403 })
  if (typeof corpo?.molde === 'string') return { jeitos: await parecidos(inst, corpo.molde) }
  const v = { de: corpo?.de, faz: corpo?.faz }; if (!valido(v)) return { ok: false }
  const l = nodo(inst).child(chave(v.de))
  if (corpo.tirar === true) { await l.set(null); return { ok: true } }
  if ((await todos(inst)).length >= MAXIMO) return { ok: false }
  await l.set({ ...v, em: agora }); return { ok: true }
}
/** Para o Time ADM, na mesma lista do que ele aprendeu a responder. */
const ditos = { p: '(pessoa)', c: '(cartão)', t: '(assunto)' }
const paraODono = (nos) => Object.values(nos || {}).filter(valido).map((v) => ({ pergunta: v.de.replace(/\{([pct])\}/g, (_, k) => ditos[k]).replace(/([nd])@/g, '$1o'), resposta: `Jeito novo de pedir: ${FAZ[v.faz]}.`, em: Number(v.em) || 0 }))
module.exports = { FAZ, moldeOk, parecidos, mudar, paraODono, chave }
