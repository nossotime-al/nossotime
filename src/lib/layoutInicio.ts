/*
 * Layout da página principal (dono 24/12: "vai ter vários layouts", para o app não ser enjoativo com uma cara só).
 * Estrada é o padrão; Cartões é o painel de antes, com tudo como estava. A escolha fica neste aparelho.
 */
import { useEffect, useState } from 'react'

/** Os layouts são da tela grande. No celular, também deitado, cada página é a de sempre (dono 24/12 10h43: "não muda nada, não se altera nada"). */
export const telaDeCelular = () => typeof window !== 'undefined' && (window.innerWidth < 700 || (Boolean(window.matchMedia?.('(pointer: coarse)').matches) && Math.min(window.innerWidth, window.innerHeight) < 500))

export type LayoutInicio = 'estrada' | 'origem' | 'um' | 'orbita' | 'degraus' | 'cidade' | 'capa' | 'palco' | 'mural' | 'indice' | 'cartoes'
export const LAYOUTS_INICIO: { id: LayoutInicio; nome: string; dica: string }[] = [
  { id: 'estrada', nome: 'Estrada', dica: 'O tempo vem na sua direção' },
  { id: 'origem', nome: 'Origem', dica: 'De onde vem cada atraso' },
  { id: 'um', nome: 'Um por vez', dica: 'Só o que decidir agora' },
  { id: 'orbita', nome: 'Órbita', dica: 'O comando de agora no centro, os outros em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'O que venceu primeiro no degrau mais alto' },
  { id: 'cidade', nome: 'Cidade', dica: 'Cada comando é um prédio, o de agora na frente' },
  { id: 'capa', nome: 'Capa', dica: 'O seu dia na manchete, os comandos embaixo' },
  { id: 'palco', nome: 'Palco', dica: 'Um bloco seu no centro, os outros em volta' },
  { id: 'mural', nome: 'Mural', dica: 'Todos os seus blocos de uma vez' },
  { id: 'indice', nome: 'Índice', dica: 'Os nomes de um lado, o bloco grande do outro' },
  { id: 'cartoes', nome: 'Cartões', dica: 'O painel com todos os blocos' },
]
/** Layouts da página 1 que mostram os blocos da pessoa (os mesmos dos Cartões), só no computador. */
export const comBlocos = (l: LayoutInicio): l is 'palco' | 'mural' | 'indice' => l === 'palco' || l === 'mural' || l === 'indice'
/** Layouts da página 1 em que cada comando é um número da cena, como nos dados públicos. */
export const comNumeros = (l: LayoutInicio): l is 'orbita' | 'degraus' | 'cidade' | 'capa' => l === 'orbita' || l === 'degraus' || l === 'cidade' || l === 'capa'
export const LAYOUT_PADRAO: LayoutInicio = 'estrada'
const CHAVE = 'nt-layout-inicio'

export function lerLayoutInicio(): LayoutInicio {
  try { const v = localStorage.getItem(CHAVE); return LAYOUTS_INICIO.some((l) => l.id === v) ? (v as LayoutInicio) : LAYOUT_PADRAO } catch { return LAYOUT_PADRAO }
}
export function escolherLayoutInicio(l: LayoutInicio) {
  try { localStorage.setItem(CHAVE, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE, { detail: l }))
}
export function useLayoutInicio(): LayoutInicio {
  const [l, setL] = useState(lerLayoutInicio)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutInicio>).detail); addEventListener(CHAVE, f); return () => removeEventListener(CHAVE, f) }, [])
  return telaDeCelular() ? 'cartoes' : l
}

/* Páginas 2 e 3: os blocos que a própria pessoa escolheu, na mesma pegada. Cartões também é o painel de antes. */
export type LayoutPaginas = 'palco' | 'mural' | 'indice' | 'origem' | 'orbita' | 'degraus' | 'cidade' | 'capa' | 'cartoes'
export const LAYOUTS_PAGINAS: { id: LayoutPaginas; nome: string; dica: string }[] = [
  { id: 'palco', nome: 'Palco', dica: 'Um bloco no centro, os outros em volta' },
  { id: 'mural', nome: 'Mural', dica: 'Todos de uma vez, sem rolar' },
  { id: 'indice', nome: 'Índice', dica: 'Os nomes de um lado, o bloco grande do outro' },
  { id: 'origem', nome: 'Origem', dica: 'Todos de um lado, ligados ao bloco grande' },
  { id: 'orbita', nome: 'Órbita', dica: 'Um no centro, os outros girando em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'Um no alto, os outros descendo' },
  { id: 'cidade', nome: 'Cidade', dica: 'Os blocos numa rua, um grande no meio' },
  { id: 'capa', nome: 'Capa', dica: 'Um bloco na manchete, os outros em colunas' },
  { id: 'cartoes', nome: 'Cartões', dica: 'As três colunas, para arrumar os blocos' },
]
export const LAYOUT_PAGINAS_PADRAO: LayoutPaginas = 'palco'
const CHAVE_PAGINAS = 'nt-layout-paginas'

export function lerLayoutPaginas(): LayoutPaginas {
  try { const v = localStorage.getItem(CHAVE_PAGINAS); return LAYOUTS_PAGINAS.some((l) => l.id === v) ? (v as LayoutPaginas) : LAYOUT_PAGINAS_PADRAO } catch { return LAYOUT_PAGINAS_PADRAO }
}
export function escolherLayoutPaginas(l: LayoutPaginas) {
  try { localStorage.setItem(CHAVE_PAGINAS, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_PAGINAS, { detail: l }))
}
export function useLayoutPaginas(): LayoutPaginas {
  const [l, setL] = useState(lerLayoutPaginas)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutPaginas>).detail); addEventListener(CHAVE_PAGINAS, f); return () => removeEventListener(CHAVE_PAGINAS, f) }, [])
  return telaDeCelular() ? 'cartoes' : l
}

