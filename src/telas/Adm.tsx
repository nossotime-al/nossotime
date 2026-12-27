import { Sinal, useOrbita } from './fone/Orbita'
import { pedirSenha } from './PedirSenha'
import { useEffect, useState } from 'react'
import {
  apagarConvite, carregarContatos, carregarConvites, carregarMembros, carregarSetores, conviteValido, criarConvite, criarSetor, mudarMembro, redefinirSenha, revogarConvite,
} from '../lib/acesso'
import { db, INST, ORG } from '../lib/firebase'
import { apagarDeVez, escutarLixeira, escutarOrgGabinete, marcarGabinete, restaurar, type NaLixeira } from '../lib/dados'
import { get, ref } from 'firebase/database'
import { ACESSOS_OP, chefeMaior, assinatura, MODULOS_OP, nomeModulosOp, type ModulosOp, nomeTipo, quando, PERFIS_GABINETE, PERFIS_SECRETARIA, type Convite, type Membro, type Setor, type Tipo } from '../lib/modelo'
import { Icone } from '../icones'
import { Titulo, useAcao } from '../ui'
import { BotaoRelatorio } from './Relatorio'
import { Ajuda } from './Ajuda'

/** ADM: convites de uso único, pessoas, setores. Ninguém vê senha: só "Redefinir senha" pelo Firebase. */
export function Adm({ eu }: { eu: Membro }) {
  const orbita = useOrbita()
  const [membros, setMembros] = useState<Membro[]>([])
  const [membroAberto, setMembroAberto] = useState('')
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [convites, setConvites] = useState<Convite[]>([])
  const [setores, setSetores] = useState<Setor[]>([])
  const [tipo, setTipo] = useState<Tipo>('setor')
  // perfis fixos (regra do dono 30/11): Gabinete do Prefeito = Prefeito, Vice e Gabinete; secretarias = Secretário e Servidor
  const [orgGab, setOrgGab] = useState('')
  useEffect(() => escutarOrgGabinete(setOrgGab), [])
  const perfis = orgGab && orgGab === ORG ? PERFIS_GABINETE : PERFIS_SECRETARIA
  useEffect(() => { if (!perfis.includes(tipo)) setTipo(perfis[perfis.length - 1]) }, [perfis.join()])
  const opcoesPerfil = (atual?: Tipo) => [...perfis, ...(atual && !perfis.includes(atual) ? [atual] : [])].map((t) => <option key={t} value={t}>{nomeTipo(t)}</option>)
  const [setorConv, setSetorConv] = useState('')
  const [semSetor, setSemSetor] = useState(false)
  const [horas, setHoras] = useState<48 | 72>(48)
  const [op, setOp] = useState<ModulosOp>({})
  const [nome, setNome] = useState('')
  const [link, setLink] = useState('')
  const [novoSetor, setNovoSetor] = useState('')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  const [lixeira, setLixeira] = useState<NaLixeira[]>([])
  const [gab, setGab] = useState<Record<string, boolean>>({})
  useEffect(() => { if (eu.dono) void get(ref(db, `instituicoes/${INST}/gabinete`)).then((s) => setGab((s.val() ?? {}) as Record<string, boolean>)).catch(() => undefined) }, [eu.dono])
  useEffect(() => escutarLixeira(setLixeira), [])
  async function carregar() {
    const [m, c, s, e] = await Promise.all([carregarMembros(), carregarConvites(), carregarSetores(), carregarContatos().catch(() => ({}))])
    setMembros(m); setConvites(c); setSetores(s); setEmails(e)
  }
  useEffect(() => { void executar(carregar) }, [])
  const abertos = convites.filter(conviteValido)
  const texto = `Você foi convidado(a) para o Nosso Time. Crie seu acesso por este link (vale uma vez só, por ${horas} horas): ${link}`
  return (
    <div className="adm-tela">
      <Titulo sobre="ADM PREMIUM" titulo="Acessos e convites"><p className="dica">A entrada é só por convite. Cada link vale uma vez e vence sozinho.</p>
        <BotaoRelatorio semPeriodo rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={() => ({
          // B2-19: pessoas, setores e convites; sem e-mail nem senha
          titulo: 'Acessos e convites', sub: 'Pessoas, setores e convites do órgão (sem e-mail e sem senha)',
          numeros: [{ rotulo: 'Pessoas ativas', valor: membros.filter((m) => m.ativo).length }, { rotulo: 'Desativadas', valor: membros.filter((m) => !m.ativo).length }, { rotulo: 'Setores', valor: setores.length }, { rotulo: 'Convites em aberto', valor: abertos.length }],
          secoes: [
            { titulo: 'Pessoas', colunas: ['Pessoa', 'Perfil', 'Setor', 'ADM', 'Antessala', 'Situação'], linhas: membros.map((m) => [m.nome, nomeTipo(m.tipo), m.setor_nome || '-', m.adm ? 'Sim' : '-', m.antessala ? 'Sim' : '-', m.ativo ? 'Ativa' : 'Desativada']) },
            { titulo: 'Setores', colunas: ['Setor', 'Pessoas'], linhas: setores.map((s) => [s.nome, membros.filter((m) => m.setor_id === s.id && m.ativo).length]), barra: 1 },
            { titulo: 'Convites em aberto', colunas: ['Para', 'Perfil', 'Vence'], linhas: abertos.map((c) => [c.nome_sugerido || '-', nomeTipo(c.tipo), quando(c.expira_em)]) },
          ],
        })} />
      </Titulo>
      <Mensagens />
      <div className="kpis">
        <button className="kpi azul" onClick={() => document.getElementById('adm-pessoas')?.scrollIntoView({ behavior: 'smooth' })}><span>Pessoas ativas</span><b>{membros.filter((m) => m.ativo).length}</b></button>
        <button className="kpi ouro" onClick={() => document.getElementById('adm-convites')?.scrollIntoView({ behavior: 'smooth' })}><span>Convites em aberto</span><b>{abertos.length}</b></button>
      </div>

      <section className="bloco adm-novo">
        <h2><Sinal icone="mais" sempre="➕" /> Novo convite</h2>
        <label className="campo">Nome da pessoa (opcional)<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Já aparece preenchido no cadastro" /></label>
        <label className="campo">Função<select value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>{opcoesPerfil()}</select></label>
        {tipo === 'setor' && <>
          <label className="campo">Setor<select value={setorConv} disabled={semSetor} onChange={(e) => setSetorConv(e.target.value)}>
            <option value="">Escolha o setor…</option>{setores.filter((s) => s.ativo !== false).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
            <small className="dica">A pessoa não escolhe nem cria setor no cadastro (B2-23). Falta o setor? Crie em Setores, abaixo.</small></label>
          <label className="interruptor"><input type="checkbox" checked={semSetor} onChange={(e) => { setSemSetor(e.target.checked); if (e.target.checked) setSetorConv('') }} /><span><b>Entrar sem setor</b> (você coloca o setor depois, em Pessoas)</span></label>
        </>}
        <p className="rot">Terá acesso ao Time em Campo? (marque o que a pessoa vai usar, pode ser mais de um)</p>
        <div className="filtros modulos-op">{MODULOS_OP.map((x) => <button key={x.m} type="button" aria-pressed={Boolean(op[x.m])} className={'pilula' + (op[x.m] ? ' on' : '')} onClick={() => setOp({ ...op, [x.m]: !op[x.m] })}>{!orbita && `${op[x.m] ? '☑️' : '⬜'} ${x.ic} `}{x.t}</button>)}</div>
        <label className="campo">Validade<select value={horas} onChange={(e) => setHoras(Number(e.target.value) as 48 | 72)}><option value={48}>48 horas</option><option value={72}>72 horas</option></select></label>
        <button className="primario" disabled={ocupado} onClick={() => void pedirSenha(`Gerar um convite de acesso (${nomeTipo(tipo)}${nome.trim() ? ' para ' + nome.trim() : ''}).`).then((ok) => { if (ok) void executar(async () => { setLink(await criarConvite(tipo, horas, nome.trim(), tipo === 'setor' ? setorConv : '', op, semSetor)); setNome(''); setSemSetor(false); setSetorConv(''); await carregar() }) })}>Gerar link de convite<Ajuda chave="g6-adm-convite" /></button>
        {link && (
          <div className="convite-pronto">
            <p><b>Link pronto.</b> Mande só para a pessoa convidada. Ele não aparece de novo depois que você sair desta tela.</p>
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
            <div className="linha-botoes">
              <button onClick={() => void navigator.clipboard.writeText(link).then(() => setAviso('Link copiado.'))}>📋 Copiar</button>
              <a className="btn primario" href={'https://wa.me/?text=' + encodeURIComponent(texto)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
          </div>
        )}
      </section>

      <section className="bloco adm-convites" id="adm-convites">
        <h2>Convites em aberto ({abertos.length})</h2>
        {!abertos.length && <p className="dica">Nenhum convite esperando uso.</p>}
        {abertos.map((c) => (
          <div className="pessoa-linha" key={c.hash}><span><strong>{c.nome_sugerido || 'Convite'}</strong><small>{nomeTipo(c.tipo)}{c.op_modulos ? ' · + Time em Campo (' + nomeModulosOp(c.op_modulos) + ')' : c.op ? ' · + Time em Campo (' + (ACESSOS_OP.find((a) => a.v === c.op)?.t ?? '') + ')' : ''} · vence {quando(c.expira_em)}</small></span>
            <button className="mini perigo" disabled={ocupado} onClick={() => void pedirSenha(`Revogar o convite de ${c.nome_sugerido || 'acesso'}.`).then((ok) => { if (ok) void executar(async () => { await revogarConvite(c.hash); await carregar(); setAviso('Convite revogado.') }) })}>Revogar</button></div>
        ))}
        {convites.length > abertos.length && <details><summary>Usados, vencidos ou revogados ({convites.length - abertos.length})</summary>
          {convites.filter((c) => !conviteValido(c)).map((c) => (
            <div className="pessoa-linha" key={c.hash}><span>{c.nome_sugerido || 'Convite'}<small>{c.usado ? `usado ${quando(c.usado_em)}` : c.revogado ? 'revogado' : `venceu ${quando(c.expira_em)}`}</small></span>
              <button className="mini" disabled={ocupado} onClick={() => void pedirSenha(`Apagar o registro do convite de ${c.nome_sugerido || 'acesso'}.`).then((ok) => { if (ok) void executar(async () => { await apagarConvite(c.hash); await carregar() }) })}>Apagar</button></div>
          ))}</details>}
      </section>

      <section className="bloco adm-pessoas" id="adm-pessoas">
        <h2>Pessoas</h2>
        {membros.map((m) => (
          <div className={'pessoa-adm' + (m.ativo ? '' : ' inativo')} key={m.id}>
            <button className="link pessoa-topo" aria-expanded={membroAberto === m.id} onClick={() => setMembroAberto(membroAberto === m.id ? '' : m.id)}><span><strong>{m.nome}</strong>{m.id === eu.id && ' (você)'}{m.dono && (orbita ? ' · dono' : ' 👑')}{m.adm && !m.dono && ' · ADM'}{m.antessala && <span className="etq-antessala">Antessala</span>}<small>{assinatura(m)} · {emails[m.id] ?? ''}{m.ativo ? '' : ' · desativado'}</small></span><b className="seta">{membroAberto === m.id ? '▴' : (orbita ? <Icone n="config" t={22} /> : '⚙️')}</b></button>
            {membroAberto === m.id && <div className="linha-botoes">
              <select aria-label="Função" value={m.tipo} disabled={ocupado || (m.id === eu.id && !eu.dono)} onChange={(e) => { const t = e.target.value as Tipo; void pedirSenha(`Mudar a função de ${m.nome} para ${nomeTipo(t)}.`).then((ok) => { if (ok) void executar(async () => { await mudarMembro(m.id, { tipo: t }); await carregar() }) }) }}>
                {opcoesPerfil(m.tipo)}</select>
              <select aria-label="Setor" value={m.setor_id ?? ''} disabled={ocupado || (m.id === eu.id && !eu.dono)} onChange={(e) => { const s = setores.find((x) => x.id === e.target.value); void pedirSenha(`Mudar o setor de ${m.nome} para ${s?.nome ?? 'Sem setor'}.`).then((ok) => { if (ok) void executar(async () => { await mudarMembro(m.id, { setor_id: s?.id, setor_nome: s?.nome }); await carregar() }) }) }}>
                <option value="">Sem setor</option>{setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
              {eu.dono && m.id !== eu.id && <button className="mini" disabled={ocupado} onClick={() => void pedirSenha(m.adm ? `Tirar o ADM de ${m.nome}.` : `Nomear ${m.nome} como ADM.`).then((ok) => { if (ok) void executar(async () => { await mudarMembro(m.id, { adm: !m.adm }); await carregar() }) })}>{m.adm ? 'Tirar ADM' : 'Nomear ADM'}</button>}
              {eu.dono && <button className={'mini' + (gab[m.id] ? ' on' : '')} disabled={ocupado} title={`Gabinete do ${chefeMaior()}: vê todas as secretarias`} onClick={() => void pedirSenha(gab[m.id] ? `Tirar ${m.nome} do Gabinete do ${chefeMaior()}.` : `Pôr ${m.nome} no Gabinete do ${chefeMaior()} (vê todas as secretarias).`).then((ok) => { if (ok) void executar(async () => { await marcarGabinete(m.id, !gab[m.id]); if (m.tipo === 'secretario') await mudarMembro(m.id, { prefeito: !gab[m.id] }); setGab((g) => ({ ...g, [m.id]: !g[m.id] })) }) })}>🏛️ {gab[m.id] ? 'Tirar do Gabinete' : `Gabinete do ${chefeMaior()}`}</button>}
              {emails[m.id] && <button className="mini" disabled={ocupado} onClick={() => void pedirSenha(`Mandar link de nova senha de entrar para ${m.nome}.`).then((ok) => { if (ok) void executar(async () => { await redefinirSenha(emails[m.id]); setAviso(`Link de nova senha enviado para ${emails[m.id]}.`) }) })}>{!orbita && '🔑 '}Redefinir senha</button>}
              {m.ativo && <button className={'mini' + (m.tv_antessala ? ' on' : '')} disabled={ocupado} onClick={() => void pedirSenha(m.tv_antessala ? `Tirar o acesso de ${m.nome} à TV.` : `Dar acesso à TV para ${m.nome}.`).then((ok) => { if (ok) void executar(async () => { await mudarMembro(m.id, { tv_antessala: !m.tv_antessala }); await carregar() }) })}>{!orbita && '📺 '}{m.tv_antessala ? 'Tirar acesso à TV' : 'Dar acesso à TV'}</button>}
              {m.id !== eu.id && !m.dono && <button className={'mini' + (m.ativo ? ' perigo' : '')} disabled={ocupado} onClick={() => void pedirSenha(m.ativo ? `Desativar o acesso de ${m.nome}.` : `Reativar o acesso de ${m.nome}.`).then((ok) => { if (ok) void executar(async () => { await mudarMembro(m.id, { ativo: !m.ativo }); await carregar() }) })}>{m.ativo ? 'Desativar' : 'Reativar'}</button>}
            </div>}
          </div>
        ))}
      </section>

      <section className="bloco adm-setores">
        <h2>Setores ({setores.length})</h2>
        <p className="dica">Não duplica: "Obras", "obras" e "OBRAS" são o mesmo setor.</p>
        <div className="linha-botoes"><input value={novoSetor} onChange={(e) => setNovoSetor(e.target.value)} placeholder="Nome do setor" />
          <button disabled={ocupado} onClick={() => void pedirSenha(`Criar o setor "${novoSetor.trim()}".`).then((ok) => { if (ok) void executar(async () => { await criarSetor(novoSetor); setNovoSetor(''); await carregar() }) })}>Criar</button></div>
        <div className="chips">{setores.map((s) => <span key={s.id} className="chip">{s.nome}{s.ativo === false ? " (desligado)" : ""}</span>)}</div>
      </section>

      <section className="bloco adm-lixeira">
        <h2>🗑️ Lixeira ({lixeira.length})</h2>
        <p className="dica">O que for excluído fica aqui por 30 dias. Restaure se foi engano. Além disso, o banco inteiro tem cópia automática todo dia.</p>
        {lixeira.map((x) => (
          <div key={x.id} className="pessoa-linha">
            <span>{x.tipo === 'item' ? '📋' : '📅'} <b>{x.titulo}</b><small>Excluído por {x.excluido_nome || '—'} · {quando(x.excluido_em)}</small></span>
            <div className="linha-botoes">
              <button className="mini" disabled={ocupado} onClick={() => void pedirSenha(`Restaurar "${x.titulo}" da lixeira.`).then((ok) => { if (ok) void executar(async () => { await restaurar(x); setAviso('Restaurado.') }) })}>↩️ Restaurar</button>
              {eu.dono && <button className="mini perigo" disabled={ocupado} onClick={() => void pedirSenha(`Apagar "${x.titulo}" de vez. Não dá para desfazer.`).then((ok) => { if (ok) void executar(() => apagarDeVez(x)) })}>Apagar de vez</button>}
            </div>
          </div>
        ))}
        {!lixeira.length && <p className="dica">Lixeira vazia.</p>}
      </section>

    </div>
  )
}
