/*
 * Minhas anotações (dono 27/12 22h20; desenho "Linha do tempo com o Timi", escolhido às 22h51).
 * Tela grande: a linha do tempo de um lado e o Timi aberto do outro; abre com a senha e tranca de novo após 2 minutos sem uso.
 * Celular (Órbita): abre sem senha, com o anel, a fala do Timi e a linha do tempo, para coisas rápidas.
 * Só a pessoa vê as dela, também no banco (src/lib/anotacoes.ts, scripts/regras.mjs).
 */
import './anotacoes.css'
import { useEffect, useMemo, useState } from 'react'
import type { Membro } from '../lib/modelo'
import { apagarAnotacao, escutarAnotacoes, fixarAnotacao, horaDe, maisNovas, mudarAnotacao, porDia, type Anotacao } from '../lib/anotacoes'
import { anotacoesLivres, destrancarAnotacoes, usouAnotacoes } from '../lib/anotacoesSenha'
import { criarAberto } from '../lib/abertos'
import { inicioDia } from '../lib/ferias'
import { emEspelho } from '../lib/espelho'
import { perguntarAoTimi } from '../lib/timi'
import { useOrbita } from './fone/Orbita'
import { abrirTimi } from './Assessor'
import { pedirSenha } from './PedirSenha'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { useAcao } from '../ui'

export function useAnotacoes(uid: string) {
  const [l, setL] = useState<Anotacao[]>([])
  useEffect(() => { if (!uid) { setL([]); return } return escutarAnotacoes(uid, setL) }, [uid])
  return l
}

/** O que o Timi diz no alto do celular: conta de hoje e a última, sem precisar perguntar. */
export function falaDasAnotacoes(l: Anotacao[], agora = Date.now()): string {
  if (!l.length) return 'Você ainda não tem anotação. Toque em Anotar e me diga o que guardar.'
  const n = maisNovas(l), hoje = porDia(n, agora)[0], de = hoje?.dia === 'Hoje' ? hoje.lista.length : 0, u = n[0]
  const curto = u.texto.length > 90 ? u.texto.slice(0, 88).replace(/\s\S*$/, '') + '…' : u.texto
  return `${de ? `Hoje você anotou ${de === 1 ? 'uma' : de}. ` : ''}A última foi ${de ? 'às' : 'em'} ${de ? horaDe(u.em) : new Date(u.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })}: ${curto}`
}

export function Anotacoes({ eu }: { eu: Membro }) {
  const orbita = useOrbita(), espelho = emEspelho()
  const [livre, setLivre] = useState(() => anotacoesLivres())
  // tela grande: pede a senha ao entrar; com a tela aberta, cada uso renova os 2 minutos e, parada, tranca de novo
  useEffect(() => { if (!livre && !espelho) void destrancarAnotacoes().then(setLivre) }, [])
  useEffect(() => {
    if (orbita || !livre) return
    const f = () => usouAnotacoes(), ev = ['pointerdown', 'keydown', 'wheel', 'input', 'touchstart'] as const
    ev.forEach((e) => addEventListener(e, f, { capture: true, passive: true }))
    const t = setInterval(() => { if (!anotacoesLivres()) setLivre(false) }, 5000)
    return () => { clearInterval(t); ev.forEach((e) => removeEventListener(e, f, { capture: true })) }
  }, [orbita, livre])
  // o Timi fica aberto do lado, como no desenho
  useEffect(() => { if (!orbita && livre && !espelho) abrirTimi() }, [orbita, livre])
  const lista = useAnotacoes(livre && !espelho ? eu.id : '')

  if (espelho) return <section className="an an-tranca"><h1>Minhas anotações</h1><p>As anotações são só da pessoa. No Entrar como elas não abrem.</p></section>
  if (!livre) return (
    <section className="an an-tranca">
      <span className="an-cadeado"><Icone n="cadeado" t={30} /></span>
      <h1>Minhas anotações</h1>
      <p>Na tela grande, suas anotações abrem com a sua senha. Só você vê.</p>
      <button type="button" className="primario" onClick={() => void destrancarAnotacoes().then(setLivre)}>Abrir com a senha <Ajuda chave="an-abrir-senha" /></button>
    </section>
  )
  return orbita ? <NoCelular eu={eu} lista={lista} /> : <NaTelaGrande eu={eu} lista={lista} />
}

function NaTelaGrande({ eu, lista }: { eu: Membro; lista: Anotacao[] }) {
  const grupos = useMemo(() => porDia(lista), [lista]), fixadas = lista.filter((a) => a.fixada).length
  return (
    <section className="an an-grande" aria-label="Minhas anotações">
      <header className="an-cab">
        <div><p className="an-sobre">Só você vê</p><h1>Minhas anotações</h1></div>
        <div className="an-contas"><span><b>{lista.length}</b><small>guardadas</small></span>{fixadas > 0 && <span className="an-ouro"><b>{fixadas}</b><small>{fixadas === 1 ? 'fixada' : 'fixadas'}</small></span>}</div>
        <button type="button" className="an-falar" onClick={() => abrirTimi()}><Icone n="mic" t={19} />Falar com o Timi <Ajuda chave="an-falar-timi" /></button>
      </header>
      {lista.length ? <Linha eu={eu} grupos={grupos} /> : <p className="an-vazio">Nenhuma anotação ainda. Diga ao Timi “anota que…” e ela aparece aqui.</p>}
    </section>
  )
}

