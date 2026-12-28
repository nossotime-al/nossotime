import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SeloCobrado } from './SeloCobrado'
import { atasParaFazer } from '../lib/ata'
import { atrasado, cartao, ehChefe, fechado, quando, soAcompanha, cargoDaPessoa, nomeTipo, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { cobrancasPendentes, escutarConversas, responderReuniao } from '../lib/dados'
import { chefeMeMandou, darCiencia, semCiencia } from '../lib/ciencia'
import { lerTelaCelular, type TelaCelular } from '../lib/telaCelular'
import { CartaoItem, useAcao } from '../ui'
import { EquipeOnline } from './EquipeOnline'
import { AlertasRecursos } from './AlertasRecursos'
import { abrirFolha } from './Folha'
import { Ajuda } from './Ajuda'
import { useAparencia } from '../lib/aparencia'
import { PainelOrbita, type AcaoOrbita } from './fone/Telas'
import { useOrbita } from './fone/Orbita'
import { LicaoDoDia } from './fone/Ensino'
import './celular.css'

/*
 * B3-07 · celular (dono 07/12): o celular é só para agir; a tela grande tem tudo.
 * Duas telas: CHEFE (Prefeito/Governador, Vice, Secretário) e FUNCIONÁRIO (gabinetes e servidor).
 * Três modelos (A Foco do dia = padrão, B abas e cartões deslizantes, C mosaico); a pessoa escolhe em Configurações.
 */
type P = {
  eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; reunioes: Reuniao[]; ir: (h: string) => void
  nomeOrg?: string; alertasTodas: boolean; verSaude: boolean
  /** troca de layout da página principal (dono 24/12), sempre à vista */
  botaoLayout?: ReactNode
}
type Cor = 'verm' | 'ouro' | 'azul'
type Acao = { k: string; cor: Cor; titulo: string; sub: string; botao: string; botaoCor: 'verm' | 'azul' | 'cinza'; agir: () => void | Promise<void>; abrir: () => void; texto?: string; item?: Item }

const FUSO = 'America/Maceio'
const dia = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: FUSO })
const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).replace(':', 'h').replace(/h00$/, 'h')
const ha = (ms: number) => { const m = Math.max(1, Math.round((Date.now() - ms) / 6e4)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : Math.round(m / 1440) === 1 ? 'há 1 dia' : `há ${Math.round(m / 1440)} dias` }
const primeiro = (n?: string) => (n || '').trim().split(/\s+/)[0] || ''

export function useTelaCelular(): TelaCelular {
  const [t, setT] = useState(lerTelaCelular)
  useEffect(() => { const f = () => setT(lerTelaCelular()); addEventListener('nt-tela-celular', f); return () => removeEventListener('nt-tela-celular', f) }, [])
  return t
}

export function InicioCelular({ eu, itens, membros, online, reunioes, ir, nomeOrg, alertasTodas, verSaude, botaoLayout }: P) {
  const modelo = useTelaCelular()
  const ap = useAparencia(), orbita = useOrbita()
  const chefe = ehChefe(eu.tipo) || Boolean(eu.dono)
  const { ocupado, executar, Mensagens } = useAcao()
  const [chats, setChats] = useState(0)
  useEffect(() => escutarConversas(eu.id, (c) => setChats(c.filter((x) => !x.lida).length)), [eu.id])
  const agora = Date.now()
  // dono 07/12: nada infinito na tela. Mostra 3; "Ver mais" abre até 10; o resto fica em Demandas
  const [todas, setTodas] = useState(false)
  const abrirI = (i: Item) => abrirFolha({ tipo: 'item', item: i })

  // ---------- o que pede você ----------
  const acoes: Acao[] = []
  for (const { item, c } of cobrancasPendentes(itens, eu.id)) acoes.push({
    k: 'cb' + item.id + c.em, cor: 'verm', titulo: `Cobrança: ${item.titulo}`, sub: `${c.assinatura || c.nome} · ${ha(c.em)}`,
    texto: c.texto, botao: 'Responder', botaoCor: 'verm', agir: () => ir('#item/' + item.id), abrir: () => ir('#item/' + item.id),
  })
  const ciencia = semCiencia(itens, membros, eu.id)
  for (const i of ciencia) acoes.push({
    k: 'ci' + i.id, cor: 'ouro', titulo: `${i.criador_assinatura || i.criador_nome || 'Seu chefe'} mandou: ${i.titulo}`,
    sub: `${i.prazo ? (dia(i.prazo) === dia(agora) ? `Prazo hoje ${hora(i.prazo)}` : `Prazo ${quando(i.prazo)}`) + ' · ' : ''}dar ciência`,
    texto: i.descricao, botao: 'Dar ciência', botaoCor: 'azul', agir: () => darCiencia(eu, [i.id]), abrir: () => abrirI(i),
  })
  const convites = reunioes.filter((r) => r.status !== 'encerrada' && r.participantes?.[eu.id]?.status === 'convidado')
  for (const r of convites) {
    const verm = cartao(r) === 'vermelho'
    const n = Object.keys(r.participantes ?? {}).length
    acoes.push({
      k: 'r' + r.id, cor: verm ? 'verm' : 'azul', titulo: `${verm ? 'Convocação' : 'Reunião'} ${dia(r.quando) === dia(agora) ? 'às ' + hora(r.quando) : quando(r.quando)} · ${r.assunto}`,
      sub: `${r.local || (r.link ? 'online' : r.criador_nome)} · ${n} ${n === 1 ? 'pessoa' : 'pessoas'}`,
      botao: verm ? 'Ciente' : 'Aceitar', botaoCor: verm ? 'verm' : 'azul',
      agir: () => responderReuniao(r.id, eu, verm ? 'ciente' : 'aceito'), abrir: () => ir('#reuniao/' + r.id),
    })
  }
  // dono 25/12: a ata que esta pessoa ficou de fazer (aparece no dia e fica até ser enviada)
  const convidadas = new Set(convites.map((r) => r.id))
  for (const r of atasParaFazer(eu.id, reunioes)) if (r.quando <= agora || !convidadas.has(r.id)) acoes.push({
    k: 'ra_' + r.id, cor: r.quando <= agora ? 'ouro' : 'azul', titulo: `Você faz a ata: ${r.assunto}`, sub: `${quando(r.quando)} · ${r.criador_nome} escolheu você`,
    botao: r.quando <= agora ? 'Fazer a ata' : 'Abrir', botaoCor: 'azul', agir: () => ir('#reuniao/' + r.id), abrir: () => ir('#reuniao/' + r.id),
  })
  const jaListado = new Set(acoes.map((a) => a.k.slice(2)))
  const meus = itens.filter((i) => !fechado(i) && (chefe ? i.criador === eu.id || Boolean(i.monitores?.[eu.id]) : (Boolean(i.participantes?.[eu.id]) && !soAcompanha(i, eu.id)) || i.criador === eu.id))
  const atrasados = meus.filter((i) => atrasado(i, agora)).sort((a, b) => a.prazo - b.prazo)
  for (const i of atrasados) if (!jaListado.has(i.id)) acoes.push({
    k: 'at' + i.id, cor: 'verm', titulo: i.titulo, sub: `Atrasado ${ha(i.prazo)}${i.responsavel_nome ? ' · ' + primeiro(i.responsavel_nome) : ''}`,
    texto: i.descricao, botao: chefe ? 'Ver' : 'Abrir', botaoCor: 'verm', agir: () => abrirI(i), abrir: () => abrirI(i), item: i,
  })
  const hoje = meus.filter((i) => !atrasado(i, agora) && i.prazo && dia(i.prazo) === dia(agora))
  for (const i of hoje) if (!jaListado.has(i.id)) acoes.push({
    k: 'hj' + i.id, cor: 'azul', titulo: i.titulo, sub: `Vence hoje às ${hora(i.prazo)}${i.responsavel === eu.id ? ' · você é o responsável' : ''}`,
    texto: i.descricao, botao: 'Abrir', botaoCor: 'azul', agir: () => abrirI(i), abrir: () => abrirI(i), item: i,
  })

  // ---------- números ----------
  const abertos = meus.length
  const semanaAtras = agora - 7 * 864e5
  const concluidas = itens.filter((i) => i.status === 'resolvido' && (i.fechamento?.em ?? 0) >= semanaAtras && (chefe ? i.criador === eu.id : i.fechamento?.uid === eu.id || Boolean(i.participantes?.[eu.id]))).length
  const doChefe = chefeMeMandou(itens, membros, eu.id).length + chefeMeMandou(itens, membros, eu.id, 'gabinete').length
  const on = membros.filter((m) => m.ativo && online.has(m.id) && m.id !== eu.id)

  // ---------- cabeçalho ----------
  const h = Number(new Date().toLocaleString('en-US', { timeZone: FUSO, hour: 'numeric', hour12: false }))
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const hojeTxt = new Date().toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' }).replace(/-feira/, '')
  const linhaCima = chefe ? hojeTxt.charAt(0).toUpperCase() + hojeTxt.slice(1) : [nomeTipo(eu.tipo), eu.setor_nome, nomeOrg].filter(Boolean).join(' · ')
  const nomeChefe = cargoDaPessoa(eu) ? `${cargoDaPessoa(eu)} ${primeiro(eu.nome)}` : primeiro(eu.nome)
  const cab = (
    <header className="cel-cab">
      {botaoLayout && <span className="cel-layout">{botaoLayout}</span>}
      <small>{linhaCima}</small>
      <h1>{saud}, <span className="cel-nome">{nomeChefe}</span></h1>
    </header>
  )
  const n = acoes.length
  const resumoTxt = n === 0 ? 'Nada pendente agora. Bom trabalho.' : resumo(acoes)
  const alertas = chefe && <div className="cel-alertas">
    <AlertasRecursos eu={eu} todas={alertasTodas} nomeOrg={nomeOrg ?? ''} />
    {verSaude && <AlertasRecursos tipo="saude" eu={eu} todas={alertasTodas} nomeOrg={nomeOrg ?? ''} />}
  </div>
  const botaoAcao = (a: Acao) => (
    <button type="button" className={'cel-btn ' + a.botaoCor} disabled={ocupado} onClick={(e) => { e.stopPropagation(); void executar(async () => { await a.agir() }) }}>{a.botao}</button>
  )
  const linhaAcao = (a: Acao) => (
    <div key={a.k} className={'cel-acao ' + a.cor} role="button" tabIndex={0} onClick={a.abrir} onKeyDown={(e) => { if (e.key === 'Enter') a.abrir() }}>
      <span className="cel-acao-txt"><b>{a.titulo}</b><small>{a.sub}</small>{a.item && <SeloCobrado i={a.item} />}</span>
      {botaoAcao(a)}
    </div>
  )
  const numerosBtns = chefe
    ? <>
      <button type="button" className="cel-num n-verm" onClick={() => ir('#caixa/atrasados')}><em className="verm">atrasados</em><b>{atrasados.length}</b><small>de {abertos} comandos abertos</small></button>
      <button type="button" className="cel-num n-verde" onClick={() => ir('#chat')}><em className="verde">online</em><b>{on.length}</b><small>pessoas da equipe agora</small></button>
    </>
    : <>
      <button type="button" className="cel-num n-verm" onClick={() => ir('#caixa/atrasados')}><em className="verm">atrasadas</em><b>{atrasados.length}</b><small>de {abertos} abertas</small></button>
      <button type="button" className="cel-num n-verde" onClick={() => ir('#caixa/resolvidos')}><em className="verde">semana</em><b>{concluidas}</b><small>concluídas</small></button>
    </>
  const numeros = <div className="cel-dois">{numerosBtns}</div>

  // ---------- Modelo A nas aparências novas (lote 1, 13/12): mesmo conteúdo e mesmas ações, desenho de cada aparência ----------
  const pedeTxt = n === 0 ? 'Tudo em dia' : `${n} ${n === 1 ? 'coisa' : 'coisas'} ${chefe ? (n === 1 ? 'pede' : 'pedem') + ' você' : 'para hoje'}`
  const visiveis = acoes.slice(0, todas ? LIMITE_ABERTO : LIMITE)
  const segmentos = TIPOS_ACAO.map((t) => ({ ...t, q: acoes.filter((a) => tipoDaAcao(a).id === t.id).length })).filter((t) => t.q > 0)
  const barra = n > 0 && (
    <div className="ap-seg" aria-hidden="true">
      <span className="ap-seg-barra">{segmentos.map((t) => <i key={t.id} className={'s-' + t.cor} style={{ flexGrow: t.q }} />)}</span>
      <span className="ap-seg-leg">{segmentos.map((t) => <small key={t.id}><i className={'s-' + t.cor} />{t.q} {t.nome.toLowerCase()}</small>)}</span>
    </div>
  )
  const linhaNova = (a: Acao) => {
    const t = tipoDaAcao(a)
    return (
      <div key={a.k} className={'cel-acao ap-acao ' + a.cor} role="button" tabIndex={0} onClick={a.abrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.abrir() } }}>
        <span className="cel-acao-txt"><em className={'ap-tag t-' + t.cor}>{t.nome}</em><b>{a.titulo}</b><small>{a.sub}</small>{a.item && <SeloCobrado i={a.item} />}</span>
        {botaoAcao(a)}
      </div>
    )
  }
  if (modelo === 'A' && ap === 'aurora') return (
    <div className="cel ap-ini ap-ini-aurora">
      {cab}
      <section className="ap-foco">
        <div className="ap-foco-t">
          <Anel n={n} />
          <span><b>{pedeTxt}</b><small>{n ? 'Para resolver agora' : resumoTxt}</small></span>
          <Ajuda chave="cel-anel" className="cel-foco-aj" />
        </div>
        {barra}
      </section>
      <Mensagens />
      {n > 0 && <Secao ajuda="cel-acoes" titulo="Para resolver agora"><div className="cel-lista">{visiveis.map(linhaNova)}</div><MaisMenos total={n} todas={todas} setTodas={setTodas} ir={ir} /></Secao>}
      <Secao ajuda={chefe ? 'cel-numeros' : 'cel-tarefas'} titulo={chefe ? 'Seus números' : 'Minhas tarefas'} ver={() => ir('#caixa/abertos')} verTxt={chefe ? 'ver comandos' : 'ver todas'}>{numeros}</Secao>
      {alertas && <Secao ajuda="cel-alertas" titulo="Alertas">{alertas}</Secao>}
    </div>
  )
  // dono 24/12 11h40 ("Escolho órbita"): o que pede a pessoa no centro, girando; as mesmas ações e os mesmos números
  if (orbita) {
    const listados = new Set(acoes.flatMap((a) => [a.item?.id ?? '', a.k.slice(2)]))
    const paraOrbita = (a: Acao): AcaoOrbita => ({ ...a, tipo: tipoDaAcao(a).nome, reuniao: a.k[0] === 'r' ? convites.find((r) => 'r' + r.id === a.k) : undefined })
    return <PainelOrbita data={linhaCima} nome={`${saud}, ${nomeChefe}`} acoes={acoes.map(paraOrbita)} outros={meus.filter((i) => !listados.has(i.id) && !acoes.some((a) => a.k.startsWith('cb' + i.id))).sort((a, b) => a.prazo - b.prazo)}
      abrirItem={abrirI} ocupado={ocupado} fazer={(f) => void executar(async () => { await f() })} podeCobrar={chefe} ir={ir} licao={<LicaoDoDia eu={eu} />} mensagens={<Mensagens />} resumo={resumoTxt} verTxt={chefe ? 'Ver comandos' : 'Ver todas'} ajuda={<Ajuda chave="cel-acoes" />} alertas={alertas}
      numeros={[{ nome: `${chefe ? 'atrasados' : 'atrasadas'} de ${abertos}`, valor: atrasados.length, de: abertos, cor: 'ruim', ir: () => ir('#caixa/atrasados') },
        chefe ? { nome: 'online agora', valor: on.length, cor: 'bom', ir: () => ir('#chat') } : { nome: 'concluídas na semana', valor: concluidas, cor: 'bom', ir: () => ir('#caixa/resolvidos') }]} />
  }
  if (modelo === 'A' && ap === 'cockpit') return (
    <div className="cel ap-ini ap-ini-cockpit">
      {cab}
      <div className="ap-tiles">
        <div className="cel-num ap-tile-pede"><em>{chefe ? 'pedem você' : 'para hoje'}</em><b>{n}</b><small>{n ? 'na fila' : 'tudo em dia'}</small><Ajuda chave="cel-anel" className="cel-foco-aj" /></div>
        {numerosBtns}
      </div>
      <Mensagens />
      <Secao ajuda="cel-acoes" titulo={`Fila de atenção · ${n}`} ver={n > LIMITE ? () => ir('#caixa/abertos') : undefined} verTxt="tudo">
        {n ? <><div className="cel-lista">{visiveis.map(linhaNova)}</div><MaisMenos total={n} todas={todas} setTodas={setTodas} ir={ir} /></> : <p className="cel-vazio">{resumoTxt}</p>}
      </Secao>
      <Secao ajuda={chefe ? 'cel-numeros' : 'cel-tarefas'} titulo={chefe ? 'Meus comandos' : 'Minhas tarefas'} ver={() => ir('#caixa/abertos')} verTxt={chefe ? 'ver comandos' : 'ver todas'}><p className="ap-resumo">{resumoTxt}</p></Secao>
      {alertas && <Secao ajuda="cel-alertas" titulo="Alertas">{alertas}</Secao>}
    </div>
  )
  if (modelo === 'A' && ap === 'marca') {
    const [prim, ...resto] = visiveis
    const tp = prim && tipoDaAcao(prim)
    return (
      <div className="cel ap-ini ap-ini-marca">
        <div className="ap-faixa">
          {cab}
          <p className="ap-pede"><b>{pedeTxt}</b><Ajuda chave="cel-anel" className="cel-foco-aj" /></p>
          <small className="ap-pede-sub">{resumoTxt}</small>
        </div>
        <Mensagens />
        {prim && tp && (
          <article className={'ap-destaque ' + prim.cor} role="button" tabIndex={0} onClick={prim.abrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); prim.abrir() } }}>
            <span className="ap-destaque-cab"><em className={'ap-tag t-' + tp.cor}>{tp.nome}</em><small>1 de {n}</small><Ajuda chave="cel-acoes" /></span>
            <h3>{prim.titulo}</h3>
            {prim.item && <SeloCobrado i={prim.item} />}
            <p>{prim.texto || prim.sub}</p>
            {prim.texto && <small className="ap-destaque-sub">{prim.sub}</small>}
            <span className="cel-cartao-acoes">{botaoAcao(prim)}{!['Ver', 'Abrir'].includes(prim.botao) && <button type="button" className="cel-btn cinza" onClick={(e) => { e.stopPropagation(); prim.abrir() }}>Abrir</button>}</span>
          </article>
        )}
        {(resto.length > 0 || n > LIMITE) && <Secao titulo="Também para agora"><div className="cel-lista">{resto.map(linhaNova)}</div><MaisMenos total={n} todas={todas} setTodas={setTodas} ir={ir} /></Secao>}
        <Secao ajuda={chefe ? 'cel-numeros' : 'cel-tarefas'} titulo={chefe ? 'Seus números' : 'Minhas tarefas'} ver={() => ir('#caixa/abertos')} verTxt={chefe ? 'ver comandos' : 'ver todas'}>{numeros}</Secao>
        {alertas && <Secao ajuda="cel-alertas" titulo="Alertas">{alertas}</Secao>}
      </div>
    )
  }

  // ---------- Modelo A · Foco do dia ----------
  if (modelo === 'A') return (
    <div className="cel cel-a">
      {cab}
      <section className="cel-foco">
        <Anel n={n} />
        <Ajuda chave="cel-anel" className="cel-foco-aj" />
        <span><b>{n === 0 ? 'Tudo em dia' : `${n} ${n === 1 ? 'coisa' : 'coisas'} ${chefe ? (n === 1 ? 'pede' : 'pedem') + ' você' : 'para hoje'}`}</b><small>{resumoTxt}</small></span>
      </section>
      <Mensagens />
      {acoes.length > 0 && <p className="cel-dica">Para resolver agora<Ajuda chave="cel-acoes" /></p>}
      <div className="cel-lista">{acoes.slice(0, todas ? LIMITE_ABERTO : LIMITE).map(linhaAcao)}</div>
      <MaisMenos total={acoes.length} todas={todas} setTodas={setTodas} ir={ir} />
      <Secao ajuda={chefe ? 'cel-numeros' : 'cel-tarefas'} titulo={chefe ? 'Seus números' : 'Minhas tarefas'} ver={() => ir('#caixa/abertos')} verTxt={chefe ? 'ver comandos' : 'ver todas'}>{numeros}</Secao>
      {alertas && <Secao ajuda="cel-alertas" titulo="Alertas">{alertas}</Secao>}
    </div>
  )

  // ---------- Modelo B · Abas e cartões deslizantes ----------
  if (modelo === 'B') return <ModeloB cab={cab} chefe={chefe} acoes={acoes} botaoAcao={botaoAcao} Mensagens={Mensagens}
    lista={meus.sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || a.prazo - b.prazo)} abrirI={abrirI}
    alertas={alertas} equipe={<EquipeOnline pessoas={on} ir={ir} />} ir={ir} />

  // ---------- Modelo C · Mosaico ----------
  return <ModeloC cab={cab} chefe={chefe} n={n} lista={<><Mensagens /><div className="cel-lista">{acoes.slice(0, todas ? LIMITE_ABERTO : LIMITE).map(linhaAcao)}</div><MaisMenos total={acoes.length} todas={todas} setTodas={setTodas} ir={ir} /></>}
    doChefe={doChefe} abertos={abertos} chats={chats} alertas={alertas} ir={ir} />
}

