import { Ajuda } from './Ajuda'
import { useMeuPainel } from '../lib/meuPainel'
import { colocarNaCentral, jaNaCentral, tirarDaCentral, type CartaoCentral, type Leitura, type TipoCentral } from '../lib/central'

/*
 * dono 21/12 (19h42): "Tudo tem uma opção, colocar na central. Tudo, sem exceção."
 * Uma opção a mais entre as opções que cada coisa já tem (sem layout novo): Colocar na central / Tirar da central.
 * A classe do botão vem de quem usa, para ficar igual aos botões que já estão ali.
 */
export type BaseCentral = Omit<CartaoCentral, 'id' | 'em' | 'eventos' | 'pontos' | 'ultimo' | 'visto'>
export function BotaoCentral({ base, ler, quem, classe, onde }: { base: BaseCentral; ler: () => Leitura; quem: string; classe?: string; onde?: string }) {
  const cfg = useMeuPainel()
  const ja = jaNaCentral(cfg.central, base.tipo as TipoCentral, base.ref)
  return (
    <button type="button" className={classe} data-central={ja ? 'tirar' : 'colocar'} data-onde={onde}
      onClick={(e) => { e.stopPropagation(); if (ja) tirarDaCentral(ja.id); else colocarNaCentral(base, ler(), quem) }}>
      {ja ? 'Tirar da central' : 'Colocar na central'}<Ajuda chave="g5-central-colocar" />
    </button>
  )
}
export const nomeQuem = (nome?: string) => (nome || '').trim().split(/\s+/)[0] || 'Você'

/* dono 24/12 14h52: "O que ele quer vigiar tem que ter um botão nos cartões, no que ele quer vigiar, lá anterior a essa tela. Vigiar o dado
 * público, vigiar um comando. O que entra como meta já vai direto." Tocou, aparece em "O que eu acompanho"; tocou de novo, sai. */
export type Vigia = { base: BaseCentral; ler: () => Leitura; quem: string }
/* dono 27/12 (23h00): "Tire o botão vigiar de tudo". Não há mais botão Vigiar em nenhuma tela, nem no celular nem na tela grande.
 * O que já estava em "O que eu acompanho" continua guardado e aparece lá; a meta continua entrando sozinha. */
