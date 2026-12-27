import { useState } from 'react'
import { Ajuda } from './Ajuda'
import { Icone } from '../icones'
import { colocarNaCentral, jaNaCentral, tirarDaCentral } from '../lib/central'
import { useDispositivo } from '../lib/bloqueio'
import { useMeuPainel } from '../lib/meuPainel'
import { fraseDaMeta, mostrar, type MetaDoPlano, type Numero } from '../lib/metaCentral'
import { guardarMetaNova, type FonteDado } from '../lib/plano'
import type { Tom } from '../lib/tomDoNumero'
import { JanelaCentral } from './CentralCaminho'
import { BotaoVigiar, type Vigia } from './NaCentral'

/** O número do dado público que vai virar meta. Sem "k" é o quadro inteiro ou uma linha que o app não acompanha sozinho. */
export type PreMeta = { k?: string; nome: string; resumo?: string; /** como o número aparece na tela dele, e a cor */ mostra?: string; tom?: Tom; grupo?: string; fonte?: string; u?: '' | '%' | 'R$'; casas?: number; sentido?: 'subir' | 'descer'; valor?: number; /** quadro inteiro: a tela da meta já abre procurando por ele */ procurar?: string }
export const numeroDoPre = (p: PreMeta | null): Numero | null => (p?.k && p.valor != null ? { id: p.k, nome: p.nome, curto: p.nome, grupo: p.grupo ?? 'Dado público', fonte: p.fonte ?? 'Dado público', u: p.u ?? '', casas: p.casas ?? 0, sentido: p.sentido ?? 'subir', atual: p.valor } : null)
const ROTULO = 'Colocar na central e criar uma meta'

/**
 * Dono 23/12 22h05: em todo dado público, um botão "Colocar na central e criar uma meta" (antes, "Levar para a Central").
 * No computador a meta se monta na Central, já com o número escolhido. No celular a Central não abre: a meta se cria aqui mesmo
 * e a gestão dela continua no computador.
 */
export function LevarParaCentral({ fonte, resumo, bom, origem, meta: aMeta, ir, acompanhar, classe = 'dp-bt dp-plano' }: {
  fonte: FonteDado; resumo?: string | null; /** número bom: o projeto é para manter */ bom?: boolean; origem?: string; /** função: o número em destaque na hora do toque */ meta: PreMeta | (() => PreMeta); ir: (h: string) => void; classe?: string
  /** só um número se acompanha; o quadro inteiro, não */ acompanhar?: Vigia
}) {
  const [aberto, setAberto] = useState(false), [criando, setCriando] = useState(false), celular = useDispositivo() === 'celular'
  const central = useMeuPainel().central
  const ja = acompanhar && jaNaCentral(central, acompanhar.base.tipo, acompanhar.base.ref)
  const fechar = () => { setAberto(false); setCriando(false) }
  const [pedida, setPedida] = useState<PreMeta | null>(null), agora = () => (typeof aMeta === 'function' ? aMeta() : aMeta), meta = pedida ?? (typeof aMeta === 'function' ? { nome: fonte.nome } : aMeta)
  const naCentral = () => { try { sessionStorage.setItem('pre_meta', JSON.stringify(agora())) } catch { /* sem sessão: a tela abre vazia */ } ir('#painel/central/nova') }
  const projeto = () => {
    const valor = (resumo ?? '').split(' · ')[0], cabe = fonte.num || /^\S*\d\S*( \S+)?$/.test(valor)
    const pre = { titulo: `${bom ? 'Manter' : 'Melhorar'}: ${fonte.nome}${cabe && valor.length <= 22 ? ` (hoje ${valor})` : ''}`.slice(0, 140), descricao: [`${fonte.nome}${resumo ? `: ${resumo}` : ''}.`, origem ? `Fonte: ${origem}.` : ''].filter(Boolean).join('\n'), prazo: '', ligar: { ...fonte, resumo: resumo ?? undefined } }
    try { sessionStorage.setItem('pre_item', JSON.stringify(pre)) } catch { /* sem sessão: abre o formulário vazio */ }
    ir('#novo/projeto')
  }
  return <>
    <button type="button" className={classe} aria-haspopup={acompanhar || celular ? 'dialog' : undefined} aria-label={`${ROTULO}: ${fonte.nome}`} title={ROTULO} onClick={() => { if (!acompanhar && !celular) return naCentral(); setPedida(agora()); setAberto(true) }}><Icone n="alvo" t={18} /><span>{ROTULO}</span>{classe === 'dp-bt dp-plano' && <Ajuda chave="g2-central-levar" />}</button>
    {acompanhar && !celular && <BotaoVigiar classe={classe} v={acompanhar} />}
    {aberto && <JanelaCentral titulo={fonte.nome} fechar={fechar}>
      {criando ? <MetaNoCelular meta={meta} fechar={fechar} /> : <div className="cc-novo">
        {(!celular || meta.valor != null) && <button type="button" onClick={() => (celular ? setCriando(true) : naCentral())}><Icone n="alvo" t={22} /><span><b>Criar uma meta</b><small>{celular ? 'Você diz aonde quer chegar e até quando.' : 'Aonde quer chegar, os projetos, quem cuida e as reuniões.'}</small></span></button>}
        {acompanhar && (ja
          ? <>
            {!celular && <button type="button" onClick={() => ir('#painel/central/acompanho/' + ja.id)}><Icone n="olho" t={22} /><span><b>Ver na Central</b><small>Você já acompanha este número.</small></span></button>}
            <button type="button" onClick={() => { tirarDaCentral(ja.id); fechar() }}><Icone n="fechar" t={22} /><span><b>Parar de acompanhar</b><small>Ele sai da aba Acompanho.</small></span></button>
          </>
          : <button type="button" onClick={() => { colocarNaCentral(acompanhar.base, acompanhar.ler(), acompanhar.quem); fechar() }}><Icone n="olho" t={22} /><span><b>Só acompanhar</b><small>Fica na aba Acompanho e avisa quando mudar.</small></span></button>)}
        {celular && <button type="button" onClick={projeto}><Icone n="demandas" t={22} /><span><b>{bom ? 'Criar projeto para manter' : 'Criar projeto para melhorar'}</b><small>Com responsável, prazo e etapas. O número vai junto.</small></span></button>}
      </div>}
      {!acompanhar && celular && meta.valor == null && <p className="gs-mut">Para criar uma meta, abra o dado e toque no número.</p>}
    </JanelaCentral>}
  </>
}

