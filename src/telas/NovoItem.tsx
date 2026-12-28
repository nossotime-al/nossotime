import { PreviaDoComando } from './CenaDoItem'
import { useOrbita } from './fone/Orbita'
import { FitaDoFormulario, irAoCampo, OpcoesDoFormulario, type OpcaoDaEscolha } from './fone/Escolha'
import { AJUDA } from '../lib/ajuda'
import { abrirCaminhoEm, destinosNoPlano, escutarPlanos, ligarAoPlano, porDadoNoPlano, type FonteDado, type Plano } from '../lib/plano'
import { SEM_OBJETIVO } from '../lib/arvore'
import { chaveLigada } from '../lib/caminho'
import { Ajuda } from './Ajuda'
import { useEffect, useRef, useState } from 'react'
import { registrarCobranca, type DadoCobrado } from '../lib/cobrancasDado'
import { criarItem, enviarParaSecretaria, gerarEtapas, escutarPessoasDe, type SecretarioInst } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { virouMeta, assinatura, diaGrande, doCampo, ehNucleo, podeLembrete, euTopo, NIVEIS, paraCampo, podeMarcar, acimaDe, type Formato, type Item, type Membro, type Nivel, type Reuniao } from '../lib/modelo'
import { EscolherArquivos, EscolherPessoas, TextoComArroba, Titulo, useAcao } from '../ui'
import { marcadosNoTexto } from '../lib/arroba'
import { NovoAberto } from './Abertos'
import type { Notificacao } from '../lib/notificacoes'
import type { GestaoTimi } from './gestaoTimi'
import { ComandoVoz, EscolhaComando, type EnvioComando, type PreLembrete } from './ComandoVoz'
import { temCentral } from '../lib/central'
import { dispositivoAgora } from '../lib/bloqueio'
import { Icone } from '../icones'
import { comandoCriado, lerVolta, voltar } from '../lib/voltaAnalise'
import { useFeriasOrgao } from '../lib/usarFerias'
import { ModelosFaixa } from './Modelos'
import { apagarModelo, prazoDoModelo, useModelos, usouModelo, type ModeloComando } from '../lib/modelosComando'

