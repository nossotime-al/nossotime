/*
 * O que os Cartões fazem, à mão também nas cenas das páginas 1 a 3 (dono 24/12 9h20: "eu não pedi para tirar o que tinha").
 * A mesa (MesaEditavel) oferece; Estrada, Origem, Um por vez, Palco, Mural e Índice só mostram os botões.
 */
import { createContext, useContext, type ReactNode } from 'react'

export type Ferramentas = {
  /** a sequência inteira: 1, 2, 3, Central, Contratos (pente-fino) e as faixas de dados */ paginas: ReactNode
  adicionar: () => void
  /** Banco do painel; ausente para quem não tem banco ou com a tela travada */ banco?: () => void
  /** página 1: mostra os blocos da pessoa por cima da Estrada, da Origem ou do Um por vez */ verBlocos?: () => void
  /** quantos blocos a página tem */ quantos: number
  /** cor, página, ordem e tirar; ausente com a tela travada */ arrumar?: (id: string) => void
  /** Foco ligado no Banco: só o que pede ação */ sairDoFoco?: () => void
}
const Ctx = createContext<Ferramentas | null>(null)
export const FerramentasDaCena = Ctx.Provider
export const useFerramentas = () => useContext(Ctx)
