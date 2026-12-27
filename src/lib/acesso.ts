import { get, ref, remove, serverTimestamp, set, update } from 'firebase/database'
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile, type MultiFactorResolver,
} from 'firebase/auth'
import { comTrava } from './trava'
import { esquecerPush } from './push'
import { chaveUsuario } from './perfil'
import { pedeSegundaEtapa, resolvedorDe } from './duasEtapas'
import { auth, caminho, db, DONO, INST, limpo, no, ORG, resumo, usarOrgao } from './firebase'
import { emEspelho, sairDoEspelho } from './espelho'
import { chaveSetor, type Convite, type Membro, type ModulosOp, type Setor, type Tipo } from './modelo'

/*
 * Entrada só por convite (Manual v17.2): o ADM gera um link de uso único, que vence em 48 ou 72 horas
 * e pode ser revogado. O link leva um token aleatório; o banco guarda só o SHA-256 dele.
 * Quem abre o link preenche Nome, E-mail, Senha e Setor e já entra, sem segunda aprovação.
 */
const tokenAleatorio = () => {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const linkDoConvite = (token: string) => `${location.origin}${location.pathname}?convite=${token}&inst=${INST}&org=${ORG}`

export async function criarConvite(tipo: Tipo, horas: 48 | 72, nome_sugerido = '', setor_id = '', mods: ModulosOp = {}, sem_setor = false): Promise<string> {
  // B2-23 (dono, 06/12): o servidor não escolhe nem cria setor no cadastro; quem convida escolhe (ou marca "Entrar sem setor")
  if (tipo === 'setor' && !setor_id && !sem_setor) throw new Error('Escolha o setor da pessoa ou marque "Entrar sem setor".')
  const op = mods.inspecao || mods.abrir || mods.resolver ? { inspecao: Boolean(mods.inspecao), abrir: Boolean(mods.abrir), resolver: Boolean(mods.resolver) } : null
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo.')
  const token = tokenAleatorio()
  const hash = await resumo(token)
  const agora = Date.now()
  await set(no('convites', hash), limpo({
    tipo, setor_id: setor_id || undefined, sem_setor: tipo === 'setor' && !setor_id && sem_setor ? true : undefined, nome_sugerido: nome_sugerido || undefined, criado_por: u.uid, criado_em: agora,
    expira_em: agora + horas * 3600e3, usado: false, revogado: false, op_modulos: op ?? undefined,
  }))
  // acesso ao Time em Campo junto: o mesmo link libera lá também
  if (op) {
    await set(ref(db, `orgaos/${ORG}/convites/${hash}`), limpo({
      role: op.resolver ? 'operador_chamados' : 'inspetor', escopo_tela: op.inspecao && (op.abrir || op.resolver) ? 'ambos' : op.inspecao ? 'inspecao' : 'chamados', modulos: op, criado_por: u.uid, criado_em: agora,
      expira_em: agora + horas * 3600e3, usado: false, revogado: false, nome_sugerido: nome_sugerido || undefined, origem: 'nossotime',
    }))
  }
  return linkDoConvite(token)
}
export async function carregarConvites(): Promise<Convite[]> {
  const s = await get(no('convites'))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Convite, 'hash'>>).map(([hash, c]) => ({ ...c, hash }))
    .sort((a, b) => b.criado_em - a.criado_em)
}
export const revogarConvite = (hash: string) => set(no('convites', hash, 'revogado'), true)
export const apagarConvite = (hash: string) => remove(no('convites', hash))
export const conviteValido = (c: Pick<Convite, 'usado' | 'revogado' | 'expira_em'> | null) => Boolean(c && !c.usado && !c.revogado && c.expira_em > Date.now())

export async function lerConvite(token: string): Promise<Convite | null> {
  const hash = await resumo(token)
  const s = await get(no('convites', hash))
  return s.exists() ? { ...(s.val() as Convite), hash } : null
}

