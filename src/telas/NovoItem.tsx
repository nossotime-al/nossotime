import { destinosNoPlano, escutarPlanos, ligarAoPlano, type Plano } from '../lib/plano'
import { Ajuda } from './Ajuda'
import { useEffect, useState } from 'react'
import { registrarCobranca, type DadoCobrado } from '../lib/cobrancasDado'
import { criarAssunto, criarItem, enviarParaSecretaria, gerarEtapas, escutarPessoasDe, type SecretarioInst } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { assinatura, doCampo, ehNucleo, podeLembrete, euTopo, NIVEIS, paraCampo, podeMarcar, type Formato, type Membro, type Nivel } from '../lib/modelo'
import { EscolherArquivos, EscolherPessoas, TextoComArroba, Titulo, marcadosNoTexto, useAcao } from '../ui'
import { NovoAberto } from './Abertos'
import { ComandoVoz, EscolhaComando, type EnvioComando, type PreLembrete } from './ComandoVoz'
import { dispositivoAgora } from '../lib/bloqueio'
import { Icone } from '../icones'
import { comandoCriado } from '../lib/voltaAnalise'
import { Repeticao } from './Repeticao'
import { useFeriasOrgao } from '../lib/usarFerias'
import { useAssuntos } from '../lib/usarAssuntos'
import { EscolherA } from './Assuntos'
import { montar, type Repeticao as Rep } from '../lib/repeticao'
import { ModelosFaixa, SalvarModelo } from './Modelos'
import { apagarModelo, guardarModelo, modeloDe, prazoDoModelo, useModelos, usouModelo, type ModeloComando } from '../lib/modelosComando'