/** Núcleo (Secretário, Gabinete, Assessoria) envia Comando para todos. Setor envia Chamado só para setores. */
const horaGrande = (ms: number) => { const d = Math.ceil((ms - Date.now()) / 864e5), h = new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' }); return d > 0 ? `às ${h}, ${d === 1 ? 'em 1 dia' : `em ${d} dias`}` : `às ${h}, já passou` }

export function NovoItem({ eu, membros, online, ir, secretarias = [], itens = [], reunioes = [], avisos = [], doLado, gestao, chat }: { /** tela grande: a porta do Chat na conversa do lado, com quantas estão sem ler */ chat?: number; /** chefes e gabinetes: o Timi responde sobre dados públicos, metas e pente-fino */ gestao?: GestaoTimi; /** a conversa com o Timi do lado da tela grande */ doLado?: () => void; /** avisos da pessoa: o Timi conta os novos */ avisos?: Notificacao[]; reunioes?: Reuniao[]; /** os cartões que a pessoa vê: o Timi consulta estes */ itens?: Item[]; eu: Membro; membros: Membro[]; online: Set<string>; ir: (h: string) => void; secretarias?: { org: string; nome: string }[] }) {
  const nucleo = ehNucleo(eu.tipo)
  const tipo: 'comando' | 'chamado' = nucleo ? 'comando' : 'chamado'
  const nomeTipo = nucleo ? 'Comando' : 'Tarefa'
  // dono 23/12 16h49: o Criar de quem tem Central fica com comando e lembrete; projeto e obra se criam pelo "Novo" da Central
  const comCentral = temCentral(eu)
  const projeto = comCentral && location.hash === '#novo/projeto'
  const [formato, setFormato] = useState<Formato>(projeto ? 'monitoramento' : 'simples')
  // Lembrete (antes "Comando aberto"): sem responsável, vai para as Demandas de quem criou.
  // Dono 14/12: Servidor(a) e gabinetes também criam (antes só o Núcleo)
  const lembrete = podeLembrete(eu.tipo)
  const [aberto, setAberto] = useState(() => lembrete && location.hash === '#novo/aberto')
  // 14/12: lembrete falado no Por voz abre o formulário de Lembrete já preenchido
  const [preLembrete, setPreLembrete] = useState<PreLembrete | undefined>()
  const [nivel, setNivel] = useState<Nivel>('normal')
  // mensagem do chat convertida em Comando/Chamado (vem pronta)
  const [pre] = useState<{ titulo?: string; descricao?: string; destino?: string; /** cobrança pronta do dado (dono 23/12) */ prazo?: string; dado?: DadoCobrado; /** projeto criado a partir de um dado público (dono 23/12 19h40) */ ligar?: FonteDado & { resumo?: string } }>(() => {
    if (doLado) return {}
    try { const x = JSON.parse(sessionStorage.getItem('pre_item') || '{}'); sessionStorage.removeItem('pre_item'); return x } catch { return {} }
  })
  // Comando por voz (dono 08/12, Modelo C): no celular, o botão Comando abre a escolha Por voz / Manual
  // Dono 21/12: o botão antigo "Por voz" é só dos gabinetes e chefes. Dono 27/12 21h33: ele foi trocado pelo Timi, que o Servidor(a) usa inteiro
  const comIa = nucleo, orbita = useOrbita()
  const [modo, setModo] = useState<'escolha' | 'voz' | 'manual'>(() => (comIa && dispositivoAgora() === 'celular' && location.hash === '#novo' && !pre.titulo && !pre.destino ? 'escolha' : 'manual'))
  // dono 26/12: no celular o Timi fica no lugar do Criar para todos. Dono 27/12 21h33: o Servidor(a) usa tudo o que o Timi faz, sem exceção:
  // ele monta tarefa, reunião e lembrete também, com as regras do formulário dela (obra só de chefe; meta só dos chefes, no Plano)
  const [semTimi, setSemTimi] = useState(() => !(dispositivoAgora() === 'celular' && location.hash === '#novo' && !pre.titulo && !pre.destino)), comTimi = orbita && !comIa
  const [titulo, setTitulo] = useState(pre.titulo ?? '')
  const ferias = useFeriasOrgao()
  const [descricao, setDescricao] = useState(pre.descricao ?? '')
  const [prazo, setPrazo] = useState(pre.prazo ?? paraCampo(Date.now() + 2 * 864e5))
  const [destinos, setDestinos] = useState<string[]>(pre.destino ? [pre.destino] : [])
  const [local, setLocal] = useState('')
  // dono 21/12 (item 9): o monitoramento pode entrar num objetivo do Plano da gestão já na criação (ou fica solto)
  const [planos, setPlanos] = useState<Plano[]>([])
  const [noPlano, setNoPlano] = useState('')
  useEffect(() => (nucleo ? escutarPlanos(setPlanos) : undefined), [nucleo])
  const destinosPlano = destinosNoPlano(planos)
  // o dado já está ligado a um objetivo: o projeto dele começa ali (dá para trocar)
  const sugeriu = useRef(false)
  useEffect(() => {
    if (sugeriu.current || !pre.ligar || !planos.length) return
    sugeriu.current = true
    const p = planos.find((y) => y.estado === 'valendo' && chaveLigada(y.dados, pre.ligar!.id)), d = p && destinosNoPlano([p])[0]
    if (d) setNoPlano(d.pid + '|' + d.programa)
  }, [planos, pre.ligar])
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
  // dono 27/12 22h28: quem está acima aparece na busca, mas não se marca (o toque mostra o texto aprovado)
  const acima = acimaDe([...membros, ...(topo ? fora : [])], eu, () => false, possiveis)
  // B2-21: quem foi marcado pelo @ na descrição também recebe o comando
  const peloArroba = marcadosNoTexto(descricao, possiveis).map((m) => m.id)
  const escolhidos = possiveis.filter((m) => destinos.includes(m.id) || peloArroba.includes(m.id))
  // B2-25 (dono, 06/12): todo comando tem responsável. Uma pessoa marcada = ela; várias = o chefe escolhe uma.
  const [respCmd, setRespCmd] = useState('')
  // projeto de uma meta: todos os marcados são responsáveis
  const todosCuidam = formato !== 'simples' && nucleo && Boolean(noPlano)
  const respDoComando = todosCuidam ? escolhidos[0]?.id ?? '' : escolhidos.length === 1 ? escolhidos[0].id : escolhidos.some((m) => m.id === respCmd) ? respCmd : ''
  // sugestão 4 (14/12, desenho A): modelos de cada pessoa; um toque preenche o formulário
  const modelos = useModelos(eu.id).filter((m) => (m.formato !== 'simples') === projeto)
  const [modeloAtivo, setModeloAtivo] = useState('')
  function aplicarModelo(m: ModeloComando) {
    const ids = new Set(possiveis.map((p) => p.id))
    setModeloAtivo(m.id); setFormato(m.formato); setNivel(m.nivel); setTitulo(m.titulo); setDescricao(m.descricao ?? '')
    setDestinos(m.destinos.filter((d) => ids.has(d))); setPrazo(prazoDoModelo(m, Date.now())); setLocal(m.local ?? '')
  }
  // celular (dono 26/12 23h47, "simplificar ao máximo"): o que, para quem e até quando. O resto fica em "Mais opções"; o que já foi preenchido nunca se esconde
  // dono 27/12 1h59: "Mais opções" é uma lista que abre de baixo (9h20), e cada linha traz só o campo dela para a tela
  const [mais, setMais] = useState(false), [abertos, setAbertos] = useState<string[]>([])
  const guarda = (vazio: boolean, parte = '') => (vazio && !abertos.includes(parte) ? ' nv-guardado' : '')
  const fita = (cheio: boolean) => (orbita ? { 'data-fita': cheio ? 'cheio' : 'vazio' } : {})
  // dono 27/12 22h45 escolheu "Uma frase" para o Novo Comando no celular: o comando se lê como uma frase, tudo à vista, sem "Mais opções"
  const frase = orbita && !projeto
  const trazer = (parte: string) => { setAbertos((l) => [...l.filter((x) => x !== parte), parte]); irAoCampo(parte) }
  const nomeDe = (id: string) => possiveis.find((p) => p.id === id)?.nome ?? ''

  /** Cria o comando/monitoramento (formulário manual e comando por voz usam o mesmo caminho). */
  async function criarEnviar(e: EnvioComando, /** o Timi confirma na própria conversa, sem trocar de tela */ fica = false): Promise<string> {
    // dono 27/12: monitoramento virou meta. Só o projeto da Central (dentro de uma meta) nasce como monitoramento ou obra
    if (e.formato !== 'simples' && !projeto) throw new Error(virouMeta(eu))
    const marcados = possiveis.filter((m) => e.destinos.includes(m.id))
    const dados = {
      tipo, nivel: e.nivel, formato: e.formato, titulo: e.titulo, descricao: e.descricao || undefined, prazo: e.prazo, local: e.local || undefined,
      ...(e.formato !== 'simples' ? { medida: 'pct' as const, pct_parte: true, responsaveis: [e.responsavel] } : { responsaveis: [e.responsavel] }),
    }
    // um comando em cada secretaria de quem foi marcado (o meu órgão fica sem org)
    const porOrg = new Map<string, typeof marcados>()
    for (const m of marcados) { const o = m.org && m.org !== ORG ? m.org : ''; porOrg.set(o, [...(porOrg.get(o) ?? []), m]) }
    // dono 25/12: projeto que entra numa meta da Central nasce sem etapas; quem cuida e o chefe é que montam
    const daCentral = modo === 'manual' && e.formato !== 'simples' && nucleo && Boolean(noPlano)
    let id = '', deFora = ''
    // dono 27/12 17h09: o projeto que entra numa meta é um só, com todos os marcados como responsáveis, mesmo de secretarias diferentes
    if (daCentral) { porOrg.clear(); porOrg.set('', marcados) }
    // dono 28/12 ("Marquei duas pessoas e só aparece uma"): o comando com gente de secretarias diferentes é um só, com todos os marcados
    // e um responsável; mora na pasta do responsável, e os outros abrem pela lista de fora (antes saía um comando por secretaria, cada um com uma pessoa)
    else if (porOrg.size > 1) { const r = marcados.find((m) => m.id === e.responsavel) ?? marcados[0], casa = r.org && r.org !== ORG ? r.org : ''; porOrg.clear(); porOrg.set(casa, marcados) }
    for (const [o, grupo] of porOrg) {
      // comando do topo em várias secretarias: cada uma tem o seu responsável (o escolhido, se for de lá; senão o primeiro marcado)
      const d = { ...dados, responsaveis: daCentral ? grupo.map((m) => m.id) : [grupo.some((m) => m.id === e.responsavel) ? e.responsavel : grupo[0].id] }
      const novo = await criarItem(eu, d, grupo, e.arquivos, o || undefined, daCentral); if (!o) id = novo; else if (!deFora) deFora = `#fora/${o}/${novo}`
      // dono 23/12: cobrança de um dado público que passou por "Mudar" também entra em Minhas cobranças
      if (pre.dado) await registrarCobranca(novo, pre.dado, { quem: grupo.map((m) => m.nome).join(', '), prazo: e.prazo, org: o || undefined }).catch(() => undefined)
      // sugestão 5 (14/12): todo monitoramento, de qualquer assunto, ganha cartões e etapas da IA (roda no servidor; falha não desfaz o item)
      if (e.formato !== 'simples' && !daCentral) void gerarEtapas(novo, o || undefined).catch(() => undefined)
    }
    // dono 27/12: a obra não ganha mais meta própria aqui; entra numa meta que já existe ou fica em "Sem meta"
    if (id && e.formato !== 'simples' && noPlano && modo === 'manual') { const [pid, pr] = noPlano.split('|'); await ligarAoPlano({ id, criado_em: Date.now(), prazo: e.prazo }, pid, pr).catch(() => undefined)
      if (pre.ligar) { const { resumo, ...fonte } = pre.ligar; await porDadoNoPlano(pid, fonte, resumo).catch(() => undefined) } }
    if (modeloAtivo && modo === 'manual') void usouModelo(eu.id, modeloAtivo).catch(() => undefined)
    // dono 21/12: veio do "Virar comando" da análise/reunião: marca a linha e mantém o "Voltar" no comando criado
    comandoCriado()
    if (fica) return id
    // cobrança de um número (dono 23/12): enviou, volta para o número, que já mostra a cobrança feita
    if (lerVolta() && (pre.dado || !id)) { voltar(ir); return id }
    if (projeto) { abrirCaminhoEm((id && noPlano.split('|')[0]) || SEM_OBJETIVO); return id } // já está na Central, no objetivo escolhido ou em "Sem objetivo"
    ir(id ? '#item/' + id : deFora || '#painel')
    return id
  }

  // celular em Órbita: o microfone já é a primeira tela; "Escrever" abre o formulário de sempre
  if (modo === 'escolha' && !orbita) return <EscolhaComando nomeTipo={nomeTipo} voz={() => setModo('voz')} manual={() => setModo('manual')} />
  if (doLado || (modo !== 'manual' && comIa) || (comTimi && !semTimi)) return <ComandoVoz timi={orbita || doLado ? { avisos, eu, itens, reunioes, membros, online, secretarias, ir, cria: true, gestao, chat, criar: (e) => criarEnviar(e, true), celular: !doLado } : undefined} escrever={doLado ? () => { doLado(); ir('#novo') } : orbita ? () => { setModo('manual'); setSemTimi(true) } : undefined} ferias={ferias} nucleo={nucleo} nomeTipo={nomeTipo} possiveis={possiveis} acima={acima} minhaSec={minhaSec} online={online} voltar={() => (orbita ? ir('#painel') : setModo('escolha'))} enviar={async (e) => { await criarEnviar(e) }}
    reuniao={(r) => { sessionStorage.setItem('pre_reuniao', JSON.stringify(r)); ir('#reunioes') }}
    lembrete={(l) => { setPreLembrete(l); setAberto(true); setSec(ORG); setModo('manual'); setSemTimi(true) }} />

  const tipos = (
    <div className={'opcoes nv-tipos' + (frase ? '' : guarda(!aberto && formato === 'simples', 'tipo'))} data-parte="tipo" {...fita(true)}>
      <p className="dica aj-linha" style={{ flexBasis: '100%' }}>O que criar<Ajuda chave="formato" /></p>
      <button type="button" className={'opcao' + (!aberto && formato === 'simples' ? ' on' : '')} onClick={() => { setAberto(false); setFormato('simples') }}><Icone n="avisos" t={20} /> {nomeTipo}</button>
      {/* dono 27/12: o botão de criar monitoramento saiu para todos os perfis; virou meta (projeto e obra só pelo Novo da Central) */}
      {lembrete && <button type="button" className={'opcao' + (aberto ? ' on' : '')} onClick={() => { setAberto(true); setSec(ORG) }}><Icone n="relogio" t={20} /> Lembrete</button>}
    </div>
  )
  const formatoDito = formato === 'simples' ? nomeTipo : formato === 'obra' ? 'Obra' : 'Monitoramento'
  const opcoes: OpcaoDaEscolha[] = [
    ...(!outraSec && !projeto ? [{ id: 'tipo', nome: 'O que criar', agora: formatoDito, icone: 'mais', ajuda: AJUDA.formato }] : []),
    ...(secretarias.length > 1 && !topo ? [{ id: 'sec', nome: 'Qual secretaria vai resolver', agora: secretarias.find((x) => x.org === sec)?.nome, icone: 'secretarias' }] : []),
    { id: 'urgencia', nome: 'Urgência', agora: NIVEIS.find((n) => n.n === nivel)?.nome, icone: 'avisos', cor: nivel === 'urgente' ? 'ruim' : nivel === 'media' ? 'atencao' : 'azul', ajuda: AJUDA.urgencia },
    { id: 'descricao', nome: 'Descrição', agora: descricao.trim() ? 'Preenchida' : undefined, icone: 'lapis', ajuda: AJUDA.arroba },
    ...(!outraSec ? [{ id: 'arquivos', nome: 'Anexar foto ou PDF', n: arquivos.length || undefined, icone: 'clipe' },
      ...(modelos.length ? [{ id: 'modelos', nome: 'Usar um modelo', n: modelos.length, icone: 'documento' }] : [])] : []),
  ]
  if (aberto) return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Novo lembrete" />
      <div className="form nv-l">{tipos}</div>
      <NovoAberto key={preLembrete ? 'voz' : 'manual'} eu={eu} ir={ir} pre={preLembrete} />
    </>
  )

  return (
    <>
      <Titulo sobre={assinatura(eu)} titulo={projeto ? 'Novo projeto ou obra' : `${nucleo ? "Novo" : "Nova"} ${nomeTipo}`} />
      <Mensagens />
      <form className="form nv" data-cena={orbita ? undefined : ''} data-frase={frase ? '' : undefined} onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!titulo.trim()) throw new Error('Escreva o título.')
          if (outraSec) {
            const p0 = doCampo(prazo); if (!p0) throw new Error('Defina o prazo.')
            await enviarParaSecretaria(eu, sec, minhaSec, { titulo: titulo.trim(), descricao: descricao.trim() || undefined, nivel, prazo: p0 })
            comandoCriado()
            ir('#painel'); return // veio do Pente-fino: o "Voltar ao pente-fino" segue na tela
          }
          if (!escolhidos.length) throw new Error('Escolha para quem vai.')
          const p = doCampo(prazo); if (!p) throw new Error('Defina o prazo.')
          // B2-25/B2-27: todo comando e todo monitoramento tem um responsável (1 marcado = ele; vários = o chefe escolhe)
          if (!respDoComando) throw new Error(formato === 'simples' ? 'Escolha quem é o responsável pelo comando.' : 'Escolha quem é o responsável pelo monitoramento.')
          await criarEnviar({ formato, nivel, titulo: titulo.trim(), descricao: descricao.trim(), prazo: p, destinos: escolhidos.map((m) => m.id), responsavel: respDoComando, local: local.trim(), arquivos })
        })
      }}>
        {orbita && !frase && <FitaDoFormulario />}
        {!orbita && <PreviaDoComando titulo={titulo} prazo={doCampo(prazo)} quem={outraSec ? [secretarias.find((x) => x.org === sec)?.nome ?? ''] : escolhidos.map((m) => m.nome)} urgente={nivel === 'urgente'} marcas={<span className="tag">{formatoDito}</span>} />}
        {mais && <OpcoesDoFormulario opcoes={opcoes} escolher={trazer} fechar={() => setMais(false)} />}
        {/* na tela grande dos estilos novos, o que é de um lado e para quem do outro; no resto, estas duas caixas não mudam nada */}
        <div className="nv-a">
        {secretarias.length > 1 && !topo && (
          <label className={'campo nv-sec' + guarda(!outraSec, 'sec')} data-parte="sec" {...fita(true)}>Qual secretaria vai resolver?
            <select value={sec} onChange={(e) => { setSec(e.target.value); setFormato('simples') }}>
              {secretarias.map((s) => <option key={s.org} value={s.org}>{s.org === ORG ? `${s.nome} (minha)` : s.nome}</option>)}
            </select>
            {outraSec && <small className="dica">Vai para a entrada da outra secretaria. Lá eles aceitam (e resolvem) ou recusam com justificativa. Você acompanha no Painel.</small>}
          </label>
        )}
        {!outraSec && (abertos.includes('modelos') || Boolean(modeloAtivo)) && <ModelosFaixa modelos={modelos} aplicar={aplicarModelo} apagar={(id) => { void apagarModelo(eu.id, id); if (id === modeloAtivo) setModeloAtivo('') }} nomeDe={nomeDe} ativo={modeloAtivo} />}
        {!outraSec && !projeto && tipos}
        {!frase && <p className={'dica aj-linha nv-urg' + guarda(nivel === 'normal', 'urgencia')} data-parte="urgencia">Urgência<Ajuda chave="urgencia" /></p>}
        <div className={'opcoes niveis nv-urg' + (frase ? '' : guarda(nivel === 'normal', 'urgencia'))} aria-label={frase ? 'Urgência' : undefined} {...fita(true)}>
          {NIVEIS.map((n) => <button type="button" key={n.n} className={'opcao nivel-' + n.n + (nivel === n.n ? ' on' : '')} onClick={() => setNivel(n.n)}>{n.nome}</button>)}
        </div>
        <label className="campo nv-tit" {...fita(Boolean(titulo.trim()))}>{frase ? <span className="nv-so-leitor">O que precisa ser feito</span> : 'O que precisa ser feito'}<textarea rows={Math.min(4, Math.max(1, Math.ceil(titulo.length / (orbita ? 21 : 34))))} value={titulo} onChange={(e) => setTitulo(e.target.value.replace(/\n/g, ' '))} maxLength={140} required placeholder="Escreva aqui o assunto" /></label>
        <div className={'campo nv-desc' + guarda(!descricao.trim(), 'descricao')} data-parte="descricao" {...fita(Boolean(descricao.trim()))}><span className="aj-linha">Descrição<Ajuda chave="arroba" /></span><TextoComArroba valor={descricao} mudar={setDescricao} rows={(pre.descricao?.length ?? 0) > 600 ? 12 : 4} pessoas={outraSec ? [] : possiveis} online={online} /></div>
        </div>
        <div className="nv-b">
        <label className="campo nv-prazo" {...fita(Boolean(doCampo(prazo)))}>{frase ? 'até' : 'Prazo'}{doCampo(prazo) > 0 && <b className="nv-dia">{diaGrande(doCampo(prazo))}<small>{horaGrande(doCampo(prazo))}</small></b>}<input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} required /></label>
        {/* dono 21/12 (item 9): obra deixou de ser um botão à parte; é um tipo de monitoramento */}
        {formato !== 'simples' && !outraSec && nucleo && (
          <div className="ob-tipo" {...fita(formato === 'obra')}>
            <label className="troca"><input type="checkbox" checked={formato === 'obra'} onChange={(e) => { setFormato(e.target.checked ? 'obra' : 'monitoramento') }} /> É uma obra</label>
            {formato === 'obra' && <small className="dica">Quem for marcado atualiza a obra no painel dele, com fotos e a localização do aparelho na hora. A obra aparece no mapa da Central.</small>}
          </div>
        )}
        {formato === 'obra' && <label className="campo" {...fita(Boolean(local.trim()))}>Local da obra<input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: EM Padre Brandão" /></label>}
        {formato !== 'simples' && !outraSec && nucleo && (destinosPlano.length > 0 || formato === 'obra') && (
          <label className="campo" {...fita(Boolean(noPlano))}>Faz parte de uma meta?
            <select value={noPlano} onChange={(e) => setNoPlano(e.target.value)}>
              <option value="">{comCentral ? 'Não, fica em "Sem meta" na Central' : 'Não, fica solto (gestão do dia a dia)'}</option>
              {/* dono 27/12: meta nova só na página Nova meta da Central, e só pelos chefes e pela super secretaria */}
              {destinosPlano.map((o) => <option key={o.pid + o.programa} value={o.pid + '|' + o.programa}>{o.rotulo}</option>)}
            </select>
            <small className="dica">{pre.ligar ? `O número “${pre.ligar.nome}” também fica ligado à meta que você escolher.` : 'Dá para ligar depois também, sem perder o que já foi feito.'}</small>
          </label>
        )}
        {!outraSec && <div className="campo nv-quem" {...fita(escolhidos.length > 0)}>{frase ? 'para' : 'Para quem'}{!nucleo && <small className="dica"> (Tarefa vai só para setores)</small>}
          <EscolherPessoas membros={possiveis} acima={acima} escolhidos={destinos} mudar={setDestinos} online={online} ferias={ferias} soBusca />
        </div>}
        {/* dono 27/12: comando com mais de uma pessoa marcada sempre tem um responsável, que é quem fecha (vale também para o comando simples) */}
        {!outraSec && escolhidos.length > 1 && todosCuidam && <p className="dica">Todos os marcados são responsáveis por este projeto. Quem encerra é você.</p>}
        {!outraSec && escolhidos.length > 1 && !todosCuidam && (
          <label className="campo nv-resp" {...fita(Boolean(respDoComando))}>Quem é o responsável?<Ajuda chave="responsavel" />
            <select value={respDoComando} onChange={(e) => setRespCmd(e.target.value)} required>
              <option value="">Escolha uma das pessoas marcadas…</option>
              {escolhidos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.org_nome ? ` · ${m.org_nome}` : ''}</option>)}
            </select>
            <small className="dica">{formato === 'simples' ? 'Só o responsável fecha o comando. Os outros marcados veem quem é e podem cobrar se atrasar.' : 'Todos concluem etapas. O responsável responde pelo resultado. Quem encerra é o chefe.'}</small>
          </label>
        )}
        {formato !== 'simples' && !outraSec && (
          <div className="mon-como" role="note">
            <b>Como o monitoramento anda</b>
            <ol><li>{noPlano && nucleo ? 'Os responsáveis e você montam as etapas: põem, mudam e tiram.' : 'Ao enviar, as etapas são criadas sozinhas pelo assunto. Dá para ajustar.'}</li><li>Quem recebe conclui cada etapa com uma foto ou uma frase.</li><li>Você vê quantas etapas já foram feitas e é avisado se for atrasar.</li></ol>
          </div>
        )}
        {!outraSec && (abertos.includes('arquivos') || arquivos.length > 0) && <div className="nv-arq" data-parte="arquivos" {...fita(arquivos.length > 0)}><EscolherArquivos arquivos={arquivos} mudar={setArquivos} /></div>}
        {frase ? <div className="nv-icones" role="group" aria-label="Mais do comando">
          {opcoes.filter((o) => o.id !== 'tipo' && o.id !== 'urgencia').map((o) => <button key={o.id} type="button" aria-label={o.nome} title={o.nome} aria-pressed={abertos.includes(o.id) || Boolean(o.n) || (o.id === 'descricao' && Boolean(o.agora))} onClick={() => trazer(o.id)}><Icone n={o.icone ?? 'mais'} t={21} />{o.n ? <b>{o.n}</b> : null}</button>)}
          <Ajuda texto={`${AJUDA.urgencia} Os ícones, da esquerda para a direita: ${opcoes.filter((o) => o.id !== 'tipo' && o.id !== 'urgencia').map((o) => o.nome).join(', ')}.`} />
        </div> : <button type="button" className="fo-mais nv-mais" aria-haspopup="dialog" onClick={() => setMais(true)}>Mais opções<Ajuda chave="g2-novo-mais" /></button>}
        <div className="md-enviar">
          {/* dono 27/12 23h00: "Tire o botão vigiar de tudo e salvar modelo tbm do comando". Os modelos já guardados continuam em Usar um modelo. */}
          <button className="primario largo" disabled={ocupado}>{ocupado ? 'Enviando…' : `Enviar ${formato === 'obra' ? (projeto ? 'obra' : 'Monitoramento de Obras') : formato === 'monitoramento' ? (projeto ? 'projeto' : 'Monitoramento') : nomeTipo}`}<Ajuda chave="g2-novo-enviar" /></button>
        </div>
        </div>
      </form>
    </>
  )
}
