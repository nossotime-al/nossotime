/*
 * Autorizar o Muse da Meta a usar o Nosso Time em nome da pessoa, e desligar (dono 26/12). Página própria, sem as barras do app.
 */
import { useEffect, useState } from 'react'
import { Ajuda } from './Ajuda'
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
        <h1>{espelho ? 'Aqui não dá para ligar o Muse' : pedido ? <>O Muse pode usar <em>seu Nosso Time?</em></> : ligacoes?.length ? <>O Muse <em>está ligado</em></> : 'Muse da Meta'}</h1>
        {espelho ? <p>Você está dentro da conta de outra pessoa. Só ela pode ligar o Muse.</p> : pedido ? <p>Ele lê e cria o que o seu cargo permite, e mostra antes de enviar. O que ele ler passa pela Meta.</p>
          : ligacoes?.length ? <p>Ele lê e cria por você aqui. Usado por último em {quando(ultima)}.</p>
          : ligacoes ? <p>Não está ligado. A ligação começa no Muse, em Configurações, Conectores.</p> : !erro && <p>Conferindo...</p>}
        {erro && <p className="lm-erro" role="alert">{erro}</p>}
      </div>
      <div className="lm-botoes">
        {pedido && !espelho && <button type="button" className="lm-sim" disabled={ocupado} onClick={() => fazer(async () => { const ir = await autorizarMuse(pedido); esquecerPedido(); location.replace(ir) })}>{ocupado ? 'Ligando...' : 'Autorizar'}<Ajuda chave="g2-muse-autorizar" /></button>}
        {!pedido && Boolean(ligacoes?.length) && <button type="button" className="lm-sim lm-desliga" disabled={ocupado} onClick={() => fazer(async () => { await desligarMuse(); setLigacoes([]); setOcupado(false) })}>{ocupado ? 'Desligando...' : 'Desligar o Muse'}<Ajuda chave="g2-muse-desligar" /></button>}
        <button type="button" className="lm-nao" disabled={ocupado} onClick={fechar}>{pedido && !espelho ? 'Agora não' : 'Voltar ao Nosso Time'}</button>
      </div>
    </main>
  )
}