const LIMITE = 3, LIMITE_ABERTO = 10
/** Tipo de cada coisa que pede você, pela chave que a lista já usa (cb, ci, r, at, hj). Só para o desenho. */
const TIPOS_ACAO: { id: string; nome: string; cor: 'verm' | 'ouro' | 'azul' }[] = [
  { id: 'cb', nome: 'Cobrança', cor: 'verm' }, { id: 'ci', nome: 'Ciência', cor: 'ouro' }, { id: 'r', nome: 'Reunião', cor: 'azul' },
  { id: 'at', nome: 'Atrasado', cor: 'verm' }, { id: 'hj', nome: 'Vence hoje', cor: 'azul' },
]
function tipoDaAcao(a: Acao) {
  const t = TIPOS_ACAO.find((x) => a.k.startsWith(x.id)) ?? TIPOS_ACAO[4]
  return t.id === 'r' && a.cor === 'verm' ? { ...t, nome: 'Convocação', cor: 'verm' as const } : t
}
function MaisMenos({ total, todas, setTodas, ir }: { total: number; todas: boolean; setTodas: (v: boolean) => void; ir: (h: string) => void }) {
  if (total <= LIMITE) return null
  if (!todas) return <button type="button" className="cel-mais" onClick={() => setTodas(true)}>Ver mais ({total - LIMITE})</button>
  return <span className="cel-mais-linha">
    <button type="button" className="cel-mais" onClick={() => setTodas(false)}>Mostrar menos</button>
    {total > LIMITE_ABERTO && <button type="button" className="cel-mais" onClick={() => ir('#caixa/abertos')}>Ver todas ({total}) em Demandas</button>}
  </span>
}

