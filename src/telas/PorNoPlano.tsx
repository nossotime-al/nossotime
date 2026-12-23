import { useEffect, useState } from 'react'
import { escutarPlanos, porDadoNoPlano, type Plano } from '../lib/plano'
import { montarPlano } from '../lib/dados'
import { Escolher } from './Gestao'
import { Icone } from '../icones'

/**
 * Dono 22/12: "é bom pôr no dado público a opção de pôr no plano".
 * Liga o quadro dos dados públicos a um objetivo do Plano da própria pasta (escolhe um, ou cria na hora).
 * Usa a mesma janela de escolha do Plano (Escolher), sem função repetida. O pente-fino fica de fora.
 */
export function PorNoPlano({ fonte, resumo, classe = 'dp-bt dp-plano' }: { fonte: { id: string; nome: string }; resumo?: string | null; /** dentro do número (dono 23/12) */ classe?: string }) {
  const [aberto, setAberto] = useState(false)
  const [planos, setPlanos] = useState<Plano[]>([])
  const [aviso, setAviso] = useState('')
  useEffect(() => (aberto ? escutarPlanos(setPlanos) : undefined), [aberto])
  const ligar = async (pid: string) => {
    try { await porDadoNoPlano(pid, fonte, resumo); setAviso('Pronto, está no Plano.') } catch (x) { setAviso((x as Error).message || 'Não deu para pôr no Plano agora.') }
  }
  const criar = async (objetivo: string) => {
    setAviso('Criando o objetivo…')
    try { const r = await montarPlano(objetivo, Date.now() + 182 * 864e5); await ligar(r.pid) } catch (x) { setAviso((x as Error).message || 'Não deu para criar o objetivo agora.') }
  }
  return <>
    <button type="button" className={classe} onClick={() => { setAviso(''); setAberto(true) }} aria-label={`Pôr no Plano: ${fonte.nome}`}><Icone n="alvo" t={18} /><span>Pôr no Plano</span></button>
    {aviso && <span className="dp-plano-aviso" role="status">{aviso}</span>}
    {aberto && <Escolher titulo={`Pôr no Plano: ${fonte.nome}`}
      opcoes={planos.filter((p) => p.estado !== 'arquivado').map((p) => ({ id: p.id, t: p.objetivo, s: `até ${new Date(p.prazo).toLocaleDateString('pt-BR')}${p.dados?.[fonte.id] ? ' · já ligado' : ''}`, marcado: Boolean(p.dados?.[fonte.id]) }))}
      vazio="Esta pasta ainda não tem objetivo no Plano. Escreva o objetivo na busca (8 letras ou mais) e crie na hora."
      escolher={(id) => void ligar(id)} fechar={() => setAberto(false)}
      criar={{ rotulo: 'Criar o objetivo e ligar', fazer: (t) => void criar(t) }} />}
  </>
}
