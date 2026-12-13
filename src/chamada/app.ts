/** Chamada no Nosso Time: liga o núcleo ao banco e anota chamada não atendida (no suporte e no chat). */
import { auth, db, INST, ORG } from '../lib/firebase'
import { enviarMensagem } from '../lib/dados'
import { mandarSuporte } from '../lib/suporte'
import type { Membro } from '../lib/modelo'
import { configurar, escutarToques, quandoTerminar } from './nucleo'

const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** No cliente de teste do robô a chamada é simulada: o robô toca em tudo e ninguém recebe ligação de verdade. */
const TESTE = ORG === 'robo-teste' || INST === 'robo-teste'

export function ligarChamadas(eu: Membro) {
  configurar({ db, uid: () => auth.currentUser?.uid ?? null, token: async () => (await auth.currentUser?.getIdToken()) ?? null, nome: () => eu.nome, app: 'NT', simulado: TESTE })
  quandoTerminar((c, status) => {
    if (TESTE || !c.souQuemLigou || status !== 'perdida' || !c.destino) return
    const tipo = c.tipo === 'video' ? 'vídeo' : 'voz'
    const d = c.destino
    if (d.origem === 'suporte') void mandarSuporte(`Liguei por ${tipo} às ${hora()} e ninguém atendeu.`, { de_nome: eu.nome, app: 'Nosso Time', orgao: ORG }).catch(() => undefined)
    else if (d.origem === 'chat') void enviarMensagem(eu, { id: d.para, nome: d.nome }, `📞 Chamada de ${tipo} não atendida`, undefined, d.org === ORG ? undefined : d.org).catch(() => undefined)
  })
  const fim = escutarToques()
  return () => { fim(); quandoTerminar(null) }
}
