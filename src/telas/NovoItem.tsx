import { useState } from 'react'
import { criarItem } from '../lib/dados'
import { assinatura, doCampo, ehNucleo, NIVEIS, paraCampo, type Formato, type Membro, type Nivel } from '../lib/modelo'
import { EscolherArquivos, EscolherPessoas, Titulo, useAcao } from '../ui'

/** Núcleo (Secretário, Gabinete, Assessoria) envia Comando para todos. Setor envia Chamado só para setores. */
export function NovoItem({ eu, membros, online, ir }: { eu: Membro; membros: Membro[]; online: Set<string>; ir: (h: string) => void }) {
  const nucleo = ehNucleo(eu.tipo)
  const tipo = nucleo ? 'comando' : 'chamado'
  const nomeTipo = nucleo ? 'Comando' : 'Chamado'
  const [formato, setFormato] = useState<Formato>('simples')
  const [nivel, setNivel] = useState<Nivel>('normal')
  // mensagem do chat convertida em Comando/Chamado (vem pronta)
  const [pre] = useState<{ titulo?: string; descricao?: string; destino?: string }>(() => {
    try { const x = JSON.parse(sessionStorage.getItem('pre_item') || '{}'); sessionStorage.removeItem('pre_item'); return x } catch { return {} }
  })
  const [titulo, setTitulo] = useState(pre.titulo ?? '')
  const [descricao, setDescricao] = useState(pre.descricao ?? '')
  const [prazo, setPrazo] = useState(paraCampo(Date.now() + 2 * 864e5))
  const [destinos, setDestinos] = useState<string[]>(pre.destino ? [pre.destino] : [])
  const [responsavel, setResponsavel] = useState('')
  const [local, setLocal] = useState('')
  const [arquivos, setArquivos] = useState<File[]>([])
  const { ocupado, executar, Mensagens } = useAcao()
  const possiveis = membros.filter((m) => m.ativo && m.id !== eu.id && (nucleo || m.tipo === 'setor'))
  const escolhidos = possiveis.filter((m) => destinos.includes(m.id))
  const opcoesResp = [eu, ...escolhidos]

  return (
    <>
      <Titulo sobre={assinatura(eu)} titulo={`Novo ${nomeTipo}`} />
      <Mensagens />
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!titulo.trim()) throw new Error('Escreva o título.')
          if (!escolhidos.length) throw new Error('Escolha para quem vai.')
          const p = doCampo(prazo); if (!p) throw new Error('Defina o prazo.')
          if (formato === 'obra' && !responsavel) throw new Error('Obra precisa de um responsável nomeado.')
          const id = await criarItem(eu, { tipo, nivel, formato, titulo: titulo.trim(), descricao: descricao.trim() || undefined, prazo: p, responsavel: responsavel || undefined, local: local.trim() || undefined }, escolhidos, arquivos)
          ir('#item/' + id)
        })
      }}>
        <div className="opcoes">
          <button type="button" className={'opcao' + (formato === 'simples' ? ' on' : '')} onClick={() => setFormato('simples')}>📣 {nomeTipo}</button>
          <button type="button" className={'opcao' + (formato === 'monitoramento' ? ' on' : '')} onClick={() => setFormato('monitoramento')}>📈 Criar Monitoramento</button>
          <button type="button" className={'opcao' + (formato === 'obra' ? ' on' : '')} onClick={() => setFormato('obra')}>🏗️ Criar Monitoramento de Obras</button>
        </div>
        <div className="opcoes niveis">
          {NIVEIS.map((n) => <button type="button" key={n.n} className={'opcao nivel-' + n.n + (nivel === n.n ? ' on' : '')} onClick={() => setNivel(n.n)}>{n.nome}</button>)}
        </div>
        <label className="campo">Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} required /></label>
        <label className="campo">Descrição<textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={4} /></label>
        <label className="campo">Prazo (livre)<input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} required /></label>
        {formato === 'obra' && <label className="campo">Local da obra<input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: EM Padre Brandão" /></label>}
        <div className="campo">Para quem{!nucleo && <small className="dica"> (Chamado vai só para setores)</small>}
          <EscolherPessoas membros={possiveis} escolhidos={destinos} mudar={setDestinos} online={online} />
        </div>
        {formato !== 'simples' && (
          <label className="campo">Responsável {formato === 'obra' ? '(obrigatório)' : '(opcional)'}
            <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)} required={formato === 'obra'}>
              <option value="">{formato === 'obra' ? 'Escolha…' : 'Sem responsável: cada um conclui sua parte'}</option>
              {opcoesResp.map((m) => <option key={m.id} value={m.id}>{m.id === eu.id ? 'Eu mesmo(a)' : assinatura(m)}</option>)}
            </select>
          </label>
        )}
        <EscolherArquivos arquivos={arquivos} mudar={setArquivos} />
        <button className="primario largo" disabled={ocupado}>{ocupado ? 'Enviando…' : `Enviar ${formato === 'obra' ? 'Monitoramento de Obras' : formato === 'monitoramento' ? 'Monitoramento' : nomeTipo}`}</button>
      </form>
    </>
  )
}