function resumo(acoes: Acao[]): string {
  const c = (p: string) => acoes.filter((a) => a.k.startsWith(p)).length
  const partes: string[] = []
  const cb = c('cb'), ci = c('ci'), r = c('r'), at = c('at'), hj = c('hj')
  if (cb) partes.push(`${cb} cobrança${cb > 1 ? 's' : ''}`)
  if (ci) partes.push(`${ci} ciência${ci > 1 ? 's' : ''}`)
  if (r) partes.push(`${r} reuni${r > 1 ? 'ões' : 'ão'}`)
  if (at) partes.push(`${at} atrasad${at > 1 ? 'os' : 'o'}`)
  if (hj) partes.push(`${hj} vencendo hoje`)
  const t = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1] : partes[0]
  return t.charAt(0).toUpperCase() + t.slice(1) + '.'
}

function Anel({ n }: { n: number }) {
  return <i className={'cel-anel' + (n ? '' : ' ok')} aria-hidden="true"><b>{n}</b></i>
}

function Secao({ titulo, ver, verTxt = 'ver todos', children, ajuda }: { titulo: string; ver?: () => void; verTxt?: string; children: ReactNode; ajuda?: string }) {
  return (
    <section className="cel-secao">
      <h2><span>{titulo}{ajuda && <Ajuda chave={ajuda} />}</span>{ver && <button type="button" onClick={ver}>{verTxt}</button>}</h2>
      {children}
    </section>
  )
}

