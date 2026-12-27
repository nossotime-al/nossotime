import { useEffect, useState } from 'react'
import { onValue, ref, set } from 'firebase/database'
import { db, INST, limpo } from '../lib/firebase'
import { escutarAntessala } from '../lib/dados'
import { chefeMaior, type Membro } from '../lib/modelo'
import { Icone } from '../icones'
import { Titulo, useAcao } from '../ui'
import { AgendaOficial } from './AgendaOficial'
import type { ConteudoTV } from './ModoTVChefe'
import './antessala.css'
import { Ajuda } from './Ajuda'

/*
 * B2-18 (dono, 06/12): quem cuida da antessala do Prefeito/Governador (marcado no convite ou no Time ADM).
 * Aqui a pessoa escolhe o que passa na TV da sala de espera, escreve o recado e cuida da agenda do chefe.
 * Tudo fica no órgão Gabinete do chefe maior (gabOrg), mesmo que a pessoa esteja lotada numa secretaria.
 */
const PADRAO: ConteudoTV = { mostrarReunioes: true, mostrarAgenda: true, recado: '' }

export function Antessala({ eu, gabOrg }: { eu: Membro; gabOrg: string }) {
  const chefe = chefeMaior()
  const [tv, setTv] = useState<ConteudoTV | null>(null)
  const [salvo, setSalvo] = useState<ConteudoTV | null>(null)
  const [quem, setQuem] = useState<{ id: string; nome: string }[]>([])
  const [copiado, setCopiado] = useState(false)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  const caminhoTv = `instituicoes/${INST}/orgaos/${gabOrg}/tv`
  useEffect(() => {
    if (!gabOrg) return
    return onValue(ref(db, caminhoTv), (s) => { const v = { ...PADRAO, ...((s.val() ?? {}) as Partial<ConteudoTV>) }; setSalvo(v); setTv((t) => t ?? v) }, () => { setSalvo(PADRAO); setTv((t) => t ?? PADRAO) })
  }, [caminhoTv, gabOrg])
  useEffect(() => escutarAntessala(setQuem), [])
  if (!gabOrg) return <><Titulo titulo={`Antessala do ${chefe}`} /><p className="dica">O Gabinete do {chefe} ainda não foi criado no Time ADM.</p></>
  const mudou = Boolean(tv && salvo && (tv.mostrarAgenda !== salvo.mostrarAgenda || tv.mostrarReunioes !== salvo.mostrarReunioes || (tv.recado ?? '') !== (salvo.recado ?? '')))
  const linkTv = `${location.origin}${location.pathname}?inst=${INST}&org=${gabOrg}#tv`
  return (
    <div className="antessala">
      <Titulo sobre="Sala de espera" titulo={`Antessala do ${chefe}`}>
        <p className="dica">Você cuida da TV da sala de espera e da agenda do {chefe.toLowerCase()}.</p>
      </Titulo>

      <section className="bloco as-tv">
        <h2 className="as-cab"><Icone n="tv" t={20} />TV da sala de espera</h2>
        <Mensagens />
        {!tv ? <p className="dica">Carregando...</p> : <>
          <p className="as-rot">O que aparece na TV</p>
          <label className="as-opcao"><input type="checkbox" checked={tv.mostrarAgenda} onChange={(e) => setTv({ ...tv, mostrarAgenda: e.target.checked })} /><span><b>Agenda de hoje</b><small>compromissos do {chefe.toLowerCase()} marcados abaixo</small></span></label>
          <label className="as-opcao"><input type="checkbox" checked={tv.mostrarReunioes} onChange={(e) => setTv({ ...tv, mostrarReunioes: e.target.checked })} /><span><b>Reuniões acontecendo agora</b><small>aparecem com a etiqueta "ao vivo"</small></span></label>
          <label className="campo">Recado na TV<textarea rows={3} maxLength={2000} value={tv.recado} onChange={(e) => setTv({ ...tv, recado: e.target.value })} placeholder={`Ex.: O ${chefe.toLowerCase()} está em reunião. Previsão de atendimento: 10h30.`} /></label>
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado || !mudou} onClick={() => void executar(async () => { await set(ref(db, caminhoTv), limpo({ ...tv, recado: tv.recado.trim(), por: eu.id, por_nome: eu.nome, em: Date.now() })); setAviso('Pronto: a TV já mostra o novo conteúdo.') })}>{mudou ? 'Salvar na TV' : 'Salvo'}<Ajuda chave="g1-tv-salvar" /></button>
            {tv.recado && <button className="quieto" disabled={ocupado} onClick={() => setTv({ ...tv, recado: '' })}>Tirar recado</button>}
          </div>
          <details className="as-ligar">
            <summary>Como ligar a TV</summary>
            <p className="dica">No navegador da TV, abra o endereço abaixo e entre com o seu e-mail e senha do Nosso Time. A TV fica sozinha mostrando a agenda, as reuniões e o recado.</p>
            <code>{linkTv}</code>
            <button className="quieto" onClick={() => { void navigator.clipboard.writeText(linkTv).catch(() => undefined); setCopiado(true) }}>{copiado ? 'Copiado' : 'Copiar endereço'}<Ajuda chave="g1-tv-copiar" /></button>
          </details>
        </>}
      </section>

      <AgendaOficial eu={eu} org={gabOrg} podeEditar titulo={`Agenda do ${chefe}`} />

      {quem.length > 0 && (
        <section className="bloco">
          <h2 className="as-cab"><Icone n="equipe" t={20} />Quem cuida da antessala</h2>
          <div className="as-quem">{quem.map((q) => <span key={q.id} className="as-pessoa">{q.nome}{q.id === eu.id ? ' (você)' : ''}</span>)}</div>
          <p className="dica">Quem entra ou sai dessa lista é decidido no Time ADM.</p>
        </section>
      )}
    </div>
  )
}