/** Núcleo (Secretário, Gabinete, Assessoria) envia Comando para todos. Setor envia Chamado só para setores. */
export function NovoItem({ eu, membros, online, ir, secretarias = [] }: { eu: Membro; membros: Membro[]; online: Set<string>; ir: (h: string) => void; secretarias?: { org: string; nome: string }[] }) {
  const nucleo = ehNucleo(eu.tipo)
  const tipo: 'comando' | 'chamado' = nucleo ? 'comando' : 'chamado'
  const nomeTipo = nucleo ? 'Comando' : 'Tarefa'
  const [formato, setFormato] = useState<Formato>('simples')
  // Lembrete (antes "Comando aberto"): sem responsável, vai para as Demandas de quem criou.
  // Dono 14/12: Servidor(a) e gabinetes também criam (antes só o Núcleo)
  const lembrete = podeLembrete(eu.tipo)
  const [aberto, setAberto] = useState(() => lembrete && location.hash === '#novo/aberto')
  // 14/12: lembrete falado no Por voz abre o formulário de Lembrete já preenchido
  const [preLembrete, setPreLembrete] = useState<PreLembrete | undefined>()
  const [nivel, setNivel] = useState<Nivel>('normal')
  // mensagem do chat convertida em Comando/Chamado (vem pronta)
  const [pre] = useState<{ titulo?: string; descricao?: string; destino?: string; /** cobrança pronta do dado (dono 23/12) */ prazo?: string; dado?: DadoCobrado }>(() => {
    try { const x = JSON.parse(sessionStorage.getItem('pre_item') || '{}'); sessionStorage.removeItem('pre_item'); return x } catch { return {} }
  })
  // Comando por voz (dono 08/12, Modelo C): no celular, o botão Comando abre a escolha Por voz / Manual
  // Dono 21/12: criar com IA (Por voz) é só dos gabinetes e chefes; Servidor(a) vai direto ao formulário manual
  const comIa = nucleo
  const [modo, setModo] = useState<'escolha' | 'voz' | 'manual'>(() => (comIa && dispositivoAgora() === 'celular' && location.hash === '#novo' && !pre.titulo && !pre.destino ? 'escolha' : 'manual'))
  const [titulo, setTitulo] = useState(pre.titulo ?? '')
  const ferias = useFeriasOrgao()
  const [descricao, setDescricao] = useState(pre.descricao ?? '')
  const [prazo, setPrazo] = useState(pre.prazo ?? paraCampo(Date.now() + 2 * 864e5))
  // sugestão 3 (14/12): comando/tarefa que se repete toda semana ou todo mês (o dia vem do prazo)
  const [rep, setRep] = useState<Rep | null>(null)
  const [destinos, setDestinos] = useState<string[]>(pre.destino ? [pre.destino] : [])
  const [local, setLocal] = useState('')
  // dono 21/12 (item 9): o monitoramento pode entrar num objetivo do Plano da gestão já na criação (ou fica solto)
  const [planos, setPlanos] = useState<Plano[]>([])
  const [noPlano, setNoPlano] = useState('')
  useEffect(() => (nucleo ? escutarPlanos(setPlanos) : undefined), [nucleo])
  const destinosPlano = destinosNoPlano(planos)
  // sugestão 9 (14/12, desenho A): assuntos do cartão (lista da minha secretaria; até 3)
  const todosAssuntos = useAssuntos()
  const [assuntos, setAssuntos] = useState<string[]>([])
  const [arquivos, setArquivos] = useState<File[]>([])
  // Modo Prefeitura: quem abre escolhe a secretaria que vai resolver
  const [sec, setSec] = useState(ORG)
  const outraSec = sec !== ORG
  const minhaSec = secretarias.find((s) => s.org === ORG)?.nome ?? 'Minha secretaria'
  const { ocupado, executar, Mensagens } = useAcao()
  // B2-13 (dono, 06/12: comando direto): Prefeito/Governador, Vices e Gabinete deles marcam qualquer pessoa de qualquer
  // secretaria; o comando é criado direto na secretaria de quem recebe (não é pedido, não dá para recusar)
  const topo = euTopo(eu)
  const [fora, setFora] = useState<SecretarioInst[]>([])
  const chaveSecs = secretarias.map((s) => s.org).join()
  useEffect(() => (topo ? escutarPessoasDe(secretarias.filter((s) => s.org !== ORG), (l) => setFora(l)) : undefined), [topo, chaveSecs])
  const possiveis: (Membro & { org?: string; org_nome?: string })[] = [
    ...membros.filter((m) => m.ativo && m.id !== eu.id && (nucleo || m.tipo === 'setor') && podeMarcar(eu, m)),
    ...(topo ? fora.filter((m) => m.id !== eu.id && podeMarcar(eu, m)) : []),
  ]
  // B2-21: quem foi marcado pelo @ na descrição também recebe o comando
  const peloArroba = marcadosNoTexto(descricao, possiveis).map((m) => m.id)
  const escolhidos = possiveis.filter((m) => destinos.includes(m.id) || peloArroba.includes(m.id))
  // B2-25 (dono, 06/12): todo comando tem responsável. Uma pessoa marcada = ela; várias = o chefe escolhe uma.
  const [respCmd, setRespCmd] = useState('')
  const respDoComando = escolhidos.length === 1 ? escolhidos[0].id : escolhidos.some((m) => m.id === respCmd) ? respCmd : ''
  // sugestão 4 (14/12, desenho A): modelos de cada pessoa; um toque preenche o formulário
  const modelos = useModelos(eu.id).filter((m) => nucleo || m.formato !== 'obra')
  const [modeloAtivo, setModeloAtivo] = useState('')
  function aplicarModelo(m: ModeloComando) {
    const ids = new Set(possiveis.map((p) => p.id))
    setModeloAtivo(m.id); setFormato(m.formato); setNivel(m.nivel); setTitulo(m.titulo); setDescricao(m.descricao ?? '')
    setDestinos(m.destinos.filter((d) => ids.has(d))); setPrazo(prazoDoModelo(m, Date.now())); setRep(m.repetir ? { freq: m.repetir } : null); setLocal(m.local ?? '')
  }
  const nomeDe = (id: string) => possiveis.find((p) => p.id === id)?.nome ?? ''

  /** Cria o comando/monitoramento (formulário manual e comando por voz usam o mesmo caminho). */
  async function criarEnviar(e: EnvioComando) {
    const marcados = possiveis.filter((m) => e.destinos.includes(m.id))
    const dados = {
      tipo, nivel: e.nivel, formato: e.formato, titulo: e.titulo, descricao: e.descricao || undefined, prazo: e.prazo, local: e.local || undefined,
      ...(e.formato !== 'simples' ? { medida: 'pct' as const, pct_parte: true, responsaveis: [e.responsavel] } : { responsaveis: [e.responsavel] }),
      ...(rep && modo === 'manual' ? { repetir: montar(rep, e.prazo, Date.now()) } : {}),
    }
    const meusAssuntos = modo === 'manual' && assuntos.length ? Object.fromEntries(assuntos.map((a) => [a, true as const])) : undefined
    // um comando em cada secretaria de quem foi marcado (o meu órgão fica sem org)
    const porOrg = new Map<string, typeof marcados>()
    for (const m of marcados) { const o = m.org && m.org !== ORG ? m.org : ''; porOrg.set(o, [...(porOrg.get(o) ?? []), m]) }
    let id = ''
    for (const [o, grupo] of porOrg) {
      // comando do topo em várias secretarias: cada uma tem o seu responsável (o escolhido, se for de lá; senão o primeiro marcado)
      // os assuntos são da lista da minha secretaria: só vão no comando que fica nela
      const d = { ...dados, responsaveis: [grupo.some((m) => m.id === e.responsavel) ? e.responsavel : grupo[0].id], ...(!o && meusAssuntos ? { assuntos: meusAssuntos } : {}) }
      const novo = await criarItem(eu, d, grupo, e.arquivos, o || undefined); if (!o) id = novo
      // dono 23/12: cobrança de um dado público que passou por "Mudar" também entra em Minhas cobranças
      if (pre.dado) await registrarCobranca(novo, pre.dado, { quem: grupo.map((m) => m.nome).join(', '), prazo: e.prazo, org: o || undefined }).catch(() => undefined)
      // sugestão 5 (14/12): todo monitoramento, de qualquer assunto, ganha cartões e etapas da IA (roda no servidor; falha não desfaz o item)
      if (e.formato !== 'simples') void gerarEtapas(novo, o || undefined).catch(() => undefined)
    }
    if (id && e.formato !== 'simples' && noPlano && modo === 'manual') { const [pid, pr] = noPlano.split('|'); await ligarAoPlano({ id, criado_em: Date.now(), prazo: e.prazo }, pid, pr).catch(() => undefined) }
    if (modeloAtivo && modo === 'manual') void usouModelo(eu.id, modeloAtivo).catch(() => undefined)
    // dono 21/12: veio do "Virar comando" da análise/reunião: marca a linha e mantém o "Voltar" no comando criado
    comandoCriado()
    if (!id) { ir('#painel'); return }
    ir('#item/' + id)
  }

  if (modo === 'escolha') return <EscolhaComando nomeTipo={nomeTipo} voz={() => setModo('voz')} manual={() => setModo('manual')} />
  if (modo === 'voz' && comIa) return <ComandoVoz ferias={ferias} nucleo={nucleo} nomeTipo={nomeTipo} possiveis={possiveis} minhaSec={minhaSec} online={online} voltar={() => setModo('escolha')} enviar={criarEnviar}
    reuniao={(r) => { sessionStorage.setItem('pre_reuniao', JSON.stringify(r)); ir('#reunioes') }}
    lembrete={(l) => { setPreLembrete(l); setAberto(true); setSec(ORG); setModo('manual') }} />

  const tipos = (
    <div className="opcoes">
      <p className="dica aj-linha" style={{ flexBasis: '100%' }}>O que criar<Ajuda chave="formato" /></p>
      <button type="button" className={'opcao' + (!aberto && formato === 'simples' ? ' on' : '')} onClick={() => { setAberto(false); setFormato('simples') }}><Icone n="avisos" t={20} /> {nomeTipo}</button>
      <button type="button" className={'opcao' + (!aberto && formato !== 'simples' ? ' on' : '')} onClick={() => { setAberto(false); if (formato === 'simples') setFormato('monitoramento') }}><Icone n="grafico" t={20} /> Criar Monitoramento</button>
      {lembrete && <button type="button" className={'opcao' + (aberto ? ' on' : '')} onClick={() => { setAberto(true); setSec(ORG) }}><Icone n="relogio" t={20} /> Lembrete</button>}
    </div>
  )
  if (aberto) return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Novo lembrete" />
      <div className="form">{tipos}</div>
      <NovoAberto key={preLembrete ? 'voz' : 'manual'} eu={eu} ir={ir} pre={preLembrete} />
    </>
  )

  return (
    <>
      <Titulo sobre={assinatura(eu)} titulo={`${nucleo ? "Novo" : "Nova"} ${nomeTipo}`} />
      <Mensagens />
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!titulo.trim()) throw new Error('Escreva o título.')
          if (outraSec) {
            const p0 = doCampo(prazo); if (!p0) throw new Error('Defina o prazo.')
            await enviarParaSecretaria(eu, sec, minhaSec, { titulo: titulo.trim(), descricao: descricao.trim() || undefined, nivel, prazo: p0 })
            comandoCriado()
            ir('#painel'); return
          }
          if (!escolhidos.length) throw new Error('Escolha para quem vai.')
          const p = doCampo(prazo); if (!p) throw new Error('Defina o prazo.')
          // B2-25/B2-27: todo comando e todo monitoramento tem um responsável (1 marcado = ele; vários = o chefe escolhe)
          if (!respDoComando) throw new Error(formato === 'simples' ? 'Escolha quem é o responsável pelo comando.' : 'Escolha quem é o responsável pela porcentagem.')
          await criarEnviar({ formato, nivel, titulo: titulo.trim(), descricao: descricao.trim(), prazo: p, destinos: escolhidos.map((m) => m.id), responsavel: respDoComando, local: local.trim(), arquivos })
        })
      }}>
        {secretarias.length > 1 && !topo && (
          <label className="campo">Qual secretaria vai resolver?
            <select value={sec} onChange={(e) => { setSec(e.target.value); setFormato('simples') }}>
              {secretarias.map((s) => <option key={s.org} value={s.org}>{s.org === ORG ? `${s.nome} (minha)` : s.nome}</option>)}
            </select>
            {outraSec && <small className="dica">Vai para a entrada da outra secretaria. Lá eles aceitam (e resolvem) ou recusam com justificativa. Você acompanha no Painel.</small>}
          </label>
        )}
        {!outraSec && <ModelosFaixa modelos={modelos} aplicar={aplicarModelo} apagar={(id) => { void apagarModelo(eu.id, id); if (id === modeloAtivo) setModeloAtivo('') }} nomeDe={nomeDe} ativo={modeloAtivo} />}
        {!outraSec && tipos}
        <p className="dica aj-linha">Urgência<Ajuda chave="urgencia" /></p>
        <div className="opcoes niveis">
          {NIVEIS.map((n) => <button type="button" key={n.n} className={'opcao nivel-' + n.n + (nivel === n.n ? ' on' : '')} onClick={() => setNivel(n.n)}>{n.nome}</button>)}
        </div>
        <label className="campo">Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} required /></label>
        {!outraSec && <EscolherA assuntos={todosAssuntos} escolhidos={assuntos} mudar={setAssuntos} texto={`${titulo} ${descricao}`} criar={(nome, cor) => criarAssunto(eu, nome, cor, todosAssuntos)} />}
        <div className="campo"><span className="aj-linha">Descrição<Ajuda chave="arroba" /></span><TextoComArroba valor={descricao} mudar={setDescricao} rows={4} pessoas={outraSec ? [] : possiveis} online={online} placeholder="Use @ para marcar alguém" /></div>
        <label className="campo">Prazo<input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} required /></label>
        {!outraSec && <Repeticao valor={rep} mudar={setRep} prazo={doCampo(prazo)} nomeTipo={nomeTipo} />}
        {/* dono 21/12 (item 9): obra deixou de ser um botão à parte; é um tipo de monitoramento */}
        {formato !== 'simples' && !outraSec && nucleo && (
          <div className="ob-tipo">
            <label className="troca"><input type="checkbox" checked={formato === 'obra'} onChange={(e) => setFormato(e.target.checked ? 'obra' : 'monitoramento')} /> É uma obra</label>
            {formato === 'obra' && <small className="dica">Quem for marcado atualiza a obra no painel dele, com fotos, % feito e a localização do aparelho na hora. A obra aparece no mapa do Plano da gestão.</small>}
          </div>
        )}
        {formato === 'obra' && <label className="campo">Local da obra<input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: EM Padre Brandão" /></label>}
        {formato !== 'simples' && !outraSec && nucleo && destinosPlano.length > 0 && (
          <label className="campo">Faz parte de um objetivo do Plano da gestão?
            <select value={noPlano} onChange={(e) => setNoPlano(e.target.value)}>
              <option value="">Não, fica solto (gestão do dia a dia)</option>
              {destinosPlano.map((o) => <option key={o.pid + o.programa} value={o.pid + '|' + o.programa}>{o.rotulo}</option>)}
            </select>
            <small className="dica">Dá para ligar depois também, sem perder o que já foi feito.</small>
          </label>
        )}
        {!outraSec && <div className="campo">Para quem{!nucleo && <small className="dica"> (Tarefa vai só para setores)</small>}
          <EscolherPessoas membros={possiveis} escolhidos={destinos} mudar={setDestinos} online={online} ferias={ferias} fixos={topo ? possiveis.filter((m) => m.tipo === 'secretario') : undefined} />
        </div>}
        {formato !== 'simples' && !outraSec && escolhidos.length > 1 && (
          <label className="campo">Quem é o responsável pela porcentagem?<Ajuda chave="responsavel" />
            <select value={respDoComando} onChange={(e) => setRespCmd(e.target.value)} required>
              <option value="">Escolha uma das pessoas marcadas…</option>
              {escolhidos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.org_nome ? ` · ${m.org_nome}` : ''}</option>)}
            </select>
            <small className="dica">Cada pessoa informa a parte dela; quem decide o % do projeto é o responsável.</small>
          </label>
        )}
        {formato !== 'simples' && !outraSec && escolhidos.length === 1 && <p className="dica">Responsável pela porcentagem: <b>{escolhidos[0].nome}</b> (só uma pessoa marcada).</p>}
        {formato !== 'simples' && !outraSec && <p className="dica">Monitoramento é sempre com porcentagem. Sem porcentagem é um {nomeTipo}.</p>}
        {!outraSec && <EscolherArquivos arquivos={arquivos} mudar={setArquivos} />}
        <div className="md-enviar">
          {!outraSec && <SalvarModelo sugestao={titulo} pode={!!titulo.trim() && destinos.length > 0} salvar={(nome) => guardarModelo(eu.id, modeloDe({ titulo, descricao, nivel, formato, destinos, prazo, repetir: rep?.freq, local: formato === 'obra' ? local : undefined }, nome, Date.now()))} />}
          <button className="primario largo" disabled={ocupado}>{ocupado ? 'Enviando…' : `Enviar ${formato === 'obra' ? 'Monitoramento de Obras' : formato === 'monitoramento' ? 'Monitoramento' : nomeTipo}`}</button>
        </div>
      </form>
    </>
  )
}
