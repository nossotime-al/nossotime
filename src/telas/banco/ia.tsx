import { useState } from 'react'
import { editarResposta, pedirIABanco, type RespostaPainel } from '../../lib/dados'
import { TextoEditavel } from '../EditarIA'
import { Ajuda } from '../Ajuda'

/** B3-10: botão de IA do banco. Só chama (e gasta) quando o chefe aperta; a última resposta fica no cartão nesta aba. */
type Guardada = RespostaPainel & { em: number }
const memoria = new Map<string, Guardada | null>()
export function PerguntarIA({ tipo, fonte, rotulo, dica }: { tipo: 'previsao' | 'numero' | 'pauta' | 'explicar'; fonte?: string; rotulo: string; dica?: string }) {
  const chave = tipo + '|' + (fonte ?? '')
  const [r, setR] = useState(memoria.get(chave) ?? null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const guardar = (x: Guardada | null) => { memoria.set(chave, x); setR(x) }
  const pedir = async () => {
    setOcupado(true); setErro('')
    try { guardar({ ...(await pedirIABanco(tipo, fonte, Boolean(r))), em: Date.now() }) } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  // dono 24/12: o chefe muda, acrescenta ou apaga a resposta; ela fica como ele deixou para quem abrir hoje no mesmo órgão
  const editar = async (acao: 'salvar' | 'original', t?: string) => { const n = await editarResposta(acao, { pedido: tipo, fonte }, t); if (r) guardar({ em: r.em, texto: n.texto ?? t ?? r.texto, editado: n.editado }) }
  return (
    <div className="bk-ia">
      {!r && dica && <p className="bk-dica">{dica}</p>}
      {r && <div className="bk-ia-r"><TextoEditavel texto={r.texto} editado={r.editado} temOriginal={Boolean(r.editado)} salvar={(t) => editar('salvar', t)} original={() => editar('original')} apagar={async () => { await editarResposta('apagar', { pedido: tipo, fonte }); guardar(null) }}>
        <div>{r.texto.split('\n').filter(Boolean).map((l, k) => <p key={k}>{l.replace(/^[-*•]\s*/, '• ')}</p>)}<small>Análise do time · {new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div>
      </TextoEditavel></div>}
      {erro && <p className="bk-erro">{erro}</p>}
      <button type="button" className="bk-ia-b" disabled={ocupado} onClick={() => void pedir()}><em>Análise</em>{ocupado ? 'Analisando…' : r ? 'Perguntar de novo' : rotulo}<Ajuda chave="g1-ia-banco" /></button>
    </div>
  )
}
