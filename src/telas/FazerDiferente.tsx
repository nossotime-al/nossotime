import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { fazerDiferente, type TipoApres, type Visual } from '../lib/diferente'
import './diferente.css'

/** Os dois botões de toda apresentação: mudar o visual (nunca igual ao anterior) e voltar ao padrão. */
export function FazerDiferente({ tipo, visual, mudar, classe = '' }: { tipo: TipoApres; visual: Visual | null; mudar: (v: Visual | null) => void; classe?: string }) {
  return <>
    <button type="button" className={classe} onClick={(e) => { mudar(fazerDiferente(tipo)); e.currentTarget.blur() }} title="Muda as cores, a letra, o arranjo e o movimento. Cada vez sai um que ainda não passou."><Icone n="trocar" t={16} /><span className="tx">{visual ? 'Outro diferente' : 'Fazer diferente'}</span><Ajuda chave="g2-fazer-diferente" /></button>
    {visual && <button type="button" className={classe} onClick={(e) => { mudar(null); e.currentTarget.blur() }}><span className="tx">Voltar ao padrão</span></button>}
  </>
}
