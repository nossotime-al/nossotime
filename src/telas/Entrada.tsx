import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { aceitarConvite, ativarDono, carregarSetores, conviteValido, criarContaDoDono, ehDono, entrar, lerConvite, redefinirSenha, reenviarConfirmacao, sair } from '../lib/acesso'
import { db, DONO, INST, ORG, problemaDaSenha } from '../lib/firebase'
import { TIPOS, chefeMaior, ehGabinetePrefeito, nomeTipo, type Convite, type Setor, type Tipo } from '../lib/modelo'
import { useAcao } from '../ui'
import { TelaCodigo } from './DuasEtapas'
import { metodosDe, whatsDoLogin, type Metodos } from '../lib/duasEtapas'
import type { MultiFactorResolver } from 'firebase/auth'
import { get, ref } from 'firebase/database'
import logo from '../assets/nosso-time.svg'
import logoNoite from '../assets/nosso-time-escuro.svg'
import { marcaGuardada } from '../lib/marcaApp'
import { useAparencia, type Aparencia } from '../lib/aparencia'
import { limparUsuario, mascaraWhats, normalizarWhats, semArroba, sugerirUsuario, usuarioLivre, usuarioValido } from '../lib/perfil'

const params = new URLSearchParams(location.search)
const tokenConvite = params.get('convite') ?? ''
const limparEndereco = () => history.replaceState(null, '', location.pathname + location.hash)

/** A tela pública mantém sempre a logo genérica do Nosso Time. */
/*
 * Nome do cliente embaixo da marca (dono, 06/12): vem do Time ADM (orgaos/{org}/config/marca_nome, leitura pública),
 * pelo cliente do link ou o último usado neste aparelho. Sem cliente conhecido, fica só "nossotime.", sem cidade fixa.
 */
function Marca() {
  const [nome, setNome] = useState(marcaGuardada())
  useEffect(() => {
    if (!clienteConhecido()) return
    void get(ref(db, `orgaos/${ORG}/config/marca_nome`)).then((s) => { const v = (s.val() as string) || ''; if (v) { setNome(v); try { localStorage.setItem('marca_nome', v) } catch { /* */ } } }).catch(() => undefined)
  }, [])
  return <div className="marca"><img className="logo-claro" src={logo} alt="Nosso Time" /><img className="logo-noite" src={logoNoite} alt="Nosso Time" />{nome && <p className="marca-cliente">{nome}</p>}</div>
}

/*
 * Moldura das telas públicas nas 3 aparências (lote 1, 13/12): painel da marca + cartão.
 * Só visual: o que cada tela pede, valida e faz continua igual. Sem dados de cliente além do nome da marca já usado.
 */
/** Só busca dados do cliente quando ele veio no link ou já foi usado neste aparelho. */
function clienteConhecido() {
  let conhecido = new URLSearchParams(location.search).has('org')
  try { conhecido ||= Boolean(localStorage.getItem('nt_orgao')) } catch { /* */ }
  return conhecido
}
/*
 * Frase embaixo da marca (dono 14/12: nada fixo, cada cliente é um): vem do Time ADM (orgaos/{org}/config/marca_frase,
 * leitura pública). Sem frase do cliente, fica a frase geral de cada aparência, que não cita área nem cidade.
 */