function ModeloB({ cab, chefe, acoes, botaoAcao, Mensagens, lista, abrirI, alertas, equipe, ir }: {
  cab: ReactNode; chefe: boolean; acoes: Acao[]; botaoAcao: (a: Acao) => ReactNode; Mensagens: () => ReactNode
  lista: Item[]; abrirI: (i: Item) => void; alertas: ReactNode; equipe: ReactNode; ir: (h: string) => void
}) {
  const [aba, setAba] = useState<'agir' | 'lista' | 'alertas' | 'equipe'>('agir')
  const [atual, setAtual] = useState(0)
  const trilho = useRef<HTMLDivElement>(null)
  const abas: [typeof aba, string][] = [['agir', `Agir${acoes.length ? ' ' + acoes.length : ''}`], ['lista', chefe ? 'Comandos' : 'Tarefas'], ...(alertas ? [['alertas', 'Alertas'] as [typeof aba, string]] : []), ['equipe', 'Equipe']]
  const rolar = () => { const t = trilho.current; if (t) setAtual(Math.round(t.scrollLeft / Math.max(1, t.clientWidth))) }
  const prox = acoes.slice(atual + 1, atual + 3).map((a) => a.titulo.split(':')[0]).join(' · ')
  return (
    <div className="cel cel-b">
      {cab}
      <p className="cel-dica">Uma coisa por vez: deslize para o lado<Ajuda chave="cel-acoes" /></p>
      <nav className="cel-abas" role="tablist">
        {abas.map(([id, t]) => <button key={id} type="button" role="tab" aria-selected={aba === id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)}>{t}</button>)}
      </nav>
      <Mensagens />
      {aba === 'agir' && (acoes.length ? <>
        <div className="cel-trilho" ref={trilho} onScroll={rolar}>
          {acoes.slice(0, LIMITE_ABERTO).map((a, k) => (
            <article key={a.k} className={'cel-cartao ' + a.cor}>
              <small className="cel-cont">{k + 1} DE {Math.min(acoes.length, LIMITE_ABERTO)}</small>
              <h3>{a.titulo}</h3>
              {a.item && <SeloCobrado i={a.item} />}
              <p>{a.texto || a.sub}</p>
              <span className="cel-cartao-acoes">{botaoAcao(a)}{!['Ver', 'Abrir'].includes(a.botao) && <button type="button" className="cel-btn cinza" onClick={a.abrir}>Abrir</button>}</span>
            </article>
          ))}
        </div>
        <div className="cel-pontos" aria-hidden="true">{acoes.slice(0, LIMITE_ABERTO).map((a, k) => <i key={a.k} className={k === atual ? 'on' : ''} />)}</div>
        {acoes.length > LIMITE_ABERTO && <button type="button" className="cel-mais" onClick={() => ir('#caixa/abertos')}>Ver todas ({acoes.length}) em Demandas</button>}
        {prox && <div className="cel-acao azul"><span className="cel-acao-txt"><b>Deslize para o próximo</b><small>{prox}</small></span></div>}
      </> : <p className="cel-vazio">Nada pendente agora. Bom trabalho.</p>)}
      {aba === 'lista' && <div className="cel-itens">
        {lista.length ? lista.slice(0, LIMITE_ABERTO).map((i) => <CartaoItem key={i.id} i={i} abrir={() => abrirI(i)} />) : <p className="cel-vazio">{chefe ? 'Nenhum comando seu em aberto.' : 'Nenhuma tarefa em aberto.'}</p>}
        {lista.length > LIMITE_ABERTO && <button type="button" className="cel-mais" onClick={() => ir('#caixa/abertos')}>Ver todos ({lista.length})</button>}
      </div>}
      {aba === 'alertas' && alertas}
      {aba === 'equipe' && <section className="cel-secao">{equipe}</section>}
    </div>
  )
}

