/* Entrada do teste scripts/testar-conversa-timi.mjs: não faz parte do app publicado. */
import { renderToString } from 'react-dom/server'
import { falaInteira, type Fala } from '../src/lib/timi'
import { ConversaTimi } from '../src/telas/fone/Timi'

const nada = () => undefined
export { falaInteira }
export const abrir = (falas: Fala[], chat?: number) => renderToString(<ConversaTimi chat={chat} escrito={{ current: {} }} explica={0} falas={falas} itens={[]} reunioes={[]} ir={nada} formulario={nada} texto="" setTexto={nada} mandar={nada} pensa={false} grava={false} segundos={0} mic={null}
  respostas={() => []} responder={nada} apagar={nada} confirmar={nada} desistir={nada} online={new Set()} treino={false} extras={null} miniaturas={null} avisos={null} abrindo={false} gestao />)
