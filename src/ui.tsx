import { useOrbita, tempoDoItem } from './telas/fone/Orbita'
import { LinhaDoItem } from './telas/fone/Telas'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SeloCobrado } from './telas/SeloCobrado'
import { SeloA } from './telas/Assuntos'
import { assuntosDoItem } from './lib/assuntos'
import { useAssuntos } from './lib/usarAssuntos'
import { Ajuda } from './telas/Ajuda'
import { quemTemEmail } from './lib/perfil'
import { Icone } from './icones'
import { FotoOu } from './lib/fotoPerfil'
import { seloFerias, type Ferias } from './lib/ferias'
import { traduzirErro } from './lib/firebase'
import { contaEtapas } from './lib/etapas'
import { abrirNaFoto, filmeDosAnexos, noToque } from './lib/filmeFotos'
import type { Filme } from './lib/filmeVistoria'
import { acharPessoas, semAcento } from './lib/achaPessoa'
import { buscaDoArroba, marcadosNoTexto, partesComArroba, sugestoesDoArroba, textoDoArroba } from './lib/arroba'
import { andamento, mostraAndamento, atrasado, nomeTipo, falta, noRadar, nomesResponsaveis, rotuloItem, percentual, textoAcima, type Anexo, type Item, type Membro } from './lib/modelo'

export function useAcao() {
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  // dono 27/12: dois toques rápidos em Salvar gravavam duas vezes (reunião repetida e aviso repetido). Trava já no primeiro toque.
  const rodando = useRef(false)
  async function executar(f: () => Promise<unknown>) {
    if (rodando.current) return
    rodando.current = true
    setOcupado(true); setErro(''); setAviso('')
    try { await f() } catch (e) { setErro(traduzirErro(e)) } finally { rodando.current = false; setOcupado(false) }
  }
  const Mensagens = () => <>{erro && <div role="alert" className="erro">{erro}</div>}{aviso && <div role="status" className="ok-msg">{aviso}</div>}</>
  return { erro, setErro, aviso, setAviso, ocupado, executar, Mensagens }
}

export const iniciais = (n?: string) => (n ?? '').trim().split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase()
/** Foto do perfil (14/12): com uid, mostra a foto da pessoa; sem foto, as iniciais. */
export const Avatar = ({ nome, on, uid }: { nome: string; on?: boolean; uid?: string }) => <span className={'avatar' + (on ? ' on' : '')} title={nome}><FotoOu uid={uid}>{iniciais(nome)}</FotoOu></span>

export function Barra({ pct }: { pct: number }) {
  return <div className="barra" aria-label={`${pct}%`}><i style={{ width: `${pct}%` }} /></div>
}

