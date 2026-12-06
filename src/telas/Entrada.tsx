import { useEffect, useState, type FormEvent } from 'react'
import { aceitarConvite, ativarDono, carregarSetores, conviteValido, criarContaDoDono, ehDono, entrar, lerConvite, redefinirSenha, reenviarConfirmacao, sair } from '../lib/acesso'
import { db, DONO, INST, ORG, problemaDaSenha } from '../lib/firebase'
import { TIPOS, chefeMaior, ehGabinetePrefeito, nomeTipo, type Convite, type Setor, type Tipo } from '../lib/modelo'
import { useAcao } from '../ui'
import { TelaCodigo } from './DuasEtapas'
import { celularDoLogin, confirmarLogin, mandarCodigoLogin } from '../lib/duasEtapas'
import type { MultiFactorResolver } from 'firebase/auth'
import { get, ref } from 'firebase/database'
import logo from '../assets/nosso-time.svg'
import logoNoite from '../assets/nosso-time-entrada.svg'
import { marcaGuardada } from '../lib/marcaApp'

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
    let conhecido = new URLSearchParams(location.search).has('org')
    try { conhecido ||= Boolean(localStorage.getItem('nt_orgao')) } catch { /* */ }
    if (!conhecido) return
    void get(ref(db, `orgaos/${ORG}/config/marca_nome`)).then((s) => { const v = (s.val() as string) || ''; if (v) { setNome(v); try { localStorage.setItem('marca_nome', v) } catch { /* */ } } }).catch(() => undefined)
  }, [])
  return <div className="marca"><img className="logo-claro" src={logo} alt="Nosso Time" /><img className="logo-noite" src={logoNoite} alt="Nosso Time" />{nome && <p className="marca-cliente">{nome}</p>}</div>
}

function CampoSenha({ valor, mudar, nova }: { valor: string; mudar: (s: string) => void; nova?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <label className="campo">Senha
      <span className="senha">
        <input type={ver ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} value={valor} onChange={(e) => mudar(e.target.value)} required />
        <button type="button" className="quieto" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>{ver ? '🙈' : '👁️'}</button>
      </span>
      {nova && <small className="dica">Mínimo de 8 caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.</small>}
    </label>
  )
}

/** Cadastro pelo link de convite: Nome, E-mail, Senha e Setor. O token é queimado e a pessoa já entra. */
function TelaConvite({ aoMudar }: { aoMudar: () => void }) {
  const [c, setC] = useState<Convite | null | undefined>(undefined)
  const [setores, setSetores] = useState<Setor[]>([])
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [setor, setSetor] = useState('')
  const [novoSetor, setNovoSetor] = useState('')
  const [falha, setFalha] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  useEffect(() => {
    void lerConvite(tokenConvite).then((x) => { setC(x); if (x?.nome_sugerido) setNome(x.nome_sugerido) })
      .catch((e) => { setFalha(String((e as { code?: string })?.code ?? (e as Error)?.message ?? 'erro')); setC(null) })
    void carregarSetores().then(setSetores).catch(() => undefined)
  }, [])
  if (c === undefined) return <section className="cartao entrada"><Marca /><p>Conferindo o convite…</p></section>
  if (!conviteValido(c)) return (
    <section className="cartao entrada"><Marca />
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
    </section>
  )
  // perfis fixos: Prefeito, Vice e Gabinete ficam no setor "Gabinete do Prefeito"; o Secretário, no "Gabinete". Só o Servidor escolhe setor.
  const setorFixo = c!.setor_id ? setores.find((s) => s.id === c!.setor_id)?.nome ?? c!.setor_id
    : ehGabinetePrefeito(c!.tipo) ? `Gabinete do ${chefeMaior()}` : c!.tipo === 'secretario' || c!.tipo === 'gabinete' ? 'Gabinete' : ''
  return (
    <section className="cartao entrada"><Marca />
      <h2>Criar seu acesso</h2>
      <p className="dica">Convite para <b>{nomeTipo(c!.tipo)}{c!.master || c!.adm ? ' · ADM' : ''}</b>. Use seu e-mail real: é por ele que você recupera a senha.</p>
      <Mensagens />
      <form onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (nome.trim().split(/\s+/).length < 2) throw new Error('Escreva nome e sobrenome.')
          const p = problemaDaSenha(senha); if (p) throw new Error(p)
          const nomeSetor = setorFixo || (setor === '_novo' ? novoSetor : setores.find((s) => s.id === setor)?.nome ?? '')
          if (!nomeSetor.trim()) throw new Error('Escolha o seu setor ou crie um novo.')
          await aceitarConvite(tokenConvite, nome, email, senha, nomeSetor)
          limparEndereco(); aoMudar()
        })
      }}>
        <label className="campo">Nome completo<input autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        <label className="campo">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <CampoSenha valor={senha} mudar={setSenha} nova />
        {setorFixo ? <p className="campo">Setor: <b>{setorFixo}</b></p> : (
          <>
            <label className="campo">Setor
              <select value={setor} onChange={(e) => setSetor(e.target.value)} required>
                <option value="">Escolha…</option>
                {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                <option value="_novo">+ Meu setor não está na lista</option>
              </select>
            </label>
            {setor === '_novo' && <label className="campo">Nome do novo setor<input value={novoSetor} onChange={(e) => setNovoSetor(e.target.value)} placeholder="Ex.: Infraestrutura" required /></label>}
          </>
        )}
        <button className="primario" disabled={ocupado}>Criar acesso e entrar</button>
      </form>
    </section>
  )
}

/** Primeiro acesso do dono: confirmação por e-mail só desta vez. */
function TelaDono({ aoMudar }: { aoMudar: () => void }) {
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<Tipo>('gabinete')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  return (
    <section className="cartao entrada"><Marca />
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
    </section>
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
    <section className="cartao entrada"><Marca /><h2>Acesso desativado</h2><p>Seu acesso foi desativado pelo ADM.</p><button onClick={() => void sair()}>Sair</button></section>
  )
  if (sessao && !temPerfil) return (
    <section className="cartao entrada"><Marca /><h2>Sem acesso</h2><p>Esta conta não tem acesso ao Nosso Time. A entrada é só por convite do ADM.</p><button onClick={() => void sair()}>Sair</button></section>
  )

  if (resolvedor) return (
    <TelaCodigo marca={<Marca />} destino={celularDoLogin(resolvedor)} enviar={() => mandarCodigoLogin(resolvedor)}
      confirmar={async (vid, c) => { await confirmarLogin(resolvedor, vid, c); aoMudar() }} voltar={() => setResolvedor(null)} />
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
    <section className="cartao entrada"><Marca />
      <Mensagens />
      {new URLSearchParams(location.search).get('de') === 'op' && <p className="aviso-plat">Você veio do Time Operação. Entre uma vez com o <b>mesmo e-mail e senha</b>; depois fica salvo neste aparelho.</p>}
      <form onSubmit={enviar}>
        {modo !== 'dono' && <label className="campo">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>}
        {modo !== 'senha' && <CampoSenha valor={senha} mudar={setSenha} nova={modo === 'dono'} />}
        <button className="primario" disabled={ocupado}>{modo === 'login' ? 'Entrar' : modo === 'senha' ? 'Enviar link' : 'Criar conta do dono'}</button>
      </form>
      <div className="linha-botoes">
        {modo === 'login'
          ? <button className="quieto" onClick={() => setModo('senha')}>Esqueci a senha</button>
          : <button className="quieto" onClick={() => setModo('login')}>Voltar</button>}
      </div>
    </section>
  )
}
