import { useEffect, useState } from 'react'
import { criarItem, enviarParaSecretaria, escutarPessoasDe, type SecretarioInst } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { assinatura, doCampo, ehNucleo, ehTopo, NIVEIS, paraCampo, podeMarcar, type Formato, type Membro, type Nivel } from '../lib/modelo'
import { EscolherArquivos, EscolherPessoas, TextoComArroba, Titulo, marcadosNoTexto, useAcao } from '../ui'
import { NovoAberto } from './Abertos'

/** Núcleo (Secretário, Gabinete, Assessoria) envia Comando para todos. Setor envia Chamado só para setores. */
export function NovoItem({ eu, membros, online, ir, secretarias = [] }: { eu: Membro; membros: Membro[]; online: Set<string>; ir: (h: string) => void; secretarias?: { org: string; nome: string }[] }) {
  const nucleo = ehNucleo(eu.tipo)
  const tipo: 'comando' | 'chamado' = nucleo ? 'comando' : 'chamado'
  const nomeTipo = nucleo ? 'Comando' : 'Tarefa'
  const [formato, setFormato] = useState<Formato>('simples')
  // Comando aberto: só o Núcleo; sem responsável, vai para as Demandas de quem criou
  const [aberto, setAberto] = useState(() => nucleo && location.hash === '#novo/aberto')
  const [nivel, setNivel] = useState<Nivel>('normal')
  // mensagem do chat convertida em Comando/Chamado (vem pronta)
  const [pre] = useState<{ titulo?: string; descricao?: string; destino?: string }>(() => {
    try { const x = JSON.parse(sessionStorage.getItem('pre_item') || '{}'); sessionStorage.removeItem('pre_item'); return x } catch { return {} }
  })
  const [titulo, setTitulo] = useState(pre.titulo ?? '')
  const [descricao, setDescricao] = useState(pre.descricao ?? '')
  const [prazo, setPrazo] = useState(paraCampo(Date.now() + 2 * 864e5))
  const [destinos, setDestinos] = useState<string[]>(pre.destino ? [pre.destino] : [])
  const [responsaveis, setResponsaveis] = useState<string[]>([])
  const [semResp, setSemResp] = useState(false)
  const [medida, setMedida] = useState<'pct' | 'entrega'>('pct')
  const [local, setLocal] = useState('')
  const [arquivos, setArquivos] = useState<File[]>([])
  // Modo Prefeitura: quem abre escolhe a secretaria que vai resolver
  const [sec, setSec] = useState(ORG)
  const outraSec = sec !== ORG
  const minhaSec = secretarias.find((s) => s.org === ORG)?.nome ?? 'Minha secretaria'
  const { ocupado, executar, Mensagens } = useAcao()
  // B2-13 (dono, 06/12: comando direto): Prefeito/Governador, Vices e Gabinete deles marcam qualquer pessoa de qualquer
  // secretaria; o comando é criado direto na secretaria de quem recebe (não é pedido, não dá para recusar)
  const topo = ehTopo(eu)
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
  const opcoesResp = [eu, ...escolhidos]
  // B2-25 (dono, 06/12): todo comando tem responsável. Uma pessoa marcada = ela; várias = o chefe escolhe uma.
  const [respCmd, setRespCmd] = useState('')
  const respDoComando = escolhidos.length === 1 ? escolhidos[0].id : escolhidos.some((m) => m.id === respCmd) ? respCmd : ''

  const tipos = (
    <div className="opcoes">
      <button type="button" className={'opcao' + (!aberto && formato === 'simples' ? ' on' : '')} onClick={() => { setAberto(false); setFormato('simples') }}>📣 {nomeTipo}</button>
      <button type="button" className={'opcao' + (!aberto && formato === 'monitoramento' ? ' on' : '')} onClick={() => { setAberto(false); setFormato('monitoramento') }}>📈 Criar Monitoramento</button>
      {nucleo && <button type="button" className={'opcao' + (!aberto && formato === 'obra' ? ' on' : '')} onClick={() => { setAberto(false); setFormato('obra') }}>🏗️ Criar Monitoramento de Obras</button>}
      {nucleo && <button type="button" className={'opcao' + (aberto ? ' on' : '')} onClick={() => { setAberto(true); setSec(ORG) }}>➕ Comando aberto</button>}
    </div>
  )
  if (aberto) return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Novo comando aberto" />
      <div className="form">{tipos}</div>
      <NovoAberto eu={eu} ir={ir} />
    </>
  )

  return (
    <>
      <Titulo sobre={assinatura(eu)} titulo={`Novo ${nomeTipo}`} />
      <Mensagens />
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!titulo.trim()) throw new Error('Escreva o título.')
          if (outraSec) {
            const p0 = doCampo(prazo); if (!p0) throw new Error('Defina o prazo.')
            await enviarParaSecretaria(eu, sec, minhaSec, { titulo: titulo.trim(), descricao: descricao.trim() || undefined, nivel, prazo: p0 })
            ir('#painel'); return
          }
          if (!escolhidos.length) throw new Error('Escolha para quem vai.')
          const p = doCampo(prazo); if (!p) throw new Error('Defina o prazo.')
          const resps = semResp ? [] : responsaveis.filter((id) => opcoesResp.some((m) => m.id === id))
          if (formato !== 'simples' && !semResp && !resps.length) throw new Error('Escolha os responsáveis ou marque "Sem responsável".')
          if (formato === 'simples' && !respDoComando) throw new Error('Escolha quem é o responsável pelo comando.')
          const dados = {
            tipo, nivel, formato, titulo: titulo.trim(), descricao: descricao.trim() || undefined, prazo: p, local: local.trim() || undefined,
            ...(formato !== 'simples' ? { medida, responsaveis: resps } : { responsaveis: [respDoComando] }),
          }
          // um comando em cada secretaria de quem foi marcado (o meu órgão fica sem org)
          const porOrg = new Map<string, typeof escolhidos>()
          for (const m of escolhidos) { const o = m.org && m.org !== ORG ? m.org : ''; porOrg.set(o, [...(porOrg.get(o) ?? []), m]) }
          let id = ''
          for (const [o, grupo] of porOrg) {
            // comando do topo em várias secretarias: cada uma tem o seu responsável (o escolhido, se for de lá; senão o primeiro marcado)
            const d = formato === 'simples' ? { ...dados, responsaveis: [grupo.some((m) => m.id === respDoComando) ? respDoComando : grupo[0].id] } : dados
            const novo = await criarItem(eu, d, grupo, arquivos, o || undefined); if (!o) id = novo
          }
          if (!id) { ir('#painel'); return }
          ir('#item/' + id)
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
        {!outraSec && tipos}
        <div className="opcoes niveis">
          {NIVEIS.map((n) => <button type="button" key={n.n} className={'opcao nivel-' + n.n + (nivel === n.n ? ' on' : '')} onClick={() => setNivel(n.n)}>{n.nome}</button>)}
        </div>
        <label className="campo">Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} required /></label>
        <div className="campo">Descrição<TextoComArroba valor={descricao} mudar={setDescricao} rows={4} pessoas={outraSec ? [] : possiveis} online={online} placeholder="Use @ para marcar alguém" /></div>
        <label className="campo">Prazo (livre)<input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} required /></label>
        {formato === 'obra' && <label className="campo">Local da obra<input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: EM Padre Brandão" /></label>}
        {!outraSec && <div className="campo">Para quem{!nucleo && <small className="dica"> (Tarefa vai só para setores)</small>}
          <EscolherPessoas membros={possiveis} escolhidos={destinos} mudar={setDestinos} online={online} fixos={topo ? possiveis.filter((m) => m.tipo === 'secretario') : undefined} />
        </div>}
        {formato !== 'simples' && !outraSec && (
          <div className="campo">Como vai ser o acompanhamento
            <div className="opcoes medida">
              <button type="button" className={'opcao' + (medida === 'pct' ? ' on' : '')} onClick={() => setMedida('pct')}>
                <b>Com porcentagem</b><small>Cada avanço soma ao total (ex.: +10%), com descrição obrigatória e anexo. O painel mostra o % do projeto.</small>
              </button>
              <button type="button" className={'opcao' + (medida === 'entrega' ? ' on' : '')} onClick={() => setMedida('entrega')}>
                <b>Sem porcentagem</b><small>Cada entrega tem descrição obrigatória e anexo. O painel mostra quantas entregas foram feitas.</small>
              </button>
            </div>
          </div>
        )}
        {formato === 'simples' && !outraSec && escolhidos.length > 1 && (
          <label className="campo">Quem é o responsável?
            <select value={respDoComando} onChange={(e) => setRespCmd(e.target.value)} required>
              <option value="">Escolha uma das pessoas marcadas…</option>
              {escolhidos.map((m) => <option key={m.id} value={m.id}>{m.nome}{m.org_nome ? ` · ${m.org_nome}` : ''}</option>)}
            </select>
            <small className="dica">Só o responsável (e você) fecha o comando como resolvido. Os outros marcam "Concluí minha parte".</small>
          </label>
        )}
        {formato === 'simples' && !outraSec && escolhidos.length === 1 && <p className="dica">Responsável: <b>{escolhidos[0].nome}</b> (só uma pessoa marcada).</p>}
        {formato !== 'simples' && !outraSec && (
          <div className="campo">Responsáveis
            <small className="dica"> {medida === 'pct' ? 'Os responsáveis informam o avanço. Os demais propõem e um responsável valida.' : 'Os responsáveis registram as entregas.'}</small>
            <label className="marcar"><input type="checkbox" checked={semResp} onChange={(e) => { setSemResp(e.target.checked); if (e.target.checked) setResponsaveis([]) }} /> Sem responsável (todos que estão no item {medida === 'pct' ? 'informam o avanço' : 'registram entregas'})</label>
            {!semResp && <EscolherPessoas membros={opcoesResp} escolhidos={responsaveis} mudar={setResponsaveis} online={online} />}
          </div>
        )}
        {!outraSec && <EscolherArquivos arquivos={arquivos} mudar={setArquivos} />}
        <button className="primario largo" disabled={ocupado}>{ocupado ? 'Enviando…' : `Enviar ${formato === 'obra' ? 'Monitoramento de Obras' : formato === 'monitoramento' ? 'Monitoramento' : nomeTipo}`}</button>
      </form>
    </>
  )
}