/** Cartão de Comando / Chamado / Monitoramento / Obra na lista. Urgente pisca. */
/** novidade (B2-03): motivo da notificação não lida deste cartão; o cartão ganha borda laranja e a faixa. */
export function CartaoItem({ i, abrir, novidade, tags, vigiar, grande }: { i: Item; abrir: () => void; novidade?: string; tags?: ReactNode; /** o botão Vigiar, na mesma linha das marcas */ vigiar?: ReactNode; /** Demandas na tela grande: o tempo enorme no lugar das etiquetas (dono 27/12) */ grande?: boolean }) {
  const atr = atrasado(i)
  const pct = percentual(i)
  const urg = i.nivel === 'urgente' && i.status !== 'resolvido' && i.status !== 'rejeitado' && i.status !== 'cancelado'
  // sugestão 9 (14/12, desenho A): etiquetas coloridas dos assuntos na linha das marcas
  const assuntos = assuntosDoItem(i, useAssuntos())
  // no celular (Órbita), o tempo do comando vai no anel; as marcas, a novidade e o andamento continuam
  if (useOrbita()) return <LinhaDoItem i={i} abrir={abrir} novidade={novidade} marcas={<>{i.nivel === 'media' && <em>Média</em>}<em>{rotuloItem(i)}</em>{tags}<SeloA lista={assuntos} /></>}
    pe={<>{i.formato !== 'simples' && contaEtapas(i.etapas).total > 0 && <Barra pct={pct} />}{noRadar(i) && <span className="radar-faixa"><Icone n="olho" t={14} />No radar do(a) {Object.values(i.radar ?? {}).join(', ')}</span>}{novidade && <span className="nt-faixa"><i className="nt-pt" />{novidade}</span>}</>} />
  const tempo = grande ? tempoDoItem(i) : null
  if (tempo) return (
    <button className={'item it-tempo' + (urg ? ' urg' : '') + (atr ? ' atr' : '') + (i.formato === 'obra' ? ' obra' : '') + (novidade ? ' com-novidade' : '')} data-cor={tempo.cor} onClick={abrir}>
      <span className="l1"><b className="it-num" data-tam={tempo.grande.length > 7 || tempo.grande === 'Amanhã' ? 'm' : undefined}>{tempo.grande}</b>{vigiar}</span>
      {tempo.sub && <small className="it-sub">{tempo.sub}</small>}
      <strong>{i.titulo}</strong>
      <small className="resp-cartao">{nomesResponsaveis(i) || i.criador_assinatura}</small>
      <span className="it-marcas">{urg && <em className="ur">Urgente</em>}{i.nivel === 'media' && <em>Média</em>}{mostraAndamento(i) && <em>{rotuloItem(i)} · {andamento(i)}</em>}{tags}<SeloCobrado i={i} /><SeloA lista={assuntos} /></span>
      {i.formato !== 'simples' && contaEtapas(i.etapas).total > 0 && <Barra pct={pct} />}
      {noRadar(i) && <span className="radar-faixa"><Icone n="olho" t={14} />No radar do(a) {Object.values(i.radar ?? {}).join(', ')}</span>}
      {novidade && <span className="nt-faixa"><i className="nt-pt" />{novidade}</span>}
    </button>
  )
  return (
    <button className={'item' + (urg ? ' urg' : '') + (atr ? ' atr' : '') + (i.formato === 'obra' ? ' obra' : '') + (novidade ? ' com-novidade' : '')} onClick={abrir}>
      <span className="l1">
        {urg && <span className="tag u">URGENTE</span>}
        {atr && <span className="tag a">ATRASADO</span>}
        <SeloCobrado i={i} />
        {i.nivel === 'media' && <span className="tag">Média</span>}
        <span className="tag">{rotuloItem(i)}</span>
        {tags}
        <SeloA lista={assuntos} />
        {i.status === 'resolvido' && <span className="tag v">Resolvido</span>}
        {i.status === 'rejeitado' && <span className="tag">Rejeitado</span>}
        {i.status === 'cancelado' && <span className="tag">Cancelado</span>}
        {vigiar}
      </span>
      <strong>{i.titulo}</strong>
      <small>{i.criador_assinatura} · {i.status === 'resolvido' || i.status === 'rejeitado' || i.status === 'cancelado' ? 'fechado' : falta(i.prazo)}{mostraAndamento(i) ? ` · ${andamento(i)}` : ''}</small>
      {i.formato !== 'simples' && contaEtapas(i.etapas).total > 0 && <Barra pct={pct} />}
      {nomesResponsaveis(i) && <small className="resp-cartao">Responsável: <b>{nomesResponsaveis(i)}</b></small>}
      {noRadar(i) && <span className="radar-faixa"><Icone n="olho" t={14} />No radar do(a) {Object.values(i.radar ?? {}).join(', ')}</span>}
      {novidade && <span className="nt-faixa"><i className="nt-pt" />{novidade}</span>}
    </button>
  )
}

/** filme = de onde são estas fotos; sem ele, a tela cheia mostra só as fotos desta lista. */
export function Anexos({ lista, filme, titulo = 'Fotos' }: { lista?: Anexo[]; filme?: () => Filme; titulo?: string }) {
  if (!lista?.length) return null
  return (
    <div className="anexos">
      {lista.map((a, k) => a.tipo.startsWith('image/')
        ? <a key={k} href={a.url} target="_blank" rel="noopener noreferrer" title="Ver em tela cheia" onClick={noToque(() => abrirNaFoto(titulo, [filme?.() ?? filmeDosAnexos(lista, { nome: titulo })], a.url))}><img src={a.url} alt={a.nome} loading="lazy" /></a>
        : <a key={k} className="arquivo" href={a.url} target="_blank" rel="noopener noreferrer">📄 {a.nome}</a>)}
    </div>
  )
}

