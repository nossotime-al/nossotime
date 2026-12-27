import { Icone } from '../icones'
import { MODOS, temSala } from '../lib/salaVideo'
import type { ModoReuniao } from '../lib/modelo'
import './onde-reuniao.css'

/** Dono 27/12: ao criar a reunião, a pessoa escolhe presencial, online ou os dois. Online e os dois já criam a sala de vídeo. */
export function OndeReuniao({ valor, mudar, trava }: { valor: ModoReuniao; mudar: (m: ModoReuniao) => void; trava?: boolean }) {
  return (
    <div className="onde-r">
      <div className="onde-ops" role="radiogroup" aria-label="Como vai ser a reunião">
        {MODOS.map((m) => <button key={m.id} type="button" role="radio" aria-checked={valor === m.id} disabled={trava} onClick={() => mudar(m.id)}><Icone n={m.icone} t={22} /><span>{m.nome}</span></button>)}
      </div>
      {temSala(valor) && <p className="onde-dica" role="status"><Icone n="cadeado" t={16} /><span>O link da sala é criado ao salvar. Só entra quem tem login no Nosso Time.</span></p>}
    </div>
  )
}
