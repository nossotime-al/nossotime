/*
 * Ofensa contra colega na conversa com o Timi (dono 27/12 11h41 e 12h01): registra e, da segunda vez em diante, avisa o chefe da secretaria.
 * Guarda só quem, contra quem e quando: as palavras não se copiam. A pessoa fica sabendo do registro e do aviso na própria resposta.
 * A regra timi_ofensas/{uid} não deixa apagar nem mudar: apagar a conversa não apaga o registro.
 */
import { get, push } from 'firebase/database'
import { avisar } from './dados'
import { emEspelho } from './espelho'
import { no } from './firebase'
import { ehGabinetePrefeito, type Membro } from './modelo'

/** O chefe da secretaria da pessoa. O próprio secretário e o gabinete do prefeito não têm um chefe de secretaria acima: só fica o registro. */
export const chefeDe = (eu: Pick<Membro, 'id' | 'tipo'>, membros: Membro[]): Membro | undefined => (eu.tipo === 'secretario' || ehGabinetePrefeito(eu.tipo) ? undefined : membros.find((m) => m.ativo && m.tipo === 'secretario' && m.id !== eu.id))
export const respostaDoRespeito = (vezes: number, temChefe: boolean) => `Vamos manter o respeito com os colegas. ${!temChefe ? 'Isso ficou registrado.' : vezes > 1 ? 'Como aconteceu de novo, o chefe da secretaria foi avisado.' : 'Isso ficou registrado e, se acontecer de novo, o chefe da secretaria é avisado.'} Como posso ajudar?`

/** Registra e avisa. Devolve o que o Timi responde, ou null quando não deu para registrar: aí vale a resposta de sempre, sem dizer que registrou. */
export async function registrarOfensa(eu: Membro, contra: { id: string; nome: string }, membros: Membro[]): Promise<string | null> {
  if (emEspelho()) return null
  try {
    const lugar = no('timi_ofensas', eu.id), antes = (await get(lugar)).size, chefe = chefeDe(eu, membros), vezes = antes + 1
    await push(lugar, { contra: contra.id, nome: contra.nome.slice(0, 120), em: Date.now() })
    // ofendeu o próprio chefe: ele também é quem recebe
    if (chefe && vezes > 1 && !(await avisar(chefe.id, 'Respeito entre colegas', `${eu.nome} ofendeu ${contra.nome} na conversa com o Timi. É a ${vezes}ª vez.`))) return respostaDoRespeito(1, false)
    return respostaDoRespeito(vezes, Boolean(chefe))
  } catch { return null }
}
