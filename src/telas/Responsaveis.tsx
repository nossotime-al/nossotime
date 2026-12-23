import { useEffect, useMemo, useState } from 'react'
import { definirResponsavel, escutarSecretarias, escutarSecretariosDe, type SecretarioInst } from '../lib/dados'
import { ORG } from '../lib/firebase'
import type { Item, Membro } from '../lib/modelo'
import { quemPodeCuidar, rotuloPessoa, sugerirPessoa, type Pessoa } from '../lib/responsaveis'

/** O topo escolhe também entre os secretários; os outros, entre as pessoas da própria pasta. */
export function usePessoas(eu: Membro, membros: Membro[], topo: boolean): Pessoa[] {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [secretarios, setSecretarios] = useState<SecretarioInst[]>([])
  useEffect(() => (topo ? escutarSecretarias((l) => setSecs(l.filter((s) => s.org !== ORG))) : undefined), [topo])
  useEffect(() => (secs.length ? escutarSecretariosDe(secs, (l) => setSecretarios(l)) : undefined), [secs])
  return useMemo(() => quemPodeCuidar(eu, membros, secretarios), [eu, membros, secretarios])
}

/** Lista de quem pode cuidar do projeto (a equipe e a própria pessoa). */
export function SeletorPessoa({ eu, pessoas, valor, mudar, rotulo, trava }: { eu: Membro; pessoas: Pessoa[]; valor: string; mudar: (id: string) => void; rotulo: string; trava?: boolean }) {
  return (
    <select className="rp-sel" aria-label={rotulo} value={valor} onChange={(e) => mudar(e.target.value)} disabled={trava}>
      <option value="">Escolher quem vai cuidar</option>
      {pessoas.map((m) => <option key={m.id} value={m.id}>{rotuloPessoa(m)}</option>)}
      <option value={eu.id}>Eu cuido deste</option>
    </select>
  )
}

/** Central, projeto sem responsável: escolher ali mesmo, sem abrir outra tela. */
export function EscolherResponsavel({ item, eu, membros, fechar }: { item: Item; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const pessoas = usePessoas(eu, membros, false)
  const [id, setId] = useState(() => sugerirPessoa(/^Responsável: (.+)$/m.exec(item.descricao ?? '')?.[1], pessoas))
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const m = id === eu.id ? eu : pessoas.find((x) => x.id === id)
  const gravar = async () => {
    if (!m) return
    setOcupado(true); setErro('')
    try { await definirResponsavel(item, eu, m); fechar(m.id === eu.id ? 'Você ficou como responsável.' : `${m.nome} ficou como responsável e recebeu o aviso.`) }
    catch (e) { setErro((e as Error).message || 'Não deu para gravar agora. Tente de novo.'); setOcupado(false) }
  }
  return (
    <div className="ca-fazer">
      <label><b>Quem vai cuidar deste projeto?</b><SeletorPessoa eu={eu} pessoas={pessoas} valor={id} mudar={setId} rotulo="Responsável pelo projeto" trava={ocupado} /></label>
      <p className="gs-mut">A pessoa recebe o aviso e passa a marcar as etapas.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void gravar()} disabled={!m || ocupado} aria-busy={ocupado}>{ocupado ? 'Gravando…' : 'Confirmar e avisar'}</button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}
