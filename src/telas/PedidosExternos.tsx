import { useEffect, useState } from 'react'
import { aceitarPedido, escutarMeusPedidos, escutarPedidosExternos, recusarPedido, type PedidoExterno } from '../lib/dados'
import { ehNucleo, quando, type Membro } from '../lib/modelo'
import { useAcao } from '../ui'

/** Modo Prefeitura: chamados que outras secretarias mandaram para cá, e os que eu mandei para outras. */
export function PedidosExternos({ eu, ir }: { eu: Membro; ir: (h: string) => void }) {
  const [entrada, setEntrada] = useState<PedidoExterno[]>([])
  const [meus, setMeus] = useState<(PedidoExterno & { dest: string })[]>([])
  const [recusando, setRecusando] = useState('')
  const [texto, setTexto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const nucleo = ehNucleo(eu.tipo)
  useEffect(() => (nucleo ? escutarPedidosExternos(setEntrada) : undefined), [nucleo])
  useEffect(() => escutarMeusPedidos(eu.id, setMeus), [eu.id])
  const novos = entrada.filter((p) => p.status === 'novo')
  const abertosMeus = meus.filter((p) => p.status === 'novo' || Date.now() - p.criado_em < 7 * 864e5)
  if (!novos.length && !abertosMeus.length) return null
  return (
    <>
      {novos.length > 0 && (
        <section className="bloco destaque">
          <h2>📨 Chamados de outras secretarias ({novos.length})</h2>
          <Mensagens />
          {novos.map((p) => (
            <div key={p.id} className="pedido-ext">
              <p><b>{p.titulo}</b><small> · {p.de_nome} · {p.criador_assinatura} · prazo {quando(p.prazo)}</small></p>
              {p.descricao && <p className="dica">{p.descricao}</p>}
              {recusando === p.id ? (
                <>
                  <textarea placeholder="Justificativa (obrigatória)" value={texto} onChange={(e) => setTexto(e.target.value)} />
                  <div className="linha-botoes">
                    <button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { await recusarPedido(p, eu, texto); setRecusando(''); setTexto('') })}>Recusar</button>
                    <button className="quieto" onClick={() => setRecusando('')}>Voltar</button>
                  </div>
                </>
              ) : (
                <div className="linha-botoes">
                  <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { ir('#item/' + await aceitarPedido(p, eu)) })}>✅ Aceitar e resolver</button>
                  <button className="quieto" disabled={ocupado} onClick={() => { setRecusando(p.id); setTexto('') }}>Recusar</button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      {abertosMeus.length > 0 && (
        <section className="bloco">
          <h2>📤 Meus chamados para outras secretarias</h2>
          {abertosMeus.map((p) => (
            <p key={p.id} className="pedido-ext"><b>{p.titulo}</b><small> · {p.status === 'novo' ? '⏳ aguardando' : p.status === 'aceito' ? `✅ aceito por ${p.respondido_por}` : `⛔ recusado: ${p.resposta}`}</small></p>
          ))}
        </section>
      )}
    </>
  )
}