/* Dados públicos: o número em cena. Página é a tela de antes, inteira; ela também abre ao lado, por cima da cena. */
export type LayoutDados = 'nascente' | 'historia' | 'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa' | 'pagina'
export const LAYOUTS_DADOS: { id: LayoutDados; nome: string; dica: string }[] = [
  { id: 'nascente', nome: 'Nascente', dica: 'O número principal e o que sai dele' },
  { id: 'historia', nome: 'História', dica: 'Um número por vez, com o caminho dele' },
  { id: 'numeros', nome: 'Números', dica: 'Todos os números grandes, lado a lado' },
  { id: 'origem', nome: 'Origem', dica: 'Todos ligados ao principal' },
  { id: 'mural', nome: 'Mural', dica: 'A parede inteira em painéis' },
  { id: 'orbita', nome: 'Órbita', dica: 'O principal no centro, os outros em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'O principal no alto, os outros descendo' },
  { id: 'cidade', nome: 'Cidade', dica: 'Cada número é um prédio, com as janelas acesas' },
  { id: 'capa', nome: 'Capa', dica: 'O número principal na manchete' },
  { id: 'pagina', nome: 'Página', dica: 'Tudo escrito, com tabelas e gráficos' },
]
export const LAYOUT_DADOS_PADRAO: LayoutDados = 'nascente'
const CHAVE_DADOS = 'nt-layout-dados'

export function lerLayoutDados(): LayoutDados {
  try { const v = localStorage.getItem(CHAVE_DADOS); return LAYOUTS_DADOS.some((l) => l.id === v) ? (v as LayoutDados) : LAYOUT_DADOS_PADRAO } catch { return LAYOUT_DADOS_PADRAO }
}
export function escolherLayoutDados(l: LayoutDados) {
  try { localStorage.setItem(CHAVE_DADOS, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_DADOS, { detail: l }))
}
export function useLayoutDados(): LayoutDados {
  const [l, setL] = useState(lerLayoutDados)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutDados>).detail); addEventListener(CHAVE_DADOS, f); return () => removeEventListener(CHAVE_DADOS, f) }, [])
  return telaDeCelular() ? 'pagina' : l
}

/* Pente-fino: o dinheiro passa pelo pente e o que ele segura aparece. Painel é a tela de antes, inteira. */
export type LayoutPente = 'pente' | 'historia' | 'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa' | 'pagina'
export const LAYOUTS_PENTE: { id: LayoutPente; nome: string; dica: string }[] = [
  { id: 'pente', nome: 'O pente', dica: 'O dinheiro passa e os casos aparecem' },
  { id: 'historia', nome: 'Caso a caso', dica: 'Um por vez, com o mês a mês dele' },
  { id: 'numeros', nome: 'Valores', dica: 'Todos os valores grandes, lado a lado' },
  { id: 'origem', nome: 'Origem', dica: 'Cada caso ligado ao total' },
  { id: 'mural', nome: 'Mural', dica: 'A parede inteira em painéis' },
  { id: 'orbita', nome: 'Órbita', dica: 'O maior no centro, os outros em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'O maior no alto, os outros descendo' },
  { id: 'cidade', nome: 'Cidade', dica: 'Cada caso é um prédio, o dinheiro acende as janelas' },
  { id: 'capa', nome: 'Capa', dica: 'O maior caso na manchete' },
  { id: 'pagina', nome: 'Painel', dica: 'Listas, busca, período e filtros' },
]
export const LAYOUT_PENTE_PADRAO: LayoutPente = 'pente'
const CHAVE_PENTE = 'nt-layout-pente'

export function lerLayoutPente(): LayoutPente {
  try { const v = localStorage.getItem(CHAVE_PENTE); return LAYOUTS_PENTE.some((l) => l.id === v) ? (v as LayoutPente) : LAYOUT_PENTE_PADRAO } catch { return LAYOUT_PENTE_PADRAO }
}
export function escolherLayoutPente(l: LayoutPente) {
  try { localStorage.setItem(CHAVE_PENTE, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_PENTE, { detail: l }))
}
export function useLayoutPente(): LayoutPente {
  const [l, setL] = useState(lerLayoutPente)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutPente>).detail); addEventListener(CHAVE_PENTE, f); return () => removeEventListener(CHAVE_PENTE, f) }, [])
  return telaDeCelular() ? 'pagina' : l
}

