import { perguntarAoTimi } from '../lib/timi'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'

/**
 * No celular não se vê dado público nem se cria meta (dono 28/12: "isso é tarefa de tela grande"). Quem chega por um link antigo ou por um aviso
 * cai aqui e pergunta ao Timi, que dá o número na conversa. Trava: scripts/trava-celular-sem-dados.mjs.
 */
export const ROTAS_DA_TELA_GRANDE = ['dados', 'cobrancas', 'apresentacoes', 'pentefino', 'sala', 'telao']
export function SoNaTelaGrande({ ir }: { ir: (h: string) => void }) {
  return (
    <section className="bloco so-na-grande">
      <Icone n="tv" t={34} />
      <h1>Esta tela abre no computador<Ajuda chave="cel-pc" /></h1>
      <button type="button" className="btn cheio" onClick={() => perguntarAoTimi('')}>Perguntar ao Timi</button>
      <button type="button" className="btn quieto" onClick={() => ir('#painel')}>Voltar ao painel</button>
    </section>
  )
}
