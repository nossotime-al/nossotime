import { useEffect, useMemo, useState } from 'react'
import { Icone } from '../icones'
import { definirResponsaveis, escutarPessoasDe, escutarSecretarias, type SecretarioInst } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { euTopo, responsaveisDe, type Item, type Membro } from '../lib/modelo'
import { BuscaPessoa } from './BuscaPessoa'
import { financeiroDe, financeiroEntre } from '../lib/financeiro'
import { QuemLanca } from './GastoDoProjeto'
import { Ajuda } from './Ajuda'
import { listaNomes, ondeTrabalha, quemPodeCuidar, sugerirPessoa, temQuemCuide, type Pessoa } from '../lib/responsaveis'

/** O topo escolhe entre as pessoas do Gabinete e de todas as secretarias; os outros, entre as da própria pasta. */
export function usePessoas(eu: Membro, membros: Membro[], topo: boolean): Pessoa[] {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [deFora, setDeFora] = useState<SecretarioInst[]>([])
  useEffect(() => (topo ? escutarSecretarias((l) => setSecs(l.filter((s) => s.org !== ORG))) : undefined), [topo])
  useEffect(() => (secs.length ? escutarPessoasDe(secs, (l) => setDeFora(l)) : undefined), [secs])
  return useMemo(() => quemPodeCuidar(eu, membros, deFora), [eu, membros, deFora])
}

/** As pessoas que servem para este projeto: as da secretaria onde ele está; o topo, no projeto que ele criou, também passa para outra secretaria. */
export function usePessoasDoProjeto(item: Item, eu: Membro, membros: Membro[]) {
  const passa = Boolean(item.plano?.pid) && (euTopo(eu) || Boolean(eu.dono))
  const daqui = usePessoas(eu, membros, passa), [deLa, setDeLa] = useState<SecretarioInst[]>([])
  useEffect(() => (item.org && !passa ? escutarPessoasDe([{ org: item.org, nome: '' }], (l) => setDeLa(l)) : undefined), [item.org, passa])
  return useMemo(() => (item.org && !passa ? quemPodeCuidar(eu, [], deLa) : daqui).filter((m) => m.id !== item.criador), [item.org, item.criador, passa, deLa, daqui, eu])
}

/** Quem cuida do projeto: uma ou várias pessoas. Dono 25/12: "eu posso escolher vários responsáveis"; "o responsável não pode ser ele": quem cria não aparece. */
export function SeletorPessoas({ pessoas, ids, mudar, rotulo, trava }: { pessoas: Pessoa[]; ids: string[]; mudar: (ids: string[]) => void; rotulo: string; trava?: boolean }) {
  const postas = ids.map((id) => pessoas.find((m) => m.id === id)).filter((m): m is Pessoa => Boolean(m)), restam = pessoas.filter((m) => !ids.includes(m.id))
  if (!pessoas.length) return <p className="gs-mut rp-vazio">Ainda não há outra pessoa cadastrada para escolher. Peça ao ADM para convidar a equipe; quem entrar aparece aqui.</p>
  return (
    <div className="rp-varios">
      {postas.length > 0 && <div className="rp-postas">{postas.map((m) => <span key={m.id}>{m.nome}{postas.some((x) => x.org !== m.org) && <small>{ondeTrabalha(m)}</small>}<button type="button" aria-label={`Tirar ${m.nome}`} onClick={() => mudar(ids.filter((id) => id !== m.id))} disabled={trava}><Icone n="fechar" t={14} /></button></span>)}</div>}
      {restam.length > 0 && <BuscaPessoa pessoas={restam.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))} escolher={(id) => mudar([...postas.map((m) => m.id), id])} varias rotulo={rotulo} vazio={postas.length ? 'Pôr mais um responsável' : 'Escolher quem vai cuidar'} trava={trava} />}
    </div>
  )
}

/** Central: escolher ou mudar os responsáveis ali mesmo, sem abrir outra tela. Quem já foi escolhido na criação já vem posto. */
export function EscolherResponsavel({ item, eu, membros, fechar }: { item: Item; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const pessoas = usePessoasDoProjeto(item, eu, membros), tem = temQuemCuide(item), atuais = Object.keys(responsaveisDe(item)).filter((id) => id !== item.criador)
  const [mudou, setMudou] = useState<string[] | null>(null), [caixa, setCaixa] = useState(() => financeiroDe(item)?.id ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const sugerida = tem ? '' : sugerirPessoa(/^Responsável: (.+)$/m.exec(item.descricao ?? '')?.[1], pessoas)
  const ids = mudou ?? (atuais.length ? atuais : sugerida ? [sugerida] : []), postas = pessoas.filter((m) => ids.includes(m.id))
  // dono 28/12: no projeto da meta, um dos responsáveis lança os gastos
  const pede = Boolean(item.plano?.pid), fin = financeiroEntre(postas, caixa), falta = pede && postas.length > 0 && !fin
  const igual = (!pede || fin?.id === financeiroDe(item)?.id) && postas.length === atuais.length && postas.every((m) => atuais.includes(m.id))
  const gravar = async () => {
    setOcupado(true); setErro('')
    try { await definirResponsaveis(item, eu, postas, fin?.id); fechar(`${listaNomes(postas.map((m) => m.nome))} ${postas.length === 1 ? 'ficou como responsável e recebeu' : 'ficaram como responsáveis e receberam'} o aviso.`) }
    catch (e) { setErro((e as { code?: string }).code ? 'Não deu para gravar agora. Tente de novo.' : (e as Error).message); setOcupado(false) }
  }
  return (
    <div className="ca-fazer">
      <b>{tem ? 'Quem cuida deste projeto?' : 'Quem vai cuidar deste projeto?'}</b>
      <SeletorPessoas pessoas={pessoas} ids={ids} mudar={setMudou} rotulo="Responsáveis pelo projeto" trava={ocupado} />
      {pede && postas.length > 0 && <QuemLanca pessoas={postas} valor={fin?.id} mudar={setCaixa} trava={ocupado} />}
      <p className="gs-mut">Pode pôr quantas pessoas quiser. Cada responsável recebe o aviso, acompanha o projeto e marca as etapas, com foto e documento.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void gravar()} disabled={!postas.length || falta || igual || ocupado} aria-busy={ocupado}>{ocupado ? 'Gravando…' : falta ? 'Escolha quem lança os gastos' : 'Confirmar e avisar'}<Ajuda chave="g3-resp-confirmar" /></button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}
