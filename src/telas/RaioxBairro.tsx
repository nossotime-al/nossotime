import { useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { numBR } from '../lib/numero'
import { abrirComandoPreenchido } from '../lib/preComando'
import { MIN_MORADORES, mortesTxt, raioxBairros, vezesTxt, type EstruturaBairros, type MoradoresBairros, type MortesBairros } from '../lib/raioxBairro'
import { LevarParaCentral } from './LevarParaCentral'
import './raiox-bairro.css'
import { Ajuda } from './Ajuda'

/*
 * Raio-X do bairro (dono 24/12, Modelo A "Lista e bairro ao lado"): a lista de onde agir primeiro, com o motivo, e o bairro
 * escolhido aberto ao lado. No celular ele abre embaixo da lista. A conta fica em src/lib/raioxBairro.ts.
 */
type Dados = { mortes: MortesBairros; moradores: MoradoresBairros; estrutura: EstruturaBairros }
const GUARDADO = 'raiox_bairro'
const guardado = () => { try { return sessionStorage.getItem(GUARDADO) ?? '' } catch { return '' } }

export function statusRaioxBairro({ mortes, moradores, estrutura }: Dados) {
  if (mortes === undefined || moradores === undefined || estrutura === undefined) return 'carregando'
  const r = raioxBairros(mortes, moradores, estrutura)
  return !r ? 'aguardando coleta' : r.primeiro.length ? `${r.primeiro[0].nome} primeiro` : `${r.bairros.length} bairros`
}

export function PainelRaioxBairro({ mortes, moradores, estrutura, central, ir }: Dados & { /** quem usa tem a Central */ central: boolean; ir: (h: string) => void }) {
  const r = useMemo(() => raioxBairros(mortes, moradores, estrutura), [mortes, moradores, estrutura])
  // sai para criar o comando e volta no mesmo bairro
  const [escolhido, setEscolhido] = useState(guardado)
  const painel = useRef<HTMLDivElement>(null)
  if (mortes === undefined || moradores === undefined || estrutura === undefined) return null
  if (!r) return <section className="bloco dp-card dp-pagina"><div className="dp-tit"><b>Raio-X do bairro</b></div><p className="dica">Os bairros aparecem aqui depois da próxima coleta.</p></section>
  const b = r.bairros.find((x) => x.chave === escolhido) ?? r.primeiro[0] ?? r.bairros[0]
  const abrir = (chave: string) => {
    setEscolhido(chave)
    try { sessionStorage.setItem(GUARDADO, chave) } catch { /* só não lembra o bairro */ }
    if (window.innerWidth <= 760) requestAnimationFrame(() => painel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const linhas = b.servicos.map((s) => `${numBR(s.n)} ${s.nome}${s.porUm ? `, 1 para cada ${numBR(s.porUm)} moradores (na cidade, 1 para ${numBR(s.cidade)})` : ''}`)
  const comando = () => abrirComandoPreenchido(`Agir no bairro ${b.nome}`, `${b.nome}: ${b.motivo}\n\nO que o bairro tem:\n${linhas.join('\n')}\n\nFonte: Segurança Pública do Estado (${r.periodo}) e Observatório da Cidade, Prefeitura.`)
  return (
    <section className="bloco dp-card dp-pagina rb">
      <div className="rb-dois">
        <div className="rb-lista">
          <h2>Onde agir primeiro</h2>
          <p className="dica">{r.primeiro.length ? 'Primeiro vêm os bairros com mortes por morador bem acima da média da cidade.' : 'Nenhum bairro está com mortes bem acima da média da cidade. Escolha um para ver.'}</p>
          {r.primeiro.map((x, i) => (
            <button key={x.chave} type="button" className={'rb-item' + (x.chave === b.chave ? ' on' : '')} aria-pressed={x.chave === b.chave} onClick={() => abrir(x.chave)}>
              <i>{i + 1}</i><span><b>{x.nome}</b><small>{x.motivo}</small></span><Icone n="seta" t={18} />
            </button>
          ))}
          <label className="rb-outro"><span>Ver outro bairro</span>
            <select value={b.chave} onChange={(e) => abrir(e.target.value)}>{r.bairros.map((x) => <option key={x.chave} value={x.chave}>{x.nome}</option>)}</select>
          </label>
        </div>
        <div className="rb-raiox" ref={painel} aria-live="polite">
          <h2>{b.nome}</h2>
          <p className="rb-gente">{numBR(b.moradores)} moradores</p>
          <p className={'rb-mortes' + (b.vezes >= 1.5 && b.mortes > 1 ? ' ruim' : '')}><b>{b.mortes ? numBR(b.mortes) : 'Nenhuma'}</b> <span>{mortesTxt(b.mortes || 1, r.meses).replace(/^\S+ /, '')}{b.mortes > 1 && b.moradores >= MIN_MORADORES ? `, ${vezesTxt(b.vezes)}` : ''}</span></p>
          <ul>
            {b.servicos.map((s) => (
              <li key={s.id} className={s.falta ? 'falta' : undefined}><b>{numBR(s.n)}</b><span>{s.nome}<small>{s.porUm ? `1 para ${numBR(s.porUm)} moradores` : 'nenhuma na lista da Prefeitura'}</small></span><em>cidade: 1 para {numBR(s.cidade)}</em></li>
            ))}
            {b.projetos > 0 && <li><b>{numBR(b.projetos)}</b><span>{b.projetos === 1 ? 'projeto da Prefeitura' : 'projetos da Prefeitura'}</span></li>}
          </ul>
          <div className="rb-bts">
            <button type="button" className="dp-bt rb-pr" onClick={comando}>Criar comando<Ajuda chave="g1-raiox-comando" /></button>
            {central && <LevarParaCentral key={b.chave} meta={{ nome: `Mortes violentas no bairro ${b.nome}`, valor: b.mortes, sentido: 'descer' }} fonte={{ id: 'raioxbairro', nome: `Bairro ${b.nome}` }} resumo={b.motivo} origem="Raio-X do bairro" ir={ir} />}
          </div>
        </div>
      </div>
      <p className="dica">Mortes violentas de {r.periodo}, da Segurança Pública do Estado. Moradores e serviços são do Observatório da Cidade, da Prefeitura, que não informa a data. Bairro com menos de {numBR(MIN_MORADORES)} moradores fica fora da ordem, e o morador pode ser atendido no bairro ao lado.</p>
    </section>
  )
}
