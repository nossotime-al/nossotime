/* Entrada do teste scripts/testar-telas-vazias.mjs: não faz parte do app publicado. */
import { renderToString } from 'react-dom/server'
import { DadosTela, FONTES_DO_TESTE, vePara } from '../src/telas/DadosTela'
import { ASSUNTOS_SAUDE } from '../src/telas/RaioxSaude'
import type { Membro } from '../src/dados/tipos'
import { esquecerPedido, pedirNumero, type ItemResumo } from '../src/lib/leituraDado'

const nada = () => undefined
const eu = { uid: 'exemplo', nome: 'Exemplo', perfil: 'gabinete', status: 'ativo' } as unknown as Membro
/** Cada página e, na Saúde, cada cartão ("datasus/rx_aps"). */
export const paginas: string[] = [
  ...(FONTES_DO_TESTE as { id: string; breve?: unknown }[]).filter((f) => !f.breve).map((f) => f.id),
  ...ASSUNTOS_SAUDE.flatMap((a) => a.cartoes.map(([k]) => `${a.pagina}/${k}`)),
]
export { vePara }
export const fontes = FONTES_DO_TESTE as { id: string; nome: string; breve?: boolean; areas?: string[] }[]
export function abrir(pagina: string, area: string | null = null) {
  const [fonte, abre] = pagina.split('/')
  esquecerPedido()
  if (abre) pedirNumero({ pagina: fonte, abre, quadro: '', id: '', nome: '', mostra: '', forte: '' } as unknown as ItemResumo)
  return renderToString(<DadosTela fonte={fonte} ir={nada} area={area} nomeOrg="Exemplo" avisos={null} voltar={nada} sair={nada} podeMetas={null} quem={{ eu, membros: [], secretarias: [] }} />)
}