const lerFraseGuardada = () => { try { return localStorage.getItem('marca_frase') || '' } catch { return '' } }
function useFraseDoCliente() {
  const [frase, setFrase] = useState(lerFraseGuardada)
  useEffect(() => {
    if (!clienteConhecido()) return
    void get(ref(db, `orgaos/${ORG}/config/marca_frase`)).then((s) => {
      const v = ((s.val() as string) || '').trim()
      setFrase(v)
      try { if (v) localStorage.setItem('marca_frase', v); else localStorage.removeItem('marca_frase') } catch { /* */ }
    }).catch(() => undefined)
  }, [])
  return frase
}
const TEXTO_MARCA: Record<Aparencia, { sobre: string; titulo: string; sub: string; rodape: string }> = {
  aurora: { sobre: 'Nosso Time', titulo: 'Seu time, num só lugar.', sub: 'Comandos, equipe e reuniões em tempo real.', rodape: 'A entrada é só por convite' },
  cockpit: { sobre: 'Centro de comando', titulo: 'Tudo sob controle.', sub: 'Comandos, prazos e equipe em tempo real.', rodape: 'Entrada só por convite · conexão segura' },
  marca: { sobre: 'nossotime.', titulo: 'Nosso Time', sub: 'Comandos, equipe e reuniões num só lugar.', rodape: 'A entrada é só por convite' },
}
function Moldura({ children }: { children: ReactNode }) {
  const ap = useAparencia()
  const t = TEXTO_MARCA[ap]
  const frase = useFraseDoCliente()
  return (
    <div className="ent" data-ap-ent={ap}>
      <header className="ent-lado">
        <Marca />
        <p className="ent-sobre">{t.sobre}</p>
        <h1 className="ent-h">{t.titulo}</h1>
        <p className="ent-sub">{frase || t.sub}</p>
        <ul className="ent-familia" aria-label="A família Nosso Time">
          <li><b>Nosso Time</b><small>gestão e comando</small></li>
          <li><b>Time em Campo</b><small>vistorias</small></li>
        </ul>
      </header>
      <div className="ent-corpo">
        {children}
        <p className="ent-rodape"><i aria-hidden="true" />{t.rodape}</p>
      </div>
    </div>
  )
}
const IcoOlho = ({ fechado }: { fechado: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {fechado ? <><path d="M3 3l18 18" /><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.1 3.9M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 19 12 19a9.5 9.5 0 0 0 4.4-1.1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>
      : <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></>}
  </svg>
)
const IcoCadeado = () => <svg className="ent-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V7.5a4 4 0 0 1 8 0V11" /></svg>
const IcoEmail = () => <svg className="ent-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>

function CampoSenha({ valor, mudar, nova, rotulo = 'Senha', semDica }: { valor: string; mudar: (s: string) => void; nova?: boolean; rotulo?: string; semDica?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <label className="campo">{rotulo}
      <span className="senha">
        <IcoCadeado />
        <input type={ver ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} value={valor} onChange={(e) => mudar(e.target.value)} required />
        <button type="button" className="quieto" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'} aria-pressed={ver}><IcoOlho fechado={ver} /></button>
      </span>
      {nova && !semDica && <small className="dica">Mínimo de 8 caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.</small>}
    </label>
  )
}

/** Cadastro pelo link de convite: Nome, E-mail, Senha e Setor. O token é queimado e a pessoa já entra. */
function TelaConvite({ aoMudar }: { aoMudar: () => void }) {
  const [c, setC] = useState<Convite | null | undefined>(undefined)
  const [setores, setSetores] = useState<Setor[]>([])
  const [nome, setNome] = useState('')
  const [sobrenome, setSobrenome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  // B2-20: @usuário (sugerido do nome, pode trocar; único na instituição) e WhatsApp
  const [usuario, setUsuario] = useState('')
  const [mexeuUsuario, setMexeuUsuario] = useState(false)
  const [livre, setLivre] = useState<boolean | null>(null)
  const [whats, setWhats] = useState('')
  useEffect(() => { if (!mexeuUsuario) setUsuario(sugerirUsuario(nome, sobrenome)) }, [nome, sobrenome, mexeuUsuario])
  useEffect(() => {
    setLivre(null)
    if (!usuarioValido(usuario)) return
    const t = setTimeout(() => { void usuarioLivre(usuario).then(setLivre) }, 400)
    return () => clearTimeout(t)
  }, [usuario])
  const [setor, setSetor] = useState('')
  const [falha, setFalha] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  useEffect(() => {
    void lerConvite(tokenConvite).then((x) => { setC(x); if (x?.nome_sugerido) { const [a, ...b] = x.nome_sugerido.trim().split(/\s+/); setNome(a ?? ''); setSobrenome(b.join(' ')) } })
      .catch((e) => { setFalha(String((e as { code?: string })?.code ?? (e as Error)?.message ?? 'erro')); setC(null) })
    void carregarSetores().then((l) => setSetores(l.filter((x) => x.ativo !== false))).catch(() => undefined)
  }, [])
  if (c === undefined) return <Moldura><section className="cartao entrada"><p>Conferindo o convite…</p></section></Moldura>
  if (!conviteValido(c)) return (
    <Moldura><section className="cartao entrada">
      <h2>{falha ? 'Não deu para conferir o convite' : 'Convite inválido'}</h2>
      {/* motivo exato (pedido do dono 30/11: "todos dizem que o link venceu") */}
      <p>{falha ? 'O aparelho não conseguiu ler o convite agora. Confira a internet e toque em Tentar de novo.'
        : !c ? 'Este convite não existe neste órgão. Copie o link inteiro de novo, sem cortar o final, ou peça um novo ao ADM.'
        : c.usado ? 'Este link já foi usado para criar uma conta. Cada convite vale para uma pessoa só: peça um novo ao ADM.'
        : c.revogado ? 'Este convite foi cancelado pelo ADM. Peça um novo.'
        : `Este convite venceu em ${new Date(c.expira_em).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Peça um novo ao ADM.`}</p>
      <p className="dica">Código: {falha || (!c ? 'nao-achado' : c.usado ? 'usado' : c.revogado ? 'cancelado' : 'vencido')} · {INST}/{ORG}</p>
      {falha && <button className="primario" onClick={() => location.reload()}>Tentar de novo</button>}
      <button onClick={() => { limparEndereco(); location.reload() }}>Ir para a entrada</button>
    </section></Moldura>
  )
  // perfis fixos: Prefeito, Vice e Gabinete ficam no setor "Gabinete do Prefeito"; o Secretário, no "Gabinete". Só o Servidor escolhe setor.
  const setorFixo = c!.setor_id ? setores.find((s) => s.id === c!.setor_id)?.nome ?? c!.setor_id
    : c!.tipo === 'setor' && c!.sem_setor ? 'Sem setor por enquanto (o ADM coloca depois)'
    : ehGabinetePrefeito(c!.tipo) ? `Gabinete do ${chefeMaior()}` : c!.tipo === 'secretario' || c!.tipo === 'gabinete' ? 'Gabinete' : ''
  return (
    <Moldura><section className="cartao entrada">
      <h2>Criar seu acesso</h2>
      <p className="dica">Convite para <b>{nomeTipo(c!.tipo)}{c!.master || c!.adm ? ' · ADM' : ''}</b>. Use seu e-mail real: é por ele que você recupera a senha.</p>
      <Mensagens />
      <form onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!nome.trim() || !sobrenome.trim()) throw new Error('Escreva o nome e o sobrenome.')
          const comArroba = !semArroba(c!.tipo)
          if (comArroba && !usuarioValido(usuario)) throw new Error('Escolha o seu @usuário: de 3 a 30 letras ou números (pode usar ponto).')
          if (comArroba && !(await usuarioLivre(usuario))) throw new Error(`O @${usuario} já é de outra pessoa. Escolha outro.`)
          const fone = normalizarWhats(whats); if (!fone) throw new Error('Escreva o WhatsApp com DDD. Ex.: (82) 99999-1234.')
          const p = problemaDaSenha(senha); if (p) throw new Error(p)
          if (senha !== senha2) throw new Error('As duas senhas não são iguais. Digite de novo.')
          const nomeSetor = c!.sem_setor ? '' : setorFixo || (setores.find((s) => s.id === setor)?.nome ?? '')
          if (!c!.sem_setor && !nomeSetor.trim()) throw new Error('Escolha o seu setor.')
          await aceitarConvite(tokenConvite, `${nome.trim()} ${sobrenome.trim()}`, email, senha, nomeSetor, { usuario: comArroba ? usuario : undefined, whatsapp: fone })
          limparEndereco(); aoMudar()
        })
      }}>
        <div className="campos-par">
          <label className="campo">Nome<input autoComplete="given-name" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
          <label className="campo">Sobrenome<input autoComplete="family-name" value={sobrenome} onChange={(e) => setSobrenome(e.target.value)} required /></label>
        </div>
        {!semArroba(c!.tipo) && (
          <label className="campo">Nome de usuário
            <span className="campo-arroba"><b>@</b><input autoCapitalize="none" autoCorrect="off" spellCheck={false} value={usuario} onChange={(e) => { setMexeuUsuario(true); setUsuario(limparUsuario(e.target.value)) }} placeholder="ana.lima" required /></span>
            <small className={'dica' + (livre === false ? ' erro-txt' : livre ? ' ok-txt' : '')}>{!usuario ? 'É por ele que as pessoas te acham ao marcar com @.' : !usuarioValido(usuario) ? 'De 3 a 30 letras ou números; pode usar ponto.' : livre === null ? 'Conferindo…' : livre ? `@${usuario} está livre.` : `@${usuario} já é de outra pessoa. Escolha outro.`}</small>
          </label>
        )}
        <label className="campo">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="campo">WhatsApp (com DDD)<input type="tel" inputMode="tel" autoComplete="tel-national" value={whats} onChange={(e) => setWhats(mascaraWhats(e.target.value))} placeholder="(82) 99999-1234" required />
          <small className="dica">Para os avisos importantes. Só você e o ADM veem.</small></label>
        <CampoSenha valor={senha} mudar={setSenha} nova />
        <CampoSenha valor={senha2} mudar={setSenha2} nova semDica rotulo="Confirmar senha" />
        {setorFixo ? <p className="campo">Setor: <b>{setorFixo}</b></p> : (
          <>
            <label className="campo">Setor
              <select value={setor} onChange={(e) => setSetor(e.target.value)} required>
                <option value="">Escolha…</option>
                {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
            <small className="dica">Seu setor não está na lista? Peça ao ADM: só ele cria setor.</small>
          </>
        )}
        <button className="primario" disabled={ocupado}>Criar acesso e entrar</button>
      </form>
    </section></Moldura>
  )
}

