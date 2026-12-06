import { mudarPainel, useMeuPainel } from '../lib/meuPainel'
import { PADRAO_BLOQUEIO, useDispositivo, type Dispositivo } from '../lib/bloqueio'
import { Icone } from '../icones'
import { pedirSenha } from './PedirSenha'

/*
 * Bloqueio de tela. B3-20 (dono 06/12): a senha de 6 dígitos é pedida tanto para TRAVAR quanto para
 * DESTRAVAR. No celular não existe a opção: a tela do celular já é própria e fica sempre na arrumação normal.
 */
const OPC: { id: Exclude<Dispositivo, 'celular'>; icone: string; t: string; s: string }[] = [
  { id: 'tablet', icone: 'celular', t: 'Tablet', s: 'Tablet com toque' },
  { id: 'computador', icone: 'sala', t: 'Computador e telão', s: 'Notebook, monitor e TV' },
]

export function BloqueioTela({ fechar }: { fechar: () => void }) {
  const cfg = useMeuPainel()
  const agora = useDispositivo()
  const travado = (d: Dispositivo) => cfg.bloqueio?.[d] ?? PADRAO_BLOQUEIO[d]
  const trocar = async (d: Exclude<Dispositivo, 'celular'>, nome: string) => {
    const vai = !travado(d)
    if (!(await pedirSenha(`${vai ? 'Travar' : 'Destravar'} a tela no ${nome.toLowerCase()}`))) return
    mudarPainel((x) => ({ ...x, bloqueio: { ...PADRAO_BLOQUEIO, ...(x.bloqueio ?? {}), [d]: vai } }))
  }
  return (
    <div className="lixo-fundo" onClick={fechar}>
      <div className="lixo-caixa" role="dialog" aria-modal="true" aria-label="Bloqueio de tela" onClick={(e) => e.stopPropagation()}>
        <div className="lixo-t"><b className="bq-tit"><Icone n="cadeado" t={20} />Bloqueio de tela</b><button onClick={fechar} aria-label="Fechar"><Icone n="fechar" t={18} /></button></div>
        <p className="lixo-dica">Onde a tela fica travada, ninguém arrasta blocos, muda altura ou vira página deslizando sem querer. Para travar e para destravar, pede a sua senha de 6 dígitos.{agora !== 'celular' && <> Você está agora no: <b>{OPC.find((o) => o.id === agora)?.t}</b>.</>}</p>
        {OPC.map((o) => (
          <button key={o.id} className="fo-l bq-op" role="switch" aria-checked={travado(o.id)} onClick={() => void trocar(o.id, o.t)}>
            <span className="bq-nome"><Icone n={o.icone} t={20} /><span><b>{o.t}</b><small>{o.s}</small></span></span>
            <i className={'bq-chave' + (travado(o.id) ? ' on' : '')} aria-hidden="true"><Icone n={travado(o.id) ? 'cadeado' : 'cadeado-aberto'} t={14} />{travado(o.id) ? 'Travado' : 'Pode mexer'}</i>
          </button>
        ))}
        <p className="lixo-dica">No celular não há bloqueio: a tela do celular já é feita para ele e fica sempre na arrumação normal.</p>
      </div>
    </div>
  )
}
