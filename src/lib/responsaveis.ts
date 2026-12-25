/*
 * Quem cuida de cada projeto do Plano (dono 23/12: "quando aprovar, já tem que aparecer quem vai ser responsável").
 * Contas puras da escolha (tela: src/telas/Responsaveis.tsx e o segundo passo da aprovação em src/telas/Plano.tsx).
 */
import type { SecretarioInst } from './dados'
import { nomeTipo, podeMarcar, quemFaz, responsaveisDe, type Item, type Membro } from './modelo'

/** Quem pode receber um projeto de quem está aprovando, em ordem de nome. Dono 25/12: quem cria nunca é o responsável, por isso não está na lista. */
export type Pessoa = Membro & { org?: string; org_nome?: string }
export const quemPodeCuidar = (eu: Membro, membros: Membro[], secretarios: SecretarioInst[] = []): Pessoa[] => {
  const daqui: Pessoa[] = membros.filter((m) => m.ativo && !m.dono && m.id !== eu.id && podeMarcar(eu, m)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return [...secretarios.filter((m) => m.id !== eu.id && !daqui.some((x) => x.id === m.id)), ...daqui]
}
/** Alguém cuida deste projeto? Dono 25/12: quem criou não vale como responsável ("sempre outra pessoa"). */
export function temQuemCuide(i: Item): boolean {
  const r = Object.keys(responsaveisDe(i))
  return (r.length ? r : quemFaz(i).map(([id]) => id)).some((id) => id !== i.criador)
}
/** De quem se cobra: quem trabalha no projeto, menos quem cobra. Quem só acompanha não é cobrado. */
export const deQuemCobrar = (i: Item, eu: string) => quemFaz(i).filter(([id]) => id !== eu).map(([, p]) => p.nome)
export const rotuloPessoa = (m: Pessoa) => `${m.nome} (${m.org_nome || m.setor_nome || nomeTipo(m.tipo)})`

const COMUNS = new Set(['diretoria', 'diretor', 'diretora', 'secretaria', 'coordenacao', 'coordenadoria', 'gerencia', 'departamento', 'setor', 'nucleo', 'equipe', 'municipal', 'estadual', 'geral', 'para', 'com', 'das', 'dos'])
const palavras = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMUNS.has(w))
/** Pessoa do setor que a proposta sugere (ex.: "Diretoria de Atenção Primária"). Só quando não há dúvida: uma pessoa só e o nome do setor inteiro bate. */
export function sugerirPessoa(setor: string | undefined, pessoas: Pessoa[]): string {
  const alvo = new Set(palavras(setor ?? ''))
  if (!alvo.size) return ''
  const l = pessoas.filter((m) => { const s = palavras(m.org_nome || m.setor_nome || ''); return s.length > 0 && s.every((w) => alvo.has(w)) })
  return l.length === 1 ? l[0].id : ''
}
