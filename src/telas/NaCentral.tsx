import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { useDispositivo } from '../lib/bloqueio'
import { useMeuPainel } from '../lib/meuPainel'
import { colocarNaCentral, jaNaCentral, lerItem, lerReuniao, temCentral, tirarDaCentral, type CartaoCentral, type Leitura, type TipoCentral } from '../lib/central'
import type { Item, Membro, Reuniao } from '../lib/modelo'

/*
 * dono 21/12 (19h42): "Tudo tem uma opção, colocar na central. Tudo, sem exceção."
 * Uma opção a mais entre as opções que cada coisa já tem (sem layout novo): Colocar na central / Tirar da central.
 * A classe do botão vem de quem usa, para ficar igual aos botões que já estão ali.
 */
export type BaseCentral = Omit<CartaoCentral, 'id' | 'em' | 'eventos' | 'pontos' | 'ultimo' | 'visto'>
export function BotaoCentral({ base, ler, quem, classe, onde }: { base: BaseCentral; ler: () => Leitura; quem: string; classe?: string; onde?: string }) {
  const cfg = useMeuPainel()
  const ja = jaNaCentral(cfg.central, base.tipo as TipoCentral, base.ref)
  // comando e reunião: o botão diz Vigiar, como nos cartões (dono 24/12 14h52); o que ele faz é o mesmo
  const vigia = onde === 'item' || onde === 'reuniao'
  return (
    <button type="button" className={classe} aria-pressed={vigia ? Boolean(ja) : undefined} data-central={ja ? 'tirar' : 'colocar'} data-onde={onde} data-fica={vigia ? '' : undefined}
      onClick={(e) => { e.stopPropagation(); if (ja) tirarDaCentral(ja.id); else colocarNaCentral(base, ler(), quem) }}>
      {vigia ? <><Icone n="olho" t={18} />{ja ? 'Vigiando' : 'Vigiar'}</> : <>{ja ? 'Tirar da central' : 'Colocar na central'}<Ajuda chave="g5-central-colocar" /></>}
    </button>
  )
}
export const nomeQuem = (nome?: string) => (nome || '').trim().split(/\s+/)[0] || 'Você'

/* dono 24/12 14h52: "O que ele quer vigiar tem que ter um botão nos cartões, no que ele quer vigiar, lá anterior a essa tela. Vigiar o dado
 * público, vigiar um comando. O que entra como meta já vai direto." Tocou, aparece em "O que eu acompanho"; tocou de novo, sai. */
export type Vigia = { base: BaseCentral; ler: () => Leitura; quem: string }
export const vigiaDoItem = (i: Item, eu: Pick<Membro, 'nome'>): Vigia => ({ quem: nomeQuem(eu.nome), ler: () => lerItem(i), base: { tipo: 'item', ref: i.id, nome: i.titulo, origem: `Prazo ${new Date(i.prazo).toLocaleDateString('pt-BR')}${i.responsavel_nome ? ' · ' + i.responsavel_nome : ''}` } })
export const vigiaDaReuniao = (r: Reuniao, eu: Pick<Membro, 'nome'>): Vigia => ({ quem: nomeQuem(eu.nome), ler: () => lerReuniao(r), base: { tipo: 'reuniao', ref: r.id, nome: r.assunto, origem: `Reunião de ${new Date(r.quando).toLocaleDateString('pt-BR')}` } })
const useVigia = (v: Vigia) => { const ja = jaNaCentral(useMeuPainel().central, v.base.tipo as TipoCentral, v.base.ref); return { ja: Boolean(ja), trocar: () => { if (ja) tirarDaCentral(ja.id); else colocarNaCentral(v.base, v.ler(), v.quem) } } }
const DICA = (ja: boolean) => (ja ? 'Está em O que eu acompanho. Toque para tirar' : 'Mostrar em O que eu acompanho')
export function BotaoVigiar({ v, classe }: { v: Vigia; classe?: string }) {
  const { ja, trocar } = useVigia(v)
  return <button type="button" className={classe} data-vigia={ja ? 'sim' : 'nao'} aria-pressed={ja} aria-label={`Vigiar ${v.base.nome}`} title={DICA(ja)} onClick={(e) => { e.stopPropagation(); trocar() }}><Icone n="olho" t={18} /><span>{ja ? 'Vigiando' : 'Vigiar'}</span></button>
}
/** Dentro de um cartão que já é um botão. Monitoramento e obra já estão na Gestão: não se vigiam de novo. No celular a Central não abre. */
export function VigiarNoCartao({ eu, i, r, solto }: { eu?: Membro | null; i?: Item; r?: Reuniao; /** fora de cartão, ao lado de outros botões */ solto?: boolean }) {
  const cel = useDispositivo() === 'celular'
  if (cel || !eu || !temCentral(eu) || (i && i.formato !== 'simples') || (!i && !r)) return null
  const v = i ? vigiaDoItem(i, eu) : vigiaDaReuniao(r!, eu)
  return solto ? <BotaoVigiar v={v} /> : <ChipVigiar v={v} />
}
function ChipVigiar({ v }: { v: Vigia }) {
  const { ja, trocar } = useVigia(v)
  return <span role="button" tabIndex={0} className="vigiar" data-vigia={ja ? 'sim' : 'nao'} aria-pressed={ja} aria-label={`Vigiar ${v.base.nome}`} title={DICA(ja)}
    onClick={(e) => { e.preventDefault(); e.stopPropagation(); trocar() }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); trocar() } }}><Icone n="olho" t={16} />{ja ? 'Vigiando' : 'Vigiar'}</span>
}
