/** Suporte (pedido do dono 30/11): janela de conversa com o Time ADM. Abre pelo menu ☰ de qualquer perfil. */
import { useEffect, useRef, useState } from 'react'
import { encerrarSuporte, mandarSuporte, ouvirMeuChamado, ouvirMinhasMensagens, type Chamado, type Msg } from '../lib/suporte'
import { useAcao } from '../ui'
import { Icone } from '../icones'
import { BotoesLigar } from '../chamada/Chamada'

export function Suporte({ fechar, nome, app, orgao }: { fechar: () => void; nome: string; app: string; orgao: string }) {
  const [chamado, setChamado] = useState<Chamado | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [texto, setTexto] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  useEffect(() => {
    const a = ouvirMeuChamado(setChamado)
    const b = ouvirMinhasMensagens(setMsgs)
    return () => { a(); b() }
  }, [])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs.length])
  const enviar = () => void executar(async () => {
    await mandarSuporte(texto, { de_nome: nome, app, orgao })
    setTexto('')
  })
  return (
    <div className="suporte-fundo" onClick={fechar}>
      <div className="suporte-painel" role="dialog" aria-label="Suporte" onClick={(e) => e.stopPropagation()}>
        <div className="suporte-topo">
          <div><b>Suporte</b><small>Fale com o Time ADM. Uma conversa só, sempre a mesma.</small></div>
          {/* dono 13/12: chamada de voz e de vídeo com o Time ADM, com a tela compartilhada se a pessoa quiser */}
          <BotoesLigar className="ch-no-topo" destino={{ origem: 'suporte', para: 'suporte', app, orgao }} />
          <button className="quieto" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button>
        </div>
        <div className="suporte-msgs">
          {msgs.length === 0 && <p className="dica">Escreva o que precisa. O Time ADM responde aqui mesmo.</p>}
          {msgs.map((m) => (
            <div key={m.id} className={'suporte-bolha ' + (m.autor === 'usuario' ? 'eu' : 'adm')}>
              {m.autor === 'adm' && <small>Time ADM</small>}
              {/* dono 15/12: o print enviado fica só com o suporte; aqui a pessoa vê um quadro branco */}
              {m.print ? <div className="suporte-print-branco" aria-label="Print enviado ao suporte"><span>Print enviado. Só o suporte vê.</span></div> : <p>{m.texto}</p>}
            </div>
          ))}
          <div ref={fim} />
        </div>
        {chamado?.status === 'fechado' && <p className="dica">Conversa encerrada. Se precisar, escreva de novo.</p>}
        <Mensagens />
        <div className="suporte-enviar">
          <textarea rows={2} maxLength={2000} placeholder="Escreva aqui…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <button className="primario" disabled={ocupado || !texto.trim()} onClick={enviar}>Enviar</button>
        </div>
        {chamado && chamado.status === 'aberto' && msgs.length > 0 && (
          <button className="quieto largo" disabled={ocupado} onClick={() => void executar(async () => { await encerrarSuporte(); setAviso('Conversa encerrada.') })}>Encerrar conversa</button>
        )}
      </div>
    </div>
  )
}