export async function carregarSetores(): Promise<Setor[]> {
  const s = await get(no('setores'))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Setor, 'id'>>).map(([id, x]) => ({ ...x, id }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Cria a conta pelo convite, cria o setor se não existir e queima o token, tudo na mesma gravação. */
/** B2-20: extra.usuario (@, único na instituição) e extra.whatsapp (+55..., fica em contatos, em sigilo). */
export async function aceitarConvite(token: string, nome: string, email: string, senha: string, setorNome: string, extra: { usuario?: string; whatsapp?: string } = {}) {
  const c = await lerConvite(token)
  if (!conviteValido(c)) throw new Error('Este convite não vale mais (já foi usado, venceu ou foi revogado). Peça um novo ao ADM.')
  let user
  let contaNova = false
  try {
    user = (await createUserWithEmailAndPassword(auth, email.trim(), senha)).user
    contaNova = true
    await updateProfile(user, { displayName: nome.trim() }).catch(() => undefined)
  } catch (e) {
    // a mesma conta já usada no Time em Campo: entra com a mesma senha e aceita o convite
    if ((e as { code?: string }).code !== 'auth/email-already-in-use') throw e
    try { user = (await signInWithEmailAndPassword(auth, email.trim(), senha)).user }
    catch { throw new Error('Este e-mail já tem conta (Time em Campo ou Nosso Time). Use a mesma senha de lá, ou toque em "Esqueci a senha" na tela de entrada.') }
    const ja = await get(no('membros', user.uid))
    if (ja.exists()) throw new Error('Você já tem acesso ao Nosso Time. Use "Entrar" na tela inicial.')
  }
  const uid = user.uid
  const setores: Setor[] = await carregarSetores()
  let setor_id = c!.setor_id || ''
  let setor_nome = setores.find((s) => s.id === setor_id)?.nome ?? ''
  const mudancas: Record<string, unknown> = {}
  // B2-23/24: o cadastro não cria setor (só os ADMs e o Time ADM criam). Convite "sem setor": entra sem setor.
  if (!setor_id && c!.tipo === 'setor' && !c!.sem_setor) {
    const existe = setores.find((s) => s.id === chaveSetor(setorNome))
    if (!existe) throw new Error('Este convite não tem setor. Peça ao ADM um convite novo com o seu setor.')
    setor_id = existe.id; setor_nome = existe.nome
  } else if (!setor_id && c!.tipo !== 'setor') {
    // perfis fixos (Prefeito(a), Vice, Gabinetes, Secretário(a)): a lotação vem do perfil
    const chave = chaveSetor(setorNome)
    const existe = setores.find((s) => s.id === chave)
    setor_id = chave; setor_nome = existe?.nome ?? setorNome.trim()
    if (chave && !existe) mudancas[caminho('setores', chave)] = { nome: setor_nome, criado_por: uid, criado_em: serverTimestamp() }
  }
  Object.assign(mudancas, {
    // convite master (Time ADM): o 1º ADM do órgão
    [caminho('membros', uid)]: limpo({ nome: nome.trim(), tipo: c!.tipo, setor_id, setor_nome, ativo: true, criado_em: Date.now(), convite: c!.hash, adm: c!.master === true || c!.adm === true ? true : undefined, antessala: c!.antessala === true ? true : undefined, usuario: extra.usuario || undefined }),
    [`nossotime_orgaos/${uid}/${INST}/${ORG}`]: true,
    [caminho('contatos', uid)]: limpo({ email: user.email, whatsapp: extra.whatsapp || undefined }),
    ...(extra.usuario ? { [`instituicoes/${INST}/usuarios/${chaveUsuario(extra.usuario)}`]: uid } : {}),
    // B2-18: índice da instituição de quem cuida da antessala do chefe (libera TV, recado e agenda do Gabinete)
    ...(c!.antessala === true ? { [`instituicoes/${INST}/antessala/${uid}`]: { org: ORG, nome: nome.trim(), em: Date.now() } } : {}),
    [caminho('convites', c!.hash, 'usado')]: true,
    [caminho('convites', c!.hash, 'usado_por')]: uid,
    [caminho('convites', c!.hash, 'usado_em')]: serverTimestamp(),
  })
  try {
    await update(ref(db), mudancas)
  } catch (e) {
    // não deixa conta solta sem cadastro: se a conta foi criada agora, ela é desfeita; o convite continua válido
    if (contaNova) await user.delete().catch(() => undefined)
    throw e
  }
  if (c!.op || c!.op_modulos) await liberarTimeOperacao(uid, nome.trim(), user.email ?? '', c!.hash)
}

/** Convite com acesso ao Time em Campo: cria o perfil de lá com o mesmo convite. */
async function liberarTimeOperacao(uid: string, nome: string, email: string, hash: string) {
  try {
    const cv = await get(ref(db, `orgaos/${ORG}/convites/${hash}`))
    if (!cv.exists()) return
    const x = cv.val() as { role: string; escopo_tela: string; modulos?: ModulosOp; formularios?: Record<string, boolean> }
    await update(ref(db), {
      [`orgaos/${ORG}/usuarios/${uid}`]: { nome, email, role: x.role, escopo_tela: x.escopo_tela, ...(x.modulos ? { modulos: x.modulos } : {}), ...(x.formularios ? { formularios: x.formularios } : {}), unidade_id: null, ativo: true, criado_em: serverTimestamp(), convite: hash },
      [`usuarios_orgao/${uid}`]: ORG,
      [`orgaos/${ORG}/convites/${hash}/usado`]: true,
      [`orgaos/${ORG}/convites/${hash}/usado_por`]: uid,
      [`orgaos/${ORG}/convites/${hash}/usado_em`]: serverTimestamp(),
    })
  } catch { /* já tinha acesso lá ou o convite de lá venceu: o Nosso Time segue normal */ }
}

/** Entra. Se a pessoa ligou as 2 etapas, devolve o resolvedor para a tela do código (WhatsApp ou app autenticador). */
export const entrar = (email: string, senha: string) => comTrava(email, async (): Promise<MultiFactorResolver | null> => {
  try { await signInWithEmailAndPassword(auth, email.trim(), senha); return null } catch (e) { if (pedeSegundaEtapa(e)) return resolvedorDe(e); throw e }
})
export const sair = async () => { if (emEspelho()) return sairDoEspelho(); const u = auth.currentUser; if (u) await esquecerPush(u.uid); await signOut(auth) }
/** Fluxo nativo do Firebase: manda o link de nova senha. Ninguém vê senha nenhuma. */
export const redefinirSenha = (email: string) => sendPasswordResetEmail(auth, email.trim())

/* ---------------------------------------------------------------- dono */
export const ehDono = () => auth.currentUser?.email?.toLowerCase() === DONO
export const reenviarConfirmacao = async () => { if (auth.currentUser) await sendEmailVerification(auth.currentUser, { url: location.origin + location.pathname }) }
export async function criarContaDoDono(nome: string, senha: string) {
  const cred = await createUserWithEmailAndPassword(auth, DONO, senha)
  await updateProfile(cred.user, { displayName: nome.trim() }).catch(() => undefined)
  await sendEmailVerification(cred.user, { url: location.origin + location.pathname })
}
/** Primeiro acesso do dono: confirmado o e-mail (código/link só desta vez), cria o perfil dele. */
export async function ativarDono(nome: string, tipo: Tipo) {
  const u = auth.currentUser
  if (!u) throw new Error('Entre com seu e-mail e senha.')
  await u.reload()
  if (!u.emailVerified) throw new Error('Confirme o e-mail primeiro: abra o link que chegou na sua caixa de entrada (veja o spam também).')
  await u.getIdToken(true)
  await update(ref(db), {
    [caminho('membros', u.uid)]: { nome: nome.trim() || u.displayName || 'Dono', tipo, setor_id: 'gabinete', setor_nome: 'Gabinete', ativo: true, adm: true, dono: true, criado_em: Date.now() },
    [`nossotime_orgaos/${u.uid}/${INST}/${ORG}`]: true,
    [caminho('contatos', u.uid)]: { email: u.email },
  })
  const g = await get(no('setores', 'gabinete'))
  if (!g.exists()) await set(no('setores', 'gabinete'), { nome: 'Gabinete', criado_por: u.uid, criado_em: serverTimestamp() })
}

/* ---------------------------------------------------------------- ADM */
export async function carregarMembros(): Promise<Membro[]> {
  const s = await get(no('membros'))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Membro, 'id'>>).map(([id, m]) => ({ ...m, id }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}
export async function carregarContatos(): Promise<Record<string, string>> {
  const s = await get(no('contatos'))
  return Object.fromEntries(Object.entries((s.val() ?? {}) as Record<string, { email: string }>).map(([k, v]) => [k, v.email]))
}
export const mudarMembro = (uid: string, campos: Partial<Membro>) => update(no('membros', uid), limpo(campos))
export async function criarSetor(nome: string) {
  const chave = chaveSetor(nome)
  if (!chave) throw new Error('Escreva o nome do setor.')
  const s = await get(no('setores', chave))
  if (s.exists()) throw new Error(`O setor "${(s.val() as Setor).nome}" já existe.`)
  await set(no('setores', chave), { nome: nome.trim(), criado_por: auth.currentUser?.uid, criado_em: serverTimestamp() })
}

/** Órgãos em que a pessoa é membro (pode ser mais de um). Quem já era membro antes do mapa entra nele sozinho. */
export type OrgaoNT = { inst: string; org: string; nome: string }
export async function meusOrgaos(uid: string): Promise<OrgaoNT[]> {
  const s = await get(ref(db, `nossotime_orgaos/${uid}`)).catch(() => null)
  const l: OrgaoNT[] = []
  for (const [inst, orgs] of Object.entries((s?.val() ?? {}) as Record<string, Record<string, boolean>>))
    for (const [org, ok] of Object.entries(orgs)) if (ok) l.push({ inst, org, nome: org })
  if (!l.length) {
    const m = await get(no('membros', uid)).catch(() => null)
    if (m?.exists()) {
      await set(ref(db, `nossotime_orgaos/${uid}/${INST}/${ORG}`), true).catch(() => undefined)
      l.push({ inst: INST, org: ORG, nome: ORG })
    }
  }
  await Promise.all(l.map(async (o) => {
    const n = await get(ref(db, `instituicoes/${o.inst}/orgaos/${o.org}/config/nome`)).catch(() => null)
    if (n?.val()) o.nome = n.val() as string
  }))
  return l
}
/**
 * Link curto da reunião (dono 27/12): o link não diz o cliente nem a secretaria. Procura a reunião só nas secretarias em que a pessoa
 * é membro (o banco não deixa ler as outras) e usa a que tiver. Não achou: fica como está, e a porta da sala mostra o motivo.
 */
export async function orgaoDaReuniao(l: OrgaoNT[], id: string) {
  if (!id) return
  // a secretaria em uso neste aparelho primeiro: na maioria das vezes a reunião já é dela
  for (const o of [...l].sort((a, b) => Number(b.inst === INST && b.org === ORG) - Number(a.inst === INST && a.org === ORG))) {
    const s = await get(ref(db, `instituicoes/${o.inst}/orgaos/${o.org}/reunioes/${id}/quando`)).catch(() => null)
    if (s?.exists()) { if (o.inst !== INST || o.org !== ORG) usarOrgao(o.inst, o.org); return }
  }
}
/** Escolhe o órgão em uso: o deste aparelho, se a pessoa for membro dele; senão o primeiro. */
export function escolherOrgao(l: OrgaoNT[]) {
  if (!l.length || l.some((o) => o.inst === INST && o.org === ORG)) return
  usarOrgao(l[0].inst, l[0].org)
}

/** Mudar Plataforma: se a pessoa também tem acesso ao Time em Campo, devolve o link para ir direto. */
export async function linkTimeOperacao(uid: string): Promise<string> {
  const m = await get(ref(db, `usuarios_orgao/${uid}`)).catch(() => null)
  const orgao = (m?.val() as string) || ''
  if (orgao) return `https://timeemcampo.site/?orgao=${orgao}&de=nt`
  const u = await get(ref(db, `orgaos/${ORG}/usuarios/${uid}/ativo`)).catch(() => null)
  return u?.val() === true ? `https://timeemcampo.site/?orgao=${ORG}&de=nt` : ''
}
