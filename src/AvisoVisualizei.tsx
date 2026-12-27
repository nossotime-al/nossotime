import { useEffect, useState } from 'react'
import { onValue, ref, update } from 'firebase/database'
import { db, INST } from './lib/firebase'
import { ehChefe, type Membro } from './lib/modelo'
import { Ajuda } from './telas/Ajuda'

/** Uma marcação que pede visto: quem marcou, o que foi marcado e quando. */
export type Visualizacao = { id: string; item_id: string; de_nome: string; texto: string; em: number; visto_em?: number }

/**
 * Aviso "Visualizei" (Bloco 4, opção B): para Secretário, Prefeito e Vice, uma caixa no centro
 * bloqueia o uso do app até o visto. Só a própria pessoa lê e marca como visto.
 * Os registros são criados quando alguém marca a pessoa (a ligação com as marcações vem depois).
 */
export function AvisoVisualizei({ eu }: { eu: Membro }) {
  const [pendentes, setPendentes] = useState<Visualizacao[]>([])
  const [ocupado, setOcupado] = useState(false)
  const chefe = ehChefe(eu.tipo)

  useEffect(() => {
    if (!chefe) return
    return onValue(ref(db, ['instituicoes', INST, 'visualizacoes', eu.id].join('/')), (s) => {
      const todas = Object.entries((s.val() ?? {}) as Record<string, Omit<Visualizacao, 'id'>>).map(([id, v]) => ({ id, ...v }))
      setPendentes(todas.filter((v) => !v.visto_em).sort((a, b) => a.em - b.em))
    })
  }, [eu.id, chefe])

  if (!chefe || pendentes.length === 0) return null
  const atual = pendentes[0]

  const visto = async () => {
    setOcupado(true)
    try {
      await update(ref(db, ['instituicoes', INST, 'visualizacoes', eu.id, atual.id].join('/')), { visto_em: Date.now() })
    } finally { setOcupado(false) }
  }

  return (
    <div className="aviso-visualizei" role="dialog" aria-modal="true" aria-labelledby="av-titulo">
      <div className="aviso-visualizei-caixa">
        <h2 id="av-titulo">Você foi marcado por {atual.de_nome}</h2>
        <p>{atual.texto}</p>
        <button type="button" className="primario largo" disabled={ocupado} onClick={() => void visto()}>Visualizei<Ajuda chave="g1-visualizei" /></button>
        {pendentes.length > 1 && <small>Há mais {pendentes.length - 1} aviso(s) depois deste.</small>}
      </div>
    </div>
  )
}