function NoCelular({ eu, lista }: { eu: Membro; lista: Anotacao[] }) {
  const grupos = useMemo(() => porDia(lista), [lista]), n = lista.length, volta = 2 * Math.PI * 44, cheio = Math.min(1, n / 20)
  return (
    <section className="an an-fone" aria-label="Minhas anotações">
      <div className="an-topo">
        <div className="an-anel" aria-hidden="true">
          <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" className="an-trilho" /><circle cx="50" cy="50" r="44" className="an-cheio" strokeDasharray={`${volta * cheio} ${volta}`} transform="rotate(-90 50 50)" /></svg>
          <b>{n}</b>
        </div>
        <div><h1>Minhas anotações</h1><p className="an-so">Só você vê</p></div>
      </div>
      <div className="an-timi"><p className="an-timi-quem"><span className="an-bola" aria-hidden="true" />Timi</p><p>{falaDasAnotacoes(lista)}</p></div>
      <div className="orb-botoes">
        <button type="button" className="orb-bt cheio" onClick={() => perguntarAoTimi('Anota para mim')}><Icone n="mic" t={18} />Anotar <Ajuda chave="an-anotar" /></button>
        <button type="button" className="orb-bt" onClick={() => perguntarAoTimi('Quais as minhas últimas anotações?')}>Perguntar <Ajuda chave="an-perguntar" /></button>
      </div>
      {n > 0 && <Linha eu={eu} grupos={grupos} />}
    </section>
  )
}

function Linha({ eu, grupos }: { eu: Membro; grupos: { dia: string; lista: Anotacao[] }[] }) {
  const [aberta, setAberta] = useState(''), [editando, setEditando] = useState(''), [texto, setTexto] = useState('')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  const hojeIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
  return (
    <div className="an-linha">
      <Mensagens />
      {grupos.map((g) => (
        <section key={g.dia} className="an-dia" aria-label={g.dia}>
          <p className="an-dia-nome">{g.dia}</p>
          <ol>
            {g.lista.map((a) => (
              <li key={a.id} className={'an-item' + (aberta === a.id ? ' aberta' : '') + (a.fixada ? ' fixada' : '')}>
                <time className="an-hora">{horaDe(a.em)}</time>
                <span className="an-ponto" aria-hidden="true" />
                <div className="an-corpo">
                  {editando === a.id ? <>
                    <label className="an-editar"><textarea aria-label="Mudar a anotação" value={texto} maxLength={2000} rows={Math.min(8, Math.max(2, Math.ceil(texto.length / 60)))} onChange={(e) => setTexto(e.target.value)} autoFocus /></label>
                    <div className="an-acoes">
                      <button type="button" className="primario" disabled={ocupado || !texto.trim()} onClick={() => void executar(async () => { await mudarAnotacao(eu.id, a.id, texto); setEditando(''); setAviso('Anotação mudada.') })}>Salvar</button>
                      <button type="button" onClick={() => setEditando('')}>Cancelar</button>
                    </div>
                  </> : <button type="button" className="an-texto" aria-expanded={aberta === a.id} onClick={() => setAberta(aberta === a.id ? '' : a.id)}>
                    <span>{a.texto}</span>
                    <small>{a.fixada ? <span className="an-ouro">Fixada · </span> : null}{a.origem === 'timi' ? 'ditada ao Timi' : 'escrita'}{a.editada_em ? ' · mudada' : ''}</small>
                  </button>}
                  {aberta === a.id && editando !== a.id && (
                    <div className="an-acoes">
                      <button type="button" disabled={ocupado} onClick={() => void executar(() => fixarAnotacao(eu.id, a.id, !a.fixada))}><Icone n="fixar" t={17} />{a.fixada ? 'Tirar do topo' : 'Fixar'}</button>
                      <button type="button" disabled={ocupado} onClick={() => { setTexto(a.texto); setEditando(a.id) }}><Icone n="lapis" t={17} />Mudar</button>
                      <button type="button" disabled={ocupado} onClick={() => void executar(async () => { await criarAberto(eu.id, { titulo: a.texto.slice(0, 140), descricao: a.texto.length > 140 ? a.texto : undefined, prioridade: 'normal', data: inicioDia(hojeIso()) }, []); setAviso('Virou lembrete para hoje. Está em Meus lembretes.') })}><Icone n="relogio" t={17} />Virar lembrete</button>
                      <button type="button" className="an-apagar" disabled={ocupado} onClick={() => void pedirSenha('Apagar a anotação.').then((ok) => { if (ok) void executar(async () => { await apagarAnotacao(eu.id, a.id); setAberta(''); setAviso('Anotação apagada.') }) })}><Icone n="lixo" t={17} />Apagar</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
