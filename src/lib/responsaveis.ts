/*
 * Quem cuida de cada projeto do Plano (dono 23/12: "quando aprovar, já tem que aparecer quem vai ser responsável").
 * Contas puras da escolha (tela: src/telas/Responsaveis.tsx e o segundo passo da aprovação em src/telas/Plano.tsx).
 */
import type { SecretarioInst } from './dados'
import { nomeTipo, podeCuidar, quemFaz, responsaveisDe, type Item, type Membro } from './modelo'

/** Quem pode receber um projeto de quem está aprovando, em ordem de nome. Dono 25/12: quem cria nunca é o responsável, por isso não está na lista. */
export type Pessoa = Membro & { org?: string; org_nome?: string }
export const quemPodeCuidar = (eu: Membro, membros: Membro[], deFora: SecretarioInst[] = []): Pessoa[] => {
  const nome = (a: Pessoa, b: Pessoa) => a.nome.localeCompare(b.nome, 'pt-BR'), serve = (m: Pessoa) => m.ativo && !m.dono && m.id !== eu.id && podeCuidar(eu, m)
  const daqui: Pessoa[] = membros.filter(serve).sort(nome)
  return [...daqui, ...deFora.filter((m) => serve(m) && !daqui.some((x) => x.id === m.id)).sort((a, b) => a.org_nome.localeCompare(b.org_nome, 'pt-BR') || nome(a, b))]
}
/**
 * Onde o projeto mora (dono 27/12 17h09: pode juntar pessoas de secretarias diferentes). Todos da mesma pasta: nela. Misturado: na pasta de
 * quem criou. Quem é de outra abre pelo índice projetos_fora. '' = a pasta em uso.
 */
export const casaDoProjeto = (ms: Pick<Pessoa, 'org'>[], aqui: string): string => {
  const casas = [...new Set(ms.map((m) => m.org || aqui))]
  return casas.length === 1 && casas[0] !== aqui ? casas[0] : ''
}
/** "Paula", "Paula e José", "Paula, José e Rita". */
export const listaNomes = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
/** Alguém cuida deste projeto? Dono 25/12: quem criou não vale como responsável ("sempre outra pessoa"). */
export function temQuemCuide(i: Item): boolean {
  const r = Object.keys(responsaveisDe(i))
  return (r.length ? r : quemFaz(i).map(([id]) => id)).some((id) => id !== i.criador)
}
/** De quem se cobra: quem trabalha no projeto, menos quem cobra. Quem só acompanha não é cobrado. */
export const deQuemCobrar = (i: Item, eu: string) => quemFaz(i).filter(([id]) => id !== eu).map(([, p]) => p.nome)
/** O nome no botão Cobrar (dono 28/12: "só está focando em cobrar o José, sendo que existe mais responsáveis"): todos, pelo primeiro nome; muitos, a conta. */
export const quemCobrar = (nomes: string[]) => { const l = nomes.map((n) => n.trim().split(/[ ,(]/)[0]).filter(Boolean); return !l.length ? 'a equipe' : l.length > 3 ? `os ${l.length} responsáveis` : listaNomes(l) }
export const ondeTrabalha = (m: Pessoa) => m.org_nome || m.setor_nome || nomeTipo(m.tipo)

const COMUNS = new Set(['diretoria', 'diretor', 'diretora', 'secretaria', 'coordenacao', 'coordenadoria', 'gerencia', 'departamento', 'setor', 'nucleo', 'equipe', 'municipal', 'estadual', 'geral', 'para', 'com', 'das', 'dos'])
const palavras = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMUNS.has(w))
/** Pessoa do setor que a proposta sugere (ex.: "Diretoria de Atenção Primária"). Só quando não há dúvida: uma pessoa só e o nome do setor inteiro bate. */
export function sugerirPessoa(setor: string | undefined, pessoas: Pessoa[]): string {
  const alvo = new Set(palavras(setor ?? ''))
  if (!alvo.size) return ''
  const l = pessoas.filter((m) => { const s = palavras(m.org_nome || m.setor_nome || ''); return s.length > 0 && s.every((w) => alvo.has(w)) })
  return l.length === 1 ? l[0].id : ''
}
