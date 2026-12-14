import { get, ref, type Database } from 'firebase/database'
import { getAuth } from 'firebase/auth'

/*
 * Senha de 6 dígitos (pedido 29/11, Modelo A, Caixinhas): pedida antes de apagar, suspender ou restaurar.
 * É diferente da senha de login. Uma por pessoa, valendo em todos os apps (Time ADM, Time em Campo, Nosso Time).
 *
 * Desde 14/12 (dono: "Sim para o banco com senha") a senha é criada, trocada e conferida SÓ pelo servidor
 * (função senhaSeis, functions/senha.js do nossotime). O aparelho não lê nem grava pins/{uid}: só vê
 * pins/{uid}/criado_em, para saber se a pessoa já tem senha. Assim ninguém troca a senha por fora do app.
 *
 * Este arquivo é o mesmo nos 3 apps (src/lib/pin.ts ou src/pin.ts). Se mudar aqui, copiar para os outros.
 */
export const URL_SENHA = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/senhaSeis'

export const formatoPin = (pin: string) => /^\d{6}$/.test(pin)

/** Erro da senha com o código do servidor ('sem-pin' = ainda não criou; 'entrar-de-novo' = trocar sem a atual pede nova entrada). */
export class ErroSenha extends Error {
  constructor(msg: string, readonly codigo?: string) { super(msg) }
}

/** Chama a função da senha no servidor com o crachá da pessoa. Lança ErroSenha com a frase para a pessoa. */
export async function pedirAoServidor(corpo: Record<string, unknown>, novaEntrada = false): Promise<void> {
  const u = getAuth().currentUser
  if (!u) throw new ErroSenha('Entre de novo no app.')
  const tk = await u.getIdToken(novaEntrada)
  const r = await fetch(URL_SENHA, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify(corpo) })
    .catch(() => { throw new ErroSenha('Sem conexão. Confira a internet e tente de novo.') })
  if (r.ok) return
  const j = (await r.json().catch(() => ({}))) as { erro?: string; codigo?: string }
  throw new ErroSenha(j.erro || 'Não deu para conferir a senha agora. Tente de novo em instantes.', j.codigo)
}

export async function temPin(db: Database, uid: string): Promise<boolean> {
  const s = await get(ref(db, `pins/${uid}/criado_em`)).catch(() => null)
  return Boolean(s?.exists())
}

function conferirFormato(pin: string) {
  if (!formatoPin(pin)) throw new ErroSenha('A senha tem que ter 6 números.')
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw new ErroSenha('Escolha uma senha menos óbvia (sem 111111 nem 123456).')
}

/** Cria a PRIMEIRA senha de 6 dígitos da pessoa. Quem já tem só troca com trocarPin. */
export async function criarPin(_db: Database, _uid: string, pin: string) {
  conferirFormato(pin)
  await pedirAoServidor({ acao: 'criar', pin })
}

/**
 * Troca a senha de 6 dígitos. Com a atual; ou, sem ela (esqueceu), logo depois de entrar de novo com a
 * senha de login (até 5 minutos), passando atual = null.
 */
export async function trocarPin(atual: string | null, nova: string) {
  conferirFormato(nova)
  await pedirAoServidor({ acao: 'trocar', atual: atual ?? undefined, nova }, atual == null)
}

/** Confere a senha de 6 dígitos no servidor. Lança erro se não bater ou se estiver bloqueada (5 erros: 1 min, dobra até 30 min). */
export async function confirmarPin(_db: Database, _uid: string, pin: string) {
  if (!formatoPin(pin)) throw new ErroSenha('Digite os 6 números da senha.')
  await pedirAoServidor({ acao: 'conferir', pin })
}
