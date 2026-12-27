/*
 * Autorizar o Muse da Meta a ler o que a pessoa vê no Nosso Time, e desligar (dono 26/12). Página própria, sem as barras do app.
 */
import { useEffect, useState } from 'react'
import { autorizarMuse, desligarMuse, esquecerPedido, pedidoDoMuse, situacaoMuse } from '../lib/muse'
import { emEspelho } from '../lib/espelho'
import { quando } from '../lib/modelo'
import { Marca } from './fone/Completa'
import timi from '../assets/timi/timi.webp'
import './ligar-muse.css'

export function LigarMuse({ sair }: { sair: () => void }) {
  const [pedido] = useState(pedidoDoMuse), [ligacoes, setLigacoes] = useState<{ em: number; usado: number }[] | null>(null)
  const [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false), espelho = emEspelho()
  useEffect(() => { if (!pedido && !espelho) situacaoMuse().then(setLigacoes, (e: Error) => setErro(e.message)) }, [pedido, espelho])
  const fazer = (f: () => Promise<void>) => { setOcupado(true); setErro(''); f().catch((e: Error) => { setErro(e.message); setOcupado(false) }) }
  const fechar = () => { esquecerPedido(); sair() }
  const ultima = Math.max(0, ...(ligacoes ?? []).map((l) => l.usado || l.em))
  return (
    <main className="lm">
      <Marca className="lm-marca" />
      <div className="lm-meio">
        <img src={timi} alt="" className="lm-timi" />
        <h1>{espelho ? 'Aqui não dá para ligar o Muse' : pedido ? <>O Muse pode ler <em>seu Nosso Time?</em></> : ligacoes?.length ? <>O Muse <em>está ligado</em></> : 'Muse da Meta'}</h1>
        {espelho ? <p>Você está dentro da conta de outra pessoa. Só ela pode ligar o Muse.</p> : pedido ? <>
          <p>Só ler, e só o que você já vê: comandos, reuniões, atas e lembretes. Ele não envia nem apaga nada.</p>
          <p className="lm-nota">O que ele ler passa pela sua conta do Muse, na Meta. Continue só se você tocou em Conectar no Muse agora.</p>
        </> : ligacoes?.length ? <p>Ele lê o que você vê aqui. Usado por último em {quando(ultima)}.</p>
          : ligacoes ? <p>Não está ligado. A ligação começa no Muse, em Configurações, Conectores.</p> : !erro && <p>Conferindo...</p>}
        {erro && <p className="lm-erro" role="alert">{erro}</p>}
      </div>
      <div className="lm-botoes">
        {pedido && !espelho && <button type="button" className="lm-sim" disabled={ocupado} onClick={() => fazer(async () => { const ir = await autorizarMuse(pedido); esquecerPedido(); location.replace(ir) })}>{ocupado ? 'Ligando...' : 'Autorizar'}</button>}
        {!pedido && Boolean(ligacoes?.length) && <button type="button" className="lm-sim lm-desliga" disabled={ocupado} onClick={() => fazer(async () => { await desligarMuse(); setLigacoes([]); setOcupado(false) })}>{ocupado ? 'Desligando...' : 'Desligar o Muse'}</button>}
        <button type="button" className="lm-nao" disabled={ocupado} onClick={fechar}>{pedido && !espelho ? 'Agora não' : 'Voltar ao Nosso Time'}</button>
      </div>
    </main>
  )
}
