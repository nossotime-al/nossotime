import type { KeyboardEvent, MouseEvent } from 'react'
import { listaCartoes, type EtapaV } from './etapas'
import type { Anexo, Item, Registro } from './modelo'
import { abrirFilme, momento, type Cena, type Filme, type Tom } from './filmeVistoria'

/*
 * As fotos do Nosso Time no mesmo modelo das fotos dos relatórios do Time em Campo (dono 27/12): tocou numa foto de comando, tarefa,
 * etapa, reunião, chamado ou relatório, ela abre em tela cheia, no layout escolhido, com o que é, quem mandou e quando.
 * Quem mostra é a mesma tela da vistoria (src/telas/CinemaVistoria.tsx). Aqui só se monta a lista de fotos.
 */
export type FotoNossa = { url: string; /** o que é a foto: "Avanço", "Antes", o nome do ambiente */ onde: string; texto?: string; quando?: number; /** o dia já escrito, quando não há o horário em número */ dia?: string; quem?: string; tom?: Tom; situacao?: string }
/** De onde as fotos são. nota = a situação, na cor de tom. */
export type DeOnde = { chave?: string; nome: string; sub?: string; nota?: string; tom?: Tom }

export const ehFoto = (a: { tipo?: string; nome?: string }) => /^image\//.test(a.tipo ?? '') || /\.(jpe?g|png|webp|gif|heic)$/i.test(a.nome ?? '')
const unicas = (l: FotoNossa[]) => [...new Map([...l].reverse().map((f) => [f.url, f])).values()].reverse()

export function filmeDasFotos(fotos: FotoNossa[], de: DeOnde): Filme {
  const l = unicas(fotos), datas = l.flatMap((f) => f.quando ?? []), ultima = datas.length ? momento(Math.max(...datas))! : ''
  const cenas: Cena[] = l.map((f) => ({ id: f.url, url: f.url, ambiente: f.onde, situacao: f.situacao, tom: f.tom ?? 'azul', texto: f.texto?.trim() || undefined, quando: f.dia ?? momento(f.quando), quem: f.quem }))
  return { chave: de.chave ?? de.nome, nome: de.nome, sub: de.sub ?? '', data: ultima.slice(0, 10), nota: de.nota ?? '', tom: de.tom ?? 'azul', resumo: '', cenas, fotos: l.length, livre: ultima && `Última foto em ${ultima}` }
}
/** Lista de anexos sem dono conhecido (conversa, lembrete, reunião): a foto com o nome de onde ela está. */
export const filmeDosAnexos = (l: Anexo[], de: DeOnde) => filmeDasFotos(l.filter(ehFoto).map((a) => ({ url: a.url, onde: 'Foto anexada' })), de)

const TIPO: Partial<Record<Registro['tipo'], string>> = { progresso: 'Avanço', parte_pct: 'Avanço', parte: 'Parte entregue', entrega: 'Entrega', etapa: 'Etapa concluída', fechamento: 'Conclusão', comentario: 'Comentário', cobranca: 'Cobrança', apoio: 'Pedido de apoio', rejeicao: 'Recusa' }
const SITUACAO: Record<string, [string, Tom]> = { aberto: ['Em aberto', 'azul'], andamento: ['Em andamento', 'azul'], resolvido: ['Resolvido', 'verde'], rejeitado: ['Recusado', 'verm'], cancelado: ['Cancelado', 'ouro'] }

const das = (l: Anexo[] | undefined, f: Omit<FotoNossa, 'url'>) => (l ?? []).filter(ehFoto).map((a) => ({ ...f, url: a.url }))
const fotosDaEtapa = (e: EtapaV) => das(e.feito?.prova?.anexos, { onde: e.texto, situacao: 'Etapa concluída', tom: 'verde', texto: e.feito?.prova?.texto, quando: e.feito?.em, quem: e.feito?.nome })
/** A prova de uma etapa: as fotos que a pessoa mandou ao concluir. */
export const filmeDaEtapa = (e: EtapaV) => filmeDasFotos(fotosDaEtapa(e), { nome: e.texto, sub: e.feito?.nome, nota: 'Etapa concluída', tom: 'verde' })