function ModeloC({ cab, chefe, n, lista, doChefe, abertos, chats, alertas, ir }: {
  cab: ReactNode; chefe: boolean; n: number; lista: ReactNode; doChefe: number; abertos: number; chats: number; alertas: ReactNode; ir: (h: string) => void
}) {
  const [aberto, setAberto] = useState<'' | 'agir' | 'alertas'>('')
  const bloco = (cls: string, t: string, v: ReactNode, f: () => void, grande = false) => (
    <button type="button" className={'cel-tile ' + cls + (grande ? ' grande' : '')} onClick={f}><span>{t}</span><b>{v}</b></button>
  )
  return (
    <div className="cel cel-c">
      {cab}
      <p className="cel-dica">Toque num botão para abrir<Ajuda chave="cel-acoes" /></p>
      <div className="cel-mosaico">
        {bloco(chefe ? 't-verm' : 't-ouro', chefe ? 'Precisa de você' : 'Para hoje', n, () => setAberto(aberto === 'agir' ? '' : 'agir'), true)}
        {aberto === 'agir' && <div className="cel-tile-abre">{n ? lista : <p className="cel-vazio">Nada pendente agora.</p>}</div>}
        {chefe ? <>
          {bloco('t-azul', 'Chefe me mandou', doChefe, () => ir('#caixa/abertos'))}
          {bloco('t-verde', 'Meus comandos', abertos, () => ir('#caixa/abertos'))}
          {alertas ? bloco('t-ouro', 'Alertas', '!', () => setAberto(aberto === 'alertas' ? '' : 'alertas')) : bloco('t-ouro', 'Agenda', '›', () => ir('#reunioes'))}
          {bloco('t-roxo', 'Chat', chats, () => ir('#chat'))}
        </> : <>
          {bloco('t-verm', 'Chefe me mandou', doChefe, () => ir('#caixa/abertos'))}
          {bloco('t-azul', 'Minhas tarefas', abertos, () => ir('#caixa/abertos'))}
          {bloco('t-verde', 'Concluí minha parte', '+', () => ir('#caixa/abertos'))}
          {bloco('t-roxo', 'Chat', chats, () => ir('#chat'))}
        </>}
        {aberto === 'alertas' && <div className="cel-tile-abre">{alertas}</div>}
      </div>
    </div>
  )
}