/** Primeiro acesso do dono: confirmação por e-mail só desta vez. */
function TelaDono({ aoMudar }: { aoMudar: () => void }) {
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<Tipo>('gabinete')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  return (
    <Moldura><section className="cartao entrada">
      <h2>Primeiro acesso do dono</h2>
      <p className="dica">Confirme seu e-mail ({DONO}) pelo link que enviamos. Depois toque em <b>Ativar</b>. Isso só acontece uma vez.</p>
      <Mensagens />
      <label className="campo">Seu nome completo<input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="campo">Sua função<select value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>{TIPOS.map((t) => <option key={t.t} value={t.t}>{t.nome}</option>)}</select></label>
      <div className="linha-botoes">
        <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await ativarDono(nome, tipo); aoMudar() })}>Ativar</button>
        <button disabled={ocupado} onClick={() => void executar(async () => { await reenviarConfirmacao(); setAviso('E-mail de confirmação enviado.') })}>Reenviar e-mail</button>
        <button className="quieto" onClick={() => void sair()}>Sair</button>
      </div>
    </section></Moldura>
  )
}

/** Tela pública: só E-mail, Senha, Entrar e Esqueci a senha. Sem lista de clientes, sem seletor, sem pedir acesso. */
export function Entrada({ sessao, temPerfil, ativo, aoMudar }: { sessao: boolean; temPerfil: boolean; ativo: boolean; aoMudar: () => void }) {
  const [modo, setModo] = useState<'login' | 'senha' | 'dono'>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  const [resolvedor, setResolvedor] = useState<MultiFactorResolver | null>(null)

  if (tokenConvite && !sessao) return <TelaConvite aoMudar={aoMudar} />
  if (sessao && !temPerfil && ehDono()) return <TelaDono aoMudar={aoMudar} />
  if (sessao && temPerfil && !ativo) return (
    <Moldura><section className="cartao entrada"><h2>Acesso desativado</h2><p>Seu acesso foi desativado pelo ADM.</p><button onClick={() => void sair()}>Sair</button></section></Moldura>
  )
  if (sessao && !temPerfil) return (
    <Moldura><section className="cartao entrada"><h2>Sem acesso</h2><p>Esta conta não tem acesso ao Nosso Time. A entrada é só por convite do ADM.</p><button onClick={() => void sair()}>Sair</button></section></Moldura>
  )

  if (resolvedor) return (
    <Moldura><TelaCodigo marca={null} destino={whatsDoLogin(resolvedor)} voltar={() => setResolvedor(null)}
      metodos={depoisDeEntrar(metodosDe(resolvedor, email, senha), aoMudar)} /></Moldura>
  )

  function enviar(e: FormEvent) {
    e.preventDefault()
    void executar(async () => {
      if (modo === 'login') { const r = await entrar(email, senha); if (r) setResolvedor(r); else aoMudar() }
      else if (modo === 'senha') { await redefinirSenha(email); setAviso('Se o e-mail tiver acesso, chega um link para criar uma nova senha. Veja também o spam.') }
      else { const p = problemaDaSenha(senha); if (p) throw new Error(p); await criarContaDoDono('', senha); aoMudar() }
    })
  }
  return (
    <Moldura><section className="cartao entrada ent-login">
      <h2 className="ent-titulo">{modo === 'senha' ? 'Recuperar a senha' : modo === 'dono' ? 'Conta do dono' : 'Entrar'}</h2>
      <Mensagens />
      {new URLSearchParams(location.search).get('de') === 'op' && <p className="aviso-plat">Você veio do Time em Campo. Entre uma vez com o <b>mesmo e-mail e senha</b>; depois fica salvo neste aparelho.</p>}
      <form onSubmit={enviar}>
        {modo !== 'dono' && <label className="campo">E-mail<span className="ent-in"><IcoEmail /><input type="email" autoComplete="email" inputMode="email" placeholder="voce@orgao.gov.br" value={email} onChange={(e) => setEmail(e.target.value)} required /></span></label>}
        {modo !== 'senha' && <CampoSenha valor={senha} mudar={setSenha} nova={modo === 'dono'} />}
        <button className="primario" disabled={ocupado}>{modo === 'login' ? 'Entrar' : modo === 'senha' ? 'Enviar link' : 'Criar conta do dono'}</button>
      </form>
      <div className="linha-botoes">
        {modo === 'login'
          ? <button className="quieto" onClick={() => setModo('senha')}>Esqueci a senha</button>
          : <button className="quieto" onClick={() => setModo('login')}>Voltar</button>}
      </div>
    </section></Moldura>
  )
}

/** Depois do código certo (WhatsApp ou app), segue para dentro do app. */
function depoisDeEntrar(m: Metodos, entrou: () => void): Metodos {
  return {
    whats: m.whats && { enviar: m.whats.enviar, confirmar: async (d, c) => { await m.whats!.confirmar(d, c); entrou() } },
    app: m.app && { confirmar: async (c) => { await m.app!.confirmar(c); entrou() } },
  }
}