export function EscolherArquivos({ arquivos, mudar, rotulo = 'Anexar foto ou PDF', camera }: { arquivos: File[]; mudar: (f: File[]) => void; rotulo?: string; camera?: boolean }) {
  return (
    <div className="arquivos">
      <label className="btn" aria-label={rotulo ? undefined : 'Anexar foto ou PDF'} title={rotulo ? undefined : 'Anexar foto ou PDF'}><Icone n="clipe" t={17} />{rotulo ? <> {rotulo}</> : null}
        <input type="file" hidden multiple accept={camera ? 'image/*' : 'image/*,application/pdf'} capture={camera ? 'environment' : undefined}
          onChange={(e) => { mudar([...arquivos, ...Array.from(e.target.files ?? [])]); e.target.value = '' }} />
      </label>
      {arquivos.map((f, k) => <span className="chip" key={k}>{f.name} <button type="button" className="x" onClick={() => mudar(arquivos.filter((_, j) => j !== k))} aria-label="Tirar">×</button></span>)}
    </div>
  )
}

/** Escolha de pessoas agrupadas por setor. */
/*
 * Escolher pessoas (dono, 06/12): sem lista. Digita nome, sobrenome, @usuário ou setor e escolhe; cada escolhido vira
 * uma etiqueta com X. Setor digitado oferece "todo o setor". Com poucas opções (ex.: responsável entre os marcados),
 * elas aparecem direto como etiquetas para tocar.
 */
const cargo = (m: Membro & { org_nome?: string }) => `${m.tipo === 'setor' ? m.setor_nome || 'Servidor(a)' : nomeTipo(m.tipo)}${m.org_nome ? ` · ${m.org_nome}` : ''}`
/** Nome curto da secretaria para a fileira do chefe: "Secretaria Municipal de Saúde" vira "Saúde". */
export const secCurta = (n: string) => n.replace(/^secretaria\s+(municipal\s+|de\s+estado\s+)?(de|da|do|das|dos)\s+/i, '').replace(/^secretaria\s+/i, '') || n

/** Fileira curta dos secretários (chefe do topo): uma linha só, bolinhas com iniciais e a secretaria embaixo; desliza para o lado. */
export function FileiraSecretarios({ pessoas, escolhidos = [], tocar, online }: { pessoas: (Membro & { org_nome?: string })[]; escolhidos?: string[]; tocar: (m: Membro) => void; online?: Set<string> }) {
  if (!pessoas.length) return null
  return (
    <div className="fileira-sec" role="list" aria-label="Secretários">
      {pessoas.map((m) => (
        <button type="button" role="listitem" key={m.id} className={'fs-it' + (escolhidos.includes(m.id) ? ' on' : '')} title={`${m.nome} · ${m.org_nome ?? m.setor_nome ?? ''}`} onClick={() => tocar(m)}>
          <Avatar nome={m.nome} uid={m.id} on={online?.has(m.id)} />
          <small>{secCurta(m.org_nome ?? m.setor_nome ?? m.nome)}</small>
        </button>))}
    </div>
  )
}

/** Mostra o @usuário em destaque no texto. */
export const ComArroba = ({ texto }: { texto?: string }) => !texto ? null : <>{partesComArroba(texto).map((t, k) => (k % 2 ? <b key={k} className="arroba">{t}</b> : t))}</>

/** B2-21: caixa de texto que, ao digitar @, abre a lista curta de quem você pode marcar. */
export function TextoComArroba({ valor, mudar, pessoas, placeholder, rows = 3, online }: { valor: string; mudar: (t: string) => void; pessoas: Membro[]; placeholder?: string; rows?: number; online?: Set<string> }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [cursor, setCursor] = useState(0)
  const antes = valor.slice(0, cursor)
  const tk = buscaDoArroba(antes)
  const lista = tk == null ? [] : sugestoesDoArroba(tk, pessoas)
  const escolher = (m: Membro) => {
    const ini = cursor - (tk?.length ?? 0) - 1, marca = textoDoArroba(m)
    const novo = valor.slice(0, ini) + marca + ' ' + valor.slice(cursor)
    mudar(novo); const c = ini + marca.length + 1
    setCursor(c); requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(c, c) })
  }
  const marc = marcadosNoTexto(valor, pessoas)
  return (
    <div className="texto-arroba">
      <textarea ref={ref} value={valor} rows={rows} placeholder={placeholder}
        onChange={(e) => { mudar(e.target.value); setCursor(e.target.selectionStart ?? e.target.value.length) }}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)} />
      {lista.length > 0 && <div className="ta-lista" role="listbox">{lista.map((m) => (
        <button type="button" key={m.id} className="pb-li" onMouseDown={(e) => e.preventDefault()} onClick={() => escolher(m)}>
          <Avatar nome={m.nome} uid={m.id} on={online?.has(m.id)} /><span className="pessoa-nome"><b>{m.nome}</b><small>{m.usuario ? `@${m.usuario} · ` : ''}{cargo(m)}</small></span>
        </button>))}</div>}
      {tk && !tk.includes(' ') && !lista.length && !marc.length && <small className="dica">Ninguém com esse nome ou @ entre quem você pode marcar.</small>}
      {!lista.length && marc.length > 0 && <small className="dica">Vai marcar: {marc.map((m) => m.nome).join(', ')}. Recebem o alerta e o comando fica no painel até ser resolvido.</small>}
    </div>
  )
}

