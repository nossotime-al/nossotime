/*
 * Reunião em data diferente da marcada (dono 27/12): a pergunta antes de iniciar em outro dia e a observação que fica na reunião.
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { dataPorExtenso, quemAvisar } from '../lib/reuniaoData'
import type { Membro, Reuniao } from '../lib/modelo'

/** Fica na reunião e no convite: qual era a data, quem mudou e quando. */
export const DataMudou = ({ r, como: Como = 'p' }: { r: Reuniao; como?: 'p' | 'span' }) => r.data_mudou
  ? <Como className="data-mudou" role="note"><b>A data mudou.</b> Era {dataPorExtenso(r.data_mudou.de)}. {r.data_mudou.por} mudou em {dataPorExtenso(r.data_mudou.em)}.</Como> : null

export function IniciarOutroDia({ r, eu, ocupado, iniciar, outraData, fechar }: { r: Reuniao; eu: Membro; ocupado: boolean; iniciar: () => void; outraData: () => void; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null), sair = useRef(fechar), n = quemAvisar(r, eu.id).length
  sair.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') sair.current() }
    addEventListener('keydown', tecla)
    return () => { removeEventListener('keydown', tecla); antes?.focus?.() }
  }, [])
  return createPortal(
    <div className="fo-fundo senha-fundo" onClick={fechar}>
      <div ref={caixa} tabIndex={-1} className="senha-janela outro-dia" role="dialog" aria-modal="true" aria-labelledby="outro-dia-t" onClick={(e) => e.stopPropagation()}>
        <b id="outro-dia-t">Esta reunião está marcada para {dataPorExtenso(r.quando)}</b>
        <p className="senha-motivo">Iniciar agora muda a data para hoje.{n > 0 && ` Quem participa (${n} ${n === 1 ? 'pessoa' : 'pessoas'}) recebe o aviso e precisa responder de novo.`}</p>
        <button type="button" className="primario largo" disabled={ocupado} onClick={iniciar}>{ocupado ? 'Iniciando…' : n > 0 ? 'Iniciar hoje e avisar todos' : 'Iniciar hoje'}</button>
        <button type="button" className="largo" disabled={ocupado} onClick={outraData}>Escolher outra data</button>
        <button type="button" className="quieto largo" disabled={ocupado} onClick={fechar}>Voltar</button>
      </div>
    </div>, document.body)
}
