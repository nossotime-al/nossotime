import { mudarPainel, useMeuPainel } from '../lib/meuPainel'
import { PADRAO_BLOQUEIO, useDispositivo, type Dispositivo } from '../lib/bloqueio'

const OPC: { id: Dispositivo; t: string; s: string }[] = [
  { id: 'celular', t: '📱 Celular', s: 'Tela pequena: o painel fica sempre na arrumação normal' },
  { id: 'tablet', t: '📲 Tablet', s: 'Tablet com toque' },
  { id: 'computador', t: '🖥️ Computador e telão', s: 'Notebook, monitor e TV' },
]

export function BloqueioTela({ fechar }: { fechar: () => void }) {
  const cfg = useMeuPainel()
  const agora = useDispositivo()
  const travado = (d: Dispositivo) => cfg.bloqueio?.[d] ?? PADRAO_BLOQUEIO[d]
  const trocar = (d: Dispositivo) => mudarPainel((x) => ({ ...x, bloqueio: { ...PADRAO_BLOQUEIO, ...(x.bloqueio ?? {}), [d]: !travado(d) } }))
  return (
    <div className="lixo-fundo" onClick={fechar}>
      <div className="lixo-caixa" role="dialog" aria-modal="true" aria-label="Bloqueio de tela" onClick={(e) => e.stopPropagation()}>
        <div className="lixo-t"><b>🔒 Bloqueio de tela</b><button onClick={fechar} aria-label="Fechar">✕</button></div>
        <p className="lixo-dica">Onde a tela fica travada, ninguém arrasta blocos, muda altura ou vira página deslizando sem querer. Você está agora no: <b>{OPC.find((o) => o.id === agora)?.t}</b>.</p>
        {OPC.map((o) => (
          <button key={o.id} className="fo-l bq-op" role="switch" aria-checked={travado(o.id)} onClick={() => trocar(o.id)}>
            <span><b>{o.t}</b><small>{o.s}</small></span>
            <i className={'bq-chave' + (travado(o.id) ? ' on' : '')} aria-hidden="true">{travado(o.id) ? '🔒 Travado' : '✋ Pode mexer'}</i>
          </button>
        ))}
      </div>
    </div>
  )
}
