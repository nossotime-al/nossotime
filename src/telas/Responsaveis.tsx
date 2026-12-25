import { useEffect, useMemo, useState } from 'react'
import { definirResponsavel, escolherCoordenador, escutarPessoasDe, escutarSecretarias, escutarSecretariosDe, porQuemAcompanha, type SecretarioInst } from '../lib/dados'
import { listaCartoes } from '../lib/etapas'
import { ORG } from '../lib/firebase'
import { euTopo, podeMarcar, quemAcompanha, responsaveisDe, type Item, type Membro } from '../lib/modelo'
import type { Plano } from '../lib/plano'
import { quemPodeCuidar, rotuloPessoa, sugerirPessoa, temQuemCuide, type Pessoa } from '../lib/responsaveis'
import { EscolherPessoas } from '../ui'

/** O topo escolhe também entre os secretários; os outros, entre as pessoas da própria pasta. */
export function usePessoas(eu: Membro, membros: Membro[], topo: boolean): Pessoa[] {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [secretarios, setSecretarios] = useState<SecretarioInst[]>([])
  useEffect(() => (topo ? escutarSecretarias((l) => setSecs(l.filter((s) => s.org !== ORG))) : undefined), [topo])
  useEffect(() => (secs.length ? escutarSecretariosDe(secs, (l) => setSecretarios(l)) : undefined), [secs])
  return useMemo(() => quemPodeCuidar(eu, membros, secretarios), [eu, membros, secretarios])
}

