/**
 * Suporte (pedido do dono 30/11): cada pessoa tem UMA conversa com o Time ADM, em suporte/{uid}
 * (dados do chamado) e suporte_msgs/{uid} (mensagens). O Time ADM lê todas no próprio site.
 */
import { get, onValue, push, ref, set, update, type Unsubscribe } from 'firebase/database'
import { ref as sref, uploadBytes } from 'firebase/storage'
import { auth, db, storage } from './firebase'

/** print: caminho da foto da tela no Storage (suporte_prints/{uid}/...). Só o suporte (dono) abre; a pessoa vê um quadro branco. */
export type Msg = { id: string; autor: 'usuario' | 'adm'; texto: string; em: number; print?: string }
export type Chamado = {
  de: string; de_nome: string; app: string; orgao: string; assunto: string
  status: 'aberto' | 'fechado'; criado_em: number; atualizado_em: number; ultimo_autor: 'usuario' | 'adm'; lido_adm: boolean
}

const uidAtual = () => auth.currentUser?.uid ?? ''

export function ouvirMeuChamado(cb: (c: Chamado | null) => void): Unsubscribe {
  return onValue(ref(db, `suporte/${uidAtual()}`), (s) => cb(s.exists() ? (s.val() as Chamado) : null))
}

export function ouvirMinhasMensagens(cb: (m: Msg[]) => void): Unsubscribe {
  return onValue(ref(db, `suporte_msgs/${uidAtual()}`), (s) => {
    const v = (s.val() ?? {}) as Record<string, Omit<Msg, 'id'>>
    cb(Object.entries(v).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.em - b.em))
  })
}

export async function mandarSuporte(texto: string, info: { de_nome: string; app: string; orgao: string }) {
  const uid = uidAtual()
  if (!uid) throw new Error('Entre na sua conta para falar com o suporte.')
  const t = texto.trim()
  if (!t) throw new Error('Escreva a sua mensagem.')
  if (t.length > 2000) throw new Error('A mensagem passou de 2000 caracteres.')
  const agora = Date.now()
  const atual = (await get(ref(db, `suporte/${uid}`))).val() as Chamado | null
  await set(ref(db, `suporte/${uid}`), {
    de: uid, de_nome: info.de_nome, app: info.app, orgao: info.orgao,
    assunto: atual?.assunto || t.slice(0, 80),
    status: 'aberto', criado_em: atual?.criado_em ?? agora, atualizado_em: agora, ultimo_autor: 'usuario', lido_adm: false,
  })
  const id = push(ref(db, `suporte_msgs/${uid}`)).key!
  await set(ref(db, `suporte_msgs/${uid}/${id}`), { autor: 'usuario', texto: t, em: agora })
}

/** Encerra a conversa; a próxima mensagem abre de novo na mesma conversa. */
export async function encerrarSuporte() {
  const uid = uidAtual()
  await update(ref(db, `suporte/${uid}`), { status: 'fechado', atualizado_em: Date.now() })
}

/**
 * Dono 15/12: o print vai SÓ para o suporte. A foto sobe para suporte_prints/{uid}/ (a regra do Storage deixa a pessoa
 * gravar e só o dono abrir) e entra na conversa do suporte como mensagem com "print". Para a pessoa a mensagem aparece
 * como um quadro branco. Trava: scripts/travas.mjs.
 */
export async function mandarPrintSuporte(foto: Blob, info: { de_nome: string; app: string; orgao: string; tela: string }) {
  const uid = uidAtual()
  if (!uid) throw new Error('Entre na sua conta para falar com o suporte.')
  const agora = Date.now()
  const caminho = `suporte_prints/${uid}/${agora}.jpg`
  await uploadBytes(sref(storage, caminho), foto, { contentType: 'image/jpeg' })
  const atual = (await get(ref(db, `suporte/${uid}`))).val() as Chamado | null
  await set(ref(db, `suporte/${uid}`), {
    de: uid, de_nome: info.de_nome, app: info.app, orgao: info.orgao,
    assunto: atual?.assunto || 'Print da tela enviado ao suporte',
    status: 'aberto', criado_em: atual?.criado_em ?? agora, atualizado_em: agora, ultimo_autor: 'usuario', lido_adm: false,
  })
  const id = push(ref(db, `suporte_msgs/${uid}`)).key!
  await set(ref(db, `suporte_msgs/${uid}/${id}`), { autor: 'usuario', texto: `Print da tela enviado ao suporte (tela ${info.tela || '#painel'}).`, em: agora, print: caminho })
}
