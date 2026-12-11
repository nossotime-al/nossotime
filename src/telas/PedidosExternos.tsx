import { useEffect, useState } from 'react'
import { aceitarPedido, escutarMeusPedidos, escutarPedidosExternos, recusarPedido, type PedidoExterno } from '../lib/dados'
import { ehNucleo, quando, type Membro } from '../lib/modelo'
import { useAcao } from '../ui'
import { BotaoRelatorio } from './Relatorio'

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
  // B3-08 (dono 07/12): o cartão fica sempre na tela (arrasta, ajusta, muda cor) e as listas têm limite
  const [maisN, setMaisN] = useState(false)
  const [maisM, setMaisM] = useState(false)
  const LIMITE = 5, LIMITE_ABERTO = 10
  const novosV = novos.slice(0, maisN ? LIMITE_ABERTO : LIMITE)
  const meusV = abertosMeus.slice(0, maisM ? LIMITE_ABERTO : LIMITE)
  const mais = (n: number, aberto: boolean, set: (v: boolean) => void) => n > LIMITE && <>
    <div className="mesa-pe"><button type="button" className="quieto" onClick={() => set(!aberto)}>{aberto ? 'Mostrar menos' : `Ver mais (${Math.min(n, LIMITE_ABERTO) - LIMITE})`}</button></div>
    {aberto && n > LIMITE_ABERTO && <p className="dica">E mais {n - LIMITE_ABERTO}. Veja todos no relatório.</p>}
  </>
  return (
    <section className={'bloco' + (novos.length ? ' destaque' : '')}>
      <h2>Pedidos de outras secretarias{novos.length ? ` (${novos.length})` : ''}</h2>
      <Mensagens />
      {!novos.length && !abertosMeus.length && <p className="dica">Nenhum pedido de outra secretaria agora.</p>}
      {novos.length > 0 && <>
        <h3 className="pe-sub">Chegaram para você</h3>
          {novosV.map((p) => (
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
          {mais(novos.length, maisN, setMaisN)}
      </>}
      {abertosMeus.length > 0 && <>
        <h3 className="pe-sub">Que você mandou</h3>
          <BotaoRelatorio gerar={(d) => {
            const l = [...meus.map((p) => ({ ...p, sentido: 'Enviado' })), ...entrada.map((p) => ({ ...p, sentido: 'Recebido' }))].filter((p) => !d || p.criado_em >= d)
            const st = (p: PedidoExterno) => (p.status === 'novo' ? 'Aguardando' : p.status === 'aceito' ? (p.resolvido ? 'Resolvido' : 'Aceito') : p.status === 'cancelado' ? 'Cancelado por quem pediu' : 'Recusado')
            return {
              titulo: 'Tarefas entre secretarias',
              numeros: [{ rotulo: 'Enviados', valor: l.filter((p) => p.sentido === 'Enviado').length }, { rotulo: 'Recebidos', valor: l.filter((p) => p.sentido === 'Recebido').length }, { rotulo: 'Aguardando', valor: l.filter((p) => p.status === 'novo').length, cor: 'ouro' }, { rotulo: 'Recusados', valor: l.filter((p) => p.status === 'recusado').length, cor: 'vermelho' }],
              secoes: [{ titulo: 'Lista', colunas: ['Assunto', 'Enviado/Recebido', 'De', 'Situação', 'Resposta', 'Criado em'], linhas: l.map((p) => [p.titulo, p.sentido, p.de_nome, st(p), p.resposta ?? p.respondido_por ?? '-', quando(p.criado_em)]) }],
            }
          }} />
          {meusV.map((p) => (
            <p key={p.id} className="pedido-ext"><b>{p.titulo}</b><small> · {p.status === 'novo' ? '⏳ aguardando' : p.status === 'aceito' ? `✅ aceito por ${p.respondido_por}` : `⛔ recusado: ${p.resposta}`}</small></p>
          ))}
          {mais(abertosMeus.length, maisM, setMaisM)}
      </>}
    </section>
  )
}