/** As pessoas que servem para este projeto: as da secretaria onde ele está; o topo, no projeto que ele criou, também passa para um secretário. */
function usePessoasDoProjeto(item: Item, eu: Membro, membros: Membro[]) {
  const passa = !item.org && item.criador === eu.id && Boolean(item.plano?.pid) && euTopo(eu) && !listaCartoes(item.etapas).some((c) => c.feitas > 0)
  const daqui = usePessoas(eu, membros, passa), [deLa, setDeLa] = useState<SecretarioInst[]>([])
  useEffect(() => (item.org ? escutarPessoasDe([{ org: item.org, nome: '' }], (l) => setDeLa(l)) : undefined), [item.org])
  return useMemo(() => {
    const l: Pessoa[] = item.org ? deLa.filter((m) => m.id !== eu.id && podeMarcar(eu, m)).map((m) => ({ ...m, org_nome: '' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : daqui
    return l.filter((m) => m.id !== item.criador)
  }, [item.org, item.criador, deLa, daqui, eu])
}

/** Lista de quem pode cuidar do projeto. Dono 25/12: "o responsável não pode ser ele": quem cria não aparece aqui. */
export function SeletorPessoa({ pessoas, valor, mudar, rotulo, trava, vazio = 'Escolher quem vai cuidar' }: { pessoas: Pessoa[]; valor: string; mudar: (id: string) => void; rotulo: string; trava?: boolean; vazio?: string }) {
  return (
    <select className="rp-sel" aria-label={rotulo} value={valor} onChange={(e) => mudar(e.target.value)} disabled={trava}>
      <option value="">{vazio}</option>
      {pessoas.map((m) => <option key={m.id} value={m.id}>{rotuloPessoa(m)}</option>)}
    </select>
  )
}

/** Central: escolher ou trocar o responsável ali mesmo, sem abrir outra tela. */
export function EscolherResponsavel({ item, eu, membros, fechar }: { item: Item; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const pessoas = usePessoasDoProjeto(item, eu, membros), tem = temQuemCuide(item), atual = Object.keys(responsaveisDe(item))[0] ?? ''
  const [id, setId] = useState(() => (tem ? '' : sugerirPessoa(/^Responsável: (.+)$/m.exec(item.descricao ?? '')?.[1], pessoas)))
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const m = pessoas.find((x) => x.id === id)
  const gravar = async () => {
    if (!m) return
    setOcupado(true); setErro('')
    try { await definirResponsavel(item, eu, m, m.org); fechar(`${m.nome} ficou como responsável e recebeu o aviso.`) }
    catch (e) { setErro((e as { code?: string }).code ? 'Não deu para gravar agora. Tente de novo.' : (e as Error).message); setOcupado(false) }
  }
  return (
    <div className="ca-fazer">
      <label><b>{tem ? 'Quem passa a cuidar deste projeto?' : 'Quem vai cuidar deste projeto?'}</b><SeletorPessoa pessoas={pessoas.filter((x) => !tem || x.id !== atual)} valor={id} mudar={setId} rotulo="Responsável pelo projeto" trava={ocupado} /></label>
      <p className="gs-mut">{tem ? `Hoje é ${item.responsavel_nome || 'quem recebeu o projeto'}, que deixa de cuidar.` : atual === item.criador && atual ? 'O projeto está com quem criou. O responsável precisa ser outra pessoa.' : 'O responsável é sempre outra pessoa, não quem criou.'} Quem for escolhido recebe o aviso e marca cada etapa, com foto e documento.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void gravar()} disabled={!m || ocupado} aria-busy={ocupado}>{ocupado ? 'Gravando…' : 'Confirmar e avisar'}</button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}

/** Dono 25/12: "marcar quantas pessoas eu quiser para acompanhar". Vê cada passo, recebe os avisos e comenta. */
export function EscolherQuemAcompanha({ item, eu, membros, fechar }: { item: Item; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const todas = usePessoasDoProjeto(item, eu, membros), antes = quemAcompanha(item)
  const pessoas = useMemo(() => { const l = todas.filter((m) => (m.org ?? '') === (item.org ?? '') && (!item.participantes?.[m.id] || item.participantes[m.id].papel === 'acompanha')); return [...l, ...antes.filter(([id]) => !l.some((m) => m.id === id)).map(([id, p]) => ({ id, nome: p.nome, tipo: 'setor', ativo: true }) as Pessoa)] }, [todas, item]) // eslint-disable-line react-hooks/exhaustive-deps
  const [ids, setIds] = useState(() => antes.map(([id]) => id)), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const entram = pessoas.filter((m) => ids.includes(m.id) && !antes.some(([id]) => id === m.id)), saem = antes.map(([id]) => id).filter((id) => !ids.includes(id))
  const gravar = async () => {
    setOcupado(true); setErro('')
    try { await porQuemAcompanha(item, eu, entram, saem); fechar(!entram.length ? 'Guardado.' : entram.length === 1 ? `${entram[0].nome} passou a acompanhar e recebeu o aviso.` : `${entram.length} pessoas passaram a acompanhar e receberam o aviso.`) }
    catch { setErro('Não deu para gravar agora. Tente de novo.'); setOcupado(false) }
  }
  return (
    <div className="ca-fazer">
      <b>Quem acompanha este projeto?</b>
      <p className="gs-mut">Ponha quantas pessoas quiser. Elas veem cada etapa, recebem os avisos e comentam. Quem marca as etapas é o responsável.</p>
      <EscolherPessoas membros={pessoas} escolhidos={ids} mudar={setIds} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void gravar()} disabled={ocupado || (!entram.length && !saem.length)} aria-busy={ocupado}>{ocupado ? 'Gravando…' : 'Guardar e avisar'}</button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}

/** Dono 25/12 ("os outros não deveriam ter responsável?"): uma pessoa coordena a meta inteira e acompanha todos os projetos dela. */
export function EscolherCoordenador({ p, itens, eu, membros, fechar }: { p: Plano; itens: Item[]; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const pessoas = usePessoas(eu, membros, false).filter((m) => m.id !== p.por), fora = itens.some((i) => i.org)
  const [id, setId] = useState(p.coordena?.id ?? ''), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const m = pessoas.find((x) => x.id === id)
  const gravar = async (quem: Pessoa | null) => { setOcupado(true); setErro(''); try { await escolherCoordenador(p, itens, eu, quem); fechar(quem ? `${quem.nome} coordena a meta e recebeu o aviso.` : 'A meta ficou sem coordenação.') } catch { setErro('Não deu para gravar agora. Tente de novo.'); setOcupado(false) } }
  return (
    <div className="ca-fazer">
      <label><b>Quem coordena esta meta?</b><SeletorPessoa pessoas={pessoas} valor={id} mudar={setId} rotulo="Quem coordena a meta" vazio="Escolher quem coordena" trava={ocupado} /></label>
      <p className="gs-mut">Acompanha todos os projetos da meta e mantém você informado. Cada projeto continua com o responsável dele.{fora ? ' Projeto que está em outra secretaria fica só com quem é de lá.' : ''}</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => m && void gravar(m)} disabled={!m || m.id === p.coordena?.id || ocupado} aria-busy={ocupado}>{ocupado ? 'Gravando…' : 'Confirmar e avisar'}</button>{p.coordena && <button type="button" className="gs-link" onClick={() => void gravar(null)} disabled={ocupado}>Deixar sem</button>}<button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}
