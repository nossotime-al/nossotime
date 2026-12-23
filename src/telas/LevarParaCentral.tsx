import { useState } from 'react'
import { Icone } from '../icones'
import { colocarNaCentral, jaNaCentral, tirarDaCentral, type Leitura } from '../lib/central'
import { useDispositivo } from '../lib/bloqueio'
import { useMeuPainel } from '../lib/meuPainel'
import type { FonteDado } from '../lib/plano'
import { JanelaCentral } from './CentralCaminho'
import type { BaseCentral } from './NaCentral'

/**
 * Dono 23/12 19h42 ("se tiver funções aí que só repete, não tem funcionalidade"): o dado público tinha três botões que levavam
 * para a Central (Pôr no Plano, Criar projeto e Colocar na central). Agora é um só, que pergunta o que fazer com o número.
 * O projeto criado daqui leva o número junto para o objetivo escolhido no formulário (src/telas/NovoItem.tsx).
 */
export function LevarParaCentral({ fonte, resumo, bom, origem, ir, acompanhar, classe = 'dp-bt dp-plano' }: {
  fonte: FonteDado; resumo?: string | null; /** número bom: o projeto é para manter */ bom?: boolean; origem?: string; ir: (h: string) => void; classe?: string
  /** só um número se acompanha; o quadro inteiro, não */ acompanhar?: { base: BaseCentral; ler: () => Leitura; quem: string }
}) {
  const [aberto, setAberto] = useState(false), celular = useDispositivo() === 'celular' // no celular a Central não abre
  const central = useMeuPainel().central
  const ja = acompanhar && jaNaCentral(central, acompanhar.base.tipo, acompanhar.base.ref)
  const fechar = () => setAberto(false)
  const projeto = () => {
    const valor = (resumo ?? '').split(' · ')[0], cabe = fonte.num || /^\S*\d\S*( \S+)?$/.test(valor)
    const pre = { titulo: `${bom ? 'Manter' : 'Melhorar'}: ${fonte.nome}${cabe && valor.length <= 22 ? ` (hoje ${valor})` : ''}`.slice(0, 140), descricao: [`${fonte.nome}${resumo ? `: ${resumo}` : ''}.`, origem ? `Fonte: ${origem}.` : ''].filter(Boolean).join('\n'), prazo: '', ligar: { ...fonte, resumo: resumo ?? undefined } }
    try { sessionStorage.setItem('pre_item', JSON.stringify(pre)) } catch { /* sem sessão: abre o formulário vazio */ }
    ir('#novo/projeto')
  }
  return <>
    <button type="button" className={classe} aria-haspopup="dialog" aria-label={`Levar para a Central: ${fonte.nome}`} onClick={() => setAberto(true)}><Icone n="alvo" t={18} /><span>{ja ? 'Na Central' : 'Levar para a Central'}</span></button>
    {aberto && <JanelaCentral titulo={fonte.nome} fechar={fechar}>
      <p className="gs-mut">{acompanhar ? 'O que você quer fazer com este número?' : 'O que você quer fazer com este dado?'}</p>
      <div className="cc-novo">
        {acompanhar && (ja
          ? <>
            {!celular && <button type="button" onClick={() => ir('#painel/central/acompanho/' + ja.id)}><Icone n="olho" t={22} /><span><b>Ver na Central</b><small>Você já acompanha este número.</small></span></button>}
            <button type="button" onClick={() => { tirarDaCentral(ja.id); fechar() }}><Icone n="fechar" t={22} /><span><b>Parar de acompanhar</b><small>Ele sai da aba Acompanho.</small></span></button>
          </>
          : <button type="button" onClick={() => { colocarNaCentral(acompanhar.base, acompanhar.ler(), acompanhar.quem); fechar() }}><Icone n="olho" t={22} /><span><b>Só acompanhar</b><small>Fica na aba Acompanho e avisa quando mudar.</small></span></button>)}
        <button type="button" onClick={projeto}><Icone n="demandas" t={22} /><span><b>{bom ? 'Criar projeto para manter' : 'Criar projeto para melhorar'}</b><small>Com responsável, prazo e etapas. O número vai junto.</small></span></button>
      </div>
      {!acompanhar && <p className="gs-mut">Para acompanhar um número só, toque nele e use este mesmo botão.</p>}
    </JanelaCentral>}
  </>
}