const DIA = 864e5
function MetaNoCelular({ meta: p, fechar }: { meta: PreMeta; fechar: () => void }) {
  const [valor, setValor] = useState(''), [dia, setDia] = useState(() => new Date(Date.now() + 365 * DIA).toISOString().slice(0, 10))
  const [ocupado, setOcupado] = useState(false), [feita, setFeita] = useState(''), [erro, setErro] = useState('')
  const t = valor.trim().replace(/\s|R\$|%/g, '').replace(/\./g, '').replace(',', '.'), v = t && Number.isFinite(Number(t)) ? Number(t) : null
  const base = p.valor ?? 0, u = p.u ?? '', casas = Math.max(p.casas ?? 0, v != null && !Number.isInteger(v) ? 1 : 0), prazo = dia ? new Date(dia + 'T18:00:00').getTime() : 0
  const m: MetaDoPlano | null = v == null || v === base ? null : { de: p.k ? 'publico' : 'mao', k: p.k, nome: p.nome, u, casas, sentido: v < base ? 'descer' : 'subir', base, meta: v, desde: Date.now(), ...(p.k ? {} : { atual: base, atual_em: Date.now() }) }
  const ok = m && prazo > Date.now()
  const guardar = async () => { if (!ok) return; setOcupado(true); setErro(''); try { const f = fraseDaMeta(m); await guardarMetaNova(f, prazo, m); setFeita(f) } catch { setErro('Não deu para guardar agora. Tente de novo.') } finally { setOcupado(false) } }
  if (feita) return <><p role="status">Meta criada: <b>{feita}</b>. Ela está na Central. Os projetos, quem cuida e as reuniões se montam no computador.</p><div className="ca-acoes"><button type="button" className="gs-prim" onClick={fechar}>Pronto</button></div></>
  return (
    <form className="ca-marcar" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
      <p>Hoje: <b>{mostrar({ u, casas: p.casas ?? 0 }, base)}</b></p>
      <label>Aonde quer chegar<input className="gs-campo" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus /></label>
      <label>Até quando<input className="gs-campo" type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
      {m && <p className="gs-mut">{fraseDaMeta(m)}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button className="gs-prim" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Guardando…' : 'Criar a meta'}</button></div>
    </form>
  )
}