export function EscolherPessoas({ membros, escolhidos, mudar, online, ferias, soBusca, soUma, acima = [], avisoAcima = textoAcima }: { membros: Membro[]; escolhidos: string[]; mudar: (ids: string[]) => void; online?: Set<string>
  /** dono 27/12 22h28: quem está acima aparece na busca, mas não se escolhe; o toque mostra o texto aprovado (textoAcima) */
  acima?: Membro[]
  /** o texto do toque em quem está acima (no chat, textoChatFechado) */
  avisoAcima?: (nome: string) => string
  /** dono 23/12 (Criar): sem nomes fixos embaixo; a pessoa só aparece quando é buscada */
  soBusca?: boolean
  /** cobrança de um dado (dono 23/12): uma pessoa só responde; escolher outra troca */
  soUma?: boolean
  /** sugestão 7: férias do órgão; quem está de férias mostra quem recebe junto */
  ferias?: Record<string, Ferias> }) {
  const [busca, setBusca] = useState(''), [aviso, setAviso] = useState('')
  const b = semAcento(busca.trim().replace(/^@/, ''))
  useEffect(() => setAviso(''), [busca])
  // dono 07/12: sempre com a busca (nome, sobrenome, @usuário ou e-mail); com poucas pessoas, elas também aparecem embaixo
  const poucos = !soBusca && membros.length <= 6
  const [porEmail, setPorEmail] = useState<string | null>(null)
  useEffect(() => {
    setPorEmail(null)
    if (!busca.includes('@') || busca.trim().startsWith('@')) return
    let vivo = true
    void quemTemEmail(busca).then((uid) => { if (vivo) setPorEmail(uid) })
    return () => { vivo = false }
  }, [busca])
  const alterna = (id: string) => mudar(escolhidos.includes(id) ? escolhidos.filter((x) => x !== id) : [...escolhidos, id])
  const doEmail = porEmail ? membros.filter((m) => m.id === porEmail && !escolhidos.includes(m.id)) : []
  const achados = doEmail.length ? doEmail : b.length < 2 || busca.includes('@') && !busca.trim().startsWith('@') ? [] : acharPessoas(membros.filter((m) => !escolhidos.includes(m.id)), busca, (m) => [(m as Membro & { org_nome?: string }).org_nome ?? '', cargo(m)]).slice(0, 60)
  const deCima = doEmail.length || b.length < 2 || busca.includes('@') && !busca.trim().startsWith('@') ? [] : acharPessoas(acima, busca, (m) => [(m as Membro & { org_nome?: string }).org_nome ?? '', cargo(m)]).slice(0, 20)
  const setores = soUma || b.length < 2 ? [] : [...new Set(membros.filter((m) => m.tipo === 'setor' && semAcento(m.setor_nome ?? '').includes(b)).map((m) => m.setor_nome ?? ''))].slice(0, 3)
  const escolher = (ids: string[]) => { mudar(soUma ? ids.slice(0, 1) : [...new Set([...escolhidos, ...ids])]); setBusca('') }
  const sel = escolhidos.map((id) => membros.find((m) => m.id === id)).filter(Boolean) as Membro[]
  return (
    <div className="pessoas pessoas-busca">
      {sel.length > 0 && <div className="pb-sel">{sel.map((m) => (
        <span key={m.id} className="pb-chip"><Avatar nome={m.nome} uid={m.id} on={online?.has(m.id)} /><span><b>{m.nome}</b><small>{cargo(m)}</small>{seloFerias(ferias?.[m.id]) && <small className="fe-selo">{seloFerias(ferias?.[m.id])}</small>}</span>
          <button type="button" aria-label={'Tirar ' + m.nome} onClick={() => alterna(m.id)}>×</button></span>))}</div>}
      <>
        <input className="busca" placeholder="Nome e sobrenome, usuário ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} autoCapitalize="none" />
        {(achados.length > 0 || setores.length > 0 || deCima.length > 0) && <div className="pb-res">
          {achados.map((m) => (
            <button type="button" key={m.id} className="pb-li" onClick={() => escolher([m.id])}>
              <Avatar nome={m.nome} uid={m.id} on={online?.has(m.id)} /><span className="pessoa-nome"><b>{m.nome}</b><small>{cargo(m)}{m.usuario ? ` · @${m.usuario}` : ''}</small>{seloFerias(ferias?.[m.id]) && <small className="fe-selo">{seloFerias(ferias?.[m.id])}</small>}</span>
            </button>))}
          {deCima.map((m) => (
            <button type="button" key={'acima-' + m.id} className="pb-li pb-acima" aria-disabled="true" aria-describedby={aviso === m.id ? 'pb-aviso-acima' : undefined} onClick={() => setAviso(m.id)}>
              <Avatar nome={m.nome} uid={m.id} on={online?.has(m.id)} /><span className="pessoa-nome"><b>{m.nome}</b><small>{cargo(m)}{m.usuario ? ` · @${m.usuario}` : ''}</small></span>
            </button>))}
          {setores.map((st) => { const ids = membros.filter((m) => m.tipo === 'setor' && m.setor_nome === st).map((m) => m.id); return (
            <button type="button" key={st} className="pb-li pb-setor" onClick={() => escolher(ids)}><span className="pessoa-nome"><b>Todo o setor {st}</b><small>{ids.length} {ids.length === 1 ? 'pessoa' : 'pessoas'}</small></span></button>) })}
        </div>}
        {aviso && deCima.some((m) => m.id === aviso) && <p id="pb-aviso-acima" className="dica pb-aviso-acima" role="status">{avisoAcima(deCima.find((m) => m.id === aviso)!.nome)}</p>}
        {b.length >= 2 && !achados.length && !setores.length && !deCima.length && <p className="dica">{busca.includes('@') && !busca.trim().startsWith('@') ? 'Ninguém daqui com esse e-mail (confira se está completo).' : 'Ninguém encontrado.'}</p>}
        {poucos && !b && <div className="pb-poucos">{membros.filter((m) => !escolhidos.includes(m.id)).map((m) => (
          <button type="button" key={m.id} className="pb-op" onClick={() => alterna(m.id)}>+ {m.nome}</button>))}</div>}
      </>
    </div>
  )
}

/** Ajuda "?" (dono 07/12): telas com título conhecido ganham o "?" ao lado do nome. */
const AJUDA_TITULO: [RegExp, string][] = [[/^Demandas( em aberto| atrasadas| urgentes| fechadas)?$|^Todas as demandas$|^Monitoramentos$|^Obras$|^Projetos e obras$|^Comandos e Tarefas$|^Minhas tarefas$/, 'demandas'], [/^Reuniões$/, 'reunioes'], [/^Chat$/, 'chat'], [/^Configurações$/, 'ajustes'],
  [/^Avisos$|^Novo aviso$/, 'avisos'], [/^Sala de Comando$/, 'sala'], [/^Secretarias$/, 'secretarias'], [/^Antessala/, 'antessala'], [/^Acessos e convites$/, 'adm'], [/^Novo /, 'novo']]
export const Titulo = ({ sobre, titulo, children, ajuda }: { sobre?: string; titulo: string; children?: ReactNode; ajuda?: string }) => {
  const chave = ajuda ?? AJUDA_TITULO.find(([r]) => r.test(titulo))?.[1]
  return <div className="titulo">{sobre && <p className="sobre">{sobre}</p>}<h1>{titulo}{chave && <Ajuda chave={chave} />}</h1>{children}</div>
}
