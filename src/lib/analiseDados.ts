/*
 * Gravações da análise da meta (dono 27/12, modelo A). As contas ficam em src/lib/analiseMeta.ts; quem escreve o texto é o servidor
 * (functions/analise-meta.js) e só o chefe pede, muda, apaga ou manda para o projeto (scripts/regras.mjs confere de novo).
 */
import { push, update } from 'firebase/database'
import { contasDoTexto, type Analise, type Previsao, type Sugestao, type TextoAnalise } from './analiseMeta'
import { avisarNoItem, escreverAnalise, noDe, perguntarDaMeta, registrar } from './dados'
import { porTarefas } from './etapaDados'
import { genteDo } from './etapaTime'
import { limpo, no, ORG } from './firebase'
import type { Item, Membro } from './modelo'
import { mudarMeta, type Plano } from './plano'

/** Pede o texto e guarda. O que o chefe tinha mudado dá lugar ao texto novo. */
export async function pedirAnalise(p: Plano, eu: Membro, v: Previsao | null) {
  const t = await escreverAnalise(p.id, contasDoTexto(v))
  await mudarMeta(p.id, { analise: limpo({ ...t, em: Date.now(), por: eu.id, quem: eu.nome.slice(0, 120) }) })
}
export const mudarAnalise = (p: Plano, eu: Membro, a: Analise | null, t: TextoAnalise) =>
  mudarMeta(p.id, { analise: limpo({ ...t, em: a?.em ?? Date.now(), por: a?.por || eu.id, quem: (a?.quem || eu.nome).slice(0, 120), mudou: Date.now() }) })
export const apagarAnalise = (p: Plano) => mudarMeta(p.id, { analise: null })
export const perguntar = (p: Plano, v: Previsao | null, pergunta: string) => perguntarDaMeta(p.id, contasDoTexto(v), pergunta).then((r) => r.resposta)

/** Manda as mudanças para dentro do projeto, à vista de toda a equipe, e avisa cada responsável. */
export async function mandarParaProjetos(itens: Item[], eu: Membro, linhas: string[]) {
  const l = linhas.map((t) => t.trim().slice(0, 200)).filter(Boolean), em = Date.now()
  if (!l.length || !itens.length) throw new Error('Escolha o que mandar e para qual projeto.')
  for (const i of itens) {
    const novas = Object.fromEntries(l.map((texto, k) => [`sugestoes/${push(no('x')).key!}`, { em: em + k, uid: eu.id, nome: eu.nome.slice(0, 120), texto }]))
    await registrar(i, eu, { tipo: 'comentario', texto: `${l.length === 1 ? 'Sugestão' : 'Sugestões'} da análise da meta: ${l.join('; ')}.` }, novas)
    for (const g of genteDo(i)) if (g.id !== eu.id) avisarNoItem(i, g.id, `Sugestão para o projeto: ${i.titulo}`, l.join('; '))
  }
}
const pegou = (eu: Membro) => ({ uid: eu.id, nome: eu.nome, em: Date.now() })
/** A sugestão vira tarefa de quem tocou. */
export async function levarSugestao(item: Item, eu: Membro, s: Sugestao & { id: string }, cartao: string) {
  await porTarefas(item, eu, cartao, s.texto.replace(/;/g, ','))
  await jaResolvemos(item, eu, s.id)
}
export const jaResolvemos = (item: Item, eu: Membro, id: string) => update(noDe(item.org, 'itens', item.id), { [`sugestoes/${id}/pegou`]: pegou(eu), atualizado_em: Date.now() })
export const tirarSugestao = (item: Item, id: string) => update(noDe(item.org, 'itens', item.id), { [`sugestoes/${id}`]: null, atualizado_em: Date.now() })

/** Os textos que o chefe mudou na apresentação. Vazio volta ao texto de antes. */
export const guardarApresentacao = (pid: string, slide: string, t: { a?: string; b?: string } | null, org = ORG, fase?: string) =>
  update(noDe(org, 'planos', pid), { [`${fase ? `fases/${fase}/` : ''}apresentacao/${slide}`]: t && limpo({ a: t.a?.trim().slice(0, 200) || undefined, b: t.b?.trim().slice(0, 600) || undefined }) })