/* Apresentações de reunião: o padrão de sempre continua sendo o padrão (dono 23/12 23h41); os outros são escolha. */
export type LayoutApres = 'padrao' | 'caminho' | 'parede' | 'manchete' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa'
export const LAYOUTS_APRES: { id: LayoutApres; nome: string; dica: string }[] = [
  { id: 'padrao', nome: 'De sempre', dica: 'A apresentação que você já conhece' },
  { id: 'caminho', nome: 'O caminho', dica: 'A reunião anda por uma fita, parada por parada' },
  { id: 'parede', nome: 'A parede', dica: 'Um assunto grande e os outros ao lado' },
  { id: 'manchete', nome: 'Manchete', dica: 'Uma frase ou um número na tela toda' },
  { id: 'origem', nome: 'Origem', dica: 'Os assuntos levam ao de agora' },
  { id: 'mural', nome: 'Mural', dica: 'O assunto de agora num painel cheio' },
  { id: 'orbita', nome: 'Órbita', dica: 'Os assuntos giram, o de agora ao lado' },
  { id: 'degraus', nome: 'Degraus', dica: 'A reunião sobe um degrau por assunto' },
  { id: 'cidade', nome: 'Cidade', dica: 'A rua acende, um prédio por assunto' },
  { id: 'capa', nome: 'Capa', dica: 'Cada assunto é a manchete da capa' },
]
export const LAYOUT_APRES_PADRAO: LayoutApres = 'padrao'
const CHAVE_APRES = 'nt-layout-apres'

export function lerLayoutApres(): LayoutApres {
  try { const v = localStorage.getItem(CHAVE_APRES); return LAYOUTS_APRES.some((l) => l.id === v) ? (v as LayoutApres) : LAYOUT_APRES_PADRAO } catch { return LAYOUT_APRES_PADRAO }
}
export function escolherLayoutApres(l: LayoutApres) {
  try { localStorage.setItem(CHAVE_APRES, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_APRES, { detail: l }))
}
export function useLayoutApres(): LayoutApres {
  const [l, setL] = useState(lerLayoutApres)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutApres>).detail); addEventListener(CHAVE_APRES, f); return () => removeEventListener(CHAVE_APRES, f) }, [])
  return telaDeCelular() ? 'padrao' : l
}

/* Metas da Central: a régua de sempre é o padrão oficial e não muda (dono 24/12 1h21); os outros só como opção. */
export type LayoutCentral = 'regua' | 'nascente' | 'historia' | 'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa'
export const LAYOUTS_CENTRAL: { id: LayoutCentral; nome: string; dica: string }[] = [
  { id: 'regua', nome: 'A régua', dica: 'Todas as metas no tempo, até o prazo' },
  { id: 'nascente', nome: 'Nascente', dica: 'Uma meta grande, as outras saem dela' },
  { id: 'historia', nome: 'Uma por vez', dica: 'O caminho do número até a meta' },
  { id: 'numeros', nome: 'Números', dica: 'Todas as metas grandes, lado a lado' },
  { id: 'origem', nome: 'Origem', dica: 'Todas ligadas à meta principal' },
  { id: 'mural', nome: 'Mural', dica: 'A parede inteira de metas' },
  { id: 'orbita', nome: 'Órbita', dica: 'Uma meta no centro, as outras em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'A principal no alto, as outras descendo' },
  { id: 'cidade', nome: 'Cidade', dica: 'Cada meta é um prédio que vai acendendo' },
  { id: 'capa', nome: 'Capa', dica: 'A meta principal na manchete' },
]
export const LAYOUT_CENTRAL_PADRAO: LayoutCentral = 'regua'
const CHAVE_CENTRAL = 'nt-layout-central'

export function lerLayoutCentral(): LayoutCentral {
  try { const v = localStorage.getItem(CHAVE_CENTRAL); return LAYOUTS_CENTRAL.some((l) => l.id === v) ? (v as LayoutCentral) : LAYOUT_CENTRAL_PADRAO } catch { return LAYOUT_CENTRAL_PADRAO }
}
export function escolherLayoutCentral(l: LayoutCentral) {
  try { localStorage.setItem(CHAVE_CENTRAL, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_CENTRAL, { detail: l }))
}
export function useLayoutCentral(): LayoutCentral {
  const [l, setL] = useState(lerLayoutCentral)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutCentral>).detail); addEventListener(CHAVE_CENTRAL, f); return () => removeEventListener(CHAVE_CENTRAL, f) }, [])
  return l
}