/** Todas as fotos de um comando ou tarefa, na ordem em que chegaram: avanços, entregas, etapas e a conclusão. */
export function fotosDoComando(i: Item): FotoNossa[] {
  return unicas([
    // a etapa e a conclusão dizem mais do que o registro da mesma foto
    ...listaCartoes(i.etapas).flatMap((c) => c.etapas).flatMap(fotosDaEtapa),
    ...das(i.fechamento?.anexos, { onde: 'Conclusão', tom: 'verde', texto: i.fechamento?.texto, quando: i.fechamento?.em, quem: i.fechamento?.nome }),
    ...Object.values(i.registros ?? {}).flatMap((r) => das(r.anexos, { onde: TIPO[r.tipo] ?? 'Foto anexada', tom: r.tipo === 'fechamento' || r.tipo === 'etapa' ? 'verde' : 'azul', texto: r.texto, quando: r.em, quem: r.nome })),
  ]).sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0))
}
export function filmeDoComando(i: Item): Filme {
  const [nota, tom] = i.status !== 'resolvido' && i.status !== 'rejeitado' && i.status !== 'cancelado' && i.prazo < Date.now() ? (['Atrasado', 'verm'] as [string, Tom]) : SITUACAO[i.status] ?? ['', 'azul']
  return filmeDasFotos(fotosDoComando(i), { chave: i.id, nome: i.titulo, sub: i.tipo === 'comando' ? 'Comando' : 'Tarefa', nota, tom })
}

export type ChamadoComFotos = { unidade_nome?: string; ambiente?: string; categoria_problema?: string; status?: string; aberto_em?: number; resolvido_em?: number; resolvido_por_nome?: string; foto_antes?: { url?: string }; foto_depois?: { url?: string } }
/** O antes e o depois de um chamado das unidades. */
export function filmeDoChamado(c: ChamadoComFotos, chave?: string): Filme {
  const foi = c.status === 'resolvido', fotos: FotoNossa[] = []
  if (c.foto_antes?.url) fotos.push({ url: c.foto_antes.url, onde: 'Antes', tom: 'verm', texto: c.categoria_problema, quando: c.aberto_em })
  if (c.foto_depois?.url) fotos.push({ url: c.foto_depois.url, onde: 'Depois', tom: 'verde', texto: c.categoria_problema, quando: c.resolvido_em, quem: c.resolvido_por_nome })
  return filmeDasFotos(fotos, { chave, nome: c.unidade_nome || 'Chamado da unidade', sub: c.ambiente, nota: foi ? 'Resolvido' : 'Em aberto', tom: foi ? 'verde' : 'ouro' })
}

/** Abre nesta foto. Se não houver tela para mostrar, devolve false e o link da foto segue valendo. */
export function abrirNaFoto(titulo: string, filmes: Filme[], url?: string): boolean {
  const com = filmes.filter((f) => f.cenas.length), tem = com.find((f) => f.cenas.some((c) => c.id === url))
  return com.length > 0 && (!url || !!tem) && abrirFilme({ titulo, filmes: com, chave: tem?.chave, cena: url ? (c) => c.id === url : undefined })
}
/** Para o link de uma foto: o toque abre em tela cheia; abrir em outra aba (Ctrl, botão do meio) continua como sempre. */
export const noToque = (abrir: () => boolean) => (e: MouseEvent) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || !abrir()) return
  e.preventDefault(); e.stopPropagation()
}
/** Foto que mora dentro de uma linha que já leva a outro lugar: a foto abre a foto, a linha continua levando. */
export const fotoClicavel = (rotulo: string, abrir: () => boolean) => ({
  role: 'button', tabIndex: 0, 'aria-label': rotulo, title: rotulo, onClick: noToque(abrir),
  onKeyDown: (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && abrir()) { e.preventDefault(); e.stopPropagation() } },
})
